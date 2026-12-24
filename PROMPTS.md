# Prompts & Output Schema

The plain-English intake endpoint (`POST /api/intake` in `server/gemini.ts`) is the **only** place in TokenTrim where an LLM is called. It runs `gemini-helium` with `generation_config: { thinking_level: "low" }`, `store: false`, and strict JSON Schema `response_format`.

## System instruction (verbatim from `server/gemini.ts`)

```text
You convert plain-English descriptions of LLM API workloads into structured workload lines for a deterministic cost calculator.

RULES:
- Return JSON strictly matching the schema. Do NOT calculate prices or dollar savings.
- Only use modelId values from the provided catalog list: gpt-5.4, gpt-4.1, gpt-4.1-mini, gpt-4.1-nano, claude-opus-5.6, claude-sonnet-5.6, claude-haiku-5.5, gemini-pro, gemini-flash, gemini-flash-lite, mistral-large-3, mistral-small-4, ministral-3, deepseek-v4-pro, deepseek-v4.1-flash, deepseek-v4.1-flash-offpeak, llama-3.3-70b-together, llama-3.3-70b-groq, llama-3.1-8b-groq.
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
- Keep summary concise (1 sentence) and assumptions concrete (max 4 short bullets).
```

## Output JSON schema

Passed via `response_format: { type: "text", mime_type: "application/json", schema }` and re-verified server-side using Zod (`IntakeResponseSchema` in `src/shared/types.ts`):

- `summary`: `string` (1 sentence)
- `assumptions`: `string[]` (short bullets explaining guessed defaults)
- `lines`: `Array<{ name, provider, modelId, requestsPerMonth, avgInputTokens, avgOutputTokens, taskType, qualityRequirement, cachedPrefixPct, batchablePct, inferredFields }>`

## Why this prompt is structured this way

- **Catalog allowlist inside both schema enum and system instruction:** Prevents invented model names like `gpt-4-turbo-latest` from breaking lookup tables.
- **Explicit `inferredFields` contract:** Users distrust opaque black-box estimates. Marking guessed token counts and percentages forces transparent review before cost calculation runs.
- **No pricing math permitted:** Eliminates hallucinated per-token rates or optimistic discounts.

## What didn't work in earlier iterations

1. **Unconstrained JSON without catalog enum:** The model returned descriptive strings like `"GPT-4 class"` or `"Claude 3.5 Sonnet"` directly in `modelId`, requiring brittle fuzzy matching. Adding the exact catalog enum fixed 95%+ of drift; `validateAndNormalizeIntakeOutput` still safely falls back to the provider's flagship if an unknown ID ever sneaks through.
2. **Omitting the "nightly job" rule:** Early outputs left `batchablePct: 0` on prompts mentioning "nightly batch tagging", missing half the available savings until the explicit async heuristic was added.
3. **Allowing high thinking depth:** Using default high reasoning doubled latency without improving field extraction accuracy; setting `thinking_level: "low"` cut response time and token cost materially.
