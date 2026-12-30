# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Text rules shared by matching, searching and sorting."""

import unicodedata


def fold(text: str) -> str:
    """Return the form of a text used to match and sort names.

    Two texts that differ only in case or in accents fold to the same string,
    so "Éowyn", "eowyn" and "EOWYN" all match one another.

    Args:
        text: The text as a user wrote it.

    Returns:
        The text case-folded, with compatibility characters expanded and
        accents removed.
    """
    folded = _fold_once(text)
    # Expanding a compatibility character can yield capitals ("℡" becomes
    # "TEL"), so one pass is not always enough to reach a stable form.
    while (again := _fold_once(folded)) != folded:
        folded = again
    return folded


def comparable_name(name: str) -> str:
    """Give the form in which two names count as one, where no two may be the same.

    Capitals and the spaces around it make no difference; accents do, unlike
    in ``fold``, which is for finding a name and not for refusing one.

    Args:
        name: The name as a user wrote it.

    Returns:
        What to compare with that of another one; empty for a blank name.
    """
    return name.strip().casefold()


def _fold_once(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    return "".join(char for char in decomposed if not unicodedata.combining(char))
