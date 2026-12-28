const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, modules = {}) {
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const sandbox = { exports: {}, require: name => modules[name] };
  vm.runInNewContext(source, sandbox);
  return sandbox.exports;
}
const dictionary = load('src/lib/i18n-en.ts');
const { pickLang, translate, translateCount, LANG_SCRIPT } = load('src/lib/i18n.ts', { './i18n-en': dictionary });

test('counts use singular only for one in both languages', () => {
  for (const [n, es, en] of [[0, 'puntos', 'points'], [1, 'punto', 'point'], [2, 'puntos', 'points'], [10, 'puntos', 'points']]) {
    assert.equal(translateCount('es', n, 'punto', 'puntos'), `${n} ${es}`);
    assert.equal(translateCount('en', n, 'punto', 'puntos'), `${n} ${en}`);
  }
});

test('English translations preserve interpolation placeholders', () => {
  const placeholders = text => (text.match(/\{\w+\}/g) || []).sort().join(',');
  for (const [spanish, english] of Object.entries(dictionary.EN)) {
    assert.equal(placeholders(english), placeholders(spanish), spanish);
  }
});

test('the chosen language wins, then the browser, and Spanish without clues', () => {
  assert.equal(pickLang('es', 'en-US'), 'es');
  assert.equal(pickLang('en', 'es-DO'), 'en');
  assert.equal(pickLang(undefined, 'en-US,en;q=0.9'), 'en');
  assert.equal(pickLang(undefined, 'es-DO,es;q=0.9,en;q=0.8'), 'es');
  assert.equal(pickLang(undefined, 'en;q=0.4,es;q=0.9'), 'es');
  assert.equal(pickLang(undefined, 'fr-FR,fr;q=0.9'), 'en');
  assert.equal(pickLang('klingon', null), 'es');
  assert.equal(pickLang(undefined, '*'), 'es');
});

test('the script that runs before painting decides like pickLang', () => {
  for (const [choice, languages] of [[null, ['en-US', 'en']], [null, ['es-DO', 'en']], [null, ['fr-FR']], [null, []], ['es', ['en-US']], ['en', ['es-DO']], [null, ['pt-BR', 'es']]]) {
    const attributes = {};
    const html = { lang: 'es', setAttribute: (k, v) => { attributes[k] = v; }, removeAttribute: k => { delete attributes[k]; } };
    vm.runInNewContext(LANG_SCRIPT, { localStorage: { getItem: () => choice }, navigator: { languages }, document: { documentElement: html }, setTimeout: () => {} });
    const expected = pickLang(choice, languages.join(','));
    assert.equal(html.lang, expected, `${choice} ${languages}`);
    assert.equal(attributes['data-i18n'], expected === 'en' ? 'pending' : undefined);
  }
});

test('texts are translated with their variables, and unknown ones are left alone', () => {
  assert.equal(translate('en', 'Entrar'), 'Log in');
  assert.equal(translate('es', 'Entrar'), 'Entrar');
  assert.equal(translate('en', 'Moderación ({n})', { n: 3 }), 'Moderation (3)');
  assert.equal(translate('en', 'Solo se pueden fijar 2 publicaciones por comunidad. Desfija otra primero.'), 'You can only pin 2 posts per community. Unpin another one first.');
  assert.equal(translate('es', 'Value error, Escribe algo o adjunta una imagen'), 'Escribe algo o adjunta una imagen');
  assert.equal(translate('en', 'Un mensaje nuevo'), 'Un mensaje nuevo');
});

const sources = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? sources(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []);

test('every text passed to the translator has an English version', () => {
  const missing = [];
  for (const file of sources('src')) {
    const tree = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
    const texts = node => ts.isStringLiteralLike(node) ? [node.text] : ts.isConditionalExpression(node) ? [...texts(node.whenTrue), ...texts(node.whenFalse)] : [];
    const visit = node => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const args = node.expression.text === 't' ? node.arguments.slice(0, 1) : node.expression.text === 'tn' ? node.arguments.slice(1, 3) : [];
        for (const text of args.flatMap(texts)) if (dictionary.EN[text] === undefined) missing.push(`${file}: ${text}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
  assert.deepStrictEqual(missing, []);
});

test('the rate limit and the suspension reason are also said in English', () => {
  assert.strictEqual(translate('en', 'Demasiadas solicitudes. Intenta de nuevo en 37 s.'), 'Too many requests. Try again in 37 s.');
  assert.strictEqual(translate('en', 'Tu cuenta está suspendida: spam'), 'Your account is suspended: spam');
});
