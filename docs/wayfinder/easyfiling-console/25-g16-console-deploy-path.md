type: grilling
blocked-by: G2 Where it runs, G13 Repo home
claimed-by: AbhishekPok
status: open

# G16 Console deploy path

How does code from AbhishekPok/Console reach the EC2 server after testing? It now ships two services: the console and the AI gateway (G14), which must be deployable separately. EasyFiling's OIDC deploy roles trust only EasyFiling-Inc repos. Options: a new OIDC role trusting the personal repo, SSH or SSM pull, or a manual update.

## Earlier resolution (2026-12-07, reopened)

Lane A with its own role. A new OIDC role `ef-gha-console-prod` trusts only `AbhishekPok/Console`, and only from a
GitHub environment `production` that the owner approves by hand (the "after testing" step). Each of the two
services (console, AI gateway) is built once into an artifact, stored in S3 `ef-deploy-artifacts-prod`, and
installed by SSM `EF-Deploy` with its own release directory, health check and automatic rollback. No SSH keys;
every deploy is in CloudTrail. Leaving EasyFiling means deleting the role.

Not chosen: the server pulling a tag with a deploy key and building on the box (builds on prod, weaker rollback,
a key on the server); manual updates over SSM (lane D, which the infrastructure map lists as a fault).

## Reopened (2026-12-07)

R5 Deploy gate mechanics found that required reviewers on a GitHub environment in a **private** repo need GitHub
Enterprise, which a personal account cannot have. The hand-approved `production` environment above therefore
cannot work in AbhishekPok/Console. Still settled: lane A, role ef-gha-console-prod, separate artifacts, health
check, rollback. Open: what replaces the manual approval step (for example a `workflow_dispatch` only the owner can
trigger, with the OIDC trust pinned to `main` and that workflow file).
