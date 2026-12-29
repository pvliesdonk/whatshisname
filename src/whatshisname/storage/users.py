# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The users the notebook knows: whoever has logged in.

When a login makes one, and what it records, is in ``docs/design/login.md``,
The user behind a login.
"""

from typing import TYPE_CHECKING, NamedTuple
from uuid import uuid7

from sqlalchemy import select

from whatshisname.storage.changes import record_change
from whatshisname.storage.tables import USER

if TYPE_CHECKING:
    from uuid import UUID

    from sqlalchemy import Connection

    from whatshisname.storage.engines import Database


class Identity(NamedTuple):
    """Who a user is, as the login service has them.

    Attributes:
        issuer: The login service.
        subject: Its name for them. Another login service may use the same one
            for someone else.
    """

    issuer: str
    subject: str


def find_or_add_user(database: Database, *, issuer: str, subject: str) -> UUID:
    """Find who logged in, and add them when this is their first login.

    A first login is a change in the notebook's own history, made by the user
    it adds. A later one records nothing. Each waits for the write before it,
    so two first logins at once add one user.

    Args:
        database: The open database.
        issuer: The login service that says who they are.
        subject: Its name for them, the same at every login.

    Returns:
        The user's identifier.

    Raises:
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    new = uuid7()
    with record_change(database, user_id=new, campaign_id=None) as write:
        known: UUID | None = write.connection.scalar(
            select(USER.c.id).where(USER.c.issuer == issuer, USER.c.subject == subject)
        )
        if known is not None:
            return known
        write.add(USER, {"id": new, "issuer": issuer, "subject": subject})
    return new


def find_identity(connection: Connection, user_id: UUID) -> Identity:
    """Find which login service knows a user, and by what.

    Args:
        connection: What to read with.
        user_id: The user's identifier.

    Returns:
        The issuer and the subject, exactly as the login service gave them.

    Raises:
        sqlalchemy.exc.NoResultFound: There is no such user.
    """
    found = connection.execute(
        select(USER.c.issuer, USER.c.subject).where(USER.c.id == user_id)
    ).one()
    return Identity(issuer=found.issuer, subject=found.subject)
