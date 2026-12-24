"""Traducción de publicaciones y comentarios, con un DeepL de mentira."""
import io
import json
import urllib.error

import pytest

from app.core.config import settings
from app.models import Translation
from app.services import translations
from tests.helpers import API, make_post, signup

SPANISH = "Se fue la luz en todo el barrio y no hay quien aguante el calor"
ENGLISH = "The power is out and it is very hot in the whole neighborhood"


@pytest.fixture
def deepl(monkeypatch):
    """Sustituye la llamada HTTP: «traduce» anteponiendo el idioma pedido."""
    calls = []
    monkeypatch.setattr(settings, "deepl_api_key", "clave-de-prueba:fx")
    monkeypatch.setattr(translations, "_paused_until", 0.0)

    def fake(request, timeout):
        sent = json.loads(request.data)
        calls.append({"url": request.full_url, **sent})
        target = sent["target_lang"][:2]
        source = "ES" if target == "EN" else "EN"
        rows = [{"detected_source_language": source, "text": f"[{target}] {text}"} for text in sent["text"]]
        return io.BytesIO(json.dumps({"translations": rows}).encode())

    monkeypatch.setattr(translations.urllib.request, "urlopen", fake)
    return calls


def _ask(client, lang, **ids):
    r = client.post(f"{API}/translations", json={"lang": lang, **ids}, headers={"X-KLK-CSRF": "1"})
    assert r.status_code == 200, r.text
    return r.json()


def test_without_a_key_nothing_happens(client):
    post = make_post(client, signup(client, "sin_clave"), title="Apagón", body=SPANISH)
    assert _ask(client, "en", posts=[post["id"]]) == {"enabled": False, "posts": {}, "comments": {}}


def test_translates_once_keeps_names_and_links_and_skips_the_readers_own_language(client, deepl):
    author = signup(client, "lucia")
    body = f"{SPANISH} @pedro_01 #apagón https://ejemplo.do/a?b=1&c=2 ||y nadie avisa||"
    post = make_post(client, author, title="Se fue la luz", body=body)
    comment = client.post(f"{API}/posts/{post['id']}/comments", headers=author, json={"body": ENGLISH}).json()

    first = _ask(client, "en", posts=[post["id"]], comments=[comment["id"]])
    translated = first["posts"][str(post["id"])]
    assert translated["title"] == "[EN] Se fue la luz"
    assert translated["body"] == f"[EN] {body}"  # menciones, etiquetas, enlaces y spoilers intactos
    assert first["comments"] == {}  # ya estaba en inglés: ni se manda
    assert len(deepl) == 1 and deepl[0]["url"].startswith("https://api-free.deepl.com/")
    assert "<x>@pedro_01</x>" in deepl[0]["text"][1] and "<x>https://ejemplo.do/a?b=1&amp;c=2</x>" in deepl[0]["text"][1]

    assert _ask(client, "en", posts=[post["id"]]) == {"enabled": True, "posts": first["posts"], "comments": {}}
    assert len(deepl) == 1  # la segunda vez sale de lo guardado

    # Quien lee en español recibe el comentario en inglés traducido, y no la publicación.
    spanish = _ask(client, "es", posts=[post["id"]], comments=[comment["id"]])
    assert spanish["posts"] == {} and spanish["comments"][str(comment["id"])]["body"] == f"[ES] {ENGLISH}"


def test_edits_are_translated_again_and_deletions_leave_no_copy(client, deepl):
    author = signup(client, "marcos")
    post = make_post(client, author, title="Se fue la luz", body=SPANISH)
    _ask(client, "en", posts=[post["id"]])
    client.patch(f"{API}/posts/{post['id']}", headers=author, json={"body": SPANISH + " otra vez"})
    assert _ask(client, "en", posts=[post["id"]])["posts"][str(post["id"])]["body"].endswith("otra vez")
    assert len(deepl) == 2

    client.delete(f"{API}/posts/{post['id']}", headers=author)
    assert _ask(client, "en", posts=[post["id"]])["posts"] == {}
    assert _count(client, Translation) == 0


def _count(client, model):
    from sqlalchemy import func, select

    from app.api.deps import get_db

    session = next(client.app.dependency_overrides.get(get_db, get_db)())
    return session.scalar(select(func.count(model.id)))


def test_when_the_quota_runs_out_the_originals_stay_and_it_stops_asking(client, deepl, monkeypatch):
    calls = []

    def exhausted(request, timeout):
        calls.append(1)
        raise urllib.error.HTTPError(request.full_url, 456, "quota", {}, None)

    monkeypatch.setattr(translations.urllib.request, "urlopen", exhausted)
    post = make_post(client, signup(client, "rosa"), title="Se fue la luz", body=SPANISH)
    assert _ask(client, "en", posts=[post["id"]])["posts"] == {}
    assert _ask(client, "en", posts=[post["id"]])["enabled"] is False
    assert len(calls) == 1
