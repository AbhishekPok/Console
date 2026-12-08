import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


@pytest.fixture
def settings(tmp_path) -> Settings:
    # _env_file=None: tests never read the developer's backend/.env (pydantic-settings would merge its dicts).
    return Settings(
        _env_file=None,
        env="development",
        database_url=f"sqlite:///{tmp_path / 'test.db'}",
        session_secret="test-secret-test-secret-test-secret",
        github_client_id="cid",
        github_client_secret="csecret",
        role_assignments={
            "owner": ["viewer", "operator", "approver", "admin"],
            "junior": ["viewer", "operator", "approver"],
            "reader": ["viewer"],
        },
        dev_login_user="owner",
        enabled_collectors=["demo"],
        run_scheduler=False,
    )


@pytest.fixture
def client(settings):
    with TestClient(create_app(settings)) as c:
        yield c


def login_as(client: TestClient, settings: Settings, login: str) -> None:
    settings.dev_login_user = login
    r = client.post("/auth/dev-login")
    assert r.status_code == 200, r.text
