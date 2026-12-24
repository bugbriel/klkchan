// Gramática del formato de KLKChan. La comparten la vista (markdown.tsx) y el editor (markdown-doc.ts).
export type Mark = "bold" | "italic" | "strike" | "spoiler";
export type Inline =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "url"; href: string }
  | { type: "tag"; text: string }
  | { type: "mention"; text: string; user: string }
  | { type: "link"; href: string; children: Inline[] }
  | { type: Mark; children: Inline[] };
export type Block =
  | { type: "paragraph"; content: Inline[] }
  | { type: "heading"; level: number; content: Inline[] }
  | { type: "code"; text: string }
  | { type: "rule" }
  | { type: "quote"; blocks: Block[] }
  | { type: "list"; ordered: boolean; start: number; items: Inline[][] };

const ESCAPABLE = "\\`*_~|#>-.)[<!";
export const unescape = (text: string) => text.replace(/\\([\\`*_~|#>\-.)[<!])/g, "$1");

const FENCE = /^```/;
const HEADING = /^(#{1,6})\s+/;
const RULE = /^(-{3,}|\*{3,}|_{3,})\s*$/;
const ORDERED = /^(\d+)[.)]\s+/;
const BULLET = /^[-*]\s+/;
const QUOTE = /^>(?!!)\s?/; // ">!" abre un spoiler, no una cita
export const startsBlock = (line: string) => [FENCE, HEADING, RULE, ORDERED, BULLET, QUOTE].some(rule => rule.test(line));

const LINK = /\[((?:\\.|[^\]\\\n])+)\]\((https?:\/\/[^\s)]+)\)/y;
const URL = /https?:\/\/[^\s<]+/y;
const TAG = /#[\p{L}\p{N}_]+/uy;
const WORD = /[\p{L}\p{N}_]/u;
// Igual que app/services/mentions.py (el editor puede guardar el guion bajo como \_).
const MENTION = /@(?:\\_|[A-Za-z0-9_])+/y;

type Token = { node: Inline; end: number };

const at = (pattern: RegExp, text: string, index: number) => { pattern.lastIndex = index; return pattern.exec(text); };

/** Posición del cierre de una marca, o -1. */
function findClose(text: string, from: number, close: string): number {
  const stars = close === "*" || close === "**";
  let openSingle = false, openDouble = false;
  const closes = (index: number) => index > from && !/\s/.test(text[index - 1]);
  for (let i = from; i < text.length; i++) {
    const char = text[i];
    if (char === "\\") { i++; continue; }
    if (char === "`") { const end = text.indexOf("`", i + 1); if (end > i) i = end; continue; }
    if (char === "\n" && close !== "||" && close !== "!<") return -1;
    if (!stars) {
      if (text.startsWith(close, i) && closes(i)) return i;
      continue;
    }
    if (char !== "*") continue;
    let size = 1;
    while (text[i + size] === "*") size++;
    // En "***" se cierra primero la marca que se abrió dentro.
    if (close === "*") {
      if (size !== 2 && closes(i)) return size === 1 || !openDouble ? i : i + size - 1;
      if (size === 2) openDouble = !openDouble;
    } else {
      if (size >= 2 && closes(i)) return openSingle ? i + size - 2 : i;
      if (size === 1) openSingle = !openSingle;
    }
    i += size - 1;
  }
  return -1;
}

function wrapped(text: string, index: number, open: string, close: string, type: Mark): Token | null {
  const from = index + open.length;
  if (/^\s?$/.test(text[from] ?? "")) return null;
  const end = findClose(text, from, close);
  return end < 0 ? null : { node: { type, children: parseInline(text.slice(from, end)) }, end: end + close.length };
}

function starToken(text: string, index: number): Token | null {
  let size = 1;
  while (text[index + size] === "*") size++;
  // "***a** b*": si lo primero que se cierra es la negrita, la cursiva va por fuera.
  const italicOutside = size === 3 && /\*+/.exec(text.slice(index + 3))?.[0].length === 2;
  const bold = size >= 2 && !italicOutside ? wrapped(text, index, "**", "**", "bold") : null;
  return bold ?? (size === 2 ? null : wrapped(text, index, "*", "*", "italic"));
}

function tokenAt(text: string, index: number): Token | null {
  const char = text[index];
  if (char === "`") {
    const end = text.indexOf("`", index + 1);
    const code = text.slice(index + 1, end);
    return end > index + 1 && !code.includes("\n") ? { node: { type: "code", text: code }, end: end + 1 } : null;
  }
  if (text.startsWith("||", index)) return wrapped(text, index, "||", "||", "spoiler");
  if (text.startsWith(">!", index)) return wrapped(text, index, ">!", "!<", "spoiler");
  if (char === "*") return starToken(text, index);
  if (text.startsWith("~~", index)) return wrapped(text, index, "~~", "~~", "strike");
  if (text.startsWith("__", index)) {
    // "__init__" y "foo__bar" no son negrita.
    if (WORD.test(text[index - 1] ?? "") || /^__[a-z0-9_]+__/.test(text.slice(index))) return null;
    const token = wrapped(text, index, "__", "__", "bold");
    return token && !WORD.test(text[token.end] ?? "") ? token : null;
  }
  if (char === "[") {
    const match = at(LINK, text, index);
    return match ? { node: { type: "link", href: match[2], children: parseInline(match[1]) }, end: index + match[0].length } : null;
  }
  if (char === "h") {
    const href = at(URL, text, index)?.[0].replace(/[.,;:!?)]+$/, "");
    return href && /\/\/./.test(href) ? { node: { type: "url", href }, end: index + href.length } : null;
  }
  if (char === "@" && !/[\p{L}\p{N}_@./-]/u.test(text[index - 1] ?? "")) {
    const match = at(MENTION, text, index);
    if (!match) return null;
    const user = match[0].slice(1).replace(/\\_/g, "_");
    const end = index + match[0].length;
    if (user.length < 3 || user.length > 24 || /^(?:[\p{L}\p{N}_@]|\.[\p{L}\p{N}_])/u.test(text.slice(end))) return null;
    return { node: { type: "mention", text: `@${user}`, user }, end };
  }
  if (char === "#" && !/[\p{L}\p{N}_/&]/u.test(text[index - 1] ?? "")) {
    const match = at(TAG, text, index);
    return match ? { node: { type: "tag", text: match[0] }, end: index + match[0].length } : null;
  }
  return null;
}

const isEscape = (text: string, index: number) => text[index] === "\\" && index + 1 < text.length && ESCAPABLE.includes(text[index + 1]);

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let plain = "";
  const flush = () => { if (plain) out.push({ type: "text", text: plain }); plain = ""; };
  for (let i = 0; i < text.length;) {
    if (isEscape(text, i)) { plain += text[i + 1]; i += 2; continue; }
    const token = tokenAt(text, i);
    if (token) { flush(); out.push(token.node); i = token.end; continue; }
    plain += text[i++];
  }
  flush();
  return out;
}

/** Primer punto del texto que se interpretaría como formato (los enlaces sueltos, las #etiquetas y las @menciones no cuentan). */
export function findFormat(text: string): number {
  for (let i = 0; i < text.length;) {
    if (isEscape(text, i)) { i += 2; continue; }
    const token = tokenAt(text, i);
    if (token && !["url", "tag", "mention"].includes(token.node.type)) return i;
    i = token ? token.end : i + 1;
  }
  return -1;
}

export function parseBlocks(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  const take = (rule: RegExp) => {
    const taken: string[] = [];
    while (i < lines.length && rule.test(lines[i])) taken.push(lines[i++].replace(rule, ""));
    return taken;
  };
  while (i < lines.length) {
    const line = lines[i];
    if (FENCE.test(line)) {
      const code: string[] = [];
      for (i++; i < lines.length && !FENCE.test(lines[i]); i++) code.push(lines[i]);
      i++;
      blocks.push({ type: "code", text: code.join("\n") });
    } else if (HEADING.test(line)) {
      blocks.push({ type: "heading", level: HEADING.exec(line)![1].length, content: parseInline(line.replace(HEADING, "")) });
      i++;
    } else if (RULE.test(line)) {
      blocks.push({ type: "rule" });
      i++;
    } else if (ORDERED.test(line)) {
      blocks.push({ type: "list", ordered: true, start: parseInt(line, 10), items: take(ORDERED).map(parseInline) });
    } else if (BULLET.test(line)) {
      blocks.push({ type: "list", ordered: false, start: 1, items: take(BULLET).map(parseInline) });
    } else if (QUOTE.test(line)) {
      blocks.push({ type: "quote", blocks: parseBlocks(take(QUOTE).join("\n")) });
    } else if (line.trim() === "") {
      i++;
    } else {
      const paragraph = [lines[i++]];
      while (i < lines.length && lines[i].trim() !== "" && !(startsBlock(lines[i]) && !RULE.test(lines[i]))) paragraph.push(lines[i++]);
      blocks.push({ type: "paragraph", content: parseInline(paragraph.join("\n")) });
    }
  }
  return blocks;
}

const inlineText = (nodes: Inline[]): string => nodes.map(node => {
  if (node.type === "url") return "";
  if (node.type === "spoiler") return "[spoiler]";
  return "children" in node ? inlineText(node.children) : node.text;
}).join("");

const blockPlain = (block: Block): string => {
  switch (block.type) {
    case "paragraph":
    case "heading": return inlineText(block.content);
    case "code": return block.text;
    case "quote": return block.blocks.map(blockPlain).join(" ");
    case "list": return block.items.map(inlineText).join(" ");
    case "rule": return "";
  }
};

/** Texto sin formato para resúmenes y vistas previas: lo oculto sale como [spoiler]. */
export const plainText = (markdown: string) => parseBlocks(markdown).map(blockPlain).join(" ");
