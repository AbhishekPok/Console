type: grilling
blocked-by: G12 AI gateway, R1 Bedrock guardrails
claimed-by: AbhishekPok
status: closed

# G17 Gateway bypass

Should apps lose direct Bedrock access, so that only the AI gateway's IAM role can call Bedrock (an IAM deny, or account-level guardrail enforcement)? Without it, an app that skips the gateway skips every AI guardrail (R1).

## Resolution (2026-12-07)

Only the AI gateway may call AI providers. For Bedrock, `bedrock:InvokeModel*` (covering Converse and streaming)
is removed from every app's IAM role and granted only to the gateway's role on the console host. For any
non-Bedrock provider, the gateway holds the only API key.

Rollout in stages so nothing breaks for customers: (1) flag 25 reports direct calls; (2) each app is moved onto
the gateway; (3) the IAM deny is switched on per app once its traffic flows through the gateway.

Not chosen: an account-level enforced guardrail with direct access kept (budgets, keys and the model allowlist
could be skipped); flag only (AI guardrails would be optional).
