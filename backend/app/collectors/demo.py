"""Made-up sample data for local development without AWS or Grafana. Every record is marked demo."""

from app.collectors.base import ResourceRecord
from app.config import Settings

_HOSTS = [
    ("i-demo-app-01", "app-01", "prod", "web", "running", "ok"),
    ("i-demo-api-01", "api-01", "prod", "api", "running", "ok"),
    ("i-demo-old-01", "legacy-01", "prod", "api", "running", "down"),
    ("i-demo-beta-01", "beta-01", "beta", "web", "running", "ok"),
    ("i-demo-tut-01", "tutorial-01", "", "", "stopped", "warn"),
]


class DemoCollector:
    name = "demo"

    def collect(self, settings: Settings) -> list[ResourceRecord]:
        region = settings.aws_regions[0] if settings.aws_regions else "us-east-1"
        out = [
            ResourceRecord(
                external_id=iid,
                kind="ec2_instance",
                name=name,
                region=region,
                state=state,
                health=health,
                env=env,
                service=service,
                attributes={"instance_type": "t4g.small", "demo": True},
            )
            for iid, name, env, service, state, health in _HOSTS
        ]
        out.append(
            ResourceRecord(
                external_id="demo-db-1",
                kind="rds_instance",
                name="main-db",
                region=region,
                state="available",
                health="ok",
                env="prod",
                attributes={"engine": "mysql 8.4", "multi_az": False, "demo": True},
            )
        )
        out.append(
            ResourceRecord(
                external_id="demo-dlq",
                kind="sqs_queue",
                name="jobs-dead-letter-queue",
                region=region,
                state="active",
                health="warn",
                attributes={"messages": 3, "dead_letter_queue": True, "demo": True},
            )
        )
        out.append(
            ResourceRecord(
                external_id="demo-alert-1",
                kind="alert",
                name="ServerDown",
                state="firing",
                health="down",
                env="prod",
                attributes={"severity": "critical", "instance": "legacy-01", "demo": True},
            )
        )
        return out
