import type { ClipboardEvent } from "react";
import { api } from "./api";
import { fitImage } from "./image";

/** Reduce la imagen si hace falta, la sube y devuelve su dirección. */
export async function uploadImage(file: File): Promise<string> {
  const data = new FormData();
  data.append("file", await fitImage(file));
  return (await api<{ url: string }>("/uploads", { method: "POST", body: data })).url;
}

/** La imagen que se está pegando desde el portapapeles, si la hay. */
export function pastedImage(event: ClipboardEvent): File | null {
  const item = Array.from(event.clipboardData.items).find(i => i.kind === "file" && i.type.startsWith("image/"));
  return item?.getAsFile() ?? null;
}
