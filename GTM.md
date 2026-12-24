# Go-To-Market Plan (TokenTrim by Meterline)

## Exact target user
**VP of Engineering or Staff Backend Engineer at a Series A–B B2B SaaS company** (15–80 employees) that shipped an LLM-backed feature 6–18 months ago and now spends **$5,000–$40,000/month** across OpenAI and Anthropic without a dedicated ML infra team.

## The moment they need this tool
Two triggers push them to search:
1. **The monthly billing surprise:** Finance flags the OpenAI or Anthropic invoice climbing 30–60% quarter-over-quarter ahead of a board deck or runway review, and asks *"why is AI our #2 cloud cost behind AWS?"*
2. **A new model release:** A provider drops a cheaper mini/flash tier and the CTO drops a Slack link saying *"should we switch? how much would we actually save?"*

They search Google/HN for `"LLM API cost calculator"`, `"reduce OpenAI bill"`, `"prompt caching savings calculator"`, or `"GPT-4 vs Haiku cost"`.

## Where they spend time online
- **Communities:** Hacker News (`Show HN`, monthly cost threads), Reddit (`r/LocalLLaMA`, `r/SaaS`, `r/ExperiencedDevs`), Indie Hackers.
- **Newsletters:** *Latent Space*, *TLDR AI*, *ByteByteGo*, *The Pragmatic Engineer*.
- **Discord / Slack:** *Latent Space*, *OpenRouter*, *LangChain / LlamaIndex*, and *Rands Leadership Slack* (`#ai-eng`).
- **X lists:** Applied AI engineers and FinOps builders sharing real AWS/LLM bill tear-downs.

## First 100 users in 30 days ($0 paid budget)
1. **Days 1–5 — Public bill tear-down post (30–40 users):** Publish an anonymized sample audit (`/r/rep_demo01`) breaking down how a realistic $8k/mo stack drops below $1.5k/mo using sequential, non-double-counted math. Share the screenshot + public link on Hacker News (`Show HN`) and X.
2. **Days 6–15 — Direct cold outreach to 25 founders/eng leads (20–25 users):** Reply genuinely to recent HN/Reddit posts mentioning rising OpenAI/Anthropic bills with a pre-filled TokenTrim link showing their exact stack (no pitch, just math).
3. **Days 16–22 — Open-source pricing table PRs (15–20 users):** Open-source `PRICING_SOURCES.md` + `MODEL_TIERS.md` and submit TokenTrim to curated awesome-lists (`awesome-llm`, `awesome-finops`) and developer Slack channels.
4. **Days 23–30 — Newsletter micro-mentions & share loop (20–25 users):** Pitch *TLDR AI* and *Latent Space* editors with one concrete insight (*"most teams double-count prompt caching on batch traffic"*). Every visitor who shares `/r/:id` in internal Slack pulls in 2–3 teammates (CTO, Finance, Lead Engineer).

## One distribution channel only Meterline can use
**Committed-capacity renewal & gateway onboarding benchmarks.** Every team that talks to Meterline sales already exports an OpenAI/Anthropic CSV. Turning TokenTrim's CSV importer into Meterline's standard outbound diagnostic—*"drop your last invoice CSV to see what you leave on the table before our call"*—gives Meterline proprietary, anonymized savings-benchmark data no generic calculator can replicate.

## What good Week-1 numbers look like
- **400–600 unique visitors** (primarily from `Show HN` + X tear-down)
- **>= 30% audit completion rate** (120–180 calculated reports)
- **>= 12% share-link creation** (15–22 `/r/:id` links copied or shared)
- **>= 8% email capture** (10–15 work emails saved)
- **3–5 qualified high-savings leads** (`>= $1,000/mo` projected savings) booking Meterline calls
