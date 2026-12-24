import type { FC } from "react";
import { ROUTING_EASY_SHARE_BY_TASK, PRICING_CHECKED_DATE } from "../shared/catalog.ts";
import { TASK_LABELS, type TaskType } from "../shared/types.ts";

export const MethodologyView: FC = () => {
  const tasks = Object.keys(ROUTING_EASY_SHARE_BY_TASK) as TaskType[];

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Cost engine methodology &amp; safeguards
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Transparent math, explicit assumptions, and where we intentionally keep AI out of the loop.
        </p>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          1. Sequential lever order (zero double-counting)
        </h2>
        <p className="text-sm text-slate-700 leading-relaxed">
          Most online calculators multiply discounts together against your original bill — claiming 95% savings that disappear in production. TokenTrim applies every lever strictly in sequence to the <strong>surviving cost</strong> only:
        </p>
        <ol className="list-decimal list-inside space-y-2 text-sm text-slate-700">
          <li>
            <strong>Model downgrade:</strong> Swaps to the cheapest model whose benchmark-backed quality tier meets your requirement for that task type.
          </li>
          <li>
            <strong>Smart routing:</strong> If the surviving model is above the <em>efficient</em> tier, routes a conservative task-specific share of simple requests to the lowest-cost efficient model.
          </li>
          <li>
            <strong>Prompt caching:</strong> Uses the <em>replacement</em> model&apos;s real cache read/write rates (including Anthropic&apos;s 1.25× write multiplier) strictly on the non-batchable real-time traffic share, only when the repeated prefix meets the minimum cache token threshold.
          </li>
          <li>
            <strong>Batch pricing:</strong> Applies 24-hour asynchronous batch discounts (or DeepSeek off-peak scheduling) strictly to the batchable share of the surviving routed model mix.
          </li>
          <li>
            <strong>Meterline committed capacity:</strong> Shows an assumed flat <strong>20% discount</strong> applied last, strictly after all self-serve optimizations are captured.
          </li>
        </ol>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          2. Assumed smart-routing split by task type
        </h2>
        <p className="text-sm text-slate-600">
          These conservative defaults govern what share of requests can safely move from a frontier/strong model to an efficient small model:
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2 pr-4 font-medium">Task type</th>
                <th className="py-2 px-3 font-medium text-right">Routed share</th>
                <th className="py-2 pl-4 font-medium">Reasoning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tasks.map((t) => (
                <tr key={t}>
                  <td className="py-2.5 pr-4 font-medium text-slate-900 whitespace-nowrap">
                    {TASK_LABELS[t]}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-800 font-semibold">
                    {Math.round(ROUTING_EASY_SHARE_BY_TASK[t].share * 100)}%
                  </td>
                  <td className="py-2.5 pl-4 text-xs text-slate-600">
                    {ROUTING_EASY_SHARE_BY_TASK[t].reason}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">
          3. Where AI is used — and how spend is capped
        </h2>
        <ul className="space-y-2 text-sm text-slate-700 list-disc list-inside">
          <li>
            <strong>Plain-English intake only:</strong> A single server-side LLM call converts free-text descriptions into Zod-validated JSON workload lines. The LLM never calculates prices or savings.
          </li>
          <li>
            <strong>Graceful fallback:</strong> If the AI request times out (12s), fails schema validation, hits the rate limit, or hits the daily cap, the app preserves your text and directs you to the manual form — which always works with AI turned off.
          </li>
          <li>
            <strong>Abuse protection &amp; $5/day cap:</strong> Per-IP sliding-window rate limits (8 req/min on intake, 5 req/10 min on lead capture), 2,000-character input cap, and a persisted server-side daily spend ledger capping LLM consumption at <strong>$5.00/day</strong>.
          </li>
          <li>
            <strong>Privacy on public URLs:</strong> Email, company name, and role are stored separately from public report snapshots and stripped from every <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">/r/:id</code> response and Open Graph image.
          </li>
        </ul>
        <p className="text-xs text-slate-500 pt-2">
          Catalog pricing verified on {PRICING_CHECKED_DATE}. See repository files <code className="font-mono">PRICING_SOURCES.md</code>, <code className="font-mono">MODEL_TIERS.md</code>, and <code className="font-mono">PROMPTS.md</code> for full citations and prompts.
        </p>
      </section>
    </div>
  );
};
