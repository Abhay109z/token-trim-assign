# TokenTrim by Meterline

TokenTrim is a free LLM API cost optimizer built for engineering leads and startup founders who want to stop overpaying for frontier models on routine workloads. Visitors describe their workload in plain English (or fill a structured multi-line form or import a usage CSV), get an instant non-double-counted savings breakdown across six providers, and share a stripped public URL with a dynamic Open Graph preview card.

- **Live Deployed URL:** https://ais-pre-arpfjcdzzfjy5hto4hf5cm-169103441923.asia-southeast1.run.app
- **Demo Video & Screenshots:** Record your demo walkthrough and attach 3+ screenshots of the deployed app before submitting.

## Quick start

```bash
npm install
cp .env.example .env
# Set GEMINI_API_KEY in .env (optional — the manual calculator works without AI)
npm run dev
```

Visit `http://localhost:3000`.

### Automated checks

```bash
npm run lint    # TypeScript type-check (tsc --noEmit)
npm test        # Node native test runner (11 tests)
npm run build   # Vite client bundle + esbuild server bundle
npm start       # Run production server on PORT (default 3000)
```

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | For AI intake | Server-side Gemini API key used only by `POST /api/intake` |
| `APP_URL` | Recommended | Public origin used for canonical OG URLs and email report links |
| `RESEND_API_KEY` | Optional | Transactional email key for sending saved report links via Resend |
| `EMAIL_FROM` | Optional | Verified sender address for Resend emails |
| `DAILY_LLM_BUDGET_USD` | Optional | Hard daily spend cap for AI intake (default & max capped at `5.00`) |

### Deployment

Deploy as a single Node.js service (Render, Fly.io, Railway, or Cloud Run) with build command `npm run build` and start command `npm start`. Ensure `PORT` is exposed and attach a persistent volume for `data/` (or swap `server/store.ts` for Postgres / Supabase / Neon).

## Decisions

1. **Deterministic cost math with AI confined to intake.** Asking an LLM to calculate pricing or recommend savings invites arithmetic hallucinations and destroys trust with engineers. Gemini is called strictly once to turn plain English into Zod-validated JSON workload lines; every dollar figure is pure deterministic TypeScript.
2. **Sequential lever ordering instead of naive stacked percentages.** Prompt caching is evaluated strictly on the *surviving* post-downgrade/post-routing model mix and *only* on the non-batch share of traffic. This prevents double-counting discounts on overlapping tokens and produces numbers finance and engineering leads will defend.
3. **Server-side recalculation on report creation.** `POST /api/reports` ignores any client-computed totals and recomputes the full optimization report from validated inputs before saving a stripped public snapshot. No visitor can forge a fake "$500k/yr saved" Open Graph card.
4. **File-backed atomic store abstraction in `server/store.ts`.** Keeping persistence behind clean `savePublicReport` / `getPublicReport` / `saveLead` / `tryReserveDailyBudget` helpers allows zero-friction local runs and CI while making a swap to Supabase, Neon, or Cloud SQL a single-module change.
5. **Pre-reserved $5/day LLM budget cap.** Rather than checking spend *after* a Gemini call finishes (which allows parallel bursts to overshoot), `server/store.ts` atomically reserves `$0.008` per call *before* invoking the upstream API and settles downward afterward.
