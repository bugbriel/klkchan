const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

test('counts only the time a post is on screen and the person is active', () => {
  let now = 0, observe;
  const sent = [], listeners = {};
  const on = (name, fn) => { (listeners[name] ||= []).push(fn); };
  const sandbox = {
    exports: {},
    require: () => ({ api: (path, init) => { sent.push(init.json.reads); return Promise.resolve(); } }),
    performance: { now: () => now },
    document: { visibilityState: 'visible', addEventListener: on },
    window: { innerHeight: 800, addEventListener: on, setInterval: () => 0 },
    IntersectionObserver: class { constructor(cb) { observe = cb; } observe() {} unobserve() {} },
    Map, Math,
  };
  const source = ts.transpileModule(fs.readFileSync('src/lib/reading.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(source, sandbox);
  const card = {};
  const stop = sandbox.exports.watchPost(card, 7);
  const see = ratio => observe([{ target: card, intersectionRatio: ratio, intersectionRect: { height: ratio * 300 } }]);
  now = 1000; see(1);
  now = 5000; see(0);             // 4 s en pantalla
  now = 9000; sandbox.exports.flushReads();
  assert.equal(JSON.stringify(sent[0]), '[{"post_id":7,"ms":4000}]');
  see(1);
  now = 500000; sandbox.exports.flushReads(); // se fue y dejó la pestaña abierta
  assert.equal(sent[1][0].ms, 51000);         // solo hasta 60 s sin actividad
  now = 510000; sandbox.exports.flushReads();
  assert.equal(sent.length, 2);
  stop();
});
