const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function harness() {
  let observer, change, time = 0, serial = 0;
  const timers = new Map();
  const doc = { visibilityState: 'visible', addEventListener: (_, f) => change = f, removeEventListener: () => change = null };
  const calls = { start: [], cancel: [], impression: [] };
  const sandbox = { exports: {}, crypto: { randomUUID: () => `attempt-${++serial}` }, document: doc,
    setTimeout: (f, delay) => { const id = ++serial; timers.set(id, {f, at: time + delay}); return id; },
    clearTimeout: id => timers.delete(id),
    IntersectionObserver: class { constructor(f) { observer = f; } observe() {} disconnect() {} },
  };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/ad-visibility.ts','utf8'), { compilerOptions: {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022} }).outputText, sandbox);
  const cleanup = sandbox.exports.observeAd({}, {
    start: async id => calls.start.push(id), cancel: async id => calls.cancel.push(id), impression: async (id, ratio) => calls.impression.push([id,ratio]),
  });
  return { calls, cleanup, async ratio(r) { observer([{ isIntersecting: r > 0, intersectionRatio: r }]); await Promise.resolve(); },
    async visible(v) { doc.visibilityState=v?'visible':'hidden'; change?.(); await Promise.resolve(); },
    async advance(ms) { time += ms; for (const [id,t] of [...timers]) if(t.at<=time) {timers.delete(id);t.f();} await Promise.resolve(); await Promise.resolve(); },
  };
}

test('49% is not a view; 50% must last continuously for a full second', async()=>{
  const h=harness(); await h.ratio(.49); await h.advance(2000); assert.equal(h.calls.start.length,0);
  await h.ratio(.5); await h.advance(999); assert.equal(h.calls.impression.length,0);
  await h.advance(51); assert.equal(h.calls.impression.length,1);h.cleanup();
});
test('leaving and reentering resets the continuous interval',async()=>{
  const h=harness(); await h.ratio(.8);await h.advance(700);await h.ratio(.49);await h.ratio(.8);
  await h.advance(700);assert.equal(h.calls.impression.length,0);await h.advance(350);assert.equal(h.calls.impression.length,1);
  assert.equal(h.calls.start.length,2);assert.equal(h.calls.cancel.length,1);h.cleanup();
});
test('hidden tab cancels time and starts a new attempt on return',async()=>{
  const h=harness();await h.ratio(.8);await h.advance(700);await h.visible(false);await h.advance(2000);
  assert.equal(h.calls.impression.length,0);await h.visible(true);await h.advance(1050);assert.equal(h.calls.impression.length,1);h.cleanup();
});
test('one delivered card emits at most one completed impression',async()=>{
  const h=harness();await h.ratio(.8);await h.advance(1050);await h.ratio(0);await h.ratio(1);await h.advance(5000);
  assert.equal(h.calls.impression.length,1);h.cleanup();
});
test('unmount cancels the pending timer',async()=>{
  const h=harness();await h.ratio(1);await h.advance(500);h.cleanup();await h.advance(3000);assert.equal(h.calls.impression.length,0);
});
