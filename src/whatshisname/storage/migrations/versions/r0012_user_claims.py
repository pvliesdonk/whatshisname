# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The names the login service gives each user."""

import sqlalchemy as sa
from alembic import op

revision = "0012"
down_revision = "0011"


def upgrade() -> None:
    """Make the table, empty: a user from before gets a row at their next login."""
    op.create_table(
        "user_claims",
        sa.Column("user_id", sa.LargeBinary, nullable=False),
        sa.Column("name", sa.Text, nullable=True),
        sa.Column("preferred_username", sa.Text, nullable=True),
        sa.Column("logged_in_at", sa.Text, nullable=False),
        sa.PrimaryKeyConstraint("user_id"),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"]),
        sa.CheckConstraint("length(user_id) = 16", name="user_id"),
        sa.CheckConstraint(
            "logged_in_at IS strftime('%Y-%m-%dT%H:%M:%fZ', logged_in_at)",
            name="logged_in_at",
        ),
        sqlite_strict=True,
    )
