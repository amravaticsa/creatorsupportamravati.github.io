"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const worker = readFileSync(join(__dirname, "../studio/api/worker.js"), "utf8");

test("CSA Studio accepts the same opaque editor session issued by Global API", () => {
  assert.match(worker, /csa-editor-session-v1/);
  assert.match(worker, /FROM editor_sessions s JOIN users u/);
  assert.match(worker, /s\.token_hash=\?/);
  assert.match(worker, /s\.expires_at>strftime/);
  assert.match(worker, /e\.verification_status/);
  assert.match(worker, /editor\.role!==\"editor\"/);
  assert.match(worker, /editor\.verification_status!==\"verified\"/);
});

test("Google identity-token authentication remains available for client and staff accounts", () => {
  assert.match(worker, /verifyGoogleToken\(token,env\)/);
  assert.match(worker, /WHERE auth_subject=\? AND email=\? COLLATE NOCASE/);
});
