"""Write actions: what can be done to which kind of resource, and how it is carried out.

Requests and approvals live in actions_api.py; this module only knows the catalogue and the executor.
The executor never decides whether an action is allowed: by the time it runs, a second person approved it.
"""

import logging
from dataclasses import dataclass

import boto3
from botocore.exceptions import BotoCoreError, ClientError

from app.config import Settings

log = logging.getLogger("console.actions")


@dataclass(frozen=True)
class Action:
    key: str
    label: str
    kinds: tuple[str, ...]
    description: str


CATALOGUE: dict[str, Action] = {
    a.key: a
    for a in (
        Action(
            key="reboot",
            label="Reboot",
            kinds=("ec2_instance", "lightsail_instance", "rds_instance"),
            description="Restart the machine. What runs on it stops for a minute or two.",
        ),
    )
}


def _client(service: str, region: str, settings: Settings):
    # Write actions use their own role, never the read role. In dry run the read profile is acceptable,
    # because a dry run only asks AWS whether the call would be allowed.
    read_ok = settings.actions_mode == "dry_run"
    profile = settings.aws_actions_profile or (settings.aws_profile if read_ok else "")
    return boto3.Session(profile_name=profile or None).client(service, region_name=region or None)


def execute(action: str, target: dict, settings: Settings) -> tuple[str, str]:
    """Carry out an approved action. Returns (status, result) with status "succeeded" or "failed"."""
    mode = settings.actions_mode
    if target.get("source") == "demo":
        return "succeeded", f"{mode}: demo resource, nothing was sent to AWS"
    try:
        if action == "reboot":
            return _reboot(target, settings)
    except (ClientError, BotoCoreError) as exc:
        log.warning("action %s on %s failed: %s", action, target.get("name"), exc)
        return "failed", f"{mode}: AWS refused or failed: {exc}"[:2000]
    return "failed", f"no executor for action {action!r}"


def _reboot(t: dict, settings: Settings) -> tuple[str, str]:
    kind, region, live = t["kind"], t.get("region", ""), settings.actions_mode == "live"

    if kind == "ec2_instance":
        ec2 = _client("ec2", region, settings)
        if live:
            ec2.reboot_instances(InstanceIds=[t["external_id"]])
            return "succeeded", f"live: reboot sent to {t['name']} ({t['external_id']})"
        try:
            ec2.reboot_instances(InstanceIds=[t["external_id"]], DryRun=True)
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code", "")
            if code == "DryRunOperation":
                return "succeeded", f"dry run: AWS says the console may reboot {t['name']}; nothing changed"
            if code == "UnauthorizedOperation":
                return "failed", f"dry run: the console's AWS role may not reboot {t['name']}"
            raise
        return "failed", "dry run: AWS gave no dry-run answer"

    if not live:
        # Lightsail and RDS have no dry-run flag: in dry run nothing is sent at all.
        note = "has no AWS dry-run, so nothing was sent; live mode would reboot it"
        return "succeeded", f"dry run: {kind} {note}"

    if kind == "lightsail_instance":
        _client("lightsail", region, settings).reboot_instance(instanceName=t["name"])
        return "succeeded", f"live: reboot sent to Lightsail instance {t['name']}"
    if kind == "rds_instance":
        _client("rds", region, settings).reboot_db_instance(DBInstanceIdentifier=t["name"])
        return "succeeded", f"live: reboot sent to RDS instance {t['name']}"
    return "failed", f"reboot is not supported for {kind}"
