# Architecture

## System diagram

```mermaid
flowchart LR
    U[Visitor Browser] -->|HTTPS| S[Express Server]
    U -->|Client state| LS[(localStorage)]
    S -->|Static / Vite SPA| UI[React + Tailwind + Recharts]
    U -->|POST /api/intake| RL[IP Rate Limiter + $5/day Cap]
    RL -->|Validated prompt| G[Gemini Interactions API]
    G -->|Structured JSON| Z[Zod Schema Validator]
    Z -->|Editable lines w/ inferred flags| UI
    U -->|POST /api/reports| CE[Deterministic Cost Engine]
    CE -->|Public stripped snapshot| DB[(server/store.ts)]
    U -->|POST /api/leads| LRL[Lead Rate Limiter]
    LRL --> DB
    LRL -->|Optional RESEND_API_KEY| E[Resend API]
    C[Social Crawler /r/:id] --> S
    S -->|Injects OG + Twitter tags| HTML[index.html]
    C -->|GET /api/reports/:id/og.svg| OG[SVG Card Generator]
```

## Data flow: plain-English input to final report

1. Visitor arrives cold on `/` with zero login required. Form state persists automatically in `localStorage` (`tokentrim_workload_v1`).
2. Visitor optionally types a plain-English workload description (`<= 2,000` chars) and clicks **Fill form with AI**.
3. `POST /api/intake` checks the per-IP rate limit (8 req/min), validates input length, and atomically reserves `$0.008` against the UTC daily `$5.00` spend cap.
4. `server/gemini.ts` invokes `ai.interactions.create()` with `model: "gemini-helium"`, `store: false`, `response_format` JSON schema, and a 12-second timeout.
5. `validateAndNormalizeIntakeOutput()` parses JSON, validates every enum and numeric bound with Zod, normalizes unknown model IDs within a valid provider, and preserves `inferredFields`.
6. The client populates the editable multi-line workload form and marks inferred values in amber so the user reviews them before any cost calculation runs.
7. If the AI call fails, times out, returns invalid JSON, hits rate limits, or hits the daily cap, a clear inline banner directs the visitor to the manual form (or CSV uploader), which works completely without AI.
8. Clicking **Calculate savings report** computes an immediate local preview using the shared `src/shared/costEngine.ts`, then sends the raw lines to `POST /api/reports`.
9. The server recomputes the report deterministically, assigns a short URL-safe ID (`rep_xxxxxxxx`), persists the stripped public report (no email, company name, or role), and pushes `/r/:id` to browser history.
10. Social crawlers requesting `/r/:id` receive `index.html` with injected Open Graph and Twitter card metadata pointing to `/api/reports/:id/og.svg`.
11. After seeing results, high-savings users (`>= $1,000/mo`) see a prominent Meterline call CTA, while already-efficient users (`< $50/mo` self-serve) see an honest no-upsell message and price-drop alert signup. Submitting `POST /api/leads` stores the lead separately from the public report and optionally sends a link via Resend.

## Why this stack

- **React + Vite + TypeScript:** Fast builds, clean component boundaries, and shared pure-TypeScript modules (`src/shared/*`) imported identically by both client and server so preview math and server math never drift.
- **Express 4 (`server.ts`):** Minimal single-process server that handles Vite dev middleware, static production serving, API routes, SSR Open Graph meta tag injection for `/r/:id`, and dynamic SVG card generation without framework lock-in.
- **Tailwind CSS v4 + Recharts:** Zero runtime CSS overhead, crisp responsive tables, accessible focus states, and lightweight SVG bar charting for the lever waterfall.
- **Zod + Node native test runner (`node:test`):** Schema validation at trust boundaries with zero heavy test-framework dependencies.

## Keeping LLM cost and latency bounded

- **Model choice:** `gemini-helium` with `generation_config: { thinking_level: "low" }` keeps latency ~1–3s and token cost under `$0.001` per average request.
- **Hard limits:** 2,000-character input cap, 12-second request timeout, `8 req/min` per-IP rate limit, and `store: false` so user text is not retained by the upstream API.
- **Pre-reserved $5/day cap:** Every call reserves `$0.008` in `data/tokentrim-store.json` before hitting Gemini and settles downward afterward. Even with 100% failed/expensive calls, total daily exposure cannot exceed `$5.00/day`.

## Scaling to 10,000 reports per day

1. **Database:** Replace `server/store.ts` atomic JSON writes with PostgreSQL (Supabase / Neon / Cloud SQL) with indexed `reports(id)`, `leads(email, report_id)`, and an atomic SQL `daily_budget` table using `UPDATE ... WHERE spent + $1 <= cap`.
2. **Distributed rate limiting:** Move the in-memory `Map` in `server/security.ts` to Redis / Upstash so limits hold across horizontally scaled instances.
3. **OG image caching & rasterization:** Render PNG Open Graph images via `@resvg/resvg-js` or Satori (some legacy clients prefer PNG over SVG) and cache them behind Cloudflare CDN with immutable ETags keyed by report ID.
4. **Async email & price-watch worker:** Queue Resend emails and periodic price-change diffs through a job queue (Inngest / BullMQ / SQS).
5. **Catalog versioning:** Version `MODEL_CATALOG` by effective date so historical reports remain reproducible when providers update list prices.
