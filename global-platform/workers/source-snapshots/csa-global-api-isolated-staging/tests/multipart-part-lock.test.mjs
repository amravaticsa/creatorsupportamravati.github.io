import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../index.js", import.meta.url), "utf8");

test("same multipart part number is guarded by a unique leased reservation", () => {
  assert.match(source, /INSERT INTO multipart_upload_part_locks[\s\S]*?ON CONFLICT\(session_id,part_number\)/);
  assert.match(source, /multipart_part_in_progress/);
  assert.match(source, /lease_expires_at<=\?/);
});

test("completion and abort cannot pass while a part reservation exists", () => {
  assert.match(source, /status='aborted' WHERE id=\? AND status='open' AND active_parts=0 AND NOT EXISTS\(SELECT 1 FROM multipart_upload_part_locks/);
  assert.match(source, /status='completing' WHERE id=\? AND status='open' AND active_parts=0 AND NOT EXISTS\(SELECT 1 FROM multipart_upload_part_locks/);
});

test("part lock release is token-scoped and decrements the in-flight counter only once", () => {
  assert.match(source, /DELETE FROM multipart_upload_part_locks WHERE session_id=\? AND part_number=\? AND lease_token=\?/);
  assert.match(source, /if\(Number\(released\.meta\?\.changes\|\|0\)===1\)await env\.DB\.prepare\("UPDATE multipart_upload_sessions SET active_parts=/);
});

test("expired part locks are removed and their in-flight counters reconciled", () => {
  assert.match(source, /DELETE FROM multipart_upload_part_locks WHERE session_id=\? AND lease_expires_at<=\? RETURNING part_number/);
  assert.match(source, /active_parts=MAX\(0,active_parts-\?\)/);
});
