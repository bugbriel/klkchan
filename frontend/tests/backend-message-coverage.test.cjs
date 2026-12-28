const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function moduleFrom(file, sandbox = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const context = { exports: {}, ...sandbox };
  vm.runInNewContext(code, context);
  return context.exports;
}

test('static public service errors remain useful and have English translations', async () => {
  const { EN } = moduleFrom('src/lib/i18n-en.ts');
  const apiFile = fs.readFileSync('src/lib/api.ts', 'utf8');
  const safeBlock = apiFile.match(/const SAFE_DETAILS = new Set\(\[([\s\S]*?)\]\);/)[1];
  const allowed = new Set([...safeBlock.matchAll(/"([^"\n]*)"/g)].map(match => match[1]));
  const directory = '../app/services';
  const classes = 'BadRequest|Conflict|Forbidden|NotFound|Unauthorized|PayloadTooLarge|UnsupportedMedia';
  const pattern = new RegExp(`raise (?:${classes})\\("([^"\\n]+)"\\)`, 'g');
  const omitted = new Set(['Las imágenes no están configuradas todavía (falta Vercel Blob)']);
  const missing = [];
  let checked = 0;
  for (const name of fs.readdirSync(directory).filter(name => name.endsWith('.py'))) {
    const content = fs.readFileSync(path.join(directory, name), 'utf8');
    for (const [, message] of content.matchAll(pattern)) {
      if (omitted.has(message)) continue;
      checked++;
      if (!allowed.has(message) || !Object.hasOwn(EN, message)) missing.push(`${name}: ${message}`);
    }
  }
  for (const name of fs.readdirSync('../app/schemas').filter(name => name.endsWith('.py'))) {
    const content = fs.readFileSync(path.join('../app/schemas', name), 'utf8');
    for (const [, message] of content.matchAll(/raise ValueError\("([^"\n]+)"\)/g)) {
      checked++;
      if (!allowed.has(message) || !Object.hasOwn(EN, message)) missing.push(`schemas/${name}: ${message}`);
    }
  }
  for (const file of ['../app/api/deps.py', '../app/api/v1/auth.py']) {
    const content = fs.readFileSync(file, 'utf8');
    for (const [, message] of content.matchAll(/raise HTTPException\(\d+,\s*"([^"\n]+)"/g)) {
      checked++;
      if (!allowed.has(message) || !Object.hasOwn(EN, message)) missing.push(`${file}: ${message}`);
    }
  }
  assert.ok(checked > 50, 'backend inventory was not discovered');
  assert.deepEqual(missing, []);
});
