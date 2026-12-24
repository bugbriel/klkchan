// Traduce entre el texto guardado y el documento del editor visual.
import { findFormat, parseBlocks, startsBlock, type Block, type Inline } from "./markdown-parse";

export type DocMark = { type: string; attrs?: Record<string, unknown> };
export type DocNode = { type: string; text?: string; attrs?: Record<string, unknown>; marks?: DocMark[]; content?: DocNode[] };

// ── Texto guardado → editor ─────────────────────────────────────────────
function inlineNodes(inlines: Inline[], marks: DocMark[] = []): DocNode[] {
  const text = (value: string, extra: DocMark[] = []): DocNode[] => value.split("\n").flatMap((line, i) => [
    ...(i ? [{ type: "hardBreak" }] : []),
    ...(line ? [{ type: "text", text: line, marks: [...marks, ...extra] }] : []),
  ]);
  return inlines.flatMap(node => {
    if (node.type === "text" || node.type === "tag" || node.type === "mention") return text(node.text);
    if (node.type === "url") return text(node.href);
    if (node.type === "code") return text(node.text, [{ type: "code" }]);
    if (node.type === "link") return inlineNodes(node.children, [...marks, { type: "link", attrs: { href: node.href } }]);
    return inlineNodes(node.children, [...marks, { type: node.type }]);
  });
}

const paragraph = (content: Inline[]): DocNode => ({ type: "paragraph", content: inlineNodes(content) });

function blockNode(block: Block): DocNode {
  switch (block.type) {
    case "paragraph": return paragraph(block.content);
    case "heading": return { type: "heading", attrs: { level: block.level }, content: inlineNodes(block.content) };
    case "code": return { type: "codeBlock", content: block.text ? [{ type: "text", text: block.text }] : [] };
    case "rule": return { type: "horizontalRule" };
    case "quote": return { type: "blockquote", content: block.blocks.length ? block.blocks.map(blockNode) : [paragraph([])] };
    case "list": return {
      type: block.ordered ? "orderedList" : "bulletList",
      attrs: block.ordered ? { start: block.start } : undefined,
      content: block.items.map(item => ({ type: "listItem", content: [paragraph(item)] })),
    };
  }
}

export function toDoc(markdown: string): DocNode {
  const content = parseBlocks(markdown).map(blockNode);
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

// ── Editor → texto guardado ─────────────────────────────────────────────
const OUTER_FIRST = ["spoiler", "link", "bold", "italic", "strike"];
const WRAP: Record<string, string> = { bold: "**", italic: "*", strike: "~~", spoiler: "||" };

/** Lo que se ve como texto normal en el editor tiene que verse igual al publicarlo. */
function escapeText(text: string): string {
  let out = text.replace(/\\(?=[\\`*_~|#>\-.)[<!])/g, "\\\\");
  for (let at = findFormat(out); at >= 0; at = findFormat(out)) out = `${out.slice(0, at)}\\${out.slice(at)}`;
  return out;
}

function escapeStart(line: string): string {
  if (!startsBlock(line)) return line;
  return /^\d/.test(line) ? line.replace(/^(\d+)/, "$1\\") : `\\${line}`;
}

const has = (node: DocNode, mark: DocMark) => !!node.marks?.some(m => m.type === mark.type && m.attrs?.href === mark.attrs?.href);

function inlineText(nodes: DocNode[], applied: string[] = []): string {
  let out = "";
  for (let i = 0; i < nodes.length;) {
    const pending = (nodes[i].marks ?? []).filter(mark => mark.type !== "code" && !applied.includes(mark.type));
    if (!pending.length) {
      const text = nodes[i].text ?? "";
      out += nodes[i].marks?.some(mark => mark.type === "code") && !text.includes("`") ? `\`${text}\`` : escapeText(text);
      i++;
      continue;
    }
    // La marca que cubre más texto seguido va por fuera.
    const reach = (mark: DocMark) => { let end = i; while (end < nodes.length && has(nodes[end], mark)) end++; return end; };
    const mark = pending.sort((a, b) => reach(b) - reach(a) || OUTER_FIRST.indexOf(a.type) - OUTER_FIRST.indexOf(b.type))[0];
    const end = reach(mark);
    const inner = inlineText(nodes.slice(i, end), [...applied, mark.type]);
    // Las marcas van pegadas al texto: los espacios quedan fuera.
    const [, lead, body, tail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner)!;
    const href = String(mark.attrs?.href ?? "");
    const wrapped = mark.type === "link"
      ? /^https?:\/\/[^\s)]+$/.test(href) ? `[${body}](${href})` : body
      : `${WRAP[mark.type] ?? ""}${body}${WRAP[mark.type] ?? ""}`;
    out += body ? lead + wrapped + tail : inner;
    i = end;
  }
  return out;
}

/** Una marca no cruza saltos de línea: cada línea se escribe por separado. */
function textLines(node: DocNode): string[] {
  const lines: DocNode[][] = [[]];
  for (const child of node.content ?? []) {
    if (child.type === "hardBreak") lines.push([]);
    else lines[lines.length - 1].push(child);
  }
  return lines.map(line => inlineText(line));
}

const textBlocks = (node: DocNode): DocNode[] =>
  node.type === "paragraph" || node.type === "heading" || node.type === "codeBlock" ? [node] : (node.content ?? []).flatMap(textBlocks);

function blockText(node: DocNode): string {
  switch (node.type) {
    case "heading": {
      const text = textLines(node).join(" ");
      return text.trim() ? `${"#".repeat(Number(node.attrs?.level ?? 1))} ${text}` : "";
    }
    case "codeBlock": {
      const text = (node.content ?? []).map(child => child.text ?? "").join("");
      return text ? `\`\`\`\n${text}\n\`\`\`` : "";
    }
    case "horizontalRule": return "---";
    case "blockquote": {
      const inner = blocksText(node.content ?? []);
      return inner ? inner.split("\n").map(line => (line ? `> ${line}` : ">")).join("\n") : "";
    }
    case "bulletList":
    case "orderedList": {
      const start = Number(node.attrs?.start ?? 1);
      return textBlocks(node)
        .map(block => textLines(block).join(" ").trim()).filter(Boolean)
        .map((text, i) => (node.type === "orderedList" ? `${start + i}. ${text}` : `- ${text}`)).join("\n");
    }
    default: {
      const text = textLines(node).map(escapeStart).join("\n");
      return text.trim() ? text : "";
    }
  }
}

const blocksText = (nodes: DocNode[]) => nodes.map(blockText).filter(Boolean).join("\n\n");

export const toMarkdown = (doc: DocNode) => blocksText(doc.content ?? []);
