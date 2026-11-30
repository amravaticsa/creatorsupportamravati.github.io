-- CSA Studio Professional: additive staging schema
-- Target: csa-global-platform-isolated-staging
CREATE TABLE IF NOT EXISTS studio_projects (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Untitled project',
  aspect_ratio TEXT NOT NULL DEFAULT '16:9' CHECK(aspect_ratio IN ('16:9','9:16','1:1','4:5')),
  width INTEGER NOT NULL DEFAULT 1920 CHECK(width BETWEEN 1 AND 7680),
  height INTEGER NOT NULL DEFAULT 1080 CHECK(height BETWEEN 1 AND 4320),
  frame_rate REAL NOT NULL DEFAULT 30 CHECK(frame_rate BETWEEN 1 AND 120),
  edit_state_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_studio_projects_owner_updated ON studio_projects(owner_user_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS studio_media (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES studio_projects(id) ON DELETE CASCADE,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK(size_bytes >= 0),
  duration_seconds REAL NOT NULL DEFAULT 0,
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  upload_status TEXT NOT NULL DEFAULT 'uploading' CHECK(upload_status IN ('uploading','ready','failed','deleted')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_studio_media_project ON studio_media(project_id, created_at);
CREATE TABLE IF NOT EXISTS studio_upload_sessions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES studio_projects(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL UNIQUE REFERENCES studio_media(id) ON DELETE CASCADE,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL,
  r2_upload_id TEXT NOT NULL,
  part_size_bytes INTEGER NOT NULL CHECK(part_size_bytes >= 5242880),
  status TEXT NOT NULL DEFAULT 'uploading' CHECK(status IN ('uploading','completed','aborted','expired')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_studio_upload_owner_status ON studio_upload_sessions(owner_user_id,status);
CREATE TABLE IF NOT EXISTS studio_upload_parts (
  upload_session_id TEXT NOT NULL REFERENCES studio_upload_sessions(id) ON DELETE CASCADE,
  part_number INTEGER NOT NULL CHECK(part_number BETWEEN 1 AND 10000),
  etag TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(upload_session_id,part_number)
);
CREATE TABLE IF NOT EXISTS studio_render_jobs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES studio_projects(id) ON DELETE CASCADE,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  preset TEXT NOT NULL CHECK(preset IN ('1080p','4k','vertical','square')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','processing','completed','failed','cancelled')),
  output_object_key TEXT,
  progress_percent INTEGER NOT NULL DEFAULT 0 CHECK(progress_percent BETWEEN 0 AND 100),
  error_code TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_studio_render_owner ON studio_render_jobs(owner_user_id,created_at DESC);
INSERT OR IGNORE INTO csa_schema_migrations(migration_key,description)
VALUES('studio_0001_professional_editor','Add CSA Studio projects, media, multipart uploads and render job metadata');
