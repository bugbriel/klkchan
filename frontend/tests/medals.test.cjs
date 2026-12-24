const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = ts.transpileModule(fs.readFileSync('src/lib/medals.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const sandbox = { exports: {} };
vm.runInNewContext(source, sandbox);
const ids = (score, comments) => Array.from(sandbox.exports.postMedals(score, comments), m => m.id);

test('each post earns the highest points medal and one for conversation', () => {
  assert.deepStrictEqual(ids(4, 9), []);
  assert.deepStrictEqual(ids(5, 0), ['bronze']);
  assert.deepStrictEqual(ids(25, 0), ['silver']);
  assert.deepStrictEqual(ids(100, 10), ['gold', 'talk']);
  assert.deepStrictEqual(ids(-3, 10), ['talk']);
});
