# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""How a mention is written in a text.

What is a mention and what is plain text is in ``docs/design/storage.md``,
Mentions in a text.
"""

import re
from typing import TYPE_CHECKING, Final
from uuid import UUID

if TYPE_CHECKING:
    from collections.abc import Mapping

_MENTION: Final = re.compile(
    r"@\[e:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]"
)
"""The token that stands for a mention, with the entity's identifier as the server writes one."""

KEY: Final = "[A-Za-z0-9_-]{1,64}"
"""What the key of an entity that is still to be made is written with, as a regular expression."""

_NEW_MENTION: Final = re.compile(rf"@\[new:({KEY})\]")
"""The token that stands for a mention of such an entity, until the save that makes it."""


def mentioned_in(text: str) -> list[UUID]:
    """Tell which entities a text mentions.

    Args:
        text: The text, as it is stored. Whatever is not exactly a token in
            it, such as one with a capital in the identifier, is plain text.

    Returns:
        The identifier of each, once, in the order in which they first come;
        whether there is such an entity is for the caller to look up.
    """
    return list(dict.fromkeys(UUID(written) for written in _MENTION.findall(text)))


def new_mentioned_in(text: str) -> list[str]:
    """Tell which entities a text mentions that its save still has to make.

    Args:
        text: The text, as a user sends it.

    Returns:
        The key of each, once, in the order in which they first come.
    """
    return list(dict.fromkeys(_NEW_MENTION.findall(text)))


def with_new_mentions(text: str, made: Mapping[str, UUID]) -> str:
    """Mention entities by their identifiers, now that they have been made.

    Args:
        text: The text, as a user sent it.
        made: The identifier of each entity that was made for it, by its key.

    Returns:
        The text as it is to be stored, with everything else in it as it was.

    Raises:
        KeyError: The text mentions a new entity that was not made.
    """
    return _NEW_MENTION.sub(lambda token: f"@[e:{made[token[1]]}]", text)
