"""Feed "Para ti": regresión logística ponderada por tiempo de lectura.

Cada lectura es un ejemplo. Positivo si la persona se quedó (>= GLANCE_MS), con peso creciente
según el tiempo; negativo si pasó de largo. Se entrena en el momento con sus últimas lecturas.
"""
import math

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

from app.core.clock import utcnow
from app.core.embeddings import embed
from app.models import Post, PostRead, User
from app.services import feed

GLANCE_MS = 3000
MAX_MS = 10 * 60 * 1000
HISTORY = 200
CANDIDATES = 200
EPOCHS, RATE, L2 = 25, 0.5, 0.02


def record(db: Session, user: User, reads: list[tuple[int, int]]) -> None:
    totals: dict[int, int] = {}
    for post_id, ms in reads:
        totals[post_id] = totals.get(post_id, 0) + ms
    valid = set(db.scalars(select(Post.id).where(Post.id.in_(totals), Post.deleted.is_(False))))
    rows = {
        r.post_id: r
        for r in db.scalars(select(PostRead).where(PostRead.user_id == user.id, PostRead.post_id.in_(valid)))
    }
    for post_id in valid:
        row = rows.get(post_id)
        if row is None:
            row = PostRead(user_id=user.id, post_id=post_id, ms=0)
            db.add(row)
        row.ms = min(MAX_MS, row.ms + totals[post_id])
        row.updated_at = utcnow()
    db.commit()


def forget(db: Session, user: User) -> None:
    db.execute(delete(PostRead).where(PostRead.user_id == user.id))
    db.commit()


def vector(post: Post) -> dict[int, float]:
    return embed(
        [
            (post.title, 2.0),
            (post.body[:2000], 1.0),
            (" ".join(t.name for t in post.tags), 2.0),
            (f"comunidad{post.community.slug.replace('-', '')}", 3.0),
        ]
    )


def _sigmoid(x: float) -> float:
    return 1 / (1 + math.exp(-max(-30.0, min(30.0, x))))


def train(examples: list[tuple[dict[int, float], int]]) -> tuple[dict[int, float], float]:
    """Minimiza la entropía cruzada ponderada por tiempo de lectura (con regularización L2)."""
    weights: dict[int, float] = {}
    bias = 0.0
    for _ in range(EPOCHS):
        for x, ms in examples:
            label = 1.0 if ms >= GLANCE_MS else 0.0
            sample = 1.0 + math.log1p(ms / 1000) if label else 1.0
            guess = _sigmoid(bias + sum(weights.get(k, 0.0) * v for k, v in x.items()))
            step = RATE * sample * (label - guess) / 3
            bias += step * 0.3
            for k, v in x.items():
                weights[k] = weights.get(k, 0.0) * (1 - RATE * L2) + step * v
    return weights, bias


def for_you(db: Session, user: User, limit: int = 20, offset: int = 0) -> list[Post]:
    limit, offset = max(1, min(limit, feed.MAX_PAGE)), max(0, offset)
    with_text = (selectinload(Post.tags), selectinload(Post.community))
    history = db.execute(
        select(PostRead.post_id, PostRead.ms)
        .where(PostRead.user_id == user.id)
        .order_by(PostRead.updated_at.desc())
        .limit(HISTORY)
    ).all()
    seen = dict((pid, ms) for pid, ms in history)
    if not seen:  # sin datos todavía: lo que está en tendencia
        return feed.public_timeline(db, sort="hot", limit=limit, offset=offset)

    read_posts = db.scalars(select(Post).options(*with_text).where(Post.id.in_(seen))).all()
    weights, bias = train([(vector(p), seen[p.id]) for p in sorted(read_posts, key=lambda p: p.id)])
    candidates = db.scalars(
        select(Post)
        .options(*with_text)
        .where(Post.deleted.is_(False), Post.author_id != user.id)
        .order_by(Post.id.desc())
        .limit(CANDIDATES)
    ).all()

    def rank(post: Post) -> float:
        taste = _sigmoid(bias + sum(weights.get(k, 0.0) * v for k, v in vector(post).items()))
        fresh = feed.hot_rank(post.score, post.created_at) ** 0.25  # que lo viejo no domine
        already = 0.25 if seen.get(post.id, 0) >= GLANCE_MS else 1.0  # lo ya leído baja
        return taste * fresh * already

    return sorted(candidates, key=rank, reverse=True)[offset : offset + limit]
