"""Mensajes privados entre dos cuentas. No se traducen ni salen del sitio."""
from datetime import timedelta

from sqlalchemy import and_, case, delete, func, or_, select, update
from sqlalchemy.orm import Session

from app import schemas as s
from app.core.clock import utcnow
from app.core.errors import BadRequest, Forbidden, NotFound
from app.models import Message, User, UserBlock
from app.services import site_settings

PAGE = 50
NEW_PEOPLE_PER_DAY = 20  # freno al envío masivo a desconocidos


def _person(db: Session, me: User, username: str) -> User:
    other = db.scalar(select(User).where(func.lower(User.username) == username.lower()))
    if other is None:
        raise NotFound("Usuario no encontrado")
    if other.id == me.id:
        raise BadRequest("No puedes escribirte a ti mismo")
    return other


def _between(a: int, b: int):
    return or_(and_(Message.sender_id == a, Message.recipient_id == b), and_(Message.sender_id == b, Message.recipient_id == a))


def _blocked(db: Session, blocker: int, blocked: int) -> bool:
    return db.get(UserBlock, (blocker, blocked)) is not None


def _blocked_by(me: User):
    return select(UserBlock.blocked_id).where(UserBlock.blocker_id == me.id)


def _user_out(u: User) -> s.ChatUserOut:
    return s.ChatUserOut(username=u.username, display_name=u.display_name, avatar_url=u.avatar_url, is_verified=u.is_verified)


def _message_out(m: Message, me: User) -> s.MessageOut:
    return s.MessageOut(id=m.id, mine=m.sender_id == me.id, body=m.body, created_at=m.created_at)


def unread_count(db: Session, me: User) -> int:
    return db.scalar(select(func.count(Message.id)).where(
        Message.recipient_id == me.id, Message.read_at.is_(None), Message.sender_id.not_in(_blocked_by(me))
    )) or 0


def conversations(db: Session, me: User) -> list[s.ConversationOut]:
    # La subconsulta evita que PostgreSQL vea dos expresiones distintas al agrupar.
    mine = select(
        Message.id.label("id"),
        case((Message.sender_id == me.id, Message.recipient_id), else_=Message.sender_id).label("other"),
        case((and_(Message.recipient_id == me.id, Message.read_at.is_(None)), 1), else_=0).label("unread"),
    ).where(or_(Message.sender_id == me.id, Message.recipient_id == me.id)).subquery()
    rows = db.execute(
        select(mine.c.other, func.max(mine.c.id).label("last"), func.sum(mine.c.unread).label("unread"))
        .group_by(mine.c.other).order_by(func.max(mine.c.id).desc()).limit(PAGE)
    ).all()
    if not rows:
        return []
    people = {u.id: u for u in db.scalars(select(User).where(User.id.in_([r.other for r in rows])))}
    last = {m.id: m for m in db.scalars(select(Message).where(Message.id.in_([r.last for r in rows])))}
    blocked = set(db.scalars(_blocked_by(me)))
    return [
        s.ConversationOut(user=_user_out(people[r.other]), last=_message_out(last[r.last], me), unread=0 if r.other in blocked else int(r.unread))
        for r in rows
    ]


def thread(db: Session, me: User, username: str, after: int | None) -> s.ThreadOut:
    """Los últimos mensajes, o los posteriores a `after`. Lo recibido queda leído."""
    other = _person(db, me, username)
    query = select(Message).where(_between(me.id, other.id))
    if after:
        rows = list(db.scalars(query.where(Message.id > after).order_by(Message.id).limit(PAGE)))
    else:
        rows = list(db.scalars(query.order_by(Message.id.desc()).limit(PAGE)))[::-1]
    if any(m.recipient_id == me.id and m.read_at is None for m in rows):  # sin escribir en cada consulta
        db.execute(update(Message).where(
            Message.sender_id == other.id, Message.recipient_id == me.id, Message.read_at.is_(None)
        ).values(read_at=utcnow()))
        db.commit()
    return s.ThreadOut(user=_user_out(other), blocked=_blocked(db, me.id, other.id), messages=[_message_out(m, me) for m in rows])


def send(db: Session, me: User, username: str, body: str) -> s.MessageOut:
    site_settings.ensure_can_write(db, me)
    other = _person(db, me, username)
    body = body.strip()
    if not body:
        raise BadRequest("El mensaje no puede quedar vacío")
    if other.suspended_at is not None or other.deleted_at is not None or _blocked(db, other.id, me.id) or _blocked(db, me.id, other.id):
        raise Forbidden("No puedes enviar mensajes a esta persona")  # sin decir quién bloqueó a quién
    if not me.is_admin and not db.scalar(select(Message.id).where(_between(me.id, other.id)).limit(1)):
        since = utcnow() - timedelta(days=1)
        started = db.scalar(select(func.count(func.distinct(Message.recipient_id))).where(
            Message.sender_id == me.id, Message.created_at > since
        )) or 0
        if started >= NEW_PEOPLE_PER_DAY:
            raise Forbidden("Abriste muchas conversaciones hoy. Inténtalo mañana.")
    message = Message(sender_id=me.id, recipient_id=other.id, body=body)
    db.add(message)
    db.commit()
    return _message_out(message, me)


def set_block(db: Session, me: User, username: str, blocked: bool) -> None:
    other = _person(db, me, username)
    if blocked and not _blocked(db, me.id, other.id):
        db.add(UserBlock(blocker_id=me.id, blocked_id=other.id))
    elif not blocked:
        db.execute(delete(UserBlock).where(UserBlock.blocker_id == me.id, UserBlock.blocked_id == other.id))
    db.commit()
