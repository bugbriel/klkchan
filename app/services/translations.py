"""Traduce lo que escribe la gente (DeepL) y guarda el resultado.

Sin `DEEPL_API_KEY` no hace nada. Solo se traduce contenido que ya está publicado, por su
número: nadie puede usar la ruta para traducir texto propio a costa del sitio.
"""
import hashlib
import json
import logging
import re
import time
import urllib.error
import urllib.request
from html import escape, unescape

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Comment, Post, Translation

log = logging.getLogger(__name__)

MAX_ITEMS = 50          # textos por llamada a DeepL
MAX_CHARS = 40_000      # por petición de un visitante
QUOTA_PAUSE = 3600      # segundos sin insistir cuando se agota el cupo del mes
_paused_until = 0.0

# Lo que no se traduce: código, enlaces, menciones, etiquetas y las marcas de spoiler.
_KEEP = re.compile(r"(```.*?```|`[^`\n]+`|https?://\S+|(?<![\w@])@[A-Za-z0-9_]{3,24}|(?<![\w#])#\w+|\|\|)", re.S)
_WORD = re.compile(r"[^\W\d_]+")
_SPANISH = set("que de el la los las y un una es por con para se del lo como pero más este esta qué está mi hay muy cuando porque también ya aquí así eso todo le al".split())
_ENGLISH = set("the and is are of to that it for on with this you was be have not but they what my we just about can from at so if or an how when there your do".split())


def enabled() -> bool:
    return bool(settings.deepl_api_key) and time.monotonic() >= _paused_until


def guess(text: str) -> str | None:
    """Idioma probable entre español e inglés, sin gastar cupo. None si no está claro."""
    words = [w.lower() for w in _WORD.findall(_KEEP.sub(" ", text))]
    es = sum(w in _SPANISH for w in words) + (2 if re.search("[ñ¿¡áéíóú]", text, re.I) else 0)
    en = sum(w in _ENGLISH for w in words)
    if es == en:
        return None
    return "es" if es > en else "en"


def _worth(text: str, lang: str) -> bool:
    words = _WORD.findall(_KEEP.sub(" ", text))
    if len(words) < 2:
        return False
    found = guess(text)
    return found != lang and (found is not None or len(words) >= 4)


def _protect(text: str) -> str:
    parts = _KEEP.split(text)
    return "".join(f"<x>{escape(p, quote=False)}</x>" if i % 2 else escape(p, quote=False) for i, p in enumerate(parts))


def _restore(text: str) -> str:
    return unescape(re.sub(r"</?x\s*/?>", "", text))


def _deepl(texts: list[str], lang: str) -> list[tuple[str, str]]:
    """Devuelve (idioma detectado, traducción) por cada texto."""
    key = settings.deepl_api_key
    host = "api-free.deepl.com" if key.endswith(":fx") else "api.deepl.com"
    body = {
        "text": [_protect(t) for t in texts], "target_lang": "EN-US" if lang == "en" else "ES",
        "tag_handling": "xml", "ignore_tags": ["x"], "preserve_formatting": True, "split_sentences": "1",
    }
    request = urllib.request.Request(
        f"https://{host}/v2/translate", data=json.dumps(body).encode(),
        headers={"Authorization": f"DeepL-Auth-Key {key}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=8) as response:
        rows = json.load(response)["translations"]
    return [(r["detected_source_language"].lower()[:2], _restore(r["text"])) for r in rows]


def _sources(db: Session, post_ids: list[int], comment_ids: list[int]) -> dict[tuple[str, int], tuple[str, str]]:
    found: dict[tuple[str, int], tuple[str, str]] = {}
    if post_ids:
        for p in db.scalars(select(Post).where(Post.id.in_(post_ids), Post.deleted.is_(False))):
            found["post", p.id] = (p.title, p.body)
    if comment_ids:
        stmt = select(Comment).join(Post, Post.id == Comment.post_id).where(
            Comment.id.in_(comment_ids), Comment.deleted.is_(False), Post.deleted.is_(False)
        )
        for c in db.scalars(stmt):
            found["comment", c.id] = ("", c.body)
    return found


def translate(db: Session, lang: str, post_ids: list[int], comment_ids: list[int]) -> dict[tuple[str, int], Translation]:
    """Traducciones disponibles para esos contenidos; pide a DeepL las que falten."""
    global _paused_until
    sources = _sources(db, post_ids, comment_ids)
    rows = {
        (t.kind, t.target_id): t
        for t in db.scalars(select(Translation).where(Translation.lang == lang, Translation.target_id.in_(post_ids + comment_ids)))
    }
    ready, pending, spent = {}, [], 0
    for key, (title, body) in sources.items():
        source_hash = hashlib.sha256(f"{title}\0{body}".encode()).hexdigest()
        row = rows.get(key)
        if row and row.source_hash == source_hash:
            ready[key] = row
            continue
        texts = [t for t in (title, body) if t.strip()]
        size = sum(map(len, texts))
        if not _worth("\n".join(texts), lang) or spent + size > MAX_CHARS:
            continue
        spent += size
        pending.append((key, source_hash, title, body))

    while pending:
        batch, texts = [], []
        while pending and len(texts) + 2 <= MAX_ITEMS:
            item = pending.pop(0)
            batch.append(item)
            texts += [t for t in item[2:] if t.strip()]
        try:
            results = iter(_deepl(texts, lang))
        except urllib.error.HTTPError as error:
            if error.code == 456:  # cupo agotado
                _paused_until = time.monotonic() + QUOTA_PAUSE
            log.warning("DeepL respondió %s", error.code)
            break
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as error:
            log.warning("No se pudo traducir: %s", type(error).__name__)
            break
        for key, source_hash, title, body in batch:
            out = {name: next(results) for name, text in (("title", title), ("body", body)) if text.strip()}
            same = all(detected == lang for detected, _ in out.values())
            row = rows.get(key) or Translation(kind=key[0], target_id=key[1], lang=lang)
            row.source_hash = source_hash
            row.title = None if same or "title" not in out else out["title"][1]
            row.body = None if same or "body" not in out else out["body"][1]
            db.add(row)
            ready[key] = row
        try:
            db.commit()
        except IntegrityError:  # otra visita la guardó a la vez
            db.rollback()
            break
    return {key: row for key, row in ready.items() if row.title or row.body}


def forget(db: Session, kind: str, target_id: int) -> None:
    """Lo que se borra no deja copias traducidas."""
    db.execute(delete(Translation).where(Translation.kind == kind, Translation.target_id == target_id))
