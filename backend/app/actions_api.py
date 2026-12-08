"""Action requests and two-person approval (G9, G15).

- An operator asks for an action on a resource, with a reason and an expiry (15 minutes to 24 hours).
- A different person with the approver role approves or rejects it. Nobody approves their own request.
- Approval runs the action at once; the result is stored on the request. Only the requester cancels.
"""

from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app import actions
from app.auth import CurrentUser, User, audited, require_role
from app.config import Settings, get_settings
from app.db import get_db
from app.models import ActionRequest, Resource

router = APIRouter(prefix="/api/actions", tags=["actions"], dependencies=[Depends(audited)])
Db = Annotated[Session, Depends(get_db)]
SettingsDep = Annotated[Settings, Depends(get_settings)]

FINAL = ("rejected", "cancelled", "expired", "succeeded", "failed")


class NewRequest(BaseModel):
    resource_id: int
    action: str
    reason: str = Field(min_length=5, max_length=1000)
    expires_minutes: int = Field(default=60, ge=15, le=24 * 60)


class Decision(BaseModel):
    note: str = Field(default="", max_length=1000)


def _aware(ts: datetime | None) -> datetime | None:
    return ts.replace(tzinfo=UTC) if ts is not None and ts.tzinfo is None else ts


def _out(r: ActionRequest) -> dict:
    return {
        "id": r.id,
        "action": r.action,
        "resource_id": r.resource_id,
        "target": r.target,
        "reason": r.reason,
        "requested_by": r.requested_by,
        "requested_at": _aware(r.requested_at).isoformat(),
        "expires_at": _aware(r.expires_at).isoformat(),
        "status": r.status,
        "decided_by": r.decided_by,
        "decided_at": _aware(r.decided_at).isoformat() if r.decided_at else None,
        "decision_note": r.decision_note,
        "mode": r.mode,
        "result": r.result,
    }


def _expire_old(db: Session) -> None:
    db.execute(
        update(ActionRequest)
        .where(ActionRequest.status == "pending", ActionRequest.expires_at < datetime.now(UTC))
        .values(status="expired")
    )
    db.commit()


def _get(db: Session, request_id: int) -> ActionRequest:
    _expire_old(db)
    req = db.get(ActionRequest, request_id)
    if req is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "no such request")
    return req


def _claim(db: Session, req: ActionRequest, new_status: str, user: User, note: str = "") -> None:
    """Move a pending request on. The conditional update means two people deciding at once cannot both win."""
    done = db.execute(
        update(ActionRequest)
        .where(ActionRequest.id == req.id, ActionRequest.status == "pending")
        .values(status=new_status, decided_by=user.login, decided_at=datetime.now(UTC), decision_note=note)
    )
    db.commit()
    if done.rowcount != 1:
        db.refresh(req)
        raise HTTPException(status.HTTP_409_CONFLICT, f"request is already {req.status}")
    db.refresh(req)


def _not_own(req: ActionRequest, user: User, verb: str) -> None:
    if req.requested_by == user.login:
        raise HTTPException(status.HTTP_403_FORBIDDEN, f"you cannot {verb} your own request")


@router.get("/catalogue")
def catalogue(settings: SettingsDep) -> dict:
    return {
        "mode": settings.actions_mode,
        "actions": [
            {"key": a.key, "label": a.label, "kinds": list(a.kinds), "description": a.description}
            for a in actions.CATALOGUE.values()
        ],
    }


@router.get("")
def list_requests(
    db: Db, which: Annotated[Literal["all", "pending", "history"], Query(alias="status")] = "all"
) -> list[dict]:
    _expire_old(db)
    stmt = select(ActionRequest).order_by(ActionRequest.id.desc()).limit(200)
    if which == "pending":
        stmt = stmt.where(ActionRequest.status == "pending")
    elif which == "history":
        stmt = stmt.where(ActionRequest.status.in_(FINAL))
    return [_out(r) for r in db.scalars(stmt)]


@router.post("", status_code=status.HTTP_201_CREATED)
def create(body: NewRequest, db: Db, settings: SettingsDep,
           user: Annotated[User, Depends(require_role("operator"))]) -> dict:
    if settings.actions_mode == "off":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "actions are switched off")
    action = actions.CATALOGUE.get(body.action)
    if action is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"unknown action {body.action!r}")
    res = db.get(Resource, body.resource_id)
    if res is None or not res.present:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "no such resource")
    if res.kind not in action.kinds:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"{action.label} is not possible on {res.kind}")
    _expire_old(db)
    open_one = db.scalar(
        select(ActionRequest.id).where(
            ActionRequest.resource_id == res.id, ActionRequest.action == action.key,
            ActionRequest.status == "pending",
        )
    )
    if open_one:
        raise HTTPException(status.HTTP_409_CONFLICT, f"request #{open_one} for this is already waiting")

    now = datetime.now(UTC)
    req = ActionRequest(
        action=action.key,
        resource_id=res.id,
        target={"source": res.source, "kind": res.kind, "external_id": res.external_id, "name": res.name,
                "region": res.region, "env": res.env},
        reason=body.reason.strip(),
        requested_by=user.login,
        requested_at=now,
        expires_at=now + timedelta(minutes=body.expires_minutes),
        mode=settings.actions_mode,
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return _out(req)


@router.post("/{request_id}/approve")
def approve(request_id: int, db: Db, settings: SettingsDep,
            user: Annotated[User, Depends(require_role("approver"))]) -> dict:
    req = _get(db, request_id)
    _not_own(req, user, "approve")
    if settings.actions_mode == "off":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "actions are switched off")
    _claim(db, req, "running", user)
    req.mode = settings.actions_mode  # the mode at the moment it ran, not when it was asked for
    req.status, req.result = actions.execute(req.action, req.target, settings)
    db.commit()
    db.refresh(req)
    return _out(req)


@router.post("/{request_id}/reject")
def reject(request_id: int, db: Db, user: Annotated[User, Depends(require_role("approver"))],
           body: Decision | None = None) -> dict:
    req = _get(db, request_id)
    _not_own(req, user, "reject")
    _claim(db, req, "rejected", user, (body.note.strip() if body else ""))
    return _out(req)


@router.post("/{request_id}/cancel")
def cancel(request_id: int, db: Db, user: CurrentUser) -> dict:
    req = _get(db, request_id)
    if req.requested_by != user.login:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "only the person who asked can cancel")
    _claim(db, req, "cancelled", user)
    return _out(req)
