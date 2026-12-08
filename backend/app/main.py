import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware

from app import actions_api, api, auth, plans_api
from app.config import Settings, get_settings
from app.db import init_engine
from app.scheduler import start_scheduler

logging.basicConfig(level=logging.INFO)

FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_engine(settings.database_url)
        sched = start_scheduler(settings) if settings.run_scheduler else None
        yield
        if sched:
            sched.shutdown(wait=False)

    app = FastAPI(title="Console", version="0.1.0", lifespan=lifespan,
                  docs_url="/api/docs" if settings.env == "development" else None, redoc_url=None)
    app.add_middleware(
        SessionMiddleware,
        secret_key=settings.session_secret,
        session_cookie="console_session",
        max_age=settings.session_max_age_seconds,
        same_site="lax",
        https_only=settings.env == "production",
    )
    app.dependency_overrides[get_settings] = lambda: settings
    app.include_router(auth.router)
    app.include_router(api.router)
    app.include_router(actions_api.router)
    app.include_router(plans_api.router)

    @app.get("/healthz", include_in_schema=False)
    def healthz() -> dict:
        return {"ok": True}

    if FRONTEND_DIST.is_dir():
        app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str) -> FileResponse:
            return FileResponse(FRONTEND_DIST / "index.html")

    return app


app = create_app()
