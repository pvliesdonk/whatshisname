# SPDX-FileCopyrightText: 2027 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Whether a list nests its entities."""

import sqlalchemy as sa
from alembic import op

revision = "0014"
down_revision = "0013"


def upgrade() -> None:
    """Add the column to lists and their versions: off in every one that is there."""
    for table in ("list", "list_version"):
        check = sa.CheckConstraint("has_nesting IN (0, 1)", name="has_nesting")
        off = sa.text("0")
        op.add_column(
            table, sa.Column("has_nesting", sa.Integer, check, nullable=False, server_default=off)
        )
