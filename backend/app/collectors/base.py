from dataclasses import dataclass, field
from typing import Protocol

from app.config import Settings


@dataclass
class ResourceRecord:
    external_id: str
    kind: str
    name: str
    region: str = ""
    state: str = "unknown"
    health: str = "unknown"  # ok | warn | down | unknown
    env: str = ""
    service: str = ""
    attributes: dict = field(default_factory=dict)


class Collector(Protocol):
    name: str

    def collect(self, settings: Settings) -> list[ResourceRecord]: ...


def tags_to_dict(tags: list[dict] | None, key: str = "Key", value: str = "Value") -> dict[str, str]:
    return {t[key]: t.get(value, "") for t in (tags or []) if key in t}


def env_service(tags: dict[str, str]) -> tuple[str, str]:
    env = tags.get("env") or tags.get("Env") or tags.get("environment") or tags.get("Environment") or ""
    service = tags.get("service") or tags.get("Service") or ""
    return env.lower(), service
