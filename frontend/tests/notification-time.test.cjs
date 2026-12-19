const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function loadAt(now, zone = 'America/Santo_Domingo') {
  process.env.TZ = zone;
  class FixedDate extends Date { static now() { return Date.parse(now); } }
  const sandbox = { exports: {}, Date: FixedDate, process: { env: {} } };
  const source = ts.transpileModule(fs.readFileSync('src/lib/api.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(source, sandbox);
  return sandbox.exports.timeAgo;
}

test('relative notification times respect boundaries and clock skew', () => {
  const ago = loadAt('2026-01-01T04:00:00Z');
  assert.equal(ago('2026-01-01T04:00:00Z'), 'hace 1 s');
  assert.equal(ago('2026-01-01T04:00:03Z'), 'hace 1 s');
  assert.equal(ago('2026-01-01T03:59:01Z'), 'hace 59 s');
  assert.equal(ago('2026-01-01T03:59:00Z'), 'hace 1 min');
  assert.equal(ago('2026-01-01T03:00:00Z'), 'hace 1 h');
  assert.equal(ago('2025-12-31T04:00:00Z'), 'hace 1 d');
  assert.equal(ago('2025-12-02T04:00:00Z'), 'hace 1 mes');
  assert.equal(ago('2025-01-01T04:00:00Z'), 'hace 1 a');
});

test('relative times accept UTC, naive UTC and negative timezone offsets', () => {
  const ago = loadAt('2026-01-01T04:00:00Z');
  assert.equal(ago('2026-01-01T03:00:00Z'), 'hace 1 h');
  assert.equal(ago('2026-01-01T03:00:00'), 'hace 1 h');
  assert.equal(ago('2025-12-31T23:00:00-04:00'), 'hace 1 h');
});
