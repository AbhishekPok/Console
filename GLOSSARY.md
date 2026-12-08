# Glossary

**Flag**: A record that one resource breaks one rule, with an owner, until it is fixed or waived.
_Avoid_: alert (that is Grafana's), finding, issue

**Waiver**: A decision to accept a flag for a stated reason until an expiry date, after which the flag reopens.
_Avoid_: ignore, suppress, mute

**Write action**: An operation the console performs that changes infrastructure (restart, deploy, revoke a rule, rotate a key); it always needs a second person's approval.
_Avoid_: command, operation, fix

**AI gateway**: The console-owned service that every AI call passes through, which enforces authentication, limits and checks.
_Avoid_: proxy, AI firewall, LLM router

**Operator**: A person allowed to request write actions and to acknowledge or waive flags.
_Avoid_: requester, user

**Approver**: A person allowed to approve another person's write action; never their own.
_Avoid_: reviewer, second pair of eyes

**Admin**: A person allowed to manage who can log in, the roles they hold, and the console's sources and settings.
_Avoid_: superuser, owner, root

**Emergency code**: A one-time-issued code the admin gives another person before leaving, letting them restore service alone for 24 hours.
_Avoid_: break-glass key, master key, override

**Guardrail**: A rule that a resource, deploy or AI call must meet, set either to raise a flag or to block.
_Avoid_: policy, check, control

**Mask**: A guardrail outcome that removes sensitive text from an AI call and lets the call proceed.
_Avoid_: redact, scrub
