type: grilling
blocked-by: none
claimed-by: AbhishekPok
status: closed

# G6 Define guardrail

What is a guardrail in this console: a rule that only flags, one that blocks, one that fixes automatically? Which kinds does v2 ship?

The owner is researching this before deciding.

## Resolution (2026-12-07)

A guardrail is one rule with a mode:
- **Flag:** works everywhere the console can see; a breach raises a Flag.
- **Block:** works only where the console sits in the path, the deploy gate (G10) and the AI gateway (G12); a
  breach is stopped and also raises a Flag.

A rule can start as flag and be switched to block later. A Flag can carry a suggested fix: a prepared write action
(for example "Revoke this security-group rule") that still needs two-person approval or an emergency code. v2
ships flag and block; the console never fixes anything on its own.

Not chosen: detect only (deploy gates and the gateway would be configured apart from guardrails); auto-correct (a
write action with no second person contradicts G9 and G15).
