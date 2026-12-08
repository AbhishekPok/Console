from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import CurrentUser, audited, require_role
from app.collectors.runner import run_collector
from app.config import Settings, get_settings
from app.db import get_db, session_factory
from app.models import AuditEntry, CollectorRun, Resource

router = APIRouter(prefix="/api", tags=["api"], dependencies=[Depends(audited)])
Db = Annotated[Session, Depends(get_db)]


def _resource_out(r: Resource) -> dict:
    return {
        "id": r.id,
        "source": r.source,
        "external_id": r.external_id,
        "kind": r.kind,
        "name": r.name,
        "region": r.region,
        "state": r.state,
        "health": r.health,
        "env": r.env or "untagged",
        "service": r.service,
        "attributes": r.attributes,
        "last_seen": r.last_seen.isoformat(),
        "present": r.present,
    }


def _latest_runs(db: Session) -> dict[str, CollectorRun]:
    sub = (
        select(CollectorRun.source, func.max(CollectorRun.id).label("mid"))
        .group_by(CollectorRun.source)
        .subquery()
    )
    rows = db.scalars(select(CollectorRun).join(sub, CollectorRun.id == sub.c.mid))
    return {r.source: r for r in rows}


def _age_seconds(ts: datetime | None) -> int | None:
    if ts is None:
        return None
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=UTC)
    return int((datetime.now(UTC) - ts).total_seconds())


@router.get("/me")
def me(user: CurrentUser) -> dict:
    return {"login": user.login, "roles": list(user.roles)}


@router.get("/resources")
def resources(
    db: Db,
    kind: str | None = None,
    env: str | None = None,
    region: str | None = None,
    health: str | None = None,
    include_gone: bool = False,
    q: Annotated[str | None, Query(max_length=100)] = None,
) -> list[dict]:
    stmt = select(Resource)
    if not include_gone:
        stmt = stmt.where(Resource.present.is_(True))
    if kind:
        stmt = stmt.where(Resource.kind == kind)
    if env:
        stmt = stmt.where(Resource.env == ("" if env == "untagged" else env))
    if region:
        stmt = stmt.where(Resource.region == region)
    if health:
        stmt = stmt.where(Resource.health == health)
    if q:
        stmt = stmt.where(Resource.name.ilike(f"%{q}%"))
    return [_resource_out(r) for r in db.scalars(stmt.order_by(Resource.kind, Resource.name))]


@router.get("/resources/{resource_id}")
def resource(resource_id: int, db: Db) -> dict:
    r = db.get(Resource, resource_id)
    if r is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "no such resource")
    return _resource_out(r)


@router.get("/summary")
def summary(db: Db, settings: Annotated[Settings, Depends(get_settings)]) -> dict:
    present = list(db.scalars(select(Resource).where(Resource.present.is_(True))))
    envs: dict[str, dict] = {}
    for r in present:
        if r.kind == "alert":
            continue
        e = envs.setdefault(r.env or "untagged", {"env": r.env or "untagged", "total": 0, "ok": 0, "warn": 0,
                                                  "down": 0, "unknown": 0})
        e["total"] += 1
        e[r.health if r.health in ("ok", "warn", "down") else "unknown"] += 1
    alerts = [_resource_out(r) for r in present if r.kind == "alert"]
    runs = _latest_runs(db)
    sources = []
    for name in settings.enabled_collectors:
        run = runs.get(name)
        interval = settings.collector_intervals.get(name, 300)
        age = _age_seconds(run.finished_at) if run else None
        sources.append({
            "source": name,
            "status": run.status if run else "never",
            "age_seconds": age,
            "stale": age is None or age > 3 * interval,
            "error": run.error if run else "",
        })
    return {
        "environments": sorted(envs.values(), key=lambda e: e["env"]),
        "alerts": alerts,
        "sources": sources,
        "problems": [_resource_out(r) for r in present if r.kind != "alert" and r.health in ("down", "warn")],
    }


@router.get("/collectors")
def collectors(db: Db, settings: Annotated[Settings, Depends(get_settings)]) -> list[dict]:
    runs = _latest_runs(db)
    out = []
    for name in settings.enabled_collectors:
        r = runs.get(name)
        out.append({
            "source": name,
            "interval_seconds": settings.collector_intervals.get(name, 300),
            "status": r.status if r else "never",
            "started_at": r.started_at.isoformat() if r else None,
            "finished_at": r.finished_at.isoformat() if r and r.finished_at else None,
            "resource_count": r.resource_count if r else 0,
            "error": r.error if r else "",
        })
    return out


@router.post("/collectors/{name}/run", dependencies=[Depends(require_role("operator"))])
def run_now(name: str, settings: Annotated[Settings, Depends(get_settings)]) -> dict:
    """Refresh one source now. It only reads from the source, so operator is enough."""
    if name not in settings.enabled_collectors:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "collector not enabled")
    run = run_collector(name, settings, session_factory())
    return {"source": name, "status": run.status, "resource_count": run.resource_count, "error": run.error}


@router.get("/audit", dependencies=[Depends(require_role("admin"))])
def audit(db: Db, limit: Annotated[int, Query(ge=1, le=500)] = 100) -> list[dict]:
    rows = db.scalars(select(AuditEntry).order_by(AuditEntry.id.desc()).limit(limit))
    return [
        {"at": a.at.isoformat(), "user": a.user, "action": a.action, "target": a.target, "detail": a.detail}
        for a in rows
    ]
