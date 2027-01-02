# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Revisions of the database that a test writes for itself."""

from __future__ import annotations

from textwrap import dedent, indent
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from pathlib import Path


class Revisions:
    """A folder of revisions the test writes, each following the one before it."""

    def __init__(self, folder: Path) -> None:
        """Start with an empty folder."""
        self.folder = folder
        self._count = 0

    def add(self, upgrade: str) -> None:
        """Add a revision numbered one higher, whose upgrade runs these statements."""
        before = str(self._count) if self._count else None
        self._count += 1
        (self.folder / f"r{self._count}.py").write_text(
            "import sqlalchemy as sa\nfrom alembic import op\n"
            f"revision = '{self._count}'\ndown_revision = {before!r}\n"
            f"def upgrade():\n{indent(dedent(upgrade), '    ')}\n"
        )

    def add_generation(self) -> None:
        """Add the notebook's own revision that opening its database cannot do without."""
        name = "r0003_generation"
        self.add(f"from whatshisname.storage.migrations.versions import {name}\n{name}.upgrade()")
