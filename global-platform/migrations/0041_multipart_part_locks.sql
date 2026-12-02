-- Serialize writes to the same R2 multipart part number and recover abandoned reservations.
CREATE TABLE IF NOT EXISTS multipart_upload_part_locks (
  session_id TEXT NOT NULL REFERENCES multipart_upload_sessions(id) ON DELETE CASCADE,
  part_number INTEGER NOT NULL CHECK (part_number > 0),
  lease_token TEXT NOT NULL UNIQUE,
  lease_expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(session_id,part_number)
);
CREATE INDEX IF NOT EXISTS idx_multipart_part_locks_expiry
  ON multipart_upload_part_locks(lease_expires_at);
