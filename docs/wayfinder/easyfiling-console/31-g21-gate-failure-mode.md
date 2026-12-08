type: grilling
blocked-by: G10 Deploy gates, R5 Deploy gate mechanics
claimed-by: AbhishekPok
status: closed

# G21 Gate failure mode

When the console is down or slow, does the deploy-gate step fail closed (the deploy waits) or fail open (the deploy proceeds and raises a Flag)? R5: the gate is a workflow step, so this is its behaviour on timeout.

## Resolution (2026-12-07)

When the console does not answer the deploy-gate step (down, or a timeout after a short retry), the step falls back
to local checks: it enforces guardrails 18 (secret in the commit) and 19 (critical CVE with a fix) itself, from the
gitleaks and Trivy results already produced in the same CI job; either one fails the deploy. Checks that need the
console are skipped and the deploy proceeds. When the console returns it raises flag 17 "deploy without gate
approval" for that deploy. When the console answers, its decision is final.

Not chosen: fail closed (one console server could stop every production deploy, hotfixes included); fail open
(knocking the console over would let a secret or vulnerable image through).
