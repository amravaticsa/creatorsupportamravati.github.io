import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const pages = [
  "login.html",
  "admin-login.html",
  "editor-login.html",
  "editor-register.html",
];

for (const page of pages) {
  test(`${page} stays a plain authentication page without shared header/footer navigation`, () => {
    const html = readFileSync(new URL(`../${page}`, import.meta.url), "utf8");
    assert.doesNotMatch(html, /<header\\b/i);
    assert.doesNotMatch(html, /<footer\\b/i);
    assert.doesNotMatch(html, /<nav\\b/i);
    assert.doesNotMatch(html, /class=["']top["']/i);
    assert.match(html, /Platform Home/);
  });
}

test("Client, Editor and Admin authentication pages load the shared staging API config before auth logic", () => {
  for (const page of ["login.html", "editor-login.html", "admin-login.html"]) {
    const html = readFileSync(new URL(`../${page}`, import.meta.url), "utf8");
    const configIndex = html.indexOf('src="assets/api-config.js"');
    const authIndex = html.indexOf('src="assets/auth.js"');
    assert.ok(configIndex >= 0, page + " must load api-config.js");
    assert.ok(authIndex > configIndex, page + " must load auth.js after API config");
  }
});

test("Admin login explains active Super Admin authorization rather than an email allowlist", () => {
  const html = readFileSync(new URL("../admin-login.html", import.meta.url), "utf8");
  assert.match(html, /active administrator identities authorized by CSA Super Admin/i);
  assert.match(html, /active administrator authorization synchronized from CSA Super Admin/i);
  assert.match(html, /A Google email allowlist alone does not grant admin access/i);
  assert.doesNotMatch(html, /must be added to the Cloudflare Worker ADMIN_EMAILS allowlist/i);
});

test("Editor dashboard login remains separate from Google identity registration", () => {
  const html = readFileSync(new URL("../editor-login.html", import.meta.url), "utf8");
  const auth = readFileSync(new URL("../assets/auth.js", import.meta.url), "utf8");
  assert.match(html, /id="editor-login-form"/);
  assert.match(html, /id="editor-user-id"/);
  assert.match(html, /id="editor-password"/);
  assert.match(auth, /fetch\(API\+"\/v1\/auth\/editor-password"/);
  assert.match(auth, /Google is registration\/KYC identity only for editors/);
});
