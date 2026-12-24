# Unit Economics (TokenTrim -> Meterline)

## What one converted customer is worth (LTV)
Assumptions for an average Series A–B customer entering via TokenTrim's high-savings path (`>= $1,000/mo` savings identified):
- **Average monthly LLM spend through Meterline gateway:** `$10,000 / month` (`$120,000 / year` GMV)
- **Meterline gross margin / take rate on committed capacity + routing:** `15%` net margin (after bulk committed discounts from providers and gateway infra)
- **Gross profit per customer:** `$120,000 × 15% = $18,000 / year` (`$1,500 / month`)
- **Average customer lifetime:** `2.5 years` (annual committed contracts, assumed `25–30%` annual net churn offset slightly by expansion)
- **Estimated LTV (gross-profit basis):** `$18,000 × 2.5 = $45,000`

*(Conservative sensitivity: at `$5,000/mo` spend and `12%` net margin, annual gross profit is `$7,200` and 2-year LTV is `$14,400`.)*

## Customer acquisition cost (CAC) by GTM channel
TokenTrim itself costs very little to run:
- Hosting + database + Resend: `~$40 / month`
- Plain-English Gemini intake cap: max `$5/day = ~$150 / month` worst case (realistic `~$20 / month` at ~1,000 intakes/mo)
- Total tool infra cost: `~$60–$190 / month`

Channel CAC (including founder/engineer time valued at `$100/hr` for honest unit economics):
| Channel | Monthly Cost | Est. Paying Customers / mo | Effective CAC |
| --- | --- | --- | --- |
| Organic (`Show HN` / SEO / X tear-downs) | `$1,200` (10 hrs content + `$200` infra) | `1.5` | `~$800` |
| Targeted community / Slack replies | `$1,500` (15 hrs research & replies) | `1.0` | `~$1,500` |
| Sales-assisted CSV outbound (Meterline unique) | `$2,500` (AE time + tooling) | `2.0` | `~$1,250` |
| Paid search later (benchmark sanity check) | `$5,000` | `1.0–1.5` | `~$3,300–$5,000` |

## Funnel conversion rates needed to be profitable
Baseline funnel per **1,000 completed reports**:
- **Report -> High-savings bucket (`>= $1,000/mo`):** `25%` (`250` reports)
- **Report -> Email captured (qualified lead):** `10%` of high-savings = `25` leads *(overall ~8% including lower-tier alert signups)*
- **Lead -> Discovery call booked:** `25%` = `6.25` calls
- **Call -> Paying Meterline customer:** `20%` = **`1.25` paying customers per 1,000 reports** (`0.125%` end-to-end)

Profitability check at `$1,500` blended CAC + `$1,500` onboarding/sales cost (`$3,000` total fully-loaded CAC):
- **LTV : CAC** = `$45,000 / $3,000 = 15 : 1`
- **Payback period** = `$3,000 / $1,500 gross profit per month = 2.0 months`
- **Break-even floor:** Even if conversion drops 4× (1 customer per 4,000 reports, CAC rises to `$8,000`), Meterline stays profitable within `5.3 months` of payback.

## What has to be true for $1M ARR in 18 months
Assuming **net revenue / ARR** is Meterline's `$18,000/yr` gross margin take per average customer (not raw token pass-through):
- **Customers needed:** `$1,000,000 / $18,000 ≈ 56` active paying customers (say **60** to buffer churn).
- **Total calls needed (at 20% close rate):** `60 / 0.20 = 300` discovery calls (`~17 / month`).
- **Qualified high-savings leads needed (at 25% booking):** `300 / 0.25 = 1,200` leads (`~67 / month`).
- **Completed reports needed (at 2.5% qualified-lead rate across all reports):** `1,200 / 0.025 = 48,000` completed reports over 18 months (`~2,670 / month`).
- **Top-of-funnel visitors needed (at 35% completion):** `~7,600` targeted visitors/month.

**Key risk:** If TokenTrim attracts mostly hobbyists spending `<$500/mo`, high-savings share falls below 5% and ARR misses by 5×. Success requires anchoring distribution where Series A–B engineering leads already feel API bill pain (`Show HN` bill teardowns, FinOps newsletters, and Meterline sales CSV diagnostics).
