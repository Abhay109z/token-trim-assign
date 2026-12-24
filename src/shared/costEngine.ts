import {
  METERLINE_COMMITTED_DISCOUNT,
  MODEL_BY_ID,
  MODEL_CATALOG,
  PRICING_CHECKED_DATE,
  ROUTING_EASY_SHARE_BY_TASK,
  getFallbackModel,
} from "./catalog.ts";
import type {
  LeverStep,
  LineOptimizationResult,
  ModelComparisonOption,
  ModelSpec,
  OptimizationReport,
  QualityRequirement,
  QualityTier,
  TaskType,
  WorkloadLine,
} from "./types.ts";

const TIER_RANK: Record<QualityTier, number> = {
  efficient: 1,
  strong: 2,
  frontier: 3,
};

const REQ_MIN_RANK: Record<QualityRequirement, number> = {
  cheapest: 1,
  good_enough: 2,
  frontier: 3,
};

export function meetsQualityRequirement(
  model: ModelSpec,
  taskType: TaskType,
  requirement: QualityRequirement,
): boolean {
  const tier = model.taskTiers[taskType];
  return TIER_RANK[tier] >= REQ_MIN_RANK[requirement];
}

export function calcRawMonthlyCost(
  model: ModelSpec,
  requestsPerMonth: number,
  avgInputTokens: number,
  avgOutputTokens: number,
): number {
  const inputM = (requestsPerMonth * avgInputTokens) / 1_000_000;
  const outputM = (requestsPerMonth * avgOutputTokens) / 1_000_000;
  return inputM * model.inputPer1M + outputM * model.outputPer1M;
}

/**
 * Calculates prompt caching savings strictly on the non-batch share of traffic
 * to prevent double-counting cache discounts and batch discounts on the same tokens.
 * Amortizes cache write premiums across the assumed warm-cache hit rate.
 */
function calcCacheSavingsForModel(
  model: ModelSpec,
  requestsPerMonth: number,
  avgInputTokens: number,
  cachedPrefixPct: number,
  realtimeShare: number,
): { savings: number; note: string } {
  const prefixTokens = avgInputTokens * (cachedPrefixPct / 100);
  if (cachedPrefixPct <= 0) {
    return { savings: 0, note: "No repeated prefix configured (0%)." };
  }
  if (!model.supportsCaching) {
    return {
      savings: 0,
      note: `${model.displayName} does not offer discounted prompt caching.`,
    };
  }
  if (prefixTokens < model.minCacheTokens) {
    return {
      savings: 0,
      note: `Repeated prefix (~${Math.round(prefixTokens)} tokens) is below ${model.displayName}'s ${model.minCacheTokens}-token cache minimum.`,
    };
  }
  if (realtimeShare <= 0) {
    return {
      savings: 0,
      note: "100% of traffic is marked batchable; batch pricing is applied instead of stacking cache discounts.",
    };
  }

  const hitRate = model.assumedCacheHitRate;
  const missRate = 1 - hitRate;
  const eligiblePrefixM = (requestsPerMonth * realtimeShare * prefixTokens) / 1_000_000;
  const basePrefixCost = eligiblePrefixM * model.inputPer1M;
  const cachedPrefixCost =
    eligiblePrefixM *
    (hitRate * model.cacheReadPer1M + missRate * model.inputPer1M * model.cacheWriteMultiplier);

  const savings = Math.max(0, basePrefixCost - cachedPrefixCost);
  return {
    savings,
    note: `Applied to real-time share (${Math.round(realtimeShare * 100)}%) of the ${Math.round(prefixTokens).toLocaleString()}-token prefix on ${model.displayName} at ${Math.round(hitRate * 100)}% warm hit rate.`,
  };
}

function calcBatchSavingsForModel(
  model: ModelSpec,
  requestsPerMonth: number,
  avgInputTokens: number,
  avgOutputTokens: number,
  batchShare: number,
): { savings: number; note: string } {
  if (batchShare <= 0) {
    return { savings: 0, note: "0% of traffic can wait up to 24 hours." };
  }
  if (!model.supportsBatch || model.batchDiscount <= 0) {
    return {
      savings: 0,
      note: `${model.displayName} has no async batch discount tier.`,
    };
  }

  const batchBaseCost =
    calcRawMonthlyCost(model, requestsPerMonth, avgInputTokens, avgOutputTokens) * batchShare;
  const savings = batchBaseCost * model.batchDiscount;
  return {
    savings,
    note: `${Math.round(model.batchDiscount * 100)}% off ${Math.round(batchShare * 100)}% async volume via ${model.batchLabel}.`,
  };
}

function getCheapestMeetingModel(
  line: WorkloadLine,
  candidates: ModelSpec[] = MODEL_CATALOG,
): ModelSpec {
  const eligible = candidates.filter((m) =>
    meetsQualityRequirement(m, line.taskType, line.qualityRequirement),
  );
  const pool = eligible.length > 0 ? eligible : candidates;
  return [...pool].sort(
    (a, b) =>
      calcRawMonthlyCost(a, line.requestsPerMonth, line.avgInputTokens, line.avgOutputTokens) -
      calcRawMonthlyCost(b, line.requestsPerMonth, line.avgInputTokens, line.avgOutputTokens),
  )[0];
}

function getCheapestRoutingTarget(line: WorkloadLine, primaryModel: ModelSpec): ModelSpec | null {
  // Only route if primary model is NOT already in the efficient tier
  if (primaryModel.taskTiers[line.taskType] === "efficient") {
    return null;
  }
  // Pick the cheapest efficient model across the catalog (excluding primary itself)
  const sorted = [...MODEL_CATALOG]
    .filter((m) => m.id !== primaryModel.id)
    .sort(
      (a, b) =>
        calcRawMonthlyCost(a, line.requestsPerMonth, line.avgInputTokens, line.avgOutputTokens) -
        calcRawMonthlyCost(b, line.requestsPerMonth, line.avgInputTokens, line.avgOutputTokens),
    );
  const best = sorted[0];
  if (!best) return null;
  const primaryCost = calcRawMonthlyCost(
    primaryModel,
    line.requestsPerMonth,
    line.avgInputTokens,
    line.avgOutputTokens,
  );
  const targetCost = calcRawMonthlyCost(
    best,
    line.requestsPerMonth,
    line.avgInputTokens,
    line.avgOutputTokens,
  );
  return targetCost < primaryCost ? best : null;
}

/**
 * Evaluates a single candidate model with caching + batch (no downgrade/routing)
 * so the Top 3 comparison table shows fair apples-to-apples optimized spend.
 */
function calcOptimizedCostForSingleModel(
  model: ModelSpec,
  line: WorkloadLine,
): number {
  const base = calcRawMonthlyCost(
    model,
    line.requestsPerMonth,
    line.avgInputTokens,
    line.avgOutputTokens,
  );
  const batchShare = Math.min(1, Math.max(0, line.batchablePct / 100));
  const realtimeShare = 1 - batchShare;
  const cache = calcCacheSavingsForModel(
    model,
    line.requestsPerMonth,
    line.avgInputTokens,
    line.cachedPrefixPct,
    realtimeShare,
  );
  const batch = calcBatchSavingsForModel(
    model,
    line.requestsPerMonth,
    line.avgInputTokens,
    line.avgOutputTokens,
    batchShare,
  );
  return Math.max(0, base - cache.savings - batch.savings);
}

function buildTradeoffNote(
  candidate: ModelSpec,
  current: ModelSpec,
  taskType: TaskType,
  meets: boolean,
): string {
  const tier = candidate.taskTiers[taskType];
  if (candidate.id === current.id) {
    return "Your current baseline model; apply caching and batching if staying put.";
  }
  if (!meets) {
    return `Lower quality tier (${tier}) than requested — consider only after running evals.`;
  }
  if (candidate.provider === "deepseek" && candidate.id.includes("offpeak")) {
    return "Requires scheduling requests outside peak UTC hours; best for async queues.";
  }
  if (candidate.provider === "meta_hosted") {
    return "Open-weight model via hosted inference; avoids proprietary lock-in, no native prefix cache discount.";
  }
  if (candidate.provider === "mistral" && !candidate.supportsCaching) {
    return "Low flat list rate, though prompt caching is unavailable for large shared prefixes.";
  }
  if (tier === "frontier") {
    return "Maintains frontier-tier capability for this task while lowering per-token spend.";
  }
  if (tier === "strong") {
    return "Strong everyday quality for this task; validate edge-case prompts before full cutover.";
  }
  return "Lowest cost option for high-volume simple traffic; spot-check complex inputs.";
}

export function optimizeWorkloadLine(line: WorkloadLine): LineOptimizationResult {
  const currentModel = MODEL_BY_ID[line.modelId] ?? getFallbackModel(line.provider);
  const currentMonthlyCost = calcRawMonthlyCost(
    currentModel,
    line.requestsPerMonth,
    line.avgInputTokens,
    line.avgOutputTokens,
  );

  // STEP 1: Model downgrade (strictly cheapest model meeting required quality tier)
  const cheapestEligible = getCheapestMeetingModel(line);
  const cheapestEligibleCost = calcRawMonthlyCost(
    cheapestEligible,
    line.requestsPerMonth,
    line.avgInputTokens,
    line.avgOutputTokens,
  );
  const shouldDowngrade =
    cheapestEligible.id !== currentModel.id && cheapestEligibleCost < currentMonthlyCost;
  const recommendedModel = shouldDowngrade ? cheapestEligible : currentModel;
  const afterDowngradeCost = shouldDowngrade ? cheapestEligibleCost : currentMonthlyCost;
  const downgradeSavings = Math.max(0, currentMonthlyCost - afterDowngradeCost);

  // STEP 2: Routing (applied on the surviving model if it is above efficient tier)
  const routingMeta = ROUTING_EASY_SHARE_BY_TASK[line.taskType];
  const routingModel = getCheapestRoutingTarget(line, recommendedModel);
  const routingShare = routingModel ? routingMeta.share : 0;
  const primaryShare = 1 - routingShare;

  let routingSavings = 0;
  if (routingModel && routingShare > 0) {
    const primaryAtEasyCost = afterDowngradeCost * routingShare;
    const routedEasyCost =
      calcRawMonthlyCost(
        routingModel,
        line.requestsPerMonth,
        line.avgInputTokens,
        line.avgOutputTokens,
      ) * routingShare;
    routingSavings = Math.max(0, primaryAtEasyCost - routedEasyCost);
  }
  const afterRoutingCost = Math.max(0, afterDowngradeCost - routingSavings);

  // STEP 3: Prompt Caching (applied strictly to the SURVIVING routed model mix and ONLY on non-batch share)
  const batchShare = Math.min(1, Math.max(0, line.batchablePct / 100));
  const realtimeShare = 1 - batchShare;

  const primaryCache = calcCacheSavingsForModel(
    recommendedModel,
    line.requestsPerMonth * primaryShare,
    line.avgInputTokens,
    line.cachedPrefixPct,
    realtimeShare,
  );
  const routedCache =
    routingModel && routingShare > 0
      ? calcCacheSavingsForModel(
          routingModel,
          line.requestsPerMonth * routingShare,
          line.avgInputTokens,
          line.cachedPrefixPct,
          realtimeShare,
        )
      : { savings: 0, note: "" };

  const cachingSavings = Math.min(afterRoutingCost, primaryCache.savings + routedCache.savings);
  const afterCachingCost = Math.max(0, afterRoutingCost - cachingSavings);

  // STEP 4: Batch Pricing (applied strictly to the async batchShare of the surviving model mix)
  const primaryBatch = calcBatchSavingsForModel(
    recommendedModel,
    line.requestsPerMonth * primaryShare,
    line.avgInputTokens,
    line.avgOutputTokens,
    batchShare,
  );
  const routedBatch =
    routingModel && routingShare > 0
      ? calcBatchSavingsForModel(
          routingModel,
          line.requestsPerMonth * routingShare,
          line.avgInputTokens,
          line.avgOutputTokens,
          batchShare,
        )
      : { savings: 0, note: "" };

  const batchSavings = Math.min(afterCachingCost, primaryBatch.savings + routedBatch.savings);
  const selfServeOptimizedCost = Math.max(0, afterCachingCost - batchSavings);

  // STEP 5: Committed Capacity (flat 20% off remaining post-optimization list spend)
  const committedSavings = selfServeOptimizedCost * METERLINE_COMMITTED_DISCOUNT;
  const committedOptimizedCost = Math.max(0, selfServeOptimizedCost - committedSavings);

  const levers: LeverStep[] = [
    {
      id: "downgrade",
      label: "Model downgrade",
      order: 1,
      costBefore: currentMonthlyCost,
      costAfter: afterDowngradeCost,
      savings: downgradeSavings,
      applied: downgradeSavings > 0.01,
      explanation: shouldDowngrade
        ? `Switch from ${currentModel.displayName} to ${recommendedModel.displayName}, the cheapest model meeting your ${line.qualityRequirement.replace("_", " ")} bar for this task.`
        : `${currentModel.displayName} is already the lowest-cost model meeting your quality requirement.`,
    },
    {
      id: "routing",
      label: "Smart routing",
      order: 2,
      costBefore: afterDowngradeCost,
      costAfter: afterRoutingCost,
      savings: routingSavings,
      applied: routingSavings > 0.01,
      explanation: routingModel
        ? `Route ${Math.round(routingShare * 100)}% of simpler requests to ${routingModel.displayName}, keeping ${Math.round(primaryShare * 100)}% on ${recommendedModel.displayName}. ${routingMeta.reason}`
        : `${recommendedModel.displayName} is already in the efficient tier, so offloading adds no extra savings.`,
    },
    {
      id: "caching",
      label: "Prompt caching",
      order: 3,
      costBefore: afterRoutingCost,
      costAfter: afterCachingCost,
      savings: cachingSavings,
      applied: cachingSavings > 0.01,
      explanation:
        routingModel && routedCache.savings > 0.01
          ? `${primaryCache.note} Routed share: ${routedCache.note}`
          : primaryCache.note,
    },
    {
      id: "batch",
      label: "Batch pricing",
      order: 4,
      costBefore: afterCachingCost,
      costAfter: selfServeOptimizedCost,
      savings: batchSavings,
      applied: batchSavings > 0.01,
      explanation:
        routingModel && routedBatch.savings > 0.01
          ? `${primaryBatch.note} Routed share: ${routedBatch.note}`
          : primaryBatch.note,
    },
    {
      id: "committed",
      label: "Committed capacity (Meterline 20%)",
      order: 5,
      costBefore: selfServeOptimizedCost,
      costAfter: committedOptimizedCost,
      savings: committedSavings,
      applied: committedSavings > 0.01,
      explanation: "Flat 20% assumed committed-use discount applied only after self-serve optimizations so discounts never stack unfairly.",
    },
  ];

  // Build top 3 comparison options (always include recommended + next 2 best eligible models)
  const eligibleModels = MODEL_CATALOG.filter((m) =>
    meetsQualityRequirement(m, line.taskType, line.qualityRequirement),
  );
  const pool = eligibleModels.length >= 3 ? eligibleModels : MODEL_CATALOG;

  const scored = pool.map((m): ModelComparisonOption => {
    const listCost = calcRawMonthlyCost(
      m,
      line.requestsPerMonth,
      line.avgInputTokens,
      line.avgOutputTokens,
    );
    const optCost = calcOptimizedCostForSingleModel(m, line);
    const meets = meetsQualityRequirement(m, line.taskType, line.qualityRequirement);
    return {
      modelId: m.id,
      displayName: m.displayName,
      provider: m.provider,
      providerLabel: m.providerLabel,
      sizeClass: m.sizeClass,
      qualityTier: m.taskTiers[line.taskType],
      monthlyCostAtList: listCost,
      monthlyCostAfterLevers: optCost,
      savingsVsCurrent: Math.max(0, currentMonthlyCost - optCost),
      meetsRequirement: meets,
      isCurrent: m.id === currentModel.id,
      isRecommended: m.id === recommendedModel.id,
      tradeoff: buildTradeoffNote(m, currentModel, line.taskType, meets),
      pricingUrl: m.pricingUrl,
    };
  });

  scored.sort((a, b) => a.monthlyCostAfterLevers - b.monthlyCostAfterLevers);
  const topOptions: ModelComparisonOption[] = [];
  const recOption = scored.find((o) => o.isRecommended);
  if (recOption) topOptions.push(recOption);
  for (const option of scored) {
    if (topOptions.length >= 3) break;
    if (!topOptions.some((x) => x.modelId === option.modelId)) {
      topOptions.push(option);
    }
  }

  const monthlySavingsSelfServe = Math.max(0, currentMonthlyCost - selfServeOptimizedCost);
  const monthlySavingsTotal = Math.max(0, currentMonthlyCost - committedOptimizedCost);

  let oneSentenceReason: string;
  if (monthlySavingsSelfServe < 1) {
    oneSentenceReason = `${currentModel.displayName} is already well-matched for this workload with no meaningful self-serve savings left at current list prices.`;
  } else if (shouldDowngrade && routingModel) {
    oneSentenceReason = `${recommendedModel.displayName} matches your quality bar for less, and routing ${Math.round(routingShare * 100)}% of simple traffic to ${routingModel.displayName} captures the rest without touching complex calls.`;
  } else if (shouldDowngrade) {
    oneSentenceReason = `Switching to ${recommendedModel.displayName} keeps your required quality tier while cutting base token rates${cachingSavings > 0.01 ? " and pairing with prefix caching" : ""}.`;
  } else if (cachingSavings >= batchSavings && cachingSavings > 0.01) {
    oneSentenceReason = `Your model choice already fits the quality bar; enabling prompt caching on the repeated prefix captures the biggest drop.`;
  } else if (batchSavings > 0.01) {
    oneSentenceReason = `Moving your ${Math.round(line.batchablePct)}% async traffic onto batch pricing cuts costs in half without changing model behavior.`;
  } else if (routingModel) {
    oneSentenceReason = `Keeping ${recommendedModel.displayName} for complex prompts while routing ${Math.round(routingShare * 100)}% of routine calls to ${routingModel.displayName} trims spend safely.`;
  } else {
    oneSentenceReason = `Minor tuning across existing API levers trims this line modestly without sacrificing quality.`;
  }

  return {
    line,
    currentModel,
    recommendedModel,
    routingModel,
    routingEasySharePct: Math.round(routingShare * 100),
    currentMonthlyCost,
    selfServeOptimizedCost,
    committedOptimizedCost,
    monthlySavingsSelfServe,
    monthlySavingsTotal,
    annualSavingsSelfServe: monthlySavingsSelfServe * 12,
    annualSavingsTotal: monthlySavingsTotal * 12,
    pctSavingsSelfServe:
      currentMonthlyCost > 0 ? (monthlySavingsSelfServe / currentMonthlyCost) * 100 : 0,
    pctSavingsTotal: currentMonthlyCost > 0 ? (monthlySavingsTotal / currentMonthlyCost) * 100 : 0,
    levers,
    oneSentenceReason,
    topOptions,
  };
}

export function generateOptimizationReport(lines: WorkloadLine[]): OptimizationReport {
  const results = lines.map(optimizeWorkloadLine);

  const totalCurrentMonthly = results.reduce((acc, r) => acc + r.currentMonthlyCost, 0);
  const totalSelfServeMonthly = results.reduce((acc, r) => acc + r.selfServeOptimizedCost, 0);
  const totalCommittedMonthly = results.reduce((acc, r) => acc + r.committedOptimizedCost, 0);

  const leverTotals = {
    downgrade: 0,
    routing: 0,
    caching: 0,
    batch: 0,
    committed: 0,
  };

  for (const r of results) {
    for (const lever of r.levers) {
      leverTotals[lever.id] += lever.savings;
    }
  }

  const totalMonthlySavingsSelfServe = Math.max(0, totalCurrentMonthly - totalSelfServeMonthly);
  const totalMonthlySavingsWithCommitted = Math.max(0, totalCurrentMonthly - totalCommittedMonthly);

  let tierBucket: OptimizationReport["tierBucket"];
  if (totalMonthlySavingsWithCommitted >= 1000) {
    tierBucket = "high_savings";
  } else if (totalMonthlySavingsSelfServe < 50) {
    tierBucket = "already_efficient";
  } else {
    tierBucket = "moderate_savings";
  }

  return {
    createdAt: new Date().toISOString(),
    pricingCheckedDate: PRICING_CHECKED_DATE,
    totalCurrentMonthly,
    totalSelfServeMonthly,
    totalCommittedMonthly,
    totalMonthlySavingsSelfServe,
    totalMonthlySavingsWithCommitted,
    totalAnnualSavingsSelfServe: totalMonthlySavingsSelfServe * 12,
    totalAnnualSavingsWithCommitted: totalMonthlySavingsWithCommitted * 12,
    savingsPctSelfServe:
      totalCurrentMonthly > 0 ? (totalMonthlySavingsSelfServe / totalCurrentMonthly) * 100 : 0,
    savingsPctWithCommitted:
      totalCurrentMonthly > 0 ? (totalMonthlySavingsWithCommitted / totalCurrentMonthly) * 100 : 0,
    leverTotals,
    tierBucket,
    methodologyNotes: [
      "Levers run sequentially so no dollar is counted twice: Model downgrade -> Smart routing -> Prompt caching -> Batch pricing -> Committed capacity (20% assumed Meterline discount).",
      "Prompt caching is computed on the surviving model's real cache read/write rates and ONLY on non-batchable traffic so cache and batch discounts never double-count the same tokens.",
      "Cache writes assume realistic warm-cache hit rates (88%–92%) when the repeated prefix meets the model's minimum cache token threshold.",
      "Batch pricing applies to the percentage of requests that can tolerate a 24-hour window on providers supporting Batch APIs or DeepSeek off-peak scheduling.",
    ],
    lines: results,
  };
}
