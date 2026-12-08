"""Plans: shared, written in plan text and drawn as a diagram by the frontend.

- Everyone who can log in reads plans. Operators write them.
- Every save carries the version it was based on; a save based on an older version is refused (409),
  so two people editing one plan never silently overwrite each other.
- Only the author or an admin deletes a plan.
"""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.auth import CurrentUser, User, audited, require_role
from app.db import get_db
from app.models import Plan

router = APIRouter(prefix="/api/plans", tags=["plans"], dependencies=[Depends(audited)])
Db = Annotated[Session, Depends(get_db)]
Writer = Annotated[User, Depends(require_role("operator"))]

MAX_BODY = 50_000


class NewPlan(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(default="", max_length=MAX_BODY)


class PlanEdit(NewPlan):
    version: int = Field(ge=1)


def _iso(ts: datetime) -> str:
    return (ts.replace(tzinfo=UTC) if ts.tzinfo is None else ts).isoformat()


def _summary(p: Plan) -> dict:
    return {
        "id": p.id,
        "title": p.title,
        "version": p.version,
        "created_by": p.created_by,
        "created_at": _iso(p.created_at),
        "updated_by": p.updated_by,
        "updated_at": _iso(p.updated_at),
    }


def _out(p: Plan) -> dict:
    return _summary(p) | {"body": p.body}


def _get(db: Session, plan_id: int) -> Plan:
    plan = db.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "no such plan")
    return plan


@router.get("")
def list_plans(db: Db) -> list[dict]:
    return [_summary(p) for p in db.scalars(select(Plan).order_by(Plan.updated_at.desc()))]


@router.get("/{plan_id}")
def get_plan(plan_id: int, db: Db) -> dict:
    return _out(_get(db, plan_id))


@router.post("", status_code=status.HTTP_201_CREATED)
def create_plan(body: NewPlan, db: Db, user: Writer) -> dict:
    plan = Plan(title=body.title.strip(), body=body.body, created_by=user.login, updated_by=user.login)
    db.add(plan)
    db.commit()
    db.refresh(plan)
    return _out(plan)


@router.put("/{plan_id}")
def update_plan(plan_id: int, body: PlanEdit, db: Db, user: Writer) -> dict:
    _get(db, plan_id)
    # One conditional UPDATE, so two saves based on the same version cannot both win.
    done = db.execute(
        update(Plan)
        .where(Plan.id == plan_id, Plan.version == body.version)
        .values(
            title=body.title.strip(),
            body=body.body,
            version=Plan.version + 1,
            updated_by=user.login,
            updated_at=datetime.now(UTC),
        )
    )
    db.commit()
    if done.rowcount == 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "someone else saved this plan first; reload it")
    plan = _get(db, plan_id)
    db.refresh(plan)
    return _out(plan)


@router.delete("/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_plan(plan_id: int, db: Db, user: CurrentUser) -> Response:
    plan = _get(db, plan_id)
    if plan.created_by != user.login and not user.has("admin"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "only the author or an admin deletes a plan")
    db.delete(plan)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
