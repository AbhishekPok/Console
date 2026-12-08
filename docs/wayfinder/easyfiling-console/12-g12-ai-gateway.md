type: grilling
blocked-by: G11 AI in scope, R1 Bedrock guardrails, R2 AI gateway options
claimed-by: AbhishekPok
status: closed

# G12 AI gateway

A proxy in front of Bedrock, Bedrock's native Guardrails, or checks inside each app?

## Resolution (2026-12-07)

A gateway the console owns: every AI call is tunnelled through it, and it controls limits, authentication and the other checks. Which filters run inside it is informed by R1 and R2.
