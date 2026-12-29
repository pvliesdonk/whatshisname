# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""What GitHub makes of an expression in a workflow, for the tests that read `ci.yml`."""

import re


def evaluated(value: str, *, event: str, ref: str) -> object:
    """Give the value a workflow's key has in a run.

    It knows `github.event_name`, `github.ref`, strings in single quotes, `==`,
    `!=`, `&&` and `||`, which in these uses mean what they do in Python.
    Anything else in an expression raises an error.

    Args:
        value: The key's text: one whole `${{ }}` expression, or plain text.
        event: The event that started the run.
        ref: The branch, tag or pull request it runs on, as `github.ref`.

    Returns:
        The expression's value, or the text itself when it is not one.
    """
    expression = re.fullmatch(r"\$\{\{(.*)\}\}", value.strip(), re.DOTALL)
    if expression is None:
        return value
    python = expression[1].strip().replace("&&", " and ").replace("||", " or ")
    names = {"event_name": event, "ref": ref}
    python = re.sub(r"\bgithub\.(\w+)", lambda name: repr(names[name[1]]), python)
    return eval(python, {"__builtins__": {}})  # noqa: S307 -- text of this repository's own workflow
