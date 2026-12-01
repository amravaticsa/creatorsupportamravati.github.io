-- Track in-flight part writes so completion and abort cannot race R2 part uploads.
ALTER TABLE multipart_upload_sessions
  ADD COLUMN active_parts INTEGER NOT NULL DEFAULT 0 CHECK (active_parts >= 0);
