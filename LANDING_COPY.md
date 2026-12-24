# Landing Copy

## Hero headline (8 words)
**Stop paying frontier prices for routine LLM calls**

## Hero subheadline (24 words)
Audit your spend across six providers and uncover real model, caching, batch, and routing savings with transparent math and zero double-counting.

## Primary CTA copy
**Calculate savings report** *(secondary intake action: **Fill form with AI**)*

## Social proof block *(mocked — labeled per brief)*
> **MOCKED PLACEHOLDER COPY (replace with real customer quotes post-launch):**
> - *"We cut our support bot bill from $6,400 to $1,900/mo in one sprint by moving FAQs to a smaller model and turning on prefix caching."* — Maya Lin, Head of Engineering, Ledgerflow *(mocked)*
> - *"First cost tool I trusted enough to paste in Slack because it actually refused to stack cache discounts on our nightly batch jobs."* — Arjun Rao, Staff Engineer, ParcelOps *(mocked)*
> - *"Exported one CSV, saw $41k/yr on the table, and booked a committed capacity review the same afternoon."* — Claire Bennett, CTO, Northstar Docs *(mocked)*

## FAQ

### 1. Is my data stored?
Your editable workload lines persist in your browser's `localStorage` so refreshes never wipe your work. When you generate a shareable link (`/r/:id`), only models, volumes, task types, and computed savings are stored server-side. Your email, company name, and role are stored separately and **never** appear on public URLs or Open Graph images. Plain-English AI intake calls set `store: false` so inputs are not retained by the upstream LLM API.

### 2. How accurate is this?
TokenTrim uses official published per-token, prompt-cache, and batch rates from OpenAI, Anthropic, Google (Gemini), Mistral, DeepSeek, and hosted Llama providers (Together AI and Groq), all cited in `PRICING_SOURCES.md` and dated `2026-12-24`. Real-world savings depend on your actual cache hit rate, prompt length distribution, and evaluation pass rates when downgrading models — treat this as an engineering baseline to validate against a small shadow eval before cutover.

### 3. Why don't you use AI to calculate the savings?
LLMs hallucinate arithmetic and invent optimistic discounts. We only use AI where natural language helps: converting a messy sentence into editable JSON form fields, with every guessed value marked `(inferred)`. Every dollar figure is deterministic TypeScript running sequentially so levers never double-count.

### 4. What happens if the AI parser fails or hits the daily cap?
The plain-English parser has a strict `$5.00/day` hard spending cap and per-IP rate limiting. If the cap is reached, the call times out, or the output fails schema validation, your text is preserved and you can continue seamlessly in the manual form or import a usage CSV. The calculator works 100% with AI turned off.

### 5. What if my setup is already cheap?
We don't invent savings. If your workload has less than `$50/month` in remaining self-serve savings at current published list rates, TokenTrim tells you honestly and offers an optional price-drop alert instead of a sales call.
