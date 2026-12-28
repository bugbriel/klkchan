"use client";
import { useI18n } from "@/lib/i18n-client";
import { Extension, Mark, markInputRule, markPasteRule, mergeAttributes, type ChainedCommands, type Editor } from "@tiptap/core";
import Code from "@tiptap/extension-code";
import { Plugin } from "@tiptap/pm/state";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef } from "react";
import { toDoc, toMarkdown, type DocNode } from "@/lib/markdown-doc";

const SpoilerMark = Mark.create({
  name: "spoiler",
  inclusive: false, // lo que se escribe después queda a la vista
  parseHTML: () => [{ tag: "span[data-spoiler]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { "data-spoiler": "", class: "spoiler" }), 0],
  // Se puede escribir como en Discord (||así||) o como en Reddit (>!así!<).
  addInputRules() {
    return [/(\|\|(?!\s)([^|]+)\|\|)$/, /(>!(?!\s)((?:(?!!<)[^\n])+)!<)$/].map(find => markInputRule({ find, type: this.type }));
  },
  addPasteRules() {
    return [/(\|\|(?!\s)([^|]+)\|\|)/g, /(>!(?!\s)((?:(?!!<)[^\n])+)!<)/g].map(find => markPasteRule({ find, type: this.type }));
  },
});

/** Las listas son de un solo nivel, igual que al publicarlas. */
const FlatLists = Extension.create({
  name: "flatLists",
  priority: 1000,
  addKeyboardShortcuts() { return { Tab: () => this.editor.isActive("listItem") }; },
});

const size = (doc: { toJSON: () => unknown }) => toMarkdown(doc.toJSON() as DocNode).length;

const Limit = Extension.create<{ max?: number }>({
  name: "limit",
  addOptions: () => ({ max: undefined }),
  addProseMirrorPlugins() {
    const { max } = this.options;
    return [new Plugin({ filterTransaction: (tr, state) => !max || !tr.docChanged || size(tr.doc) <= max || size(tr.doc) <= size(state.doc) })];
  },
});

type Tool = { name: string; face: string; active: string; className?: string; run: (chain: ChainedCommands, editor: Editor) => ChainedCommands };

const TOOLS: Tool[] = [
  { name: "Negrita", face: "B", active: "bold", run: chain => chain.toggleBold() },
  { name: "Cursiva", face: "I", active: "italic", className: "italic", run: chain => chain.toggleItalic() },
  { name: "Tachado", face: "S", active: "strike", className: "line-through", run: chain => chain.toggleStrike() },
  { name: "Cita", face: "❝", active: "blockquote", run: chain => chain.toggleBlockquote() },
  { name: "Lista", face: "•", active: "bulletList", run: chain => chain.toggleBulletList() },
  {
    name: "Código", face: "</>", active: "code",
    run: (chain, editor) => editor.state.selection.$from.sameParent(editor.state.selection.$to) ? chain.toggleCode() : chain.toggleCodeBlock(),
  },
  { name: "Ocultar como spoiler", face: "Spoiler", active: "spoiler", run: chain => chain.toggleMark("spoiler") },
];

type Props = {
  label: string; value: string; onChange: (value: string) => void;
  hideLabel?: boolean; counter?: boolean; placeholder?: string; rows?: number; maxLength?: number; autoFocus?: boolean;
};

/** Cuadro de texto que muestra el formato ya aplicado y guarda el mismo Markdown de siempre. */
export default function TextEditor({ label, value, onChange, hideLabel = false, counter = false, placeholder, rows = 4, maxLength, autoFocus = false }: Props) {
  const { t } = useI18n();
  const written = useRef(value);
  const emit = useRef(onChange);
  emit.current = onChange;

  const editor = useEditor({
    immediatelyRender: false, // Next pinta primero en el servidor
    autofocus: autoFocus ? "end" : false,
    content: toDoc(value),
    extensions: [
      StarterKit.configure({
        code: false,
        underline: false,
        link: { openOnClick: false, autolink: false },
        blockquote: { HTMLAttributes: { class: "md-quote" } },
        bulletList: { HTMLAttributes: { class: "md-list" } },
        orderedList: { HTMLAttributes: { class: "md-list md-ordered" } },
        codeBlock: { HTMLAttributes: { class: "md-pre" } },
        heading: { HTMLAttributes: { class: "md-heading" } },
      }),
      Code.extend({ excludes: "" }).configure({ HTMLAttributes: { class: "md-code" } }), // el código también puede ir en spoiler
      SpoilerMark,
      FlatLists,
      Limit.configure({ max: maxLength }),
    ],
    editorProps: {
      attributes: { class: "md editor-input", role: "textbox", "aria-multiline": "true", "aria-label": label, style: `min-height: ${rows * 1.5}em` },
    },
    onUpdate: ({ editor }) => {
      written.current = toMarkdown(editor.getJSON() as DocNode);
      emit.current(written.current);
    },
  });

  const state = useEditorState({
    editor,
    selector: ({ editor }) => editor && { empty: editor.isEmpty, active: TOOLS.map(tool => editor.isActive(tool.active)) },
  });

  // El formulario puede cambiar el valor por fuera, por ejemplo al vaciarlo tras publicar.
  useEffect(() => {
    if (!editor || value === written.current) return;
    written.current = value;
    editor.commands.setContent(toDoc(value), { emitUpdate: false });
  }, [editor, value]);

  return (
    <div>
      {!hideLabel && <p className="font-bold" onClick={() => editor?.commands.focus()}>{label}</p>}
      <div className="editor-toolbar" role="toolbar" aria-label={t("Formato del texto")}>
        {TOOLS.map((tool, i) => (
          <button key={tool.name} type="button" className={`editor-tool ${tool.className ?? ""}`} aria-label={t(tool.name)} title={t(tool.name)}
            aria-pressed={!!state?.active[i]} disabled={!editor} onMouseDown={event => event.preventDefault()}
            onClick={() => editor && tool.run(editor.chain().focus(), editor).run()}>{tool.face}</button>
        ))}
      </div>
      <div className="field editor-box" style={{ minHeight: `calc(${rows * 1.5}em + 1.2rem + 2px)` }}>
        {placeholder && (state?.empty ?? !value) && <span className="editor-placeholder" aria-hidden="true">{placeholder}</span>}
        <EditorContent editor={editor} />
      </div>
      {counter && maxLength && <p className="mt-1 text-right text-xs text-muted">{value.length}/{maxLength}</p>}
    </div>
  );
}
