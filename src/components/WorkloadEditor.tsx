import type { FC } from "react";
import { Plus, Trash2, Copy, Calculator, RotateCcw } from "lucide-react";
import {
  MODEL_CATALOG,
  getModelsByProvider,
  MODEL_BY_ID,
} from "../shared/catalog.ts";
import { calcRawMonthlyCost } from "../shared/costEngine.ts";
import {
  PROVIDER_LABELS,
  QUALITY_LABELS,
  TASK_LABELS,
  type ProviderId,
  type QualityRequirement,
  type TaskType,
  type WorkloadFieldKey,
  type WorkloadLine,
} from "../shared/types.ts";

interface WorkloadEditorProps {
  lines: WorkloadLine[];
  intakeMeta: { summary: string; assumptions: string[] } | null;
  onChangeLines: (lines: WorkloadLine[]) => void;
  onCalculate: () => void;
  onResetDefaults: () => void;
  submitting: boolean;
}

const PROVIDERS: ProviderId[] = [
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "meta_hosted",
];

const TASKS: TaskType[] = [
  "chat",
  "classification",
  "summarisation",
  "code_generation",
  "rag_qa",
  "agentic",
];

const QUALITIES: QualityRequirement[] = ["frontier", "good_enough", "cheapest"];

function InferredTag({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="ml-1.5 text-[11px] font-medium text-amber-700" title="Estimated by parser — please review">
      (inferred)
    </span>
  );
}

function fmtUsd(val: number): string {
  return `$${val.toLocaleString("en-US", {
    minimumFractionDigits: val < 10 ? 2 : 0,
    maximumFractionDigits: val < 10 ? 2 : 0,
  })}`;
}

export const WorkloadEditor: FC<WorkloadEditorProps> = ({
  lines,
  intakeMeta,
  onChangeLines,
  onCalculate,
  onResetDefaults,
  submitting,
}) => {
  const updateLine = (index: number, patch: Partial<WorkloadLine>, clearField?: WorkloadFieldKey) => {
    const next = lines.map((line, i) => {
      if (i !== index) return line;
      const inferred = clearField
        ? (line.inferredFields ?? []).filter((f) => f !== clearField)
        : line.inferredFields;
      return { ...line, ...patch, inferredFields: inferred };
    });
    onChangeLines(next);
  };

  const addLine = () => {
    const newLine: WorkloadLine = {
      id: `line_${Date.now().toString(36)}_${lines.length + 1}`,
      name: `Workload line ${lines.length + 1}`,
      provider: "openai",
      modelId: "gpt-4.1-mini",
      requestsPerMonth: 25_000,
      avgInputTokens: 1_500,
      avgOutputTokens: 300,
      taskType: "classification",
      qualityRequirement: "good_enough",
      cachedPrefixPct: 40,
      batchablePct: 0,
    };
    onChangeLines([...lines, newLine]);
  };

  const duplicateLine = (index: number) => {
    const src = lines[index];
    const copy: WorkloadLine = {
      ...src,
      id: `line_${Date.now().toString(36)}_copy`,
      name: `${src.name} (copy)`,
    };
    const next = [...lines];
    next.splice(index + 1, 0, copy);
    onChangeLines(next);
  };

  const removeLine = (index: number) => {
    if (lines.length <= 1) return;
    onChangeLines(lines.filter((_, i) => i !== index));
  };

  const totalCurrentList = lines.reduce((sum, line) => {
    const model = MODEL_BY_ID[line.modelId] ?? MODEL_CATALOG[0];
    return (
      sum +
      calcRawMonthlyCost(
        model,
        Math.max(0, line.requestsPerMonth || 0),
        Math.max(0, line.avgInputTokens || 0),
        Math.max(0, line.avgOutputTokens || 0),
      )
    );
  }, 0);

  return (
    <section aria-labelledby="workload-heading" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 id="workload-heading" className="text-lg font-semibold text-slate-900">
            Review workload lines
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Changes save automatically in your browser. Adjust any inferred estimates before calculating.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-2 rounded-lg transition-colors min-h-[36px]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset sample
          </button>
          <button
            type="button"
            onClick={addLine}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-3 py-2 rounded-lg transition-colors whitespace-nowrap min-h-[36px]"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add workload line
          </button>
        </div>
      </div>

      {intakeMeta && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-slate-800">
          <p className="font-medium text-slate-900">{intakeMeta.summary}</p>
          {intakeMeta.assumptions.length > 0 && (
            <ul className="mt-1.5 list-disc list-inside text-xs text-slate-700 space-y-0.5">
              {intakeMeta.assumptions.map((a, idx) => (
                <li key={idx}>{a}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="space-y-4">
        {lines.map((line, index) => {
          const providerModels = getModelsByProvider(line.provider);
          const currentModel = MODEL_BY_ID[line.modelId] ?? providerModels[0] ?? MODEL_CATALOG[0];
          const lineMonthly = calcRawMonthlyCost(
            currentModel,
            Math.max(0, line.requestsPerMonth || 0),
            Math.max(0, line.avgInputTokens || 0),
            Math.max(0, line.avgOutputTokens || 0),
          );
          const inferred = new Set(line.inferredFields ?? []);

          return (
            <div
              key={line.id}
              className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
            >
              {/* Line header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex-1 min-w-0">
                  <label htmlFor={`name-${line.id}`} className="sr-only">
                    Workload line name
                  </label>
                  <input
                    id={`name-${line.id}`}
                    type="text"
                    value={line.name}
                    onChange={(e) => updateLine(index, { name: e.target.value }, "name")}
                    className="w-full text-base font-semibold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-teal-700 focus:outline-none py-0.5"
                    placeholder="e.g. Support chatbot"
                  />
                  <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                    <span>Line {index + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      ${currentModel.inputPer1M.toFixed(2)} in / ${currentModel.outputPer1M.toFixed(2)} out per 1M
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Est. list spend:{" "}
                      <strong className="font-mono text-slate-800 tabular-nums">
                        {fmtUsd(lineMonthly)}/mo
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => duplicateLine(index)}
                    aria-label={`Duplicate ${line.name}`}
                    className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
                  >
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeLine(index)}
                    disabled={lines.length <= 1}
                    aria-label={`Remove ${line.name}`}
                    className="p-2 text-slate-500 hover:text-rose-700 disabled:opacity-30 rounded-lg hover:bg-rose-50 transition-colors min-w-[36px] min-h-[36px] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Controls grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                <div>
                  <label htmlFor={`provider-${line.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                    Provider
                    <InferredTag show={inferred.has("provider")} />
                  </label>
                  <select
                    id={`provider-${line.id}`}
                    value={line.provider}
                    onChange={(e) => {
                      const nextProvider = e.target.value as ProviderId;
                      const first = getModelsByProvider(nextProvider)[0];
                      updateLine(
                        index,
                        { provider: nextProvider, modelId: first?.id ?? MODEL_CATALOG[0].id },
                        "provider",
                      );
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                  >
                    {PROVIDERS.map((p) => (
                      <option key={p} value={p}>
                        {PROVIDER_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor={`model-${line.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                    Current model
                    <InferredTag show={inferred.has("modelId")} />
                  </label>
                  <select
                    id={`model-${line.id}`}
                    value={currentModel.id}
                    onChange={(e) => updateLine(index, { modelId: e.target.value }, "modelId")}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                  >
                    {providerModels.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.displayName} ({m.sizeClass})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor={`task-${line.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                    Task type
                    <InferredTag show={inferred.has("taskType")} />
                  </label>
                  <select
                    id={`task-${line.id}`}
                    value={line.taskType}
                    onChange={(e) =>
                      updateLine(index, { taskType: e.target.value as TaskType }, "taskType")
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                  >
                    {TASKS.map((t) => (
                      <option key={t} value={t}>
                        {TASK_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor={`quality-${line.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                    Quality requirement
                    <InferredTag show={inferred.has("qualityRequirement")} />
                  </label>
                  <select
                    id={`quality-${line.id}`}
                    value={line.qualityRequirement}
                    onChange={(e) =>
                      updateLine(
                        index,
                        { qualityRequirement: e.target.value as QualityRequirement },
                        "qualityRequirement",
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                  >
                    {QUALITIES.map((q) => (
                      <option key={q} value={q}>
                        {QUALITY_LABELS[q]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor={`reqs-${line.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                    Requests / month
                    <InferredTag show={inferred.has("requestsPerMonth")} />
                  </label>
                  <input
                    id={`reqs-${line.id}`}
                    type="number"
                    min={1}
                    max={1_000_000_000}
                    value={line.requestsPerMonth || ""}
                    onChange={(e) =>
                      updateLine(
                        index,
                        { requestsPerMonth: e.target.value === "" ? 0 : Math.min(1_000_000_000, Number(e.target.value)) },
                        "requestsPerMonth",
                      )
                    }
                    onBlur={(e) => {
                      const v = Math.max(1, Math.min(1_000_000_000, Math.round(Number(e.target.value) || 1)));
                      updateLine(index, { requestsPerMonth: v });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                  />
                </div>

                <div>
                  <label htmlFor={`in-${line.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                    Avg input tokens
                    <InferredTag show={inferred.has("avgInputTokens")} />
                  </label>
                  <input
                    id={`in-${line.id}`}
                    type="number"
                    min={1}
                    max={2_000_000}
                    value={line.avgInputTokens || ""}
                    onChange={(e) =>
                      updateLine(
                        index,
                        { avgInputTokens: e.target.value === "" ? 0 : Math.min(2_000_000, Number(e.target.value)) },
                        "avgInputTokens",
                      )
                    }
                    onBlur={(e) => {
                      const v = Math.max(1, Math.min(2_000_000, Math.round(Number(e.target.value) || 1)));
                      updateLine(index, { avgInputTokens: v });
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                  />
                </div>

                <div>
                  <label htmlFor={`out-${line.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                    Avg output tokens
                    <InferredTag show={inferred.has("avgOutputTokens")} />
                  </label>
                  <input
                    id={`out-${line.id}`}
                    type="number"
                    min={0}
                    max={200_000}
                    value={line.avgOutputTokens}
                    onChange={(e) =>
                      updateLine(
                        index,
                        { avgOutputTokens: Math.min(200_000, Math.max(0, Number(e.target.value) || 0)) },
                        "avgOutputTokens",
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor={`cache-${line.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                      Repeated prefix %
                      <InferredTag show={inferred.has("cachedPrefixPct")} />
                    </label>
                    <input
                      id={`cache-${line.id}`}
                      type="number"
                      min={0}
                      max={95}
                      value={line.cachedPrefixPct}
                      onChange={(e) =>
                        updateLine(
                          index,
                          { cachedPrefixPct: Math.min(95, Math.max(0, Number(e.target.value) || 0)) },
                          "cachedPrefixPct",
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                    />
                  </div>
                  <div>
                    <label htmlFor={`batch-${line.id}`} className="block text-xs font-medium text-slate-700 mb-1">
                      Can wait 24h %
                      <InferredTag show={inferred.has("batchablePct")} />
                    </label>
                    <input
                      id={`batch-${line.id}`}
                      type="number"
                      min={0}
                      max={100}
                      value={line.batchablePct}
                      onChange={(e) =>
                        updateLine(
                          index,
                          { batchablePct: Math.min(100, Math.max(0, Number(e.target.value) || 0)) },
                          "batchablePct",
                        )
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Calculate Bar */}
      <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-300">Estimated current monthly spend (list prices)</p>
          <p className="text-2xl font-display font-bold font-mono tabular-nums mt-0.5">
            {fmtUsd(totalCurrentList)}
            <span className="text-sm font-normal text-slate-300 ml-1">/ month across {lines.length} {lines.length === 1 ? "line" : "lines"}</span>
          </p>
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={onCalculate}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-slate-900 bg-white hover:bg-teal-50 disabled:bg-slate-200 rounded-lg transition-colors whitespace-nowrap min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <Calculator className="w-4 h-4 text-teal-700" aria-hidden="true" />
          {submitting ? "Generating report…" : "Calculate savings report"}
        </button>
      </div>
    </section>
  );
};
