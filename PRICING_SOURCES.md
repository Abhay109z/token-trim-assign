# Pricing Sources

Every rate in `src/shared/catalog.ts` is listed in USD per **1 million tokens** as checked on **2026-12-24**.

## OpenAI
- GPT-5.4 (`gpt-5.4`): input $2.50 / output $15.00 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-24
- GPT-4.1 (`gpt-4.1`): input $2.00 / output $8.00 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-24
- GPT-4.1 mini (`gpt-4.1-mini`): input $0.40 / output $1.60 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-24
- GPT-4.1 nano (`gpt-4.1-nano`): input $0.10 / output $0.40 per 1M tokens — https://openai.com/api/pricing/ — checked 2026-12-24
- Prompt caching: write 1.0x (automatic) / read $0.25 (`gpt-5.4`), $0.50 (`gpt-4.1`), $0.10 (`gpt-4.1-mini`), $0.025 (`gpt-4.1-nano`) per 1M tokens (min 1,024 tokens) — https://openai.com/api/pricing/ — checked 2026-12-24
- Batch API: 50% off input and output (24h window) — https://openai.com/api/pricing/ — checked 2026-12-24

## Anthropic
- Claude Opus 5.6 (`claude-opus-5.6`): input $4.00 / output $20.00 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-24
- Claude Sonnet 5.6 (`claude-sonnet-5.6`): input $2.00 / output $10.00 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-24
- Claude Haiku 5.5 (`claude-haiku-5.5`, <=100k context): input $0.10 / output $0.50 per 1M tokens — https://www.anthropic.com/pricing — checked 2026-12-24
- Prompt caching: write 1.25x base input (5-min TTL) / read $0.20 (`opus`), $0.10 (`sonnet`), $0.01 (`haiku`) per 1M tokens (min 512 tokens) — https://www.anthropic.com/pricing — checked 2026-12-24
- Message Batches API: 50% off input and output (24h window) — https://www.anthropic.com/pricing — checked 2026-12-24

## Google (Gemini)
- Gemini Pro (`gemini-pro`, <=200k standard tier): input $2.00 / output $12.00 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-24
- Gemini Flash (`gemini-flash`): input $0.75 / output $3.75 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-24
- Gemini Flash-Lite (`gemini-flash-lite`): input $0.10 / output $0.40 per 1M tokens — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-24
- Context caching: write 1.0x / read 10% of base input ($0.20 / $0.075 / $0.01 per 1M tokens; min 1,024 tokens) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-24
- Batch API: 50% off standard paid rates (24h window) — https://ai.google.dev/gemini-api/docs/pricing — checked 2026-12-24

## Mistral
- Mistral Large 3 (`mistral-large-3`): input $0.50 / output $1.50 per 1M tokens — https://mistral.ai/pricing/ — checked 2026-12-24
- Mistral Small 4 (`mistral-small-4`): input $0.15 / output $0.60 per 1M tokens — https://mistral.ai/pricing/ — checked 2026-12-24
- Ministral 3 (`ministral-3`): input $0.10 / output $0.10 per 1M tokens — https://mistral.ai/pricing/ — checked 2026-12-24
- Prompt caching: not modeled (no native prefix cache discount assumed) — https://mistral.ai/pricing/ — checked 2026-12-24
- Batch inference: 50% assumed on Large/Small; unavailable on Ministral 3 — https://mistral.ai/pricing/ — checked 2026-12-24

## DeepSeek
- DeepSeek V4 Pro (`deepseek-v4-pro`, peak list): input $1.32 / output $3.96 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-24
- DeepSeek V4.1 Flash (`deepseek-v4.1-flash`, peak list): input $0.30 / output $1.20 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-24
- DeepSeek V4.1 Flash Off-Peak (`deepseek-v4.1-flash-offpeak`): input $0.15 / output $0.60 per 1M tokens — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-24
- Prompt caching: write 1.0x / read 10% of base input ($0.132 / $0.030 / $0.015 per 1M tokens; min 1,024 tokens) — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-24
- Batch / Off-peak: 50% discount applied for async jobs scheduled outside UTC peak windows (no extra batch discount on already-offpeak SKU) — https://api-docs.deepseek.com/quick_start/pricing — checked 2026-12-24

## Hosted Open-Weight Llama (Together AI & Groq)
- Llama 3.3 70B Instruct Turbo (`llama-3.3-70b-together`): input $0.88 / output $0.88 per 1M tokens — https://www.together.ai/pricing — checked 2026-12-24
- Llama 3.3 70B Versatile (`llama-3.3-70b-groq`): input $0.59 / output $0.79 per 1M tokens — https://groq.com/pricing/ — checked 2026-12-24
- Llama 3.1 8B Instant (`llama-3.1-8b-groq`): input $0.05 / output $0.08 per 1M tokens — https://groq.com/pricing/ — checked 2026-12-24
- Prompt caching: not modeled for open-weight serverless SKUs — https://www.together.ai/pricing — checked 2026-12-24
- Batch API: 50% off standard rates on Together AI and Groq — https://www.together.ai/pricing — checked 2026-12-24

*Note: Meterline committed capacity assumes a flat 20% discount applied strictly after self-serve optimizations, per assignment brief.*
