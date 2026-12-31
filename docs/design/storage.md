# Storage

How the server keeps its data: one SQLite database (decision [0007](../decisions/0007-sqlite.md)), reached through SQLAlchemy Core, synchronously (decision [0011](../decisions/0011-database-access.md)). The [storage design](../superpowers/specs/2026-12-22-storage-design.md) is the plan for what is not built yet.

Built today: finding the database in the operator's folder, keeping a second server off it, making it at a first start, bringing it up to date, opening it, noticing that the last stop was not clean, backing it up, putting a backup back, one way to write to it and one to read it, and the login sessions and the names of its users it keeps beside that. The server does all but the last six at its start ([Architecture](architecture.md), Server); a backup and a restore are each a command of their own, and the server makes one itself before it brings a database up to date. The tables are those of the history, of users and of campaigns with their lists, members, entities, sessions and entries (Writing, below), the generation's, that of the login sessions and that of the names of users (both below). What writes to the history today is a start that finds no campaign, which makes one (The first campaign, below), a start with a roster file that says something new (Temporary: the roster from a file, below), a login, which adds the user at their first one ([Login](login.md), The user behind a login), and a member who adds or corrects an entity, adds text to its journal, corrects an entry there, starts a session, by itself or with such a text, adds or corrects a member, adds or corrects a list, or corrects the campaign, and an admin who makes a campaign (A new campaign, below), adds or corrects a member of any campaign, or renames, archives or brings back any. The member and the admin do so through the API ([API](api.md), A route that writes).

## The data folder

The operator gives the server a folder with `WHATSHISNAME_DATA_DIR`, without which it does not start, and the database is `notebook.db` in it. `open_data_folder(folder)` in `whatshisname.storage.data_folder` opens it. The folder is all it has to go by, so what it holds decides (the owner, [#443](https://github.com/pvliesdonk/whatshisname/issues/443)):

| The folder | What it means | What happens |
|---|---|---|
| is not there | the volume was forgotten | refused; the server never makes the folder |
| is empty | a first start | the database is made |
| holds `notebook.db` | any later start | the database is opened, whatever else is there, unless it is at a revision this server does not know (below) |
| holds anything else | the database has gone | refused; an empty one would hide the loss |

**Empty means nothing at all.** A `backups` folder alone is refused: there was a database. So is `lost+found` alone: it means that the folder is a whole disk, and on a day that disk is not mounted, its empty mount point would pass for a first start. The operator binds a folder on the disk instead.

**A first database is made as `notebook.db.unfinished`** and renamed when it is whole. A server killed on the way leaves only files of that name, which the next start removes and makes again: they held nothing anyone wrote. They are the one exception to "nothing at all". The rename is put on the disk before the database is used, so a power loss cannot bring the unfinished name back over what users wrote since.

**A database of a newer server is refused** ([#445](https://github.com/pvliesdonk/whatshisname/issues/445)). `compare_revisions(path)` in `whatshisname.storage.revisions` reads the revision the database says it is at. One this server does not have came with a newer server, since a revision is never removed. It is asked before the first connection that sets anything, so the file stays byte for byte as it was; only after a server was killed does SQLite first write its own log back into it. A database that names no revision is refused as well: the notebook did not make it, and Alembic would take it for a new one. `whatshisname backup` does not ask, since a copy needs no knowledge of the tables: any build backs up a database of any revision, and changes nothing in it.

**A database an older server left is brought up to date** before it is opened (the owner, [#445](https://github.com/pvliesdonk/whatshisname/issues/445)); one that is up to date costs nothing but that question.

1. **A backup is made first**, with `-before-upgrade` in its name (Backups, below). Without one, nothing is upgraded and the server does not start.
2. **All revisions that are due are applied in one database transaction** (Making the database, below). When one fails, the disk fills up or the process is killed, SQLite undoes them all: the database is as it was, and the server does not start. After a failure the message names the backup.
3. **The operator can follow it** on standard error: from which revision to which, where the backup is, and that it is done. The start waits for a backup that is being made by another process, and the first line says so. `serve` gives the notebook's own logger a handler for this, since uvicorn sets up only its own, and only later; every line of it, those about a login too, begins with `whatshisname:`.

A server that fails to upgrade is started again and again by Compose's restart policy. So that this does not fill the disk with backups of the same database, a start uses the newest `-before-upgrade` backup again when the database still holds exactly what it does (`find_unchanged_backup`). Both files are read whole and compared byte for byte. Left out are only the journal mode and SQLite's own counters in the header, which a backup writes anew and which say nothing of what the database holds ([reference](reference/sqlite-backup-and-blobs.md), Observed for the backup command). In any doubt, such as another difference, a write-ahead log beside the database or a file that cannot be read, a new backup is made.

It refuses, too, a folder or a database the server's user may not read and write, a `notebook.db` of 0 bytes, which SQLite would take for a new database, and whatever SQLite itself cannot open. Every refusal is a `DataFolderError` whose message says what is wrong and, where the operator can do something, what. `tests/storage/test_data_folder.py` has each case.

How an operator makes the folder, and who should own and read it, is in the README, The data folder. `compose.yaml` binds it with `create_host_path: false`, so that Docker refuses a folder that is missing on the host instead of making it ([reference](reference/container-data-folder.md)). `make image-check` shows a first start, a second one on the same file, a backup from the running container, and the refusals of a missing folder.

### One server on a folder

Decision [0003](../decisions/0003-single-server-process.md) allows one server process. A second one on the same folder is refused with a `DataFolderError`, before it makes, changes or backs up anything: `open_data_folder` first takes a lock on the folder (`FolderLock` in `whatshisname.storage.folder_lock`) and keeps it until the database is closed, as the last step of that. Without it the second server would also take the first one's marker for a crash and write a new generation under it (The generation, below).

- **It is a `flock` on the folder itself**, so no file for it appears there. It holds between two containers bound to the same folder and between a container and its host, tried on Linux (not with Docker Desktop), and the system drops it when the process ends, however it ends, so a killed server leaves nothing to clear ([reference](reference/container-data-folder.md), A lock on the folder).
- **It stops only whoever asks for it.** A restore does (Putting a backup back, below). `whatshisname backup` does not, so it works while the server runs. Nor does any other program: the operator's own tools can still open the database.
- **A folder that cannot be locked is refused**, since a second server would go unseen there.

`tests/storage/test_folder_lock.py`, `tests/storage/test_data_folder.py` and, with two real servers, `tests/api/test_serve_process.py` hold this.

## Opening the database

`open_database(path)` in `whatshisname.storage.engines` is the one place that opens the database. It gives a `Database` with two SQLAlchemy engines, and `close()` closes both. SQLite makes the file when there is none, but not its folder.

| | `writer` | `reader` |
|---|---|---|
| A database transaction begins with | `BEGIN IMMEDIATE` | `BEGIN` |
| So it | waits for the write before it at its start, and cannot fail half-way because another one committed | waits for no write and holds none up, and sees one state of the database from its first read on |
| Writing | allowed, to a table of the history only through `record_change` (Writing, below) | refused by SQLite (`PRAGMA query_only`), so that a write sent through the wrong engine fails at once instead of skipping the wait |

Every connection of both engines gets these settings when it is made, before any database transaction:

| Setting | Value | Why |
|---|---|---|
| `foreign_keys` | on | SQLite leaves them off on each new connection |
| `journal_mode` | WAL | Reads go on during a write |
| `synchronous` | NORMAL | Small writes do not stall beside a large copy. A power loss may undo the last commits but does not damage the file (decision 0011, Durability). What notices that is The generation, below |
| busy timeout | 10 seconds | How long a write waits for the one before it, before it fails. A small write took at most 0.14 seconds beside a backup (decision 0011, Durability), so a longer wait means a fault, not a queue |

An error of either engine does not say what the failing statement was given (`hide_parameters`, [reference](reference/python-sqlite-access.md)), only the statement: errors go to the log, and what is given may say who a user is. So a value is always given to a statement, never written into its text.

`tests/storage/test_engines.py` reads each setting back and has a statement fail. Two more functions each open the database for one purpose, as the writer but for one setting: `open_for_revisions` (Making the database, below) and `open_for_the_disk` (The generation, below).

## What is refused

`open_database` raises `UnusableSqliteError`, which says what is wrong, when:

- the SQLite this Python carries is older than 3.55.0 (`OLDEST_SQLITE`); no file is made then;
- `foreign_keys` does not read back as on. It is read on every new connection, and opening makes one for each engine, so this shows at the start;
- the database cannot be kept in WAL. SQLite does not fail then but answers with the mode it kept, so the answer is read. A file system without shared memory for the log shows this way. A network share may answer that it does, though SQLite's WAL [does not work over one](reference/python-sqlite-access.md), so this check is no proof: the database belongs on a disk of the server's own machine.

A file SQLite cannot open or make, as in a folder that is missing, is its own `sqlite3.OperationalError`.

## The generation

A power loss may undo the last commits, and their numbers are then given to other changes. A device that had seen the first ones would hold a number that names something else. So the database carries a **generation**, 16 random bytes, which is part of every position in the history the API gives ([API](api.md), Positions). A new one makes every earlier position unknown (decisions [0011](../decisions/0011-database-access.md) and [0014](../decisions/0014-backups-and-restores.md)).

The table `generation` has one row: the `value`, and the marker `server_running`, 0 or 1. The revision that makes the table fills it, with 0, so neither a first start nor the first one after that upgrade counts as following a stop that was not clean. `whatshisname.storage.generation` writes it, and a restore:

- **At a start**, as the last step of `open_data_folder`, in one database transaction: when the marker is still set, a new generation is written and the log tells the operator that the server did not stop cleanly; then the marker is set. It is on the disk before uvicorn runs. When this fails, the server does not start.
- **At a clean stop**, in `close()` of the database `open_data_folder` gave. The application's lifespan calls it once no request is left; when the application never ran, `serve` does ([Architecture](architecture.md), Server). The marker is cleared first and the connections are closed after it. The clearing waits for a write that has begun, and speaks for none that begins after it. After the lifespan none does: uvicorn waits for every request first, since `serve` gives it no limit on that wait. A second Ctrl+C skips the lifespan and the wait; `serve` then clears the marker, and a write that began after that would not be covered. It clears at most once, since `serve` may close the database a second time, when another server may have started.
- **At a restore**, which writes a new generation into the copy it puts in place and clears the marker there (Putting a backup back, below). `whatshisname.storage.restore` does that.
- **When it cannot be cleared**, the log says so and the stop goes on. The next start then writes a new generation without need. That way round is harmless; a marker cleared too early would not be.

| How the server ended | The next start |
|---|---|
| SIGTERM (`docker stop`), Ctrl+C, or a start that failed after the marker was set, as on a port in use | keeps the generation |
| killed, as when Docker's grace period runs out; a crash of the machine; a power loss | writes a new one |

A process that is killed loses no commit, so its new generation costs devices a reading for nothing. The marker cannot tell it from a power loss, and decision 0011 renews the generation after every stop that was not clean.

**Both writes are on the disk when they are committed**: `open_for_the_disk` gives an engine of its own with `synchronous = FULL`, and only this and a restore use it. Such a commit makes every earlier one durable too, those of the writer at `NORMAL` included, so the marker is never found cleared after a power loss that undid a commit before it. That is read in SQLite's source and seen in the calls it makes to the system, but no power was cut ([reference](reference/sqlite-commit-durability.md)). It rests on a disk that does not lie about having written.

The table is no part of the history: a change of it is no change, and it has no versions. The writer refuses to write it, as it refuses every declared table outside `record_change`, which keeps a write that is not on the disk out of it.

`tests/storage/test_generation.py` has the cases of the marker, `tests/api/test_serve.py` a start that failed, and `tests/api/test_serve_process.py` stops a real server with SIGTERM, Ctrl+C's SIGINT and SIGKILL.

## Backups

`whatshisname backup` copies the database into `backups`, beside it in the data folder, and prints the copy's path. It needs `WHATSHISNAME_DATA_DIR` and none of the login's settings, and is meant to be run in the server's container while the server runs; it works as well when the server is stopped. The operator schedules it, and the notebook never deletes a backup (the owner, [#444](https://github.com/pvliesdonk/whatshisname/issues/444)). Whatever keeps it from making one ends it with status 1 and a message on standard error, so that a scheduler notices. A folder that is missing or without a database is refused before anything is made: a `backups` folder alone would stand in the way of a first start.

`back_up_data_folder(folder)` in `whatshisname.storage.data_folder` checks the folder and turns a failure into a `DataFolderError`; `make_backup(database)` in `whatshisname.storage.backups` makes the copy (decision [0014](../decisions/0014-backups-and-restores.md)):

- **It is one step of SQLite's online backup API**, from a connection of its own that sets nothing on the database (`open_unchanged`). The copy is the database as it was when the step began; writes go on meanwhile and are not in it. A database that another program keeps locked fails the backup after the busy timeout, where Python would go on trying for ever.
- **It is one file that opens by itself.** The copy would say of itself that it has a write-ahead log, and SQLite then does not open it where it may write nothing beside it. So the copy is set to a rollback journal. That and SQLite's own counters in the header are all in which it differs from the database; opening it as the notebook's database sets it back to WAL.
- **It is checked** with `PRAGMA quick_check`, which reads all of it and took 2 seconds for a copy of 2 GB that took 30 ([reference](reference/sqlite-backup-and-blobs.md), Observed for the backup command). A copy that fails is no backup, and the message says that the database may be damaged.
- **It has its name only when it is whole**, checked and on the disk. Until then it is `backups/unfinished.db`. A failure, a full disk included, removes that; a killed process leaves it, and the next backup removes it. No other file in the folder is ever removed or replaced.
- **One at a time.** A backup holds a lock on the folder (`flock`), which ends with its process, so a second one waits and never takes the first one's unfinished copy for a leftover.
- **The name** is `notebook-<moment>.db`, such as `notebook-2026-12-23T03-00-00.123456Z.db`: the moment the copy was begun, in UTC to the microsecond, so names sort by time, two in one second differ, and no character is one a common file system refuses. `make_backup(database, mark="...")` adds a word after the moment that says why the backup was made. The command gives none; the backup before an upgrade is marked `before-upgrade` (The data folder, above).
- **It carries the marker of a running server** (The generation, above) when one is running. So a start from such a copy put back by hand writes a new generation, and one from a copy of a stopped server's database does not. A restore by the command does not go by it.
- **Only the user it runs as can read it**: the copy has mode 0600 from before its first byte, and `backups` has 0700 when the command makes it. A `backups` folder that is there already keeps its rights.

`tests/storage/test_backups.py` has each of these.

## Putting a backup back

`whatshisname restore BACKUP` puts a backup in the place of the database, while the server is stopped ([#448](https://github.com/pvliesdonk/whatshisname/issues/448); decision [0014](../decisions/0014-backups-and-restores.md)). `BACKUP` is the name of a file in `backups`, or the path of one elsewhere. A restore, on this page, is always of a whole backup; restoring an earlier version of one thing is a change ([ontology](ontology.md), Change). Like a backup it needs only `WHATSHISNAME_DATA_DIR`. It prints what it put back, when that was made if the name says so, and where the replaced database is. It asks nothing first, since it can be undone by restoring what it replaced. A refusal ends it with status 1 and a message on standard error.

`restore_backup(folder, backup)` in `whatshisname.storage.restore` does it, in this order:

1. **Take the folder's lock** (One server on a folder, above), so it refuses while a server runs and no server starts meanwhile.
2. **Copy the backup** to `notebook.db.restoring`, beside the database, byte by byte: SQLite may write to a file it only reads, and the backup must stay as it is. A file with a `-journal`, `-wal` or `-shm` beside it is refused, since part of what it holds may be in there, and so is `unfinished.db`, which step 5 would remove.
3. **Check the copy** with `PRAGMA quick_check`, and that its revision is one this server knows. An older one is left as it is: the next start brings it up to date, with a backup first.
4. **Begin it anew**, in one database transaction: every login session is removed, a new generation is written, whatever the marker says, and the marker is cleared. A backup from before the revision that brings one of the tables has none; the start makes it, the generation with a new value. The copy is then put on the disk.
5. **Keep the present database** as a backup marked `before-restore`. Making it has SQLite write the `-wal` a killed server left back into the database, so those last changes are in the backup. Decision 0014 has the command delete `-wal` and `-shm`; this way SQLite removes them itself, once nothing is left in them. If one is still there, another program has the database open, and the restore refuses.
6. **Rename the copy to `notebook.db`**, in one step, and put that on the disk.

- **Killed at any step, it leaves the old database or the new one**, each whole, and never the old one's log beside the new one. A `notebook.db.restoring` may stay behind; the next restore removes it. A failure, a full disk included, leaves the database as it was.
- **A present database that is damaged, empty or missing** is no obstacle, since that is when one restores. Damage is what SQLite calls so (`SQLITE_CORRUPT`, `SQLITE_NOTADB`) or what `quick_check` finds. Its files are renamed, beside the new database and not among the backups, to `notebook-<moment>-damaged.db` and the same with `-wal` and `-shm`. The database goes first and its log after it. Killed between that and step 6, the restore leaves a folder without a database, which the server refuses until one is put back; if the log had not been renamed yet, the next restore gives it a moment of its own. Anything else that keeps the present database from being backed up, such as a failing disk, ends the restore.
- **No backup is made meanwhile.** From step 5 on it holds the lock on `backups`, so `whatshisname backup` waits; one that had the old database open would keep its log beside the new one.
- **Only the user it runs as can read the new database** (mode 0600).
- **A restore by hand is not noticed**, and the README says what it risks.

`tests/storage/test_restore.py` has each of these; one of its tests kills a restore at every step.

## Writing

Every write is a change (the [ontology](ontology.md), Change; decisions [0006](../decisions/0006-one-change-log.md) and [0009](../decisions/0009-current-and-versions-tables.md)). `record_change` in `whatshisname.storage.changes` is the one way to write what the notebook records:

```python
with record_change(database, user_id=user_id, campaign_id=None) as write:
    write.change(USER, {"id": user_id, "subject": "anna"})
write.number  # the change's number, or None when nothing changed
```

The block is one database transaction, begun with `BEGIN IMMEDIATE`. In it a caller adds, changes and removes things in their current tables, and may read through `write.connection`. When the block ends:

1. Each thing written is compared with what it was before the block. One that is the same is left out, so changing a thing and changing it back is no change.
2. If anything differs, the change is recorded: its campaign, or none for the notebook's own history; its user, or none when the notebook itself made it; and the moment.
3. Each thing that differs gets one version, with the change's number: the whole thing as the block left it, or, when it is gone, what it was before the block, with `removed` 1. A thing written twice still has one version.
4. It is committed. When anything fails before that, nothing is written and no number is used.

So a write that changes nothing records nothing, and a caller that finds nothing to do just leaves the block.

- **The order of the numbers is the order of the commits.** SQLite gives the number, one past the largest, while the write holds every other one off. The clock is read then too, so moments follow the numbers unless the clock is set back; nothing may rely on them for an order.
- **One write inside another does not work.** The inner one waits for the outer one until the busy timeout, and fails.
- **Changing a thing that is not there is an error** (`LookupError`), since a write that names one has not looked. Removing one is not: it is already as asked.
- **A write past this path is refused** with `UnrecordedWriteError`. The writer's engine reads the SQL of each statement, a string included, and refuses an insert, update or delete of a declared table that `record_change` did not send. That is a net under a mistake: it does not see a table named with its schema (`main.user`), or a connection opened some other way. It lets two tables through by name, `login_session` and `user_claims`, which are no part of the history (Login sessions and The names of a user, below). The engines for revisions and for the generation have no such check.

### A request that arrives twice

A save whose answer was lost is sent again, and has to be saved once ([API design](../superpowers/specs/2026-12-23-api-design.md), section 4; decision [0016](../decisions/0016-writes-that-meet-and-repeat.md)). So a write that adds something gives `record_change` a `SentRequest`: the `request_id` the client made, and a `fingerprint` of the request, 32 bytes that storage only compares. The change keeps both.

- **It is looked up before the block runs**, in the block's own database transaction. When a change of the same user has that `request_id`, the block does not run and nothing is written: `record_change` raises `RequestAlreadySavedError` when the fingerprint is the same too, and `RequestIdReusedError` when it is another. Each has the number of the earlier change. So a repeat is recognised whatever became since of what the request names, and no caller can forget to look.
- **Two that arrive at the same moment add one thing**: the second waits for the first at `BEGIN IMMEDIATE`, and then finds its change. A partial unique index on `(user_id, request_id)` holds the same, whoever writes.
- **Only what was saved is remembered**, since the two are on the row of the change. A request that was refused or failed can be sent again with its `request_id`.
- **Another user's request may have the same `request_id`**, and is another request.
- **They are kept for as long as the change, and shown to nobody**: they are a device of storage, no fact of the change, so whatever reads the history leaves them out. No log line has them.

`add_entity(database, new, user_id=..., request=...)` in `whatshisname.storage.entities` is the first to use it, `add_text` (Adding text to an entry, below) the second, and `add_entity_with_first_entry` (there too) does both at once. `correct_entry` (Correcting an entry, below) uses it for a correction that adds entities, `add_member` in `whatshisname.storage.members` for a member, `add_list` in `whatshisname.storage.lists` for a list (Adding a list, below), and `make_campaign` in `whatshisname.storage.campaigns` for a campaign (A new campaign, below). For a repeat `add_entity` gives the entity the first arrival added, found by the change that made its version, `add_member` the member, `add_list` the list and `make_campaign` the campaign. `add_entity` stores a title and a summary as they are. A list the campaign does not have is `NoSuchListError`, and an archived one is `ListArchivedError`, which has that list and the position up to which that is true. Both are only looked at once the request turns out to be new. `tests/storage/test_changes.py`, `tests/storage/test_entities.py` and, for a member, a list and a campaign, `tests/storage/test_members.py`, `tests/storage/test_lists.py` and `tests/storage/test_campaigns.py` have each of these.

A `RequestIdReusedError` does not say what the earlier request added: the same `request_id` can have come with an entity, with a text or with both, with a correction of an entry, with a member, with a list or with a campaign. `find_entity_written_by` finds the entity for each but the last three, by the versions the change made: that of an entry in its journal, or else the entity's own. When the change wrote an entry, it is that entry's entity, whatever others the change added because the text mentions them (Mentions in a text, below). It gives None for a change that touched no entity and no entry of one. `find_member_added_by` finds the member that a request added, `find_list_added_by` the list, and `find_campaign_made_by` the campaign; each gives None when it added something else. The list is the one whose first version the change made, since the change can touch archived lists too.

### A correction that meets another

Two people may correct one thing at the same moment, and neither may lose text without knowing ([API design](../superpowers/specs/2026-12-23-api-design.md), section 4; decision [0016](../decisions/0016-writes-that-meet-and-repeat.md)). So a correction says the position of what its user had read, and is refused per field. `correct_entity(database, correction, user_id=...)` in `whatshisname.storage.entities` is the first, for an entity's title, its summary and its list: a move to another list is a correction like the others. In one database transaction, that of the write, it goes in this order:

1. An entity the campaign does not have is `NoSuchEntityError`.
2. **A field that already has the value given is left out**, whoever gave it that value. When none is left, nothing is recorded. So a correction that arrives twice succeeds, although its own first arrival changed the field.
3. **A list the campaign does not have is `NoSuchListError`**, as when an entity is added, whatever was changed since. An archived one is `ListArchivedError`, at the same moment. The list the entity is in already is not looked at, so an entity in an archived list is corrected and moved out like any other.
4. **A field that is left is refused when it was changed after the position**, by a change of whichever user. `fields_changed_since` in `whatshisname.storage.history` compares each version since with the one before it, from the last version up to the position on, so a field that was changed and changed back counts. An entity that was added after the position has all its fields changed, and so has a thing that was removed or brought back after it, though its versions may have the same values: an entry can be (Correcting an entry, below), an entity not.
5. **With an unknown position every field that is left is refused**, since nobody can tell what the user had seen. `Position.knows` decides: one of another generation (The generation, above) is unknown, and so is one with a number that was never handed out. Text that is no position at all comes in as none, and is unknown too.
6. When a field is refused, nothing of the correction is saved: `ChangedSinceError` has the value now of each refused field and the position of those values. Otherwise the fields that differ are one change.

Steps 4 to 6 up to the refusal are `refuse_what_changed_since` there, which every correction uses: that of an entity, that of an entry, that of a member, that of a campaign and that of a list. `correct_campaign(database, correction, user_id=...)` in `whatshisname.storage.campaigns` goes in this order for a campaign's name, the number of its first session and whether it is archived, also without the third step; a campaign there is not is `NoSuchCampaignError`, and before the fields are compared an archived one refuses everything but `archived` false alone, with `CampaignArchivedError`. Bringing it back links who waits, in the same change (`link_all_who_wait` in `whatshisname.storage.members`; [API](api.md), Waiting for a user), and `tests/storage/test_campaigns.py` has its tests. The sessions' numbers are worked out from the first one's, so it writes no session. `correct_member(database, correction, user_id=...)` in `whatshisname.storage.members` goes in this order too, for a member's name, their user, the name they wait for and whether they are archived, without the third step; a member the campaign does not have is `NoSuchMemberError`, and `tests/storage/test_members.py` has its tests. Before the fields are compared, `find_link` there works out what a user to link or a name to wait for leaves in both columns, `user_id` and `waits_for`: a name that a user has becomes that user, and either one empties the other column. So the two count as changed together, and a name or a user that someone set since is not overwritten unseen. When none of these steps refuses, the outcome is checked by `checked_link`, which `add_member` uses too: `NoSuchUserError`, `UserHasAMemberError`, `UsernameWaitedForError` and `MemberIsLinkedError` ([API](api.md), Linking a user; Waiting for a user). It looks in the database transaction of the write, where no other write comes between, so the `UNIQUE (campaign_id, user_id)` of the table is never what refuses a link. `correct_list(database, correction, user_id=...)` in `whatshisname.storage.lists` goes in this order for a list's name, its place, its checkbox and whether it is archived; a list the campaign does not have is `NoSuchListError` at the first step, and there is no third (Correcting a list, below). `correct_member` does not look at who asks, so a correction by a user who was put out a moment before is saved ([API](api.md), Who may read and change a campaign).

The writer's database transaction holds every other write off from its start, so nothing comes between the comparison and the write, and the second of two corrections at the same moment sees the first. `tests/storage/test_entities.py` has each of these.

### Starting a session

A start names the session it follows, so that two phones that start at the same moment get one session ([flow page](../superpowers/specs/2026-12-20-capture-flow.md), section 3; [API design](../superpowers/specs/2026-12-23-api-design.md), section 4). The rules are in `whatshisname.domain.sessions`, free of the database. `start_session(database, start, user_id=...)` in `whatshisname.storage.sessions` applies them, in the one database transaction of the write. A `SessionStart` has the campaign, the latest session the user's phone knows, or none, and the date on that phone.

| Sessions after the one it names; with none named, all of the campaign's | The start |
|---|---|
| none | makes the next session |
| exactly one | gives that one, whatever date the start says and however long ago that session started, and records nothing; a text that carries the start can be refused then (Adding text to an entry, below) |
| two or more, or the campaign has no session as named | is refused with `SessionMovedOnError`; nothing is written |

- **The new session comes last.** It gets the date of the start or, when that is before the latest session's, the latest session's date. Its place is one past the latest session's when they share the date, and 1 otherwise.
- **The refusal does not say which session is the latest**: whoever answers it reads that, and there may be none, when a start names a session and the campaign has no sessions.
- **A start that arrives twice needs no `request_id`**: the second arrival finds the session the first one made. Once another session was started after that one, it is refused, and nothing is lost by it, since such a start holds no text.
- **A start inside a write that does more** is `start_session_within(write, start)`, in the block of that write's `record_change`: one write inside another does not work (Writing, above). The two are one change. Adding text does that, also for an entity's first entry (Adding text to an entry, below). When that write adds something it has a `request_id`, by which its repeat is recognised before the start is looked at.
- **A session started at the moment of the change that made it**, which is the one of its first version. `find_sessions` works that out as it reads a campaign's sessions, in their order. A later correction does not move it, and neither does a clock that was set back: the first version is the one with the lowest change number, not the earliest moment. No rule puts sessions in the order of their starts.
- **From 20 hours after the latest session started a new entry asks** whether it is still that session. The 20 hours are `ASKS_AFTER`, and `asks_from` gives the first moment at which it asks; at exactly 20 hours it does.
- **The numbers** are `number_sessions`, which counts the sessions in their order from the campaign's `first_session_number`. `next_session_number` gives the one a session started now gets: since it comes last, the first number plus how many sessions there are.

That the user may start a session, and that there is such a campaign, is for the caller to know. `tests/domain/test_sessions.py` has the rules, and `tests/storage/test_sessions.py` the start, with two at the same moment.

### Adding text to an entry

Writing at the table always adds, so that two phones that write about one entity in one evening never overwrite each other ([flow page](../superpowers/specs/2026-12-20-capture-flow.md), section 2). `add_text(database, addition, user_id=..., request=...)` in `whatshisname.storage.entries` does it. A `TextToAdd` has the campaign, the entity, the text, and the session: its identifier, or a `SessionStart`. It also has the new entities that the text mentions, when there are any (Mentions in a text, below).

- **With a start the text goes in the session that start means** (Starting a session, above), which is started in the same change when there is none yet. Of two such texts at the same moment the second finds the session of the first, so there is one session, with both texts. A text that is refused starts nothing.
- **A start does not put text in a session that started 20 hours ago or more.** When it finds one that is there already, `refuse_text_that_should_ask` in `whatshisname.domain.sessions` holds that session's `asks_from` against the server's clock, read in the write, and refuses with `SessionMovedOnError` from that moment on: a new entry asks then, and a start says nothing of an answer ([#637](https://github.com/pvliesdonk/whatshisname/issues/637)). A text that names its session is not held to it.
- **It goes in the one entry the entity's journal has for that session**, which is made when there is none. What the entry holds is read in the database transaction of the write, so of two members who add at the same moment the second adds after the text of the first: both texts stay, in the order of their changes.
- **An empty line comes between what is there and what is added**, so that each addition is a paragraph of its own. The panel starts a paragraph at an empty line ([The look](look.md), The panel). The rule is `with_text_added` in `whatshisname.domain.entries`.
- **Both texts stay exactly as they were typed**, with the spaces and line breaks at their ends. The empty line is added whatever they end and begin with, so more than one can come between them; the panel shows that as one new paragraph.
- **An entry that was emptied is continued**: a text for that entity and session brings it back with the `id` it had ([ontology](ontology.md), Entry), which its versions still have. The text begins afresh, with nothing of what was emptied before it.
- **Blank text is refused** with `BlankTextError`, since an entry without text does not exist. Blank is empty, or only what Python's `str.strip` takes away.
- **An entity or a session the campaign does not have** is `NoSuchEntityError` or `NoSuchSessionError`. Like an unknown list, that is only looked at once the request turns out to be new, and a refused request is not remembered. A start is judged where a session would be looked for, and refused with `SessionMovedOnError`. Then come the lists of the new entities that the text mentions, where an unknown one is `NoSuchListError` and an archived one `ListArchivedError`, whether the text is blank, and last the other entities that it mentions (Mentions in a text, below).
- **A request that arrives again adds nothing**, however often it arrives and whatever others added since. It gives what the first arrival gave: the entry it wrote, found by the version its change made (`find_entry_written_by`), that entry's session, and whether the request started it, which it did when the same change made a version of a session. Nothing is recorded for that, and the first arrival is answered from its change too, also when someone empties the entry before that answer is read.
- **A repeat whose entry was emptied since is refused** with `SavedAndRemovedError`: the text did arrive, and there is nothing to send again. Once the entry is written again it is there, and the repeat is answered as any other.
- **An addition inside a write that does more** is `add_text_within(write, addition)`, in the block of that write's `record_change`. The entity may be one the same write added before it, and all of it is one change.
- **An entity with its first entry** is `add_entity_with_first_entry(database, new, first_entry, user_id=..., request=...)`, beside `add_text`. A `FirstEntry` has the text, its new entities and the session, as a `TextToAdd` has them. In one `record_change` it adds the entity, with `add_entity_within(write, new)` of `whatshisname.storage.entities`, and then the text, so the entity, the entry, the session it starts and the new entities it mentions are one change. An unknown or archived list for the entity itself is refused first, then what a text is refused for, and either leaves nothing behind. It answers as `add_text` does, a repeat included, but for one whose entry was emptied since: what that request added is the entity, which is there, so it is told the same as before.

**Each addition keeps the entry's whole text once more**, since a version is the whole thing (Writing, above). So an entry that many small texts were added to takes space that grows with the square of their number. For what a group writes in an evening that is little; nothing limits it ([threat model](threat-model.md), T5).

That the user may add text is for the caller to know. `tests/domain/test_entries.py` has the rules for the text, and `tests/storage/test_entries.py` the write, with two members at the same moment, with two texts that start the same session, with a start that finds a session just before and at 20 hours, and with an entity and its first entry.

### Correcting an entry

A member replaces the whole text of an entry, of any session, and never overwrites a text they have not seen ([flow page](../superpowers/specs/2026-12-20-capture-flow.md), section 2). `correct_entry(database, correction, user_id=...)` in `whatshisname.storage.entries` does it, in one database transaction, and gives the entity whose journal the entry is in. An `EntryCorrection` has the campaign, the entry, the text and the position of what its user had read. It can have new entities that the text mentions as well (Mentions in a text, below). The route is in [API](api.md), Correcting an entry.

- **It goes in the order of the correction of an entity** (A correction that meets another, above): first whether there is such an entry, then whether it has that text already, which changes nothing whatever the position is, then whether the campaign has all that the new text mentions (Mentions in a text, below), then whether the text was changed since. An addition since is such a change. The refusal, `TextChangedSinceError`, has the whole text as it is now, and the entities it mentions, with their titles read in the same database transaction.
- **New entities are added after it is known that there is such an entry**, before anything about the text is looked at: which identifiers they get is part of the text. An unknown list is `NoSuchListError` and an archived one `ListArchivedError`, also when the text was changed since. Whatever is refused, none of them stays.
- **A correction that adds entities comes with a `SentRequest`**, by which a repeat is recognised (A request that arrives twice, above). It cannot be told by its text, which has the identifiers made then. A repeat gives the same entity whatever was changed since, or `SavedAndRemovedError` when the entry was emptied since and is still gone, as for an addition.
- **Blank text empties the entry**, blank as for an addition; the rule is `corrected_text` in `whatshisname.domain.entries`. Its row in `entry` goes, and its versions stay, the last one with `removed` 1 and the text it had. So it is in no journal, and its session no longer counts for the entity's latest one; the change counts as one of the entity (The changes of an entity, below). Any other text is stored as it was typed.
- **The text of an emptied entry is empty**, for a correction. Emptying it again changes nothing. Any other text, based on an earlier read, is refused, with an empty text as the one there is now. Based on a read since, it brings the entry back with its `id`, its entity and its session. For this an entry is found by its last version.
- **An entry the campaign never had** is `NoSuchEntryError`, and so is one in the campaign's own journal, which nothing writes yet.
- **Nothing in `entry` points at the session of an emptied entry**, so no key keeps that session. Nothing takes back a session yet; what will do so has to settle what a text for the entry then does, whose session would be gone.

That the user may correct it is for the caller to know. `tests/storage/test_entries.py` has each of these, with two corrections at the same moment.

### Mentions in a text

A text for an entry holds a mention ([ontology](ontology.md), Mention) as `@[e:<id>]`, where `<id>` is the entity's identifier. So the text follows a rename without being touched. No table records who mentions whom: the text is the only place that says so. `mentioned_in` in `whatshisname.domain.mentions` finds the mentions.

- **Only that exact form is a mention**, with the identifier as the API writes one: 32 lower-case figures with their four dashes. Anything near it, such as one with a capital in the identifier, is text somebody typed, and is stored as such.
- **A text is refused when it mentions an entity the campaign does not have**, with `NoSuchMentionedEntityError`, in the database transaction of the write, so nothing of that write stays. The error does not tell an entity of another campaign from one that is nowhere ([threat model](threat-model.md), T27). An entity that the same write added before counts as there.
- **Of an addition only the added text is looked at**, since the rest is not what its user wrote; the empty line before it keeps the two from making a mention together. Of a correction the whole new text is looked at, unless it is the one the entry has.
- **A text from before this check stays as it is.** What in it looks like a mention and names no entity of the campaign is given as text, without a title, also when another campaign has that entity. It can be added to. A correction of it has to leave that part out.
- **A mention is no change of the entity it mentions**, which keeps its place in the order, its history and its latest session. An entry can mention its own entity.
- **The titles are read with the text** (Reading a journal, below), never stored in it.
- **A text can mention an entity that is not there yet**, as `@[new:<key>]`. Its `TextToAdd`, `FirstEntry` or `EntryCorrection` then has a `NewMentionedEntity` with that key, a list and a title. The write adds each to the campaign, with `add_entity_within` and in the order given, and stores the text with the identifiers in place of the keys (`with_new_mentions`). It does so once the entity, the session or the entry it is for is found, and before the text's other mentions are looked at. All of it is one change, so when any part is refused, nothing is left of the others.
- **That the text and the new entities name the same is for the caller to see to**, with `new_mentioned_in`; the API refuses the request otherwise. A mention without its entity stops the write with a `KeyError`.
- **`@[new:<key>]` is not stored any more.** An entry from before can hold it as plain text. It can be added to; a correction of it has to leave that part out.
- **The new entities stay when the entry is emptied**, or their mention is taken out of it: they are entities like any other.

`tests/domain/test_mentions.py` has what is a mention, `tests/storage/test_new_entities.py` the new entities, and `tests/storage/test_mentions.py` the rest.

### Adding a list

`add_list(database, new, user_id=..., request=...)` in `whatshisname.storage.lists` adds a list to a campaign ([API](api.md), Adding a list).

- **The places run from 1 without a gap**, the lists in use first and the archived ones after them. The new one stands after the last in use, and each archived one is moved one place on, in the same change, so the history has a version of each of those too.
- **No key of the table holds that**, nor that a place is there once: two lists may share one within the write, and the order of its statements does not matter.
- **A name that a list in use has is `ListNameTakenError`**, which has that list and the position. It is looked at in the database transaction of the write, so of two that add one name at the same moment the second is refused, and only once the request turns out to be new.
- **The names are compared in Python**, by `comparable_name` in `whatshisname.domain.text`: with `str.strip` and `str.casefold`, since SQLite knows the capitals of ASCII only. So no key of the table holds this either.

`tests/storage/test_lists.py` has each of these.

### Correcting a list

`correct_list(database, correction, user_id=...)`, there too, changes one or more of a list's name, its place, whether it has a checkbox and whether it is archived ([API](api.md), Correcting a list), in the order of A correction that meets another, above.

- **A move gives every list of the campaign its place anew**, the lists in use first and the archived ones after them, from 1 without a gap, whatever the places were. Only a list whose place becomes another one is written, in the same change, so the history has a version of each of those and of no other.
- **Archiving a list and bringing it back give the places anew too.** An archived list goes right after those in use, before the ones that were archived already, so their places stay as they are, and so does its own when it was the last in use. One that is brought back stands where the correction says, or else last of those in use. The place it gets that way is not one of the fields to correct, so nobody's earlier move refuses it.
- **A place that no list in use can have is `NoSuchPlaceError`**, and so is any place for a list that is archived afterwards. The place that the list has is left as it is, as any other field, unless the correction archives the list or brings it back: the first takes no place, and for the second it has to be one of those in use. It is looked at in the write, which knows how many lists are in use, and once no field is refused, so whoever read the list before it moved gets `ChangedSinceError` instead.
- **Two moves meet only in the list that is moved**: when another move, a new list, or one that was archived or brought back has given it another place since it was read, its versions show that. What happened to the places of the others refuses nothing.
- **Archiving the only list in use is `LastListInUseError`**, looked at after the place.
- **The name is looked at last**, when nothing else is refused, and as for a new list: `ListNameTakenError` has the other list in use with that name. A name that is only written differently is the list's own.
- **The name of a list that is archived afterwards is not looked at**, since only the names of lists in use have to differ. That of one that is brought back is, also when the correction does not name it.
- **A move of the list is no obstacle to a new name**: a list that made room for another since it was read has another place, and its name can still be corrected.
- **No entity is written**, whatever becomes of the checkbox, nor when the list is archived or brought back.

`tests/storage/test_lists.py` has each of these too.

### The tables of the history

| Table | Holds |
|---|---|
| `change` | each change: `number`, `campaign_id` (null in the notebook's own history), `user_id` (null when the notebook made it), `moment`, and `request_id` and `request_fingerprint` (null when it added nothing on a request; A request that arrives twice, above) |
| `user` | each user: `id`, `issuer`, `subject`; an issuer and subject at most once |
| `user_version` | each user as each change left them: the same columns, `change_number` and `removed` |
| `campaign` | each campaign: `id`, `name`, `archived`, `first_session_number` |
| `list` | each list: `id`, `campaign_id`, `name`, `place` (its place among the campaign's lists, from 1), `has_checkbox`, `archived` |
| `member` | each member: `id`, `campaign_id`, `name`, `user_id` (the user they are linked to, null for none), `archived`, `waits_for` (the `preferred_username` they wait for, null for none) |
| `entity` | each entity: `id`, `campaign_id`, `list_id`, `title`, `summary` (empty for none), `parent_id` (null for none), `deleted` |
| `session` | each session: `id`, `campaign_id`, `date`, `title` (null for none), `place` (its place among the campaign's sessions of that date, from 1) |
| `entry` | each entry: `id`, `campaign_id`, `entity_id` (the entity whose journal it is in, null for the campaign's own journal), `session_id`, `text` |
| `campaign_version`, `list_version`, `member_version`, `entity_version`, `session_version`, `entry_version` | the same for these six |

- **A change's user has to exist** (a foreign key). The row of the change goes in after the rows it touched, where decision 0009 and the storage design put it first: only then is it known whether anything changed. Nobody can see the order inside one database transaction, and a user may so make the change that adds them.
- **A change's campaign has no foreign key.** The versions hold the pair from the other side: one in a campaign points at its change by number and campaign together, for which `change` declares the two unique, so no change can touch a campaign other than its own. A key to the campaign would add little to that, and adding one would mean rebuilding `change`. Left to the caller of `record_change` is what no version shows: that a campaign it names exists. A user carries no campaign, so no key holds that a change to one is recorded in the notebook's own history. `record_change` does: a write that names a campaign and changes something that is in none ends with `HistoryOfAnotherError`, and nothing is written. A campaign's history would otherwise hold that user's login identity (decision [0018](../decisions/0018-shape-of-a-change.md)).
- **Nothing points across campaigns.** What is in a campaign carries its `campaign_id`, and every key to something else in a campaign includes it. `campaign_version` names its campaign by its own `id`, so the change that makes a campaign is in that campaign's history.
- **A list has no colour** of its own: the look has one accent ([look design](../superpowers/specs/2026-12-20-notebook-look-design.md)), so the provisional column of the storage design is left out. That two lists of a campaign have the same `place` is not refused; whoever reads them orders those by `id`. Nor is a blank name, or any whole number as a first session's: whatever takes such a value from a person refuses it, and can say why, as the correction of a campaign does ([API](api.md), Correcting a campaign).
- **A user has at most one member in a campaign**, which a `UNIQUE (campaign_id, user_id)` holds, an archived member included. Any number of members have no user. Two members may have the same name: the model keeps names apart nowhere. The roster has no table: it is the campaign's members. `tests/storage/test_members.py` has these.
- **A member does not both wait and have a user**, which a CHECK holds, in the versions too. `waits_for` is a name as it was typed, without the spaces around it. That no two members of a campaign wait for the same one is held by the write and not by the table: SQLite would compare the names as they stand, where `Bram` and `bram` are the same name, and the form in which they are compared is a computed fact that is stored nowhere. `tests/storage/test_waiting_members.py` has these.
- **An entity's parent is in its campaign and in its list**: the key from `(campaign_id, list_id, parent_id)` to `entity` itself holds that, and is checked when the change is committed, so that a move can take an entity and what is below it along one by one. That no entity is below itself is not held; what will set a parent checks that. A move takes the entity alone today: with a parent, or as one, it would fail on that key, and what will set a parent makes a move clear the entity's own and take those below it along ([ontology](ontology.md), Entity). It then also checks the list for the entities that come along: none of them may come into an archived one, which the table does not hold. Nothing sets a parent or deletes an entity yet, but the columns are there from the start, because a key over several columns is added to a table only by rebuilding it.
- **A campaign's sessions are in the order of their `date`, and of their `place` where they share one** ([ontology](ontology.md), Session). `UNIQUE (campaign_id, date, place)` holds that no two are equal in it. The table takes any whole number as a `place`, as `list` does: whatever makes a session counts it from 1, and two sessions can change places only through a free place, such as a negative one (storage design, section 2). A session's number and the moment it started are worked out and have no column: the number from that order and the campaign's `first_session_number`, the start from the change that made its first version ([storage design](../superpowers/specs/2026-12-22-storage-design.md), section 5). How: Starting a session, above. `tests/storage/test_sessions.py` has what the table holds.
- **A journal has at most one entry for a session** ([ontology](ontology.md), Entry). Two unique indexes hold that, each over a part of the table: `(entity_id, session_id)` where there is an entity, and `(campaign_id, session_id)` where there is none, which is the campaign's own journal. One index over all three columns would let that journal have several, since SQLite takes two nulls for different. The keys to the entity and the session both include the campaign, so an entry is in the campaign of both, and neither can be removed while an entry names it. A journal has no table: it is the entries that name its entity, or none. The campaign's own is not written before [Finding it again](https://github.com/pvliesdonk/whatshisname/milestone/6); the table has its place already, as the storage design draws it.
- **An entry's text is stored as it is.** The table takes an empty one, which only an entry with a picture may have once there are pictures; until then whatever writes an entry sees to it that none is stored, since an entry without text does not exist (Adding text to an entry and Correcting an entry, above). Who wrote an entry, and when, has no column: that is worked out from the changes that made its versions ([storage design](../superpowers/specs/2026-12-22-storage-design.md), section 5). How: Reading a journal, below. `tests/storage/test_entries.py` has what the table holds.
- **The session in which an entity was done is not there yet**, `done_session_id` of the storage design. A column without its key would hold any value, and a key over several columns is added to a table only by rebuilding it. The part that brings done adds both by rebuilding `entity` once; a revision can do that (Making the database, below).

### Values

`whatshisname.storage.values` declares the columns whose stored form is not Python's, so that no other code converts them (decision [0010](../decisions/0010-identifiers-and-moments.md)):

| Declared with | In Python | In the database | Its CHECK refuses |
|---|---|---|---|
| `identifier_column` | `uuid.UUID`, a new one from `uuid.uuid7()` | the 16 bytes | any other length |
| `moment_column` | `datetime` with a time zone; one without is refused | `2026-12-23T20:14:07.312Z`: UTC, cut off at the millisecond | any other form, and a day that does not exist |
| `date_column` | `date` | `2026-12-23` | any other form, and a day that does not exist |

`tests/storage/test_changes.py` and `tests/storage/test_values.py` have each of these.

### A new campaign

`write_new_campaign` in `whatshisname.storage.campaigns` writes a campaign as each one starts ([flow page](../superpowers/specs/2026-12-20-capture-flow.md), section 6): with session number 1 and five lists, in this order: Quests, Places, People & things, Lore & rumours, and Loot. Quests and Loot have a checkbox. They are data the notebook writes once for each campaign; no other code knows a list by its name. It takes an open `Write`, so that what makes the campaign can add to the same change.

`make_campaign` adds the campaign's first member in that change, which an admin makes ([#730](https://github.com/pvliesdonk/whatshisname/issues/730); [API](api.md), Making a campaign). The member is written as any other is (`write_new_member` in `whatshisname.storage.members`), and a link that cannot be made leaves no campaign. **What such a request added is the campaign**, and neither the member nor the lists: `find_member_added_by` and `find_list_added_by` give None for its change. `find_campaign_as_made` gives the campaign as that change left it, which is the answer to a repeat ([API](api.md), Making a campaign).

### The first campaign

`make_first_campaign(database, name)` in `whatshisname.storage.campaigns` makes a campaign when the notebook has none ([#449](https://github.com/pvliesdonk/whatshisname/issues/449)), without a member.

- **It is one change, which the notebook itself makes**, in the campaign's own history. So a server that is killed meanwhile leaves no campaign at all, and the next one makes it whole.
- **Where there is a campaign, nothing happens**, whatever the name. It looks and writes in one database transaction.
- **`serve` calls it at every start**, once the database is open and before uvicorn runs. So a database an earlier build left without a campaign gets one, and so does a backup of such a database that was put back.
- **The name is the operator's**, `WHATSHISNAME_FIRST_CAMPAIGN_NAME`, without the spaces around it. A developer's run has one of its own ([Login](login.md), Developer's run). Whoever is part of the campaign can change it later (A correction that meets another, above).
- **Without a name and without a campaign** it raises `NoCampaignNameError` and writes nothing, and the start is refused with a message that names the setting. A name made up by the server would stay, and nobody would have been asked. By then a first start has made its database and an upgrade is done; both are kept, and the next start with a name goes on from there.
- **Once there is a campaign the setting is not looked at.** The README advises to remove it: a start that wrongly finds an empty folder, as when a disk is not mounted, is then refused instead of answered with a new campaign.

`tests/storage/test_campaigns.py` and `tests/api/test_serve.py` have these.

### Temporary: the roster from a file

**This is not design, and goes.** The roster's home is the database. Members get there from a small file that the operator writes (the owner, 20 December 2026; [flow page](../superpowers/specs/2026-12-20-capture-flow.md), section 6) for as long as a notebook starts with a campaign that nobody is part of. Everyone after the first is let in on the roster's screen, which adds a member, links them to a user or has them wait for one ([The look](look.md), The roster); the file is still there for that first one, whom nobody in the campaign can let in, and [#488](https://github.com/pvliesdonk/whatshisname/issues/488) removes the file and all that reads it. Nothing is to be built on it: `whatshisname.storage.temporary_roster` is a module that can be deleted whole, with this section and its tests.

The operator names the file with `WHATSHISNAME_TEMPORARY_ROSTER_FILE`; the README, "Temporary: the campaign's members", says how to write it and bind it. Without the setting, or with a blank one, the roster stays as it is.

- **The file is read before the database is opened**, so a mistake in it ends the start with a message that names the setting, and no database is made or upgraded. Only that there is not exactly one campaign shows later; no member is written then either.
- **`serve` fills the roster at every start**, after the first campaign is made and the login is put in front of the application, and before uvicorn runs. A developer's run records its user when its login is put in front, and so has its member from the first start ([Login](login.md), Developer's run).
- **As long as the file is there it has the last word on names**: each start gives a member the name in the file again.

The file is TOML, which Python reads itself:

```toml
[[member]]
name = "Anna"
subject = "4f1c3f0e-…"  # her identifier at the login service, never a username or an email address
```

- **`read_temporary_roster(path, issuer=...)` takes all of the file or none of it.** It refuses, with a `TemporaryRosterError`, a file it cannot read, text that is not TOML, anything but members, a member with anything but a name and a subject or without one of the two, one that is blank or no text, and a subject that is there twice. The message says where, by the line when the text is no TOML and by the member's place in the file otherwise, and repeats no name or subject, since it goes to the log. Spaces around a name or a subject are left out. Two members may have the same name.
- **The issuer is not in the file**: it is the login's own, `WHATSHISNAME_OIDC_ISSUER`, or that of a developer's run.
- **`fill_roster(database, roster)` writes what differs, as one change** that the notebook itself makes, in the campaign's history; when nothing differs there is no change. It never removes or archives a member: one who is no longer in the file stays, and keeps what being a member allows. An archived member who is in the file is renamed and stays archived.
- **An archived campaign is passed over**, since nothing in one changes ([API](api.md), An archived campaign). The start succeeds and writes nothing in it, and a line in the log says that the file was passed over. The first start after the campaign is brought back fills the roster.
- **A member is recognised by the user they are linked to**, so another name for the same subject is a rename. Another subject names another user, and gives a second member beside the first.
- **A member whose user has never logged in is left out**, and the log says so at each start, by the member's place in the file. A user is made by a login only ([Login](login.md), The user behind a login), so there is nobody to link the member to, and a member without a user could not be recognised at the next start. The first start after that login adds them.
- **A user who was unlinked and is still in the file gets a new member at the next start**, and so is part of the campaign again: nothing else tells the file's member from one who was never added. Archiving their member keeps them out.
- **A member who waits is not recognised**: the file has a subject and no `preferred_username`. The login of the user they wait for links them ([Login](login.md), The user behind a login), and from then on they are recognised by that user. A user in the file whom no login has linked by the next start gets a second member then, and the first goes on waiting: one who last logged in before the names were kept, or whose link failed.
- **It is for the one campaign a notebook has**, which it does not name. With none or with several it refuses rather than guess: once an admin has made a second campaign ([API](api.md), Making a campaign), the server does not start while the file is set.

`tests/storage/test_temporary_roster.py` and `tests/api/test_serve.py` have each of these.

## Reading

`read_notebook(database)` in `whatshisname.storage.reading` is how a route reads what the notebook records. Its block is one database transaction of the reader, so all that is read in it is of one state: it waits for no write, and a change committed meanwhile is not seen. It gives the connection and the state's position, the generation with the number of the latest change in any history, 0 when there is none. That is the largest `number` in `change`, since no change is ever removed. What the API makes of it: [API](api.md).

What is asked of the tables is in functions beside what writes them, such as `find_lists` in `whatshisname.storage.lists`; they take the connection, and so can be used together in one block. `tests/storage/test_reading.py` has a change made in the middle of one.

`find_entities` in `whatshisname.storage.entities` gives a campaign's entities with the number of each one's last change, and has the domain put them in order ([API](api.md), Resources). That number is worked out as it is read and stored nowhere else. It is one query, however many entities there are. What counts as a change is said below.

The titles that match what a user types ([API](api.md), Titles that match) are found in Python, among all that `find_entities` gives: no table and no index is kept for it. The [storage design](../superpowers/specs/2026-12-22-storage-design.md), section 8, plans FTS5 tables for text search and would use them for this too; one campaign has hundreds of titles, for which they are not needed. Reading the entities and matching took about 4 ms with 300 entities and 37 ms with 3,000, on a development machine, 25 December 2026; the latest session of each comes on top of that (below). Search, which also looks in every entry, still needs those tables.

### The changes of an entity

`changes_of_entity(entity_id)` in `whatshisname.storage.history` is the one place that says which changes are an entity's: those that touched the entity itself, and those that touched an entry in its journal. An entity's own history (Reading the history, below) and its last change, by which `find_entities` orders, both ask it.

- **It looks at the versions, not at what there is now**, so the change that emptied an entry counts, and so does every one before it. An entry in the campaign's own journal names no entity and is a change of none.
- **A correction does not ask it.** Whether a title, a summary or a list was changed since is told by the versions of the entity alone (A correction that meets another, above), so what someone wrote about it meanwhile refuses nothing.
- **It has an index**, on the entity and the change in `entry_version`, which revision `0011` adds; the changes of the entity itself are in the primary key of `entity_version`. Without it each reading of a campaign's entities, and of each part of an entity's history, went through every version of every entry in the notebook, their texts included. With 300 entities, 100 sessions and 3,000 entries of five versions each, and a second campaign of the same size, finding the last changes took at least 11 ms without it, in the fastest form that was tried, and some 900 ms in the present one; with it the present one takes 1 ms. The index was 0.9 MB of a database of 19 MB.
- **What it costs**, in that database, on a development machine, 25 December 2026: `find_entities` took 2.5 ms, and 25 ms with 3,000 entities, 300 sessions and 30,000 entries. Reading 50 changes of the entity written about most, which had 503 and 1,503, took 5 ms in both, from the end and from the middle.

`tests/storage/test_history.py` and `tests/storage/test_entities.py` have each of these but the index and the times.

### Reading a journal

`find_journal(connection, campaign_id, entity_id, sessions)` in `whatshisname.storage.entries` gives the entries of an entity's journal in the order of the campaign's sessions, which its caller has read with `find_sessions` to give each its number. Each has its session, its text, the entities the text mentions and who wrote it.

- **Who wrote an entry are the users of the changes that made its versions**, in the order in which they first did: each once for each member they had in the campaign as they wrote, and once for having none. The rule is `writers` in `whatshisname.domain.entries`. It makes no difference between adding, correcting and emptying, as the [storage design](../superpowers/specs/2026-12-22-storage-design.md), section 5, has it: an entry that is written again after it was emptied has everyone who wrote it before too. A change the notebook itself made has no user and names nobody.
- **Each has the present name of the member they had then**, joined as in the history (`MEMBER_ITS_USER_HAD` in `whatshisname.storage.history`; Reading the history, below). Members are told apart by their `id`, so two with one name are both there.
- **The entities a text mentions come with the title they have now**, each once, in the order in which they first come.
- **It takes two queries, however many entries there are**, and a third when a text has a mention. That one reads the title of every entity of the campaign, not only of the mentioned ones: a text can mention more than a statement takes parameters. It took 0.5 ms with 300 entities and 4 ms with 3,000, on a development machine, 26 December 2026. For the two others, no index was added: the entries are found in the index on an entity and a session, and their versions in the primary key of `entry_version`, which has all that is read of them. In a campaign with 300 entities, 100 sessions and 15,450 versions of entries, a journal of 10 entries took 0.5 ms and one of 100 entries, each changed five times, 2.7 ms, on a development machine, 25 December 2026. Finding the member each writer had then, among eight members, made that 0.6 and 4 ms where it was 0.5 and 2.4 ms without, 29 December 2026.

`tests/storage/test_entries.py` has each of these but the times and the mentions, which are in `tests/storage/test_mentions.py`, and `tests/domain/test_entries.py` the rule.

### The latest session of each entity

`find_latest_sessions(connection, campaign_id, sessions)` in `whatshisname.storage.entries` gives, for every entity of a campaign that has an entry, the latest session it has one for. Like `find_journal` it takes the campaign's sessions in their order from its caller, and the latest is the last of them (`in_order` in `whatshisname.domain.sessions`): the SQL knows no order, and when an entry was written plays no part.

- **It is one query, however many entities there are**, for the entity and the session of every entry. It goes by way of the entities, so it leaves out the campaign's own journal and finds the entries in the index on an entity and a session, without reading a text. No index was added for it.
- **Nothing of it is stored**, so an entry that is gone, or a session that gets another place, needs nothing more.
- **An entity by itself needs no such query**: its latest session is that of the last entry of its journal.
- **What it costs**, on a development machine, 25 December 2026, in a database with a second campaign of the same size: 7 ms with 300 entities, 100 sessions and 3,000 entries, and 72 ms with 3,000 entities, 300 sessions and 30,000 entries, most of it for turning the identifiers into Python's. The whole answer with a campaign's entities took 12 ms and 115 ms when each entry had five versions, and so did the titles that match, which read the same.

`tests/storage/test_entries.py` has each of these but the times.

### Reading the history

`read_changes(connection, stretch, at_most=...)` in `whatshisname.storage.history` reads part of a campaign's history: each change with its number, its moment, its user, the present name of the member that user had in the campaign, and every version it made. It says too whether there are more. A `Stretch` says which: a campaign, or one entity in it; the number of the change to go on from; and which way, back from there with the newest first, or onward with the oldest first.

- **Reading goes on from a number, not from a count of what was read.** A change that is made between two parts therefore moves nothing: read back, it is newer than all that is still to come; read onward, it comes at the end. The number need not be of a change in that history.
- **A version comes with the names of the fields that differ from the version before it**, worked out as it is read, all of them when there is none before. The version before need not be in the part that is read. When a thing was removed, its version has the fields as they were, so none differs.
- **The changes of an entity are whole**, and each comes once: a change that touched other things as well has those too. Which they are: The changes of an entity, above.
- **The member a change's user had is worked out from `member_version`** (`MEMBER_ITS_USER_HAD`; [#727](https://github.com/pvliesdonk/whatshisname/issues/727)): the member of the campaign whose last version before the change has that user, archived or not. The name is the one in `member`, so it is the present one. Nobody without such a member has a name, and nothing about it is stored with the change. What follows for a change that links or unlinks its own user is in [API](api.md), A change. It looks at each member of the campaign for each change it reads, in the primary key of `member_version`. No index was added for it: reading 50 changes took as long as before, with eight members of 20 versions each.
- **What is kept of a request is not read** (A request that arrives twice, above), and neither is a user: `VERSIONS_IN_A_CAMPAIGN` has the versions tables that point at their change with its campaign, which `user_version` does not. A new table made as "Adding a table" says is in it by itself, by the name of its current table, as long as its things have an `id`.
- **One query finds the changes, and one for each kind of thing finds the versions**, however many changes are read. No index was added for it but the one that finds an entity's changes. With 25,000 changes, 20,000 of them of another campaign and newer, 50 changes took 3 to 4 ms on a development machine, 24 December 2026; passing over those 20,000 takes about 1 ms of that, in the index `UNIQUE (number, campaign_id)` makes.

`tests/storage/test_history.py` has each of these but the times.

## Login sessions

`LoginSessions` in `whatshisname.storage.login_sessions` keeps the login sessions ([#279](https://github.com/pvliesdonk/whatshisname/issues/279); storage design, section 11), so that they outlive a restart. How the login uses it: [Login](login.md), Login sessions.

The table `login_session` has a row for each: `id_hash`, `user_id`, `name` (what the login service called the user at that login), `began` and `last_used`. It is no part of the history: beginning, using and ending one is no change, and it has no versions.

- **The database never gets the id**, only its SHA-256 hash, so whoever reads the file or a backup of it cannot log in with what they find. A slow or salted hash, as for a password, would add nothing: an id is 256 random bits, which nobody can guess and try.
- **It ends** when no request used it for the idle timeout, or when the absolute timeout has passed since the login. `find` then no longer finds it. Its row, with the name, stays until the next login of anyone, which removes every ended one, so that a request never has to write to be answered. `end`, for logging out, removes the row at once, and raises when it cannot: the login session then lives on.
- **Not every use is written**, only one that comes a sixtieth of the idle timeout or more after the last one written. A login session can therefore end up to that much too early: 2.8 hours with a timeout of a week, a minute with one of an hour.
- **A use holds no request up and fails none.** It is written through `write_without_waiting` (`whatshisname.storage.engines`), which fails at once when another write is going on. Whatever keeps it from being written goes to the log, and the next request tries again. If no use can be written for a whole idle timeout, the login session ends. One wait is left: for a connection, when fifteen other writes already wait.
- **The clock is the server's own**, since no other survives a restart. Set forward, it ends login sessions too early, by as much as it was set. Set back, it lets one live longer by as much; but one that then began, or was last used, more than a minute in the future counts as ended, so a login made under a clock that was years ahead does not last for years. The minute is there because two requests at once may read the clock in another order than they reach the database, and because clocks are corrected by a little all the time.
- **A restore ends all of them** (Putting a backup back, above).
- **A user with a login session cannot be removed** (a foreign key without a cascade). Nothing removes a user yet.

`tests/storage/test_login_sessions.py` has each of these but the wait for a connection.

## The names of a user

`keep_claims(database, user_id, claims)` in `whatshisname.storage.users` keeps what the login service calls a user ([#743](https://github.com/pvliesdonk/whatshisname/issues/743); decision [0021](../decisions/0021-users-found-by-name.md)). Each login of the notebook's own calls it, and [Login](login.md) (The user behind a login) says what it gives.

The table `user_claims` has at most one row for each user: `user_id`, `name` and `preferred_username`, the claims of those names, each null when the login service gave none, and `logged_in_at`, the moment of that login.

- **It is no part of the history** and has no versions. The names are the login service's, which may change them, and nobody here did. On `user` they would make a change at every login that brings another.
- **A login replaces the whole row**, so a name the login service no longer gives is gone, and `logged_in_at` moves on also when the names are the same. Earlier names are kept nowhere but in backups.
- **`logged_in_at` tells two users with one `preferred_username` apart**: the last to log in is the one it means now ([#745](https://github.com/pvliesdonk/whatshisname/issues/745)). The clock is the server's own, read inside the write, so of two logins the one written last has the later moment unless the clock is set back, or the same one when they are within a millisecond. Two logins of one user at once leave the row of the one written last, whole.
- **A user from before the table has no row** until their next login. A login from outside the package that gives no names leaves its users without one too.
- **It stays when the login session ends**, for as long as the user: a user with a row cannot be removed (a foreign key without a cascade), and nothing removes a user yet. A restore keeps the rows of the backup. It ends every login session, so each user's next visit is a login, which brings the present names.

Three routes show it: `/api/me`, for the user's own `preferred_username` ([Login](login.md), Telling the client), the users to link ([API](api.md), Users to link), and every user, for an admin (there, What only an admin may do). Adding and correcting a member look in it for whoever has the name to wait for (there, Waiting for a user). A login does not: it has the name it was given, and looks for it among the members who wait.

- **`find_named_users`** gives the users with at least one of the names, by name: everyone, or those among a selection; `users_to_link` in `whatshisname.storage.members` selects those whom a member may choose from. That a user is part of a campaign is there what it is everywhere, `campaigns_of`.
- **`find_user_by_preferred_username`** is the one place that says whom a `preferred_username` means. It compares in Python, with `str.strip` and `str.casefold`, since SQLite knows the capitals of ASCII only, so it reads every user's name: a notebook has few users. It takes a connection, so that a write can ask it within its own database transaction, as the one that has a member wait does ([API](api.md), Waiting for a user). `comparable_username` beside it is the form in which two names are the same, which is that of `comparable_name` in `whatshisname.domain.text`, as for the names of lists.

The login session has a `name` of its own, the one shown (Login sessions, above), which can be the `preferred_username`.

`tests/storage/test_users.py` and `tests/storage/test_users_to_link.py` have these.

## Making the database

`make_database(path)` in `whatshisname.storage.revisions` makes a new database by applying every revision in order, with Alembic. It refuses a file that is already there, makes the new one under another name (The data folder, above), and leaves no file when a revision fails or when SQLite could not write its write-ahead log back, which the rename would leave behind. `apply_revisions(path)` underneath it applies the revisions a database lacks, all in one database transaction. It makes no backup: `open_data_folder` does, before it calls this for a database that is there.

The revisions and Alembic's environment are in `src/whatshisname/storage/migrations/` and ship in the package; there is no `alembic.ini`. Only `whatshisname.storage.revisions` runs them. The first revision makes no table; each table comes with the part that needs it, from `0002`, which makes those of Writing, above; `0003` makes that of The generation, `0004` that of Login sessions, `0005` those of campaigns and their lists, and `0006` those of members; `0007` adds to `change` what recognises a request, `0008` makes the tables of entities, `0009` those of sessions, and `0010` those of entries; `0011` adds the index that finds the changes of an entity's entries, `0012` makes the table of The names of a user, and `0013` adds to members the name they wait for.

**What holds for a revision**

- **It is never edited or removed once merged.** `main` publishes an image at every merge, so a database may already be at it. Each part that changes a table adds a revision of its own, before the first release too.
- It is written by hand, in `versions/`, numbered in order (`r0002_<what it does>.py`, `revision = "0002"`).
- It runs in a database transaction, begun with `BEGIN IMMEDIATE`, together with every other revision that is due. When one of them fails, tables, rows and the revision Alembic notes are exactly as before the first.
- Foreign keys are off while it runs, since rebuilding a table drops it. `PRAGMA foreign_key_check` runs after each revision, inside the database transaction, and a row that points at nothing fails them all (`OrphanedRowsError`).
- It has no `downgrade`: the way back is a backup.

`open_for_revisions` in `whatshisname.storage.engines` opens the database for this. It is the writer with foreign keys off, and has no other use.

**Tests of revisions** run revisions made for the test in the notebook's own environment (`tests/storage/test_revisions.py`). A test migrates to just before a revision with `apply_revisions(path, up_to=...)`, writes rows, and applies the next. The storage design names pytest-alembic for that. It is not used, since that one argument does the same. Of its four ready-made tests, one head and an upgrade from nothing are held by making the database from the notebook's own revisions, which fails when there are two last ones; downgrades do not exist here; and that declared tables and database agree is checked as below.

## Adding a table

1. **Declare it** in `whatshisname.storage.tables`, on `METADATA` and with `sqlite_strict=True`. `METADATA` names its constraints and indexes; only a CHECK needs a word of its own (`name="id"` on `list` becomes `ck_list_id`). Its identifiers, moments and dates are declared with `identifier_column`, `moment_column` and `date_column` (Values, above). Declare its versions table beside it: the same columns, then `change_number` and `removed`, the current table's primary key with `change_number` as its own, an index on `change_number`, and no foreign key but the one to its change. In a campaign, that key is `(change_number, campaign_id)` to `change (number, campaign_id)`; for the campaign itself, `(change_number, id)`. A table in a campaign also has `campaign_id`, never null, with a key to `campaign`; `UNIQUE (campaign_id, id)` when it has an `id`, for others to point at; and the campaign in every key of its own to another such table. A table whose current state is no part of the history, such as `generation`, `login_session` or `user_claims`, has no versions. The writer refuses to write it all the same, unless `whatshisname.storage.changes` names it in `_OUTSIDE_THE_HISTORY`, as it does the last two; `generation` has an engine of its own.
2. **Write the revision** that makes it. A revision never imports the declared tables, which go on changing after it; it spells out what it makes. Nor can it do what SQLite does only outside a database transaction, such as `VACUUM` or a change of `foreign_keys` or `journal_mode`: it always runs in one. Alembic's `op.create_table` and `op.add_column` name constraints by the same convention; plain SQL has to spell the names.
3. **Run the tests.** `tests/storage/test_tables.py` then holds that:
   - every declared table keeps every rule in `RULES` (`tests/storage/table_checks.py`). Today four: it is STRICT, every constraint has a name, it has a versions table made as step 1 says, with the same columns, and, when it has a `campaign_id`, it stays in its campaign as step 1 says. A table without versions is named in `WITHOUT_VERSIONS` there, so that none goes without by oversight. A table in a campaign that has no `campaign_id` at all is not found. A rule for all tables is added there. Most CHECKs without a name do not get that far, since `METADATA` refuses them when they are declared;
   - the database the revisions make has the declared tables, no fewer and no more, and each is alike in columns and their order, types, defaults, keys, constraints and their names, the text of each CHECK, and indexes with their conditions. A column added later is therefore declared last, in the versions table after `removed`, as `waits_for` of `member` is.

The comparison is the one behind `alembic check`, called from the test. Alembic does not see all of this, STRICT, a primary key and a CHECK among it ([reference](reference/sqlite-schema-migrations.md), Alembic), so the test reads the rest from SQLite itself. Neither sees whether an index is descending or a column generated; the storage design uses neither. The text of a CHECK and an index's condition are compared as written, apart from spaces: write them the same in both places. The one table outside all this is `alembic_version`, Alembic's own, which is not STRICT.

## What it rests on

Sending `BEGIN` ourselves needs the legacy way Python's `sqlite3` controls database transactions. The engines ask for it by name, so a change of Python's default does not touch them, but SQLAlchemy expects Python 3.16 to remove it. A test then fails, and decision 0011 is to be revisited. How Python, SQLAlchemy and SQLite behave here is in the [reference](reference/python-sqlite-access.md).
