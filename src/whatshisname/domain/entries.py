# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""How the text of an entry grows and is corrected, and who wrote it.

What the rules are for is in ``docs/design/storage.md``, Adding text to an entry,
Correcting an entry and Reading a journal.
"""

from typing import TYPE_CHECKING, Final

if TYPE_CHECKING:
    from collections.abc import Iterable
    from uuid import UUID

BETWEEN_ADDITIONS: Final = "\n\n"
"""What comes between two additions: an empty line, so that each is a paragraph of its own."""


class BlankTextError(Exception):
    """There is no text in what someone adds."""


def with_text_added(present: str, added: str) -> str:
    """Put text after what an entry holds.

    Both stay exactly as they were typed, line breaks at their ends included:
    the empty line comes between them whatever they end and begin with.

    Args:
        present: What the entry holds; empty for an entry still to be made.
        added: The text to add.

    Returns:
        The whole text of the entry.

    Raises:
        BlankTextError: What is added is empty, or only spaces and line breaks.
    """
    if _is_blank(added):
        message = "there is no text to add"
        raise BlankTextError(message)
    return f"{present}{BETWEEN_ADDITIONS}{added}" if present else added


def corrected_text(typed: str) -> str:
    """Tell what an entry holds once someone replaced its text.

    Args:
        typed: The whole text they gave instead.

    Returns:
        That text exactly as it was typed, or nothing when it is blank: the
        entry is then left without text, and no longer exists.
    """
    return "" if _is_blank(typed) else typed


def _is_blank(text: str) -> bool:
    """Whether a text is empty, or only spaces and line breaks."""
    return not text.strip()


def writers(
    changed_by: Iterable[tuple[UUID | None, UUID | None]],
) -> list[tuple[UUID, UUID | None]]:
    """Tell who wrote an entry: which users, and as which members of the campaign.

    Whoever changed it wrote it, by adding to it or by correcting it.

    Args:
        changed_by: The user of each change that touched the entry, None for
            one the notebook itself made, with the member they had then, None
            for none; in the order of the changes.

    Returns:
        Each user once for each member they had as they wrote, and once for
        having none, in the order in which they first wrote so.
    """
    return list(
        dict.fromkeys(
            (user_id, member_id) for user_id, member_id in changed_by if user_id is not None
        )
    )
