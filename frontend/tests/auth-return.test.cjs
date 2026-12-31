const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync('src/lib/auth-return.ts', 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
function destination(next) {
  const module = { exports: {} };
  const query = new URLSearchParams({ next }).toString();
  vm.runInNewContext(code, { module, exports: module.exports, URLSearchParams, window: { location: { search: '?' + query } } });
  return module.exports.authDestination('/fallback');
}
test('allow only Ads, settings tabs and positive numeric post paths', () => {
  for (const good of ['/ads', '/post/1', '/post/12345', '/settings/account', '/settings/profile', '/settings/preferences']) assert.equal(destination(good), good);
  for (const bad of ['//evil.example/post/1', 'https://evil.example', '/post/1?next=https://evil.example', '/post/1#x', '/post/../ads', '/post/0', '/post/-1', '/post/01', '/post/1/', '/post/1%2f..', '/ads?x=1', '/admin', '', '/settings', '/settings/', '/settings/otra', '/settings/account/', '/settings/account?x=1', '//evil.example/settings/account', '/settings/account\n']) assert.equal(destination(bad), '/fallback', bad);
});
