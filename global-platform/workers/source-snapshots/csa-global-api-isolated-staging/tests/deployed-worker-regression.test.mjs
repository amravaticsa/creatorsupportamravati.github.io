import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../index.js", import.meta.url), "utf8");

test("Global API responses retain noindex headers from the latest staging deployment", () => {
  assert.match(source.split("\\n", 1)[0], /x-robots-tag/);
  assert.match(source.split("\\n", 1)[0], /noindex, nofollow, noarchive/);
});

test("API request path normalization removes all trailing slashes", () => {
  assert.match(source, /async function handle\\(req,env\\)\\{\\s*const u=new URL\\(req.url\\),p=u.pathname.replace\\(\\/\\\\\\+\\$\\/,["']{1}["']{1}\\)\\,m=req.method/);
  assert.match(source, /function adminPermissionFor\\(req\\)\\{\\s*const p=new URL\\(req.url\\).pathname.replace\\(\\/\\\\\\+\\$\\/,["']{1}["']{1}\\),m=req.method/);
});
