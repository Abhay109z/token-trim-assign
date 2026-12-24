import { useState, type FC } from "react";
import { ExternalLink } from "lucide-react";
import { MODEL_CATALOG, PRICING_CHECKED_DATE } from "../shared/catalog.ts";
import {
  PROVIDER_LABELS,
  TIER_LABELS,
  type ProviderId,
} from "../shared/types.ts";

const PROVIDERS: Array<"all" | ProviderId> = [
  "all",
  "openai",
  "anthropic",
  "google",
  "mistral",
  "deepseek",
  "meta_hosted",
];

export const PricingCatalogView: FC = () => {
  const [filterProvider, setFilterProvider] = useState<"all" | ProviderId>("all");

  const models =
    filterProvider === "all"
      ? MODEL_CATALOG
      : MODEL_CATALOG.filter((m) => m.provider === filterProvider);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Verified model pricing catalog
        </h1>
        <p className="text-sm text-slate-600 mt-1 max-w-2xl">
          Every calculation in TokenTrim draws from this deterministic table across six providers (flagship, mid-tier, and small). Prices last checked {PRICING_CHECKED_DATE}.
        </p>
      </div>

      {/* Interactive Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        {PROVIDERS.map((p) => {
          const active = filterProvider === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => setFilterProvider(p)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                active
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {p === "all" ? "All providers" : PROVIDER_LABELS[p]}
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse min-w-[780px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-3 px-4 font-semibold">Model</th>
                <th className="py-3 px-3 font-semibold">Size</th>
                <th className="py-3 px-3 font-semibold text-right">Input / 1M</th>
                <th className="py-3 px-3 font-semibold text-right">Output / 1M</th>
                <th className="py-3 px-3 font-semibold text-right">Cache read / 1M</th>
                <th className="py-3 px-3 font-semibold text-right">Batch discount</th>
                <th className="py-3 px-3 font-semibold">Chat / Code tier</th>
                <th className="py-3 px-4 font-semibold text-right">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {models.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{m.displayName}</div>
                    <div className="text-xs text-slate-500">{m.providerLabel}</div>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-600 capitalize">{m.sizeClass}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                    ${m.inputPer1M.toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                    ${m.outputPer1M.toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {m.supportsCaching ? `$${m.cacheReadPer1M.toFixed(3)}` : "—"}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {m.supportsBatch ? `${Math.round(m.batchDiscount * 100)}%` : "—"}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-700 whitespace-nowrap">
                    {TIER_LABELS[m.taskTiers.chat]} / {TIER_LABELS[m.taskTiers.code_generation]}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <a
                      href={m.pricingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
                    >
                      Official
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
