# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Reads the history of a campaign, and what the versions of a thing say of its changes.

What a page of it holds is in ``docs/design/storage.md``, Reading the history.
"""

from collections import defaultdict
from dataclasses import dataclass
from itertools import pairwise
from typing import TYPE_CHECKING, Any, Final

from sqlalchemy import and_, func, select, union_all

from whatshisname.storage.tables import (
    CHANGE,
    ENTITY,
    ENTITY_VERSION,
    ENTRY_VERSION,
    MEMBER,
    MEMBER_VERSION,
    METADATA,
)

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence
    from datetime import datetime
    from uuid import UUID

    from sqlalchemy import Column, CompoundSelect, Connection, RowMapping, Table

    type Row = Mapping[str, Any] | RowMapping

VERSIONS_IN_A_CAMPAIGN: Final[Mapping[str, Table]] = {
    name.removesuffix("_version"): table
    for name, table in METADATA.tables.items()
    if any(key.column is CHANGE.c.campaign_id for key in table.foreign_keys)
}
"""The versions table of each kind of thing in a campaign, by the kind.

A versions table in a campaign points at its change together with its campaign,
so ``user_version``, which has none, is not among them.
"""

_USER_OF_THE_MEMBER_BEFORE: Final = (
    select(MEMBER_VERSION.c.user_id)
    .where(MEMBER_VERSION.c.id == MEMBER.c.id, MEMBER_VERSION.c.change_number < CHANGE.c.number)
    .order_by(MEMBER_VERSION.c.change_number.desc())
    .limit(1)
    .correlate(MEMBER, CHANGE)
    .scalar_subquery()
)
"""The user a member was linked to just before a change."""

MEMBER_ITS_USER_HAD: Final = and_(
    MEMBER.c.campaign_id == CHANGE.c.campaign_id,
    CHANGE.c.user_id == _USER_OF_THE_MEMBER_BEFORE,
)
"""What joins a change to the member its user had in its campaign just before it.

An archived one counts too. A user may have had none there, so the join is an
outer one. It finds at most one, since a user has at most one member in a
campaign at any moment and nothing removes a member.
"""

_NO_FIELDS: Final = frozenset({"id", "campaign_id", "change_number", "removed"})
"""The columns that say which version of which thing it is, and not what is recorded of it."""


@dataclass(frozen=True)
class Version:
    """A thing as a change left it.

    Attributes:
        kind: What kind of thing it is, by the name of its table.
        thing_id: The thing's identifier.
        removed: Whether the change removed it; the fields are then what it was.
        changed: The fields that differ from the version before, in the order
            of ``fields``; all of them when there is none before.
        fields: What is recorded of it, as storage has it.
    """

    kind: str
    thing_id: UUID
    removed: bool
    changed: Sequence[str]
    fields: Mapping[str, Any]


@dataclass(frozen=True)
class Change:
    """A change, with what it did.

    Attributes:
        number: Its place in the order of the whole notebook's changes.
        moment: When it was made.
        user_id: Who made it; None when the notebook itself did.
        member_name: What the member that user had in the campaign just
            before the change is called now; None when they had none there.
        versions: Everything it touched, by kind and then in the order the
            things were added.
    """

    number: int
    moment: datetime
    user_id: UUID | None
    member_name: str | None
    versions: Sequence[Version]


@dataclass(frozen=True)
class Stretch:
    """Which changes to read: from where, and which way.

    Attributes:
        campaign_id: The campaign whose history it is.
        number: The change to go on from, which is not read itself; None to
            begin with the latest, or with the first when ``onward``.
        onward: Whether to read what came after it, the oldest first, and not
            what came before it, the newest first.
        entity_id: The entity whose changes to read; None for every change.
    """

    campaign_id: UUID
    number: int | None = None
    onward: bool = False
    entity_id: UUID | None = None


def changes_of_entity(entity_id: UUID | Column[UUID]) -> CompoundSelect[tuple[int]]:
    """Select the numbers of the changes of an entity: what counts as one is decided here.

    They are those that touched the entity itself or an entry in its journal,
    also one that was emptied since. They are found by the versions, which
    stay when a thing is gone.

    Args:
        entity_id: The entity's identifier, or ``ENTITY.c.id`` within a
            statement that selects from ``ENTITY``, for each entity there.

    Returns:
        The numbers, in the one column ``change_number``, in no order; the
        number of a change that touched several of these things comes as often.
    """
    return union_all(
        *(
            # correlate matters only inside find_entities, where it makes ENTITY the
            # one of the statement around it. For a literal identifier it does nothing.
            select(versions.c.change_number).where(of_entity == entity_id).correlate(ENTITY)
            for versions, of_entity in (
                (ENTITY_VERSION, ENTITY_VERSION.c.id),
                (ENTRY_VERSION, ENTRY_VERSION.c.entity_id),
            )
        )
    )


def read_changes(
    connection: Connection, stretch: Stretch, *, at_most: int
) -> tuple[Sequence[Change], bool]:
    """Read some changes of a campaign's history, each whole.

    Args:
        connection: What to read with.
        stretch: Which changes.
        at_most: How many to read.

    Returns:
        The changes, and whether there are more after the last of them. A
        change of one entity has the other things it touched too.
    """
    # One more than asked for shows whether there are more.
    found = _find_changes(connection, stretch, at_most + 1)
    versions = _find_versions(connection, [change["number"] for change in found[:at_most]])
    changes = [
        Change(
            number=change["number"],
            moment=change["moment"],
            user_id=change["user_id"],
            member_name=change["name"],
            versions=versions[change["number"]],
        )
        for change in found[:at_most]
    ]
    return changes, len(found) > at_most


def _find_changes(connection: Connection, stretch: Stretch, limit: int) -> Sequence[RowMapping]:
    """Find the changes themselves, with the name of who made each."""
    number = CHANGE.c.number
    # By name: what is kept of the request is no part of the history.
    statement = (
        select(number, CHANGE.c.moment, CHANGE.c.user_id, MEMBER.c.name)
        .select_from(CHANGE.outerjoin(MEMBER, MEMBER_ITS_USER_HAD))
        .where(CHANGE.c.campaign_id == stretch.campaign_id)
        .order_by(number if stretch.onward else number.desc())
        .limit(limit)
    )
    if stretch.entity_id is not None:
        statement = statement.where(number.in_(changes_of_entity(stretch.entity_id)))
    if stretch.number is not None:
        statement = statement.where(
            number > stretch.number if stretch.onward else number < stretch.number
        )
    return connection.execute(statement).mappings().all()


def _find_versions(connection: Connection, numbers: Sequence[int]) -> Mapping[int, list[Version]]:
    """Find everything these changes touched, by the number of the change.

    One query for each kind of thing, however many changes.
    """
    found: defaultdict[int, list[Version]] = defaultdict(list)
    for kind, table in VERSIONS_IN_A_CAMPAIGN.items():
        before, earlier = table.alias("before"), table.alias("earlier")
        number_before = (
            select(func.max(earlier.c.change_number))
            .where(earlier.c.id == table.c.id, earlier.c.change_number < table.c.change_number)
            .scalar_subquery()
        )
        names = _fields(table)
        its_version_before = and_(
            before.c.id == table.c.id, before.c.change_number == number_before
        )
        statement = (
            select(table, *(before.c[name].label(f"before_{name}") for name in ["id", *names]))
            .select_from(table.outerjoin(before, its_version_before))
            .where(table.c.change_number.in_(numbers))
            .order_by(table.c.change_number, table.c.id)
        )
        for row in connection.execute(statement).mappings():
            was = {name: row[f"before_{name}"] for name in names}
            is_new = row["before_id"] is None
            found[row["change_number"]].append(
                Version(
                    kind=kind,
                    thing_id=row["id"],
                    removed=bool(row["removed"]),
                    changed=names if is_new else _differing(names, was, row),
                    fields={name: row[name] for name in names},
                )
            )
    return found


def _fields(versions: Table) -> list[str]:
    """Name what a versions table records of a thing, in the order it declares it."""
    return [name for name in versions.c.keys() if name not in _NO_FIELDS]  # noqa: SIM118 -- a collection of columns gives the columns


def _differing(names: Sequence[str], was: Row, now: Row) -> list[str]:
    """Name the fields that differ between a version and the one after it."""
    return [name for name in names if now[name] != was[name]]


def fields_changed_since(
    connection: Connection, versions: Table, thing_id: UUID, number: int
) -> frozenset[str]:
    """Tell which fields of a thing any change after a given one changed.

    A field that was changed and changed back is among them. So is every field
    of a thing that was removed or brought back since, whose versions can have
    the same values: what is recorded of it was gone in between.

    Args:
        connection: What to read with.
        versions: The versions table of the thing's kind.
        thing_id: The thing's identifier.
        number: The number of the change, which need not have touched the thing.

    Returns:
        The names of the fields; everything that is recorded of the thing when
        it was not there yet.
    """
    of_the_thing = versions.c.id == thing_id
    # The thing as it was at that change is its last version up to there.
    seen = (
        select(func.max(versions.c.change_number))
        .where(of_the_thing, versions.c.change_number <= number)
        .scalar_subquery()
    )
    statement = (
        select(versions)
        .where(of_the_thing, versions.c.change_number >= func.coalesce(seen, 0))
        .order_by(versions.c.change_number)
    )
    since = connection.execute(statement).mappings().all()
    names = _fields(versions)
    if not since or since[0]["change_number"] > number:
        return frozenset(names)
    if any(was["removed"] != now["removed"] for was, now in pairwise(since)):
        return frozenset(names)
    return frozenset(name for was, now in pairwise(since) for name in _differing(names, was, now))
