// Las etiquetas ya salen como chips: se ocultan las líneas finales que solo las repiten.
export function stripTrailingTags(body: string): string {
  const lines = body.split("\n");
  while (lines.length && /^\s*(#[\p{L}\p{N}_]+[\s,]*)*$/u.test(lines[lines.length - 1])) lines.pop();
  return lines.join("\n");
}
