# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the routes that change a campaign's roster.

What is stored, and that two members may have one name, is in
``tests/storage/test_members.py``; how the members are read, in
``test_campaigns.py``; that only whoever is part of the campaign may ask, in
``test_who_may_ask.py``; when a correction or a link is refused, in the tests
of storage; and what an entity or a text gets with a ``request_id`` that added
a member, in ``test_new_entities.py``.
"""

from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import httpx2
import pytest

from scripts.developer_server import FixedNameLogin
from tests.support.campaigns import add_another_campaign, add_member, let_in, user_named
from tests.support.database import rows
from whatshisname.api.app import create_app
from whatshisname.api.campaigns import NO_SUCH_CAMPAIGN
from whatshisname.api.forgery import REQUEST_HEADER
from whatshisname.api.members import NO_SUCH_MEMBER
from whatshisname.api.problems import (
    CHANGED_SINCE,
    INVALID_REQUEST,
    MEMBER_IS_LINKED,
    NO_SUCH_USER,
    PROBLEM_MEDIA_TYPE,
    REQUEST_ID_REUSED,
    USER_HAS_A_MEMBER,
    USERNAME_WAITED_FOR,
)
from whatshisname.storage.changes import record_change
from whatshisname.storage.tables import CHANGE, LIST, MEMBER
from whatshisname.storage.users import UserClaims, keep_claims

if TYPE_CHECKING:
    from collections.abc import AsyncIterator

    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


@pytest.fixture
def roster(campaign_id: UUID) -> str:
    """The address of the campaign's members."""
    return f"/api/campaigns/{campaign_id}/members"


@pytest.fixture
def joost() -> dict[str, Any]:
    """The body of a request that adds Joost, with spaces that are not to be touched."""
    return {"request_id": str(uuid7()), "name": " Joost  de Wit "}


async def test_a_member_is_added_as_they_were_sent_without_a_user(
    notebook: Database, writer: httpx2.AsyncClient, roster: str, joost: dict[str, Any]
) -> None:
    before = len(rows(notebook, CHANGE))

    added = await writer.post(roster, json=joost)

    assert added.status_code == 201
    read = (await writer.get(roster)).json()
    assert added.json() == {"position": read["position"], "data": read["data"][-1]}
    member = added.json()["data"]
    assert member == {
        "id": member["id"],
        "name": joost["name"],
        "user_id": None,
        "waits_for": None,
        "archived": False,
    }
    [change] = rows(notebook, CHANGE)[before:]
    assert change["user_id"] == user_named(notebook, "alice")


async def test_the_same_request_again_gives_the_member_as_they_are_now(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    roster: str,
    joost: dict[str, Any],
) -> None:
    first = (await writer.post(roster, json=joost)).json()["data"]
    with record_change(notebook, user_id=None, campaign_id=campaign_id) as write:
        write.change(MEMBER, {"id": UUID(first["id"]), "name": "Joost", "archived": 1})
    before = rows(notebook, CHANGE)

    again = await writer.post(f"/api/campaigns/{str(campaign_id).upper()}/members", json=joost)

    assert again.status_code == 200
    assert again.json()["data"] == {**first, "name": "Joost", "archived": True}
    assert rows(notebook, CHANGE) == before


async def test_another_request_with_its_request_id_is_refused_with_the_member_it_added(
    notebook: Database, writer: httpx2.AsyncClient, roster: str, joost: dict[str, Any]
) -> None:
    first = (await writer.post(roster, json=joost)).json()
    before = rows(notebook, CHANGE)

    refused = await writer.post(roster, json={**joost, "name": "Joost"})

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": REQUEST_ID_REUSED,
        "title": "Another request with this request_id was saved before",
        "status": 409,
        **first,
    }
    assert rows(notebook, CHANGE) == before


async def test_a_request_id_that_added_an_entity_is_refused_with_no_member_to_show(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    roster: str,
    joost: dict[str, Any],
) -> None:
    mill = {
        "request_id": joost["request_id"],
        "list_id": str(rows(notebook, LIST)[0]["id"]),
        "title": "The Old Mill",
        "summary": "",
    }
    added = await writer.post(f"/api/campaigns/{campaign_id}/entities", json=mill)
    before = rows(notebook, CHANGE)

    refused = await writer.post(roster, json=joost)

    assert (added.status_code, refused.status_code) == (201, 409)
    assert refused.json()["type"] == REQUEST_ID_REUSED
    assert (refused.json()["position"], refused.json()["data"]) == (added.json()["position"], None)
    assert rows(notebook, CHANGE) == before


async def test_a_member_added_to_a_campaign_the_user_was_put_out_of_is_not_shown(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    roster: str,
    joost: dict[str, Any],
) -> None:
    another = add_another_campaign(notebook)
    let_in(notebook, another)
    await writer.post(roster, json=joost)
    elsewhere = f"/api/campaigns/{another}/members"
    shown = await writer.post(elsewhere, json=joost)
    alice = user_named(notebook, "alice")
    [member] = [
        each
        for each in rows(notebook, MEMBER)
        if (each["campaign_id"], each["user_id"]) == (campaign_id, alice)
    ]
    with record_change(notebook, user_id=None, campaign_id=campaign_id) as write:
        write.change(MEMBER, {"id": member["id"], "archived": 1})

    hidden = await writer.post(elsewhere, json=joost)

    assert (shown.status_code, hidden.status_code) == (409, 409)
    assert shown.json()["data"]["name"] == joost["name"]
    assert hidden.json()["data"] is None


async def test_a_blank_name_is_refused(
    notebook: Database, writer: httpx2.AsyncClient, roster: str, joost: dict[str, Any]
) -> None:
    before = rows(notebook, CHANGE)

    refused = await writer.post(roster, json={**joost, "name": " \u00a0\t"})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert [each["place"] for each in refused.json()["errors"]] == [["body", "name"]]
    assert rows(notebook, CHANGE) == before


@pytest.fixture
async def added(writer: httpx2.AsyncClient, roster: str, joost: dict[str, Any]) -> dict[str, Any]:
    """Joost as alice's phone has him: the answer to adding him, and his address."""
    answer: dict[str, Any] = (await writer.post(roster, json=joost)).json()
    return {**answer, "address": f"{roster}/{answer['data']['id']}"}


@pytest.fixture
async def brams_phone(notebook: Database) -> AsyncIterator[httpx2.AsyncClient]:
    """A client of the same notebook in which bram is logged in."""
    transport = httpx2.ASGITransport(app=create_app(FixedNameLogin("bram"), notebook))
    async with httpx2.AsyncClient(
        transport=transport, base_url="http://testserver", headers={REQUEST_HEADER: "tests"}
    ) as client:
        yield client


async def _own_member(client: httpx2.AsyncClient, roster: str) -> dict[str, Any]:
    """The one member with a user, who is alice's, as ``added`` gives Joost."""
    read = (await client.get(roster)).json()
    [own] = [each for each in read["data"] if each["user_id"] is not None]
    return {"position": read["position"], "data": own, "address": f"{roster}/{own['id']}"}


async def test_a_correction_is_answered_with_the_member_as_they_now_are(
    notebook: Database, writer: httpx2.AsyncClient, roster: str, added: dict[str, Any]
) -> None:
    corrected = await writer.patch(
        added["address"],
        json={"based_on": added["position"], "name": " Joris ", "archived": True},
    )

    assert corrected.status_code == 200
    assert corrected.json()["data"] == {**added["data"], "name": " Joris ", "archived": True}
    read = (await writer.get(roster)).json()
    assert corrected.json() == {"position": read["position"], "data": read["data"][-1]}
    assert rows(notebook, CHANGE)[-1]["user_id"] == user_named(notebook, "alice")


async def test_a_correction_of_what_was_changed_since_is_refused_with_only_that(
    writer: httpx2.AsyncClient, roster: str, added: dict[str, Any]
) -> None:
    said = {"based_on": added["position"], "archived": True}
    now = (await writer.patch(added["address"], json=said)).json()

    refused = await writer.patch(
        added["address"], json={**said, "archived": False, "name": "Joris"}
    )

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": CHANGED_SINCE,
        "title": "What the correction would overwrite was changed after based_on",
        "status": 409,
        "position": now["position"],
        "data": {"archived": True},
    }
    assert (await writer.get(roster)).json() == {
        "position": now["position"],
        "data": [(await _own_member(writer, roster))["data"], now["data"]],
    }


async def test_a_member_of_another_campaign_is_not_found_like_one_there_is_not(
    notebook: Database, writer: httpx2.AsyncClient, roster: str, added: dict[str, Any]
) -> None:
    elsewhere = let_in(notebook, add_another_campaign(notebook))
    before = rows(notebook, CHANGE)

    for member_id in (elsewhere, uuid7()):
        response = await writer.patch(
            f"{roster}/{member_id}", json={"based_on": added["position"], "archived": True}
        )
        assert (response.status_code, response.json()["detail"]) == (404, NO_SUCH_MEMBER)
    assert rows(notebook, CHANGE) == before


async def test_the_last_member_with_a_user_puts_themselves_out_from_their_next_request(
    writer: httpx2.AsyncClient, roster: str, added: dict[str, Any]
) -> None:
    own = await _own_member(writer, roster)
    said = {"based_on": own["position"], "archived": True}

    last = await writer.patch(own["address"], json=said)

    assert last.status_code == 200
    assert last.json()["data"] == {**own["data"], "archived": True}
    for refused in (
        await writer.get(roster),
        await writer.patch(own["address"], json={**said, "archived": False}),
        await writer.patch(added["address"], json=said),
    ):
        assert (refused.status_code, refused.json()["detail"]) == (404, NO_SUCH_CAMPAIGN)
    assert (await writer.get("/api/campaigns")).json()["data"] == []


async def test_another_member_puts_a_user_out_and_lets_them_in_again(
    notebook: Database,
    writer: httpx2.AsyncClient,
    brams_phone: httpx2.AsyncClient,
    campaign_id: UUID,
    roster: str,
) -> None:
    alices = await _own_member(writer, roster)
    bram = user_named(notebook, "bram")
    add_member(notebook, campaign_id, name="Bram", user_id=bram, archived=0)

    out = await brams_phone.patch(
        alices["address"], json={"based_on": alices["position"], "archived": True}
    )
    while_out = await writer.get(roster)
    back = await brams_phone.patch(
        alices["address"], json={"based_on": out.json()["position"], "archived": False}
    )

    assert (out.status_code, while_out.status_code, back.status_code) == (200, 404, 200)
    assert (await writer.get(roster)).status_code == 200


@pytest.mark.parametrize(
    ("said", "place"),
    [
        ({}, []),
        ({"name": None}, ["name"]),
        ({"name": " "}, ["name"]),
        ({"user_id": "bram"}, ["user_id"]),
        ({"waits_for": " \u001c"}, ["waits_for"]),
        ({"waits_for": "bram", "user_id": str(uuid7())}, []),
        ({"archived": None}, ["archived"]),
        ({"archived": "true"}, ["archived"]),
        ({"name": "Joris", "campaign_id": str(uuid7())}, ["campaign_id"]),
    ],
    ids=[
        "no field",
        "no name",
        "a blank name",
        "a user by name",
        "a wait for a blank name",
        "a user in two ways",
        "archived null",
        "archived a text",
        "a campaign",
    ],
)
async def test_a_correction_that_does_not_fit_is_refused(
    notebook: Database,
    writer: httpx2.AsyncClient,
    added: dict[str, Any],
    said: dict[str, Any],
    place: list[str],
) -> None:
    before = rows(notebook, CHANGE)

    refused = await writer.patch(added["address"], json={"based_on": added["position"], **said})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert [each["place"] for each in refused.json()["errors"]] == [["body", *place]]
    assert rows(notebook, CHANGE) == before


async def test_a_member_is_added_with_a_user_who_is_in_from_their_next_request(
    notebook: Database,
    writer: httpx2.AsyncClient,
    brams_phone: httpx2.AsyncClient,
    roster: str,
    joost: dict[str, Any],
) -> None:
    bram = str(user_named(notebook, "bram"))
    before = await brams_phone.get(roster)

    added = await writer.post(roster, json={**joost, "user_id": bram})

    assert (before.status_code, added.status_code) == (404, 201)
    assert added.json()["data"]["user_id"] == bram
    assert (await brams_phone.get(roster)).json()["data"][-1] == added.json()["data"]


async def test_an_addition_leaves_the_user_out_and_does_not_say_null(
    writer: httpx2.AsyncClient, roster: str, joost: dict[str, Any]
) -> None:
    refused = await writer.post(roster, json={**joost, "user_id": None})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert [each["place"] for each in refused.json()["errors"]] == [["body", "user_id"]]


@pytest.mark.parametrize(
    ("said", "place"),
    [
        ({"waits_for": None}, ["waits_for"]),
        ({"waits_for": "\u001f"}, ["waits_for"]),
        ({"waits_for": "bram", "user_id": str(uuid7())}, []),
    ],
    ids=["null", "blank", "a user in two ways"],
)
async def test_an_addition_that_says_wrongly_who_the_user_is_is_refused(
    writer: httpx2.AsyncClient,
    roster: str,
    joost: dict[str, Any],
    said: dict[str, Any],
    place: list[str],
) -> None:
    refused = await writer.post(roster, json={**joost, **said})

    assert (refused.status_code, refused.json()["type"]) == (422, INVALID_REQUEST)
    assert [each["place"] for each in refused.json()["errors"]] == [["body", *place]]


async def test_what_an_unlinked_user_wrote_keeps_their_name(
    notebook: Database,
    writer: httpx2.AsyncClient,
    brams_phone: httpx2.AsyncClient,
    campaign_id: UUID,
    added: dict[str, Any],
) -> None:
    campaign = f"/api/campaigns/{campaign_id}"
    bram = str(user_named(notebook, "bram"))
    linked = await writer.patch(
        added["address"], json={"based_on": added["position"], "user_id": bram}
    )
    mill = {
        "request_id": str(uuid7()),
        "list_id": str(rows(notebook, LIST)[0]["id"]),
        "title": "The Old Mill",
        "summary": "",
        "first_entry": {"text": "It burned.", "start": {"follows": None, "date": "2026-12-30"}},
    }
    wrote = await brams_phone.post(f"{campaign}/entities", json=mill)

    unlinked = await writer.patch(
        added["address"], json={"based_on": linked.json()["position"], "user_id": None}
    )

    assert [each.status_code for each in (linked, wrote, unlinked)] == [200, 201, 200]
    assert unlinked.json()["data"] == added["data"]
    out = await brams_phone.get(campaign)
    assert (out.status_code, out.json()["detail"]) == (404, NO_SUCH_CAMPAIGN)
    as_bram = {"user_id": bram, "name": added["data"]["name"]}
    entity = await writer.get(f"{campaign}/entities/{wrote.json()['data']['id']}")
    assert [each["written_by"] for each in entity.json()["data"]["journal"]] == [[as_bram]]
    history = (await writer.get(f"{campaign}/changes")).json()["data"]
    assert as_bram in [each["made_by"] for each in history]


async def test_the_last_user_unlinks_themselves_and_is_out_from_their_next_request(
    writer: httpx2.AsyncClient, roster: str
) -> None:
    own = await _own_member(writer, roster)

    unlinked = await writer.patch(
        own["address"], json={"based_on": own["position"], "user_id": None}
    )

    assert unlinked.status_code == 200
    assert unlinked.json()["data"] == {**own["data"], "user_id": None}
    assert (await writer.get(roster)).status_code == 404
    assert (await writer.get("/api/campaigns")).json()["data"] == []


async def test_a_user_linked_to_an_archived_member_is_in_once_that_one_is_brought_back(
    notebook: Database,
    writer: httpx2.AsyncClient,
    brams_phone: httpx2.AsyncClient,
    roster: str,
    added: dict[str, Any],
) -> None:
    said = {"archived": True, "user_id": str(user_named(notebook, "bram"))}
    linked = await writer.patch(added["address"], json={"based_on": added["position"], **said})
    while_archived = await brams_phone.get(roster)

    await writer.patch(
        added["address"], json={"based_on": linked.json()["position"], "archived": False}
    )

    assert (linked.status_code, while_archived.status_code) == (200, 404)
    assert (await brams_phone.get(roster)).status_code == 200


async def test_a_link_to_a_user_there_is_not_is_refused_and_leaves_the_request_id_free(
    writer: httpx2.AsyncClient, roster: str, joost: dict[str, Any], added: dict[str, Any]
) -> None:
    nobody = str(uuid7())
    new = {**joost, "request_id": str(uuid7())}

    for refused in (
        await writer.post(roster, json={**new, "user_id": nobody}),
        await writer.patch(
            added["address"], json={"based_on": added["position"], "user_id": nobody}
        ),
    ):
        assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
        assert refused.json() == {
            "type": NO_SUCH_USER,
            "title": "There is no such user",
            "status": 404,
        }
    assert (await writer.post(roster, json=new)).status_code == 201


async def test_a_link_to_a_user_with_a_member_is_refused_with_that_member(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    roster: str,
    added: dict[str, Any],
) -> None:
    bram = user_named(notebook, "bram")
    add_member(notebook, campaign_id, name="Bram", user_id=bram, archived=1)
    read = (await writer.get(roster)).json()

    for refused in (
        await writer.post(
            roster, json={"request_id": str(uuid7()), "name": "Bram", "user_id": str(bram)}
        ),
        await writer.patch(
            added["address"], json={"based_on": added["position"], "user_id": str(bram)}
        ),
    ):
        assert refused.json() == {
            "type": USER_HAS_A_MEMBER,
            "title": "The user has a member in this campaign",
            "status": 409,
            "position": read["position"],
            "data": read["data"][-1],
        }


async def test_a_member_of_another_user_is_to_be_unlinked_first(
    notebook: Database, writer: httpx2.AsyncClient, roster: str
) -> None:
    own = await _own_member(writer, roster)
    bram = str(user_named(notebook, "bram"))

    refused = await writer.patch(
        own["address"], json={"based_on": own["position"], "user_id": bram}
    )

    assert refused.json() == {
        "type": MEMBER_IS_LINKED,
        "title": "The member is linked to another user",
        "status": 409,
    }


async def test_a_link_that_meets_an_unlinking_is_refused_with_no_user_there(
    notebook: Database, writer: httpx2.AsyncClient, added: dict[str, Any]
) -> None:
    bram, carla = (str(user_named(notebook, name)) for name in ("bram", "carla"))
    linked = await writer.patch(
        added["address"], json={"based_on": added["position"], "user_id": bram}
    )
    await writer.patch(
        added["address"], json={"based_on": linked.json()["position"], "user_id": None}
    )

    refused = await writer.patch(
        added["address"], json={"based_on": linked.json()["position"], "user_id": carla}
    )

    assert (refused.status_code, refused.json()["type"]) == (409, CHANGED_SINCE)
    assert refused.json()["data"] == {"user_id": None}


async def test_a_member_waits_for_a_name_and_no_longer_when_it_is_taken_away(
    writer: httpx2.AsyncClient, campaign_id: UUID, roster: str, joost: dict[str, Any]
) -> None:
    added = await writer.post(roster, json={**joost, "waits_for": " Joost "})
    member = added.json()["data"]
    address = f"{roster}/{member['id']}"

    taken_away = await writer.patch(
        address, json={"based_on": added.json()["position"], "waits_for": None}
    )
    another = await writer.patch(
        address, json={"based_on": taken_away.json()["position"], "waits_for": "jdewit"}
    )

    assert (added.status_code, member["user_id"], member["waits_for"]) == (201, None, "Joost")
    assert taken_away.json()["data"] == {**member, "waits_for": None}
    assert another.json()["data"] == {**member, "waits_for": "jdewit"}
    # Who had the member wait, and for whom, is in the history.
    history = (await writer.get(f"/api/campaigns/{campaign_id}/changes")).json()["data"][:3]
    assert [each["things"][0]["value"]["waits_for"] for each in history] == [
        "jdewit",
        None,
        "Joost",
    ]
    assert [each["made_by"]["name"] for each in history] == ["Alice"] * 3


async def test_a_name_that_a_user_has_already_links_them_at_once(
    notebook: Database,
    writer: httpx2.AsyncClient,
    brams_phone: httpx2.AsyncClient,
    roster: str,
    added: dict[str, Any],
) -> None:
    bram, carla = (user_named(notebook, name) for name in ("bram", "carla"))
    keep_claims(notebook, bram, UserClaims("Bram", "bram"))
    keep_claims(notebook, carla, UserClaims("Carla", "carla"))

    corrected = await writer.patch(
        added["address"], json={"based_on": added["position"], "waits_for": " BRAM "}
    )
    carlas = {"request_id": str(uuid7()), "name": "Carla", "waits_for": "carla"}
    new = await writer.post(roster, json=carlas)

    assert corrected.json()["data"] == {**added["data"], "user_id": str(bram)}
    assert (await brams_phone.get(roster)).status_code == 200
    assert (new.status_code, new.json()["data"]["user_id"]) == (201, str(carla))
    assert new.json()["data"]["waits_for"] is None


async def test_a_name_another_member_waits_for_is_refused_with_that_member(
    writer: httpx2.AsyncClient, roster: str, joost: dict[str, Any], added: dict[str, Any]
) -> None:
    waits = {**joost, "request_id": str(uuid7()), "waits_for": "bram"}
    first = (await writer.post(roster, json=waits)).json()

    for refused in (
        await writer.post(roster, json={**waits, "request_id": str(uuid7())}),
        await writer.patch(
            added["address"], json={"based_on": added["position"], "waits_for": "Bram"}
        ),
    ):
        assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
        assert refused.json() == {
            "type": USERNAME_WAITED_FOR,
            "title": "Another member of this campaign waits for that name",
            "status": 409,
            **first,
        }


async def test_a_name_taken_away_after_its_user_was_linked_leaves_the_user_and_shows_them(
    notebook: Database,
    writer: httpx2.AsyncClient,
    campaign_id: UUID,
    roster: str,
    joost: dict[str, Any],
) -> None:
    read = (await writer.post(roster, json={**joost, "waits_for": "bram"})).json()
    bram = user_named(notebook, "bram")
    with record_change(notebook, user_id=None, campaign_id=campaign_id) as write:
        write.change(MEMBER, {"id": UUID(read["data"]["id"]), "user_id": bram, "waits_for": None})
    address = f"{roster}/{read['data']['id']}"

    late = await writer.patch(address, json={"based_on": read["position"], "waits_for": None})
    refused = await writer.patch(address, json={"based_on": read["position"], "waits_for": "carla"})

    linked = {**read["data"], "user_id": str(bram), "waits_for": None}
    assert (late.status_code, late.json()["data"]) == (200, linked)
    assert (refused.status_code, refused.json()["type"]) == (409, CHANGED_SINCE)
    assert refused.json()["data"] == {"user_id": str(bram), "waits_for": None}
