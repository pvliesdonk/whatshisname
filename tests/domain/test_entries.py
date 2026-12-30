# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of how the text of an entry grows and is corrected, and of who wrote it."""

from uuid import uuid7

import pytest

from whatshisname.domain.entries import BlankTextError, corrected_text, with_text_added, writers

pytestmark = pytest.mark.small


@pytest.mark.parametrize(
    ("present", "added", "whole"),
    [
        pytest.param("", " It creaks. \n", " It creaks. \n", id="the first text"),
        pytest.param(
            "It creaks.", "It burns.", "It creaks.\n\nIt burns.", id="after an empty line"
        ),
        pytest.param(
            "It creaks.\r\n\r\n",
            "\n  It burns.\n",
            "It creaks.\r\n\r\n\n\n\n  It burns.\n",
            id="line breaks at the ends stay",
        ),
    ],
)
def test_text_is_added_after_an_empty_line_and_both_stay_as_typed(
    present: str, added: str, whole: str
) -> None:
    assert with_text_added(present, added) == whole


@pytest.mark.parametrize("blank", ["", " \t\r\n\N{NO-BREAK SPACE}"], ids=["empty", "only spaces"])
def test_blank_text_is_refused(blank: str) -> None:
    with pytest.raises(BlankTextError):
        with_text_added("It creaks.", blank)


@pytest.mark.parametrize(
    ("typed", "whole"),
    [(" It burns. \n", " It burns. \n"), (" \t\r\n\N{NO-BREAK SPACE}", "")],
    ids=["as typed", "nothing for a blank one"],
)
def test_a_corrected_entry_has_the_text_as_typed_or_none(typed: str, whole: str) -> None:
    assert corrected_text(typed) == whole


def test_an_entry_has_each_user_once_for_each_member_they_had_in_the_order_they_wrote() -> None:
    anna, bram, as_anna, as_bram, as_brenda = (uuid7() for _ in range(5))
    changed_by = [
        (bram, as_bram),
        (None, None),
        (anna, as_anna),
        (bram, as_brenda),
        (bram, as_bram),
        (anna, None),
    ]
    assert writers(changed_by) == [
        (bram, as_bram),
        (anna, as_anna),
        (bram, as_brenda),
        (anna, None),
    ]
