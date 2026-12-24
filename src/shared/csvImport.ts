import type { WorkloadLine } from "./types.ts";

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function mapRawModelName(raw: string): { provider: WorkloadLine["provider"]; modelId: string } {
  const s = raw.toLowerCase();
  if (s.includes("opus")) return { provider: "anthropic", modelId: "claude-opus-5.6" };
  if (s.includes("sonnet")) return { provider: "anthropic", modelId: "claude-sonnet-5.6" };
  if (s.includes("haiku")) return { provider: "anthropic", modelId: "claude-haiku-5.5" };
  if (s.includes("gpt-5")) return { provider: "openai", modelId: "gpt-5.4" };
  if (s.includes("4.1-nano") || s.includes("nano")) return { provider: "openai", modelId: "gpt-4.1-nano" };
  if (s.includes("4.1-mini") || s.includes("4o-mini") || s.includes("mini")) {
    return { provider: "openai", modelId: "gpt-4.1-mini" };
  }
  if (s.includes("gpt-4")) return { provider: "openai", modelId: "gpt-4.1" };
  if (s.includes("gemini") && s.includes("lite")) return { provider: "google", modelId: "gemini-flash-lite" };
  if (s.includes("gemini") && s.includes("flash")) return { provider: "google", modelId: "gemini-flash" };
  if (s.includes("gemini")) return { provider: "google", modelId: "gemini-pro" };
  if (s.includes("ministral")) return { provider: "mistral", modelId: "ministral-3" };
  if (s.includes("mistral-small")) return { provider: "mistral", modelId: "mistral-small-4" };
  if (s.includes("mistral")) return { provider: "mistral", modelId: "mistral-large-3" };
  if (s.includes("deepseek") && s.includes("flash")) {
    return { provider: "deepseek", modelId: "deepseek-v4.1-flash" };
  }
  if (s.includes("deepseek")) return { provider: "deepseek", modelId: "deepseek-v4-pro" };
  if (s.includes("8b")) return { provider: "meta_hosted", modelId: "llama-3.1-8b-groq" };
  if (s.includes("llama") || s.includes("70b")) {
    return { provider: "meta_hosted", modelId: "llama-3.3-70b-groq" };
  }
  return { provider: "openai", modelId: "gpt-4.1" };
}

export interface CsvImportResult {
  lines: WorkloadLine[];
  warning?: string;
}

/**
 * Deterministically imports OpenAI / Anthropic usage CSV exports in the browser.
 * Aggregates rows by model name so daily exports roll up cleanly into monthly lines.
 */
export function parseUsageCsv(csvText: string): CsvImportResult {
  const rawLines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length < 2) {
    return { lines: [], warning: "CSV must contain a header row and at least one data row." };
  }

  const headers = parseCsvLine(rawLines[0]).map((h) => h.toLowerCase());
  const idxModel = headers.findIndex((h) => h.includes("model"));
  const idxReq = headers.findIndex((h) => h.includes("request") || h.includes("calls") || h.includes("count"));
  const idxIn = headers.findIndex(
    (h) => h.includes("input_token") || h.includes("prompt_token") || h.includes("context_token"),
  );
  const idxOut = headers.findIndex(
    (h) => h.includes("output_token") || h.includes("completion_token") || h.includes("generated_token"),
  );
  const idxCache = headers.findIndex((h) => h.includes("cache_read") || h.includes("cached"));

  if (idxModel === -1 || (idxIn === -1 && idxOut === -1)) {
    return {
      lines: [],
      warning:
        "Could not detect model and token columns. Expected headers like: model, requests, input_tokens, output_tokens.",
    };
  }

  const buckets = new Map<
    string,
    { rawModel: string; requests: number; inputTokens: number; outputTokens: number; cachedTokens: number; rows: number }
  >();

  for (let i = 1; i < rawLines.length; i++) {
    const cols = parseCsvLine(rawLines[i]);
    const rawModel = cols[idxModel];
    if (!rawModel) continue;

    const req = idxReq >= 0 ? Number(cols[idxReq]?.replace(/[^0-9.]/g, "")) || 1 : 1;
    const input = idxIn >= 0 ? Number(cols[idxIn]?.replace(/[^0-9.]/g, "")) || 0 : 0;
    const output = idxOut >= 0 ? Number(cols[idxOut]?.replace(/[^0-9.]/g, "")) || 0 : 0;
    const cached = idxCache >= 0 ? Number(cols[idxCache]?.replace(/[^0-9.]/g, "")) || 0 : 0;

    if (input === 0 && output === 0) continue;

    const prev = buckets.get(rawModel) ?? {
      rawModel,
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      cachedTokens: 0,
      rows: 0,
    };
    prev.requests += req;
    prev.inputTokens += input;
    prev.outputTokens += output;
    prev.cachedTokens += cached;
    prev.rows += 1;
    buckets.set(rawModel, prev);
  }

  const lines: WorkloadLine[] = [];
  let idx = 0;
  for (const b of buckets.values()) {
    const mapped = mapRawModelName(b.rawModel);
    const totalInput = Math.max(1, b.inputTokens);
    const avgIn = Math.max(1, Math.round(totalInput / Math.max(1, b.requests)));
    const avgOut = Math.max(0, Math.round(b.outputTokens / Math.max(1, b.requests)));
    const cachedPct = Math.min(95, Math.round((b.cachedTokens / totalInput) * 100));

    lines.push({
      id: `csv_${++idx}_${Date.now().toString(36)}`,
      name: `Imported: ${b.rawModel}`,
      provider: mapped.provider,
      modelId: mapped.modelId,
      requestsPerMonth: Math.max(1, Math.round(b.requests)),
      avgInputTokens: avgIn,
      avgOutputTokens: avgOut,
      taskType: "chat",
      qualityRequirement: "good_enough",
      cachedPrefixPct: cachedPct,
      batchablePct: 0,
      inferredFields: ["taskType", "qualityRequirement", "batchablePct"],
    });
  }

  if (lines.length === 0) {
    return { lines: [], warning: "No valid usage rows found in that CSV file." };
  }

  return { lines };
}
