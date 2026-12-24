const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const cache = {};
function load(name) {
  if (cache[name]) return cache[name];
  const source = ts.transpileModule(fs.readFileSync(`src/lib/${name}.ts`, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const sandbox = { exports: {}, require: id => load(id.replace('./', '')) };
  vm.runInNewContext(source, sandbox);
  return (cache[name] = sandbox.exports);
}
const { toDoc, toMarkdown } = load('markdown-doc');
const { parseInline, plainText } = load('markdown-parse');
const same = value => JSON.parse(JSON.stringify(value)); // los objetos vienen de otro contexto
const text = (value, ...marks) => ({ type: 'text', text: value, marks: marks.map(type => ({ type })) });
const doc = (...content) => ({ type: 'doc', content: [{ type: 'paragraph', content }] });

test('saved text survives a round trip through the editor', () => {
  for (const markdown of [
    'Hola **mundo** y *cursiva* con ~~tachado~~ y `codigo`.',
    'El **villano** ||gana al final||',
    '||muere **el héroe**||',
    '***las dos***',
    '**negrita** *cursiva*',
    '**negrita *con cursiva***',
    '- uno\n- **dos**\n\n1. tres\n2. cuatro',
    '> cita\n> segunda línea\n>\n> - en lista',
    '```\n**sin formato**\n```',
    '## Título\n\nlínea uno\nlínea dos\n\n---',
    'Ver [aquí](https://example.com/a_b) o https://example.com/x y #klk',
  ]) assert.equal(toMarkdown(toDoc(markdown)), markdown, markdown);
});

test('symbols typed as normal text are published as normal text', () => {
  for (const typed of ['2 * 3 * 4', 'a*b*c', 'usa **así**', 'a || b', '||no oculto||', '¯\\_(ツ)_/¯', 'x `y` z', '- no es lista', '1. tampoco', '> ni cita', '# ni título', '---']) {
    const saved = toMarkdown(doc(text(typed)));
    const shown = same(toDoc(saved)).content;
    assert.deepEqual(shown, [{ type: 'paragraph', content: [{ type: 'text', text: typed, marks: [] }] }], `${typed} -> ${saved}`);
  }
});

test('marks from the editor are written so they are read back', () => {
  const cases = [
    [[text('a', 'bold'), text('b', 'italic')], '**a***b*'],
    [[text('a ', 'italic'), text('b', 'italic', 'bold')], '*a **b***'],
    [[text('uno ', 'bold'), text('dos')], '**uno** dos'],
    [[text('a', 'italic', 'bold'), text(' b', 'italic')], '***a** b*'],
    [[text('x', 'spoiler', 'code')], '||`x`||'],
  ];
  for (const [nodes, markdown] of cases) assert.equal(toMarkdown(doc(...nodes)), markdown);
  assert.equal(same(parseInline('***a** b*'))[0].type, 'italic');
  assert.equal(toMarkdown(doc(text('uno', 'spoiler'), { type: 'hardBreak' }, text('dos', 'spoiler'))), '||uno||\n||dos||');
  assert.equal(toMarkdown({ type: 'doc', content: [{ type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] }] }), '');
});

test('spoilers and symbols are not shown in summaries', () => {
  assert.equal(plainText('Al final ||muere él|| y >!ella también!<.'), 'Al final [spoiler] y [spoiler].');
  assert.equal(plainText('a || b || c'), 'a || b || c');
  assert.equal(plainText('## **Hola** 2\\*3 [aquí](https://example.com)'), 'Hola 2*3 aquí');
});

test('@mentions become their own node and survive the editor', () => {
  const names = markdown => same(parseInline(markdown).filter(node => node.type === 'mention').map(node => node.user));
  assert.deepStrictEqual(names('hola @beto_perez y (@Carla).'), ['beto_perez', 'Carla']);
  assert.deepStrictEqual(names('hola @beto\\_perez'), ['beto_perez']);
  assert.deepStrictEqual(names('x@beto.com https://m.com/@beto `@beto` @ab @beto.com'), []);
  for (const markdown of ['Mira @beto_perez', 'Gracias @__juan__.']) assert.strictEqual(toMarkdown(toDoc(markdown)), markdown);
});
