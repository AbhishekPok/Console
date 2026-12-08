from datetime import UTC, datetime

from apscheduler.schedulers.background import BackgroundScheduler

from app.collectors import REGISTRY
from app.collectors.runner import run_collector
from app.config import Settings
from app.db import session_factory


def start_scheduler(settings: Settings) -> BackgroundScheduler:
    sched = BackgroundScheduler(timezone="UTC")
    for name in settings.enabled_collectors:
        if name not in REGISTRY:
            raise ValueError(f"unknown collector in CONSOLE_ENABLED_COLLECTORS: {name}")
        sched.add_job(
            run_collector,
            "interval",
            seconds=settings.collector_intervals.get(name, 300),
            args=[name, settings, session_factory()],
            id=f"collect-{name}",
            max_instances=1,
            coalesce=True,
            # First run straight away, so the screens are not empty after a restart.
            next_run_time=datetime.now(UTC),
        )
    sched.start()
    return sched
