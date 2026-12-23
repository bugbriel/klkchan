const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(path) {
  const source = ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const sandbox = { exports: {} };
  vm.runInNewContext(source, sandbox);
  return sandbox.exports;
}
const { applyFormat } = load('src/lib/format.ts');
const { hideSpoilers } = load('src/lib/spoiler.ts');
// [ ] marca la selección antes y después.
const run = (marked, format) => {
  const start = marked.indexOf('['), end = marked.indexOf(']') - 1;
  const r = applyFormat(marked.replace(/[[\]]/g, ''), start, end, format);
  return `${r.text.slice(0, r.start)}[${r.text.slice(r.start, r.end)}]${r.text.slice(r.end)}`;
};

test('adds and removes format around the selection', () => {
  assert.equal(run('hola [mundo ]hoy', 'bold'), 'hola **[mundo]** hoy');
  assert.equal(run('hola **[mundo]** hoy', 'bold'), 'hola [mundo] hoy');
  assert.equal(run('el [final]', 'spoiler'), 'el ||[final]||');
  assert.equal(run('el [||final||]', 'spoiler'), 'el [final]');
  assert.equal(run('[]', 'italic'), '*[texto]*');
  assert.equal(run('**[hola]**', 'italic'), '***[hola]***');
});

test('multiline selections and line formats', () => {
  assert.equal(run('[uno\ndos]', 'spoiler'), '[||uno||\n||dos||]');
  assert.equal(run('[- uno\n- dos]', 'bold'), '[- **uno**\n- **dos**]');
  assert.equal(run('a\n[uno\ndos]\nb', 'list'), 'a\n[- uno\n- dos]\nb');
  assert.equal(run('[> cita]', 'quote'), '[cita]');
  assert.equal(run('[a\nb]', 'code'), '[```\na\nb\n```]');
});

test('spoilers are hidden in summaries', () => {
  assert.equal(hideSpoilers('Al final ||muere él|| y >!ella también!<.'), 'Al final [spoiler] y [spoiler].');
  assert.equal(hideSpoilers('a || b || c'), 'a || b || c');
});
