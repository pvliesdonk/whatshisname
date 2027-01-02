# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""The routes with the users: those to link to a member, and everyone (``docs/design/api.md``)."""

from typing import TYPE_CHECKING, Annotated

from fastapi import APIRouter, Query, Request, Response

from whatshisname.api.campaigns import CampaignId, existing_campaign
from whatshisname.api.reads import DatabaseDep, answer
from whatshisname.api.schemas import Answer, Member, PreferredUsername, UserToLink, UserWithName
from whatshisname.storage.members import find_members, users_to_link
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.users import (
    find_identity,
    find_named_users,
    find_user_by_preferred_username,
)

if TYPE_CHECKING:
    from uuid import UUID

    from sqlalchemy import Connection

    from whatshisname.api.admins import Admins
    from whatshisname.storage.users import NamedUser

users_router = APIRouter(prefix="/users")
"""The users to link in a campaign; ``member_or_admin_router`` includes it."""

every_user_router = APIRouter(prefix="/admin/users")
"""Every user; ``admin_router`` includes it."""


@users_router.get("")
def read_users_to_link(
    campaign_id: CampaignId,
    request: Request,
    response: Response,
    database: DatabaseDep,
    preferred_username: Annotated[
        PreferredUsername | None,
        Query(
            description="Give only the user who has exactly this preferred_username, whoever "
            "they are, or an empty list. Capitals and the spaces around it make no difference"
        ),
    ] = None,
) -> Answer[list[UserToLink]]:
    """Give the users to choose from when a member is linked, by name.

    They are those with a member in the campaign, those the user shares a
    campaign with and those who are part of none; for an admin, everyone. A
    user whose names the notebook does not have is left out.
    """
    # Who was looked for is in the address, which a cache would keep with the answer.
    response.headers["cache-control"] = "no-store"
    with read_notebook(database) as reading:
        connection = reading.connection
        existing_campaign(connection, campaign_id)
        if preferred_username is None:
            admins = request.app.state.admins
            users = _to_choose_from(connection, campaign_id, request.user.user_id, admins)
        else:
            found = find_user_by_preferred_username(connection, preferred_username)
            users = [found] if found else []
        members = {each["user_id"]: each for each in find_members(connection, campaign_id)}
        return answer(
            reading.position,
            [
                UserToLink(
                    **user._asdict(),
                    member=Member.model_validate(members[user.id]) if user.id in members else None,
                )
                for user in users
            ],
        )


@every_user_router.get("")
def read_every_user(database: DatabaseDep) -> Answer[list[UserWithName]]:
    """Give every user of the notebook, by name.

    A user whose names the notebook does not have is left out.
    """
    with read_notebook(database) as reading:
        users = find_named_users(reading.connection)
        return answer(reading.position, [UserWithName(**user._asdict()) for user in users])


def _to_choose_from(
    connection: Connection, campaign_id: UUID, user_id: UUID, admins: Admins
) -> list[NamedUser]:
    """Find the users a user is shown without naming one."""
    if admins.include(find_identity(connection, user_id)):
        return find_named_users(connection)
    return find_named_users(connection, users_to_link(campaign_id, user_id))
