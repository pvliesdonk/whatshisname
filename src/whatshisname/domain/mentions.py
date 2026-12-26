# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""How a mention is written in a text.

What is a mention and what is plain text is in ``docs/design/storage.md``,
Mentions in a text.
"""

import re
from typing import Final
from uuid import UUID

_MENTION: Final = re.compile(
    r"@\[e:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]"
)
"""The token that stands for a mention, with the entity's identifier as the server writes one."""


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
