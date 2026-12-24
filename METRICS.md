# Metrics

TokenTrim is a **high-intent lead-generation calculator** most engineers run once or twice a quarter, not a daily workspace. Daily active users (DAU) would reward vanity tinkering rather than business value.

## North Star metric
**Qualified High-Savings Leads Captured per Month** *(unique work emails submitted on reports with `>= $1,000/month` total projected savings).*

Why this metric: It simultaneously proves the tool reached real buyers (not students running `$10/mo` hobby workloads), delivered trustworthy enough math to earn an email *after* showing value, and created pipeline Meterline can convert profitably.

## 3 input metrics that drive it
1. **Audit completion rate** (`completed reports / unique landing visitors`, target `>= 30%`): Measures whether plain-English intake, CSV import, and pre-filled defaults lower the token-counting friction enough for cold visitors to finish.
2. **Shareable link rate** (`public /r/:id links copied or opened by a second IP / completed reports`, target `>= 15%`): Measures whether the Results page and dynamic OG card act as a real B2B growth loop inside engineering Slack channels and X.
3. **High-savings share** (`reports >= $1,000/mo savings / completed reports`, target `>= 20%`): Measures targeting quality across acquisition channels (e.g. HN bill-shock threads vs generic prompt tutorials).

## What to instrument first (Week 1)
Five minimal, privacy-respecting server/client events (no invasive session replay):
1. `intake_submitted` (props: `outcome: success | timeout | invalid_output | cap_hit | rate_limited`, `latency_ms`)
2. `report_calculated` (props: `line_count`, `used_ai_intake`, `used_csv`, `tier_bucket`, `current_monthly_band`)
3. `report_shared` (props: `method: copy_link | share_x | og_preview`)
4. `lead_submitted` (props: `intent: book_call | save_report | price_alerts`, `tier_bucket`, `spend_band`)
5. `report_viewed_external` (server hit on `/r/:id` from a different referrer/IP than creator)

## What number would make us change direction
**If after 1,000 completed audits fewer than 1.5% produce a qualified high-savings email (`< 15` leads), OR fewer than 10% of reports exceed `$1,000/mo` in savings:**
- We would stop investing in top-of-funnel consumer viral loops and pivot acquisition directly toward **invoice CSV ingestion for outbound sales and finance teams** (where spend qualification happens *before* the tool runs), and tighten the landing headline around engineering teams spending `$5k+/month`.
