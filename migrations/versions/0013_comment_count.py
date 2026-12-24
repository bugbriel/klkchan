"""recount comments without the deleted ones

Revision ID: 0013
Revises: 0012
Create Date: 2026-12-23 21:30:00
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0013"
down_revision: Union[str, None] = "0012"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_COUNT = "UPDATE posts SET comment_count = (SELECT COUNT(*) FROM comments WHERE comments.post_id = posts.id{})"


def upgrade() -> None:
    op.execute(_COUNT.format(" AND NOT comments.deleted"))


def downgrade() -> None:
    op.execute(_COUNT.format(""))
