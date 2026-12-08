"""Read-only AWS collectors. They only call Describe*/Get*/List* APIs."""

import boto3

from app.collectors.base import ResourceRecord, env_service, tags_to_dict
from app.config import Settings


def _session(settings: Settings) -> boto3.Session:
    return boto3.Session(profile_name=settings.aws_profile or None)


class EC2Collector:
    name = "ec2"

    def collect(self, settings: Settings) -> list[ResourceRecord]:
        out: list[ResourceRecord] = []
        for region in settings.aws_regions:
            ec2 = _session(settings).client("ec2", region_name=region)
            checks: dict[str, str] = {}
            for page in ec2.get_paginator("describe_instance_status").paginate(IncludeAllInstances=True):
                for st in page["InstanceStatuses"]:
                    inst = st.get("InstanceStatus", {}).get("Status", "")
                    sys_ = st.get("SystemStatus", {}).get("Status", "")
                    checks[st["InstanceId"]] = "impaired" if "impaired" in (inst, sys_) else inst or "unknown"
            for page in ec2.get_paginator("describe_instances").paginate():
                for res in page["Reservations"]:
                    for i in res["Instances"]:
                        state = i["State"]["Name"]
                        if state == "terminated":
                            continue
                        tags = tags_to_dict(i.get("Tags"))
                        env, service = env_service(tags)
                        check = checks.get(i["InstanceId"], "unknown")
                        if state == "running":
                            health = "down" if check == "impaired" else "ok" if check == "ok" else "unknown"
                        elif state == "stopped":
                            health = "warn"
                        else:
                            health = "unknown"
                        out.append(
                            ResourceRecord(
                                external_id=i["InstanceId"],
                                kind="ec2_instance",
                                name=tags.get("Name", i["InstanceId"]),
                                region=region,
                                state=state,
                                health=health,
                                env=env,
                                service=service,
                                attributes={
                                    "instance_type": i.get("InstanceType"),
                                    "architecture": i.get("Architecture"),
                                    "availability_zone": i.get("Placement", {}).get("AvailabilityZone"),
                                    "private_ip": i.get("PrivateIpAddress"),
                                    "public_ip": i.get("PublicIpAddress"),
                                    "launch_time": str(i.get("LaunchTime", "")),
                                    "status_checks": check,
                                    "security_groups": [g["GroupId"] for g in i.get("SecurityGroups", [])],
                                    "tags": tags,
                                },
                            )
                        )
        return out


class LightsailCollector:
    name = "lightsail"

    def collect(self, settings: Settings) -> list[ResourceRecord]:
        out: list[ResourceRecord] = []
        for region in settings.aws_regions:
            ls = _session(settings).client("lightsail", region_name=region)
            token = None
            while True:
                page = ls.get_instances(pageToken=token) if token else ls.get_instances()
                for i in page.get("instances", []):
                    tags = tags_to_dict(i.get("tags"), key="key", value="value")
                    env, service = env_service(tags)
                    state = i.get("state", {}).get("name", "unknown")
                    ports = i.get("networking", {}).get("ports", [])
                    out.append(
                        ResourceRecord(
                            external_id=i["arn"],
                            kind="lightsail_instance",
                            name=i["name"],
                            region=region,
                            state=state,
                            health="ok" if state == "running" else "warn",
                            env=env,
                            service=service,
                            attributes={
                                "bundle": i.get("bundleId"),
                                "public_ip": i.get("publicIpAddress"),
                                "private_ip": i.get("privateIpAddress"),
                                "static_ip": i.get("isStaticIp", False),
                                "open_ports": [
                                    {
                                        "from": p.get("fromPort"),
                                        "to": p.get("toPort"),
                                        "protocol": p.get("protocol"),
                                        "cidrs": p.get("cidrs", []),
                                    }
                                    for p in ports
                                ],
                                "tags": tags,
                            },
                        )
                    )
                token = page.get("nextPageToken")
                if not token:
                    break
        return out


class RDSCollector:
    name = "rds"

    def collect(self, settings: Settings) -> list[ResourceRecord]:
        out: list[ResourceRecord] = []
        for region in settings.aws_regions:
            rds = _session(settings).client("rds", region_name=region)
            for page in rds.get_paginator("describe_db_instances").paginate():
                for d in page["DBInstances"]:
                    tags = tags_to_dict(d.get("TagList"))
                    env, service = env_service(tags)
                    status = d.get("DBInstanceStatus", "unknown")
                    out.append(
                        ResourceRecord(
                            external_id=d["DBInstanceArn"],
                            kind="rds_instance",
                            name=d["DBInstanceIdentifier"],
                            region=region,
                            state=status,
                            health="ok" if status == "available" else "warn",
                            env=env,
                            service=service,
                            attributes={
                                "engine": f"{d.get('Engine')} {d.get('EngineVersion')}",
                                "instance_class": d.get("DBInstanceClass"),
                                "multi_az": d.get("MultiAZ", False),
                                "storage_gb": d.get("AllocatedStorage"),
                                "encrypted": d.get("StorageEncrypted", False),
                                "public": d.get("PubliclyAccessible", False),
                                "backup_retention_days": d.get("BackupRetentionPeriod"),
                                "deletion_protection": d.get("DeletionProtection", False),
                                "tags": tags,
                            },
                        )
                    )
        return out


class SQSCollector:
    name = "sqs"

    def collect(self, settings: Settings) -> list[ResourceRecord]:
        out: list[ResourceRecord] = []
        for region in settings.aws_regions:
            sqs = _session(settings).client("sqs", region_name=region)
            for page in sqs.get_paginator("list_queues").paginate():
                for url in page.get("QueueUrls", []):
                    attrs = sqs.get_queue_attributes(
                        QueueUrl=url,
                        AttributeNames=[
                            "QueueArn",
                            "ApproximateNumberOfMessages",
                            "ApproximateNumberOfMessagesNotVisible",
                            "RedrivePolicy",
                        ],
                    )["Attributes"]
                    name = url.rsplit("/", 1)[-1]
                    depth = int(attrs.get("ApproximateNumberOfMessages", 0))
                    is_dlq = any(s in name.lower() for s in ("dead-letter", "deadletter", "dlq"))
                    out.append(
                        ResourceRecord(
                            external_id=attrs.get("QueueArn", url),
                            kind="sqs_queue",
                            name=name,
                            region=region,
                            state="active",
                            health="warn" if is_dlq and depth > 0 else "ok",
                            attributes={
                                "messages": depth,
                                "in_flight": int(attrs.get("ApproximateNumberOfMessagesNotVisible", 0)),
                                "dead_letter_queue": is_dlq,
                                "has_redrive": "RedrivePolicy" in attrs,
                            },
                        )
                    )
        return out
