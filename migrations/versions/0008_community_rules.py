"""community_rules

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-21 20:00:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: Union[str, None] = "0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("communities", sa.Column("rules", sa.String(length=2000), nullable=False, server_default=""))


def downgrade() -> None:
    op.drop_column("communities", "rules")
