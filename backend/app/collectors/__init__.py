from app.collectors.aws import EC2Collector, LightsailCollector, RDSCollector, SQSCollector
from app.collectors.base import Collector, ResourceRecord
from app.collectors.demo import DemoCollector
from app.collectors.grafana import GrafanaAlertsCollector

REGISTRY: dict[str, Collector] = {
    c.name: c
    for c in (
        EC2Collector(),
        LightsailCollector(),
        RDSCollector(),
        SQSCollector(),
        GrafanaAlertsCollector(),
        DemoCollector(),
    )
}

__all__ = ["REGISTRY", "Collector", "ResourceRecord"]
