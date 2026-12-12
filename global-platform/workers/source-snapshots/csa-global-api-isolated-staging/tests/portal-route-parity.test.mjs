import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const api = await readFile(new URL("../index.js", import.meta.url), "utf8");

test("client deliverables are owner-scoped and include a server-derived revision policy", () => {
  const start = api.indexOf("const deliver=p.match(");
  const end = api.indexOf("const clientReview=p.match(", start);
  assert.ok(start >= 0 && end > start, "client deliverables route must exist");
  const route = api.slice(start, end);
  for (const required of ['user(req,env,["client"])','client_id=?',"s.qc_status='approved'","revision_policy","revisions_included"]) {
    assert.ok(route.includes(required), "missing client deliverable guard: " + required);
  }
  for (const required of ["f.file_role='final'","f.upload_state='complete'","f.review_status='approved'","o.is_draft=0","o.order_status='Final delivery'","customMetadata?.orderCode",'customMetadata?.role!=="final"',"legacy_final_files","NOT EXISTS(SELECT 1 FROM project_files WHERE r2_object_key=?)","WHERE EXISTS(SELECT 1 FROM legacy_video_order_claims"]) {
    assert.ok(route.includes(required), "missing legacy final-delivery safety gate: " + required);
  }
  assert.ok(api.includes('file.r2_object_key.startsWith("legacyvideo/")'));
  assert.ok(api.includes('env.LEGACY_VIDEO_BUCKET?.get(file.r2_object_key.slice("legacyvideo/".length))'));
});

test("client approve and revision aliases reuse guarded review lifecycle", () => {
  const start = api.indexOf("const clientReview=p.match(");
  const end = api.indexOf('if(m==="GET"&&p==="/v1/editor/payouts"){', start);
  assert.ok(start >= 0 && end > start, "client review route must exist");
  const route = api.slice(start, end);
  for (const required of ['(review|approve|revisions)','action==="approve"','action==="revisions"',"accepted client quotation is required","client_balance_due","client_refund_hold","payout_amount_mismatch","revision_limit_reached","requestedSubmissionId"]) {
    assert.ok(route.includes(required), "missing client review safety check: " + required);
  }
});

test("editor submission history is restricted to the assigned editor", () => {
  const start = api.indexOf('if(m==="GET"&&p.startsWith("/v1/editor/assignments/")&&p.endsWith("/submissions")){');
  const end = api.indexOf('if(m==="GET"&&p==="/v1/editor/assignments"){', start);
  assert.ok(start >= 0 && end > start, "editor assignment history route must exist");
  const route = api.slice(start, end);
  for (const required of ['user(req,env,["editor"])',"editor_id=?","Assignment not found for this editor"]) {
    assert.ok(route.includes(required), "missing editor ownership guard: " + required);
  }
});


test("client and admin refund detail routes enforce ownership and finance-read permission", () => {
  const clientStart = api.indexOf("const clientRefundDetail=p.match(");
  const clientEnd = api.indexOf('if(m==="GET"&&p==="/v1/client/refunds")', clientStart);
  assert.ok(clientStart >= 0 && clientEnd > clientStart, "client refund detail route must exist");
  const clientRoute = api.slice(clientStart, clientEnd);
  assert.ok(clientRoute.includes('user(req,env,["client"])'));
  assert.ok(clientRoute.includes("client_id=?"));
  assert.ok(api.includes('if(m==="GET"&&/^\\/v1\\/client\\/refunds\\/[\\w-]+$/.test(p))return null;'));

  const adminStart = api.indexOf("const adminClientRefundDetail=p.match(");
  const adminEnd = api.indexOf('if(m==="GET"&&p==="/v1/admin/client-refunds")', adminStart);
  assert.ok(adminStart >= 0 && adminEnd > adminStart, "admin refund detail route must exist");
  const adminRoute = api.slice(adminStart, adminEnd);
  assert.ok(adminRoute.includes('user(req,env,["admin"])'));
  assert.ok(adminRoute.includes("JOIN users u ON u.id=r.client_id"));
  assert.ok(api.includes('if(m==="GET"&&/^\\/v1\\/admin\\/client-refunds\\/[\\w-]+$/.test(p))return "finance.read";'));
});

test("editor payout approval requires finance permission and mark-paid fails closed without ledger settlement", () => {
  const start = api.indexOf("const payoutAction=p.match(");
  const end = api.indexOf('if(m==="GET"&&p==="/v1/admin/finance/refund-dashboard")', start);
  assert.ok(start >= 0 && end > start, "editor payout action route must exist");
  const route = api.slice(start, end);
  assert.ok(route.includes('user(req,env,["admin"])'));
  assert.ok(route.includes("status='pending_approval'"));
  assert.ok(route.includes("status='approved'"));
  assert.ok(route.includes("legacy_payout_settlement_disabled"));
  assert.ok(route.includes("does not create and verify the matching payment ledger record"));
  assert.ok(route.includes("transfer_initiated:false"));
  assert.ok(api.includes('if(m==="POST"&&/^\\/v1\\/admin\\/finance\\/editor-payouts\\/[\\w-]+\\/(approve|mark-paid)$/.test(p))return "finance.payouts";'));
});


const legacyApi = await readFile(new URL("../../../../api/src/index.js", import.meta.url), "utf8");

function publicRouteInventory(source) {
  const routes = new Set();
  for (const match of source.matchAll(/if\(m==="(GET|POST|PUT|PATCH|DELETE)"&&p==="([^"]+)"/g)) {
    const route = match[2];
    if (route === "/health" || route.startsWith("/v1/")) routes.add(match[1] + " " + route);
  }
  for (const match of source.matchAll(/const\s+(\w+)\s*=\s*p\.match\((\/[^;]+?)\);/g)) {
    const variable = match[1], pattern = match[2];
    const branch = source.indexOf("&&" + variable + ")", match.index);
    if (branch < 0) continue;
    const prefix = source.slice(Math.max(0, branch - 80), branch);
    const method = prefix.match(/if\(m==="(GET|POST|PUT|PATCH|DELETE)"/);
    if (method && pattern.includes("/v1/")) routes.add(method[1] + " " + pattern);
  }
  return routes;
}

test("isolated Global API contains every legacy public route/method", () => {
  const legacyRoutes = publicRouteInventory(legacyApi);
  const isolatedRoutes = publicRouteInventory(api);
  const missing = [...legacyRoutes].filter(route => !isolatedRoutes.has(route)).sort();
  assert.deepEqual(missing, [], "isolated API is missing legacy public routes");
});


test("isolated Worker verifies completed R2 object size before metadata finalization", () => {
  const start = api.indexOf("let object;", api.indexOf("Resumable R2 multipart uploads"));
  const end = api.indexOf('if(m==="PUT"&&p.startsWith("/v1/projects/")', start);
  const route = api.slice(start, end);
  assert.match(route, /storedObject=await env\.MEDIA\.head\(session\.r2_object_key\)/);
  assert.match(route, /Number\(storedObject\.size\)!==Number\(session\.total_size_bytes\)/);
  assert.match(route, /multipart_storage_verification_unknown/);
});

test("isolated Worker revalidates project/editor authorization in the final metadata write", () => {
  const start = api.indexOf("let object;", api.indexOf("Resumable R2 multipart uploads"));
  const end = api.indexOf('if(m==="PUT"&&p.startsWith("/v1/projects/")', start);
  const route = api.slice(start, end);
  assert.match(route, /INSERT INTO project_files[\s\S]*?FROM projects p WHERE p\.id=\? AND \(\(\?='client' AND p\.client_id=\?\) OR \(\?='editor' AND EXISTS/);
  assert.match(route, /INSERT INTO work_submissions[\s\S]*?COALESCE\(\(SELECT MAX\(s\.version_number\)\+1 FROM work_submissions s WHERE s\.assignment_id=x\.id\),1\)[\s\S]*?FROM assignments x WHERE x\.id=\? AND x\.editor_id=\? AND x\.status IN \('active','revision'\)/);
  assert.match(route, /multipart_assignment_state_changed/);
  assert.match(route, /WHERE id=\? AND status='completing'/);
});


test("isolated Worker serializes multipart part uploads against completion and abort", () => {
  const start = api.indexOf("if(m===\"PUT\"&&multipartPart)");
  const end = api.indexOf("if(m===\"POST\"&&multipartAction)", start);
  const route = api.slice(start, end);
  assert.match(route, /SET active_parts=active_parts\+1 WHERE id=\? AND uploaded_by=\? AND status='open' AND expires_at>\?/);
  assert.match(route, /finally\{[\s\S]*?active_parts=CASE WHEN active_parts>0 THEN active_parts-1 ELSE 0 END/);
  const actionStart = end;
  const actionEnd = api.indexOf('if(m==="PUT"&&p.startsWith("/v1/projects/")', actionStart);
  const actions = api.slice(actionStart, actionEnd);
  assert.match(actions, /status='completing' WHERE id=\? AND status='open' AND active_parts=0/);
  assert.match(actions, /status='aborted' WHERE id=\? AND status='open' AND active_parts=0/);
});

test("isolated Worker defers expired multipart cleanup while live part reservations remain", () => {
  assert.match(api, /await clearExpiredMultipartPartLocks\(env,session\.id,now\)/);
  assert.match(api, /SET status='aborted',active_parts=0 WHERE id=\? AND status='open' AND expires_at<=\? AND active_parts=0 AND NOT EXISTS\(SELECT 1 FROM multipart_upload_part_locks WHERE session_id=\?\)/);
  assert.match(api, /deferred\+\+/);
  assert.match(api, /multipart_cleanup_abort_failed/);
});

test("QC decisions use conditional state transitions and require all workflow rows to update", () => {
  const start = api.indexOf("const qc=p.match(");
  const end = api.indexOf('if(m==="GET"&&p==="/v1/admin/deposits/refunds/eligible")', start);
  assert.ok(start >= 0 && end > start, "QC review route must exist");
  const route = api.slice(start, end);
  assert.match(route, /WHERE id=\? AND qc_status='pending' AND EXISTS\(SELECT 1 FROM assignments/);
  assert.match(route, /WHERE id=\? AND status='submitted' AND EXISTS\(SELECT 1 FROM work_submissions/);
  assert.match(route, /p\.status IN \('quality_check','assigned','in_progress','revision'\)/);
  assert.match(route, /s\.qc_status=\? AND x\.status=\?/);
  assert.match(route, /const results=await env\.DB\.batch\(\[/);
  assert.match(route, /results\?\.\[0\]\?\.meta\?\.changes\|\|0\)!==1\|\|Number\(results\?\.\[1\]\?\.meta\?\.changes\|\|0\)!==1\|\|Number\(results\?\.\[2\]\?\.meta\?\.changes\|\|0\)!==1/);
  assert.match(route, /qc_review_conflict/);
});

test("client revision requests are conditionally linked to the current review state", () => {
  const start = api.indexOf("const clientReview=p.match(");
  const end = api.indexOf('if(m==="GET"&&p==="/v1/editor/payouts")', start);
  assert.ok(start >= 0 && end > start, "client review route must exist");
  const route = api.slice(start, end);
  assert.match(route, /INSERT INTO client_revision_requests\([^]*?SELECT \?,\?[^]*?status='client_review'/);
  assert.match(route, /UPDATE work_submissions SET qc_status='changes_requested' WHERE id=\? AND qc_status='approved' AND EXISTS/);
  assert.match(route, /UPDATE assignments SET status='revision' WHERE id=\? AND status='approved' AND EXISTS/);
  assert.match(route, /UPDATE projects SET status='revision'[^]*?WHERE id=\? AND status='client_review' AND EXISTS/);
  assert.match(route, /results\.some\(\(r\)=>Number\(r\?\.meta\?\.changes\|\|0\)!==1\)/);
  assert.match(route, /client_revision_conflict/);
});

test("client approval gates assignment completion and payout creation on project completion", () => {
  const start = api.indexOf("const clientReview=p.match(");
  const end = api.indexOf('if(m==="GET"&&p==="/v1/editor/payouts")', start);
  const route = api.slice(start, end);
  assert.match(route, /UPDATE projects SET status='completed'[^]*?status='client_review'/);
  assert.match(route, /UPDATE assignments SET status='completed'[^]*?EXISTS\(SELECT 1 FROM projects WHERE id=\? AND status='completed'\)/);
  assert.match(route, /INSERT OR IGNORE INTO editor_payouts[^]*?SELECT \?,\?[^]*?status='completed'/);
  assert.match(route, /approvalResults\?\.\[0\]\?\.meta\?\.changes\|\|0\)!==1\|\|Number\(approvalResults\?\.\[1\]\?\.meta\?\.changes\|\|0\)!==1/);
  assert.match(route, /client_approval_conflict/);
  assert.match(route, /SELECT id,project_id,editor_id,status,amount_minor,currency FROM editor_payouts WHERE offer_id=\?/);
  assert.match(route, /payout_record_mismatch/);
  assert.match(route, /payout\.project_id!==project\.id\|\|payout\.editor_id!==latest\.editor_id/);
  assert.match(route, /Number\(payout\.amount_minor\)!==Number\(latest\.proposed_fee_minor\)/);
});

test("new editor project-source uploads are frozen outside active or revision assignments", () => {
  const create = api.indexOf('if(m==="POST"&&p==="/v1/uploads/multipart")');
  const complete = api.indexOf('if(m==="POST"&&multipartAction)');
  const direct = api.indexOf('if(m==="PUT"&&p.startsWith("/v1/projects/")&&p.endsWith("/files"))');
  assert.ok(create >= 0 && complete > create && direct > complete, "project file upload routes must exist");
  const createRoute = api.slice(create, complete);
  const directRoute = api.slice(direct, api.indexOf("const projectFiles=p.match(", direct));
  assert.match(createRoute, /assignments WHERE project_id=\? AND editor_id=\? AND status IN \('active','revision'\)/);
  assert.match(createRoute, /assignmentId=assignment\.id/);
  assert.match(directRoute, /assignments WHERE project_id=\? AND editor_id=\? AND status IN \('active','revision'\)/);
  assert.ok(directRoute.includes("INSERT INTO project_files") && directRoute.includes("SELECT ?,p.id"));
  assert.ok(directRoute.includes("x.id=? AND x.project_id=p.id AND x.editor_id=? AND x.status IN ('active','revision')"));
  assert.ok(directRoute.includes("saved.meta?.changes"));
  assert.ok(directRoute.includes("env.MEDIA.delete(key)"));
  assert.match(directRoute, /catch\(error\)\{[\s\S]*?env\.MEDIA\.delete\(key\)/);
  assert.ok(directRoute.includes("project_upload_orphan_cleanup_failed"), "metadata write failures must attempt R2 cleanup and log cleanup failures");
  const completeRoute = api.slice(complete, direct);
  assert.match(completeRoute, /assignments WHERE id=\? AND project_id=\? AND editor_id=\? AND status IN \('active','submitted','quality_check','revision','approved','completed'\)/);
  assert.match(completeRoute, /x\.id=\? AND x\.project_id=p\.id AND x\.editor_id=\? AND x\.status IN \('active','submitted','quality_check','revision','approved','completed'\)/);
  assert.match(completeRoute, /session\.assignment_id/);
  const partStart = api.indexOf('if(m==="PUT"&&multipartPart)');
  const partRoute = api.slice(partStart, complete);
  assert.ok(partRoute.includes("projects WHERE id=? AND client_id=?"));
  assert.ok(partRoute.includes("assignments WHERE id=? AND project_id=? AND editor_id=? AND status IN ('active','submitted','quality_check','revision','approved','completed')"));
  assert.ok(partRoute.includes("assignments WHERE id=? AND editor_id=? AND status IN ('active','revision')"));
});


test("direct editor submissions enforce streamed size, assignment state and cleanup on finalization conflicts", () => {
  const start = api.indexOf('if(m==="PUT"&&p.startsWith("/v1/assignments/")&&p.endsWith("/submissions")){');
  const end = api.indexOf('if(m==="GET"&&p==="/v1/admin/submissions/pending")', start);
  assert.ok(start >= 0 && end > start, "direct editor submission route must exist");
  const route = api.slice(start, end);
  assert.ok(route.includes("actualSize+=chunk.byteLength"));
  assert.ok(route.includes("actualSize>90*1024*1024"));
  assert.ok(route.includes("if(actualSize!==size)"));
  assert.ok(route.includes("p.status IN ('assigned','in_progress','revision')"));
  assert.ok(route.includes("INSERT INTO work_submissions") && route.includes("SELECT ?,a.id"));
  assert.ok(route.includes("a.status IN ('active','revision')"));
  assert.ok(route.includes("UPDATE assignments SET status='submitted'") && route.includes("EXISTS(SELECT 1 FROM work_submissions"));
  assert.ok(route.includes("UPDATE projects SET status='quality_check'") && route.includes("x.status='submitted'"));
  assert.ok(route.includes("submission_workflow_state_changed"));
  assert.ok(route.includes("DELETE FROM work_submissions WHERE id=?"));
  assert.ok(route.includes("env.MEDIA.delete(key)"));
  assert.match(route, /catch\(error\)\{[\s\S]*?env\.MEDIA\.delete\(key\)/);
  assert.ok(route.includes("submission_upload_cleanup_failed"));
});

test("multipart submission cannot move a project into QC unless its assignment reached submitted", () => {
  const start = api.indexOf('if(m==="POST"&&multipartAction)');
  const end = api.indexOf('if(m==="PUT"&&p.startsWith("/v1/projects/")', start);
  const completion = api.slice(start, end);
  assert.ok(completion.includes("UPDATE assignments SET status='submitted'"));
  assert.ok(completion.includes("status IN ('active','revision')"));
  assert.ok(completion.includes("UPDATE projects SET status='quality_check'"));
  assert.ok(completion.includes("x.project_id=projects.id AND x.status='submitted'"));
  assert.ok(completion.includes("s.id=? AND s.assignment_id=? AND x.project_id=projects.id"));
  assert.ok(completion.includes("status IN ('assigned','in_progress','revision')"));
  assert.ok(completion.includes("p.id=x.project_id AND p.status IN ('assigned','in_progress','revision')"));
});
