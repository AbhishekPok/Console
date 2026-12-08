type: research
blocked-by: none
claimed-by: forge-researcher
status: closed

# R4 Posture sources

Which APIs give DevSecOps posture: SonarQube Web API, ECR scan findings, GitHub code / secret / Dependabot scanning on a private org (does it need Advanced Security?), trivy or gitleaks in CI?

Deferred by the owner.

## Resolution (2026-12-07, forge-researcher)

| Source | Gives | Read API | Paid? | Auth |
|---|---|---|---|---|
| SonarQube (self-hosted) | quality gate, issues, hotspots, measures | api/projects/search, api/qualitygates/project_status, api/issues/search (facets, ps=1), api/hotspots/search, api/measures/component | no for main branch; branches / PRs need Developer Edition | user token (Bearer), read-only user with Browse |
| ECR basic scanning | OS-package CVEs per image | ecr:DescribeImageScanFindings | free; at most 1 scan / image / 24 h | IAM, both regions |
| ECR enhanced (Inspector) | OS + language CVEs, continuous rescans, EPSS, fix available | inspector2:ListFindings, ListCoverage | $0.09 / image + $0.01 / rescan | AWSInspector2ReadOnlyAccess |
| GitHub Dependabot alerts | dependency CVEs | /repos/{o}/{r}/dependabot/alerts, /orgs/{org}/dependabot/alerts | free on all plans | fine-grained PAT, Dependabot alerts: read |
| GitHub code scanning | SAST alerts | /repos/{o}/{r}/code-scanning/alerts | paid for private: Code Security $30 / active committer / month | PAT, Code scanning alerts: read |
| GitHub secret scanning | leaked secrets | /repos/{o}/{r}/secret-scanning/alerts | paid for private: Secret Protection $19 / active committer / month | PAT + repo / org admin or security manager |
| Trivy, OSV-Scanner, Semgrep CE, gitleaks (CI) | CVEs, IaC misconfig, SAST, secrets | JSON / SARIF output | free (gitleaks-action needs a free licence key for org repos; the CLI does not) | n/a |
| Actions artifacts (delivery) | CI scanner output | /repos/{o}/{r}/actions/artifacts | free (Actions storage) | PAT, Actions: read |

Notes: Inspector continuous rescans follow "in use" from ECS/EKS; images that only run on EC2 / Lightsail may drop
out after 7 days [inference]. SonarQube exact parameters must be checked in the server's own Web API page; hotspot
deprecation unconfirmed. CI results can reach the console by pull (artifacts API) or push (POST to an ingest
endpoint authenticated by GitHub OIDC); normalising on SARIF 2.1.0 gives one parser.

**For the console.** (1) Free now: SonarQube (main branch), ECR basic findings, Dependabot alerts, with one PAT
(Dependabot alerts: read, Actions: read) and the read-only IAM role. (2) GitHub secret / code scanning and
Inspector cost money; free substitutes are gitleaks, Semgrep CE and Trivy in CI. (3) Collect CI output as SARIF
keyed by repo + commit SHA, and images by digest.

Sources: docs.github.com/en/get-started/learning-about-github/about-github-advanced-security; docs.github.com/en/rest/
dependabot/alerts, code-scanning/code-scanning, secret-scanning/secret-scanning, authentication/permissions-required-
for-fine-grained-personal-access-tokens, actions/artifacts; github.com/pricing; github.blog/changelog/2025-04-01-github-
advanced-security-is-here-for-github-team-organizations (via search); docs.sonarsource.com/sonarqube-server/extension-guide/
web-api/, 2026.1/extension-guide/web-api, user-guide/managing-tokens; docs.aws.amazon.com/AmazonECR/latest/userguide/
image-scanning.html, APIReference/API_DescribeImageScanFindings.html; docs.aws.amazon.com/inspector/v2/APIReference/
API_ListFindings.html, inspector/latest/user/scanning-ecr.html; aws.amazon.com/inspector/pricing/; trivy.dev/latest/docs/
configuration/reporting/; github.com/gitleaks/gitleaks, gitleaks-action; docs.semgrep.dev/cli-reference;
google.github.io/osv-scanner/output/
