"""Plans: written in plan text, shared with everyone who can log in, drawn as a diagram by the frontend."""

from tests.conftest import login_as

BODY = "Phase: Safety net\n- Snapshot before any delete\n\nPhase: Clear the noise\n"


def _create(client, title="Clean-up plan", body=BODY):
    return client.post("/api/plans", json={"title": title, "body": body})


def test_operator_creates_and_everyone_reads(client, settings):
    login_as(client, settings, "junior")
    r = _create(client)
    assert r.status_code == 201, r.text
    plan = r.json()
    assert (plan["title"], plan["body"], plan["created_by"], plan["version"]) == (
        "Clean-up plan",
        BODY,
        "junior",
        1,
    )

    login_as(client, settings, "reader")
    listed = client.get("/api/plans").json()
    assert [p["title"] for p in listed] == ["Clean-up plan"]
    assert "body" not in listed[0]
    assert client.get(f"/api/plans/{plan['id']}").json()["body"] == BODY


def test_viewer_cannot_write(client, settings):
    login_as(client, settings, "reader")
    assert _create(client).status_code == 403


def test_update_bumps_version_and_records_editor(client, settings):
    login_as(client, settings, "owner")
    plan = _create(client).json()
    login_as(client, settings, "junior")
    edit = {"title": "Renamed", "body": "Phase: One\n", "version": 1}
    r = client.put(f"/api/plans/{plan['id']}", json=edit)
    assert r.status_code == 200, r.text
    assert (r.json()["title"], r.json()["version"], r.json()["updated_by"]) == ("Renamed", 2, "junior")


def test_stale_update_is_refused(client, settings):
    """Two people editing the same plan: the second save must not silently overwrite the first."""
    login_as(client, settings, "owner")
    plan = _create(client).json()
    client.put(f"/api/plans/{plan['id']}", json={"title": "A", "body": "x", "version": 1})
    r = client.put(f"/api/plans/{plan['id']}", json={"title": "B", "body": "y", "version": 1})
    assert r.status_code == 409
    assert client.get(f"/api/plans/{plan['id']}").json()["title"] == "A"


def test_only_author_or_admin_deletes(client, settings):
    login_as(client, settings, "owner")
    plan = _create(client).json()
    login_as(client, settings, "junior")
    assert client.delete(f"/api/plans/{plan['id']}").status_code == 403

    mine = _create(client, title="Mine").json()
    assert client.delete(f"/api/plans/{mine['id']}").status_code == 204

    login_as(client, settings, "owner")
    assert client.delete(f"/api/plans/{plan['id']}").status_code == 204
    assert client.get(f"/api/plans/{plan['id']}").status_code == 404


def test_limits(client, settings):
    login_as(client, settings, "owner")
    assert _create(client, title="").status_code == 422
    assert _create(client, body="x" * 50_001).status_code == 422
