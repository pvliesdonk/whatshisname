# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The users the notebook knows: whoever has logged in.

When a login makes one, and what it records, is in ``docs/design/login.md``,
The user behind a login.
"""

from typing import TYPE_CHECKING, Final, NamedTuple
from uuid import UUID, uuid7

from sqlalchemy import delete, insert, or_, select

from whatshisname.domain.text import comparable_name, fold
from whatshisname.storage.changes import record_change, wall_clock
from whatshisname.storage.tables import USER, USER_CLAIMS

if TYPE_CHECKING:
    from collections.abc import Callable, Collection
    from datetime import datetime

    from sqlalchemy import Connection, Select

    from whatshisname.storage.engines import Database

_NAMED_USERS: Final = select(
    USER_CLAIMS.c.user_id, USER_CLAIMS.c.name, USER_CLAIMS.c.preferred_username
)
"""The columns of a ``NamedUser``, in its order."""


class Identity(NamedTuple):
    """Who a user is, as the login service has them.

    Attributes:
        issuer: The login service.
        subject: Its name for them. Another login service may use the same one
            for someone else.
    """

    issuer: str
    subject: str


class UserClaims(NamedTuple):
    """The names the login service gives a user, each None when it gives none.

    They are for a person to read and may change: they never say which user
    it is.

    Attributes:
        name: The claim ``name``.
        preferred_username: The claim ``preferred_username``.
    """

    name: str | None
    preferred_username: str | None


class NamedUser(NamedTuple):
    """A user as a person can tell them from others.

    Attributes:
        id: The user's identifier.
        name: The claim ``name``, None when the login service gave none.
        preferred_username: The claim ``preferred_username``, likewise. One of
            the two is there.
    """

    id: UUID
    name: str | None
    preferred_username: str | None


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


def keep_claims(
    database: Database,
    user_id: UUID,
    claims: UserClaims,
    *,
    clock: Callable[[], datetime] = wall_clock,
) -> None:
    """Keep the names a login gave, in the place of those of the login before.

    It is no change in the history: the names are the login service's. Of two
    logins at once, the names of the one written last stay.

    Args:
        database: The open database.
        user_id: The user who logs in.
        claims: The names, as the login service gave them.
        clock: Tells the moment of the login, which is in a time zone.

    Raises:
        sqlalchemy.exc.IntegrityError: There is no such user.
        sqlalchemy.exc.SQLAlchemyError: The database cannot be written.
    """
    with database.writer.begin() as connection:
        # The writer lets one write in at a time, and both statements are in
        # this one database transaction: no login comes between them, and
        # when the insert fails the row of the login before stays.
        connection.execute(delete(USER_CLAIMS).where(USER_CLAIMS.c.user_id == user_id))
        # The clock is read inside the write, so moments follow its order.
        connection.execute(
            insert(USER_CLAIMS).values(user_id=user_id, **claims._asdict(), logged_in_at=clock())
        )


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


def find_identities(connection: Connection, subjects: Collection[str]) -> list[Identity]:
    """Find every user whom a login service knows by one of these subjects.

    Args:
        connection: What to read with.
        subjects: The subjects, to the letter.

    Returns:
        Who they are, of whichever login service: two of them may use one
        subject for two users. Empty when no user has any.
    """
    found = connection.execute(
        select(USER.c.issuer, USER.c.subject).where(USER.c.subject.in_(subjects))
    )
    return [Identity(issuer=each.issuer, subject=each.subject) for each in found]


def find_preferred_username(connection: Connection, user_id: UUID) -> str | None:
    """Find the ``preferred_username`` the login service gave a user at their last login.

    Args:
        connection: What to read with.
        user_id: The user's identifier.

    Returns:
        The claim exactly as it was given. None when that login gave none, or
        when the user has not logged in since the names are kept.
    """
    found: str | None = connection.scalar(
        select(USER_CLAIMS.c.preferred_username).where(USER_CLAIMS.c.user_id == user_id)
    )
    return found


def find_named_users(connection: Connection, among: Select[UUID] | None = None) -> list[NamedUser]:
    """Find the users who have a name to be told by.

    Args:
        connection: What to read with.
        among: Gives the identifiers of the users to look at; everyone when
            None.

    Returns:
        The users by the name a person looks for, which is ``name`` or else
        ``preferred_username``, without regard to capitals and accents. Of one
        name the ``preferred_username`` decides, and then who was added first.
        A user whose login service gave neither, or who has not logged in
        since the names are kept, is not among them.
    """
    named = _NAMED_USERS.where(
        or_(USER_CLAIMS.c.name.is_not(None), USER_CLAIMS.c.preferred_username.is_not(None))
    )
    if among is not None:
        named = named.where(USER_CLAIMS.c.user_id.in_(among))
    return sorted((NamedUser(*each) for each in connection.execute(named)), key=_by_name)


def find_user_by_preferred_username(
    connection: Connection, preferred_username: str
) -> NamedUser | None:
    """Find the one user whom a ``preferred_username`` means now.

    Capitals and the spaces around it make no difference; anything else does,
    accents too. The names are compared here, since SQLite knows the capitals
    of ASCII only.

    Args:
        connection: What to read with; that of an open write when what is
            written depends on the answer.
        preferred_username: The name, as a person typed it.

    Returns:
        The user. Of several with this name the one who logged in last, and of
        those the one added last. None when nobody has it, and for a blank name.
    """
    sought = comparable_username(preferred_username)
    if not sought:
        return None
    the_last_first = _NAMED_USERS.where(USER_CLAIMS.c.preferred_username.is_not(None)).order_by(
        USER_CLAIMS.c.logged_in_at.desc(), USER_CLAIMS.c.user_id.desc()
    )
    for each in connection.execute(the_last_first).all():
        if comparable_username(each.preferred_username) == sought:
            return NamedUser(*each)
    return None


def comparable_username(preferred_username: str) -> str:
    """Give the form in which two of them are the same name.

    Capitals and the spaces around it make no difference; accents do.

    Args:
        preferred_username: The name, as it was typed or as the login service
            gave it.

    Returns:
        What to compare with that of another one; empty for a blank name.
    """
    return comparable_name(preferred_username)


def _by_name(user: NamedUser) -> tuple[str, str, UUID]:
    """What to sort a user by; the identifiers have the order of being added."""
    preferred = user.preferred_username or ""
    return fold(user.name or preferred).strip(), fold(preferred).strip(), user.id
