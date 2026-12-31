"""account deletion

Revision ID: 0020
Revises: 0019
Create Date: 2026-12-31 00:00:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0020"
down_revision: Union[str, None] = "0019"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("former_username_hash", sa.String(64), nullable=True))
    op.create_index("ix_users_former_username_hash", "users", ["former_username_hash"])


def downgrade() -> None:
    op.drop_index("ix_users_former_username_hash", table_name="users")
    op.drop_column("users", "former_username_hash")
    op.drop_column("users", "deleted_at")
