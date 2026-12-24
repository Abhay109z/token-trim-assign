import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calcRawMonthlyCost,
  generateOptimizationReport,
  optimizeWorkloadLine,
} from "../src/shared/costEngine.ts";
import { MODEL_BY_ID } from "../src/shared/catalog.ts";
import { parseUsageCsv } from "../src/shared/csvImport.ts";
import type { WorkloadLine } from "../src/shared/types.ts";

describe("Cost Engine", () => {
  it("computes raw monthly token cost accurately from published per-1M rates", () => {
    const gpt41 = MODEL_BY_ID["gpt-4.1"]; // $2 in, $8 out
    const cost = calcRawMonthlyCost(gpt41, 100_000, 1_000, 500);
    // 100M input * $2 = $200, 50M output * $8 = $400 -> $600
    assert.ok(Math.abs(cost - 600) < 1e-6, `Expected 600, got ${cost}`);
  });

  it("proves sequential levers never double-count and balance to the baseline", () => {
    const line: WorkloadLine = {
      id: "t_no_double_count",
      name: "Support chat with long prefix & partial async",
      provider: "anthropic",
      modelId: "claude-opus-5.6",
      requestsPerMonth: 50_000,
      avgInputTokens: 4_000,
      avgOutputTokens: 600,
      taskType: "chat",
      qualityRequirement: "good_enough",
      cachedPrefixPct: 75,
      batchablePct: 40,
    };

    const result = optimizeWorkloadLine(line);
    const totalLeverSavings = result.levers.reduce((sum, l) => sum + l.savings, 0);

    // Invariant: baseline - sum(all lever savings) === committedOptimizedCost
    assert.ok(
      Math.abs(result.currentMonthlyCost - totalLeverSavings - result.committedOptimizedCost) < 1e-5,
      "Sum of lever savings must equal baseline minus final cost with zero double counting",
    );

    // Sequential chaining check: lever[i].costBefore === lever[i-1].costAfter
    for (let i = 1; i < result.levers.length; i++) {
      assert.ok(
        Math.abs(result.levers[i].costBefore - result.levers[i - 1].costAfter) < 1e-5,
        `Lever ${result.levers[i].id} costBefore must equal previous costAfter`,
      );
    }

    // Never recommends negative costs or savings exceeding current spend
    assert.ok(result.selfServeOptimizedCost >= 0);
    assert.ok(result.committedOptimizedCost >= 0);
    assert.ok(result.monthlySavingsTotal <= result.currentMonthlyCost + 1e-5);
  });

  it("skips prompt caching when repeated prefix is below model minimum cache threshold", () => {
    const line: WorkloadLine = {
      id: "t_small_prefix",
      name: "Short prompt extraction",
      provider: "openai",
      modelId: "gpt-4.1",
      requestsPerMonth: 100_000,
      avgInputTokens: 500, // Even at 50% repeated = 250 tokens (< 512/1024 minimum)
      avgOutputTokens: 50,
      taskType: "classification",
      qualityRequirement: "frontier",
      cachedPrefixPct: 50,
      batchablePct: 0,
    };

    const result = optimizeWorkloadLine(line);
    const cacheLever = result.levers.find((l) => l.id === "caching");
    assert.ok(cacheLever);
    assert.equal(cacheLever.savings, 0);
  });

  it("skips prompt caching when 100% of traffic is marked batchable to prevent overlapping discounts", () => {
    const line: WorkloadLine = {
      id: "t_batch_only",
      name: "Nightly batch job",
      provider: "openai",
      modelId: "gpt-4.1",
      requestsPerMonth: 50_000,
      avgInputTokens: 4_000,
      avgOutputTokens: 200,
      taskType: "summarisation",
      qualityRequirement: "frontier",
      cachedPrefixPct: 80,
      batchablePct: 100,
    };

    const result = optimizeWorkloadLine(line);
    const cacheLever = result.levers.find((l) => l.id === "caching");
    const batchLever = result.levers.find((l) => l.id === "batch");
    assert.ok(cacheLever && batchLever);
    assert.equal(cacheLever.savings, 0, "Cache must not double-count on 100% batch traffic");
    assert.ok(batchLever.savings > 0, "Batch discount should apply");
  });

  it("respects 'must stay frontier' requirement when selecting recommended model", () => {
    const line: WorkloadLine = {
      id: "t_frontier_only",
      name: "Complex coding pipeline",
      provider: "anthropic",
      modelId: "claude-opus-5.6",
      requestsPerMonth: 10_000,
      avgInputTokens: 5_000,
      avgOutputTokens: 1_000,
      taskType: "code_generation",
      qualityRequirement: "frontier",
      cachedPrefixPct: 50,
      batchablePct: 0,
    };

    const result = optimizeWorkloadLine(line);
    assert.equal(
      result.recommendedModel.taskTiers.code_generation,
      "frontier",
      "Recommended model must stay in frontier tier for code_generation",
    );
  });

  it("flags an already-efficient workload honestly when self-serve savings are under $50/mo", () => {
    const report = generateOptimizationReport([
      {
        id: "t_efficient",
        name: "Tiny classifier on Groq 8B",
        provider: "meta_hosted",
        modelId: "llama-3.1-8b-groq",
        requestsPerMonth: 100_000,
        avgInputTokens: 300,
        avgOutputTokens: 20,
        taskType: "classification",
        qualityRequirement: "cheapest",
        cachedPrefixPct: 0,
        batchablePct: 0,
      },
    ]);

    assert.equal(report.tierBucket, "already_efficient");
    assert.ok(report.totalMonthlySavingsSelfServe < 50);
  });

  it("classifies high-savings workloads (>= $1,000/mo total savings) into high_savings bucket", () => {
    const report = generateOptimizationReport([
      {
        id: "t_high",
        name: "Large support workload on Opus",
        provider: "anthropic",
        modelId: "claude-opus-5.6",
        requestsPerMonth: 100_000,
        avgInputTokens: 3_000,
        avgOutputTokens: 500,
        taskType: "chat",
        qualityRequirement: "good_enough",
        cachedPrefixPct: 60,
        batchablePct: 20,
      },
    ]);

    assert.equal(report.tierBucket, "high_savings");
    assert.ok(report.totalMonthlySavingsWithCommitted >= 1000);
  });

  it("imports OpenAI/Anthropic style usage CSV rows cleanly and aggregates by model", () => {
    const csv = [
      "date,model,requests,input_tokens,output_tokens,cache_read_tokens",
      "2026-12-01,gpt-4.1-mini,1000,1500000,300000,500000",
      "2026-12-02,gpt-4.1-mini,1500,2000000,400000,1000000",
      "2026-12-02,claude-sonnet-4,500,1000000,200000,0",
    ].join("\n");

    const parsed = parseUsageCsv(csv);
    assert.equal(parsed.warning, undefined);
    assert.equal(parsed.lines.length, 2);
    assert.equal(parsed.lines[0].requestsPerMonth, 2500);
    assert.equal(parsed.lines[0].provider, "openai");
    assert.equal(parsed.lines[1].provider, "anthropic");
  });
});
