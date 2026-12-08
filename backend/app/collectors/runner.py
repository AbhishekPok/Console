"""Runs a collector, stores its records and records the run, so every screen can show the data's age."""

import logging
import re
from datetime import UTC, datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session, sessionmaker

from app.collectors import REGISTRY, ResourceRecord
from app.config import Settings
from app.models import CollectorRun, Resource

log = logging.getLogger("console.collectors")


def guess_env(name: str, hints: dict[str, str]) -> str:
    """The environment named by a whole word in a resource's name, or "" when none is."""
    for word in re.split(r"[^a-z0-9]+", name.lower()):
        if word in hints:
            return hints[word]
    return ""


def apply_env_guess(records: list[ResourceRecord], hints: dict[str, str]) -> None:
    for rec in records:
        if not rec.env and (guessed := guess_env(rec.name, hints)):
            rec.env = guessed
            rec.attributes = {**rec.attributes, "env_guessed": True}


def store(db: Session, source: str, records: list[ResourceRecord], now: datetime) -> None:
    existing = {r.external_id: r for r in db.scalars(select(Resource).where(Resource.source == source))}
    for rec in records:
        row = existing.pop(rec.external_id, None)
        if row is None:
            row = Resource(source=source, external_id=rec.external_id, first_seen=now)
            db.add(row)
        row.kind, row.name, row.region = rec.kind, rec.name, rec.region
        row.state, row.health, row.env, row.service = rec.state, rec.health, rec.env, rec.service
        row.attributes = rec.attributes
        row.last_seen = now
        row.present = True
    if existing:
        db.execute(
            update(Resource)
            .where(Resource.id.in_([r.id for r in existing.values()]))
            .values(present=False)
        )


def run_collector(name: str, settings: Settings, factory: sessionmaker[Session]) -> CollectorRun:
    collector = REGISTRY[name]
    with factory() as db:
        run = CollectorRun(source=name, started_at=datetime.now(UTC))
        db.add(run)
        db.commit()
        try:
            records = collector.collect(settings)
            apply_env_guess(records, settings.env_name_hints)
            now = datetime.now(UTC)
            store(db, name, records, now)
            run.status, run.resource_count, run.finished_at = "ok", len(records), now
        except Exception as exc:  # a failing source must never take the console down
            db.rollback()
            log.warning("collector %s failed: %s", name, exc)
            run = db.merge(run)
            run.status = "error"
            run.error = f"{type(exc).__name__}: {exc}"[:2000]
            run.finished_at = datetime.now(UTC)
        db.commit()
        db.refresh(run)
        return run
