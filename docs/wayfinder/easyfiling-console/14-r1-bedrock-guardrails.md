type: research
blocked-by: none
claimed-by: forge-researcher
status: closed

# R1 Bedrock guardrails

What do Amazon Bedrock Guardrails filter, which APIs list them and show which model call used one, and which metrics give usage, tokens and cost per app?

Deferred by the owner: research later.

## Resolution (2026-12-07, forge-researcher; AWS docs read 2026-12-07)

**What guardrails filter.** Content filters (hate, insults, sexual, violence, misconduct; prompt attack =
jailbreak/injection, leakage on Standard tier); denied topics; word filters; sensitive information (~30 PII types
+ regex, each BLOCK / ANONYMIZE / detect-only, separately for input and output); contextual grounding (RAG
hallucination); automated reasoning checks. Not evaluated: tool definitions, toolResult, toolUse.input.

**APIs.** ListGuardrails / GetGuardrail / CreateGuardrailVersion; account-level enforcement
(PutEnforcedGuardrailConfiguration) and org-level (Organizations BEDROCK_POLICY). ApplyGuardrail checks any text
without a model call. Price per 1,000 text units (1 unit = up to 1,000 chars): content filters $0.15, denied
topics $0.15, PII $0.10, grounding $0.10; word and regex filters free. [UNCERTAIN] ApplyGuardrail quotas not checked.

**Did a call use a guardrail?** InvokeModel passes it in headers (X-Amzn-Bedrock-GuardrailIdentifier/Version),
Converse in `guardrailConfig`. Invocation logs have no guardrail field and hold unmasked input. CloudWatch
`AWS/Bedrock/Guardrails` metrics have no per-caller dimension. Most reliable: CloudTrail `ApplyGuardrail` data
events (advanced selector, extra cost) with guardrailIdentifier/version and `ENFORCED` when applied by
enforcement, joined to the model call by identity and time [join UNCERTAIN].

**Tokens and cost per app.** Invocation logs grouped by `identity.arn` (one IAM role per app) or
`requestMetadata` (up to 16 tags per call) give token counts, priced from a rate card (estimate). Billed cost per
app needs an application inference profile per app, tags activated as cost allocation tags (about a day of delay,
not retroactive). `AWS/Bedrock` metrics split only by ModelId.

**Forcing a guardrail.** IAM condition `bedrock:GuardrailIdentifier` works for InvokeModel, Converse and their
stream variants (callers can still exempt input via tags; outputs still checked). Account-level enforcement needs
no caller cooperation.

**Limits.** Streaming: sync mode buffers (adds latency); async mode cannot mask PII and may leak text. Classic
tier English/French/Spanish only; Standard tier ~80 languages.

**For the console.** (1) Coverage per app from CloudTrail ApplyGuardrail data events, not metrics. (2) Tokens per
app from invocation logs by IAM role; dollars from inference-profile tags. (3) A gateway can apply guardrails
itself, but only IAM or account-level enforcement stops an app that skips the gateway.

Sources: docs.aws.amazon.com/bedrock/latest/userguide/ guardrails-components.html, guardrails-sensitive-filters.html,
guardrails-use-independent-api.html, guardrails-use-converse-api.html, guardrails-streaming.html,
guardrails-permissions-id.html, guardrails-enforcements.html, guardrails-supported-languages.html,
monitoring-guardrails-cw-metrics.html, monitoring-runtime-metrics.html, model-invocation-logging.html,
logging-using-cloudtrail.html, cost-mgmt-request-metadata.html, cost-mgmt-application-inference-profiles.html;
APIReference/API_ListGuardrails.html, API_runtime_InvokeModel.html; aws.amazon.com/bedrock/pricing/
