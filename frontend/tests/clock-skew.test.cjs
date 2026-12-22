const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

test('relative times use the server clock when the device clock is behind', () => {
  class FixedDate extends Date { static now() { return Date.parse('2026-12-21T23:07:00Z'); } }
  const sandbox = { exports: {}, Date: FixedDate, process: { env: {} } };
  const source = ts.transpileModule(fs.readFileSync('src/lib/api.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(source, sandbox);
  const { timeAgo, syncClock } = sandbox.exports;
  assert.equal(timeAgo('2026-12-21T23:12:45Z'), 'hace 1 s');
  syncClock('Mon, 21 Dec 2026 23:18:00 GMT');
  assert.equal(timeAgo('2026-12-21T23:12:45Z'), 'hace 5 min');
  syncClock(null);
  assert.equal(timeAgo('2026-12-21T23:12:45Z'), 'hace 5 min');
});
