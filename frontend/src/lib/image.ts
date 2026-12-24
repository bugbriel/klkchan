// Las fotos del teléfono suelen pasar del límite de subida: se reducen aquí antes de enviarlas.
export const MAX_UPLOAD = 4 * 1024 * 1024;
const SIZES = [[2048, 0.85], [1600, 0.8], [1200, 0.75]] as const;

const megas = (bytes: number) => (bytes / 1024 / 1024).toFixed(1);

export async function fitImage(file: File): Promise<File> {
  if (file.size <= MAX_UPLOAD) return file;
  const tooBig = `La imagen pesa ${megas(file.size)} MB y el máximo es 4 MB.`;
  if (file.type === "image/gif") throw new Error(`${tooBig} Un GIF no se puede reducir aquí.`);
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { throw new Error(`${tooBig} No pudimos reducirla.`); }
  try {
    for (const [side, quality] of SIZES) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext("2d");
      if (!context) break;
      context.fillStyle = "#fff"; // el JPEG no tiene transparencia
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, "image/jpeg", quality));
      if (blob && blob.size <= MAX_UPLOAD) return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    }
  } finally { bitmap.close(); }
  throw new Error(tooBig);
}
