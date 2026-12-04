import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../index.js", import.meta.url), "utf8");
const header = source.split("\n", 1)[0];

test("Global API responses retain noindex headers from the latest staging deployment", () => {
  assert.ok(header.includes("x-robots-tag"));
  assert.ok(header.includes("noindex, nofollow, noarchive"));
  assert.ok(source.includes('ch={"x-robots-tag":"noindex, nofollow, noarchive","vary":"Origin","access-control-allow-methods":"GET,POST,PUT,PATCH,OPTIONS",'));
});

test("API request path normalization removes all trailing slashes", () => {
  assert.ok(source.includes(String.raw`p=u.pathname.replace(/\/+$/,""),m=req.method`));
  assert.ok(source.includes(String.raw`const p=new URL(req.url).pathname.replace(/\/+$/,""),m=req.method`));
});

test("Editor password changes retain the deployed complexity policy", () => {
  assert.ok(source.includes('!/[a-z]/.test(password)||!/[A-Z]/.test(password)||!/[0-9]/.test(password)||!/[^A-Za-z0-9]/.test(password)'));
});
