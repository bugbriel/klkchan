import Link from "next/link";
import type { ReactNode } from "react";
import Spoiler from "@/components/Spoiler";
import { parseBlocks, type Block, type Inline } from "./markdown-parse";

// Markdown mínimo y seguro: se construye con elementos de React, nunca con HTML crudo.
const external = { target: "_blank", rel: "noopener noreferrer nofollow ugc", className: "md-link" };

function inline(nodes: Inline[]): ReactNode[] {
  return nodes.map((node, key) => {
    switch (node.type) {
      case "text": return node.text;
      case "code": return <code key={key} className="md-code">{node.text}</code>;
      case "url": return <a key={key} href={node.href} {...external}>{node.href}</a>;
      case "tag": return <Link key={key} href={`/tag/${node.text.slice(1).toLowerCase()}`} className="md-link">{node.text}</Link>;
      case "mention": return <Link key={key} href={`/u/${node.user}`} className="md-link">{node.text}</Link>;
      case "link": return <a key={key} href={node.href} {...external}>{inline(node.children)}</a>;
      case "bold": return <strong key={key}>{inline(node.children)}</strong>;
      case "italic": return <em key={key}>{inline(node.children)}</em>;
      case "strike": return <del key={key}>{inline(node.children)}</del>;
      case "spoiler": return <Spoiler key={key}>{inline(node.children)}</Spoiler>;
    }
  });
}

function block(node: Block, key: number): ReactNode {
  switch (node.type) {
    case "paragraph": return <p key={key}>{inline(node.content)}</p>;
    case "heading": return <p key={key} className="md-heading">{inline(node.content)}</p>;
    case "code": return <pre key={key} className="md-pre"><code>{node.text}</code></pre>;
    case "rule": return <hr key={key} />;
    case "quote": return <blockquote key={key} className="md-quote">{node.blocks.map(block)}</blockquote>;
    case "list": {
      const items = node.items.map((item, i) => <li key={i}>{inline(item)}</li>);
      return node.ordered
        ? <ol key={key} start={node.start} className="md-list md-ordered">{items}</ol>
        : <ul key={key} className="md-list">{items}</ul>;
    }
  }
}

export default function Markdown({ text, className = "" }: { text: string; className?: string }) {
  return <div className={`md ${className}`}>{parseBlocks(text).map(block)}</div>;
}
