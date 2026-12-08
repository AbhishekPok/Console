type: grilling
blocked-by: G6 Define guardrail, R3 Policy engines
claimed-by: AbhishekPok
status: closed

# G19 Rule sources

Where do guardrail rules come from: Prowler for detection plus Rego/Conftest and Checkov for blocking rules, or every rule written in Python inside the console (R3)?

## Resolution (2026-12-07)

Guardrails are defined in Python inside the console. Every rule that can block (deploy gate, AI gateway) is Python,
so it can switch between flag and block as G6 requires.

Prowler runs on a schedule under the console's read-only role (AWS, GitHub org, Lightsail). Each Prowler check that
is used is mapped to a guardrail in flag mode only. Checkov may be added later for infrastructure code if Terraform
is adopted. Rego/OPA is not used.

Rules written by hand from the start: Lightsail firewall (SSH or other ports open to the world), TLS expiry for
certificates not issued by ACM (from infrawatch blackbox probes), deploys made with an SSH key instead of OIDC, and
all AI gateway rules.

Not chosen: a mix of engines with Rego (more tools and languages; Prowler checks could never switch to block); all
rules in Python (would give up hundreds of free checks on day one).
