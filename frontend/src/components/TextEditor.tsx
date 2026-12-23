import dynamic from "next/dynamic";

// El editor pesa bastante: se descarga solo cuando hay un cuadro donde escribir.
export default dynamic(() => import("./RichTextEditor"), {
  ssr: false,
  loading: () => <div className="field min-h-24 text-muted" aria-busy="true">Cargando editor…</div>,
});
