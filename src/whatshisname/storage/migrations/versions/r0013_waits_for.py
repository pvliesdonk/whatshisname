# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The ``preferred_username`` a member waits for."""

import sqlalchemy as sa
from alembic import op

revision = "0013"
down_revision = "0012"


def upgrade() -> None:
    """Add the column to members and their versions: nobody waits yet."""
    for table in ("member", "member_version"):
        check = sa.CheckConstraint("waits_for IS NULL OR user_id IS NULL", name="waits_for")
        op.add_column(table, sa.Column("waits_for", sa.Text, check, nullable=True))
