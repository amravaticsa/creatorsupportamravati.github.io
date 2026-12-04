import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../index.js", import.meta.url), "utf8");
const start = source.indexOf('if(m==="GET"&&fileMatch){');
const end = source.indexOf("\n\n // Tender", start);
assert.ok(start >= 0 && end > start, "private file route must exist");
const route = source.slice(start, end);

test("clients can download only their own QC-approved submissions", () => {
  assert.match(route, /if\(a\.role==="client"\)allowed=a\.id===file\.client_id&&\(file\.kind!=="submission"\|\|file\.qc_status==="approved"\)/);
  assert.doesNotMatch(route, /allowed=allowed&&file\.qc_status/);
});

test("editors must retain an eligible assignment to access project files", () => {
  assert.match(route, /SELECT id FROM assignments WHERE project_id=\? AND editor_id=\? AND status IN \('active','submitted','quality_check','revision','approved','completed'\)/);
  assert.match(route, /allowed=!!assignment&&\(file\.kind==="submission"\?file\.editor_id===a\.id:file\.access_scope==="assigned_editor"\)/);
  assert.doesNotMatch(route, /a\.id===file\.uploaded_by/);
});

test("editors cannot download another editor's submission in the same project", () => {
  assert.match(route, /file\.kind==="submission"\?file\.editor_id===a\.id/);
});

test("Admin permission and Client QC approval protections remain explicit", () => {
  assert.match(route, /let allowed=a\.role==="admin"/);
  assert.match(route, /if\(!allowed\)return bad\("You do not have permission to access this file\.",403\)/);
});
