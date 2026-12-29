# The notebook's domain model (#310)

Status: agent-authored, 19 December 2026, from the owner's answers in the conversation that researched it. The agent put numbered questions to the owner; some were withdrawn or replaced after the owner objected, and the owner agreed to the ones that stand and confirmed the whole ("Yes to all"). The wording is the agent's, and a line that is the agent's own lean says so. Issue: [#310](https://github.com/pvliesdonk/rpg-tracker/issues/310), milestone Capture at the table.

Sections 2 to 6 and 10 were brought in line with the answer to [#311](https://github.com/pvliesdonk/rpg-tracker/issues/311) on 20 December 2026 ([flow page](2026-12-20-capture-flow.md), section 8).

Sections 7 and 10 were answered for storage by the [storage design](2026-12-22-storage-design.md) on 22 December 2026, which the owner approved the same day; decisions [0009](../../decisions/0009-current-and-versions-tables.md) to [0014](../../decisions/0014-backups-and-restores.md) record it.

This page answers #310 together with three others, and repeats none of them:

- **The terms and their rules:** the [ontology](../../design/ontology.md). Every concept below is defined there, with what it belongs to, what it holds and what makes two of them the same one.
- **The database:** decision [0007](../../decisions/0007-sqlite.md).
- **The evidence:** the reference pages on [keeping every earlier version of a row](../../design/reference/keeping-earlier-versions.md), [commit order](../../design/reference/database-commit-order.md) and [published patterns for history and live updates](../../design/reference/change-history-and-live-update-patterns.md).

The product spec (`2026-12-12-party-notebook-design.md`) is one input. Its section 5 is a first sketch, and section 9 below lists where this model departs from it.

## 1. How to read this page

The model is logical. It says which facts exist and which rules hold. It does not say how they sit on disk.

- **Each fact is recorded once.** The owner: "Essentially I'm talking about database normalization and 3nf."
- **What can be worked out is not a fact of its own.** The owner: "the point of a data model is that it can be computed, not whether it is literally stored."
- **Storage is an implementation matter.** The owner: "The adr defines what should be available, not how it is stored on disk." Section 7 says what must be available.

A fact this page does not mention, such as a list's colour or a picture's sizes, stays as the spec's section 5 sketches it, provisional as that section is.

## 2. What is recorded

| Concept | Recorded about it |
|---|---|
| Notebook | nothing of its own; it holds users, campaigns and its own history |
| User | the notebook's own identifier of them; their credential, the issuer and the subject the login service gives, finds them |
| Campaign | its name, whether it is archived, and the number of its first session |
| List | its campaign, its name, whether it has a checkbox, whether it is archived |
| Session | its campaign, its date, an optional title, and its place among sessions of the same date |
| Entity | its list, its title, its summary, its parent if it has one, the session in which it was done if it is done, and whether it is deleted |
| Journal | nothing of its own; an entity has one, and so has the campaign |
| Entry | its journal, its session and its text |
| Picture | its entry and its place among that entry's pictures |
| Mention | nothing of its own; it is part of the text it sits in and names an entity by identity |
| Purse | nothing of its own; a campaign has one |
| Coin kind | its campaign and its short name |
| Transaction | its purse, its session, an amount for each coin kind it moves, and its text |
| Roster | nothing of its own; a campaign has one |
| Member | its roster, its name, the user it is linked to if any, and whether it is archived |
| Character | the member and the entity it joins |
| Mark | its campaign, its name, its scope and whether it is archived |
| A mark held | the mark, the member and, for a mark with session scope, the session |
| Change | its history, the user who made it if a user did, the moment and its place in the order |
| Version | the thing, the change that made it, and what the thing was once that change had touched it |
| History | nothing of its own; a campaign has one, and so has the notebook |

The rows above say what a thing is at one moment. A version is that same state after one change, for every change that touched the thing, so the present state of a thing is its latest version and is no second fact. Whether storage keeps the present state apart from the versions is a layout matter (section 7).

The rules that hold between these are in the ontology. Storage must hold four of them itself (section 7).

## 3. What is worked out

None of these is recorded. Each follows from the facts above.

| Worked out | From |
|---|---|
| A session's number | the order of the campaign's sessions by date, counted from the campaign's first number |
| The purse's totals | its transactions |
| Whether an entry exists | its text and its pictures: an entry with neither does not exist |
| Where an entity is mentioned | the texts of entries, summaries and transactions |
| The lines of a timeline ("Done", "Moved") | the history |
| When an entity was made and last changed | the history |
| When a session started | the history: the moment of the change that made it |
| Who wrote an entry | the changes that touched it, since several users may write one |
| Who held a campaign mark at a given session | the changes that gave and took it |
| The session a change belongs to | the moment it was made |
| Search results | titles, summaries and texts, ignoring case and accents |

A session is recorded as a fact in three places: it is part of what an entry is, a transaction has one, and done names one. The last two can be corrected.

## 4. How a user enters the model

- **A login finds a user by their credential**, the login service's issuer and subject ([`login.md`](../../design/login.md)). The user is not the credential, and stays the same user when it is replaced (decision [0022](../../decisions/0022-user-and-credential.md), 29 December 2026; this line said "A user is the login"). The name that the login service gives may change and is no part of who the user is.
- **A member is the human in a campaign's group.** A member need not ever log in.
- **The two are linked.** A user has at most one member in a campaign, and has one before their first write there, so that every write has a member's name. A user is given one beforehand, never at the table: by the operator's temporary file in Capture at the table, and by a screen later ([flow page](2026-12-20-capture-flow.md), section 6).
- **Membership gates writing and not reading, for now.** Reading needs no member, so every user reads every campaign; a write needs one, so a user writes in the campaigns they have a member in. The owner calls that a permission, the only one, and has postponed a fuller model of who may do what ([#328](https://github.com/pvliesdonk/rpg-tracker/issues/328)). Section 10 says what the owner means to change.

The acceptance of Capture at the table asks that a note "carries who wrote it and in which session". In this model the session is part of what an entry is, and who wrote it is worked out from the changes to it.

## 5. How a write is recorded

Decision [0006](../../decisions/0006-one-change-log.md) settled the mechanism: every write is one transaction of the database that also records its change, in commit order. It left to #310 what a change holds. The answer:

- **A change holds** the user who made it, the moment, its place in the order, and the versions it made. One change may touch several things.
- **The notebook itself may make a change**, which then has no user: the one campaign, its lists, and the roster read from the operator's file ([flow page](2026-12-20-capture-flow.md), section 8).
- **It carries no label for what it did.** "Done", "moved" or "restored" is read from its versions.
- **Undoing or restoring is a new change** that brings an earlier version back.
- **Every earlier version stays available.**
- **Each campaign has a history of its own**, complete without any other campaign's. A change about no campaign belongs to the notebook's own history.

Whether the notebook numbers its changes in one run or one run per history is a layout matter (section 7). This sentence is the agent's reading; the owner was not asked.

## 6. What Capture at the table builds

The milestone builds this part of the model:

- user;
- one campaign;
- lists;
- entity, with its title and summary;
- journal and entry;
- session, with its date;
- member;
- change, with its versions.

It does not build: marks and Present, characters, parents, done, deleting, archiving, the campaign's own journal, a second campaign, the purse, or pictures.

Four things waited on #311, which answered them ([flow page](2026-12-20-capture-flow.md)): mentions, how a session starts, what a new campaign starts with, and how a user gets a member.

## 7. What the model asks of storage

- **One change is all or nothing**, even when it touches several things.
- **Changes have one order**, the order in which their writes were committed (decision 0006).
- **Every earlier version stays available**, for good.
- **Storage holds these rules itself, not only the app:**
  - one entry per journal and session;
  - one member per user per campaign;
  - an entity played by at most one member at a time;
  - nothing pointing across campaigns.
- **The worked-out facts of section 3 can be computed from it**, including text search that ignores case and accents.
- **Data and pictures can be copied together, consistently, while the server runs.**
- **It serves one server process** (decision [0003](../../decisions/0003-single-server-process.md)). The load the owner named: a few campaigns, two sessions running at once, each with several members writing every couple of minutes.

### The layout is not decided here

How earlier versions sit beside the current state is designed with Capture at the table's first feature that stores something. The reference page gives the published layouts and what each stores twice. In short:

- **Neither SQLite nor PostgreSQL keeps earlier versions for us.** No SQLite page that was read describes such a feature, which the reference page marks as unverified, and PostgreSQL 19 "does not currently support system time".
- **The current state is a cache of the versions.** Snodgrass: with after-images in the log, the current table "is simply a cached version of the reconstruction as of now". Keeping both is a choice of speed over space, and Envers says so of its own layout: "This is a duplication of data".
- **The split is a late choice, for one author.** Snodgrass: it "should be one of the last considerations in physical design". Darwen's slides treat the same split as part of the database's design. The reference page read Snodgrass's chapter only in part.
- **A timestamp on a version is not the order.** Snodgrass adds an identifier of the database's transaction for that reason, which is what decision 0006 asks for.

The agent's lean, for that design and not a decision here: each version points at its change, the way Envers, django-reversion and SQLAlchemy-Continuum point a version at a revision, their record of one transaction of the database. Whether the current state is kept apart from the versions as well is the half that design decides.

## 8. Changing the model later

A change to the model carries every earlier version forward. The same migration that reshapes the current state reshapes the history, so any earlier version can still be shown and brought back.

That makes each migration more work. The cheaper course keeps old versions in their old shape, and django-reversion's documentation says where it leads: "it can happen that an old version can no longer be restored".

## 9. Where the model departs from the spec

Each line is a proposal to change the spec, which this page leaves untouched.

| The spec says | The model says |
|---|---|
| An entry is an item in a list; a note is a dated piece of text on it, any number for a session (§4, §5) | Entity, journal and entry, with at most one entry for a journal and a session |
| A note has an author (§5) | Several users may write one entry; who wrote it is worked out |
| A note's session stamp can be corrected (§6) | The session is part of what an entry is; moving text to another session is copying it |
| Ticking, moving and creating from a mention add a system note (§6) | Nothing generated is stored as an entry; timeline lines are worked out from the history |
| A note can be deleted and restored (§6) | Emptying an entry removes it; its earlier versions stay in the history |
| A session has its own notes (§4) | The campaign has a journal of its own, with an entry for a session |
| A session has a number, unique in its campaign (§5) | The number is worked out from the order of dates, so a missed session can be added later |
| A roster member has a login username (§5, §10) | A login finds a user by their credential, and the user is linked to a member |
| A roster member has a character name (§5) | A character is an entity that a member plays; a member plays zero or more |
| The session has a presence list, and the group has a DM (§2, §4, §5) | Marks, with session or campaign scope; Present is the one every campaign has, and a DM is a mark a campaign may define |
| Whoever writes during a session is ticked present (§6) | Present is set by hand only |
| Done is a yes or no on an entry (§5) | Done names the session in which it was done |
| A move to a list without a checkbox drops done (§6) | The fact is kept and not shown |
| The purse is shown on the list flagged `shows_purse` (§4, §5) | The purse belongs to the campaign; no list has such a flag |
| The change log records an action: create, update, delete, restore (§5) | A change carries no label; one history per campaign |
| A picture is on a note; pictures are stored in a folder next to the database (§5, §11) | A picture belongs to an entry; folder or database is open |
| About six people; everyone sees everything (§2, §3) | A notebook may hold the campaigns of more than one group; restricting a user to their campaigns is open |

The model keeps these rules of the spec as they are: a parent is in the same list and never in a cycle; a move takes the subtree along and clears the parent; a mention names an entity by identity; the purse's totals are the sum of its transactions and none goes below nothing; nothing a user does removes information.

Two rules of the spec's section 6 were neither kept nor replaced here. That the children of a deleted parent move up to its parent is still open (section 10). That the last save wins per field, with a warning when a title or summary changed meanwhile, was answered with #311: the flow keeps the warning for a title and a summary, and gives a corrected entry the same ([flow page](2026-12-20-capture-flow.md), section 2).

## 10. Left open

None of these is decided here. Each has the place that answers it.

| Open | Answered by |
|---|---|
| Two users changing one entry, title or summary at the same moment. The model only asks that neither version is lost | answered: the [flow page](2026-12-20-capture-flow.md), section 2: adding never overwrites, and a correction is refused when the text changed meanwhile |
| The children of a deleted entity, and what restoring brings back | Nothing is lost |
| A hint for who was probably present. Not a fact in the model | the feature that builds Present |
| How two phones starting a session get one session, and whose clock gives its date | answered: the [flow page](2026-12-20-capture-flow.md), section 3 |
| What a new campaign starts with, how a mention is typed, and how a user gets a member in the one campaign Capture at the table builds | answered: the [flow page](2026-12-20-capture-flow.md), sections 4 and 6 |
| How a session started by mistake is taken back | answered: the [storage design](2026-12-22-storage-design.md), section 12: a session that nothing names can be taken back, and its versions stay; Nothing is lost builds it |
| Whether the export carries the history | Taking it with you |
| A picture in the database or in a file beside it | answered: the [storage design](2026-12-22-storage-design.md), section 9: in the database, recorded as decision [0012](../../decisions/0012-pictures-in-the-database.md) |
| How SQLite enforces links between tables, how strictly it types values, and text search that ignores accents | answered: the reference pages the [storage design](2026-12-22-storage-design.md) cites in sections 2 to 4 and 8 |
| Whether a user sees only the campaigns they have a member in, with who may link a user to a member once that matters, who may make a campaign, what a user with no member sees, and whether every user may see the list of users | the feature that makes a second campaign possible |

Until the last one is built, a second group on a notebook can read the first group's campaigns, and change them once one of its users has a member there. Capture at the table builds one campaign, so the limit cannot bite before then.

## 11. Older words

The roadmap, `login.md`, #311 and the acceptance of Capture at the table were written before these terms. The ontology's "Words no longer used" table reads them. They were reworded on 20 December 2026 (#318, #319).
