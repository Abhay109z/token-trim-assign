import { useEffect, useState } from "react";
import { generateOptimizationReport } from "./shared/costEngine.ts";
import type { OptimizationReport, WorkloadLine } from "./shared/types.ts";
import { Header, type ActiveView } from "./components/Header.tsx";
import { IntakeSection } from "./components/IntakeSection.tsx";
import { WorkloadEditor } from "./components/WorkloadEditor.tsx";
import { ResultsView } from "./components/ResultsView.tsx";
import { PricingCatalogView } from "./components/PricingCatalogView.tsx";
import { MethodologyView } from "./components/MethodologyView.tsx";

const STORAGE_KEY = "tokentrim_workload_v1";

const DEFAULT_LINES: WorkloadLine[] = [
  {
    id: "default_support",
    name: "Customer support chatbot",
    provider: "openai",
    modelId: "gpt-4.1",
    requestsPerMonth: 40_000,
    avgInputTokens: 3_500,
    avgOutputTokens: 450,
    taskType: "chat",
    qualityRequirement: "good_enough",
    cachedPrefixPct: 70,
    batchablePct: 0,
  },
  {
    id: "default_tagging",
    name: "Nightly ticket tagging",
    provider: "anthropic",
    modelId: "claude-sonnet-5.6",
    requestsPerMonth: 200_000,
    avgInputTokens: 1_200,
    avgOutputTokens: 80,
    taskType: "classification",
    qualityRequirement: "cheapest",
    cachedPrefixPct: 50,
    batchablePct: 100,
  },
];

function loadSavedLines(): WorkloadLine[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_LINES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as WorkloadLine[];
    }
  } catch {
    // Ignore storage read errors and start with sensible sample workload
  }
  return DEFAULT_LINES;
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>("calculator");
  const [lines, setLines] = useState<WorkloadLine[]>(loadSavedLines);
  const [intakeMeta, setIntakeMeta] = useState<{ summary: string; assumptions: string[] } | null>(null);
  const [csvWarning, setCsvWarning] = useState<string | null>(null);
  const [report, setReport] = useState<OptimizationReport | null>(null);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [isPublicRoute, setIsPublicRoute] = useState(false);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Persist form state across page reloads
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // Ignore quota / private browsing errors
    }
  }, [lines]);

  // Support direct public share URLs (/r/:id) and browser back/forward navigation
  useEffect(() => {
    const syncFromLocation = () => {
      const match = window.location.pathname.match(/^\/r\/([A-Za-z0-9_-]+)$/);
      if (!match) {
        setIsPublicRoute(false);
        setActiveView("calculator");
        return;
      }
      const reportId = match[1];
      setLoadingRoute(true);
      setRouteError(null);
      fetch(`/api/reports/${reportId}`)
        .then(async (res) => {
          if (!res.ok) throw new Error("NOT_FOUND");
          return (await res.json()) as OptimizationReport;
        })
        .then((data) => {
          setReport(data);
          setPublicUrl(`${window.location.origin}/r/${reportId}`);
          setIsPublicRoute(true);
          setActiveView("results");
        })
        .catch(() => {
          setRouteError("That shared report link could not be found or has expired.");
          setActiveView("calculator");
        })
        .finally(() => setLoadingRoute(false));
    };

    syncFromLocation();
    window.addEventListener("popstate", syncFromLocation);
    return () => window.removeEventListener("popstate", syncFromLocation);
  }, []);

  const saveReportToServer = async (targetLines: WorkloadLine[]): Promise<{ report: OptimizationReport; url: string } | null> => {
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: targetLines }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        id: string;
        publicUrl: string;
        report: OptimizationReport;
      };
      return { report: data.report, url: data.publicUrl };
    } catch {
      return null;
    }
  };

  const sanitizeLines = (input: WorkloadLine[]): WorkloadLine[] =>
    input.map((l) => ({
      ...l,
      name: l.name.trim() || "Untitled workload",
      requestsPerMonth: Math.max(1, Math.round(Number(l.requestsPerMonth) || 1)),
      avgInputTokens: Math.max(1, Math.round(Number(l.avgInputTokens) || 1)),
      avgOutputTokens: Math.max(0, Math.round(Number(l.avgOutputTokens) || 0)),
      cachedPrefixPct: Math.min(95, Math.max(0, Math.round(Number(l.cachedPrefixPct) || 0))),
      batchablePct: Math.min(100, Math.max(0, Math.round(Number(l.batchablePct) || 0))),
    }));

  const handleCalculate = async () => {
    setSubmitting(true);
    setRouteError(null);
    const cleanLines = sanitizeLines(lines);
    setLines(cleanLines);

    // Compute immediately for instant UX, then persist server-side for a real share URL
    const localReport = generateOptimizationReport(cleanLines);
    setReport(localReport);
    setIsPublicRoute(false);

    const saved = await saveReportToServer(cleanLines);
    if (saved) {
      setReport(saved.report);
      setPublicUrl(saved.url);
      if (saved.report.id) {
        window.history.pushState({}, "", `/r/${saved.report.id}`);
      }
    } else {
      setPublicUrl(null);
    }

    setActiveView("results");
    setSubmitting(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSavePublicReport = async (): Promise<string | null> => {
    const cleanLines = sanitizeLines(lines);
    const saved = await saveReportToServer(cleanLines);
    if (saved) {
      setReport(saved.report);
      setPublicUrl(saved.url);
      if (saved.report.id) {
        window.history.pushState({}, "", `/r/${saved.report.id}`);
      }
      return saved.url;
    }
    return null;
  };

  const handleOpenSampleReport = async () => {
    setLoadingRoute(true);
    setRouteError(null);
    try {
      const res = await fetch("/api/reports/rep_demo01");
      if (!res.ok) throw new Error("Missing demo");
      const data = (await res.json()) as OptimizationReport;
      setReport(data);
      setPublicUrl(`${window.location.origin}/r/rep_demo01`);
      setIsPublicRoute(true);
      window.history.pushState({}, "", "/r/rep_demo01");
      setActiveView("results");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setRouteError("Could not load sample report.");
    } finally {
      setLoadingRoute(false);
    }
  };

  const handleNavigate = (view: ActiveView) => {
    if (view !== "results" && window.location.pathname.startsWith("/r/")) {
      window.history.pushState({}, "", "/");
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNewAudit = () => {
    setIsPublicRoute(false);
    setPublicUrl(null);
    setIntakeMeta(null);
    setCsvWarning(null);
    setLines(DEFAULT_LINES);
    window.history.pushState({}, "", "/");
    setActiveView("calculator");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        activeView={activeView}
        hasReport={Boolean(report)}
        onNavigate={handleNavigate}
        onOpenSampleReport={handleOpenSampleReport}
        onNewAudit={handleNewAudit}
      />

      {/* Non-sticky mobile navigation links so small screens reach every view */}
      <nav
        aria-label="Mobile"
        className="md:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium"
      >
        <button
          type="button"
          onClick={() => handleNavigate("calculator")}
          className={`whitespace-nowrap shrink-0 py-1 ${activeView === "calculator" ? "text-teal-800 underline underline-offset-4" : "text-slate-600"}`}
        >
          Optimizer
        </button>
        {report && (
          <button
            type="button"
            onClick={() => handleNavigate("results")}
            className={`whitespace-nowrap shrink-0 py-1 ${activeView === "results" ? "text-teal-800 underline underline-offset-4" : "text-slate-600"}`}
          >
            Report
          </button>
        )}
        <button
          type="button"
          onClick={() => handleNavigate("pricing")}
          className={`whitespace-nowrap shrink-0 py-1 ${activeView === "pricing" ? "text-teal-800 underline underline-offset-4" : "text-slate-600"}`}
        >
          Pricing Data
        </button>
        <button
          type="button"
          onClick={() => handleNavigate("methodology")}
          className={`whitespace-nowrap shrink-0 py-1 ${activeView === "methodology" ? "text-teal-800 underline underline-offset-4" : "text-slate-600"}`}
        >
          Methodology
        </button>
        <button
          type="button"
          onClick={handleOpenSampleReport}
          className="whitespace-nowrap shrink-0 py-1 text-slate-600"
        >
          Sample Report
        </button>
      </nav>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {routeError && (
          <div
            role="alert"
            className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            {routeError}
          </div>
        )}

        {loadingRoute ? (
          <div className="py-20 text-center text-sm text-slate-600">
            Loading optimization report…
          </div>
        ) : activeView === "results" && report ? (
          <ResultsView
            report={report}
            publicUrl={publicUrl}
            isPublicRoute={isPublicRoute}
            onEditInputs={() => handleNavigate("calculator")}
            onSavePublicReport={handleSavePublicReport}
          />
        ) : activeView === "pricing" ? (
          <PricingCatalogView />
        ) : activeView === "methodology" ? (
          <MethodologyView />
        ) : (
          <div className="space-y-8">
            {/* Hero Intro */}
            <section className="max-w-3xl">
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1]">
                Stop paying frontier prices for routine LLM calls
              </h1>
              <p className="text-base sm:text-lg text-slate-600 mt-4 leading-relaxed">
                Audit your API spend across OpenAI, Anthropic, Gemini, Mistral, DeepSeek, and hosted Llama. See which model swaps, caching rules, batch tiers, and routing splits save real money — with zero double-counting.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>No login required</span>
                <span aria-hidden="true">·</span>
                <span>19 models across 6 providers</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={handleOpenSampleReport}
                  className="text-teal-700 hover:text-teal-900 font-medium underline underline-offset-2"
                >
                  Inspect a sample report
                </button>
              </div>
            </section>

            {/* Step 1: Plain-English Intake + CSV Import */}
            <IntakeSection
              onApplyParsedLines={(parsedLines, meta) => {
                setLines(parsedLines);
                setIntakeMeta(meta ?? null);
                setCsvWarning(null);
              }}
              onCsvImported={(importedLines, warning) => {
                if (warning) {
                  setCsvWarning(warning);
                } else {
                  setCsvWarning(null);
                }
                if (importedLines.length > 0) {
                  setLines(importedLines);
                  setIntakeMeta({
                    summary: `Imported ${importedLines.length} aggregated usage ${importedLines.length === 1 ? "line" : "lines"} from CSV.`,
                    assumptions: [
                      "Task type, quality requirement, and batchable % were defaulted — please review before calculating.",
                    ],
                  });
                }
              }}
            />

            {csvWarning && (
              <div
                role="alert"
                className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
              >
                {csvWarning}
              </div>
            )}

            {/* Step 2: Structured Multi-Line Workload Form */}
            <WorkloadEditor
              lines={lines}
              intakeMeta={intakeMeta}
              onChangeLines={setLines}
              onCalculate={handleCalculate}
              onResetDefaults={() => {
                setLines(DEFAULT_LINES);
                setIntakeMeta(null);
                setCsvWarning(null);
              }}
              submitting={submitting}
            />
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold text-slate-700">TokenTrim by Meterline</span>
            <span aria-hidden="true">·</span>
            <span>Deterministic LLM Cost Optimizer</span>
            <span aria-hidden="true">·</span>
            <span>Free tool, no account needed</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => handleNavigate("pricing")}
              className="hover:text-slate-900 transition-colors"
            >
              Pricing Data
            </button>
            <button
              type="button"
              onClick={() => handleNavigate("methodology")}
              className="hover:text-slate-900 transition-colors"
            >
              Methodology
            </button>
            <button
              type="button"
              onClick={handleOpenSampleReport}
              className="hover:text-slate-900 transition-colors"
            >
              Sample Report
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
