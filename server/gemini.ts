import { GoogleGenAI } from "@google/genai";
import { MODEL_BY_ID, MODEL_CATALOG, getFallbackModel } from "../src/shared/catalog.ts";
import {
  IntakeResponseSchema,
  ProviderIdSchema,
  QualityRequirementSchema,
  TaskTypeSchema,
  WorkloadFieldKeySchema,
  type IntakeResponse,
  type WorkloadFieldKey,
  type WorkloadLine,
} from "../src/shared/types.ts";

export const MAX_INTAKE_CHARS = 2000;
export const INTAKE_RESERVE_USD = 0.008;
export const INTAKE_TIMEOUT_MS = 12_000;

let sharedClient: GoogleGenAI | null = null;

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  if (!sharedClient) {
    sharedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return sharedClient;
}

const VALID_MODEL_IDS = MODEL_CATALOG.map((m) => m.id);

export const INTAKE_SYSTEM_INSTRUCTION = `You convert plain-English descriptions of LLM API workloads into structured workload lines for a deterministic cost calculator.

RULES:
- Return JSON strictly matching the schema. Do NOT calculate prices or dollar savings.
- Only use modelId values from the provided catalog list: ${VALID_MODEL_IDS.join(", ")}.
- If a user says "GPT-4-class" or "GPT-4o", map to "gpt-4.1" (provider "openai").
- If a user says "Claude" without a size, map to "claude-sonnet-5.6" (provider "anthropic").
- If a user says "Opus", map to "claude-opus-5.6". "Haiku" -> "claude-haiku-5.5".
- If a user says "Gemini Pro" -> "gemini-pro", "Gemini Flash" -> "gemini-flash", "Gemini Lite" -> "gemini-flash-lite".
- If a user mentions Llama on Groq/Together -> "llama-3.3-70b-groq" or "llama-3.1-8b-groq" (provider "meta_hosted").
- If a user does NOT specify exact numbers (tokens, requests, cache prefix %, batchable %), estimate realistic engineering defaults and ALWAYS list every field you guessed or defaulted inside inferredFields.
- Valid inferredFields entries: name, provider, modelId, requestsPerMonth, avgInputTokens, avgOutputTokens, taskType, qualityRequirement, cachedPrefixPct, batchablePct.
- Mark nightly / async / offline / background jobs with batchablePct between 80 and 100.
- Mark long system prompt / shared docs / huge context prefix with cachedPrefixPct between 50 and 85.
- Split distinct workflows (e.g. interactive chat + nightly ticket tagging) into separate lines.
- Keep summary concise (1 sentence) and assumptions concrete (max 4 short bullets).`;

const INTAKE_JSON_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string", description: "One-sentence summary of the parsed workload." },
    assumptions: {
      type: "array",
      items: { type: "string" },
      description: "Short bullet assumptions explaining any estimated numbers.",
    },
    lines: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          provider: {
            type: "string",
            enum: ["openai", "anthropic", "google", "mistral", "deepseek", "meta_hosted"],
          },
          modelId: { type: "string", enum: VALID_MODEL_IDS },
          requestsPerMonth: { type: "number" },
          avgInputTokens: { type: "number" },
          avgOutputTokens: { type: "number" },
          taskType: {
            type: "string",
            enum: [
              "chat",
              "classification",
              "summarisation",
              "code_generation",
              "rag_qa",
              "agentic",
            ],
          },
          qualityRequirement: {
            type: "string",
            enum: ["frontier", "good_enough", "cheapest"],
          },
          cachedPrefixPct: { type: "number" },
          batchablePct: { type: "number" },
          inferredFields: {
            type: "array",
            items: {
              type: "string",
              enum: [
                "name",
                "provider",
                "modelId",
                "requestsPerMonth",
                "avgInputTokens",
                "avgOutputTokens",
                "taskType",
                "qualityRequirement",
                "cachedPrefixPct",
                "batchablePct",
              ],
            },
          },
        },
        required: [
          "name",
          "provider",
          "modelId",
          "requestsPerMonth",
          "avgInputTokens",
          "avgOutputTokens",
          "taskType",
          "qualityRequirement",
          "cachedPrefixPct",
          "batchablePct",
          "inferredFields",
        ],
      },
    },
  },
  required: ["summary", "assumptions", "lines"],
};

/**
 * Pure validation and normalization function exported for deterministic unit tests.
 * Rejects malformed payloads, non-array lines, missing numbers, or invalid enums.
 */
export function validateAndNormalizeIntakeOutput(rawText: string): IntakeResponse {
  let parsed: unknown;
  try {
    // Strip accidental markdown code fences if a model emits them
    const cleaned = rawText
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error("INVALID_JSON");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("INVALID_STRUCTURE");
  }

  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.lines) || record.lines.length === 0) {
    throw new Error("MISSING_LINES");
  }

  const normalizedLines: WorkloadLine[] = record.lines.slice(0, 12).map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new Error("INVALID_LINE");
    }
    const rawLine = item as Record<string, unknown>;

    const providerResult = ProviderIdSchema.safeParse(rawLine.provider);
    if (!providerResult.success) {
      throw new Error("INVALID_PROVIDER");
    }
    const taskResult = TaskTypeSchema.safeParse(rawLine.taskType);
    if (!taskResult.success) {
      throw new Error("INVALID_TASK_TYPE");
    }
    const qualityResult = QualityRequirementSchema.safeParse(rawLine.qualityRequirement);
    if (!qualityResult.success) {
      throw new Error("INVALID_QUALITY_REQ");
    }

    const reqs = Number(rawLine.requestsPerMonth);
    const inTok = Number(rawLine.avgInputTokens);
    const outTok = Number(rawLine.avgOutputTokens);
    const cachePct = Number(rawLine.cachedPrefixPct);
    const batchPct = Number(rawLine.batchablePct);

    if (
      !Number.isFinite(reqs) ||
      reqs <= 0 ||
      !Number.isFinite(inTok) ||
      inTok <= 0 ||
      !Number.isFinite(outTok) ||
      outTok < 0 ||
      !Number.isFinite(cachePct) ||
      !Number.isFinite(batchPct)
    ) {
      throw new Error("INVALID_NUMERIC_FIELD");
    }

    const modelIdStr = typeof rawLine.modelId === "string" ? rawLine.modelId : "";
    const matchedModel = MODEL_BY_ID[modelIdStr] ?? getFallbackModel(providerResult.data);

    const inferred: WorkloadFieldKey[] = Array.isArray(rawLine.inferredFields)
      ? rawLine.inferredFields
          .map((f) => WorkloadFieldKeySchema.safeParse(f))
          .filter((r): r is { success: true; data: WorkloadFieldKey } => r.success)
          .map((r) => r.data)
      : [];

    // Mark modelId/provider as inferred if we had to normalize an unknown model ID
    if (!MODEL_BY_ID[modelIdStr] && !inferred.includes("modelId")) {
      inferred.push("modelId");
    }

    return {
      id: `ai_${idx + 1}_${Date.now().toString(36)}`,
      name:
        typeof rawLine.name === "string" && rawLine.name.trim()
          ? rawLine.name.trim().slice(0, 120)
          : `Workload line ${idx + 1}`,
      provider: matchedModel.provider,
      modelId: matchedModel.id,
      requestsPerMonth: Math.min(1_000_000_000, Math.max(1, Math.round(reqs))),
      avgInputTokens: Math.min(2_000_000, Math.max(1, Math.round(inTok))),
      avgOutputTokens: Math.min(200_000, Math.max(0, Math.round(outTok))),
      taskType: taskResult.data,
      qualityRequirement: qualityResult.data,
      cachedPrefixPct: Math.min(95, Math.max(0, Math.round(cachePct))),
      batchablePct: Math.min(100, Math.max(0, Math.round(batchPct))),
      inferredFields: Array.from(new Set(inferred)),
    };
  });

  const candidate: IntakeResponse = {
    summary:
      typeof record.summary === "string" && record.summary.trim()
        ? record.summary.trim().slice(0, 400)
        : "Parsed workload lines ready for review.",
    assumptions: Array.isArray(record.assumptions)
      ? record.assumptions
          .filter((a): a is string => typeof a === "string" && a.trim().length > 0)
          .slice(0, 8)
          .map((a) => a.trim().slice(0, 240))
      : [],
    lines: normalizedLines,
  };

  const validated = IntakeResponseSchema.safeParse(candidate);
  if (!validated.success) {
    throw new Error("SCHEMA_VALIDATION_FAILED");
  }
  return validated.data;
}

export async function parsePlainEnglishWorkload(
  description: string,
): Promise<{ data: IntakeResponse; estimatedCostUsd: number }> {
  const ai = getClient();
  if (!ai) {
    throw new Error("MISSING_API_KEY");
  }

  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => reject(new Error("TIMEOUT")), INTAKE_TIMEOUT_MS);
  });

  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: "gemini-helium",
        input: description,
        system_instruction: INTAKE_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: INTAKE_JSON_SCHEMA,
        },
      }),
      timeoutPromise,
    ]);

    const outputText = interaction.output_text;
    if (!outputText || !outputText.trim()) {
      throw new Error("EMPTY_OUTPUT");
    }

    const validated = validateAndNormalizeIntakeOutput(outputText);
    // Conservative token cost estimate based on input + output char lengths
    const approxInTokens = Math.ceil((description.length + INTAKE_SYSTEM_INSTRUCTION.length) / 4);
    const approxOutTokens = Math.ceil(outputText.length / 4);
    const estimatedCostUsd = (approxInTokens * 0.15 + approxOutTokens * 0.6) / 1_000_000;

    return { data: validated, estimatedCostUsd: Math.max(0.0005, estimatedCostUsd) };
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}
