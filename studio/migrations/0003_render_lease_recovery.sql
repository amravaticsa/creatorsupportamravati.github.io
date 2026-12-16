-- CSA Studio render lease and bounded retry recovery (isolated staging only)
ALTER TABLE studio_render_jobs ADD COLUMN attempt_count INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_studio_render_lease
  ON studio_render_jobs(status, updated_at, attempt_count);
INSERT OR IGNORE INTO csa_schema_migrations(migration_key,description)
VALUES('studio_0003_render_lease_recovery','Add bounded render attempts and stale worker lease recovery');
