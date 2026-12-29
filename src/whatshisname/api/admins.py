# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Who the admins are: the users whom the operator names in a setting.

How the setting works: ``docs/design/login.md``, Who is an admin. What a login
service's subject may look like, and that it says who someone is only together
with the issuer: ``docs/design/reference/authorization-mechanisms.md``, What
the standards define.
"""

from dataclasses import dataclass
from typing import TYPE_CHECKING, Final

if TYPE_CHECKING:
    from collections.abc import Mapping

    from whatshisname.storage.users import Identity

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
