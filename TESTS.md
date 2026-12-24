# Tests

Run the full automated test suite with:

```bash
npm test
```

Underlying command: `node --import tsx --test tests/*.test.ts`

## Test inventory (11 tests)

### `tests/costEngine.test.ts` (8 tests)
1. **Raw monthly cost accuracy** — verifies `calcRawMonthlyCost` computes exact USD spend from published per-1M input/output token rates.
2. **Zero double-counting invariant** — proves sequential lever chaining (`costBefore === prev.costAfter`) and confirms `baseline - sum(leverSavings) === finalCommittedCost` with no negative spend or savings exceeding baseline.
3. **Prompt cache minimum threshold** — confirms caching savings stay `$0` when a repeated prefix falls below the model's minimum token threshold.
4. **No cache/batch overlap on 100% async traffic** — verifies prompt caching does not double-count on traffic already receiving 100% batch pricing.
5. **Quality requirement guardrails** — ensures `"must stay frontier"` workloads never recommend a sub-frontier model.
6. **Honest already-efficient classification** — confirms lean workloads under `$50/mo` self-serve savings land in `tierBucket: "already_efficient"`.
7. **High-savings classification** — confirms workloads with `>= $1,000/mo` total savings land in `tierBucket: "high_savings"`.
8. **CSV usage import aggregation** — verifies OpenAI/Anthropic-style CSV rows aggregate accurately by model and normalize provider/model IDs.

### `tests/intakeValidation.test.ts` (3 tests)
9. **Valid structured JSON + markdown fence stripping** — confirms valid Gemini JSON output passes Zod validation and preserves `inferredFields`.
10. **Malformed JSON & invalid enum rejection** — verifies invalid JSON, empty `lines`, and unknown providers throw typed errors so the server triggers graceful manual-form fallback.
11. **Model ID normalization fallback** — confirms an unknown `modelId` under a valid provider normalizes safely to that provider's catalog fallback and flags `modelId` as inferred.
