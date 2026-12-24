import { useState, type FC } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Mail,
  ArrowLeft,
  Calendar,
  Bell,
  Share2,
} from "lucide-react";
import {
  SPEND_BAND_LABELS,
  TASK_LABELS,
  TIER_LABELS,
  type OptimizationReport,
  type SpendBand,
} from "../shared/types.ts";
import { LeverChart } from "./LeverChart.tsx";

interface ResultsViewProps {
  report: OptimizationReport;
  publicUrl: string | null;
  isPublicRoute: boolean;
  onEditInputs: () => void;
  onSavePublicReport: () => Promise<string | null>;
}

function fmtUsd(amount: number, decimals = 0): string {
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export const ResultsView: FC<ResultsViewProps> = ({
  report,
  publicUrl,
  isPublicRoute,
  onEditInputs,
  onSavePublicReport,
}) => {
  const [expandedLines, setExpandedLines] = useState<Record<string, boolean>>(() => {
    const first = report.lines[0]?.line.id;
    return first ? { [first]: true } : {};
  });
  const [copied, setCopied] = useState(false);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const [showOgPreview, setShowOgPreview] = useState(false);
  const [savingUrl, setSavingUrl] = useState(false);

  // Lead capture form state
  const defaultIntent =
    report.tierBucket === "high_savings"
      ? "book_call"
      : report.tierBucket === "already_efficient"
        ? "price_alerts"
        : "save_report";

  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [role, setRole] = useState("");
  const [spendBand, setSpendBand] = useState<SpendBand>(
    report.totalCurrentMonthly >= 10_000
      ? "10k_50k"
      : report.totalCurrentMonthly >= 2_000
        ? "2k_10k"
        : "500_2k",
  );
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadResult, setLeadResult] = useState<{
    reportUrl: string;
    emailStatus: "sent" | "queued_no_provider" | "failed";
  } | null>(null);

  const toggleLine = (id: string) => {
    setExpandedLines((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const ensureShareUrl = async (): Promise<string | null> => {
    if (publicUrl) return publicUrl;
    setSavingUrl(true);
    try {
      return await onSavePublicReport();
    } finally {
      setSavingUrl(false);
    }
  };

  const handleCopyLink = async () => {
    const url = await ensureShareUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setCopyNotice(null);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopyNotice("Select and copy the public URL below.");
      setTimeout(() => setCopyNotice(null), 3500);
    }
  };

  const shareText =
    report.tierBucket === "already_efficient"
      ? "Ran my LLM stack through TokenTrim — already running near optimal list pricing."
      : `Audited our LLM spend with TokenTrim: potential to save ${fmtUsd(report.totalAnnualSavingsWithCommitted)}/yr (${Math.round(report.savingsPctWithCommitted)}%) with model right-sizing, caching, batching, and routing.`;

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLeadError("Enter a valid email address.");
      return;
    }

    setLeadSubmitting(true);
    try {
      const shareUrl = await ensureShareUrl();
      const id = report.id || (shareUrl ? shareUrl.split("/r/")[1] : undefined);
      if (!id) {
        setLeadError("Could not save the report first. Please try again.");
        return;
      }

      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportId: id,
          email: trimmedEmail,
          companyName: companyName.trim(),
          role: role.trim(),
          spendBand,
          intent: defaultIntent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLeadError(data.error || "Could not save your email right now.");
        return;
      }
      setLeadResult({
        reportUrl: data.reportUrl,
        emailStatus: data.emailStatus,
      });
    } catch {
      setLeadError("Network error while saving your email.");
    } finally {
      setLeadSubmitting(false);
    }
  };

  const isEfficient = report.tierBucket === "already_efficient";
  const isHighSavings = report.tierBucket === "high_savings";

  const resolvedShareUrl =
    publicUrl ?? (report.id ? `${window.location.origin}/r/${report.id}` : null);
  const ogSvgUrl = report.id ? `/api/reports/${report.id}/og.svg` : null;

  return (
    <div className="space-y-8">
      {/* Top Action & Context Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onEditInputs}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 mb-2"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            {isPublicRoute ? "Build your own cost audit" : "Edit workload inputs"}
          </button>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            {isEfficient
              ? "Your LLM stack is already lean"
              : `Potential to save ${fmtUsd(report.totalAnnualSavingsWithCommitted)}/year`}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isPublicRoute ? "Public shareable snapshot (email and company stripped)" : "Deterministic cost audit"}
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>{report.lines.length} workload {report.lines.length === 1 ? "line" : "lines"}</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>Prices checked {report.pricingCheckedDate}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyLink}
            disabled={savingUrl}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap min-h-[40px]"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-teal-700" aria-hidden="true" />
                Copied link
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" aria-hidden="true" />
                {savingUrl ? "Saving…" : "Copy share link"}
              </>
            )}
          </button>
          <a
            href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(resolvedShareUrl ?? window.location.href)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap min-h-[40px]"
          >
            <Share2 className="w-4 h-4" aria-hidden="true" />
            Share
          </a>
        </div>
      </div>

      {copyNotice && (
        <p role="status" className="text-xs text-teal-800 font-medium -mt-4">
          {copyNotice}
        </p>
      )}

      {/* Headline KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500">Current monthly spend</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
            {fmtUsd(report.totalCurrentMonthly)}
          </p>
          <p className="text-xs text-slate-500 mt-1">At published list prices</p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500">Self-serve optimized</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-teal-800 mt-1.5">
            {fmtUsd(report.totalSelfServeMonthly)}
          </p>
          <p className="text-xs text-slate-600 mt-1 tabular-nums">
            Saves {fmtUsd(report.totalMonthlySavingsSelfServe)}/mo ({Math.round(report.savingsPctSelfServe)}%)
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500">With Meterline 20% committed</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-emerald-800 mt-1.5">
            {fmtUsd(report.totalCommittedMonthly)}
          </p>
          <p className="text-xs text-slate-600 mt-1 tabular-nums">
            Assumed flat 20% off post-opt list
          </p>
        </div>

        <div className="p-5 sm:p-6 bg-teal-50/50 rounded-b-xl lg:rounded-b-none lg:rounded-r-xl">
          <p className="text-xs font-medium text-teal-900">Projected annual savings</p>
          <p className="text-3xl font-bold font-mono tabular-nums text-teal-800 mt-1.5">
            {isEfficient ? "<$600" : fmtUsd(report.totalAnnualSavingsWithCommitted)}
          </p>
          <p className="text-xs text-teal-900/80 mt-1 tabular-nums">
            {isEfficient
              ? `${fmtUsd(report.totalAnnualSavingsSelfServe)}/yr self-serve`
              : `${fmtUsd(report.totalAnnualSavingsSelfServe)}/yr self-serve only`}
          </p>
        </div>
      </div>

      {/* Conditional Honest / High-Savings Banner */}
      {isHighSavings && (
        <div className="bg-slate-900 text-white rounded-xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-teal-300">
              High-savings workload · Over $1,000/month identified
            </p>
            <h2 className="text-xl sm:text-2xl font-bold mt-1">
              Capture the full {fmtUsd(report.totalMonthlySavingsWithCommitted)}/mo without rebuilding your router
            </h2>
            <p className="text-sm text-slate-300 mt-2">
              Meterline pools committed-use capacity across providers (assumed 20% below list) and runs an automatic routing gateway so your team stops maintaining brittle per-model switchboards.
            </p>
          </div>
          <a
            href="#lead-capture"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-slate-900 bg-white hover:bg-teal-50 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <Calendar className="w-4 h-4 text-teal-700" aria-hidden="true" />
            Book a call with Meterline
          </a>
        </div>
      )}

      {isEfficient && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-base font-semibold text-emerald-950">
              No invented savings here — your setup is already well-optimized
            </h2>
            <p className="text-sm text-emerald-900/85 mt-1">
              You have less than $50/month in remaining self-serve savings at current published list rates. Instead of pitching a migration you don&apos;t need, we can email you when any provider drops prices on the models you use.
            </p>
          </div>
          <a
            href="#lead-capture"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-emerald-950 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Bell className="w-4 h-4 text-emerald-800" aria-hidden="true" />
            Alert me on price drops
          </a>
        </div>
      )}

      {/* Savings by Lever Chart + Sequential Order */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-slate-900">Savings contribution by lever</h2>
            <p className="text-sm text-slate-600">
              Monthly dollars saved at each step of the optimization waterfall.
            </p>
          </div>
          <div className="flex-1 flex items-center">
            <LeverChart report={report} />
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">How we avoid double-counting</h2>
          <p className="text-sm text-slate-600 mt-1">
            Levers run in strict order on the surviving spend only:
          </p>
          <ol className="mt-4 space-y-3 text-sm">
            {[
              { step: "1. Model downgrade", val: report.leverTotals.downgrade, desc: "Switch first to the cheapest model meeting your quality tier." },
              { step: "2. Smart routing", val: report.leverTotals.routing, desc: "Offload easy requests to an efficient small model." },
              { step: "3. Prompt caching", val: report.leverTotals.caching, desc: "Uses the replacement model's cache price on non-batch traffic." },
              { step: "4. Batch pricing", val: report.leverTotals.batch, desc: "Applies 24h async discount to the surviving model mix." },
              { step: "5. Committed (20%)", val: report.leverTotals.committed, desc: "Flat 20% assumed discount applied last on remaining spend." },
            ].map((row) => (
              <li key={row.step} className="flex items-start justify-between gap-4 pb-2.5 border-b border-slate-100 last:border-b-0 last:pb-0">
                <div>
                  <p className="font-medium text-slate-900">{row.step}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{row.desc}</p>
                </div>
                <span className="font-mono text-sm font-semibold tabular-nums text-teal-800 whitespace-nowrap">
                  {row.val > 0.01 ? `-${fmtUsd(row.val)}` : "$0"}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Per-Line Breakdown */}
      <section aria-labelledby="lines-breakdown-heading" className="space-y-4">
        <div>
          <h2 id="lines-breakdown-heading" className="text-xl font-bold text-slate-900">
            Per-line recommendations
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Expand any workload to inspect the top three qualifying models, trade-offs, and sequential lever math.
          </p>
        </div>

        <div className="space-y-4">
          {report.lines.map((res) => {
            const expanded = Boolean(expandedLines[res.line.id]);
            const modelChanged = res.recommendedModel.id !== res.currentModel.id;

            return (
              <article
                key={res.line.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="p-5 sm:p-6">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">{TASK_LABELS[res.line.taskType]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {res.line.requestsPerMonth.toLocaleString("en-US")} req/mo
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {res.line.avgInputTokens.toLocaleString()} in / {res.line.avgOutputTokens.toLocaleString()} out
                        </span>
                      </div>
                      <h3 className="text-lg font-semibold text-slate-900">{res.line.name}</h3>
                      <p className="text-sm text-slate-700 max-w-3xl">{res.oneSentenceReason}</p>
                    </div>

                    <div className="flex items-center justify-between lg:justify-end gap-6 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                      <div className="text-left lg:text-right">
                        <p className="text-xs text-slate-500">Current → Recommended</p>
                        <p className="text-sm font-semibold text-slate-900 mt-0.5">
                          {res.currentModel.displayName}
                          {modelChanged ? ` → ${res.recommendedModel.displayName}` : " (keep)"}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-slate-500">
                          {fmtUsd(res.currentMonthlyCost)} → {fmtUsd(res.selfServeOptimizedCost)}/mo
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-xs text-slate-500">Monthly savings</p>
                        <p className="text-xl font-bold font-mono tabular-nums text-teal-800">
                          {res.monthlySavingsSelfServe >= 1
                            ? fmtUsd(res.monthlySavingsSelfServe)
                            : "$0"}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-emerald-800">
                          {fmtUsd(res.monthlySavingsTotal)} w/ 20%
                        </p>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleLine(res.line.id)}
                    aria-expanded={expanded}
                    className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-900"
                  >
                    {expanded ? (
                      <>
                        <ChevronUp className="w-4 h-4" aria-hidden="true" />
                        Hide model comparison &amp; math
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-4 h-4" aria-hidden="true" />
                        Compare top 3 models &amp; lever math
                      </>
                    )}
                  </button>
                </div>

                {expanded && (
                  <div className="border-t border-slate-200 bg-slate-50/70 p-5 sm:p-6 space-y-6">
                    {/* Top 3 comparison table */}
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 mb-3">
                        Top 3 model options for this line
                      </h4>
                      <div className="overflow-x-auto -mx-2 px-2">
                        <table className="w-full text-sm text-left border-collapse min-w-[600px]">
                          <thead>
                            <tr className="border-b border-slate-200 text-xs text-slate-500">
                              <th className="py-2 pr-4 font-medium">Model</th>
                              <th className="py-2 px-3 font-medium">Quality tier</th>
                              <th className="py-2 px-3 font-medium text-right">List / mo</th>
                              <th className="py-2 px-3 font-medium text-right">With cache &amp; batch</th>
                              <th className="py-2 pl-4 font-medium">Trade-off</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/80">
                            {res.topOptions.map((opt) => (
                              <tr key={opt.modelId} className={opt.isRecommended ? "bg-teal-50/60" : ""}>
                                <td className="py-3 pr-4">
                                  <div className="font-semibold text-slate-900">
                                    {opt.displayName}
                                    {opt.isRecommended && (
                                      <span className="ml-2 text-xs font-medium text-teal-800">
                                        Recommended
                                      </span>
                                    )}
                                    {opt.isCurrent && !opt.isRecommended && (
                                      <span className="ml-2 text-xs font-medium text-slate-500">
                                        Current
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-slate-500 flex items-center gap-2">
                                    <span>{opt.providerLabel}</span>
                                    <span aria-hidden="true">·</span>
                                    <a
                                      href={opt.pricingUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-0.5 text-teal-700 hover:underline"
                                    >
                                      pricing
                                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                                    </a>
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                                  {TIER_LABELS[opt.qualityTier]}
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                                  {fmtUsd(opt.monthlyCostAtList)}
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {fmtUsd(opt.monthlyCostAfterLevers)}
                                </td>
                                <td className="py-3 pl-4 text-xs text-slate-600 max-w-xs">
                                  {opt.tradeoff}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Step-by-step lever ledger */}
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 mb-2">
                        Sequential lever audit
                      </h4>
                      <ul className="divide-y divide-slate-200/70">
                        {res.levers.map((lever) => (
                          <li
                            key={lever.id}
                            className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                          >
                            <div className="max-w-2xl">
                              <span className="font-medium text-slate-900">
                                {lever.order}. {lever.label}
                              </span>
                              <p className="text-xs text-slate-600 mt-0.5">{lever.explanation}</p>
                            </div>
                            <div className="font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                              {fmtUsd(lever.costBefore, 2)} → {fmtUsd(lever.costAfter, 2)}{" "}
                              <strong className={lever.savings > 0.01 ? "text-teal-800 ml-1" : "text-slate-400 ml-1"}>
                                ({lever.savings > 0.01 ? `-${fmtUsd(lever.savings, 2)}` : "$0"})
                              </strong>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Public Link Preview Disclosure */}
      {resolvedShareUrl && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Shareable public link</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Email and company name are stripped automatically from this link. Only models, volumes, and savings are visible.
              </p>
            </div>
            {ogSvgUrl && (
              <button
                type="button"
                onClick={() => setShowOgPreview((v) => !v)}
                className="text-xs font-medium text-teal-700 hover:text-teal-900 underline underline-offset-2 whitespace-nowrap self-start sm:self-center"
              >
                {showOgPreview ? "Hide social card preview" : "Preview social share card"}
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              readOnly
              value={resolvedShareUrl}
              aria-label="Shareable report URL"
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap min-h-[38px]"
            >
              {copied ? "Copied!" : "Copy URL"}
            </button>
          </div>

          {showOgPreview && ogSvgUrl && (
            <div className="mt-4 border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
              <img
                src={ogSvgUrl}
                alt={`Open Graph preview card showing ${fmtUsd(report.totalAnnualSavingsWithCommitted)} annual savings`}
                className="w-full h-auto block"
              />
            </div>
          )}
        </section>
      )}

      {/* Post-Value Lead Capture */}
      <section
        id="lead-capture"
        aria-labelledby="lead-heading"
        className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-2">
            <h2 id="lead-heading" className="text-xl font-bold text-slate-900">
              {isHighSavings
                ? "Email this report & book a Meterline review"
                : isEfficient
                  ? "Get notified when prices drop for your stack"
                  : "Save this report to your inbox"}
            </h2>
            <p className="text-sm text-slate-600">
              {isHighSavings
                ? "We'll send your permanent public link and follow up to review committed capacity pricing for your highest-volume lines."
                : isEfficient
                  ? "No spam, no invented upsells. We'll email you when OpenAI, Anthropic, Google, Mistral, DeepSeek, or Groq cut rates for these models."
                  : "Receive a permanent link to share with finance or engineering leadership. Your email is never shown on the public page."}
            </p>
          </div>

          <div className="lg:col-span-7">
            {leadResult ? (
              <div className="rounded-lg border border-teal-200 bg-teal-50 p-5 text-sm text-teal-950 space-y-2">
                <p className="font-semibold flex items-center gap-2">
                  <Mail className="w-4 h-4 text-teal-700" aria-hidden="true" />
                  Saved! Your report link is ready.
                </p>
                <p className="text-xs text-teal-900/90">
                  {leadResult.emailStatus === "sent"
                    ? "We sent a copy of the report link to your inbox via Resend."
                    : "Your submission is stored securely. Transactional email delivery (RESEND_API_KEY) is not configured in this environment, so copy your permanent link below."}
                </p>
                <p className="font-mono text-xs bg-white border border-teal-200 rounded px-3 py-2 break-all">
                  {leadResult.reportUrl}
                </p>
              </div>
            ) : (
              <form onSubmit={handleLeadSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="lead-email" className="block text-xs font-medium text-slate-700 mb-1">
                      Work email <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="lead-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="lead-company" className="block text-xs font-medium text-slate-700 mb-1">
                      Company (optional)
                    </label>
                    <input
                      id="lead-company"
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Acme Corp"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="lead-role" className="block text-xs font-medium text-slate-700 mb-1">
                      Role (optional)
                    </label>
                    <input
                      id="lead-role"
                      type="text"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      placeholder="Head of Engineering, CTO, Founder"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="lead-band" className="block text-xs font-medium text-slate-700 mb-1">
                      Monthly LLM spend band
                    </label>
                    <select
                      id="lead-band"
                      value={spendBand}
                      onChange={(e) => setSpendBand(e.target.value as SpendBand)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 min-h-[40px]"
                    >
                      {(Object.keys(SPEND_BAND_LABELS) as SpendBand[]).map((band) => (
                        <option key={band} value={band}>
                          {SPEND_BAND_LABELS[band]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {leadError && (
                  <p role="alert" className="text-xs text-rose-700 font-medium">
                    {leadError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={leadSubmitting}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-400 rounded-lg transition-colors whitespace-nowrap min-h-[42px]"
                >
                  {leadSubmitting
                    ? "Saving…"
                    : isHighSavings
                      ? "Send report & request review call"
                      : isEfficient
                        ? "Enable price-drop alerts"
                        : "Email me this report"}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
