# Decision records

One file per decision that shapes the system and would be costly to reverse, numbered in the order they were taken: `NNNN-short-title.md`.

What a record decided stays as it was accepted. A decision that is reversed or replaced gets a new record that supersedes the old one, and the old one's status names it.

A record's wording may be corrected after it is accepted, so that it says what was decided more exactly, or in the terms of the [ontology](../design/ontology.md). Most records are drafted by an agent from what the owner said, and such a draft can carry a decision and miss its nuances. Each correction needs the owner's approval. It adds a `Reworded` line under the record's status, with the date, what changed and where the owner approved it; git keeps the earlier wording.

Each record has the same sections: status, context, the options that were considered, the decision, and its consequences. Where a line rests on what the owner said, it quotes the source; everything else is the reasoning of whoever wrote the record, and says so.

| Record | Decision | Status |
|---|---|---|
| [0001](0001-stack.md) | A FastAPI server and a SvelteKit single-page client, in one image | Accepted |
| [0002](0002-repository-layout.md) | The repository root is the Python project; the client lives in `client/` | Accepted |
| [0003](0003-single-server-process.md) | The notebook runs as one server process | Accepted |
| [0004](0004-claude-commands-unisolated.md) | Claude's commands in CI run without the env scrub or the sandbox | Accepted |
| [0005](0005-own-login.md) | The notebook logs its users in itself, with OpenID Connect, and keeps its own login session | Accepted |
| [0006](0006-one-change-log.md) | Every write is recorded once, in a history the live-update stream tails | Accepted |
| [0007](0007-sqlite.md) | The notebook keeps its data in SQLite, in one file | Accepted |
| [0008](0008-material-look.md) | The client's look is Material 3, built on m3-svelte, in the phone's own typeface | Accepted |
| [0009](0009-current-and-versions-tables.md) | Each kind of record has a current table and a versions table, beside one change table numbered in commit order | Accepted |
| [0010](0010-identifiers-and-moments.md) | Identifiers are UUIDv7 in 16 bytes, and moments are UTC text from the server's clock | Accepted |
| [0011](0011-database-access.md) | The server reaches SQLite through SQLAlchemy Core and Alembic, synchronously, in WAL mode | Accepted |
| [0012](0012-pictures-in-the-database.md) | A picture's bytes are stored in the database, in a table of their own | Accepted |
| [0013](0013-sqlite-from-uv-python.md) | The image carries the latest SQLite, through uv's managed Python | Accepted |
| [0014](0014-backups-and-restores.md) | A backup is one step of SQLite's online backup API, and every restore writes a new generation | Accepted |
| [0015](0015-api-resources.md) | The API serves resources, addressed by identifier, and changes to it only add | Accepted |
| [0016](0016-writes-that-meet-and-repeat.md) | A write carries what makes it safe to repeat and to meet another | Accepted |
| [0017](0017-one-format-for-errors.md) | Every error of the API is an RFC 9457 problem, and each client writes the text a user reads | Accepted |
| [0018](0018-shape-of-a-change.md) | A change has one shape everywhere, and every read names its position in the history | Accepted |
| [0019](0019-programs-and-permission.md) | A program logs in by the OAuth standards and acts as a person, and being a member is checked in one place | Accepted |
| [0020](0020-campaigns-apart-admin-above.md) | Campaigns are kept apart, an admin stands above them, and nothing is enforced inside a campaign | Accepted; how a user is linked is superseded by 0021 |
| [0021](0021-users-found-by-name.md) | A user is linked by choosing them from a list or by `preferred_username`, and a member can wait for one who has not logged in | Accepted |
| [0022](0022-user-and-credential.md) | A user has a credential, and is not the credential | Accepted |
