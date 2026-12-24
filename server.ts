import "dotenv/config";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { MODEL_CATALOG, PRICING_CHECKED_DATE } from "./src/shared/catalog.ts";
import { generateOptimizationReport } from "./src/shared/costEngine.ts";
import { LeadCaptureRequestSchema, WorkloadLineSchema } from "./src/shared/types.ts";
import {
  INTAKE_RESERVE_USD,
  MAX_INTAKE_CHARS,
  parsePlainEnglishWorkload,
} from "./server/gemini.ts";
import { renderReportOgSvg } from "./server/og.ts";
import {
  checkRateLimit,
  escapeXml,
  getClientIp,
  sanitizeBaseUrl,
} from "./server/security.ts";
import {
  getDailyBudgetStatus,
  getPublicReport,
  saveLead,
  savePublicReport,
  seedDemoReportIfMissing,
  settleDailyBudget,
  tryReserveDailyBudget,
} from "./server/store.ts";

const PORT = Number(process.env.PORT || 3000);
const DAILY_BUDGET_CAP_USD = Math.min(
  5.0,
  Math.max(0.25, Number(process.env.DAILY_LLM_BUDGET_USD || "5.00") || 5.0),
);
const IS_PROD = process.env.NODE_ENV === "production";

const app = express();
app.set("trust proxy", true);
app.use(express.json({ limit: "256kb" }));

// Baseline security headers
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Seed one realistic public report so cold visitors can immediately inspect a live share URL
seedDemoReportIfMissing(
  generateOptimizationReport([
    {
      id: "demo_support",
      name: "Customer support assistant",
      provider: "openai",
      modelId: "gpt-4.1",
      requestsPerMonth: 85_000,
      avgInputTokens: 3_200,
      avgOutputTokens: 420,
      taskType: "chat",
      qualityRequirement: "good_enough",
      cachedPrefixPct: 68,
      batchablePct: 0,
    },
    {
      id: "demo_tagging",
      name: "Nightly ticket tagging & triage",
      provider: "anthropic",
      modelId: "claude-sonnet-5.6",
      requestsPerMonth: 240_000,
      avgInputTokens: 1_100,
      avgOutputTokens: 85,
      taskType: "classification",
      qualityRequirement: "cheapest",
      cachedPrefixPct: 45,
      batchablePct: 100,
    },
    {
      id: "demo_code",
      name: "PR review & code comments",
      provider: "anthropic",
      modelId: "claude-opus-5.6",
      requestsPerMonth: 12_000,
      avgInputTokens: 6_500,
      avgOutputTokens: 900,
      taskType: "code_generation",
      qualityRequirement: "frontier",
      cachedPrefixPct: 55,
      batchablePct: 30,
    },
  ]),
);

const IntakeRequestSchema = z.object({
  description: z.string().trim().min(8).max(MAX_INTAKE_CHARS),
});

const CreateReportSchema = z.object({
  lines: z.array(WorkloadLineSchema).min(1).max(20),
});

// --- API Routes ---

app.get("/api/catalog", (_req, res) => {
  res.json({
    pricingCheckedDate: PRICING_CHECKED_DATE,
    models: MODEL_CATALOG,
  });
});

app.get("/api/budget-status", (_req, res) => {
  const status = getDailyBudgetStatus(DAILY_BUDGET_CAP_USD);
  res.json({
    remainingCallsEstimate: Math.floor(status.remainingUsd / INTAKE_RESERVE_USD),
    capReached: status.remainingUsd < INTAKE_RESERVE_USD,
  });
});

app.post("/api/intake", async (req, res) => {
  const ip = getClientIp(req);
  const rate = checkRateLimit("intake", ip, 8, 60_000);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSec));
    res.status(429).json({
      code: "RATE_LIMITED",
      error: `Too many requests from your IP. Please wait ${rate.retryAfterSec}s or fill the manual form below.`,
    });
    return;
  }

  const rawDescription =
    typeof req.body?.description === "string" ? req.body.description : "";
  if (rawDescription.trim().length > MAX_INTAKE_CHARS) {
    res.status(400).json({
      code: "INPUT_TOO_LONG",
      error: `Description must be ${MAX_INTAKE_CHARS.toLocaleString()} characters or fewer.`,
    });
    return;
  }

  const parsed = IntakeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      code: "INVALID_INPUT",
      error: "Describe your LLM workload in at least 8 characters, or use the manual form.",
    });
    return;
  }

  const reserved = tryReserveDailyBudget(INTAKE_RESERVE_USD, DAILY_BUDGET_CAP_USD);
  if (!reserved) {
    res.status(429).json({
      code: "DAILY_CAP_HIT",
      error:
        "Today's free AI intake budget ($5.00/day cap) has been reached. The manual calculator below is always free and instant.",
    });
    return;
  }

  try {
    const result = await parsePlainEnglishWorkload(parsed.data.description);
    settleDailyBudget(INTAKE_RESERVE_USD, result.estimatedCostUsd);
    res.json(result.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "UNKNOWN";
    // Release reservation if the upstream key isn't configured
    if (message === "MISSING_API_KEY") {
      settleDailyBudget(INTAKE_RESERVE_USD, 0);
      res.status(503).json({
        code: "AI_DISABLED",
        error:
          "Plain-English AI intake isn't configured on this server yet. Enter your workload in the manual form below.",
      });
      return;
    }

    if (
      message === "INVALID_JSON" ||
      message === "INVALID_STRUCTURE" ||
      message === "MISSING_LINES" ||
      message === "INVALID_LINE" ||
      message === "INVALID_PROVIDER" ||
      message === "INVALID_TASK_TYPE" ||
      message === "INVALID_QUALITY_REQ" ||
      message === "INVALID_NUMERIC_FIELD" ||
      message === "SCHEMA_VALIDATION_FAILED" ||
      message === "EMPTY_OUTPUT"
    ) {
      res.status(502).json({
        code: "INVALID_OUTPUT",
        error:
          "The AI parser returned an incomplete format. Your text is preserved — please enter or adjust lines manually below.",
      });
      return;
    }

    if (message === "TIMEOUT") {
      res.status(504).json({
        code: "TIMEOUT",
        error:
          "The AI parser timed out after 12 seconds. Use the manual form below for instant results.",
      });
      return;
    }

    res.status(502).json({
      code: "UPSTREAM_ERROR",
      error:
        "Could not reach the AI intake service right now. The manual calculator works completely offline from AI.",
    });
  }
});

app.post("/api/reports", (req, res) => {
  const ip = getClientIp(req);
  const rate = checkRateLimit("reports", ip, 20, 60_000);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSec));
    res.status(429).json({
      error: "Too many saved reports created recently. Please wait a minute and retry.",
    });
    return;
  }

  const parsed = CreateReportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please check your workload line values (requests and tokens must be positive numbers).",
    });
    return;
  }

  // Always recompute deterministically on the server (never trust client-calculated totals)
  const report = savePublicReport(generateOptimizationReport(parsed.data.lines));
  const baseUrl = sanitizeBaseUrl(process.env.APP_URL, req);
  res.status(201).json({
    id: report.id,
    publicUrl: `${baseUrl}/r/${report.id}`,
    report,
  });
});

app.get("/api/reports/:id", (req, res) => {
  const report = getPublicReport(req.params.id);
  if (!report) {
    res.status(404).json({ error: "Report not found." });
    return;
  }
  // Stored reports never include email, company name, or role.
  res.json(report);
});

app.get("/api/reports/:id/og.svg", (req, res) => {
  const report = getPublicReport(req.params.id);
  if (!report) {
    res.status(404).send("Not found");
    return;
  }
  const svg = renderReportOgSvg(report);
  res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(svg);
});

async function sendReportEmailViaResend(params: {
  to: string;
  reportUrl: string;
  annualSavings: number;
  intent: "save_report" | "book_call" | "price_alerts";
}): Promise<"sent" | "queued_no_provider" | "failed"> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return "queued_no_provider";
  }
  const from = process.env.EMAIL_FROM || "reports@tokentrim.dev";
  const savingsLabel = `$${Math.round(params.annualSavings).toLocaleString("en-US")}/year`;
  const subject =
    params.intent === "price_alerts"
      ? "TokenTrim: Price-drop alerts enabled for your LLM stack"
      : `Your TokenTrim LLM cost report (${savingsLabel} potential savings)`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; line-height: 1.5; max-width: 560px;">
      <h2 style="margin-bottom: 8px;">Your TokenTrim Cost Audit</h2>
      <p style="margin-top: 0; color: #475569;">
        ${
          params.intent === "price_alerts"
            ? "You are subscribed to price-drop alerts for the models in this workload."
            : `Your report estimates <strong>${escapeXml(savingsLabel)}</strong> in potential savings across model swaps, routing, caching, batch pricing, and committed capacity.`
        }
      </p>
      <p style="margin: 24px 0;">
        <a href="${escapeXml(params.reportUrl)}" style="background: #0f766e; color: #ffffff; padding: 12px 20px; border-radius: 8px; text-decoration: none; font-weight: 600;">
          Open public report
        </a>
      </p>
      <p style="font-size: 13px; color: #64748b;">
        Note: Your email and company details are never shown on the public link.
      </p>
    </div>
  `;

  try {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject,
        html,
      }),
    });
    return resp.ok ? "sent" : "failed";
  } catch {
    return "failed";
  }
}

app.post("/api/leads", async (req, res) => {
  const ip = getClientIp(req);
  const rate = checkRateLimit("leads", ip, 5, 10 * 60_000);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSec));
    res.status(429).json({
      error: `Too many submissions. Please wait ${rate.retryAfterSec}s before trying again.`,
    });
    return;
  }

  const parsed = LeadCaptureRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a valid work email address." });
    return;
  }

  const report = getPublicReport(parsed.data.reportId);
  if (!report) {
    res.status(404).json({ error: "Associated report not found. Save the report first." });
    return;
  }

  const baseUrl = sanitizeBaseUrl(process.env.APP_URL, req);
  const reportUrl = `${baseUrl}/r/${report.id}`;

  const emailStatus = await sendReportEmailViaResend({
    to: parsed.data.email,
    reportUrl,
    annualSavings: report.totalAnnualSavingsWithCommitted,
    intent: parsed.data.intent,
  });

  const saved = saveLead(parsed.data, emailStatus);
  res.status(201).json({
    ok: true,
    leadId: saved.id,
    reportUrl,
    emailStatus,
  });
});

// --- Dynamic HTML Meta Tag Injection for Shareable URLs (/r/:id) ---

function injectReportMeta(html: string, reportId: string, baseUrl: string): string {
  const report = getPublicReport(reportId);
  if (!report) return html;

  const annual = Math.round(report.totalAnnualSavingsWithCommitted).toLocaleString("en-US");
  const title =
    report.tierBucket === "already_efficient"
      ? "Already efficient LLM stack – TokenTrim Audit"
      : `Save $${annual}/yr on LLM API spend – TokenTrim Audit`;
  const description =
    report.tierBucket === "already_efficient"
      ? `Audited ${report.lines.length} LLM workload line(s) across ${report.pricingCheckedDate} pricing. Minimal list-price savings remaining.`
      : `Current spend $${Math.round(report.totalCurrentMonthly).toLocaleString("en-US")}/mo → $${Math.round(report.totalCommittedMonthly).toLocaleString("en-US")}/mo optimized (${Math.round(report.savingsPctWithCommitted)}% reduction). Public audit by TokenTrim.`;
  const ogImage = `${baseUrl}/api/reports/${reportId}/og.svg`;
  const canonicalUrl = `${baseUrl}/r/${reportId}`;

  const safeTitle = escapeXml(title);
  const safeDesc = escapeXml(description);
  const safeImg = escapeXml(ogImage);
  const safeUrl = escapeXml(canonicalUrl);

  return html
    .replace(/<title>.*?<\/title>/s, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"[^>]*>/s,
      `<meta name="description" content="${safeDesc}" />`,
    )
    .replace(
      /<meta\s+property="og:title"[^>]*>/s,
      `<meta property="og:title" content="${safeTitle}" />`,
    )
    .replace(
      /<meta\s+property="og:description"[^>]*>/s,
      `<meta property="og:description" content="${safeDesc}" />`,
    )
    .replace(
      /<meta\s+name="twitter:title"[^>]*>/s,
      `<meta name="twitter:title" content="${safeTitle}" />`,
    )
    .replace(
      /<meta\s+name="twitter:description"[^>]*>/s,
      `<meta name="twitter:description" content="${safeDesc}" />`,
    )
    .replace(
      "</head>",
      `  <meta property="og:url" content="${safeUrl}" />\n  <meta property="og:image" content="${safeImg}" />\n  <meta name="twitter:image" content="${safeImg}" />\n  <link rel="canonical" href="${safeUrl}" />\n  </head>`,
    );
}

async function startServer(): Promise<void> {
  if (!IS_PROD) {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });

    app.get("/r/:id", async (req, res, next) => {
      try {
        const templatePath = path.resolve(process.cwd(), "index.html");
        let html = fs.readFileSync(templatePath, "utf8");
        html = await vite.transformIndexHtml(req.originalUrl, html);
        const baseUrl = sanitizeBaseUrl(process.env.APP_URL, req);
        res.status(200).set({ "Content-Type": "text/html" }).end(injectReportMeta(html, req.params.id, baseUrl));
      } catch (e) {
        next(e);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    const indexPath = path.resolve(distDir, "index.html");

    app.get("/r/:id", (req, res) => {
      const html = fs.readFileSync(indexPath, "utf8");
      const baseUrl = sanitizeBaseUrl(process.env.APP_URL, req);
      res.status(200).set({ "Content-Type": "text/html" }).end(injectReportMeta(html, req.params.id, baseUrl));
    });

    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(indexPath);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`TokenTrim server listening on http://localhost:${PORT}`);
  });
}

startServer();
