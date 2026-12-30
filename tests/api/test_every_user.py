# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the route with every user, which is the admin's.

How the users are sorted, and that one without names is left out, is in
``tests/storage/test_users.py``; that only an admin may ask, in
``test_admin_routes.py`` and ``test_who_may_ask.py``.
"""

from typing import TYPE_CHECKING

import httpx2
import pytest

from scripts.developer_server import DEVELOPER_ISSUER
from tests.support.campaigns import add_another_campaign, add_member, user_named
from tests.support.login import AS_DEVELOPER
from whatshisname.api.admins import Admins
from whatshisname.api.app import CLIENT_DIR_VARIABLE, create_app
from whatshisname.storage.users import UserClaims, keep_claims

if TYPE_CHECKING:
    from whatshisname.storage.engines import Database

pytestmark = [pytest.mark.medium, pytest.mark.anyio]


async def test_an_admin_who_is_part_of_no_campaign_reads_every_user_with_a_name(
    monkeypatch: pytest.MonkeyPatch, notebook: Database
) -> None:
    monkeypatch.delenv(CLIENT_DIR_VARIABLE, raising=False)
    bram = user_named(notebook, "bram")
    keep_claims(notebook, bram, UserClaims("Bram", None))
    add_member(notebook, add_another_campaign(notebook), name="Bram", user_id=bram, archived=0)
    user_named(notebook, "nameless")
    app = create_app(AS_DEVELOPER, notebook, Admins(DEVELOPER_ISSUER, frozenset({"alice"})))

    async with httpx2.AsyncClient(
        transport=httpx2.ASGITransport(app=app), base_url="http://testserver"
    ) as http:
        answer = await http.get("/api/admin/users")
        campaigns = (await http.get("/api/campaigns")).json()

    alice = user_named(notebook, "alice")
    assert campaigns["data"] == []
    assert answer.status_code == 200
    assert answer.json() == {
        "position": campaigns["position"],
        "data": [
            {"id": str(alice), "name": "alice", "preferred_username": "alice"},
            {"id": str(bram), "name": "Bram", "preferred_username": None},
        ],
    }
