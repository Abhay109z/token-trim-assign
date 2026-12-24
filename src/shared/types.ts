import { z } from "zod";

export const ProviderIdSchema = z.enum([
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "meta_hosted",
]);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export const TaskTypeSchema = z.enum([
  "chat",
  "classification",
  "summarisation",
  "code_generation",
  "rag_qa",
  "agentic",
]);
export type TaskType = z.infer<typeof TaskTypeSchema>;

export const QualityRequirementSchema = z.enum([
  "frontier",
  "good_enough",
  "cheapest",
]);
export type QualityRequirement = z.infer<typeof QualityRequirementSchema>;

export const QualityTierSchema = z.enum(["frontier", "strong", "efficient"]);
export type QualityTier = z.infer<typeof QualityTierSchema>;

export const ModelSizeClassSchema = z.enum(["flagship", "mid", "small"]);
export type ModelSizeClass = z.infer<typeof ModelSizeClassSchema>;

export const WorkloadFieldKeySchema = z.enum([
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
]);
export type WorkloadFieldKey = z.infer<typeof WorkloadFieldKeySchema>;

export const WorkloadLineSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  provider: ProviderIdSchema,
  modelId: z.string().min(1).max(80),
  requestsPerMonth: z.number().finite().min(1).max(1_000_000_000),
  avgInputTokens: z.number().finite().min(1).max(2_000_000),
  avgOutputTokens: z.number().finite().min(0).max(200_000),
  taskType: TaskTypeSchema,
  qualityRequirement: QualityRequirementSchema,
  cachedPrefixPct: z.number().finite().min(0).max(95),
  batchablePct: z.number().finite().min(0).max(100),
  inferredFields: z.array(WorkloadFieldKeySchema).optional(),
});
export type WorkloadLine = z.infer<typeof WorkloadLineSchema>;

export const IntakeResponseSchema = z.object({
  lines: z.array(WorkloadLineSchema).min(1).max(12),
  summary: z.string().max(400),
  assumptions: z.array(z.string().max(240)).max(8),
});
export type IntakeResponse = z.infer<typeof IntakeResponseSchema>;

export const SpendBandSchema = z.enum([
  "under_500",
  "500_2k",
  "2k_10k",
  "10k_50k",
  "over_50k",
]);
export type SpendBand = z.infer<typeof SpendBandSchema>;

export const LeadCaptureRequestSchema = z.object({
  reportId: z.string().min(4).max(64),
  email: z.string().email().max(180),
  companyName: z.string().max(120).optional().default(""),
  role: z.string().max(100).optional().default(""),
  spendBand: SpendBandSchema.optional().default("2k_10k"),
  intent: z.enum(["save_report", "book_call", "price_alerts"]).default("save_report"),
});
export type LeadCaptureRequest = z.infer<typeof LeadCaptureRequestSchema>;

export interface ModelSpec {
  id: string;
  provider: ProviderId;
  providerLabel: string;
  hostLabel?: string;
  displayName: string;
  sizeClass: ModelSizeClass;
  inputPer1M: number;
  outputPer1M: number;
  supportsCaching: boolean;
  /** Multiplier applied to base input price when writing prefix to cache (e.g. 1.25 for Anthropic 5m TTL, 1.0 for automatic prefix caching) */
  cacheWriteMultiplier: number;
  /** Cost per 1M tokens for reading a cached prefix */
  cacheReadPer1M: number;
  minCacheTokens: number;
  /** Assumed fraction of repeated-prefix calls that hit a warm cache */
  assumedCacheHitRate: number;
  supportsBatch: boolean;
  /** Fraction discount off standard input/output price (e.g. 0.50 = 50% off) */
  batchDiscount: number;
  batchLabel: string;
  contextWindow: number;
  /** Benchmark-backed quality tier per task type */
  taskTiers: Record<TaskType, QualityTier>;
  pricingUrl: string;
  checkedDate: string;
  benchmarkSource: string;
  benchmarkNote: string;
}

export interface LeverStep {
  id: "downgrade" | "routing" | "caching" | "batch" | "committed";
  label: string;
  order: number;
  costBefore: number;
  costAfter: number;
  savings: number;
  applied: boolean;
  explanation: string;
}

export interface ModelComparisonOption {
  modelId: string;
  displayName: string;
  provider: ProviderId;
  providerLabel: string;
  sizeClass: ModelSizeClass;
  qualityTier: QualityTier;
  monthlyCostAtList: number;
  monthlyCostAfterLevers: number;
  savingsVsCurrent: number;
  meetsRequirement: boolean;
  isCurrent: boolean;
  isRecommended: boolean;
  tradeoff: string;
  pricingUrl: string;
}

export interface LineOptimizationResult {
  line: WorkloadLine;
  currentModel: ModelSpec;
  recommendedModel: ModelSpec;
  routingModel: ModelSpec | null;
  routingEasySharePct: number;
  currentMonthlyCost: number;
  selfServeOptimizedCost: number;
  committedOptimizedCost: number;
  monthlySavingsSelfServe: number;
  monthlySavingsTotal: number;
  annualSavingsSelfServe: number;
  annualSavingsTotal: number;
  pctSavingsSelfServe: number;
  pctSavingsTotal: number;
  levers: LeverStep[];
  oneSentenceReason: string;
  topOptions: ModelComparisonOption[];
}

export interface OptimizationReport {
  id?: string;
  createdAt: string;
  pricingCheckedDate: string;
  totalCurrentMonthly: number;
  totalSelfServeMonthly: number;
  totalCommittedMonthly: number;
  totalMonthlySavingsSelfServe: number;
  totalMonthlySavingsWithCommitted: number;
  totalAnnualSavingsSelfServe: number;
  totalAnnualSavingsWithCommitted: number;
  savingsPctSelfServe: number;
  savingsPctWithCommitted: number;
  leverTotals: {
    downgrade: number;
    routing: number;
    caching: number;
    batch: number;
    committed: number;
  };
  tierBucket: "high_savings" | "moderate_savings" | "already_efficient";
  methodologyNotes: string[];
  lines: LineOptimizationResult[];
}

export const TASK_LABELS: Record<TaskType, string> = {
  chat: "Chat & Support",
  classification: "Classification & Extraction",
  summarisation: "Summarisation",
  code_generation: "Code Generation",
  rag_qa: "RAG & Q&A",
  agentic: "Agentic & Multi-Step",
};

export const QUALITY_LABELS: Record<QualityRequirement, string> = {
  frontier: "Must stay frontier",
  good_enough: "Good enough is fine",
  cheapest: "Cheapest that works",
};

export const TIER_LABELS: Record<QualityTier, string> = {
  frontier: "Frontier",
  strong: "Strong",
  efficient: "Efficient",
};

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google (Gemini)",
  mistral: "Mistral",
  deepseek: "DeepSeek",
  meta_hosted: "Llama (Groq / Together)",
};

export const SPEND_BAND_LABELS: Record<SpendBand, string> = {
  under_500: "Under $500 / mo",
  "500_2k": "$500 – $2,000 / mo",
  "2k_10k": "$2,000 – $10,000 / mo",
  "10k_50k": "$10,000 – $50,000 / mo",
  over_50k: "Over $50,000 / mo",
};
