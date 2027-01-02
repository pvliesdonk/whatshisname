# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""What tests put in a campaign past the API."""

from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

from scripts.developer_server import DEVELOPER_ISSUER
from tests.support.database import rows
from whatshisname.storage.campaigns import write_new_campaign
from whatshisname.storage.changes import record_change, wall_clock
from whatshisname.storage.tables import CAMPAIGN, ENTITY, ENTRY, LIST, MEMBER, SESSION
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from collections.abc import Callable
    from datetime import date, datetime

    from whatshisname.storage.engines import Database


def add_another_campaign(
    database: Database, *places: int, archived: int = 0, lists_archived: int = 0
) -> UUID:
    """Add a campaign with a list at each place, named after it; all in use by default."""
    campaign_id = uuid7()
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        write.add(
            CAMPAIGN,
            {
                "id": campaign_id,
                "name": "Another",
                "archived": archived,
                "first_session_number": 40,
            },
        )
        for place in places:
            write.add(
                LIST,
                {
                    "id": uuid7(),
                    "campaign_id": campaign_id,
                    "name": f"List {place}",
                    "place": place,
                    "has_checkbox": 0,
                    "has_nesting": 0,
                    "archived": lists_archived,
                },
            )
    return campaign_id


def add_campaign_with_lists(database: Database, name: str = "The Salt Road") -> UUID:
    """Add a campaign as each one starts, with its five lists and without a member."""
    campaign_id = uuid7()
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        write_new_campaign(write, campaign_id, name)
    return campaign_id


def set_archived(database: Database, list_id: UUID, *, archived: int = 1) -> dict[str, Any]:
    """Archive a list, or bring it back, and give it as it then is. Its place stays."""
    [its_list] = [each for each in rows(database, LIST) if each["id"] == list_id]
    with record_change(database, user_id=None, campaign_id=its_list["campaign_id"]) as write:
        write.change(LIST, {"id": list_id, "archived": archived})
    return {**its_list, "archived": archived}


def add_member(database: Database, campaign_id: UUID, **fields: object) -> str:
    """Add a member, and give their identifier as the API writes it."""
    member_id = uuid7()
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        write.add(MEMBER, {"id": member_id, "campaign_id": campaign_id, **fields})
    return str(member_id)


def user_named(database: Database, name: str) -> UUID:
    """The user that a developer's login of this name gives."""
    return find_or_add_user(database, issuer=DEVELOPER_ISSUER, subject=name)


def let_in(database: Database, campaign_id: UUID, *, archived: int = 0) -> str:
    """Add alice, who asks in most tests of the API, to a campaign; gives the member's id."""
    alice = user_named(database, "alice")
    return add_member(database, campaign_id, name="Alice", user_id=alice, archived=archived)


def add_session(
    database: Database,
    campaign_id: UUID,
    *,
    on: date,
    place: int = 1,
    clock: Callable[[], datetime] = wall_clock,
) -> UUID:
    """Add a session without a title, on this date, at this place among those of the date.

    It started when ``clock`` says.
    """
    session_id = uuid7()
    with record_change(database, user_id=None, campaign_id=campaign_id, clock=clock) as write:
        write.add(
            SESSION,
            {
                "id": session_id,
                "campaign_id": campaign_id,
                "date": on,
                "title": None,
                "place": place,
            },
        )
    return session_id


def add_entity_in(database: Database, campaign_id: UUID, *, title: str = "The Old Mill") -> UUID:
    """Add an entity to the first list of a campaign that has one."""
    entity_id = uuid7()
    list_id = next(
        each["id"] for each in rows(database, LIST) if each["campaign_id"] == campaign_id
    )
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        write.add(
            ENTITY,
            {
                "id": entity_id,
                "campaign_id": campaign_id,
                "list_id": list_id,
                "title": title,
                "summary": "",
                "parent_id": None,
                "deleted": 0,
            },
        )
    return entity_id


def add_entry(
    database: Database, campaign_id: UUID, *, entity_id: UUID | None, session_id: UUID, text: str
) -> UUID:
    """Add an entry for this session to the entity's journal, or without one to the campaign's."""
    entry_id = uuid7()
    with record_change(database, user_id=None, campaign_id=campaign_id) as write:
        write.add(
            ENTRY,
            {
                "id": entry_id,
                "campaign_id": campaign_id,
                "entity_id": entity_id,
                "session_id": session_id,
                "text": text,
            },
        )
    return entry_id
