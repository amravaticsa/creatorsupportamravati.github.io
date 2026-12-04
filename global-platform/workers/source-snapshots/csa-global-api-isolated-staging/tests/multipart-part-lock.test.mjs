import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../index.js", import.meta.url), "utf8");

test("same multipart part number is guarded by a unique leased reservation", () => {
  assert.match(source, /INSERT INTO multipart_upload_part_locks[\s\S]*?ON CONFLICT\(session_id,part_number\)/);
  assert.match(source, /multipart_part_in_progress/);
  assert.match(source, /lease_expires_at<=\?/);
});

test("part reservation and active_parts increment are committed in one D1 batch", () => {
  const part = source.slice(source.indexOf('if(m==="PUT"&&multipartPart)'), source.indexOf('if(m==="POST"&&multipartAction)'));
  assert.match(part, /const reservation=await env\.DB\.batch\(\[/);
  assert.match(part, /INSERT INTO multipart_upload_part_locks[\s\S]*?ON CONFLICT\(session_id,part_number\)/);
  assert.match(part, /UPDATE multipart_upload_sessions SET active_parts=active_parts\+1[\s\S]*?EXISTS\(SELECT 1 FROM multipart_upload_part_locks/);
});

test("completion and abort cannot pass while a part reservation exists", () => {
  assert.match(source, /status='aborted' WHERE id=\? AND status='open' AND active_parts=0 AND NOT EXISTS\(SELECT 1 FROM multipart_upload_part_locks/);
  assert.match(source, /status='completing' WHERE id=\? AND status='open' AND active_parts=0 AND NOT EXISTS\(SELECT 1 FROM multipart_upload_part_locks/);
});

test("part lock release and active counter decrement are token-scoped in one D1 batch", () => {
  const part = source.slice(source.indexOf('if(m==="PUT"&&multipartPart)'), source.indexOf('if(m==="POST"&&multipartAction)'));
  assert.match(part, /UPDATE multipart_upload_sessions SET active_parts=CASE WHEN active_parts>0 THEN active_parts-1 ELSE 0 END WHERE id=\? AND EXISTS/);
  assert.match(part, /DELETE FROM multipart_upload_part_locks WHERE session_id=\? AND part_number=\? AND lease_token=\?/);
});

test("expired-lock cleanup decrements active_parts and deletes locks in one D1 batch", () => {
  const helper = source.slice(source.indexOf("async function clearExpiredMultipartPartLocks"), source.indexOf("async function user"));
  assert.match(helper, /env\.DB\.batch\(\[/);
  assert.match(helper, /UPDATE multipart_upload_sessions SET active_parts=MAX\(0,active_parts-\(SELECT COUNT\(\*\) FROM multipart_upload_part_locks/);
  assert.match(helper, /DELETE FROM multipart_upload_part_locks WHERE session_id=\? AND lease_expires_at<=\?/);
});

test("expired-session cleanup cannot abort while live part locks or active counters remain", () => {
  const start = source.indexOf("async function cleanupExpiredMultipartUploads");
  const end = source.indexOf("async function cleanupExpiredEditorSessions", start);
  const cleanup = source.slice(start, end);
  assert.match(cleanup, /await clearExpiredMultipartPartLocks\(env,session\.id,now\)/);
  assert.match(cleanup, /SET status='aborted',active_parts=0 WHERE id=\? AND status='open' AND expires_at<=\? AND active_parts=0 AND NOT EXISTS\(SELECT 1 FROM multipart_upload_part_locks WHERE session_id=\?\)/);
  assert.match(cleanup, /deferred\+\+/);
  assert.match(cleanup, /deferred,failed/);
});

test("scheduled cleanup reports deferred live multipart sessions as partial, not success", () => {
  assert.match(source, /status=result\.failed\|\|result\.deferred\?"partial":"success"/);
});

test("submission completion requires all three metadata state transitions to succeed", () => {
  const start = source.indexOf('if(m==="POST"&&multipartAction)');
  const end = source.indexOf('if(m==="PUT"&&p.startsWith("/v1/projects/")', start);
  const completion = source.slice(start, end);
  assert.match(completion, /const results=await env\.DB\.batch\(\[/);
  assert.match(completion, /results\?\.\[0\]\?\.meta\?\.changes\|\|0\)!==1\|\|Number\(results\?\.\[1\]\?\.meta\?\.changes\|\|0\)!==1\|\|Number\(results\?\.\[2\]\?\.meta\?\.changes\|\|0\)!==1/);
  assert.match(completion, /multipart_assignment_state_changed/);
  assert.match(completion, /UPDATE multipart_upload_sessions SET status='completed'[^]*?status='completing'/);
});
