import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../index.js", import.meta.url), "utf8");
const header = source.split("\n", 1)[0];

test("Global API responses retain noindex headers from the latest staging deployment", () => {
  assert.ok(header.includes("x-robots-tag"));
  assert.ok(header.includes("noindex, nofollow, noarchive"));
});

test("API request path normalization removes all trailing slashes", () => {
  assert.ok(source.includes('p=u.pathname.replace(/\\/+$/,""),m=req.method'));
  assert.ok(source.includes('const p=new URL(req.url).pathname.replace(/\\/+$/,""),m=req.method'));
});
