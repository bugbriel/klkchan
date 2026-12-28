import { EN } from "./i18n-en";

export type Lang = "es" | "en";
export const LANG_KEY = "klk_lang";
export const TITLES = { es: "KLKChan — Aquí se habla de todo", en: "KLKChan — Where everything gets talked about" };

/** Corre antes de pintar: si toca inglés, oculta la página hasta traducirla (3 s como mucho),
 *  para que nadie vea un parpadeo en español. Decide igual que pickLang. */
export const LANG_SCRIPT = `try{var l=localStorage.getItem("klk_lang");if(l!=="es"&&l!=="en"){var a=navigator.languages||[];var k=a.filter(function(x){return /^(es|en)(-|$)/i.test(x)})[0];l=k?k.slice(0,2).toLowerCase():a.length?"en":"es"}if(l==="en"){var d=document.documentElement;d.lang="en";d.setAttribute("data-i18n","pending");setTimeout(function(){d.removeAttribute("data-i18n")},3000)}}catch(e){}`;

/** El idioma elegido a mano manda; si no, el del navegador. Sin ninguna pista, español. */
export function pickLang(choice?: string | null, accept?: string | null): Lang {
  if (choice === "es" || choice === "en") return choice;
  const tags = (accept ?? "").split(",")
    .map(part => { const [tag, q] = part.trim().split(";q="); return { tag: tag.toLowerCase(), q: q === undefined ? 1 : Number(q) || 0 }; })
    .filter(x => x.tag && x.tag !== "*" && x.q > 0)
    .sort((a, b) => b.q - a.q);
  const known = tags.find(x => /^(es|en)(-|$)/.test(x.tag));
  if (known) return known.tag.startsWith("es") ? "es" : "en";
  return tags.length ? "en" : "es"; // quien lee en francés o portugués se apaña mejor en inglés
}

// Mensajes del servidor con una parte variable.
const PATTERNS: [RegExp, string][] = [
  [/^Demasiadas solicitudes\. Intenta de nuevo en (\d+) s\.$/, "Too many requests. Try again in $1 s."],
  [/^Tu cuenta está suspendida: ([\s\S]*)$/, "Your account is suspended: $1"],
  [/^Solo se pueden fijar (\d+) publicaciones por comunidad\. Desfija otra primero\.$/, "You can only pin $1 posts per community. Unpin another one first."],
  [/^La imagen pesa (\S+) MB y el máximo es 4 MB\. Un GIF no se puede reducir aquí\.$/, "The image is $1 MB and the limit is 4 MB. A GIF can't be shrunk here."],
  [/^La imagen pesa (\S+) MB y el máximo es 4 MB\. No pudimos reducirla\.$/, "The image is $1 MB and the limit is 4 MB. We couldn't shrink it."],
  [/^La imagen pesa (\S+) MB y el máximo es 4 MB\.$/, "The image is $1 MB and the limit is 4 MB."],
];

/** Traduce un texto escrito en español. Lo que no está en el diccionario se queda igual. */
export function translate(lang: Lang, text: string, vars?: Record<string, string | number>): string {
  let out = text.replace(/^Value error, /, ""); // prefijo que añade la validación del servidor
  if (lang === "en") {
    const pattern = EN[out] === undefined ? PATTERNS.find(([re]) => re.test(out)) : undefined;
    out = pattern ? out.replace(pattern[0], pattern[1]) : EN[out] ?? out;
  }
  return vars ? out.replace(/\{(\w+)\}/g, (whole, key) => String(vars[key] ?? whole)) : out;
}

/** Formatea un contador en el idioma activo. */
export function translateCount(lang: Lang, n: number, one: string, many: string): string {
  return `${n} ${translate(lang, n === 1 ? one : many)}`;
}
