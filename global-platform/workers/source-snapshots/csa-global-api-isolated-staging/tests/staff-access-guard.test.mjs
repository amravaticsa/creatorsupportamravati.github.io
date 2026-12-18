import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../index.js", import.meta.url), "utf8");

test("staff cannot read the global pending QC queue without department-scoped assignments", () => {
  const start = source.indexOf('if(m==="GET"&&p==="/v1/admin/submissions/pending"){');
  const end = source.indexOf("const qc=p.match(", start);
  assert.ok(start >= 0 && end > start, "pending QC route must exist");
  const route = source.slice(start, end);
  assert.ok(route.includes('user(req,env,["admin"])'), "QC queue must require admin until staff scope exists");
  assert.ok(!route.includes('"staff"'), "staff must not be included in the QC queue role gate");
});

test("staff cannot download project files or QC submissions without project/department grants", () => {
  const start = source.indexOf("const fileMatch=p.match(");
  const end = source.indexOf("\n\n // Tender", start);
  assert.ok(start >= 0 && end > start, "file download route must exist");
  const route = source.slice(start, end);
  assert.ok(route.includes('user(req,env,["client","editor","admin"])'), "file route must exclude staff");
  assert.ok(!route.includes('a.role==="staff"'), "staff must not receive blanket file authorization");
  assert.ok(route.includes("canDownloadPrivateFile(a,file,eligibleAssignment)"), "file route must delegate to the tested access policy");
});

test("Global API denies the unscoped Staff role before route-specific authorization", () => {
  assert.ok(
    source.includes('if(u.role==="staff")throw Error("Staff API access is disabled until department-scoped staff authorization is configured.");'),
    "the central authorization guard must fail closed for Staff"
  );
  assert.doesNotMatch(source, /user\(req,env,\[[^\]]*"staff"/, "no route may re-enable unscoped Staff access");
  assert.doesNotMatch(source, /a\.role==="staff"/, "no route may grant Staff a blanket data-access bypass");
});

test("editor queues cannot retain dormant SQL branches that bypass department scoping for Staff", () => {
  assert.doesNotMatch(source, /\?='staff'/, "editor queue SQL must not contain a Staff-wide department bypass");
  const verified = source.slice(source.indexOf('if(m==="GET"&&p==="/v1/admin/editors/verified"){'), source.indexOf('if(m==="GET"&&p==="/v1/admin/editors/pending"){'));
  const pending = source.slice(source.indexOf('if(m==="GET"&&p==="/v1/admin/editors/pending"){'), source.indexOf('if(m==="GET"&&p==="/v1/admin/offers/ready"){'));
  assert.match(verified, /\.bind\(a\.source_role\|\|""\,a\.source_admin_id\|\|""\)/);
  assert.match(pending, /\.bind\(a\.source_role\|\|""\,a\.source_admin_id\|\|""\)/);
});
