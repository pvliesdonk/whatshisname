# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Who the admins are, the users whom the operator names in a setting, and what is only theirs.

How the setting works: ``docs/design/login.md``, Who is an admin. What a login
service's subject may look like, and that it says who someone is only together
with the issuer: ``docs/design/reference/authorization-mechanisms.md``, What
the standards define.
"""

import logging
from dataclasses import dataclass
from typing import TYPE_CHECKING, Final
from urllib.parse import quote

from fastapi import APIRouter, Depends, Request
from starlette.status import HTTP_403_FORBIDDEN

from whatshisname.api.problems import NOT_AN_ADMIN, ProblemError
from whatshisname.api.reads import DatabaseDep
from whatshisname.api.schemas import NotAnAdmin
from whatshisname.storage.reading import read_notebook
from whatshisname.storage.users import find_identity

if TYPE_CHECKING:
    from collections.abc import Mapping

    from whatshisname.storage.users import Identity

_LOG: Final = logging.getLogger(__name__)

ADMINS_VARIABLE: Final = "WHATSHISNAME_ADMINS"
"""Names the admins, each by their subject at the login service, with commas between them."""


class AdminsSettingError(ValueError):
    """The setting that names the admins has a mistake, so the server must not start.

    Its message repeats no subject, since it goes to the log.
    """


@dataclass(frozen=True)
class Admins:
    """The admins the operator named.

    Attributes:
        issuer: The login service whose subjects these are.
        subjects: What it calls each of them, to the letter. None need have
            logged in yet.
    """

    issuer: str
    subjects: frozenset[str]

    @property
    def name_anyone(self) -> bool:
        """Whether the operator named an admin at all, also one who has not logged in yet."""
        return bool(self.subjects)

    def include(self, identity: Identity) -> bool:
        """Tell whether a user is an admin.

        Args:
            identity: Who the user is at the login service they logged in with.

        Returns:
            Whether the operator named them.
        """
        return identity.issuer == self.issuer and identity.subject in self.subjects


NO_ADMINS: Final = Admins(issuer="", subjects=frozenset())
"""Nobody is an admin."""


def load_admins(environ: Mapping[str, str], issuer: str) -> Admins:
    """Read who the admins are from the environment.

    Args:
        environ: The environment, such as ``os.environ``.
        issuer: The login's own login service, whose subjects the setting has.

    Returns:
        The admins; nobody when the setting is unset or blank.

    Raises:
        AdminsSettingError: An admin in the list is empty or has white space
            in it; the message names the setting and which one it is.
    """
    text = environ.get(ADMINS_VARIABLE, "").strip()
    if not text:
        return Admins(issuer, frozenset())
    subjects = [each.strip() for each in text.split(",")]
    for place, subject in enumerate(subjects, start=1):
        if not subject:
            message = f"{ADMINS_VARIABLE}: admin {place} is empty"
            raise AdminsSettingError(message)
        if len(subject.split()) > 1:
            message = (
                f"{ADMINS_VARIABLE}: admin {place} has white space in it; "
                "put a comma between two admins"
            )
            raise AdminsSettingError(message)
    return Admins(issuer, frozenset(subjects))


def require_admin(request: Request, database: DatabaseDep) -> None:
    """Let a request through only from an admin.

    Anyone else is told that it takes an admin. The refusal is logged, without
    their subject and without the address's query: that can hold what a user
    typed (``docs/design/threat-model.md``, T25).

    Args:
        request: The request, from a user who is logged in.
        database: The open database.

    Raises:
        ProblemError: The user is not an admin.
    """
    user_id = request.user.user_id
    with read_notebook(database) as reading:
        identity = find_identity(reading.connection, user_id)
    if request.app.state.admins.include(identity):
        return
    # The path is decoded, so it could hold a line break.
    address = quote(request.scope["path"])
    _LOG.warning("Refused user %s, not an admin: %s %s", user_id, request.method, address)
    raise ProblemError(
        NotAnAdmin(type=NOT_AN_ADMIN, title="Only an admin may do this", status=HTTP_403_FORBIDDEN)
    )


admin_router = APIRouter(
    dependencies=[Depends(require_admin)],
    responses={HTTP_403_FORBIDDEN: {"model": NotAnAdmin, "description": "Not an admin"}},
)
"""Every route that is the admin's, whatever its address."""
