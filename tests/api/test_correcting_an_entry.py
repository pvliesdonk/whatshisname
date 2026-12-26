# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the route that corrects an entry, and of what other routes answer once one is emptied.

Which correction is refused, what becomes of two at the same moment, and who
wrote a corrected entry: ``tests/storage/test_entries.py``. Which text is
blank: ``tests/domain/test_entries.py``.
"""

from datetime import date
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid7

import httpx2
import pytest

from scripts.developer_server import DEVELOPER_ISSUER, FixedNameLogin
from tests.support.campaigns import add_entity_in, add_entry, add_member, add_session
from tests.support.database import another_writing, rows
from tests.support.login import AS_DEVELOPER, NOTEBOOK_URL, WITHOUT_A_LOGIN_SESSION
from whatshisname.api.app import create_app
from whatshisname.api.entries import NO_SUCH_ENTRY
from whatshisname.api.forgery import REQUEST_HEADER
from whatshisname.api.problems import (
    CHANGED_SINCE,
    FORGED_REQUEST,
    INVALID_REQUEST,
    NOT_A_MEMBER,
    NOT_LOGGED_IN,
    PROBLEM_MEDIA_TYPE,
    SAVED_AND_REMOVED,
)
from whatshisname.api.reads import position_text
from whatshisname.api.writes import CANNOT_SAVE
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.tables import ENTRY, LIST
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from pathlib import Path

    from whatshisname.api.login import Login
    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]

FROM_THE_PAGE = {REQUEST_HEADER: "tests"}


@pytest.fixture
def mill(notebook: Database, campaign_id: UUID) -> str:
    """The address of the Old Mill, which has an entry for each of the two sessions."""
    entity_id = add_entity_in(notebook, campaign_id)
    for day, text in ((3, "It burns."), (23, "It creaks.")):
        session_id = add_session(notebook, campaign_id, on=date(2026, 12, day))
        add_entry(notebook, campaign_id, entity_id=entity_id, session_id=session_id, text=text)
    return f"/api/campaigns/{campaign_id}/entities/{entity_id}"


@pytest.fixture
def burns(notebook: Database, campaign_id: UUID, mill: str) -> str:
    """The address of what the Old Mill's journal says for the older session."""
    assert mill
    entry = next(each for each in rows(notebook, ENTRY) if each["text"] == "It burns.")
    return f"/api/campaigns/{campaign_id}/entries/{entry['id']}"


def correcting(notebook: Database, text: str) -> dict[str, Any]:
    """The body of a request that gives an entry this text, from a user who has read it just now."""
    with read_notebook(notebook) as reading:
        return {"based_on": position_text(reading.position), "text": text}


async def test_an_entry_of_an_older_session_is_corrected_and_answered_with_its_entity(
    notebook: Database, writer: httpx2.AsyncClient, mill: str, burns: str
) -> None:
    before = (await writer.get(mill)).json()

    # Markup, and line breaks at its end, not to be touched.
    text = " <b>It</b> burned down. \r\n"
    corrected = await writer.patch(burns, json={"based_on": before["position"], "text": text})

    assert corrected.status_code == 200
    older, latest = before["data"]["journal"]
    alice = find_or_add_user(notebook, issuer=DEVELOPER_ISSUER, subject="alice")
    by_alice = [{"user_id": str(alice), "name": "Alice"}]
    journal = [{**older, "text": text, "written_by": by_alice}, latest]
    assert corrected.json()["data"] == {**before["data"], "journal": journal}
    assert corrected.json() == (await writer.get(mill)).json()


async def test_a_correction_that_meets_another_is_refused_with_the_text_it_has_now(
    notebook: Database, writer: httpx2.AsyncClient, mill: str, burns: str
) -> None:
    said = correcting(notebook, "It burned down.")
    now = (await writer.patch(burns, json=said)).json()

    refused = await writer.patch(burns, json={**said, "text": "It stands."})

    assert refused.status_code == 409
    assert refused.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert refused.json() == {
        "type": CHANGED_SINCE,
        "title": "What the correction would overwrite was changed after based_on",
        "status": 409,
        "position": now["position"],
        "data": {"text": "It burned down.", "mentioned_entities": []},
    }
    assert (await writer.get(mill)).json() == now


async def test_of_two_users_who_correct_an_entry_the_second_can_still_choose_their_own(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, mill: str, burns: str
) -> None:
    bob = find_or_add_user(notebook, issuer=DEVELOPER_ISSUER, subject="bob")
    add_member(notebook, campaign_id, name="Bob", user_id=bob, archived=0)
    transport = httpx2.ASGITransport(app=create_app(FixedNameLogin(name="bob"), notebook))
    bobs = correcting(notebook, "It stands.")
    await writer.patch(burns, json=correcting(notebook, "It burned down."))

    async with httpx2.AsyncClient(
        transport=transport, base_url="http://testserver", headers=FROM_THE_PAGE
    ) as other:
        refused = await other.patch(burns, json=bobs)
        chosen = await other.patch(burns, json={**bobs, "based_on": refused.json()["position"]})

    assert (refused.status_code, refused.json()["data"]["text"]) == (409, "It burned down.")
    [older, _] = (await writer.get(mill)).json()["data"]["journal"]
    assert older == chosen.json()["data"]["journal"][0]
    assert older["text"] == "It stands."
    assert [each["name"] for each in older["written_by"]] == ["Alice", "Bob"]


async def test_a_text_that_is_no_position_is_an_unknown_one(
    writer: httpx2.AsyncClient, burns: str
) -> None:
    refused = await writer.patch(burns, json={"based_on": "x", "text": "It stands."})
    assert (refused.status_code, refused.json()["type"]) == (409, CHANGED_SINCE)


@pytest.mark.parametrize("blank", ["", " \u00a0\r\n"], ids=["empty", "only spaces"])
async def test_blank_text_empties_the_entry_and_a_repeat_changes_nothing(
    writer: httpx2.AsyncClient, mill: str, burns: str, blank: str
) -> None:
    before = (await writer.get(mill)).json()
    nothing = {"based_on": before["position"], "text": blank}

    emptied = await writer.patch(burns, json=nothing)
    again = await writer.patch(burns, json=nothing)

    assert (emptied.status_code, again.status_code) == (200, 200)
    assert emptied.json()["data"]["journal"] == before["data"]["journal"][1:]
    assert again.json() == emptied.json()


async def test_a_correction_of_what_was_emptied_since_is_refused_with_no_text(
    notebook: Database, writer: httpx2.AsyncClient, burns: str
) -> None:
    said = correcting(notebook, "")
    now = (await writer.patch(burns, json=said)).json()

    refused = await writer.patch(burns, json={**said, "text": "It burned down."})

    assert (refused.status_code, refused.json()["type"]) == (409, CHANGED_SINCE)
    nothing = {"text": "", "mentioned_entities": []}
    assert (refused.json()["data"], refused.json()["position"]) == (nothing, now["position"])


async def test_an_emptied_entry_that_gets_its_text_back_is_the_same_and_has_nothing_changed(
    notebook: Database, writer: httpx2.AsyncClient, mill: str, burns: str
) -> None:
    await writer.patch(burns, json=correcting(notebook, ""))

    back = await writer.patch(burns, json=correcting(notebook, "It burns."))

    assert back.status_code == 200
    entry_id = burns.rpartition("/")[2]
    older, _latest = back.json()["data"]["journal"]
    assert (older["id"], older["text"]) == (entry_id, "It burns.")
    history = (await writer.get(f"{mill}/changes")).json()["data"]
    [now], [gone] = history[0]["things"], history[1]["things"]
    assert (now["id"], now["removed"], now["changed"]) == (entry_id, False, [])
    assert (now["value"]["text"], gone["removed"]) == ("It burns.", True)


async def test_an_entry_there_is_not_and_one_of_the_campaign_itself_are_not_found(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, burns: str
) -> None:
    session_id = rows(notebook, ENTRY)[0]["session_id"]
    evening = add_entry(notebook, campaign_id, entity_id=None, session_id=session_id, text="Late.")
    said = correcting(notebook, "It burned down.")

    entries = burns.rpartition("/")[0]
    answers = [
        await writer.patch(f"{entries}/{entry_id}", json=said) for entry_id in (uuid7(), evening)
    ]

    assert [(each.status_code, each.json()["detail"]) for each in answers] == [
        (404, NO_SUCH_ENTRY)
    ] * 2


@pytest.mark.parametrize(
    ("said", "kind"),
    [({}, "missing"), ({"text": None}, "string_type")],
    ids=["left out", "null"],
)
async def test_a_correction_without_a_text_is_refused(
    writer: httpx2.AsyncClient, mill: str, burns: str, said: dict[str, Any], kind: str
) -> None:
    before = (await writer.get(mill)).json()

    response = await writer.patch(burns, json={"based_on": before["position"], **said})

    assert (response.status_code, response.json()["type"]) == (422, INVALID_REQUEST)
    assert response.json()["errors"] == [{"place": ["body", "text"], "kind": kind}]
    assert (await writer.get(mill)).json() == before


@pytest.mark.parametrize("archived", [None, 1], ids=["no member", "an archived one"])
async def test_a_user_without_a_member_in_use_corrects_no_entry(
    notebook: Database,
    notebook_client: httpx2.AsyncClient,
    campaign_id: UUID,
    burns: str,
    archived: int | None,
) -> None:
    alice = find_or_add_user(notebook, issuer=DEVELOPER_ISSUER, subject="alice")
    if archived is not None:
        add_member(notebook, campaign_id, name="Alice", user_id=alice, archived=archived)
    before = rows(notebook, ENTRY)

    refused = await notebook_client.patch(
        burns, json=correcting(notebook, "It stands."), headers=FROM_THE_PAGE
    )

    assert (refused.status_code, refused.json()["type"]) == (403, NOT_A_MEMBER)
    assert rows(notebook, ENTRY) == before


@pytest.mark.usefixtures("writer")  # So that alice does have a member.
@pytest.mark.parametrize(
    ("login", "headers", "refusal"),
    [
        (WITHOUT_A_LOGIN_SESSION, FROM_THE_PAGE, (401, NOT_LOGGED_IN)),
        (AS_DEVELOPER, {}, (403, FORGED_REQUEST)),
    ],
    ids=["not logged in", "a forged request"],
)
async def test_a_request_without_a_login_or_not_from_the_page_corrects_no_entry(
    notebook: Database, burns: str, login: Login, headers: dict[str, str], refusal: tuple[int, str]
) -> None:
    before = rows(notebook, ENTRY)

    transport = httpx2.ASGITransport(app=create_app(login, notebook))
    async with httpx2.AsyncClient(transport=transport, base_url=NOTEBOOK_URL) as http:
        refused = await http.patch(burns, json=correcting(notebook, "It stands."), headers=headers)

    assert (refused.status_code, refused.json()["type"]) == refusal
    assert rows(notebook, ENTRY) == before


async def test_a_correction_while_another_writes_is_refused_and_can_be_sent_again(
    notebook: Database, writer: httpx2.AsyncClient, burns: str, tmp_path: Path
) -> None:
    said = correcting(notebook, "It burned down.")
    with another_writing(notebook, tmp_path / "notebook.db"):
        busy = await writer.patch(burns, json=said)
    retried = await writer.patch(burns, json=said)

    assert (busy.status_code, busy.json()["detail"]) == (503, CANNOT_SAVE)
    assert retried.status_code == 200


async def test_added_text_that_arrives_again_after_its_entry_was_emptied_was_saved_and_removed(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID, mill: str
) -> None:
    session_id = add_session(notebook, campaign_id, on=date(2026, 12, 26))
    text = {"request_id": str(uuid7()), "session_id": str(session_id), "text": "It leans."}
    added = (await writer.post(f"{mill}/journal/append", json=text)).json()
    entry = f"/api/campaigns/{campaign_id}/entries/{added['data']['journal'][-1]['id']}"
    emptied = await writer.patch(entry, json={"based_on": added["position"], "text": ""})

    again = await writer.post(f"{mill}/journal/append", json=text)

    assert again.status_code == 410
    assert again.headers["content-type"] == PROBLEM_MEDIA_TYPE
    assert again.json() == {
        "type": SAVED_AND_REMOVED,
        "title": "The text was saved before, and its entry was emptied since",
        "status": 410,
    }
    assert (await writer.get(mill)).json() == emptied.json()


async def test_an_added_entity_that_arrives_again_after_its_first_entry_was_emptied_is_there(
    notebook: Database, writer: httpx2.AsyncClient, campaign_id: UUID
) -> None:
    session_id = add_session(notebook, campaign_id, on=date(2026, 12, 26))
    stranger = {
        "request_id": str(uuid7()),
        "list_id": str(rows(notebook, LIST)[0]["id"]),
        "title": "The hooded stranger",
        "summary": "",
        "first_entry": {"session_id": str(session_id), "text": "Asked for Aldric."},
    }
    entities = f"/api/campaigns/{campaign_id}/entities"
    added = (await writer.post(entities, json=stranger)).json()
    entry = f"/api/campaigns/{campaign_id}/entries/{added['data']['journal'][0]['id']}"
    emptied = await writer.patch(entry, json={"based_on": added["position"], "text": ""})

    again = await writer.post(entities, json=stranger)

    assert (again.status_code, again.json()["data"]) == (200, emptied.json()["data"])
    assert again.json()["data"]["journal"] == []
