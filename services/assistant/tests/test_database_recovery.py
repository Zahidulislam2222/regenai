"""Schema upgrades, encrypted copies, restores and an unavailable database."""

import asyncio
import json
import os
import sqlite3
import subprocess
import sys
import threading
import time
from contextlib import closing, contextmanager
from pathlib import Path

import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient

from regenai_assistant import backup, worker
from regenai_assistant.app import create_app
from regenai_assistant.config import Settings
from regenai_assistant.store import MIGRATIONS, SchemaTooNew, Store

# The tables exactly as releases up to 2026-12-12 created them, without a version number.
RELEASED = Path(__file__).parent / "fixtures" / "schema-20261212.sql"


def require(condition: object, message: str = "") -> None:
    if not condition:
        raise AssertionError(message)


def version(path: Path) -> int:
    with closing(sqlite3.connect(path)) as db:
        return db.execute("PRAGMA user_version").fetchone()[0]


def cipher(settings: Settings) -> Fernet:
    return Fernet(settings.encryption_key.get_secret_value().encode())


def copy(settings: Settings, keep: int = 5) -> Path:
    directory = settings.database_path.parent / "backups"
    return backup.create(settings.database_path, directory, cipher(settings), keep)


def test_a_released_database_is_upgraded_with_its_data(settings: Settings) -> None:
    now = time.time()
    with closing(sqlite3.connect(settings.database_path)) as db, db:
        db.executescript(RELEASED.read_text(encoding="utf-8"))
        data = cipher(settings).encrypt(json.dumps({"state": "new"}).encode())
        db.execute("INSERT INTO records VALUES ('merchant','ticket','t1',?,3,?)", (data, now))
        db.execute("INSERT INTO spend VALUES ('s1','2026-12-12','0.02','0.01','settled')")
        db.execute("INSERT INTO action_locks VALUES ('o1','t1')")
    require(version(settings.database_path) == 0)
    store = Store(settings)
    require(version(settings.database_path) == len(MIGRATIONS))
    require(store.get("merchant", "ticket", "t1") == {"state": "new", "id": "t1", "version": 3})
    require(store.budget()["total"] == "0.01")
    Store(settings)
    require(store.get("merchant", "ticket", "t1") is not None, "A second start must change nothing")


def test_new_and_upgraded_databases_have_the_same_tables(settings: Settings, tmp_path) -> None:
    def tables(path: Path) -> list:
        with closing(sqlite3.connect(path)) as db:
            names = [r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")]
            return sorted((n, db.execute(f"PRAGMA table_info({n})").fetchall()) for n in names)

    Store(settings)
    old = settings.model_copy(update={"database_path": tmp_path / "old.sqlite3"})
    with closing(sqlite3.connect(old.database_path)) as db:
        db.executescript(RELEASED.read_text(encoding="utf-8"))
    Store(old)
    require(tables(settings.database_path) == tables(old.database_path))


def test_an_interrupted_upgrade_keeps_the_previous_version(settings, monkeypatch) -> None:
    Store(settings)
    before = len(MIGRATIONS)
    broken = (*MIGRATIONS, "CREATE TABLE half (id TEXT); INSERT INTO missing VALUES (1);")
    monkeypatch.setattr("regenai_assistant.store.MIGRATIONS", broken)
    with pytest.raises(sqlite3.OperationalError):
        Store(settings)
    require(version(settings.database_path) == before)
    with closing(sqlite3.connect(settings.database_path)) as db:
        half = db.execute("SELECT 1 FROM sqlite_master WHERE name='half'").fetchone()
    require(half is None, "Nothing of the failed step may remain")


def test_a_newer_database_is_refused_untouched(settings: Settings) -> None:
    Store(settings)
    with closing(sqlite3.connect(settings.database_path)) as db:
        db.execute("PRAGMA user_version=99")
    with pytest.raises(SchemaTooNew):
        Store(settings)
    require(version(settings.database_path) == 99)


def test_a_copy_made_during_writes_is_consistent_and_unreadable(settings, tmp_path) -> None:
    store = Store(settings)
    store.put("merchant", "ticket", "t1", {"text": "private words"})
    stop = threading.Event()

    def write() -> None:
        number = 0
        while not stop.is_set():
            store.put("merchant", "counter", "c", {"n": number})
            number += 1

    writer = threading.Thread(target=write)
    writer.start()
    try:
        made = [copy(settings) for _ in range(3)][-1]
    finally:
        stop.set()
        writer.join()
    raw = made.read_bytes()
    require(b"SQLite" not in raw and b"merchant" not in raw and b"private words" not in raw)
    require(list(made.parent.glob(".copy*")) == [] and list(made.parent.glob("*.partial")) == [])
    target = tmp_path / "restored.sqlite3"
    report = backup.restore(made, target, cipher(settings), 30)
    require(report["records"]["ticket"] == 1)
    restored = Store(settings.model_copy(update={"database_path": target}))
    require(restored.get("merchant", "ticket", "t1")["text"] == "private words")


def test_only_the_newest_copies_are_kept(settings: Settings, monkeypatch) -> None:
    Store(settings)
    stamps = iter(f"2026122{n}T000000Z" for n in range(1, 6))
    monkeypatch.setattr(backup.time, "strftime", lambda *_: next(stamps))
    for _ in range(5):
        last = copy(settings, keep=2)
    names = [item.name for item in backup.backups(last.parent)]
    require(names == [f"regenai-assistant-2026122{n}T000000Z.sqlite3.enc" for n in (4, 5)], names)


def test_a_restore_repeats_later_erasures_and_signs_everyone_out(client, settings, tmp_path):
    store = client.app.state.store
    require(client.post("/assistant/api/session").status_code == 200)
    saved = client.put("/assistant/api/memory", json={"text": "call me Ada"})
    require(saved.status_code == 200, saved.text)
    with store.db() as db:
        scope = db.execute("SELECT scope FROM sessions").fetchone()[0]
    store.put("other", "message", "m", {"text": "keep"})
    made = copy(settings)
    require(client.delete("/assistant/api/memory").json() == {"erased": True})
    store.put(scope, "memory", "preferences", {"text": "written after erasing"})

    alone = tmp_path / "alone.sqlite3"
    backup.restore(made, alone, cipher(settings), 30)
    after = Store(settings.model_copy(update={"database_path": alone}))
    require(after.get(scope, "memory", "preferences"), "Without the later list it returns")

    target = tmp_path / "restored.sqlite3"
    report = backup.restore(made, target, cipher(settings), 30, settings.database_path)
    require(report["erased_again"] == 1, str(report))
    restored = Store(settings.model_copy(update={"database_path": target}))
    require(restored.get(scope, "memory", "preferences") is None)
    require(restored.get("other", "message", "m")["text"] == "keep")
    with restored.db() as db:
        require(db.execute("SELECT COUNT(*) FROM sessions").fetchone()[0] == 0)


def test_a_restore_drops_expired_visitor_data_only(settings: Settings, tmp_path) -> None:
    store = Store(settings)
    for scope in ("visitor", "merchant"):
        store.put(scope, "ticket", "old", {"text": "x"})
    with store.db() as db:
        db.execute("UPDATE records SET updated=?", (time.time() - 40 * 86400,))
    target = tmp_path / "restored.sqlite3"
    require(backup.restore(copy(settings), target, cipher(settings), 30)["expired"] == 1)
    restored = Store(settings.model_copy(update={"database_path": target}))
    require(restored.get("merchant", "ticket", "old") and not restored.list("visitor", "ticket"))


def test_a_wrong_key_damage_or_existing_target_changes_nothing(settings, tmp_path) -> None:
    Store(settings)
    made = copy(settings)
    target = tmp_path / "restored.sqlite3"
    with pytest.raises(backup.BackupError):
        backup.restore(made, target, Fernet(Fernet.generate_key()), 30)
    made.write_bytes(made.read_bytes()[:-20])
    with pytest.raises(backup.BackupError):
        backup.restore(made, target, cipher(settings), 30)
    require(not target.exists())
    target.write_text("existing")
    with pytest.raises(backup.BackupError):
        backup.restore(copy(settings), target, cipher(settings), 30)
    require(target.read_text() == "existing")


def test_a_leftover_log_of_the_old_database_blocks_a_restore(settings, tmp_path) -> None:
    Store(settings)
    made = copy(settings)
    for suffix in ("-wal", "-shm", "-journal"):
        leftover = tmp_path / ("restored.sqlite3" + suffix)
        leftover.write_bytes(b"old")
        with pytest.raises(backup.BackupError, match="already exists"):
            backup.restore(made, tmp_path / "restored.sqlite3", cipher(settings), 30)
        leftover.unlink()
    require(not (tmp_path / "restored.sqlite3").exists())


def test_a_long_copy_is_refused_when_cut_reordered_or_mixed(settings, tmp_path, monkeypatch):
    monkeypatch.setattr(backup, "CHUNK", 4096)
    Store(settings).put("merchant", "ticket", "t1", {"text": "x"})
    made, other = copy(settings), None
    lines = made.read_bytes().splitlines(keepends=True)
    monkeypatch.setattr(backup.time, "strftime", lambda *_: "20261222T000000Z")
    other = copy(settings).read_bytes().splitlines(keepends=True)
    require(len(lines) > 3)
    target = tmp_path / "restored.sqlite3"
    broken = [lines[:-1], lines[1:], [lines[1], lines[0], *lines[2:]], [*lines, lines[-1]]]
    for wrong in (*broken, [other[0], *lines[1:]], []):
        made.write_bytes(b"".join(wrong))
        with pytest.raises(backup.BackupError):
            backup.restore(made, target, cipher(settings), 30)
        require(list(tmp_path.glob("restored*")) == [])
    made.write_bytes(b"".join(lines))
    require(backup.restore(made, target, cipher(settings), 30)["records"]["ticket"] == 1)


def test_a_wrong_database_path_is_an_error_not_an_empty_copy(settings, tmp_path) -> None:
    with pytest.raises(sqlite3.OperationalError):
        backup.create(tmp_path / "typo.sqlite3", tmp_path / "out", cipher(settings), 5)
    require(not (tmp_path / "typo.sqlite3").exists() and not backup.backups(tmp_path / "out"))


def test_failing_copies_never_use_up_the_good_ones(settings, tmp_path) -> None:
    Store(settings)
    folder = settings.database_path.parent / "backups"
    folder.mkdir()
    for number in range(4):
        (folder / f"regenai-assistant-2026122{number}T000000Z.sqlite3.enc").write_bytes(b"x")
    for _ in range(3):
        with pytest.raises(sqlite3.OperationalError):
            backup.create(tmp_path / "missing.sqlite3", folder, cipher(settings), 4)
    require(len(backup.backups(folder)) == 3, "Room for one new copy, and no more")


def test_a_full_record_allowance_does_not_stop_backups_or_the_worker(settings, monkeypatch) -> None:
    monkeypatch.setattr(settings, "max_records_total", 100)
    monkeypatch.setattr(settings, "worker_poll_seconds", 0.01)
    store = Store(settings)
    for number in range(100):
        store.put(f"visitor{number % 10}", "message", str(number), {"n": number})

    async def run() -> None:
        task = asyncio.create_task(worker.worker_loop(store, None, None))
        await asyncio.sleep(1)
        require(not task.done(), "The worker must keep running")
        task.cancel()

    asyncio.run(run())
    require(store.get("system", "health", "backup") and store.get("system", "health", "worker"))
    require(len(backup.backups(settings.database_path.parent / "backups")) == 1)


def test_a_restart_settles_actions_before_the_first_request(settings) -> None:
    store = Store(settings)
    audit = {"execution_audit_id": "execution:t1:3:outcome", "synthetic": False}
    store.put("merchant", "ticket", "t1", {"state": "executing", **audit})
    store.put("merchant", "ticket", "t2", {"state": "completed", **audit})
    with store.db() as db:
        db.execute("INSERT INTO action_locks VALUES ('order-1','t1'), ('order-2','t2')")
    with TestClient(create_app(settings, run_worker=False)):
        pass
    require(store.get("merchant", "ticket", "t1")["state"] == "needs_reconciliation")
    event = store.get("merchant", "audit", "execution:t1:3:outcome")["event"]
    require(event == "action_needs_reconciliation")
    with store.db() as db:
        locked = [row["order_id"] for row in db.execute("SELECT order_id FROM action_locks")]
    require(locked == ["order-1"], "Only the uncertain order stays locked")


def test_the_worker_copies_when_due_and_survives_a_failure(settings, monkeypatch) -> None:
    store = Store(settings)
    folder = settings.database_path.parent / "backups"
    worker.backup_when_due(store)
    worker.backup_when_due(store)
    require(len(backup.backups(folder)) == 1, "Not due again yet")
    first = store.get("system", "health", "backup")["time"]
    monkeypatch.setattr(settings, "backup_interval_seconds", 0)

    def full(*_: object) -> None:
        raise OSError("No space left on device")

    monkeypatch.setattr(backup, "create", full)
    worker.backup_when_due(store)
    require(store.get("system", "health", "backup")["time"] == first)


def test_a_locked_database_answers_503_and_recovers(settings: Settings) -> None:
    quick = settings.model_copy(update={"sqlite_timeout_seconds": 0.05})
    headers = {"Origin": settings.public_origin}
    app = create_app(quick, run_worker=False)
    with TestClient(app, base_url=settings.public_origin, headers=headers) as client:
        require(client.post("/assistant/api/session").status_code == 200)
        with closing(sqlite3.connect(settings.database_path)) as blocker:
            blocker.execute("BEGIN IMMEDIATE")
            blocked = client.put("/assistant/api/memory", json={"text": "hello"})
            blocker.rollback()
        require(blocked.status_code == 503 and "may already be saved" in blocked.json()["detail"])
        require(client.put("/assistant/api/memory", json={"text": "hello"}).status_code == 200)


def test_a_full_database_keeps_reading_and_saves_nothing_half(client, monkeypatch) -> None:
    store = client.app.state.store
    require(client.post("/assistant/api/session").status_code == 200)
    original = Store.db

    @contextmanager
    def limited(self):
        with original(self) as db:
            pages = db.execute("PRAGMA page_count").fetchone()[0]
            db.execute(f"PRAGMA max_page_count={pages}")
            yield db

    def rows() -> int:
        with original(store) as db:
            return db.execute("SELECT COUNT(*) FROM records").fetchone()[0]

    monkeypatch.setattr(Store, "db", limited)
    answers = [
        client.put("/assistant/api/memory", json={"text": "x" * 1500}).status_code for _ in range(3)
    ]
    for number in range(60):
        try:
            store.put("merchant", "filler", str(number), {"text": "y" * 3000})
        except sqlite3.OperationalError:
            break
    else:
        raise AssertionError("The limit was never reached")
    before = rows()
    refused = client.post("/assistant/api/session")
    big = client.put("/assistant/api/memory", json={"text": "z" * 1900})
    require(set(answers) <= {200, 503} and refused.status_code in (200, 503))
    require(big.status_code in (200, 503) and rows() == before)
    require(client.get("/assistant/health").status_code == 200, "Reading must still work")
    monkeypatch.setattr(Store, "db", original)
    require(client.put("/assistant/api/memory", json={"text": "ok"}).status_code == 200)


def test_the_worker_outlives_a_locked_database(settings: Settings, monkeypatch) -> None:
    store = Store(settings.model_copy(update={"worker_poll_seconds": 0.01}))
    calls = []
    real = store.put

    def put(*args: object, **kwargs: object) -> dict:
        calls.append(args[2])
        if len(calls) == 1:
            raise sqlite3.OperationalError("database is locked")
        return real(*args, **kwargs)

    monkeypatch.setattr(store, "put", put)

    async def run() -> None:
        task = asyncio.create_task(worker.worker_loop(store, None, None))
        await asyncio.sleep(1)
        require(not task.done(), "One locked moment must not stop the worker")
        task.cancel()

    asyncio.run(run())
    require(store.get("system", "health", "worker") is not None)


def test_the_command_line_makes_and_restores_a_copy(settings: Settings, tmp_path) -> None:
    Store(settings).put("merchant", "ticket", "t1", {"text": "x"})
    env = {
        "ASSISTANT_DATABASE_PATH": str(settings.database_path),
        "ASSISTANT_ENCRYPTION_KEY": settings.encryption_key.get_secret_value(),
        "ASSISTANT_OWNER_PASSWORD": settings.owner_password.get_secret_value(),
        "ASSISTANT_OPERATOR_TOKEN": settings.operator_token.get_secret_value(),
        "ASSISTANT_MCP_TOKEN": settings.mcp_token.get_secret_value(),
    }

    def run(*args: str) -> subprocess.CompletedProcess:
        command = [sys.executable, "-m", "regenai_assistant.backup", *args]
        return subprocess.run(  # noqa: S603
            command, env={**os.environ, **env}, capture_output=True, text=True, timeout=60
        )

    made = run("create", str(tmp_path / "out"))
    require(made.returncode == 0, made.stderr)
    target = tmp_path / "restored.sqlite3"
    done = run("restore", made.stdout.strip(), str(target))
    require(done.returncode == 0 and target.exists(), done.stderr)
    again = run("restore", made.stdout.strip(), str(target))
    require(again.returncode != 0 and "already exists" in again.stderr)
