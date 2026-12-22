"""Durable background execution: claim, lease, recover, retry and audit."""

import asyncio
import logging
import sqlite3
import time

import httpx

from . import backup
from .ai import ProviderUnavailable
from .integrations import ConnectionError, Integrations
from .store import BudgetExceeded, Conflict, Store
from .workflow import Workflow

logger = logging.getLogger(__name__)


async def execute_job(
    job: dict, store: Store, workflow: Workflow, integrations: Integrations
) -> None:
    if job["kind"] == "retention":
        store.cleanup()
    elif job["kind"] == "review_pending":
        for ticket in store.list(job["scope"], "ticket"):
            if ticket["state"] == "new":
                if not ticket["synthetic"]:
                    await integrations.lookup_order(ticket)
                await workflow.recommend(job["scope"], ticket["id"], use_ai=False)
    elif job["kind"] == "connection_check":
        if job["scope"] != "merchant":
            raise ValueError("Connection checks require an owner workspace")
        for connection in store.list("merchant", "connection"):
            await integrations.check(connection["id"])
    elif job["kind"] == "sync_inbox":
        if job["scope"] != "merchant":
            raise ValueError("Inbox sync requires an owner workspace")
        await integrations.sync_gmail()
    else:
        raise ValueError("Unknown background task")


async def work_once(store: Store, workflow: Workflow, integrations: Integrations) -> bool:
    job = store.claim()
    if not job:
        return False
    try:
        await execute_job(job, store, workflow, integrations)
        store.finish_job(job)
    except (
        ConnectionError,
        ProviderUnavailable,
        BudgetExceeded,
        Conflict,
        ValueError,
        KeyError,
        httpx.HTTPError,
    ):
        # Do not store exception text: provider exceptions may contain private URLs/payloads.
        store.finish_job(job, "Task needs connection or input review")
    store.put("system", "health", "worker", {"heartbeat": time.time()})
    return True


def backup_when_due(store: Store) -> None:
    """Runs apart from the job table: a full or cancelled queue must not stop the copies."""
    last = store.get("system", "health", "backup") or {"time": 0}
    if time.time() - last["time"] < store.settings.backup_interval_seconds:
        return
    directory = store.settings.database_path.parent / "backups"
    try:
        backup.create(
            store.settings.database_path, directory, store.cipher, store.settings.backup_keep
        )
    except (backup.BackupError, sqlite3.Error, OSError) as exc:
        # Tried again on the next round; the health answer shows the age of the last good copy.
        logger.error("database backup failed: %s", type(exc).__name__)
        return
    store.put("system", "health", "backup", {"time": time.time()})


async def worker_loop(store: Store, workflow: Workflow, integrations: Integrations) -> None:
    recovered = False
    while True:
        try:
            if not recovered:
                store.hold_interrupted_actions()
                recovered = True
            store.put("system", "health", "worker", {"heartbeat": time.time()})
            await asyncio.to_thread(backup_when_due, store)
            await work_once(store, workflow, integrations)
        except (sqlite3.OperationalError, BudgetExceeded):
            # Locked or full: keep the service answering. A missing heartbeat turns health red.
            logger.error("background round skipped: database unavailable")
        await asyncio.sleep(store.settings.worker_poll_seconds)
