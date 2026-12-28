"use client";
import dynamic from "next/dynamic";
import type { ComponentProps, CSSProperties } from "react";
import { useI18n } from "@/lib/i18n-client";
import type RichTextEditor from "./RichTextEditor";

function Loading() {
  const { t } = useI18n();
  return <div aria-busy="true">
    <div className="editor-toolbar" aria-hidden="true">
      {["B", "I", "S", "❝", "•", "</>", "Spoiler"].map((face, index) => <span key={index} className="editor-tool inline-flex items-center justify-center">{face}</span>)}
    </div>
    <div className="field text-muted" style={{ minHeight: "calc(var(--editor-content-height) + 1.2rem + 2px)" }} role="status">{t("Cargando editor…")}</div>
  </div>;
}

// El editor pesa bastante: se descarga solo cuando hay un cuadro donde escribir.
const DynamicEditor = dynamic(() => import("./RichTextEditor"), { ssr: false, loading: () => <Loading /> });

export default function TextEditor(props: ComponentProps<typeof RichTextEditor>) {
  const style = { "--editor-content-height": `${(props.rows ?? 4) * 1.5}em` } as CSSProperties;
  return <div style={style}><DynamicEditor {...props} /></div>;
}
