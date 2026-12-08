type: research
blocked-by: none
claimed-by: forge-researcher
status: closed

# R2 AI gateway options

Compare AI gateway building blocks (LiteLLM, Bedrock ApplyGuardrail, NeMo Guardrails, Llama Guard, Guardrails AI) for self-hosting on AWS: features, latency, cost.

Deferred by the owner.

## Resolution (2026-12-07, forge-researcher)

| | LiteLLM | Bedrock ApplyGuardrail / InvokeGuardrailChecks | NeMo Guardrails | Llama Guard 4 / Prompt Guard 2 | Guardrails AI |
|---|---|---|---|---|---|
| Keys, budgets, rate limits | yes, proxy mode only (Postgres) | no | no | no | no |
| PII | via plugins | block or mask | via integrations | flags only | validator |
| Prompt injection | via plugins | PROMPT_ATTACK filter | heuristics / LLM / NIM | Prompt Guard 2 classifier | validator (local model) |
| Bedrock | native (Converse, Invoke, IAM) | native | via LangChain [U] | n/a | via LiteLLM [U] |
| Streaming | yes; buffer or sampled checks | not streaming; chunk yourself; attached guardrails sync (buffered) or async (no masking) | stream_async, checks after or before | classify yourself | chunk validation |
| Latency | overhead p50 2-12 ms, p99 13-43 ms | not published; measure | IORails ~11-13 ms p50; LLM rails p99 ~2 s | PG2-22M 19 ms on A100 | not published |
| Hosting | CPU + Postgres | managed | CPU (NIMs need GPU [U]) | LG4 12B needs GPU | CPU |
| License | MIT (+ commercial enterprise/) | AWS | Apache-2.0 | Llama 4 Community | Apache-2.0 |

Notes:
- Only LiteLLM proxy (and Portkey / Kong) ship virtual keys, budgets and rpm/tpm limits; safety tools ship none.
  Either run the LiteLLM proxy beside FastAPI or write the key / budget / rate-limit layer (Postgres + Redis).
- Streaming always trades safety for latency: buffer-then-check, or stream and check in parallel and cut on a
  failure (a small leak window). For voice: check input before the call, check output asynchronously on sentence
  windows.
- ApplyGuardrail / InvokeGuardrailChecks (scores 0-1, June 2026) are the closest fit: same account and IAM, no
  GPU, per-character pricing; no latency SLA, so measure p50/p99 from the EC2 region.
- **Security:** LiteLLM PyPI releases were compromised twice in 2026 (1.82.7/1.82.8 in March, 1.107.0 in October)
  with credential stealers [from search summaries]. If used: pin exact versions with hashes, verify signed images.

**For the gateway.** (1) Own the auth / key / budget / rate-limit layer in FastAPI, or run a pinned, hash-verified
LiteLLM proxy beside it. (2) Use Bedrock ApplyGuardrail / InvokeGuardrailChecks as the default content, PII and
prompt-attack engine; self-host Prompt Guard 2-22M only if Bedrock latency is too high for voice. (3) Input check
before the call; output checked asynchronously on sentence windows, cut the stream on a violation.

Sources: docs.litellm.ai/docs/proxy/virtual_keys, /benchmarks, /proxy/guardrails/quick_start, /proxy/guardrails/bedrock,
/providers/bedrock; github.com/BerriAI/litellm (+ LICENSE); docs.aws.amazon.com/bedrock/latest/userguide/
guardrails-use-independent-api.html, guardrails-streaming.html, guardrails-use-invoke-guardrail-checks.html;
aws.amazon.com/bedrock/pricing/; github.com/NVIDIA/NeMo-Guardrails; docs.nvidia.com/nemo/guardrails/latest/;
pypi.org/project/nemoguardrails/; huggingface.co/meta-llama/Llama-Guard-4-12B, Llama-Prompt-Guard-2-86M;
github.com/guardrails-ai/guardrails; pypi.org/project/guardrails-ai/; github.com/Portkey-AI/gateway;
developer.konghq.com/ai-gateway/, /plugins/ai-sanitizer/. Supply-chain incident from search summaries only:
github.com/BerriAI/litellm/issues/24518, snyk.io, bleepingcomputer.com.
