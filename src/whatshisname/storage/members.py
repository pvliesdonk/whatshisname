# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The members of a campaign, who together are its roster."""

from typing import TYPE_CHECKING

from sqlalchemy import select

from whatshisname.storage.tables import MEMBER

if TYPE_CHECKING:
    from collections.abc import Sequence
    from uuid import UUID

    from sqlalchemy import Connection, RowMapping, Select


def campaigns_of(user_id: UUID) -> Select[tuple[UUID]]:
    """Select the campaigns a user is part of.

    That takes a member who is linked to the user and is not archived: an
    archived one is no longer in use.

    Args:
        user_id: The user's identifier.

    Returns:
        The query, which gives the identifiers of the campaigns.
    """
    return select(MEMBER.c.campaign_id).where(MEMBER.c.user_id == user_id, MEMBER.c.archived == 0)


def is_part_of(connection: Connection, campaign_id: UUID, user_id: UUID) -> bool:
    """Tell whether a user is part of a campaign.

    Args:
        connection: What to read with.
        campaign_id: The campaign's identifier.
        user_id: The user's identifier.

    Returns:
        Whether they are; False as well when there is no such campaign.
    """
    found = campaigns_of(user_id).where(MEMBER.c.campaign_id == campaign_id)
    return connection.scalar(found) is not None


def find_members(connection: Connection, campaign_id: UUID) -> Sequence[RowMapping]:
    """Find a campaign's members, the archived ones too.

    Args:
        connection: What to read with.
        campaign_id: The campaign's identifier.

    Returns:
        The members in the order they were added, which their identifiers have.
    """
    members = select(MEMBER).where(MEMBER.c.campaign_id == campaign_id)
    return connection.execute(members.order_by(MEMBER.c.id)).mappings().all()
