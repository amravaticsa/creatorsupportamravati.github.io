-- CSA Studio cloud render orchestration (additive; isolated staging only)
ALTER TABLE studio_render_jobs ADD COLUMN manifest_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE studio_render_jobs ADD COLUMN worker_id TEXT;
ALTER TABLE studio_render_jobs ADD COLUMN output_media_id TEXT;
ALTER TABLE studio_render_jobs ADD COLUMN started_at TEXT;
ALTER TABLE studio_render_jobs ADD COLUMN finished_at TEXT;
CREATE INDEX IF NOT EXISTS idx_studio_render_queue ON studio_render_jobs(status, created_at);
INSERT OR IGNORE INTO csa_schema_migrations(migration_key,description)
VALUES('studio_0002_render_orchestration','Add durable render queue manifest, worker ownership and completion metadata');
