"use client";
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type TextareaHTMLAttributes } from "react";
import { applyFormat, type Format } from "@/lib/format";
import Markdown from "@/lib/markdown";

const TOOLS: { format: Format; name: string; face: string; className?: string }[] = [
  { format: "bold", name: "Negrita", face: "B" },
  { format: "italic", name: "Cursiva", face: "I", className: "italic" },
  { format: "strike", name: "Tachado", face: "S", className: "line-through" },
  { format: "quote", name: "Cita", face: "❝" },
  { format: "list", name: "Lista", face: "•" },
  { format: "code", name: "Código", face: "</>" },
  { format: "spoiler", name: "Ocultar como spoiler", face: "Spoiler" },
];
const SHORTCUTS: Record<string, Format> = { b: "bold", i: "italic" };

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  label: string; hideLabel?: boolean; counter?: boolean; value: string; onChange: (value: string) => void;
};

/** Cuadro de texto con botones de formato y vista previa: nadie tiene que aprender símbolos. */
export default function TextEditor({ label, hideLabel = false, counter = false, value, onChange, maxLength, className = "", ...props }: Props) {
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const selection = useRef<[number, number] | null>(null);
  const [preview, setPreview] = useState(false);

  // Tras aplicar un formato se deja seleccionado el mismo texto.
  useLayoutEffect(() => {
    if (!selection.current || !area.current) return;
    area.current.focus();
    area.current.setSelectionRange(...selection.current);
    selection.current = null;
  }, [value]);

  function format(kind: Format) {
    const input = area.current;
    if (!input) return;
    const next = applyFormat(value, input.selectionStart, input.selectionEnd, kind);
    if (maxLength && next.text.length > maxLength) return;
    selection.current = [next.start, next.end];
    onChange(next.text);
  }

  function shortcut(event: KeyboardEvent<HTMLTextAreaElement>) {
    const kind = (event.ctrlKey || event.metaKey) && SHORTCUTS[event.key.toLowerCase()];
    if (kind) { event.preventDefault(); format(kind); }
  }

  return (
    <div>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "block font-bold"}>{label}</label>
      <div className="editor-toolbar" role="toolbar" aria-label="Formato del texto">
        {TOOLS.map(tool => (
          <button key={tool.format} type="button" className={`editor-tool ${tool.className ?? ""}`} aria-label={tool.name} title={tool.name}
            disabled={preview} onMouseDown={event => event.preventDefault()} onClick={() => format(tool.format)}>{tool.face}</button>
        ))}
        <button type="button" className="editor-tool ml-auto underline" aria-pressed={preview} onClick={() => setPreview(!preview)}>{preview ? "Seguir editando" : "Vista previa"}</button>
      </div>
      {preview
        ? <div className="field min-h-24">{value.trim() ? <Markdown text={value} /> : <span className="text-muted">Nada que mostrar todavía.</span>}</div>
        : <textarea {...props} id={id} ref={area} className={`field ${className}`} maxLength={maxLength} value={value} onChange={event => onChange(event.target.value)} onKeyDown={shortcut} />}
      {counter && maxLength && <p className="mt-1 text-right text-xs text-muted">{value.length}/{maxLength}</p>}
    </div>
  );
}
