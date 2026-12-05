#!/usr/bin/env python3
"""Exercise multipart part-lock migration and reservation SQL with disposable SQLite."""
from pathlib import Path
import sqlite3
import sys

ROOT = Path(__file__).resolve().parents[2]
MIGRATION = ROOT / "global-platform/migrations/0041_multipart_part_locks.sql"
if not MIGRATION.is_file():
    raise SystemExit(f"FAIL missing migration: {MIGRATION}")

db = sqlite3.connect(":memory:")
db.row_factory = sqlite3.Row
db.execute("PRAGMA foreign_keys=ON")
db.executescript("""
CREATE TABLE multipart_upload_sessions (
  id TEXT PRIMARY KEY,
  uploaded_by TEXT NOT NULL,
  status TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  active_parts INTEGER NOT NULL DEFAULT 0 CHECK(active_parts >= 0)
);
INSERT INTO multipart_upload_sessions(id,uploaded_by,status,expires_at)
VALUES ('session-a','user-a','open','2099-01-01T00:00:00.000Z'),
       ('session-b','user-a','open','2099-01-01T00:00:00.000Z');
""")
db.executescript(MIGRATION.read_text(encoding="utf-8"))

reserve_sql = """INSERT INTO multipart_upload_part_locks
(session_id,part_number,lease_token,lease_expires_at)
SELECT ?,?,?,?
WHERE EXISTS(
  SELECT 1 FROM multipart_upload_sessions
  WHERE id=? AND uploaded_by=? AND status='open' AND expires_at>?
)
ON CONFLICT(session_id,part_number) DO UPDATE
SET lease_token=excluded.lease_token,lease_expires_at=excluded.lease_expires_at
WHERE multipart_upload_part_locks.lease_expires_at<=?"""

def reserve(session, part, token, now, lease):
    return db.execute(
        reserve_sql,
        (session, part, token, lease, session, "user-a", now, now),
    ).rowcount

def release(session, part, token):
    cur = db.execute(
        "DELETE FROM multipart_upload_part_locks WHERE session_id=? AND part_number=? AND lease_token=?",
        (session, part, token),
    )
    if cur.rowcount == 1:
        db.execute(
            "UPDATE multipart_upload_sessions SET active_parts=MAX(0,active_parts-1) WHERE id=?",
            (session,),
        )
    return cur.rowcount

now = "2026-12-02T00:00:00.000Z"
lease = "2026-12-02T02:00:00.000Z"
assert reserve("session-a", 1, "token-a", now, lease) == 1
db.execute("UPDATE multipart_upload_sessions SET active_parts=active_parts+1 WHERE id='session-a'")
assert reserve("session-a", 1, "token-b", now, lease) == 0, "duplicate live part reservation must be rejected"
claim = db.execute("""UPDATE multipart_upload_sessions SET status='completing'
WHERE id='session-a' AND status='open' AND active_parts=0
AND NOT EXISTS(SELECT 1 FROM multipart_upload_part_locks WHERE session_id='session-a')""")
assert claim.rowcount == 0, "completion must not pass while a part lock exists"
assert release("session-a", 1, "wrong-token") == 0, "an unrelated token must not release the lock"
assert release("session-a", 1, "token-a") == 1
assert db.execute("SELECT active_parts FROM multipart_upload_sessions WHERE id='session-a'").fetchone()[0] == 0
assert reserve("session-a", 1, "token-c", now, lease) == 1, "a completed reservation must be retryable"
release("session-a", 1, "token-c")

assert reserve("session-b", 2, "old-token", now, lease) == 1
db.execute("UPDATE multipart_upload_sessions SET active_parts=active_parts+1 WHERE id='session-b'")
db.execute("UPDATE multipart_upload_part_locks SET lease_expires_at='2026-12-01T00:00:00.000Z' WHERE session_id='session-b'")
expired = db.execute(
    "DELETE FROM multipart_upload_part_locks WHERE session_id=? AND lease_expires_at<=? RETURNING part_number",
    ("session-b", now),
).fetchall()
assert len(expired) == 1, "expired lease must be recoverable"
db.execute(
    "UPDATE multipart_upload_sessions SET active_parts=MAX(0,active_parts-?) WHERE id=?",
    (len(expired), "session-b"),
)
assert db.execute("SELECT active_parts FROM multipart_upload_sessions WHERE id='session-b'").fetchone()[0] == 0
assert reserve("session-b", 2, "new-token", now, lease) == 1, "expired reservation must be reclaimable"
assert db.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
assert not list(db.execute("PRAGMA foreign_key_check"))
print("PASS multipart part-lock migration, uniqueness, token release, completion guard, and expired-lease recovery")
db.close()
