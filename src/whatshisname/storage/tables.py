# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Every table of the notebook's database, declared once, on ``METADATA``.

How to add one, and what is checked of it, is in ``docs/design/storage.md``,
Adding a table. All but ``GENERATION``, ``LOGIN_SESSION`` and ``USER_CLAIMS``
are written through ``whatshisname.storage.changes``.
"""

from typing import Final

from sqlalchemy import (
    CheckConstraint,
    Column,
    ForeignKeyConstraint,
    Index,
    Integer,
    LargeBinary,
    MetaData,
    PrimaryKeyConstraint,
    Table,
    Text,
    UniqueConstraint,
    text,
)

from whatshisname.storage.values import date_column, identifier_column, moment_column

METADATA: Final = MetaData(
    # Each name holds every column, since a key within a campaign starts with
    # the campaign's: the first column alone would give two keys one name.
    naming_convention={
        "pk": "pk_%(table_name)s",
        "fk": "fk_%(table_name)s_%(column_0_N_name)s",
        "uq": "uq_%(table_name)s_%(column_0_N_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
        "ix": "ix_%(table_name)s_%(column_0_N_name)s",
    }
)
"""What the tables are declared on. It names every constraint and index.

A CHECK needs a word of its own for its name.
"""


def _yes_or_no(name: str) -> Column[int]:
    """Declare a column that holds 1 for yes or 0 for no, with the CHECK that says so."""
    return Column(name, Integer, CheckConstraint(f"{name} IN (0, 1)", name=name), nullable=False)


def _has_nesting() -> Column[int]:
    """Declare whether the app shows which of a list's entities is below which.

    With a default, since SQLite adds no other column that is never null. What
    adds a list says the value all the same.
    """
    yes_or_no = CheckConstraint("has_nesting IN (0, 1)", name="has_nesting")
    return Column("has_nesting", Integer, yes_or_no, nullable=False, server_default=text("0"))


def _waits_for() -> Column[str]:
    """Declare the ``preferred_username`` a member waits for, whom no user is linked to then."""
    neither_or_one = CheckConstraint("waits_for IS NULL OR user_id IS NULL", name="waits_for")
    return Column("waits_for", Text, neither_or_one)


USER: Final = Table(
    "user",
    METADATA,
    identifier_column("id"),
    Column("issuer", Text, nullable=False),
    Column("subject", Text, nullable=False),
    PrimaryKeyConstraint("id"),
    UniqueConstraint("issuer", "subject"),
    sqlite_strict=True,
)
"""Who has logged in: the login service that says so, and its name for them."""

CHANGE: Final = Table(
    "change",
    METADATA,
    # Without AUTOINCREMENT the next number is one past the largest, and no
    # change is ever removed.
    Column("number", Integer, nullable=False),
    # No key to the campaign: the versions a change made hold it (storage.md,
    # The tables of the history).
    identifier_column("campaign_id", nullable=True),
    identifier_column("user_id", nullable=True),
    moment_column("moment"),
    # What recognises the request when it is sent again (storage.md, A request
    # that arrives twice). They are no fact of the change, and nothing that
    # shows the history reads them.
    identifier_column("request_id", nullable=True),
    Column(
        "request_fingerprint",
        LargeBinary,
        CheckConstraint("length(request_fingerprint) = 32", name="request_fingerprint"),
    ),
    PrimaryKeyConstraint("number"),
    # What a version in a campaign points at, so that it cannot belong to a
    # change of another campaign's history.
    UniqueConstraint("number", "campaign_id"),
    ForeignKeyConstraint(["user_id"], ["user.id"]),
    Index(None, "user_id", "request_id", unique=True, sqlite_where=text("request_id IS NOT NULL")),
    sqlite_strict=True,
)
"""Every change, numbered in the order of the commits.

Its campaign is null in the notebook's own history, its user when the notebook
itself made it, and what is kept of the request when it added nothing.
"""

USER_VERSION: Final = Table(
    "user_version",
    METADATA,
    identifier_column("id"),
    Column("issuer", Text, nullable=False),
    Column("subject", Text, nullable=False),
    Column("change_number", Integer, nullable=False, index=True),
    _yes_or_no("removed"),
    PrimaryKeyConstraint("id", "change_number"),
    ForeignKeyConstraint(["change_number"], ["change.number"]),
    sqlite_strict=True,
)
"""Each user as each change that touched them left them."""

CAMPAIGN: Final = Table(
    "campaign",
    METADATA,
    identifier_column("id"),
    Column("name", Text, nullable=False),
    _yes_or_no("archived"),
    Column("first_session_number", Integer, nullable=False),
    PrimaryKeyConstraint("id"),
    sqlite_strict=True,
)
"""Each campaign. Everything in one names it with ``campaign_id``."""

CAMPAIGN_VERSION: Final = Table(
    "campaign_version",
    METADATA,
    identifier_column("id"),
    Column("name", Text, nullable=False),
    _yes_or_no("archived"),
    Column("first_session_number", Integer, nullable=False),
    Column("change_number", Integer, nullable=False, index=True),
    _yes_or_no("removed"),
    PrimaryKeyConstraint("id", "change_number"),
    # Its own id is its campaign, so that the change which makes a campaign is
    # in that campaign's history too.
    ForeignKeyConstraint(["change_number", "id"], ["change.number", "change.campaign_id"]),
    sqlite_strict=True,
)
"""Each campaign as each change that touched it left it."""

LIST: Final = Table(
    "list",
    METADATA,
    identifier_column("id"),
    identifier_column("campaign_id"),
    Column("name", Text, nullable=False),
    # Its place among the campaign's lists, from 1.
    Column("place", Integer, nullable=False),
    _yes_or_no("has_checkbox"),
    _yes_or_no("archived"),
    _has_nesting(),
    PrimaryKeyConstraint("id"),
    # What anything in a list points at, so that it is in the list's campaign.
    UniqueConstraint("campaign_id", "id"),
    ForeignKeyConstraint(["campaign_id"], ["campaign.id"]),
    sqlite_strict=True,
)
"""Each campaign's lists."""

LIST_VERSION: Final = Table(
    "list_version",
    METADATA,
    identifier_column("id"),
    identifier_column("campaign_id"),
    Column("name", Text, nullable=False),
    Column("place", Integer, nullable=False),
    _yes_or_no("has_checkbox"),
    _yes_or_no("archived"),
    Column("change_number", Integer, nullable=False, index=True),
    _yes_or_no("removed"),
    _has_nesting(),
    PrimaryKeyConstraint("id", "change_number"),
    ForeignKeyConstraint(["change_number", "campaign_id"], ["change.number", "change.campaign_id"]),
    sqlite_strict=True,
)
"""Each list as each change that touched it left it."""

MEMBER: Final = Table(
    "member",
    METADATA,
    identifier_column("id"),
    identifier_column("campaign_id"),
    Column("name", Text, nullable=False),
    # Null for a member without a user.
    identifier_column("user_id", nullable=True),
    _yes_or_no("archived"),
    # Null for a member who waits for nobody. Added later, so it stands last.
    _waits_for(),
    PrimaryKeyConstraint("id"),
    # What anything of a member's points at, so that it is in the member's campaign.
    UniqueConstraint("campaign_id", "id"),
    # A user has at most one member in a campaign. SQLite takes two nulls for
    # different, so any number of members may have no user.
    UniqueConstraint("campaign_id", "user_id"),
    ForeignKeyConstraint(["campaign_id"], ["campaign.id"]),
    ForeignKeyConstraint(["user_id"], ["user.id"]),
    sqlite_strict=True,
)
"""Each campaign's members, who together are its roster."""

MEMBER_VERSION: Final = Table(
    "member_version",
    METADATA,
    identifier_column("id"),
    identifier_column("campaign_id"),
    Column("name", Text, nullable=False),
    identifier_column("user_id", nullable=True),
    _yes_or_no("archived"),
    Column("change_number", Integer, nullable=False, index=True),
    _yes_or_no("removed"),
    _waits_for(),
    PrimaryKeyConstraint("id", "change_number"),
    ForeignKeyConstraint(["change_number", "campaign_id"], ["change.number", "change.campaign_id"]),
    sqlite_strict=True,
)
"""Each member as each change that touched them left them."""

ENTITY: Final = Table(
    "entity",
    METADATA,
    identifier_column("id"),
    identifier_column("campaign_id"),
    identifier_column("list_id"),
    Column("title", Text, nullable=False),
    Column("summary", Text, nullable=False),
    # Null for an entity without a parent.
    identifier_column("parent_id", nullable=True),
    _yes_or_no("deleted"),
    PrimaryKeyConstraint("id"),
    # What anything about an entity points at, so that it is in the entity's campaign.
    UniqueConstraint("campaign_id", "id"),
    # What a parent is pointed at by, so that it is in the same list.
    UniqueConstraint("campaign_id", "list_id", "id"),
    ForeignKeyConstraint(["campaign_id"], ["campaign.id"]),
    ForeignKeyConstraint(["campaign_id", "list_id"], ["list.campaign_id", "list.id"]),
    # Checked at the commit: a move takes the entities below along one by one.
    ForeignKeyConstraint(
        ["campaign_id", "list_id", "parent_id"],
        ["entity.campaign_id", "entity.list_id", "entity.id"],
        deferrable=True,
        initially="DEFERRED",
    ),
    sqlite_strict=True,
)
"""Each campaign's entities, each in one list."""

ENTITY_VERSION: Final = Table(
    "entity_version",
    METADATA,
    identifier_column("id"),
    identifier_column("campaign_id"),
    identifier_column("list_id"),
    Column("title", Text, nullable=False),
    Column("summary", Text, nullable=False),
    identifier_column("parent_id", nullable=True),
    _yes_or_no("deleted"),
    Column("change_number", Integer, nullable=False, index=True),
    _yes_or_no("removed"),
    PrimaryKeyConstraint("id", "change_number"),
    ForeignKeyConstraint(["change_number", "campaign_id"], ["change.number", "change.campaign_id"]),
    sqlite_strict=True,
)
"""Each entity as each change that touched it left it."""

SESSION: Final = Table(
    "session",
    METADATA,
    identifier_column("id"),
    identifier_column("campaign_id"),
    date_column("date"),
    # Null for a session without a title.
    Column("title", Text),
    # Its place among the campaign's sessions of the same date. No number: that
    # is worked out from the order.
    Column("place", Integer, nullable=False),
    PrimaryKeyConstraint("id"),
    # What anything of a session points at, so that it is in the session's campaign.
    UniqueConstraint("campaign_id", "id"),
    # So that the order of a campaign's sessions leaves no two of them equal.
    UniqueConstraint("campaign_id", "date", "place"),
    ForeignKeyConstraint(["campaign_id"], ["campaign.id"]),
    sqlite_strict=True,
)
"""Each campaign's sessions, in the order of their date and then their place."""

SESSION_VERSION: Final = Table(
    "session_version",
    METADATA,
    identifier_column("id"),
    identifier_column("campaign_id"),
    date_column("date"),
    Column("title", Text),
    Column("place", Integer, nullable=False),
    Column("change_number", Integer, nullable=False, index=True),
    _yes_or_no("removed"),
    PrimaryKeyConstraint("id", "change_number"),
    ForeignKeyConstraint(["change_number", "campaign_id"], ["change.number", "change.campaign_id"]),
    sqlite_strict=True,
)
"""Each session as each change that touched it left it."""

ENTRY: Final = Table(
    "entry",
    METADATA,
    identifier_column("id"),
    identifier_column("campaign_id"),
    # Null for an entry in the campaign's own journal.
    identifier_column("entity_id", nullable=True),
    identifier_column("session_id"),
    # As it was typed. Whoever writes it sees to it that there is any: an entry
    # without text does not exist.
    Column("text", Text, nullable=False),
    PrimaryKeyConstraint("id"),
    # What anything of an entry points at, so that it is in the entry's campaign.
    UniqueConstraint("campaign_id", "id"),
    ForeignKeyConstraint(["campaign_id"], ["campaign.id"]),
    ForeignKeyConstraint(["campaign_id", "entity_id"], ["entity.campaign_id", "entity.id"]),
    ForeignKeyConstraint(["campaign_id", "session_id"], ["session.campaign_id", "session.id"]),
    # A journal has at most one entry for a session. Two indexes, since SQLite
    # takes two nulls for different.
    Index(None, "entity_id", "session_id", unique=True, sqlite_where=text("entity_id IS NOT NULL")),
    Index(None, "campaign_id", "session_id", unique=True, sqlite_where=text("entity_id IS NULL")),
    sqlite_strict=True,
)
"""Each journal's entries, at most one for a session."""

ENTRY_VERSION: Final = Table(
    "entry_version",
    METADATA,
    identifier_column("id"),
    identifier_column("campaign_id"),
    identifier_column("entity_id", nullable=True),
    identifier_column("session_id"),
    Column("text", Text, nullable=False),
    Column("change_number", Integer, nullable=False, index=True),
    _yes_or_no("removed"),
    PrimaryKeyConstraint("id", "change_number"),
    ForeignKeyConstraint(["change_number", "campaign_id"], ["change.number", "change.campaign_id"]),
    # The changes of an entity's entries, those of the emptied ones too.
    Index(None, "entity_id", "change_number"),
    sqlite_strict=True,
)
"""Each entry as each change that touched it left it."""

GENERATION: Final = Table(
    "generation",
    METADATA,
    Column("id", Integer, CheckConstraint("id = 1", name="id"), nullable=False),
    Column(
        "value", LargeBinary, CheckConstraint("length(value) = 16", name="value"), nullable=False
    ),
    _yes_or_no("server_running"),
    PrimaryKeyConstraint("id"),
    sqlite_strict=True,
)
"""One row: the database's generation, and whether a server is running on it.

Only ``whatshisname.storage.generation`` writes it, and a restore
(``whatshisname.storage.restore``). It is no part of the history.
"""

LOGIN_SESSION: Final = Table(
    "login_session",
    METADATA,
    # SHA-256 of the id, never the id: whoever reads the file cannot log in.
    Column(
        "id_hash",
        LargeBinary,
        CheckConstraint("length(id_hash) = 32", name="id_hash"),
        nullable=False,
    ),
    identifier_column("user_id"),
    Column("name", Text, nullable=False),
    moment_column("began"),
    moment_column("last_used"),
    PrimaryKeyConstraint("id_hash"),
    ForeignKeyConstraint(["user_id"], ["user.id"]),
    sqlite_strict=True,
)
"""Each login session: whose it is, the name the login service gave, and its use.

Only ``whatshisname.storage.login_sessions`` writes it, and a restore, which
empties it (``whatshisname.storage.restore``). It is no part of the history.
"""

USER_CLAIMS: Final = Table(
    "user_claims",
    METADATA,
    identifier_column("user_id"),
    Column("name", Text),
    Column("preferred_username", Text),
    moment_column("logged_in_at"),
    PrimaryKeyConstraint("user_id"),
    ForeignKeyConstraint(["user_id"], ["user.id"]),
    sqlite_strict=True,
)
"""The names the login service gave each user at their last login, and its moment.

A name it did not give is null. A user who has not logged in since the table
is there has no row. Only ``whatshisname.storage.users`` writes it. It is no
part of the history: the names are the login service's.
"""
