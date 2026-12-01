import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const api = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const portal = readFileSync(new URL("../../assets/portal.js", import.meta.url), "utf8");

const start = api.indexOf("// Resumable R2 multipart uploads");
const end = api.indexOf('if(m==="PUT"&&p.startsWith("/v1/projects/")&&p.endsWith("/files"))', start);
const multipart = api.slice(start, end);

test("Multipart session creation enforces roles, purpose, file-size and MIME allowlist", () => {
  assert.match(multipart, /user\(req,env,\["client","editor"\]\)/);
  assert.match(multipart, /\["project_file","submission"\]/);
  assert.match(multipart, /total<=90\*1024\*1024\|\|total>maxSize/);
  assert.match(multipart, /maxSize=5\*1024\*1024\*1024/);
  assert.match(multipart, /if\(a\.role!=="editor"\)return bad\("Only assigned editors can submit deliverables\."/);
  assert.match(multipart, /createMultipartUpload\(key/);
});

test("Every multipart read, part, and finish operation is bound to the authenticated uploader", () => {
  assert.equal((multipart.match(/session\.uploaded_by!==a\.id/g)||[]).length, 3);
  assert.match(multipart, /SELECT id,purpose,original_filename,total_size_bytes,part_size_bytes,expected_parts,status,expires_at,uploaded_by FROM multipart_upload_sessions/);
  assert.match(multipart, /session\.status!=="open"\|\|new Date\(session\.expires_at\)\.getTime\(\)<Date\.now\(\)/);
});

test("Part uploads validate sequence bounds, exact chunk bytes and store SHA-256", () => {
  assert.match(multipart, /partNumber<1\|\|partNumber>session\.expected_parts/);
  assert.match(multipart, /actual!==expected/);
  assert.match(multipart, /crypto\.subtle\.digest\("SHA-256",data\)/);
  assert.match(multipart, /sha256\) VALUES\(\?,\?,\?,\?,\?\)/);
});

test("Completion requires all ordered parts and exact aggregate bytes, then atomically claims completion", () => {
  assert.match(multipart, /parts\.length!==session\.expected_parts/);
  assert.match(multipart, /Number\(x\.part_number\)!==i\+1/);
  assert.match(multipart, /parts\.reduce\(\(n,x\)=>n\+Number\(x\.size_bytes\),0\)!==session\.total_size_bytes/);
  assert.match(multipart, /UPDATE multipart_upload_sessions SET status='completing' WHERE id=\? AND status='open'/);
  assert.match(multipart, /if\(!claimed\.meta\?\.changes\)return bad/);
});

test("Completed R2 object is independently checked for existence and exact size before metadata finalization", () => {
  assert.match(multipart, /storedObject=await env\.MEDIA\.head\(session\.r2_object_key\)/);
  assert.match(multipart, /!storedObject\|\|Number\(storedObject\.size\)!==Number\(session\.total_size_bytes\)/);
  assert.match(multipart, /multipart_storage_size_mismatch/);
  assert.match(multipart, /multipart_storage_verification_unknown/);
});

test("Client and editor uploads re-check project ownership or active assignment at completion", () => {
  assert.match(multipart, /project\.client_id!==a\.id/);
  assert.match(multipart, /SELECT id FROM assignments WHERE project_id=\? AND editor_id=\? AND status IN \('active','submitted','quality_check','revision'\)/);
  assert.match(multipart, /SELECT id FROM assignments WHERE id=\? AND editor_id=\? AND status IN \('active','revision'\)/);
});

test("Browser resumes only matching file content, retries transient part failures, and preserves failed sessions", () => {
  assert.match(portal, /localStorage\.getItem\(resumeKey\)/);
  assert.match(portal, /crypto\.subtle\.digest\("SHA-256",await file\.slice\(from,to\)\.arrayBuffer\(\)\)/);
  assert.match(portal, /attempt<=3/);
  assert.match(portal, /requestError\.retryable=r\.status===408/);
  assert.match(portal, /Upload session is saved; select the same file again to resume/);
  assert.match(portal, /localStorage\.removeItem\(resumeKey\)/);
});

 
test("File downloads require current project ownership or assignment; uploader identity alone never grants access", () => {
  const start = api.indexOf("const fileMatch=p.match");
  const end = api.indexOf("// Tender, editor bidding", start);
  const route = api.slice(start, end);
  assert.doesNotMatch(route, /a\.id===file\.uploaded_by/);
  assert.match(route, /if\(a\.role===\"client\"\)allowed=a\.id===file\.client_id/);
  assert.match(route, /allowed=!!assignment&&\(file\.kind===\"submission\"\?file\.editor_id===a\.id:file\.access_scope===\"assigned_editor\"\)/);
  assert.match(route, /file\.qc_status===\"approved\"/);
});


test("Assigned editors only see project-file metadata explicitly shared with editors", () => {
  const start = api.indexOf("const projectFiles=p.match");
  const end = api.indexOf('if(m==="GET"&&p.startsWith("/v1/client/projects/")', start);
  assert.ok(start >= 0 && end > start, "Project file listing route must exist");
  const route = api.slice(start, end);
  assert.match(route, /a\.role==="editor"[\s\S]*?access_scope='assigned_editor'/);
  assert.match(route, /:await env\.DB\.prepare\("SELECT id,original_filename,mime_type,size_bytes,created_at FROM project_files WHERE project_id=\? ORDER BY created_at ASC"\)/);
});


test("Direct project uploads clean orphaned R2 objects when metadata insertion fails", () => {
  const start = api.indexOf('if(m==="PUT"&&p.startsWith("/v1/projects/")');
  const end = api.indexOf("const projectFiles=p.match", start);
  const route = api.slice(start, end);
  assert.match(route, /INSERT INTO project_files[\s\S]*?catch\(error\)[\s\S]*?SELECT id FROM project_files WHERE id=\?[\s\S]*?MEDIA\.delete\(key\)/);
});

test("Direct editor submissions reconcile uncertain D1 batch outcomes before cleaning stored media", () => {
  const start = api.indexOf('if(m==="PUT"&&p.startsWith("/v1/assignments/")');
  const end = api.indexOf('if(m==="GET"&&p==="/v1/admin/submissions/pending")', start);
  const route = api.slice(start, end);
  assert.match(route, /catch\(error\)[\s\S]*?SELECT id FROM work_submissions WHERE id=\?[\s\S]*?if\(!persisted\)[\s\S]*?MEDIA\.delete\(key\)/);
  assert.match(route, /submission_already_in_review/);
});


test("Multipart finalization revalidates project ownership or editor assignment in the metadata insert", () => {
  assert.match(multipart, /INSERT INTO project_files[\s\S]*?FROM projects p WHERE p\.id=\? AND \(\(\?='client' AND p\.client_id=\?\) OR \(\?='editor' AND EXISTS/);
  assert.match(multipart, /if\(Number\(saved\.meta\?\.changes\|\|0\)!==1\)throw new Error\("multipart_project_access_changed"\)/);
});

test("Multipart submissions atomically recheck active assignment and allocate the next version in the insert", () => {
  assert.match(multipart, /INSERT INTO work_submissions[\s\S]*?COALESCE\(\(SELECT MAX\(s\.version_number\)\+1 FROM work_submissions s WHERE s\.assignment_id=x\.id\),1\)[\s\S]*?FROM assignments x WHERE x\.id=\? AND x\.editor_id=\? AND x\.status IN \('active','revision'\)/);
  assert.match(multipart, /UPDATE assignments SET status='submitted' WHERE id=\? AND editor_id=\? AND status IN \('active','revision'\) AND EXISTS/);
  assert.match(multipart, /if\(Number\(results\?\.\[0\]\?\.meta\?\.changes\|\|0\)!==1\)throw new Error\("multipart_assignment_state_changed"\)/);
  assert.match(multipart, /UPDATE multipart_upload_sessions SET status='completed'.*WHERE id=\? AND status='completing'/);
});


test("Multipart part uploads reserve an active slot and release it after storage and metadata work", () => {
  assert.match(multipart, /SET active_parts=active_parts\+1 WHERE id=\? AND uploaded_by=\? AND status='open' AND expires_at>\?/);
  assert.match(multipart, /multipart_not_accepting_parts/);
  assert.match(multipart, /finally\{[\s\S]*?active_parts=CASE WHEN active_parts>0 THEN active_parts-1 ELSE 0 END/);
});

test("Multipart completion and abort cannot race active part uploads", () => {
  assert.match(multipart, /status='completing' WHERE id=\? AND status='open' AND active_parts=0/);
  assert.match(multipart, /multipart_parts_in_progress/);
  assert.match(multipart, /status='aborted' WHERE id=\? AND status='open' AND active_parts=0/);
  assert.match(multipart, /multipart_abort_unknown/);
});

test("Expired multipart cleanup claims the session before aborting storage", () => {
  assert.match(api, /SET status='aborted' WHERE id=\? AND status='open' AND expires_at<=\?/);
  assert.match(api, /SET status='unknown' WHERE id=\? AND status='aborted'/);
});
