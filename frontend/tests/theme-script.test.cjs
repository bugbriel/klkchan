const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const { outputText } = ts.transpileModule(fs.readFileSync('src/lib/prefs.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } });
const module_ = { exports: {} };
vm.runInNewContext(outputText, { module: module_, exports: module_.exports, require });
function painted(saved, systemDark, blocked = false) {
  const dataset = {};
  vm.runInNewContext(module_.exports.THEME_SCRIPT, {
    document: { documentElement: { dataset } },
    localStorage: { getItem: () => { if (blocked) throw new Error('bloqueado'); return saved; } },
    matchMedia: () => ({ matches: systemDark }),
  });
  return dataset.theme;
}
test('the theme painted first is the saved one, or the device one in automatic', () => {
  assert.equal(painted('dark', false), 'dark');
  assert.equal(painted('light', true), 'light');
  assert.equal(painted(null, true), 'dark');
  assert.equal(painted(null, false), 'light');
  assert.equal(painted('raro', true), 'dark');
  assert.equal(painted(null, true, true), 'dark');
});
