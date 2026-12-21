const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const sandbox = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/profile-menu.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText, sandbox);

test('profile links preserve valid usernames and encode path delimiters', () => {
  assert.equal(sandbox.exports.profilePath('usuario_123'), '/u/usuario_123');
  assert.equal(sandbox.exports.profilePath('a/b?#'), '/u/a%2Fb%3F%23');
});
