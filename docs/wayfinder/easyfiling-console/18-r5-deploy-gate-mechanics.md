type: research
blocked-by: none
claimed-by: forge-researcher
status: closed

# R5 Deploy gate mechanics

How can an outside service block or approve a GitHub deploy: environment protection rules, custom deployment protection rule apps, required status checks?

Deferred by the owner.

## Resolution (2026-12-07, forge-researcher; GitHub docs read 2026-12-07)

**Headline.** The only native server-side way for an outside service to approve or reject a deploy is a custom
deployment protection rule (a GitHub App, public preview). For private repos it needs GitHub Enterprise; on Free,
Pro and Team it works for public repos only. A personal account cannot use it for a private repo.

| Mechanism | Blocks what | Plan needed (private repos) | Bypassable by |
|---|---|---|---|
| Custom deployment protection rule (App) | the deploy job, server-side | Enterprise (preview) | admins unless bypass disabled; removing `environment:` from the job (fix with OIDC sub) |
| Required reviewers / wait timer | the deploy job | Enterprise | admins unless disabled |
| Deployment branches | deploys from other branches | Pro / Team+ | admins; anyone who can push to an allowed branch |
| Required status check (ruleset) | merge, not deploy | Team+ (Pro uncertain) | bypass list; dispatch or direct deploy |
| Workflow step that calls the console | the job, if the step is present | any | anyone who can edit the workflow or holds SSH keys |
| AWS OIDC `sub` pinned to environment / reusable workflow | AWS credentials | any (custom sub needs org admin) | anyone with other AWS credentials |

Details: the App receives a `deployment_protection_rule` webhook and answers via
`POST /repos/{owner}/{repo}/actions/runs/{run_id}/deployment_protection_rule` (approved / rejected, or a status
report up to 10x1024 chars); at most 6 rule apps per environment; the run waits up to the 35-day run limit.
Push rulesets can restrict `.github/workflows/**` [plan uncertain]. "Required workflows" was announced
Enterprise-only (2023) [current table unconfirmed]. SSH-based workflows cannot be gated from GitHub at all.

**For the console.** (1) Without Enterprise, the gate is a shared workflow step that calls the console and fails
closed; design the endpoint so it can later also answer the protection-rule webhook. (2) Make skipping hard: pin
each AWS OIDC trust to the environment and a central reusable deploy workflow; protect workflow files where the
plan allows; flag deploys that happened without a gate approval (CloudTrail / deployment records). (3) The personal
repo and SSH lanes can only be detected after the fact, and the console should say so.

Sources: docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/create-custom-protection-rules;
.../reference/workflows-and-actions/deployments-and-environments; .../configure-and-manage-deployments/review-deployments;
.../actions/reference/limits; .../actions/reference/security/oidc; docs.github.com/en/repositories/.../managing-rulesets/
available-rules-for-rulesets, about-rulesets, creating-rulesets-for-a-repository;
docs.github.com/en/get-started/learning-about-github/githubs-plans
