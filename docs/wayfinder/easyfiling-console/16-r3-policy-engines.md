type: research
blocked-by: none
claimed-by: forge-researcher
status: closed

# R3 Policy engines

Which policy engines can supply rules instead of writing them by hand: OPA/Rego, Cloud Custodian, AWS Config / Security Hub, Prowler, Checkov?

Deferred by the owner.

## Resolution (2026-12-07, forge-researcher)

| Tool | Evaluates | Built-in rules | Output | Python | Cost | Lightsail |
|---|---|---|---|---|---|---|
| OPA / Rego + Conftest | any JSON/YAML you pass (workflows, Dockerfiles, HCL) | none for AWS: authoring language | JSON decisions | REST sidecar, Wasm, or regorus bindings (no official SDK) | free | none |
| Cloud Custodian | live cloud state | no catalogue (YAML language) | JSON; can post to Security Hub | c7n package, CLI is the stable interface | free | 3 resource types |
| AWS Config | live state (recorded) | 841 managed rules incl. restricted-ssh, access-keys-rotated, secretsmanager-rotation-enabled-check, rds-multi-az-support, acm-certificate-expiration-check | JSON via boto3 | boto3 | $0.003 per config item + $0.001 per rule evaluation, per region | 5 rules, no firewall / SSH rule |
| Security Hub CSPM (FSBP) | live state, needs Config | ~330 controls: EC2.19/21, IAM.3, SecretsManager.1/.4, S3.1/.8, RDS.5, ACM.1, ECR.1, Inspector.2 | ASFF (OCSF on the new unified hub [U]) | boto3 | ~$0.001 per check + Config; pricing in flux [U] | 0 controls |
| Prowler | live state via APIs; GitHub org/repos/Actions; IaC | 662 AWS checks, 50 frameworks; 24 GitHub checks | CSV, JSON-OCSF, ASFF, HTML | subprocess + OCSF JSON (embedding undocumented [U]) | free (Apache-2.0, 5.54.0 on 2026-12-04) | 5 checks incl. instance public, snapshots |
| Checkov | IaC and CI files only | 1000+ IaC; only 8 GitHub Actions checks | JSON, SARIF, JUnit, CSV | CLI subprocess | free (image CVE scan may need paid key [U]) | unknown, assume few |

Gaps no tool covers: a Lightsail instance firewall with SSH open to the world (write against
GetInstancePortStates); TLS expiry for certificates not issued by ACM (use blackbox probes already in infrawatch);
"workflow deploys with an SSH key instead of OIDC" (write in Rego/Conftest); AI-gateway decision rules.

**For the guardrail catalogue.** (1) Detection: run Prowler under the console's read-only role and ingest OCSF
JSON; use FSBP / Config rule IDs as stable cross-references without paying for them; Security Hub optional.
(2) Block at the deploy gate: Checkov for IaC and CKV_GHA_* checks, Rego/Conftest for custom blocking rules.
(3) Write by hand: Lightsail firewall, snapshot and certificate checks, non-ACM TLS expiry, AI gateway rules.

Sources: docs.aws.amazon.com/securityhub/latest/userguide/fsbp-standard.html; aws.amazon.com/config/pricing/;
aws.amazon.com/security-hub/pricing/, /security-hub/cspm/pricing; docs.aws.amazon.com/config/latest/developerguide/
resource-config-reference.html, managed-rules-by-aws-config.html; github.com/prowler-cloud/prowler (+ releases,
service trees for lightsail, ecr, acm, github); docs.prowler.com/user-guide/cli/tutorials/reporting,
/providers/aws/authentication; github.com/bridgecrewio/checkov; checkov.io Policy Index github_actions, output
docs; github.com/cloud-custodian/cloud-custodian; cloudcustodian.io/docs/aws/resources/lightsail.html;
conftest.dev; openpolicyagent.org/docs/integration, /ecosystem/; github.com/microsoft/regorus
