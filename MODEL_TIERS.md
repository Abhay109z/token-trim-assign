# Model Quality Tiers

Each model is mapped to one of three quality tiers per task type:
- **Frontier (`frontier`):** Safe for `"must stay frontier"`, `"good enough is fine"`, and `"cheapest that works"`.
- **Strong (`strong`):** Safe for `"good enough is fine"` and `"cheapest that works"`.
- **Efficient (`efficient`):** Safe for `"cheapest that works"` and as a smart-routing target for easy requests.

## Tier matrix by task type

| Model | Chat | Classification | Summarisation | Code Gen | RAG / Q&A | Agentic |
| --- | --- | --- | --- | --- | --- | --- |
| GPT-5.4 | frontier | frontier | frontier | frontier | frontier | frontier |
| GPT-4.1 | strong | frontier | frontier | strong | strong | strong |
| GPT-4.1 mini | strong | strong | strong | efficient | strong | efficient |
| GPT-4.1 nano | efficient | efficient | efficient | efficient | efficient | efficient |
| Claude Opus 5.6 | frontier | frontier | frontier | frontier | frontier | frontier |
| Claude Sonnet 5.6 | frontier | frontier | frontier | frontier | frontier | strong |
| Claude Haiku 5.5 | strong | strong | strong | efficient | efficient | efficient |
| Gemini Pro | frontier | frontier | frontier | frontier | frontier | frontier |
| Gemini Flash | strong | frontier | frontier | strong | strong | strong |
| Gemini Flash-Lite | efficient | strong | efficient | efficient | efficient | efficient |
| Mistral Large 3 | strong | frontier | strong | strong | strong | strong |
| Mistral Small 4 | strong | strong | strong | efficient | efficient | efficient |
| Ministral 3 | efficient | efficient | efficient | efficient | efficient | efficient |
| DeepSeek V4 Pro | frontier | frontier | frontier | frontier | strong | strong |
| DeepSeek V4.1 Flash | strong | strong | strong | strong | strong | efficient |
| DeepSeek V4.1 Flash (Off-Peak) | efficient | strong | strong | efficient | efficient | efficient |
| Llama 3.3 70B Turbo (Together) | strong | strong | strong | strong | strong | efficient |
| Llama 3.3 70B Versatile (Groq) | strong | strong | strong | efficient | strong | efficient |
| Llama 3.1 8B Instant (Groq) | efficient | efficient | efficient | efficient | efficient | efficient |

## Sources backing placements

- **OpenAI GPT-5 / GPT-4.1 series:** [LMSYS Chatbot Arena Leaderboard](https://lmarena.ai/leaderboard) and [OpenAI GPT-4.1 Release Evaluation](https://openai.com/index/gpt-4-1/).
- **Anthropic Claude Opus / Sonnet / Haiku:** [SWE-bench Verified Leaderboard](https://www.swebench.com/) and [Anthropic Model Overview](https://docs.anthropic.com/en/docs/about-claude/models).
- **Google Gemini Pro / Flash / Flash-Lite:** [LMSYS Chatbot Arena Leaderboard](https://lmarena.ai/leaderboard) and [Gemini Models Documentation](https://ai.google.dev/gemini-api/docs/models).
- **Mistral Large / Small / Ministral:** [Mistral Models Documentation](https://docs.mistral.ai/getting-started/models/).
- **DeepSeek V4 Pro / Flash:** [DeepSeek Official Benchmarks & Repos](https://github.com/deepseek-ai).
- **Meta Llama 3.3 70B & Llama 3.1 8B:** [Meta Llama 3.3 70B Model Card](https://huggingface.co/meta-llama/Llama-3.3-70B-Instruct) and [Llama 3.1 8B Model Card](https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct).

## Where engineering judgment was applied

1. **Classification & summarisation upgrades:** Mid-tier models (`gpt-4.1`, `gemini-flash`, `mistral-large-3`) are rated `frontier` for classification and bounded summarisation because public extraction benchmarks show near-ceiling parity with flagship models; the extra spend rarely buys measurable accuracy.
2. **Conservative agentic grading:** Multi-step tool calls compound small error rates, so only the true flagship reasoning models (`gpt-5.4`, `claude-opus-5.6`, `gemini-pro`) hold `frontier` for `agentic`.
3. **Llama 3.3 70B provider parity vs Groq speed:** Both Together AI and Groq serve the same 70B weights; Together is placed `strong` on code generation conservatively while Groq is placed `efficient` for code generation and `strong` for chat/RAG due to quantization differences reported by users on long structured outputs.
4. **Off-peak DeepSeek chat demotion:** `deepseek-v4.1-flash-offpeak` shares identical weights to Flash, but is placed `efficient` for real-time `chat` because off-peak availability constraints make it unsuitable as a primary interactive chat SLA target.
