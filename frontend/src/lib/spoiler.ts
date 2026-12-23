// Spoilers: ||texto|| (como Discord) o >!texto!< (como Reddit). Mismas reglas que app/core/text.py.
export const SPOILER_PATTERN = String.raw`\|\|(?!\s)[\s\S]+?(?<!\s)\|\||>!(?!\s)[\s\S]+?(?<!\s)!<`;

/** Para resúmenes y vistas previas, donde no se puede tocar para revelar. */
export const hideSpoilers = (text: string) => text.replace(new RegExp(SPOILER_PATTERN, "g"), "[spoiler]");
