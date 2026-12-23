// Aplica o quita formato sobre la selección de un cuadro de texto, sin escribir símbolos a mano.
export type Format = "bold" | "italic" | "strike" | "code" | "spoiler" | "quote" | "list";
export type Edit = { text: string; start: number; end: number };

const MARKS = { bold: "**", italic: "*", strike: "~~", code: "`", spoiler: "||" } as const;
const PREFIXES = { quote: "> ", list: "- " } as const;
const PLACEHOLDER = "texto";

export function applyFormat(text: string, start: number, end: number, format: Format): Edit {
  return format === "quote" || format === "list"
    ? toggleLines(text, start, end, PREFIXES[format])
    : toggleMarks(text, start, end, MARKS[format]);
}

function toggleLines(text: string, start: number, end: number, prefix: string): Edit {
  const from = start === 0 ? 0 : text.lastIndexOf("\n", start - 1) + 1;
  const found = text.indexOf("\n", end > start && text[end - 1] === "\n" ? end - 1 : end);
  const to = found === -1 ? text.length : found;
  const lines = text.slice(from, to).split("\n");
  const active = lines.every(line => line.startsWith(prefix));
  const block = lines.map(line => (active ? line.slice(prefix.length) : prefix + line)).join("\n");
  const last = from + block.length;
  return { text: text.slice(0, from) + block + text.slice(to), start: start === end ? last : from, end: last };
}

function toggleMarks(text: string, start: number, end: number, mark: string): Edit {
  const replace = (from: number, to: number, value: string, selectFrom: number, selectTo: number): Edit =>
    ({ text: text.slice(0, from) + value + text.slice(to), start: selectFrom, end: selectTo });

  if (!text.slice(start, end).trim()) {
    const inner = start + mark.length;
    return replace(start, end, mark + PLACEHOLDER + mark, inner, inner + PLACEHOLDER.length);
  }
  // Las marcas van pegadas al texto: los espacios de los extremos quedan fuera.
  const raw = text.slice(start, end);
  start += raw.length - raw.trimStart().length;
  end -= raw.length - raw.trimEnd().length;
  const selected = text.slice(start, end);
  const size = mark.length;
  // "**negrita**" no es cursiva aunque empiece y termine con un asterisco.
  const isBoldOnly = (value: string) => mark === "*" && value.startsWith("**") && !value.startsWith("***");

  if (start >= size && text.slice(start - size, start) === mark && text.slice(end, end + size) === mark && !isBoldOnly(text.slice(Math.max(0, start - 3), start).replace(/^[^*]+/, ""))) {
    return replace(start - size, end + size, selected, start - size, end - size);
  }
  if (selected.length > size * 2 && selected.startsWith(mark) && selected.endsWith(mark) && !isBoldOnly(selected)) {
    return replace(start, end, selected.slice(size, -size), start, end - size * 2);
  }
  if (!selected.includes("\n")) return replace(start, end, mark + selected + mark, start + size, end + size);

  if (mark === "`") {
    const block = `${start > 0 && text[start - 1] !== "\n" ? "\n" : ""}\`\`\`\n${selected}\n\`\`\``;
    return replace(start, end, block, start, start + block.length);
  }
  // Varias líneas: cada una lleva sus marcas, después de la viñeta o la cita si la tiene.
  const block = selected.split("\n")
    .map(line => line.replace(/^(\s*(?:(?:[-*>]|\d+[.)])\s+)?)(.*?\S)(\s*)$/, (_, lead, body, tail) => lead + mark + body + mark + tail))
    .join("\n");
  return replace(start, end, block, start, start + block.length);
}
