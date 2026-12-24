import type { FC } from "react";

export type ActiveView = "calculator" | "results" | "pricing" | "methodology";

interface HeaderProps {
  activeView: ActiveView;
  hasReport: boolean;
  onNavigate: (view: ActiveView) => void;
  onOpenSampleReport: () => void;
  onNewAudit: () => void;
}

export const Header: FC<HeaderProps> = ({
  activeView,
  hasReport,
  onNavigate,
  onOpenSampleReport,
  onNewAudit,
}) => {
  const linkClass = (active: boolean) =>
    `whitespace-nowrap shrink-0 text-sm font-medium transition-colors py-1 border-b-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700 ${
      active
        ? "text-slate-900 border-teal-700"
        : "text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300"
    }`;

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate("calculator");
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-700"
        >
          TokenTrim
        </a>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-sm"
        >
          <button
            type="button"
            onClick={() => onNavigate("calculator")}
            className={linkClass(activeView === "calculator")}
          >
            Optimizer
          </button>
          {hasReport && (
            <button
              type="button"
              onClick={() => onNavigate("results")}
              className={linkClass(activeView === "results")}
            >
              Report
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate("pricing")}
            className={linkClass(activeView === "pricing")}
          >
            Pricing Data
          </button>
          <button
            type="button"
            onClick={() => onNavigate("methodology")}
            className={linkClass(activeView === "methodology")}
          >
            Methodology
          </button>
          <button
            type="button"
            onClick={onOpenSampleReport}
            className={linkClass(false)}
          >
            Sample Report
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewAudit}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            New Audit
          </button>
        </div>
      </div>
    </header>
  );
};
