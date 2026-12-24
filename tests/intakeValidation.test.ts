import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { validateAndNormalizeIntakeOutput } from "../server/gemini.ts";

describe("LLM Intake Output Validation", () => {
  it("accepts and normalizes valid structured JSON including markdown fence stripping", () => {
    const raw = `\`\`\`json
{
  "summary": "Support bot and nightly ticket tagger",
  "assumptions": ["Estimated 3k input tokens for long system prompt"],
  "lines": [
    {
      "name": "Support bot",
      "provider": "openai",
      "modelId": "gpt-4.1",
      "requestsPerMonth": 40000,
      "avgInputTokens": 3000,
      "avgOutputTokens": 400,
      "taskType": "chat",
      "qualityRequirement": "good_enough",
      "cachedPrefixPct": 70,
      "batchablePct": 0,
      "inferredFields": ["avgInputTokens", "avgOutputTokens", "cachedPrefixPct"]
    }
  ]
}
\`\`\``;

    const result = validateAndNormalizeIntakeOutput(raw);
    assert.equal(result.lines.length, 1);
    assert.equal(result.lines[0].provider, "openai");
    assert.equal(result.lines[0].modelId, "gpt-4.1");
    assert.deepEqual(result.lines[0].inferredFields, [
      "avgInputTokens",
      "avgOutputTokens",
      "cachedPrefixPct",
    ]);
  });

  it("rejects malformed JSON and invalid task/provider payloads cleanly", () => {
    assert.throws(() => validateAndNormalizeIntakeOutput("not json at all"), /INVALID_JSON/);

    assert.throws(
      () =>
        validateAndNormalizeIntakeOutput(
          JSON.stringify({ summary: "Empty", assumptions: [], lines: [] }),
        ),
      /MISSING_LINES/,
    );

    assert.throws(
      () =>
        validateAndNormalizeIntakeOutput(
          JSON.stringify({
            summary: "Bad provider",
            assumptions: [],
            lines: [
              {
                name: "Job",
                provider: "unknown_co",
                modelId: "magic-llm",
                requestsPerMonth: 1000,
                avgInputTokens: 500,
                avgOutputTokens: 100,
                taskType: "chat",
                qualityRequirement: "good_enough",
                cachedPrefixPct: 0,
                batchablePct: 0,
                inferredFields: [],
              },
            ],
          }),
        ),
      /INVALID_PROVIDER/,
    );
  });

  it("marks modelId as inferred when normalizing an unrecognized model ID inside a valid provider", () => {
    const raw = JSON.stringify({
      summary: "Parsed Anthropic job",
      assumptions: [],
      lines: [
        {
          name: "Doc summary",
          provider: "anthropic",
          modelId: "claude-2-legacy",
          requestsPerMonth: 5000,
          avgInputTokens: 2000,
          avgOutputTokens: 300,
          taskType: "summarisation",
          qualityRequirement: "good_enough",
          cachedPrefixPct: 40,
          batchablePct: 50,
          inferredFields: ["avgOutputTokens"],
        },
      ],
    });

    const result = validateAndNormalizeIntakeOutput(raw);
    assert.equal(result.lines[0].provider, "anthropic");
    assert.ok(result.lines[0].inferredFields?.includes("modelId"));
  });
});
