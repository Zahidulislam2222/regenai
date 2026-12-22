"""Encrypted, consistent copies of the assistant's database and a checked way back.

    python -m regenai_assistant.backup create DIRECTORY
    python -m regenai_assistant.backup restore FILE TARGET [--erasures-from DATABASE]

A copy is made with SQLite's online backup, so it is consistent while the service runs.
The whole file is encrypted with the service key: record contents are already encrypted,
but workspace names, times and amounts are not. A restore needs that same key.
"""

import argparse
import sqlite3
import sys
import time
from contextlib import closing
from pathlib import Path

from cryptography.fernet import Fernet, InvalidToken

from .config import load_settings
from .store import ERASED_KINDS, SchemaTooNew, migrate

PREFIX = "regenai-assistant-"
SUFFIX = ".sqlite3.enc"


class BackupError(Exception):
    pass


def backups(directory: Path) -> list[Path]:
    """Oldest first; the name carries the UTC time."""
    return sorted(directory.glob(f"{PREFIX}*{SUFFIX}"))


def _check(db: sqlite3.Connection) -> None:
    if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        raise BackupError("The database copy failed its integrity check")


def create(database: Path, directory: Path, cipher: Fernet, keep: int) -> Path:
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    target = directory / f"{PREFIX}{time.strftime('%Y%m%dT%H%M%SZ', time.gmtime())}{SUFFIX}"
    partial = target.with_suffix(".partial")
    # A fixed name, so a copy left by an interrupted run is replaced instead of piling up.
    plain = directory / ".copy.sqlite3"
    plain.unlink(missing_ok=True)
    try:
        with closing(sqlite3.connect(database)) as source, closing(sqlite3.connect(plain)) as copy:
            source.backup(copy)
            # One self-contained file: the copy must not depend on a write-ahead log.
            copy.execute("PRAGMA journal_mode=DELETE")
            _check(copy)
        partial.write_bytes(cipher.encrypt(plain.read_bytes()))
        partial.chmod(0o600)
        partial.replace(target)
    finally:
        plain.unlink(missing_ok=True)
        partial.unlink(missing_ok=True)
    for old in backups(directory)[:-keep]:
        old.unlink()
    return target


def restore(
    backup: Path, target: Path, cipher: Fernet, retention_days: int, erasures: Path | None = None
) -> dict:
    """Write a checked database to a path that does not exist yet.

    Erasures are applied again before anything is served: those in the copy, and those made
    later when the damaged database can still be read. Expired data and sessions are dropped.
    """
    if target.exists():
        raise BackupError("The target already exists; choose a new path")
    try:
        plain = cipher.decrypt(backup.read_bytes())
    except InvalidToken as exc:
        raise BackupError("The copy is damaged or was made with another key") from exc
    partial = target.with_name(target.name + ".partial")
    partial.write_bytes(plain)
    try:
        with closing(sqlite3.connect(partial)) as db:
            _check(db)
            migrate(db)
            with db:
                if erasures is not None:
                    uri = f"{erasures.resolve().as_uri()}?mode=ro"
                    with closing(sqlite3.connect(uri, uri=True)) as later:
                        rows = later.execute("SELECT scope,erased FROM erasures").fetchall()
                    db.executemany(
                        "INSERT INTO erasures VALUES (?,?) ON CONFLICT(scope) DO UPDATE "
                        "SET erased=MAX(erased,excluded.erased)",
                        rows,
                    )
                erased = 0
                for kind in ERASED_KINDS:
                    erased += db.execute(
                        "DELETE FROM records WHERE kind=? AND updated <= "
                        "(SELECT erased FROM erasures WHERE erasures.scope=records.scope)",
                        (kind,),
                    ).rowcount
                cutoff = time.time() - retention_days * 86400
                expired = db.execute(
                    "DELETE FROM records WHERE updated < ? AND scope != 'merchant'", (cutoff,)
                ).rowcount
                # Nobody stays signed in across a restore.
                db.execute("DELETE FROM sessions")
            counts = dict(db.execute("SELECT kind,COUNT(*) FROM records GROUP BY kind").fetchall())
        partial.replace(target)
    finally:
        partial.unlink(missing_ok=True)
    return {"records": counts, "erased_again": erased, "expired": expired}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    making = commands.add_parser("create")
    making.add_argument("directory", type=Path)
    returning = commands.add_parser("restore")
    returning.add_argument("file", type=Path)
    returning.add_argument("target", type=Path)
    returning.add_argument("--erasures-from", type=Path)
    values = parser.parse_args()
    settings = load_settings()
    cipher = Fernet(settings.encryption_key.get_secret_value().encode())
    try:
        if values.command == "create":
            made = create(settings.database_path, values.directory, cipher, settings.backup_keep)
            print(made)
        else:
            print(
                restore(
                    values.file,
                    values.target,
                    cipher,
                    settings.retention_days,
                    values.erasures_from,
                )
            )
    except (BackupError, SchemaTooNew, sqlite3.Error, OSError) as exc:
        sys.exit(f"{type(exc).__name__}: {exc}")


if __name__ == "__main__":
    main()
