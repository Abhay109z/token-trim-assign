import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { LeadCaptureRequest, OptimizationReport } from "../src/shared/types.ts";

export interface StoredLeadRecord extends LeadCaptureRequest {
  id: string;
  createdAt: string;
  emailStatus: "sent" | "queued_no_provider" | "failed";
}

interface StoreShape {
  reports: Record<string, OptimizationReport>;
  leads: StoredLeadRecord[];
  dailySpendUsd: Record<string, number>;
  dailyIntakeCalls: Record<string, number>;
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const STORE_PATH = path.resolve(DATA_DIR, "tokentrim-store.json");

function emptyStore(): StoreShape {
  return {
    reports: {},
    leads: [],
    dailySpendUsd: {},
    dailyIntakeCalls: {},
  };
}

let cache: StoreShape | null = null;

function ensureLoaded(): StoreShape {
  if (cache) return cache;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      const parsed = JSON.parse(raw) as Partial<StoreShape>;
      cache = {
        reports: parsed.reports && typeof parsed.reports === "object" ? parsed.reports : {},
        leads: Array.isArray(parsed.leads) ? parsed.leads : [],
        dailySpendUsd:
          parsed.dailySpendUsd && typeof parsed.dailySpendUsd === "object"
            ? parsed.dailySpendUsd
            : {},
        dailyIntakeCalls:
          parsed.dailyIntakeCalls && typeof parsed.dailyIntakeCalls === "object"
            ? parsed.dailyIntakeCalls
            : {},
      };
      return cache;
    }
  } catch {
    // Corrupted store file falls back to clean store without crashing server startup.
  }
  cache = emptyStore();
  return cache;
}

function persist(store: StoreShape): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), "utf8");
  fs.renameSync(tmpPath, STORE_PATH);
}

function utcDayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function generateReportId(): string {
  // URL-safe short ID (10 chars)
  return `rep_${crypto.randomBytes(6).toString("base64url").slice(0, 8)}`;
}

export function savePublicReport(report: OptimizationReport): OptimizationReport {
  const store = ensureLoaded();
  const id = report.id && /^rep_[A-Za-z0-9_-]{6,20}$/.test(report.id) ? report.id : generateReportId();
  const stored: OptimizationReport = { ...report, id };
  store.reports[id] = stored;
  persist(store);
  return stored;
}

export function getPublicReport(id: string): OptimizationReport | null {
  if (!/^rep_[A-Za-z0-9_-]{4,24}$/.test(id)) return null;
  const store = ensureLoaded();
  return store.reports[id] ?? null;
}

export function saveLead(
  lead: LeadCaptureRequest,
  emailStatus: StoredLeadRecord["emailStatus"],
): StoredLeadRecord {
  const store = ensureLoaded();
  const record: StoredLeadRecord = {
    ...lead,
    id: `lead_${crypto.randomBytes(6).toString("hex")}`,
    createdAt: new Date().toISOString(),
    emailStatus,
  };
  store.leads.push(record);
  persist(store);
  return record;
}

export function getDailyBudgetStatus(budgetCapUsd: number): {
  day: string;
  spentUsd: number;
  calls: number;
  capUsd: number;
  remainingUsd: number;
} {
  const store = ensureLoaded();
  const day = utcDayKey();
  const spentUsd = store.dailySpendUsd[day] ?? 0;
  const calls = store.dailyIntakeCalls[day] ?? 0;
  return {
    day,
    spentUsd,
    calls,
    capUsd: budgetCapUsd,
    remainingUsd: Math.max(0, budgetCapUsd - spentUsd),
  };
}

/**
 * Atomically reserves an upper-bound cost reservation before calling the LLM
 * so concurrent requests can never overshoot the hard daily spending cap.
 */
export function tryReserveDailyBudget(reserveUsd: number, budgetCapUsd: number): boolean {
  const store = ensureLoaded();
  const day = utcDayKey();
  const current = store.dailySpendUsd[day] ?? 0;
  if (current + reserveUsd > budgetCapUsd) {
    return false;
  }
  store.dailySpendUsd[day] = Number((current + reserveUsd).toFixed(6));
  store.dailyIntakeCalls[day] = (store.dailyIntakeCalls[day] ?? 0) + 1;
  persist(store);
  return true;
}

/**
 * Adjusts reservation upward only if actual billed estimate exceeded the reserve,
 * keeping unused buffer released gently when known.
 */
export function settleDailyBudget(reservedUsd: number, actualUsd: number): void {
  const store = ensureLoaded();
  const day = utcDayKey();
  const current = store.dailySpendUsd[day] ?? 0;
  const next = Math.max(0, current - reservedUsd + Math.max(0, actualUsd));
  store.dailySpendUsd[day] = Number(next.toFixed(6));
  persist(store);
}

/**
 * Seeds one realistic demo report so cold visitors clicking "View sample report"
 * have an immediate live public URL (/r/rep_demo01) without any login or AI call.
 */
export function seedDemoReportIfMissing(report: OptimizationReport): void {
  const store = ensureLoaded();
  if (!store.reports["rep_demo01"]) {
    store.reports["rep_demo01"] = { ...report, id: "rep_demo01" };
    persist(store);
  }
}
