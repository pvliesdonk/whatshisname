# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""What every declared table is held to, and the database to the declared tables.

``docs/design/storage.md``, Adding a table, says what these checks are for.
"""

from __future__ import annotations

import re
from typing import TYPE_CHECKING, Any, Final

from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import UniqueConstraint, create_engine, inspect
from sqlalchemy.pool import StaticPool

if TYPE_CHECKING:
    from collections.abc import Callable, Iterator

    from sqlalchemy import Column, Connection, MetaData, Table

type Rule = Callable[[Table], Iterator[str]]
"""Says what is wrong with one declared table; its ``metadata`` leads to the others."""


WITHOUT_VERSIONS: Final = frozenset({"change", "generation", "login_session", "user_claims"})
"""The tables that have no versions, on purpose."""


def is_strict(table: Table) -> Iterator[str]:
    """Hold a table to SQLite's STRICT, without which a column takes any type."""
    if not table.dialect_options["sqlite"]["strict"]:
        yield "is not STRICT"


def names_its_constraints(table: Table) -> Iterator[str]:
    """Hold a table to named constraints.

    ``METADATA`` names them, and refuses a CHECK declared without a name. This
    finds the one it does not refuse: a CHECK that comes with a column's type.
    """
    for constraint in table.constraints:
        if not isinstance(constraint.name, str):
            yield f"has a {type(constraint).__name__} without a name"


def matches_its_versions(table: Table) -> Iterator[str]:
    """Hold a table to its versions table, which repeats it for every change.

    A table without one has to be named in ``WITHOUT_VERSIONS``, so that none
    goes without by oversight.
    """
    tables = table.metadata.tables
    current = tables.get(table.name.removesuffix("_version"), table)
    if table.name in WITHOUT_VERSIONS or current is not table:
        return
    versions = tables.get(f"{table.name}_version")
    if versions is None:
        yield "has no versions table"
        return
    added = {"change_number", "removed"}
    if missing := added - set(versions.columns.keys()):
        yield f"has a versions table without {', '.join(sorted(missing))}"
    wants = [_described(column) for column in table.columns]
    has = [_described(column) for column in versions.columns if column.name not in added]
    if has != wants:
        yield f"has the columns {wants}, and its versions table {has}"
    key = [*table.primary_key.columns.keys(), "change_number"]
    if versions.primary_key.columns.keys() != key:
        yield f"has a versions table whose primary key is not {key}"
    if {to.referred_table.name for to in versions.foreign_key_constraints} != {"change"}:
        yield "has a versions table that points at something else than its change"
    if ["change_number"] not in [index.columns.keys() for index in versions.indexes]:
        yield "has a versions table without an index on change_number"


def stays_in_its_campaign(table: Table) -> Iterator[str]:
    """Hold what is in a campaign to it: every key to a thing in a campaign names the campaign.

    The versions of the campaign itself name it by their own ``id``. ``change``
    is left out: its campaign is null in the notebook's own history.
    """
    named_by = "id" if table.name == "campaign_version" else "campaign_id"
    if table.name == "change" or named_by not in table.columns or table.name == "campaign":
        return
    if table.columns[named_by].nullable:
        yield f"may leave out its {named_by}"
    for key in table.foreign_key_constraints:
        pairs = [(element.parent.name, element.column.name) for element in key.elements]
        to = key.referred_table
        if "campaign_id" in to.columns and (named_by, "campaign_id") not in pairs:
            yield f"has a key to {to.name} that leaves the campaign out"
    if table.name.endswith("_version"):
        return
    if ("campaign_id", "campaign", "id") not in [
        (each.parent.name, each.column.table.name, each.column.name) for each in table.foreign_keys
    ]:
        yield "has no key to its campaign"
    if "id" in table.columns and ["campaign_id", "id"] not in [
        unique.columns.keys()
        for unique in table.constraints
        if isinstance(unique, UniqueConstraint)
    ]:
        yield "has no UNIQUE (campaign_id, id) for a key to point at"


def _described(column: Column[Any]) -> tuple[str, str, bool]:
    return column.name, repr(column.type), bool(column.nullable)


RULES: Final[tuple[Rule, ...]] = (
    is_strict,
    names_its_constraints,
    matches_its_versions,
    stays_in_its_campaign,
)
"""Every rule a declared table is held to; a new one joins here."""


def broken_rules(metadata: MetaData) -> list[str]:
    """Walk every declared table past every rule.

    Args:
        metadata: The declared tables.

    Returns:
        What is wrong, each naming its table.
    """
    return [
        f"{table.name} {problem}"
        for table in metadata.tables.values()
        for rule in RULES
        for problem in rule(table)
    ]


def differences(connection: Connection, metadata: MetaData) -> list[str]:
    """Compare a database's tables with the declared ones, in both directions.

    Alembic's comparison, the one behind ``alembic check``, sees tables,
    columns, types, defaults, foreign keys and indexes. What it does not see
    of them is read from SQLite, here and in a database made from the declared
    tables. Neither sees whether an index is descending or a column generated.

    Args:
        connection: The database.
        metadata: The declared tables.

    Returns:
        What differs; empty when the two agree.
    """
    context = MigrationContext.configure(
        connection,
        opts={"compare_server_default": True},
    )
    found = [f"Alembic: {difference}" for difference in compare_metadata(context, metadata)]
    engine = create_engine("sqlite://", poolclass=StaticPool)
    try:
        metadata.create_all(engine)
        with engine.connect() as declared:
            for name in set(inspect(connection).get_table_names()) & set(metadata.tables):
                has, wants = (_unseen_by_alembic(each, name) for each in (connection, declared))
                found += [
                    f"{name}, {part}: {has[part]} is declared as {wants[part]}"
                    for part in wants
                    if has[part] != wants[part]
                ]
    finally:
        engine.dispose()
    return found


def _unseen_by_alembic(connection: Connection, table: str) -> dict[str, Any]:
    """Read from SQLite what Alembic does not compare."""
    inspector = inspect(connection)
    written = connection.exec_driver_sql(
        "SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = ?", (table,)
    ).scalar_one()
    return {
        "columns in order": [column["name"] for column in inspector.get_columns(table)],
        # SQLite tells of these two nowhere else.
        "words": sorted(re.findall(r"AUTOINCREMENT|COLLATE \w+", _spaced_once(written.upper()))),
        "options": inspector.get_table_options(table),
        "primary key": inspector.get_pk_constraint(table),
        "checks": {
            check["name"]: _spaced_once(check["sqltext"])
            for check in inspector.get_check_constraints(table)
        },
        "uniques": {
            unique["name"]: unique["column_names"]
            for unique in inspector.get_unique_constraints(table)
        },
        # Not the inspector's, which ends a condition at a line break.
        "index conditions": {
            name: _spaced_once(re.split(r"\bWHERE\b", sql, maxsplit=1, flags=re.IGNORECASE)[-1])
            for name, sql in connection.exec_driver_sql(
                "SELECT name, sql FROM sqlite_schema"
                " WHERE type = 'index' AND tbl_name = ? AND sql LIKE '%WHERE%'",
                (table,),
            )
        },
        "foreign keys": sorted(str(key["name"]) for key in inspector.get_foreign_keys(table)),
    }


def _spaced_once(sql: str) -> str:
    """Take out what differs only in how the SQL is laid out."""
    return " ".join(sql.split())
