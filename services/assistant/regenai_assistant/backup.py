"""Encrypted, consistent copies of the assistant's database and a checked way back.

    python -m regenai_assistant.backup create DIRECTORY
    python -m regenai_assistant.backup restore FILE TARGET [--erasures-from DATABASE]

A copy is made with SQLite's online backup, so it is consistent while the service runs.
The whole file is encrypted with the service key: record contents are already encrypted,
but workspace names, times and amounts are not. A restore needs that same key.
The file is a sequence of encrypted lines of up to 1 MiB, so memory use does not grow with the
database. Each line carries the copy's random ID, its position and an end mark, so a missing,
moved or foreign line is refused.
"""

import argparse
import secrets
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
CHUNK = 1024 * 1024


class BackupError(Exception):
    pass


def backups(directory: Path) -> list[Path]:
    """Oldest first; the name carries the UTC time."""
    return sorted(directory.glob(f"{PREFIX}*{SUFFIX}"))


def _check(db: sqlite3.Connection) -> None:
    if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
        raise BackupError("The database copy failed its integrity check")


def _encrypt(source: Path, target: Path, cipher: Fernet) -> None:
    copy_id = secrets.token_bytes(16)
    with source.open("rb") as plain, target.open("wb") as out:
        target.chmod(0o600)
        chunk, position = plain.read(CHUNK), 0
        while True:
            following = plain.read(CHUNK)
            header = copy_id + position.to_bytes(8, "big") + (b"\0" if following else b"\1")
            out.write(cipher.encrypt(header + chunk) + b"\n")
            if not following:
                return
            chunk, position = following, position + 1


def _decrypt(source: Path, target: Path, cipher: Fernet) -> None:
    copy_id, position, ended = b"", 0, False
    with source.open("rb") as lines, target.open("wb") as out:
        target.chmod(0o600)
        for line in lines:
            try:
                data = cipher.decrypt(line.rstrip(b"\n"))
            except InvalidToken as exc:
                raise BackupError("The copy is damaged or was made with another key") from exc
            copy_id = copy_id or data[:16]
            if ended or data[:16] != copy_id or int.from_bytes(data[16:24], "big") != position:
                raise BackupError("The copy is incomplete or mixed with another one")
            ended, position = data[24] == 1, position + 1
            out.write(data[25:])
    if not ended:
        raise BackupError("The copy is incomplete or mixed with another one")


def create(database: Path, directory: Path, cipher: Fernet, keep: int) -> Path:
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    # Make room first: on a full disk, pruning only after success would never free anything.
    for old in backups(directory)[: 1 - keep or None]:
        old.unlink()
    for stale in directory.glob(".copy-*"):
        if stale.stat().st_mtime < time.time() - 3600:
            stale.unlink(missing_ok=True)
    target = directory / f"{PREFIX}{time.strftime('%Y%m%dT%H%M%SZ', time.gmtime())}{SUFFIX}"
    work = directory / f".copy-{secrets.token_hex(8)}"
    partial = work.with_suffix(".enc")
    try:
        # mode=rw: a wrong path must fail instead of creating and copying an empty database.
        uri = f"{database.resolve().as_uri()}?mode=rw"
        with (
            closing(sqlite3.connect(uri, uri=True)) as source,
            closing(sqlite3.connect(work)) as copy,
        ):
            source.backup(copy)
            # One self-contained file: the copy must not depend on a write-ahead log.
            copy.execute("PRAGMA journal_mode=DELETE")
            _check(copy)
        _encrypt(work, partial, cipher)
        partial.replace(target)
    finally:
        work.unlink(missing_ok=True)
        partial.unlink(missing_ok=True)
    return target


def restore(
    backup: Path, target: Path, cipher: Fernet, retention_days: int, erasures: Path | None = None
) -> dict:
    """Write a checked database to a path that does not exist yet.

    Erasures are applied again before anything is served: those in the copy, and those made
    later when the damaged database can still be read. Expired data and sessions are dropped.
    """
    # SQLite would replay a leftover log of the old database into the restored one.
    for suffix in ("", "-wal", "-shm", "-journal"):
        if target.with_name(target.name + suffix).exists():
            raise BackupError(f"{target.name}{suffix} already exists; choose a new path")
    partial = target.with_name(target.name + ".partial")
    try:
        _decrypt(backup, partial, cipher)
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
