# Map: easyfiling-console

## Destination
A spec-ready slice list for (v1) the read-only console in the build guide, plus a DevSecOps posture view, an AI usage
and controls view, and flags for broken guardrails; and (v2) guardrails that act: approved write actions, deploy
gates and an AI gateway.

## Notes
- Sources: the artifacts *EasyFiling infrastructure map* (https://claude.ai/artifact/34QBqxKcYXonqszJc3jckd) and
  *EasyFiling internal console: build guide* (https://claude.ai/artifact/AXzA21cfsV1F3pHnncLW7c). The guide's scope,
  architecture, data sources, IAM deny list, screens and phases 0 to 3 are inputs, not questions.
- Glossary: GLOSSARY.md. Decision records: docs/adr/ (created with the first one).
- Standing preference: more guardrails, more flags; the owner wants the hard questions asked.
- Research tickets R1 to R5 resolved on 2026-12-07 by forge-researcher.

## Decisions so far
- [G1 Tenancy](01-g1-tenancy.md): EasyFiling only for now. The code belongs to the owner personally and must adapt to other environments later: accounts, regions, hosts and sources are configuration, never hard-coded EasyFiling names.
- [G2 Where it runs](02-g2-where-it-runs.md): On one EC2 server that is already prepared. Code is tested first, then updated on that server. Server facts (id, region, instance role) are in T2 Console host facts.
- [G3 Login and roles](03-g3-login-and-roles.md): own GitHub login (allowlist, 2FA) behind Cloudflare Access at EasyFiling; roles viewer, operator, approver, admin; nobody approves their own request.
- [G4 Build vs Grafana](04-g4-build-vs-grafana.md): Build a custom app. Grafana stays a data source (metrics, logs, alerts), not the console's frame.
- [G5 Stack](05-g5-stack.md): The jaidev profile: a Python backend and a React + TypeScript frontend. The Python framework is G14 Backend framework.
- [G8 Flag lifecycle](08-g8-flag-lifecycle.md): As proposed: every flag has an owner; it can be acknowledged; it can be waived only with a reason and an expiry date, after which it reopens; new and reopened flags notify by email, and Slack when that channel exists.
- [G9 Write actions](09-g9-write-actions.md): All four: restart a service, trigger a deploy, revoke a security-group rule, rotate a key. Every write action needs two-person approval. With two users, that means each needs the other: see G15 Approval with two people.
- [G10 Deploy gates](10-g10-deploy-gates.md): Block it. How a deploy is blocked is R5 Deploy gate mechanics; which guardrails block is G7 Guardrail catalogue.
- [G11 AI in scope](11-g11-ai-in-scope.md): All AI-related services.
- [G12 AI gateway](12-g12-ai-gateway.md): A gateway the console owns: every AI call is tunnelled through it, and it controls limits, authentication and the other checks. Which filters run inside it is informed by R1 and R2.
- [G15 Approval with two people](24-g15-approval-two-people.md): two-person approval always; the admin can issue a 24-hour emergency code to another person, unlocking restart, security-group revoke and rollback deploys; each use raises a Flag.
- [G14 Backend framework](23-g14-backend-framework.md): FastAPI everywhere; the AI gateway is a separate process so console deploys never touch customer AI traffic.
- [P2 Approval flow](22-p2-approval-flow.md): requests carry a reason and a requester-chosen expiry (15 min to 24 h, default 1 h); emergency code shown once, passed on by the admin in person, unlimited uses while active, each use flagged.
- [G6 Define guardrail](06-g6-define-guardrail.md): one rule, mode flag (everywhere) or block (deploy gate, AI gateway); flags may carry a suggested fix that still needs approval; no auto-correct.
- [R1 Bedrock guardrails](14-r1-bedrock-guardrails.md): coverage per app from CloudTrail ApplyGuardrail data events; tokens per app from invocation logs by IAM role; only IAM or account-level enforcement stops apps skipping the gateway.
- [R5 Deploy gate mechanics](18-r5-deploy-gate-mechanics.md): native GitHub deploy gating of private repos needs Enterprise; otherwise a fail-closed workflow step plus OIDC trust pinned to environment and workflow, and flag ungated deploys after the fact.
- [R2 AI gateway options](15-r2-ai-gateway-options.md): own the key/budget/rate-limit layer (or a pinned LiteLLM proxy; it had 2 supply-chain compromises in 2026); Bedrock ApplyGuardrail as the default check engine; input checked before, output async on sentence windows.
- [R3 Policy engines](16-r3-policy-engines.md): detect with Prowler (free, OCSF, covers GitHub and some Lightsail); block with Checkov + Rego/Conftest; write Lightsail firewall, non-ACM TLS and AI-gateway rules by hand.
- [R4 Posture sources](17-r4-posture-sources.md): free now: SonarQube main branch, ECR basic, Dependabot alerts; GitHub secret/code scanning and Inspector are paid; free CI substitutes gitleaks, Semgrep CE, Trivy via SARIF.
- [T1 Account checks](20-t1-account-checks.md): Bedrock invocation logging off; no GitHub Advanced Security; Security Hub and Config not enabled.
- [T2 Console host facts](26-t2-console-host-facts.md): console host is i-0851bea893f356608 in us-east-1, can carry an IAM role, reaches Grafana and AWS.
- [G19 Rule sources](29-g19-rule-sources.md): guardrails are Python; Prowler runs scheduled and feeds flag-only guardrails; Checkov maybe later; no Rego.
- [G20 Paid scanning](30-g20-paid-scanning.md): free CI scanners (gitleaks, Semgrep CE, Trivy) as SARIF plus SonarQube, ECR basic, Dependabot; paid GitHub/Inspector sources switchable later; propose Secret Protection to EasyFiling.
- [G7 Guardrail catalogue](07-g7-guardrail-catalogue.md): 32 guardrails; block from day one: secret in deploy, fixable critical CVE, unapproved model, no gateway key; mask PII in prompts; the rest flag.
- [G21 Gate failure mode](31-g21-gate-failure-mode.md): console unreachable -> the gate step enforces rules 18 and 19 from CI scanner output itself, deploy proceeds, flag 17 raised later.
- [G17 Gateway bypass](27-g17-gateway-bypass.md): only the gateway may call AI providers (IAM deny on app roles; gateway holds non-Bedrock keys), rolled out per app after it moves to the gateway.
- [G13 Repo home](13-g13-repo-home.md): This repo, AbhishekPok/Console, the owner's personal GitHub.

## Not yet specified
- G16 Console deploy path reopened: its manual-approval step cannot work in a personal private repo (R5).
- Data model for flags and inventory snapshots (after G7).
- Turning on Bedrock invocation logging, Prowler scanning and CI scanners: setup work outside the console that the AI and posture views depend on (T1); Prowler needs a scheduled run and its read-only add-on policy (G19); the shared scanner step must be added to ~12 repos (G20).
- How v2 write actions execute: SSM documents, GitHub workflow dispatch (after G9; G16 settled the console's own deploys only; the P2 mock assumes SSM, mechanism still open).
- The console's own threat model once it holds write credentials and the AI gateway.
- Guardrails for developers' AI coding tools, now in scope by G11.
- Mapping guardrails to compliance frameworks (SOC 2, ISO 27001).
- Order in which v1 and v2 slices ship. Fact (G21): the shared gate step must contain the rule 18/19 logic itself, not only a call to the console. Fact (G17): each app's IAM deny comes after it has moved to the gateway.

## Out of scope
- Replacing infrawatch, Grafana, SonarQube or Uptime Kuma: the console reads them.
- The infra map's own replatforming plan (Terraform, the new staging account).
- Editing DNS or IAM policies from the console.
- [R6 Grafana as a platform](19-r6-grafana-platform.md): moot after G4 chose a custom app.
