import type { OptimizationReport } from "../src/shared/types.ts";
import { escapeXml } from "./security.ts";

function fmtUsd(amount: number): string {
  if (amount >= 1000) {
    return `$${Math.round(amount).toLocaleString("en-US")}`;
  }
  return `$${amount.toFixed(0)}`;
}

export function renderReportOgSvg(report: OptimizationReport): string {
  const annual = fmtUsd(report.totalAnnualSavingsWithCommitted);
  const current = fmtUsd(report.totalCurrentMonthly);
  const optimized = fmtUsd(report.totalCommittedMonthly);
  const selfServe = fmtUsd(report.totalSelfServeMonthly);
  const pct = Math.round(report.savingsPctWithCommitted);
  const lineCount = report.lines.length;

  const modelSummary = report.lines
    .slice(0, 2)
    .map((l) => `${l.currentModel.displayName} → ${l.recommendedModel.displayName}`)
    .join("  ·  ");

  const headline =
    report.tierBucket === "already_efficient"
      ? "Already efficient stack"
      : `Save ${annual}/year`;

  const subtitle =
    report.tierBucket === "already_efficient"
      ? `Current spend ${current}/mo · Minimal savings left at list rates`
      : `${pct}% projected reduction across ${lineCount} workload ${lineCount === 1 ? "line" : "lines"}`;

  const maxBar = Math.max(report.totalCurrentMonthly, 1);
  const curW = 480;
  const selfW = Math.max(16, Math.round((report.totalSelfServeMonthly / maxBar) * 480));
  const comW = Math.max(16, Math.round((report.totalCommittedMonthly / maxBar) * 480));

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1200" height="630" viewBox="0 0 1200 630" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#F8FAFC"/>
  <rect x="44" y="44" width="1112" height="542" rx="20" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>

  <!-- Top Brand Header -->
  <text x="92" y="112" fill="#0F172A" font-family="system-ui, -apple-system, sans-serif" font-size="28" font-weight="700" letter-spacing="-0.5">TokenTrim</text>
  <text x="242" y="111" fill="#64748B" font-family="system-ui, -apple-system, sans-serif" font-size="19" font-weight="500">by Meterline · LLM Cost Audit</text>
  <text x="1108" y="111" text-anchor="end" fill="#64748B" font-family="ui-monospace, monospace" font-size="16">Prices checked ${escapeXml(report.pricingCheckedDate)}</text>
  <line x1="92" y1="138" x2="1108" y2="138" stroke="#E2E8F0" stroke-width="1.5"/>

  <!-- Main Savings Headline -->
  <text x="92" y="218" fill="#0F766E" font-family="system-ui, -apple-system, sans-serif" font-size="20" font-weight="600">PROJECTED OPTIMIZATION REPORT</text>
  <text x="92" y="298" fill="#0F172A" font-family="system-ui, -apple-system, sans-serif" font-size="76" font-weight="700" letter-spacing="-2">${escapeXml(headline)}</text>
  <text x="92" y="346" fill="#475569" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="400">${escapeXml(subtitle)}</text>

  <!-- Spend Bars -->
  <text x="92" y="418" fill="#64748B" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="600">CURRENT</text>
  <rect x="220" y="399" width="${curW}" height="26" rx="6" fill="#CBD5E1"/>
  <text x="${220 + curW + 18}" y="418" fill="#0F172A" font-family="ui-monospace, monospace" font-size="20" font-weight="600">${escapeXml(current)}/mo</text>

  <text x="92" y="462" fill="#64748B" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="600">SELF-SERVE</text>
  <rect x="220" y="443" width="${selfW}" height="26" rx="6" fill="#0D9488"/>
  <text x="${220 + selfW + 18}" y="462" fill="#0F766E" font-family="ui-monospace, monospace" font-size="20" font-weight="600">${escapeXml(selfServe)}/mo</text>

  <text x="92" y="506" fill="#64748B" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="600">WITH 20%</text>
  <rect x="220" y="487" width="${comW}" height="26" rx="6" fill="#0F766E"/>
  <text x="${220 + comW + 18}" y="506" fill="#065F46" font-family="ui-monospace, monospace" font-size="20" font-weight="600">${escapeXml(optimized)}/mo</text>

  <!-- Footer -->
  <line x1="92" y1="534" x2="1108" y2="534" stroke="#E2E8F0" stroke-width="1"/>
  <text x="92" y="564" fill="#475569" font-family="system-ui, -apple-system, sans-serif" font-size="17">${escapeXml(modelSummary.slice(0, 74))}</text>
  <text x="1108" y="564" text-anchor="end" fill="#64748B" font-family="system-ui, -apple-system, sans-serif" font-size="16">Public report · Email &amp; company stripped</text>
</svg>`;
}
