import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { canDownloadPrivateFile } from "../index.js";

const source = await readFile(new URL("../index.js", import.meta.url), "utf8");
const start = source.indexOf('if(m==="GET"&&fileMatch){');
const end = source.indexOf("\n\n // Tender", start);
assert.ok(start >= 0 && end > start, "private file route must exist");
const route = source.slice(start, end);

test("Client can download own source files and only approved submissions", () => {
  const client = { id: "client-1", role: "client" };
  const sourceFile = { client_id: "client-1", kind: "source" };
  const pending = { client_id: "client-1", kind: "submission", qc_status: "pending" };
  const approved = { client_id: "client-1", kind: "submission", qc_status: "approved" };
  assert.equal(canDownloadPrivateFile(client, sourceFile), true);
  assert.equal(canDownloadPrivateFile(client, pending), false);
  assert.equal(canDownloadPrivateFile(client, approved), true);
  assert.equal(canDownloadPrivateFile(client, { ...approved, client_id: "client-2" }), false);
});

test("Editor requires an eligible assignment and assigned-editor scope for source files", () => {
  const editor = { id: "editor-1", role: "editor" };
  const sourceFile = { kind: "source", access_scope: "assigned_editor" };
  assert.equal(canDownloadPrivateFile(editor, sourceFile, false), false);
  assert.equal(canDownloadPrivateFile(editor, sourceFile, true), true);
  assert.equal(canDownloadPrivateFile(editor, { ...sourceFile, access_scope: "client_only" }, true), false);
});

test("Editor can download only their own submission and cannot rely on uploaded_by", () => {
  const editor = { id: "editor-1", role: "editor" };
  const own = { kind: "submission", editor_id: "editor-1", uploaded_by: "editor-1" };
  const other = { kind: "submission", editor_id: "editor-2", uploaded_by: "editor-1" };
  assert.equal(canDownloadPrivateFile(editor, own, true), true);
  assert.equal(canDownloadPrivateFile(editor, own, false), false);
  assert.equal(canDownloadPrivateFile(editor, other, true), false);
});

test("Admin access is decided only after route-level permission checks; other roles fail closed", () => {
  assert.equal(canDownloadPrivateFile({ id: "admin-1", role: "admin" }, { kind: "submission" }), true);
  assert.equal(canDownloadPrivateFile({ id: "staff-1", role: "staff" }, { kind: "source" }, true), false);
  assert.equal(canDownloadPrivateFile(null, { kind: "source" }, true), false);
});

test("route checks Global Admin permission and requires an eligible editor assignment", () => {
  assert.match(route, /globalAdminCan\(a,file\.kind==="submission"\?"content\.manage":"projects\.manage"\)/);
  assert.match(route, /SELECT id FROM assignments WHERE project_id=\? AND editor_id=\? AND status IN \('active','submitted','quality_check','revision','approved','completed'\)/);
  assert.match(route, /const allowed=canDownloadPrivateFile\(a,file,eligibleAssignment\)/);
  assert.doesNotMatch(route, /a\.id===file\.uploaded_by/);
});
