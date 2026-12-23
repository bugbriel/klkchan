"""Los títulos son texto plano: se les quita el Markdown pegado desde chats de IA."""
import re

# Solo marcas emparejadas y pegadas al texto: "C#", "a*b", "2**10" o "#tema" no se tocan.
_EMPHASIS = [
    re.compile(r"(?<![\w*])\*\*\*(?![\s*])([^*\n]+?)(?<![\s*])\*\*\*(?![\w*])"),
    re.compile(r"(?<![\w*])\*\*(?![\s*])([^\n]+?)(?<![\s*])\*\*(?![\w*])"),
    # "__init__" es un identificador, no negrita.
    re.compile(r"(?<!\w)__(?![\s_]|[a-z0-9_]+__(?!\w))([^\n]+?)(?<![\s_])__(?!\w)"),
    re.compile(r"(?<![\w*.])\*(?![\s*./])([^*\n]+?)(?<![\s*./])\*(?![\w*])"),
]
_HEADING = re.compile(r"^\s*#{1,6}\s+")
# Mismas reglas que frontend/src/lib/markdown-parse.ts: ||texto|| o >!texto!<
_SPOILER = re.compile(r"\|\|(?!\s)[\s\S]+?(?<!\s)\|\||>!(?!\s)[\s\S]+?(?<!\s)!<")


_ESCAPE = re.compile(r"\\([\\`*_~|#>\-.)\[<!])")


def unescape(text: str) -> str:
    """Quita las barras con las que el editor marca un símbolo como texto normal."""
    return _ESCAPE.sub(r"\1", text)


def hide_spoilers(text: str) -> str:
    """Para resúmenes y etiquetas: lo oculto no debe verse fuera de la publicación."""
    return _SPOILER.sub("[spoiler]", text)


def plain_title(title: str) -> str:
    text = title
    while True:
        previous = text
        text = _HEADING.sub("", text)
        for pattern in _EMPHASIS:
            text = pattern.sub(r"\1", text)
        if text == previous:
            return text.strip() or title
