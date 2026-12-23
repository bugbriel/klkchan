import Link from "next/link";
import type { ReactNode } from "react";
import Spoiler from "@/components/Spoiler";
import { SPOILER_PATTERN } from "./spoiler";

// Markdown mínimo y seguro: se construye con elementos de React, nunca con HTML crudo.
const OTHER = /\*\*[^*\n]+\*\*|(?<!\w)__(?![a-z0-9_]+__)[^_\s\n](?:[^_\n]*[^_\s\n])?__(?!\w)|~~[^~\n]+~~|`[^`\n]+`|\*[^*\s][^*\n]*\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<]+|(?<![\w/&])#[\p{L}\p{N}_]+/u;
const INLINE = new RegExp(`(${SPOILER_PATTERN}|${OTHER.source})`, "gu");

function inline(text: string, key: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    const k = `${key}-${i}`;
    if (i % 2 === 0) return part;
    if (part.startsWith("||") || part.startsWith(">!")) return <Spoiler key={k}>{inline(part.slice(2, -2), k)}</Spoiler>;
    if (part.startsWith("**") || part.startsWith("__")) return <strong key={k}>{inline(part.slice(2, -2), k)}</strong>;
    if (part.startsWith("~~")) return <del key={k}>{inline(part.slice(2, -2), k)}</del>;
    if (part.startsWith("`")) return <code key={k} className="md-code">{part.slice(1, -1)}</code>;
    if (part.startsWith("*")) return <em key={k}>{inline(part.slice(1, -1), k)}</em>;
    if (part.startsWith("[")) {
      const m = /^\[([^\]]+)\]\((.+)\)$/.exec(part);
      if (m) return <a key={k} href={m[2]} target="_blank" rel="noopener noreferrer nofollow ugc" className="md-link">{m[1]}</a>;
    }
    if (part.startsWith("#")) return <Link key={k} href={`/tag/${part.slice(1).toLowerCase()}`} className="md-link">{part}</Link>;
    const trimmed = part.replace(/[.,;:!?)]+$/, "");
    return <span key={k}><a href={trimmed} target="_blank" rel="noopener noreferrer nofollow ugc" className="md-link">{trimmed}</a>{part.slice(trimmed.length)}</span>;
  });
}

export default function Markdown({ text, className = "" }: { text: string; className?: string }) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith("```")) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) code.push(lines[i++]);
      i++;
      out.push(<pre key={out.length} className="md-pre"><code>{code.join("\n")}</code></pre>);
    } else if (/^#{1,6}\s+/.test(line)) {
      out.push(<p key={out.length} className="md-heading">{inline(line.replace(/^#{1,6}\s+/, ""), `h${out.length}`)}</p>);
      i++;
    } else if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      out.push(<hr key={out.length} />);
      i++;
    } else if (/^\d+[.)]\s+/.test(line)) {
      const start = parseInt(line, 10);
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\d+[.)]\s+/, ""));
      out.push(<ol key={out.length} start={start} className="md-list md-ordered">{items.map((it, n) => <li key={n}>{inline(it, `o${out.length}-${n}`)}</li>)}</ol>);
    } else if (/^>(?!!)\s?/.test(line)) {
      const q: string[] = [];
      while (i < lines.length && /^>(?!!)\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ""));
      out.push(<blockquote key={out.length} className="md-quote">{inline(q.join("\n"), `q${out.length}`)}</blockquote>);
    } else if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^[-*]\s+/, ""));
      out.push(<ul key={out.length} className="md-list">{items.map((it, n) => <li key={n}>{inline(it, `l${out.length}-${n}`)}</li>)}</ul>);
    } else if (line.trim() === "") {
      i++;
    } else {
      const p: string[] = [lines[i++]];
      while (i < lines.length && lines[i].trim() !== "" && !/^(>(?!!)|[-*]\s|\d+[.)]\s|#{1,6}\s|```)/.test(lines[i])) p.push(lines[i++]);
      out.push(<p key={out.length}>{inline(p.join("\n"), `p${out.length}`)}</p>);
    }
  }
  return <div className={`md ${className}`}>{out}</div>;
}
