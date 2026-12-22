const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { renderToStaticMarkup } = require('react-dom/server');

const source = ts.transpileModule(fs.readFileSync('src/lib/title.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const sandbox = { exports: {}, require };
vm.runInNewContext(source, sandbox);
const { formatTitle, plainTitle } = sandbox.exports;
const html = (title) => renderToStaticMarkup(formatTitle(title));

test('titles apply the format and hide the symbols', () => {
  assert.equal(html('🎬 **INFECTION — El futuro.**'), '🎬 <strong>INFECTION — El futuro.</strong>');
  assert.equal(html('## Hola *mundo*'), 'Hola <em>mundo</em>');
  assert.equal(html('***Todo***'), '<strong><em>Todo</em></strong>');
  assert.equal(plainTitle('# __Uno__ y **dos**'), 'Uno y dos');
});

test('symbols that are not format stay visible', () => {
  for (const title of ['Aprende C# y F#', 'a*b y c*d', '2**10 o 3**2', 'snake_case y __init__', '#Alofoke gana', '5 * 3 * 2', 'borrar *.py y *.js']) {
    assert.equal(html(title), title);
    assert.equal(plainTitle(title), title);
  }
});
