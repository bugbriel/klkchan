import type { ReactNode } from "react";

// Los títulos aplican negrita y cursiva y ocultan los símbolos. Sin enlaces (van dentro de uno).
// Mismas reglas que app/core/text.py: "C#", "a*b", "2**10" o "__init__" se quedan como están.
const EMPHASIS = /(?<![\p{L}\p{N}_*])(\*\*\*(?![\s*])[^*\n]+?(?<![\s*])\*\*\*(?![\p{L}\p{N}_*])|\*\*(?![\s*])[^\n]+?(?<![\s*])\*\*(?![\p{L}\p{N}_*])|__(?![\s_]|[a-z0-9_]+__(?![\p{L}\p{N}_]))[^\n]+?(?<![\s_])__(?![\p{L}\p{N}_])|(?<!\.)\*(?![\s*./])[^*\n]+?(?<![\s*./])\*(?![\p{L}\p{N}_*]))/gu;

const marker = (part: string) => (part.startsWith("***") ? 3 : part.startsWith("**") || part.startsWith("__") ? 2 : 1);
const withoutHeading = (text: string) => text.replace(/^\s*#{1,6}\s+/, "");

function parts(text: string, key: string): ReactNode[] {
  return text.split(EMPHASIS).map((part, i) => {
    if (i % 2 === 0) return part;
    const n = marker(part);
    const inner = parts(part.slice(n, -n), `${key}-${i}`);
    if (n === 1) return <em key={`${key}-${i}`}>{inner}</em>;
    return <strong key={`${key}-${i}`}>{n === 3 ? <em>{inner}</em> : inner}</strong>;
  });
}

export function formatTitle(title: string): ReactNode {
  return <>{parts(withoutHeading(title), "t")}</>;
}

/** Para compartir y textos sin formato. */
export function plainTitle(title: string): string {
  let text = withoutHeading(title);
  let previous = "";
  while (text !== previous) {
    previous = text;
    text = text.split(EMPHASIS).map((part, i) => (i % 2 ? part.slice(marker(part), -marker(part)) : part)).join("");
  }
  return text;
}
