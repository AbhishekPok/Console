type: grilling
blocked-by: G6 Define guardrail, R3 Policy engines, R4 Posture sources, T1 Account checks
claimed-by: AbhishekPok
status: closed

# G7 Guardrail catalogue

Which rules does v1 flag? Examples: SSH open to the world, an IAM key older than 90 days, a repo that deploys by hand (lane D), an image with critical findings, a TLS certificate under 14 days, a Bedrock app with no guardrail.

Shape from G6 and G19: Prowler checks adopted in flag mode, plus Python rules (flag or block) at the deploy gate, the AI gateway and the known gaps.

## Resolution (2026-12-07)

The v1 catalogue is these 32 guardrails.

| # | Guardrail | Real case | Where | Starting mode |
|---|---|---|---|---|
| | **Network and hosts** | | | |
| 1 | Admin port (22, 3306, ...) open to the world on an EC2 security group | - | Prowler | flag |
| 2 | Lightsail firewall port open to the world | 22 on every Lightsail box; 5000 on voicedocs, nothing listening | Python | flag |
| 3 | Public instance without a static IP | Cap-table | Python | flag |
| 4 | Host not monitored (no agent) | ef-voicedocs, ef-easybooks | Python | flag |
| 5 | Stopped instance still billing | ECR-ECS Tutorial t3.xlarge | Python | flag |
| 6 | Resource past its termination tag date | ef-app-old-prod 'terminate-2026-08-10' | Python | flag |
| 7 | Resource missing env / service tags | most resources | Python | flag |
| | **Data** | | | |
| 8 | RDS single-AZ, or prod and staging on one instance | easyfiling-prod | Prowler + Python | flag |
| 9 | RDS backup retention under 7 days | - | Prowler | flag |
| | **Identity and secrets** | | | |
| 10 | IAM access key older than 90 days | - | Prowler | flag |
| 11 | Secret rotation off | rotation EventBridge rule disabled | Prowler | flag |
| 12 | Root account used, or no MFA | - | Prowler | flag |
| 13 | Deploy role trust changed (new repo or actor) | third actor added 7 Dec | Python | flag |
| | **Delivery** | | | |
| 14 | Repo deploys by hand or over SSH instead of OIDC | easyfiling-api, EasyDocs, assistant | Python | flag |
| 15 | Running commit is not the branch head | staging API e8f1f13 vs 1de9503 | Python | flag |
| 16 | Deploy key broken (git fetch fails) | Singapore box | Python | flag |
| 17 | Deploy happened without a gate approval | - | Python | flag |
| | **Supply chain (deploy gate)** | | | |
| 18 | Secret in the commit being deployed (gitleaks) | - | Deploy gate | **block** |
| 19 | Critical CVE with a fix available, image or dependencies (Trivy) | - | Deploy gate | **block** |
| 20 | High-severity code flaw (Semgrep CE) | - | Deploy gate | flag, later block |
| 21 | SonarQube quality gate failing | - | Deploy gate | flag, later block |
| 22 | Critical Dependabot alert open more than 14 days | - | Python | flag |
| | **Web and TLS** | | | |
| 23 | TLS certificate expires in under 14 days | voice cert expires 7 Mar | Python (blackbox) | flag |
| 24 | Hostname broken or DNS points nowhere | books /api 403, api-staging 525 | Python | flag |
| | **AI (gateway)** | | | |
| 25 | App calls Bedrock directly, skipping the gateway | all apps today | Python | flag |
| 26 | Bedrock invocation logging off | off today (T1) | Python | flag |
| 27 | PII in a prompt | - | AI gateway | **mask** |
| 28 | PII in a response | - | AI gateway | flag, later mask |
| 29 | Prompt attack or jailbreak detected | - | AI gateway | flag, later block |
| 30 | App over its token or cost budget | - | AI gateway | flag, later block |
| 31 | Model not on the allowed list | - | AI gateway | **block** |
| 32 | Request without a valid gateway key | - | AI gateway | **block** |

Block from day one: 18, 19, 31, 32. Mask from day one: 27 (PII removed, the call proceeds). Flag, to switch once
their noise is known: 20, 21, 28, 29, 30. Every other row is flag-only: it runs in Prowler or a Python collector,
outside any path the console can stop. Blocking at the deploy gate applies only to OIDC deploys through the gated
workflow (R5); SSH deploys are covered by flags 14 and 17. The gate's behaviour when the console is down is G21.

Not chosen: only the gateway key blocking (known-bad deploys and models would go unstopped on day one); everything
blocking (noisy rules would stop real deploys and refuse real customers).
