"""@usuario dentro de una publicación o un comentario."""
import re

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.text import unescape
from app.models import User
from app.services.notifications import notify

MAX_MENTIONS = 5  # que un solo mensaje no sirva para avisar a medio foro

_CODE = re.compile(r"```[\s\S]*?(```|$)|`[^`\n]*`")
# Ni correos (a@b.com), ni rutas de enlaces (/@autor). Igual que markdown-parse.ts.
_MENTION = re.compile(r"(?<![\w@./-])@([A-Za-z0-9_]{3,24})(?![\w@]|\.\w)")


def mentioned_names(text: str) -> list[str]:
    names = _MENTION.findall(unescape(_CODE.sub(" ", text)))
    return list(dict.fromkeys(name.lower() for name in names))


def notify_mentions(db: Session, actor: User, text: str, post_id: int, comment_id: int | None, skip: int | None = None) -> None:
    """Crea los avisos (sin confirmar la transacción). `skip` ya recibe otro aviso por lo mismo."""
    names = mentioned_names(text)
    if not names:
        return
    found = dict(db.execute(select(func.lower(User.username), User.id).where(func.lower(User.username).in_(names[:20]))).all())
    recipients = [found[n] for n in names if n in found and found[n] not in (actor.id, skip)]
    for user_id in recipients[:MAX_MENTIONS]:
        notify(db, user_id, actor.id, "mention", post_id, comment_id)
