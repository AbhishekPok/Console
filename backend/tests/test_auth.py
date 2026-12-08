import pytest
from pydantic import ValidationError

from app import auth
from app.config import Settings
from tests.conftest import login_as


def test_api_requires_login(client):
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/resources").status_code == 401


def test_dev_login_gives_configured_roles(client, settings):
    login_as(client, settings, "junior")
    me = client.get("/api/me").json()
    assert me == {"login": "junior", "roles": ["viewer", "operator", "approver"]}


def test_dev_login_off_when_not_configured(client, settings):
    settings.dev_login_user = ""
    assert client.post("/auth/dev-login").status_code == 404


def test_production_refuses_dev_login_and_weak_secret():
    with pytest.raises(ValidationError):
        Settings(env="production", session_secret="x" * 40, dev_login_user="owner",
                 github_client_id="a", github_client_secret="b")
    with pytest.raises(ValidationError):
        Settings(env="production", session_secret="short", github_client_id="a", github_client_secret="b")


def test_unknown_role_rejected():
    with pytest.raises(ValidationError):
        Settings(role_assignments={"someone": ["superuser"]})


def test_user_removed_from_allowlist_loses_access(client, settings):
    login_as(client, settings, "reader")
    assert client.get("/api/me").status_code == 200
    settings.role_assignments.pop("reader")
    assert client.get("/api/me").status_code == 403


def test_callback_rejects_bad_state(client):
    r = client.get("/auth/callback", params={"code": "abc", "state": "forged"}, follow_redirects=False)
    assert r.status_code == 400


def _start_login(client) -> str:
    r = client.get("/auth/login", follow_redirects=False)
    assert r.status_code == 302
    return r.headers["location"].split("state=")[1].split("&")[0]


def test_callback_refuses_account_not_on_allowlist(client, monkeypatch):
    async def fake(code, settings):
        return {"login": "stranger", "two_factor_authentication": True}

    monkeypatch.setattr(auth, "fetch_github_user", fake)
    state = _start_login(client)
    r = client.get("/auth/callback", params={"code": "c", "state": state}, follow_redirects=False)
    assert r.status_code == 403
    assert client.get("/api/me").status_code == 401


def test_callback_refuses_account_without_2fa(client, monkeypatch):
    async def fake(code, settings):
        return {"login": "Owner", "two_factor_authentication": False}

    monkeypatch.setattr(auth, "fetch_github_user", fake)
    state = _start_login(client)
    r = client.get("/auth/callback", params={"code": "c", "state": state}, follow_redirects=False)
    assert r.status_code == 403


def test_callback_logs_in_allowed_account(client, monkeypatch):
    async def fake(code, settings):
        return {"login": "Owner", "two_factor_authentication": True}

    monkeypatch.setattr(auth, "fetch_github_user", fake)
    state = _start_login(client)
    r = client.get("/auth/callback", params={"code": "c", "state": state}, follow_redirects=False)
    assert r.status_code == 302
    assert client.get("/api/me").json()["login"] == "owner"
    # The state is single-use.
    r = client.get("/auth/callback", params={"code": "c", "state": state}, follow_redirects=False)
    assert r.status_code == 400


def test_logout(client, settings):
    login_as(client, settings, "owner")
    client.post("/auth/logout")
    assert client.get("/api/me").status_code == 401
