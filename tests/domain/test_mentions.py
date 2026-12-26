# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of what in a text is a mention, also of an entity that its save still has to make."""

from uuid import UUID

import pytest
from hypothesis import given
from hypothesis import strategies as st

from whatshisname.domain.entries import with_text_added
from whatshisname.domain.mentions import KEY, mentioned_in, new_mentioned_in, with_new_mentions

ALDRIC = UUID("019b2a00-0000-7000-8000-00000000abcd")
MILL = UUID("019b2a00-0000-7000-8000-00000000ef01")


@pytest.mark.small
def test_each_mentioned_entity_is_named_once_in_the_order_in_which_they_first_come() -> None:
    text = f"@[e:{MILL}]: @[e:{ALDRIC}]@[e:{MILL}] left.\r\n[@[e:{ALDRIC}]] stayed."

    assert mentioned_in(text) == [MILL, ALDRIC]


@pytest.mark.small
@pytest.mark.parametrize(
    "text",
    [
        "Aldric, or @Aldric.",
        f"@[e:{str(ALDRIC).upper()}]",
        f"@[E:{ALDRIC}]",
        f"@[e:{ALDRIC.hex}]",
        f"@[e:{str(ALDRIC)[:-1]}]",
        f"@[e:{ALDRIC}0]",
        f"@[e:{ALDRIC}",
        f"@[e: {ALDRIC}]",
        f"@[e:{ALDRIC}\n]",
        f"[e:{ALDRIC}]",
        f"@[new:{ALDRIC}]",
        "@[e:]",
    ],
    ids=[
        "a name",
        "capitals in the identifier",
        "a capital in the mark",
        "no dashes",
        "one figure short",
        "one figure long",
        "not closed",
        "a space",
        "a line break",
        "no at sign",
        "another mark",
        "no identifier",
    ],
)
def test_what_is_not_exactly_a_token_is_plain_text(text: str) -> None:
    assert mentioned_in(text) == []


# Few characters, of which a token is made: Hypothesis then comes near to one often.
NEARLY = st.text(alphabet="@[e:]-0aA \n", max_size=12)
TEXTS = st.lists(st.one_of(NEARLY, st.uuids().map(lambda each: f"@[e:{each}]")), max_size=6).map(
    "".join
)


@pytest.mark.medium
@given(st.lists(st.tuples(NEARLY, st.uuids())), NEARLY)
def test_every_token_is_found_whatever_is_typed_around_it(
    mentions: list[tuple[str, UUID]], last: str
) -> None:
    text = "".join(f"{before}@[e:{each}]" for before, each in mentions) + last

    assert mentioned_in(text) == list(dict.fromkeys(each for _, each in mentions))


@pytest.mark.medium
@given(present=TEXTS, added=TEXTS.filter(str.strip))
def test_added_text_makes_no_mention_with_what_was_there(present: str, added: str) -> None:
    whole = with_text_added(present, added)

    each = [*mentioned_in(present), *mentioned_in(added)]
    assert mentioned_in(whole) == list(dict.fromkeys(each))


@pytest.mark.small
def test_a_new_entity_is_mentioned_by_its_key_and_then_by_its_identifier() -> None:
    text = f"@[new:b-1]: @[new:A_2]@[new:b-1] left @[e:{MILL}].\r\n"

    assert new_mentioned_in(text) == ["b-1", "A_2"]
    other = UUID(int=1)
    whole = with_new_mentions(text, {"A_2": ALDRIC, "b-1": other})
    assert whole == f"@[e:{other}]: @[e:{ALDRIC}]@[e:{other}] left @[e:{MILL}].\r\n"


@pytest.mark.small
def test_a_new_entity_that_was_not_made_is_not_mentioned() -> None:
    with pytest.raises(KeyError):
        with_new_mentions("@[new:a] and @[new:b]", {"a": ALDRIC})


@pytest.mark.small
@pytest.mark.parametrize(
    "text",
    [
        "@[new:]",
        "@[new:Old Mill]",
        "@[new:a",
        "[new:a]",
        "@[New:a]",
        "@[new:\N{KELVIN SIGN}]",
        f"@[new:{'a' * 65}]",
    ],
    ids=["no key", "a space", "not closed", "no at sign", "a capital", "no ASCII", "too long"],
)
def test_what_is_not_exactly_the_token_of_a_new_entity_is_plain_text(text: str) -> None:
    assert new_mentioned_in(text) == []
    assert with_new_mentions(text, {}) == text


@pytest.mark.medium
@given(st.lists(st.tuples(NEARLY, st.from_regex(KEY, fullmatch=True))), NEARLY)
def test_every_new_mention_becomes_one_like_any_other_and_the_rest_stays(
    mentions: list[tuple[str, str]], last: str
) -> None:
    text = "".join(f"{before}@[new:{key}]" for before, key in mentions) + last
    made = {key: UUID(int=number) for number, key in enumerate(new_mentioned_in(text))}

    whole = with_new_mentions(text, made)

    assert whole == "".join(f"{before}@[e:{made[key]}]" for before, key in mentions) + last
    assert mentioned_in(whole) == list(made.values())
