type: task
blocked-by: none
claimed-by: AbhishekPok
status: closed

# T2 Console host facts

Checklist for the owner about the prepared EC2 server:

- [x] Instance id and region
- [x] Can it carry an IAM instance role (for ef-console-readonly, and later a write role)?
- [x] Can it reach infrawatch / Grafana and the AWS APIs in all 3 regions?

## Resolution (2026-12-07)

Answered by the owner:
- Instance `i-0851bea893f356608`, region us-east-1.
- It can carry an IAM instance role.
- It can reach infrawatch / Grafana and the AWS APIs.
Note: this instance is not on the infrastructure map (verified 4 to 7 Dec), so the map needs it added.

## Correction and checks (2026-12-08)

Read from AWS by the agent, nothing changed on the host:
- The host is in the **cloudlaya** account (364726227393), not the easyfiling account (373236352751) that holds
  the resources. Name `Console.cloudlaya.com`, t4g.medium (ARM), Linux, running.
- No instance profile yet. IMDSv2 required, hop limit 2. Not registered with SSM.
- Security group `launch-wizard-1` opens 22, 80 and 443 to 0.0.0.0/0.

Consequence: the console reads easyfiling **cross-account**. Host role `ef-console-host` (cloudlaya) assumes
`ef-console-read` (easyfiling) through an AWS profile on the host with `credential_source = Ec2InstanceMetadata`;
no code change.

Done (step 1): `arn:aws:iam::373236352751:role/ef-console-read` created, inline policy `ef-console-read`
(EC2/Lightsail/RDS describe in us-east-1; SQS list and attributes on the account's queues). Trust: the cloudlaya
account, with condition `aws:PrincipalArn = arn:aws:iam::364726227393:role/ef-console-host`. Policy simulator:
reads allowed; reboot, terminate, SG revoke, S3, Secrets Manager, IAM, SQS receive/send/purge and other regions
denied.

Done (step 2): in cloudlaya, role `arn:aws:iam::364726227393:role/ef-console-host` (trust: ec2.amazonaws.com;
inline policy: `sts:AssumeRole` on `ef-console-read` only), instance profile `ef-console-host`, associated with
`i-0851bea893f356608` (state `associated`). Simulator: assuming `ef-console-read` allowed; any other role, EC2,
S3, SSM and PassRole denied. End-to-end (assume from the host itself) is checked in step 3.

Done (SSM, then SSH closed): `AmazonSSMManagedInstanceCore` attached to `ef-console-host` (owner's decision, so
the host is reached through Session Manager). Agent restarted on the host; registered Online (agent 3.3.4793.0).
Run Command test succeeded; a Session Manager session opened. Then the SSH rule `sgr-04bb8491e0dad8a78`
(22/tcp from 0.0.0.0/0) was revoked from `sg-0b533ef1175f1f8f5` (used by this host only). Inbound now: 80 and 443
from 0.0.0.0/0 (to restrict to Cloudflare in step 4). Port 22 checked closed from the internet.
Found: the host has **no AWS CLI** (step 3 needs it, or the check runs through the console's own boto3).

Done (step 3, through boto3, no AWS CLI on the host by choice): `/etc/console/aws-config` (root, 0644, no
secrets) holds `[profile easyfiling]` with `role_arn = ef-console-read`, `credential_source = Ec2InstanceMetadata`.
The console runs with `AWS_CONFIG_FILE=/etc/console/aws-config` and `CONSOLE_AWS_PROFILE=easyfiling`. Tested on
the host with the system Python's boto3: identity `ef-console-host` → assumed `ef-console-read`; read 2 EC2,
5 Lightsail, 1 RDS, 3 SQS; reboot (dry run), S3 and eu-west-1 denied.

Host survey (2026-12-08): empty. Nothing listens on 80/443, no web server, no Docker, no cloudflared, no uv.
Python 3.14.4 with boto3 1.40.72. sshd still runs, but port 22 is closed at the security group.

Done (step 4): `console.cloudlaya.com` is proxied by Cloudflare (Cloudflare nameservers, Cloudflare A records).
Prefix list `pl-06ab34a0fcbcb95de` (`cloudflare-ipv4`, 15 ranges from https://www.cloudflare.com/ips-v4,
max 20) now the only source for 80 and 443; the 0.0.0.0/0 rules for 80/443 were removed. The host has no IPv6,
so no v6 rules. Cloudflare **Access is not configured yet**: the site answers 521 (origin down) with no Access
login, so Access must be set up in the Cloudflare dashboard before the console goes live.
