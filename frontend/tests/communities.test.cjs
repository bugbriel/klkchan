const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function setup(api) {
  const events = [];
  const sandbox = { exports: {}, Event, require: id => id === 'react' ? {} : { api },
    window: { dispatchEvent: e => events.push(e.type) } };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/communities.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, sandbox);
  return { ...sandbox.exports, events };
}
test('double click sends one request and one change event', async () => {
  const calls = [];
  const c = setup(async (path, init) => { calls.push(`${init.method} ${path}`); });
  await Promise.all([c.setMembership('el-coro', true), c.setMembership('el-coro', true)]);
  assert.deepEqual(calls, ['POST /communities/el-coro/join']);
  assert.deepEqual(c.events, ['klk:communities-changed']);
});
test('a failed request emits nothing and can be retried', async () => {
  let fail = true;
  const c = setup(async () => { if (fail) throw new Error('offline'); });
  await assert.rejects(c.setMembership('el-coro', false));
  assert.equal(c.events.length, 0);
  fail = false;
  await c.setMembership('el-coro', false);
  assert.equal(c.events.length, 1);
});
