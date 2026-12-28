// Inventario verificable de literales; las expresiones dinámicas requieren revisión manual.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const source = fs.readFileSync('src/lib/i18n-en.ts', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const sandbox = { exports: {} };
vm.runInNewContext(compiled, sandbox);
const dict = sandbox.exports.EN;
const entries = new Map();
const dynamic = [];
function scan(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, item.name);
    if (item.isDirectory()) { scan(file); continue; }
    if (!/\.tsx?$/.test(file) || /^src[\\/]app[\\/](admin|mod|rules|privacy|terms)([\\/]|$)/.test(file)) continue;
    const tree = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
    function values(node) {
      if (ts.isStringLiteralLike(node)) return [node.text];
      if (ts.isConditionalExpression(node)) return [...values(node.whenTrue), ...values(node.whenFalse)];
      return [];
    }
    function visit(node) {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ['t', 'tn'].includes(node.expression.text)) {
        const args = node.expression.text === 't' ? node.arguments.slice(0, 1) : node.arguments.slice(1, 3);
        for (const arg of args) {
          const texts = values(arg);
          if (!texts.length) dynamic.push(`${file.replaceAll('\\', '/')}:${tree.getLineAndCharacterOfPosition(arg.getStart()).line + 1}`);
          for (const text of texts) entries.set(`${file}\0${text}`, { file: file.replaceAll('\\', '/'), text, english: dict[text] });
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
  }
}
scan('src');
const esc = text => String(text ?? 'FALTA').replaceAll('|', '\\|').replaceAll('\n', ' ');
const type = text => /error|no pud|no se pudo|inválid|incorrect|permiso/i.test(text) ? 'Error/validación' : /cargando|subiendo|guardando/i.test(text) ? 'Carga' : /todavía|no hay|no encontramos/i.test(text) ? 'Vacío' : /eliminar|cerrar sesión|quitar/i.test(text) ? 'Acción sensible' : 'Interfaz';
const rows = [...entries.values()].sort((a, b) => a.file.localeCompare(b.file) || a.text.localeCompare(b.text));
const out = ['# Inventario automático de literales UI', '', `Generado desde el código actual: ${rows.length} pares componente/mensaje. Propuesta: conservar salvo las correcciones registradas en el informe. La presencia del catálogo no certifica tono, contexto ni accesibilidad.`, '', '| Módulo / componente | Actual y propuesta | Inglés | Tipo | Evidencia / estado |', '|---|---|---|---|---|', ...rows.map(row => `| ${esc(row.file)} | ${esc(row.text)} | ${esc(row.english)} | ${type(row.text)} | ${row.english === undefined ? 'Falta traducción' : 'Catálogo; revisión visual pendiente'} |`), '', '## Expresiones dinámicas para revisión manual', '', ...[...new Set(dynamic)].sort().map(item => `- ${item}`), '', 'Se excluyen administración, moderación y páginas legales. Esta extracción no identifica texto JSX sin `t`, valores construidos en arrays, ni contenido de usuario; no es evidencia de auditoría exhaustiva.', ''].join('\n');
fs.writeFileSync(process.argv[2] ?? '../INVENTARIO-CATALOGO-V2.md', out, 'utf8');
