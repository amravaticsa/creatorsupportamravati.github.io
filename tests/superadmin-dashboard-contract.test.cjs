const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('cloudflare-workers/superadmin-staging/admin-app.js', 'utf8');

test('company and Global Platform metrics remain distinct', () => {
  assert.match(source, /Global accounts:/);
  assert.match(source, /Global submitted:/);
  assert.match(source, /active employees/);
  assert.match(source, /ceoPlatformMeta/);
});

test('dashboard excludes Studio navigation and surfaces', () => {
  assert.doesNotMatch(source, /CSA Studio Professional Editor/i);
  assert.doesNotMatch(source, /csa-studio-professional/i);
});
