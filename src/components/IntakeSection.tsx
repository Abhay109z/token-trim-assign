import { useRef, useState, type FC } from "react";
import { Upload, AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import type { IntakeResponse, WorkloadLine } from "../shared/types.ts";
import { parseUsageCsv } from "../shared/csvImport.ts";

interface IntakeSectionProps {
  onApplyParsedLines: (lines: WorkloadLine[], meta?: { summary: string; assumptions: string[] }) => void;
  onCsvImported: (lines: WorkloadLine[], warning?: string) => void;
}

const MAX_CHARS = 2000;

const EXAMPLE_PROMPTS = [
  {
    label: "Support bot + nightly ticket tagging",
    text: "We run a customer support bot on GPT-4-class models, about 40k chats a month with a long system prompt, and a nightly job on Claude Sonnet that tags 200k tickets.",
  },
  {
    label: "RAG docs + code review",
    text: "Internal engineering team running 18k RAG Q&A lookups/month on Gemini Pro with big shared docs (~6k tokens input), plus 9k nightly PR code reviews on Claude Opus.",
  },
  {
    label: "Already lean setup",
    text: "We classify 100k short feedback strings a month using Llama 3.1 8B on Groq, around 300 input tokens and 20 output tokens each, real-time.",
  },
];

export const IntakeSection: FC<IntakeSectionProps> = ({
  onApplyParsedLines,
  onCsvImported,
}) => {
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsedNotice, setParsedNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleParse = async () => {
    const trimmed = description.trim();
    if (trimmed.length < 8) {
      setError("Write a short sentence describing your models, volume, and tasks.");
      return;
    }

    setLoading(true);
    setError(null);
    setParsedNotice(null);

    try {
      const res = await fetch("/api/intake", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: trimmed }),
      });
      const payload = (await res.json()) as IntakeResponse & { error?: string; code?: string };

      if (!res.ok) {
        setError(
          payload.error ||
            "Could not parse your description automatically. Please use the manual form below.",
        );
        return;
      }

      if (!Array.isArray(payload.lines) || payload.lines.length === 0) {
        setError("Parser returned no workload lines. Use the manual form below.");
        return;
      }

      onApplyParsedLines(payload.lines, {
        summary: payload.summary,
        assumptions: payload.assumptions ?? [],
      });
      setParsedNotice(
        `Extracted ${payload.lines.length} workload ${payload.lines.length === 1 ? "line" : "lines"} below. Review any fields marked "Inferred" before calculating.`,
      );
    } catch {
      setError(
        "Network error reaching the intake parser. Your text is saved here — continue with the manual form below.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onCsvImported([], "CSV file is too large (max 2 MB).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      const result = parseUsageCsv(text);
      onCsvImported(result.lines, result.warning);
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <section
      aria-labelledby="intake-heading"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-3">
        <div>
          <h2 id="intake-heading" className="text-lg font-semibold text-slate-900">
            Describe your workload in plain English
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            AI only fills the form fields below so you don&apos;t have to guess token counts. All math is deterministic code.
          </p>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const sample = [
                "date,model,requests,input_tokens,output_tokens,cache_read_tokens",
                "2026-12-01,gpt-4.1,22000,66000000,8800000,40000000",
                "2026-12-01,claude-sonnet-5.6,95000,114000000,8550000,45000000",
                "2026-12-02,gemini-pro,12000,48000000,7200000,20000000",
              ].join("\n");
              const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = "sample-llm-usage.csv";
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
            }}
            className="text-xs font-medium text-teal-700 hover:text-teal-900 underline underline-offset-2 whitespace-nowrap px-1 py-2"
          >
            Sample CSV
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="sr-only"
            id="csv-upload"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 hover:text-slate-900 px-3 py-2 border border-slate-200 hover:border-slate-300 rounded-lg bg-slate-50 transition-colors whitespace-nowrap min-h-[36px]"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Import usage CSV
          </button>
        </div>
      </div>

      <label htmlFor="plain-english-input" className="sr-only">
        Plain-English description of your LLM workload
      </label>
      <textarea
        id="plain-english-input"
        value={description}
        onChange={(e) => setDescription(e.target.value.slice(0, MAX_CHARS))}
        rows={3}
        maxLength={MAX_CHARS}
        placeholder='e.g. "We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets."'
        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 resize-y"
      />

      <div className="mt-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <span>Try an example:</span>
          {EXAMPLE_PROMPTS.map((ex, i) => (
            <button
              key={ex.label}
              type="button"
              onClick={() => {
                setDescription(ex.text);
                setError(null);
              }}
              className="text-teal-700 hover:text-teal-900 underline underline-offset-2 decoration-teal-700/40 hover:decoration-teal-900 font-medium whitespace-nowrap"
            >
              {ex.label}
              {i < EXAMPLE_PROMPTS.length - 1 ? "" : ""}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {description.length}/{MAX_CHARS}
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={handleParse}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg transition-colors whitespace-nowrap min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Parsing…
              </>
            ) : (
              <>
                Fill form with AI
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}

      {parsedNotice && !error && (
        <div
          role="status"
          className="mt-3 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-sm text-teal-900"
        >
          {parsedNotice}
        </div>
      )}
    </section>
  );
};
