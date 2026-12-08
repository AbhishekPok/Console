"""Write actions: request, two-person approval (G9, G15), expiry, and the dry-run executor."""

from datetime import UTC, datetime, timedelta

import pytest
from botocore.exceptions import ClientError
from pydantic import ValidationError
from sqlalchemy import update

from app import actions
from app.config import Settings
from app.db import session_factory
from app.models import ActionRequest
from tests.conftest import login_as


def _demo_resource(client, settings, name="legacy-01") -> dict:
    login_as(client, settings, "owner")
    client.post("/api/collectors/demo/run")
    return next(r for r in client.get("/api/resources").json() if r["name"] == name)


def _request(client, resource_id, action="reboot", reason="host is down, try a reboot", minutes=60):
    return client.post(
        "/api/actions",
        json={"resource_id": resource_id, "action": action, "reason": reason, "expires_minutes": minutes},
    )


def test_catalogue_lists_reboot_and_mode(client, settings):
    login_as(client, settings, "reader")
    c = client.get("/api/actions/catalogue").json()
    assert c["mode"] == "dry_run"
    reboot = next(a for a in c["actions"] if a["key"] == "reboot")
    assert set(reboot["kinds"]) == {"ec2_instance", "lightsail_instance", "rds_instance"}


def test_viewer_cannot_request(client, settings):
    res = _demo_resource(client, settings)
    login_as(client, settings, "reader")
    assert _request(client, res["id"]).status_code == 403


def test_request_is_pending_until_someone_else_approves(client, settings):
    res = _demo_resource(client, settings)
    r = _request(client, res["id"])
    assert r.status_code == 201, r.text
    req = r.json()
    assert (req["status"], req["requested_by"], req["target"]["name"]) == ("pending", "owner", "legacy-01")

    own = client.post(f"/api/actions/{req['id']}/approve")
    assert own.status_code == 403
    assert "your own" in own.json()["detail"]

    login_as(client, settings, "junior")
    done = client.post(f"/api/actions/{req['id']}/approve")
    assert done.status_code == 200, done.text
    body = done.json()
    assert body["status"] == "succeeded"
    assert body["decided_by"] == "junior"
    assert "demo" in body["result"]

    again = client.post(f"/api/actions/{req['id']}/approve")
    assert again.status_code == 409


def test_operator_without_approver_role_cannot_approve(client, settings):
    settings.role_assignments["ops"] = ["viewer", "operator"]
    res = _demo_resource(client, settings)
    req = _request(client, res["id"]).json()
    login_as(client, settings, "ops")
    assert client.post(f"/api/actions/{req['id']}/approve").status_code == 403


def test_reject_and_cancel(client, settings):
    res = _demo_resource(client, settings)
    first = _request(client, res["id"]).json()

    login_as(client, settings, "junior")
    assert client.post(f"/api/actions/{first['id']}/cancel").status_code == 403  # only the requester cancels
    rej = client.post(f"/api/actions/{first['id']}/reject", json={"note": "check the logs first"})
    assert rej.json()["status"] == "rejected" and rej.json()["decision_note"] == "check the logs first"

    login_as(client, settings, "owner")
    second = _request(client, res["id"]).json()
    assert client.post(f"/api/actions/{second['id']}/reject").status_code == 403  # not your own either
    assert client.post(f"/api/actions/{second['id']}/cancel").json()["status"] == "cancelled"


def test_one_pending_request_per_resource_and_action(client, settings):
    res = _demo_resource(client, settings)
    assert _request(client, res["id"]).status_code == 201
    assert _request(client, res["id"]).status_code == 409


@pytest.mark.parametrize(
    ("name", "action", "reason", "minutes", "code"),
    [
        ("main-db", "reboot", "ok reason here", 60, 201),
        ("jobs-dead-letter-queue", "reboot", "ok reason here", 60, 400),  # queues cannot be rebooted
        ("ServerDown", "reboot", "ok reason here", 60, 400),  # alerts neither
        ("legacy-01", "terminate", "ok reason here", 60, 400),  # not in the catalogue
        ("legacy-01", "reboot", "no", 60, 422),  # a reason is required
        ("legacy-01", "reboot", "ok reason here", 5, 422),  # 15 minutes to 24 hours
        ("legacy-01", "reboot", "ok reason here", 2000, 422),
    ],
)
def test_request_validation(client, settings, name, action, reason, minutes, code):
    res = _demo_resource(client, settings, name)
    assert _request(client, res["id"], action, reason, minutes).status_code == code


def test_unknown_resource_is_404(client, settings):
    login_as(client, settings, "owner")
    assert _request(client, 99999).status_code == 404


def test_expired_request_cannot_be_approved(client, settings):
    res = _demo_resource(client, settings)
    req = _request(client, res["id"]).json()
    with session_factory()() as db:
        db.execute(
            update(ActionRequest)
            .where(ActionRequest.id == req["id"])
            .values(expires_at=datetime.now(UTC) - timedelta(minutes=1))
        )
        db.commit()
    login_as(client, settings, "junior")
    r = client.post(f"/api/actions/{req['id']}/approve")
    assert r.status_code == 409
    assert client.get("/api/actions").json()[0]["status"] == "expired"


def test_actions_switched_off(client, settings):
    settings.actions_mode = "off"
    res = _demo_resource(client, settings)
    assert _request(client, res["id"]).status_code == 403


def test_list_filters_pending_and_history(client, settings):
    res = _demo_resource(client, settings)
    a = _request(client, res["id"]).json()
    client.post(f"/api/actions/{a['id']}/cancel")
    b = _request(client, res["id"]).json()
    assert [x["id"] for x in client.get("/api/actions", params={"status": "pending"}).json()] == [b["id"]]
    assert [x["id"] for x in client.get("/api/actions", params={"status": "history"}).json()] == [a["id"]]


def test_live_mode_needs_an_actions_profile():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, actions_mode="live", aws_actions_profile="")


class _FakeEc2:
    def __init__(self, code: str):
        self.code = code
        self.calls: list[dict] = []

    def reboot_instances(self, **kw):
        self.calls.append(kw)
        raise ClientError({"Error": {"Code": self.code, "Message": "x"}}, "RebootInstances")


@pytest.mark.parametrize(
    ("code", "status", "word"),
    [("DryRunOperation", "succeeded", "may reboot"), ("UnauthorizedOperation", "failed", "may not")],
)
def test_dry_run_on_ec2_asks_aws_without_acting(monkeypatch, settings, code, status, word):
    fake = _FakeEc2(code)
    monkeypatch.setattr(actions, "_client", lambda service, region, s: fake)
    target = {"source": "ec2", "kind": "ec2_instance", "external_id": "i-123", "name": "app",
              "region": "us-east-1"}
    got_status, result = actions.execute("reboot", target, settings)
    assert fake.calls == [{"InstanceIds": ["i-123"], "DryRun": True}]
    assert got_status == status and word in result


def test_dry_run_never_calls_apis_without_a_dry_run(monkeypatch, settings):
    def boom(*a, **k):
        raise AssertionError("must not create a client")

    monkeypatch.setattr(actions, "_client", boom)
    target = {"source": "rds", "kind": "rds_instance", "external_id": "arn:x", "name": "db",
              "region": "us-east-1"}
    got_status, result = actions.execute("reboot", target, settings)
    assert got_status == "succeeded" and "nothing was sent" in result


def test_dev_login_can_pick_an_allowed_user(client, settings):
    cfg = client.get("/auth/config").json()
    assert set(cfg["dev_users"]) == {"owner", "junior", "reader"}
    assert client.post("/auth/dev-login", json={"login": "junior"}).json()["login"] == "junior"
    assert client.post("/auth/dev-login", json={"login": "stranger"}).status_code == 403
