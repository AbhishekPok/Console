"""Firing alerts from Grafana's built-in Alertmanager, read with a Viewer service-account token."""

import httpx

from app.collectors.base import ResourceRecord
from app.config import Settings


class GrafanaAlertsCollector:
    name = "grafana_alerts"

    def collect(self, settings: Settings) -> list[ResourceRecord]:
        if not (settings.grafana_url and settings.grafana_token):
            raise RuntimeError("CONSOLE_GRAFANA_URL and CONSOLE_GRAFANA_TOKEN must be set")
        resp = httpx.get(
            f"{settings.grafana_url.rstrip('/')}/api/alertmanager/grafana/api/v2/alerts",
            params={"active": "true", "silenced": "false", "inhibited": "false"},
            headers={"Authorization": f"Bearer {settings.grafana_token}"},
            timeout=15,
        )
        resp.raise_for_status()
        out: list[ResourceRecord] = []
        for a in resp.json():
            labels = a.get("labels", {})
            severity = labels.get("severity", "warning").lower()
            out.append(
                ResourceRecord(
                    external_id=a.get("fingerprint") or labels.get("alertname", "?"),
                    kind="alert",
                    name=labels.get("alertname", "alert"),
                    state="firing",
                    health="down" if severity in ("critical", "page") else "warn",
                    env=labels.get("env", "").lower(),
                    attributes={
                        "severity": severity,
                        "instance": labels.get("instance") or labels.get("host") or "",
                        "summary": a.get("annotations", {}).get("summary", ""),
                        "started_at": a.get("startsAt"),
                        "labels": labels,
                    },
                )
            )
        return out
