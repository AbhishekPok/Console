from datetime import UTC, datetime

from sqlalchemy import select

from app.collectors import REGISTRY, ResourceRecord
from app.collectors.runner import run_collector, store
from app.db import session_factory
from app.models import Resource
from tests.conftest import login_as


def test_viewer_cannot_trigger_a_run(client, settings):
    login_as(client, settings, "reader")
    assert client.post("/api/collectors/demo/run").status_code == 403


def test_unknown_collector_is_404(client, settings):
    login_as(client, settings, "owner")
    assert client.post("/api/collectors/ec2/run").status_code == 404


def test_demo_run_fills_inventory_and_summary(client, settings):
    login_as(client, settings, "junior")
    r = client.post("/api/collectors/demo/run")
    assert r.json()["status"] == "ok"
    assert r.json()["resource_count"] == 8

    hosts = client.get("/api/resources", params={"kind": "ec2_instance"}).json()
    assert {h["name"] for h in hosts} >= {"app-01", "legacy-01"}
    untagged = client.get("/api/resources", params={"env": "untagged", "kind": "ec2_instance"}).json()
    assert [h["name"] for h in untagged] == ["tutorial-01"]

    s = client.get("/api/summary").json()
    prod = next(e for e in s["environments"] if e["env"] == "prod")
    assert prod["down"] == 1
    assert [a["name"] for a in s["alerts"]] == ["ServerDown"]
    assert s["sources"][0]["status"] == "ok" and s["sources"][0]["stale"] is False


def test_resource_no_longer_reported_is_marked_gone(client):
    db = session_factory()()
    now = datetime.now(UTC)
    store(db, "t", [ResourceRecord("a", "ec2_instance", "a"), ResourceRecord("b", "ec2_instance", "b")], now)
    db.commit()
    store(db, "t", [ResourceRecord("a", "ec2_instance", "a")], now)
    db.commit()
    present = {r.external_id: r.present for r in db.scalars(select(Resource).where(Resource.source == "t"))}
    assert present == {"a": True, "b": False}
    db.close()


def test_failing_source_is_recorded_not_raised(client, settings, monkeypatch):
    class Boom:
        name = "demo"

        def collect(self, settings):
            raise RuntimeError("source unreachable")

    monkeypatch.setitem(REGISTRY, "demo", Boom())
    run = run_collector("demo", settings, session_factory())
    assert run.status == "error" and "source unreachable" in run.error


def test_audit_log_admin_only_and_records_calls(client, settings):
    login_as(client, settings, "junior")
    client.get("/api/resources")
    assert client.get("/api/audit").status_code == 403
    login_as(client, settings, "owner")
    entries = client.get("/api/audit").json()
    assert any(e["user"] == "junior" and e["target"] == "/api/resources" for e in entries)


def test_env_is_guessed_from_name_only_when_untagged(settings):
    from app.collectors.runner import guess_env

    hints = settings.env_name_hints
    assert guess_env("easyfiling-prod", hints) == "prod"
    assert guess_env("staging.easyfiling.com", hints) == "staging"
    assert guess_env("easyfiling-formation-worker-prod-backup", hints) == "prod"
    assert guess_env("Cap-table", hints) == ""
    assert guess_env("product-catalog", hints) == ""  # whole words only, "product" is not "prod"

    recs = [
        ResourceRecord(external_id="a", kind="rds_instance", name="easyfiling-prod"),
        ResourceRecord(external_id="b", kind="rds_instance", name="db-prod", env="beta"),
        ResourceRecord(external_id="c", kind="rds_instance", name="Cap-table"),
    ]
    from app.collectors.runner import apply_env_guess

    apply_env_guess(recs, hints)
    assert (recs[0].env, recs[0].attributes.get("env_guessed")) == ("prod", True)
    assert (recs[1].env, recs[1].attributes.get("env_guessed")) == ("beta", None)  # a tag always wins
    assert (recs[2].env, recs[2].attributes.get("env_guessed")) == ("", None)
