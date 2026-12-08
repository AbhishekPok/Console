"""Settings. Everything environment-specific (accounts, regions, people, sources) lives here, not in code."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROLES = ("viewer", "operator", "approver", "admin")
DEV_SESSION_SECRET = "dev-only-insecure-secret"  # noqa: S105  (refused in production below)
DEFAULT_INTERVALS = {"ec2": 300, "lightsail": 300, "rds": 300, "sqs": 60, "grafana_alerts": 60, "demo": 300}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CONSOLE_", env_file=".env", extra="ignore")

    env: Literal["development", "production"] = "development"
    database_url: str = "sqlite:///./console.db"
    session_secret: str = DEV_SESSION_SECRET
    session_max_age_seconds: int = 8 * 3600

    # Public base URL of the console, used to build the OAuth callback URL.
    base_url: str = "http://localhost:8000"
    frontend_url: str = "http://localhost:5173"

    # GitHub login (OAuth app). Identity comes from GitHub's /user API.
    github_client_id: str = ""
    github_client_secret: str = ""
    require_github_2fa: bool = True

    # Who may log in, and with which roles: {"github-login": ["viewer", "operator", ...]}.
    role_assignments: dict[str, list[str]] = Field(default_factory=dict)

    # Local development only: log in as this GitHub login without GitHub. Refused in production.
    dev_login_user: str = ""

    # Sources. Each collector is switched on here; nothing is collected unless listed.
    enabled_collectors: list[str] = Field(default_factory=lambda: ["demo"])
    aws_regions: list[str] = Field(default_factory=lambda: ["us-east-1"])
    aws_profile: str = ""
    grafana_url: str = ""
    grafana_token: str = ""

    # When a resource has no environment tag, a whole word in its name may name it ("easyfiling-prod").
    # The result is marked as a guess; a real tag always wins. Empty dict turns guessing off.
    env_name_hints: dict[str, str] = Field(
        default_factory=lambda: {
            "prod": "prod", "production": "prod", "staging": "staging", "stage": "staging",
            "beta": "beta", "dev": "dev", "development": "dev", "test": "test", "qa": "test",
        }
    )

    # Write actions (G9, G15): every action waits for a second person's approval.
    #   off      - nothing can be requested
    #   dry_run  - approvals run, but AWS is only asked whether the action *would* be allowed (default)
    #   live     - the action is really performed, with the separate actions role
    actions_mode: Literal["off", "dry_run", "live"] = "dry_run"
    # AWS profile for write actions (role ef-console-actions). Never the read profile.
    aws_actions_profile: str = ""

    # Collector intervals in seconds.
    collector_intervals: dict[str, int] = Field(default_factory=lambda: dict(DEFAULT_INTERVALS))
    run_scheduler: bool = True

    @model_validator(mode="after")
    def _check(self) -> "Settings":
        for login, roles in self.role_assignments.items():
            unknown = set(roles) - set(ROLES)
            if unknown:
                raise ValueError(f"unknown roles for {login}: {sorted(unknown)}")
        if self.actions_mode == "live" and not self.aws_actions_profile:
            raise ValueError("CONSOLE_ACTIONS_MODE=live needs CONSOLE_AWS_ACTIONS_PROFILE (the actions role)")
        if self.env == "production":
            if self.session_secret == DEV_SESSION_SECRET or len(self.session_secret) < 32:
                raise ValueError("CONSOLE_SESSION_SECRET must be set to at least 32 characters in production")
            if self.dev_login_user:
                raise ValueError("CONSOLE_DEV_LOGIN_USER must be empty in production")
            if not (self.github_client_id and self.github_client_secret):
                raise ValueError("GitHub OAuth client id and secret are required in production")
        return self

    def roles_for(self, login: str) -> list[str]:
        return list(self.role_assignments.get(login.lower(), []))


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    s.role_assignments = {k.lower(): v for k, v in s.role_assignments.items()}
    return s
