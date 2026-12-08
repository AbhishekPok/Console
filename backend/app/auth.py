"""GitHub login, sessions and roles.

GitHub's OAuth gives an access token, not a signed ID token, so identity comes from GitHub's /user API.
The token is used once and never stored. Only logins listed in CONSOLE_ROLE_ASSIGNMENTS get in.
"""

import secrets
from dataclasses import dataclass
from typing import Annotated
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.models import AuditEntry

GITHUB_AUTHORIZE = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN = "https://github.com/login/oauth/access_token"  # noqa: S105  (URL, not a secret)
GITHUB_USER = "https://api.github.com/user"

router = APIRouter(prefix="/auth", tags=["auth"])


@dataclass(frozen=True)
class User:
    login: str
    roles: tuple[str, ...]

    def has(self, role: str) -> bool:
        return role in self.roles


def _audit(db: Session, user: str, action: str, target: str, **detail: object) -> None:
    db.add(AuditEntry(user=user, action=action, target=target, detail=detail))
    db.commit()


def current_user(request: Request, settings: Annotated[Settings, Depends(get_settings)]) -> User:
    login = request.session.get("login")
    if not login:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "not logged in")
    # Roles are read from settings on every request, so removing someone takes effect at once.
    roles = settings.roles_for(login)
    if not roles:
        request.session.clear()
        raise HTTPException(status.HTTP_403_FORBIDDEN, "this GitHub account is not allowed")
    return User(login=login, roles=tuple(roles))


CurrentUser = Annotated[User, Depends(current_user)]


def require_role(role: str):
    def check(user: CurrentUser) -> User:
        if not user.has(role):
            raise HTTPException(status.HTTP_403_FORBIDDEN, f"requires role {role}")
        return user

    return check


def audited(request: Request, user: CurrentUser, db: Annotated[Session, Depends(get_db)]) -> User:
    """Router dependency: authenticate, then record which user asked for what."""
    _audit(db, user.login, request.method, request.url.path, query=str(request.url.query))
    return user


@router.get("/login")
def login(request: Request, settings: Annotated[Settings, Depends(get_settings)]) -> RedirectResponse:
    if not settings.github_client_id:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "GitHub login is not configured")
    state = secrets.token_urlsafe(32)
    request.session["oauth_state"] = state
    query = urlencode(
        {
            "client_id": settings.github_client_id,
            "redirect_uri": f"{settings.base_url}/auth/callback",
            "scope": "read:user",
            "state": state,
            "allow_signup": "false",
        }
    )
    return RedirectResponse(f"{GITHUB_AUTHORIZE}?{query}", status_code=302)


async def fetch_github_user(code: str, settings: Settings) -> dict:
    async with httpx.AsyncClient(timeout=10) as client:
        token_resp = await client.post(
            GITHUB_TOKEN,
            headers={"Accept": "application/json"},
            data={
                "client_id": settings.github_client_id,
                "client_secret": settings.github_client_secret,
                "code": code,
                "redirect_uri": f"{settings.base_url}/auth/callback",
            },
        )
        token = token_resp.json().get("access_token")
        if not token:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "GitHub did not return a token")
        user_resp = await client.get(
            GITHUB_USER,
            headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"},
        )
        user_resp.raise_for_status()
        return user_resp.json()


@router.get("/callback")
async def callback(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    db: Annotated[Session, Depends(get_db)],
    code: str = "",
    state: str = "",
) -> RedirectResponse:
    expected = request.session.pop("oauth_state", None)
    if not expected or not state or not secrets.compare_digest(expected, state):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "invalid login state")
    if not code:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "missing code")

    gh = await fetch_github_user(code, settings)
    login_name = str(gh.get("login", "")).lower()
    if not login_name or not settings.roles_for(login_name):
        _audit(db, login_name or "?", "login_refused", "auth", reason="not on allowlist")
        raise HTTPException(status.HTTP_403_FORBIDDEN, "this GitHub account is not allowed")
    if settings.require_github_2fa and gh.get("two_factor_authentication") is not True:
        _audit(db, login_name, "login_refused", "auth", reason="2FA not enabled")
        raise HTTPException(status.HTTP_403_FORBIDDEN, "two-factor authentication must be enabled on GitHub")

    request.session.clear()
    request.session["login"] = login_name
    _audit(db, login_name, "login", "auth", via="github")
    return RedirectResponse(settings.frontend_url, status_code=302)


class DevLogin(BaseModel):
    login: str = ""


@router.post("/dev-login")
def dev_login(
    request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    db: Annotated[Session, Depends(get_db)],
    body: DevLogin | None = None,
) -> dict:
    """Development only. Logs in as CONSOLE_DEV_LOGIN_USER, or as another allowed login, so two-person
    approval can be tried on one machine. Refused in production (404)."""
    if settings.env != "development" or not settings.dev_login_user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not found")
    login_name = ((body.login if body else "") or settings.dev_login_user).lower()
    if not settings.roles_for(login_name):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "that login is not allowed")
    request.session.clear()
    request.session["login"] = login_name
    _audit(db, login_name, "login", "auth", via="dev-login")
    return {"login": login_name}


@router.post("/logout")
def logout(request: Request) -> dict:
    request.session.clear()
    return {"ok": True}


@router.get("/config")
def auth_config(settings: Annotated[Settings, Depends(get_settings)]) -> dict:
    """What the login page may offer. Never exposes secrets."""
    dev = settings.env == "development" and bool(settings.dev_login_user)
    return {
        "github": bool(settings.github_client_id),
        "dev_login": dev,
        "dev_users": sorted(settings.role_assignments) if dev else [],
    }
