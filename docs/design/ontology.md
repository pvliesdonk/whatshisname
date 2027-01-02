# Ontology

The words of the notebook's domain: what each concept is, what it belongs to and holds, and what makes two of them the same one. Use each word with the meaning given here, and no other word for its concept, in domain code, API shapes, interface text and documents (`AGENTS.md`, Design).

This page governs words from the day the owner decides a term, so it runs ahead of the rest of `docs/design/`: only the change, the version, the user, the campaign, the list, the member, the entity, the session and the entry have a place in the database so far, and [`architecture.md`](architecture.md) says what is. The owner decided the terms on 19 December 2026, in the conversation that researched the domain model ([#310](https://github.com/pvliesdonk/whatshisname/issues/310)); the wording of each definition, and each list of words to avoid, is the agent's, written from the owner's answers there. What the data model records for each concept is that research's to say, not this page's. Two rules changed on 20 December 2026, with the answer to how capturing at the table works ([#311](https://github.com/pvliesdonk/whatshisname/issues/311), [flow page](../superpowers/specs/2026-12-20-capture-flow.md), section 8): a write needs a member, and the notebook itself may make a change. On 22 December 2026, with the storage design ([#390](https://github.com/pvliesdonk/whatshisname/issues/390), [design page](../superpowers/specs/2026-12-22-storage-design.md)), a campaign's creation moved to that campaign's history (the owner: "Q26 agreed", 22 December 2026), and a session started by mistake can be taken back (the owner: "Q1-q7 agreed", 21 December 2026). On 27 December 2026, with the model of who may do what ([#328](https://github.com/pvliesdonk/whatshisname/issues/328); the [model page](../superpowers/specs/2026-12-27-who-may-do-what.md), which the owner approved that day; decision [0020](../decisions/0020-campaigns-apart-admin-above.md)), the term admin was added (the owner: "All agreed", to its Q22), and three rules under Member changed: only who is part of a campaign reads it, its roster and its setup are theirs to change, and a change that an admin makes to a roster may have no member's name (Q2, Q13, Q17, Q28 and Q29 there). Admin's second line and the new wording under Member are the agent's, from the owner's answers there; the owner approved them with the page ("Approved.", the [verdict](https://github.com/pvliesdonk/whatshisname/issues/328#issuecomment-8126468052) on #328). On 2 January 2027, when A parent for an entity was refined, the term nesting was added ([#616, Decisions](https://github.com/pvliesdonk/whatshisname/issues/616#issuecomment-8312303885), Q3 and Q9); the wording of its definition, under List, is the agent's, from the owner's answers there. Of the admin, the setting that names them and the check for one are built since 29 December 2026 ([#683](https://github.com/pvliesdonk/whatshisname/issues/683)); what is built of what they may do is under Member and Open, below.

## Reading this page

- **Belongs to** and **holds** give a concept's place: what it is part of and what is part of it.
- **The same one** says what may change while the concept stays itself.
- **Avoid** lists words not to use for the concept.
- A container is a concept even when nothing is recorded on it: a journal is where an entity's entries are, and a roster is where a campaign's members are.

## The notebook and its users

**Notebook**: one running copy of the app, as its users meet it. It may hold the campaigns of more than one group.

- Holds: campaigns, users, and a history of its own for what is about no campaign.
- Avoid: install, instance.

**User**: someone who has logged in to the notebook.

- Belongs to: the notebook, not a campaign.
- Has: one credential for now, by which a login finds them; whether a user can have several is open ([#746](https://github.com/pvliesdonk/whatshisname/issues/746)).
- The same one: it stays itself when its credential is replaced, and whatever name the login service gives. Members and changes stay with the user (the owner, 29 December 2026, decision [0022](../decisions/0022-user-and-credential.md)). Replacing a credential is not built ([#746](https://github.com/pvliesdonk/whatshisname/issues/746)): until then a login with another credential makes another user.
- Shown and found by: the claims `name` and `preferred_username` of the scope `profile`, which the login service may change. The notebook has no username of its own (the owner, 29 December 2026). Texts and code use the claims' own names; on a screen, the label of `preferred_username` is "username".
- Avoid: person (a member who never logs in is a person too, and so is a person in the story), username (for the user), account.

**Credential**: how a login service identifies a user: the claims `iss` (the login service, its issuer) and `sub` (its subject, the user there) of OpenID Connect.

- Belongs to: one user.
- The same one: the same issuer and subject.
- Avoid: identity, since who a user is does not hang on their credential (the code still has `Identity` for a credential, until [#746](https://github.com/pvliesdonk/whatshisname/issues/746)); password, which the notebook never sees.

**Admin**: a user whom the operator has named to manage the notebook's campaigns and their rosters.

- Belongs to: the notebook, not a campaign.
- Makes a campaign and adds its first member; may change any campaign's roster, name and whether it is archived. Reads what a group writes only when part of that campaign (Member, below).
- Avoid: administrator, operator (who runs the server and need not be a user), owner.

## A campaign

**Campaign**: one game the group plays over many sessions.

- Belongs to: the notebook.
- Holds: lists, sessions, a roster, marks, coin kinds, one purse, one journal of its own and its own history. Each belongs to exactly one campaign, and nothing in one campaign points into another: campaigns share users and nothing else.
- The same one: it stays itself through a rename.

**List**: a named set of entities, as the group sorts them (Quests, Places). A campaign's lists are the group's own; the code knows no particular list.

- Belongs to: one campaign.
- Holds: entities.
- Has nesting on or off: whether the app shows which of its entities is below which, and lets users change that. Nesting changes no entity: a parent stays recorded while it is off, and shows again once it is on. Moving an entity says what moves along below it also while nesting is off. Nesting is not built yet.
- The same one: it stays itself through a rename.
- Avoid: category, type, kind.

**Session**: one evening of play.

- Belongs to: one campaign.
- Has a date. A campaign's sessions are in the order of their dates, and the group orders two that share a date.
- Its number is its place in that order, counted from the number the campaign gives its first session (1 unless the group sets another). The number is worked out and never a fact of its own, so adding a session that was missed moves every later number up by one.
- A session started by mistake can be taken back while nothing names it: no entry, transaction, done or mark held. It then no longer exists, as an emptied entry no longer exists, and its versions stay in the history.
- The same one: it stays itself through a change of date, and so of number.
- Avoid: play session. A login's session is a development concept and is always called "the login session".

## Entities and what is written about them

**Entity**: something in the campaign the group keeps track of: a person in the story, a place, a quest, an object, a rumour. Every entity is the same kind of thing, whatever list it is in.

- Belongs to: exactly one list.
- Holds: exactly one journal.
- May have one parent entity in the same list, to any depth and never in a cycle, whether nesting is on in that list or off.
- Has a summary: one line that says what the entity is now. It is the one text on an entity that follows the story; entries are only corrected.
- A move to another list takes every entity below it along. The moved entity has no parent in the new list.
- The same one: it stays itself through a rename and through a move to another list.
- Avoid: entry (its name until 19 December 2026), item, thing, object, subject, page.

**Journal**: what the group has written about one entity over the campaign, session by session. A campaign has one journal of its own as well, for what the group writes about a session that is about no entity.

- Belongs to: one entity, or the campaign. Each has exactly one.
- Holds: zero or more entries.
- The same one: the same entity, or the same campaign.
- Avoid: notes, log, history (below), timeline (a view, below).

**Entry**: what a journal says for one session: freeform text on what happened to the journal's entity, or was learned about it, in that session. In the campaign's own journal it is about the session as a whole.

- Belongs to: one journal and one session. A journal has at most one entry for a session.
- Holds: zero or more pictures.
- The session is part of what an entry is. Text for another session goes in that session's entry; moving text there is copying it, never giving the entry another session.
- An entry with no text and no picture does not exist. Emptying an entry removes it from the journal, and writing there again continues it.
- Several users may write one entry; it has no single author.
- An entry may be corrected later, for a spelling mistake or a mistake of fact. A later development in the story goes in a later session's entry. That is the group's convention: the notebook allows any edit to any entry and keeps every earlier version.
- The same one: the same journal and the same session.
- Avoid: note (its name until 19 December 2026), post, comment.

**Mention**: a place in a text that points at an entity. It points at the entity itself and not at its title, so it follows a rename.

- Sits in: an entry, an entity's summary, or a transaction's text.
- Points at: an entity, and nothing else.
- Avoid: link, reference, tag.

**Picture**: an image in an entry.

- Belongs to: one entry, in an order among that entry's pictures. No picture belongs straight to an entity: a portrait or a handout sits in the entry for the session in which the group got it, and a changed appearance in a later one.
- Avoid: image, photo, attachment.

## The purse

**Purse**: the party's shared coins.

- Belongs to: one campaign, which has exactly one. It is not an entity and belongs to no list.
- Holds: transactions. Its totals are worked out from them, and no coin kind may go below nothing.
- Avoid: coin purse.

**Coin kind**: a kind of coin a campaign counts, such as gp or sp. A campaign's coin kinds are its own.

- Belongs to: one campaign.
- Avoid: denomination, currency.

**Transaction**: one movement of coins into or out of the purse, in any of the campaign's coin kinds at once, so changing 1 gp into 10 sp is one transaction.

- Belongs to: one purse and one session; the session can be corrected.
- Has a short text of its own, which may hold mentions.
- Avoid: purse change, and change, which is a concept of the history (below).

## The group

**Roster**: the people of one campaign's group. "The group" is the members of one roster and no concept of its own; two campaigns may have the same group, overlapping groups, or groups with no one in common.

- Belongs to: one campaign, which has exactly one.
- Holds: members.

**Member**: one human in a campaign's group. A member need not ever log in. A user is part of a campaign when a member there, not archived, is linked to them. Whoever is part of a campaign reads everything in it and may change everything in it, its roster included, and its lists, marks, coin kinds and the number of its first session; a user who is no admin sees nothing of a campaign they are not part of ([model page](../superpowers/specs/2026-12-27-who-may-do-what.md), the owner's answers of 27 December 2026). Of that an admin's sight of a campaign they are not part of is built: in the app its name, whether it is archived, how many members it has and its roster, which they change there as a member does ([The look](look.md), All campaigns, One campaign); its name they change there too, and they archive it and bring it back. In the app a member can be added (with a user who has logged in, with the `preferred_username` of someone who has not yet, for whom they then wait, or with neither), renamed, linked to a user who has logged in, unlinked from theirs, and archived, the last two the user's own too; an archived one can be brought back; and one who is on the roster already can wait for such a `preferred_username` too, which can be taken away again. In the app a campaign's name and the number of its first session can be changed too, a list can be added, renamed, given a checkbox or not, moved among the others, archived and brought back, and a campaign archived and brought back. An admin makes a campaign there with its first member, for whom they choose among every user of the notebook ([The look](look.md), Making a campaign).

- Belongs to: one roster.
- May be linked to one user; a user has at most one member in a campaign.
- A user has a member in a campaign before they first write there what the group writes, so that every such write has a member's name. An admin's change to a roster, or to a campaign's name or archiving, may have none.
- Whoever is part of the campaign, or an admin, adds a member and links a user to one, chosen from a list or by their exact `preferred_username`. A member can wait for a `preferred_username` that no user has yet: the first user who logs in with it is linked (the owner, 29 December 2026, decision [0021](../decisions/0021-users-found-by-name.md)).
- The same one: it stays itself through a rename.
- Avoid: player (a member may run the game), roster member.

**Character**: an entity that a member plays.

- Joins: one member and one entity. A member plays zero or more entities, and an entity is played by at most one member at a time.
- Ending it leaves the entity as it is.
- The same one: the same member and the same entity.

**Mark**: a yes-or-no thing a campaign keeps about its members, such as "Hosted" or "DM". A member holds a mark or does not; there is no third state.

- Belongs to: one campaign. A campaign's marks are the group's own; the code knows none but Present.
- Has a scope: a member holds it for one session, or for the campaign. A mark held for the campaign can be given and taken at any time.
- Marks are independent of each other.
- The same one: it stays itself through a rename.
- Avoid: role, flag, badge.

**Present**: the mark every campaign has: the member was at that session. Someone sets it; the notebook never sets it by itself.

- Avoid: attendance.

**DM** (or GM) is not a concept. A campaign that wants one defines a mark for it, with the scope that suits the group; no rule asks for a DM.

## What changed

**Change**: one thing a user did, or the notebook itself did, which may touch several things, recorded as one.

- Belongs to: one history.
- Has: the user who made it, or none when the notebook itself made it; the moment; its place in the order; and the versions it made. It carries no label for what it did ("done", "moved", "restored"): that is read from its versions. Its session is worked out from the moment.
- Undoing or restoring is a new change that brings an earlier version back.
- The same one: its place in the order.
- Avoid: change set.

**Version**: what a thing was once a change had touched it. Every earlier version of every thing stays available.

**History**: every change, in the order the writes were committed.

- Belongs to: one campaign, whose history is complete without any other campaign's. A change belongs to the history of the campaign it is about, including the change that makes the campaign, its lists and its roster. A change that is about no campaign, such as a user first seen, belongs to the notebook's own history.

- Avoid: change log, log. The journal is what the group writes about the story; the history is what the notebook keeps about its own contents.

## States

**Done**: said of an entity in a list that has a checkbox. Done names the session in which it was done, which can be corrected; reopening the entity clears it. When a done entity moves to a list without a checkbox, the fact is kept and not shown, and it shows again if the entity returns to a list with one. Who did it, or who took a piece of loot, is written in the entry, with a mention where that is an entity.

**Deleted**: said of an entity that is hidden and can be brought back. Nothing a user does in the notebook removes information for good.

**Archived**: said of a campaign, list, member or mark that is kept and no longer in use. None of these is ever deleted.

## Views

**Timeline**: what the screen shows for one entity: its journal's entries in session order, with lines worked out from the history ("Done", "Moved") between them. A timeline is a view and holds nothing; the notebook never stores a line it generates as an entry.

Search and export add no concept: both are worked out from the concepts above.

## Words no longer used

Texts written before a term was decided use older words, and are read with this table: the product spec and the other dated plans in `docs/superpowers/`, the roadmap's dated history entries, the decision records' earlier wordings and their dated status lines, and issues, pull requests and commits written before 19 December 2026. The pages under `docs/design/`, the bodies of the decision records, and the code were reworded on 20 December 2026 (#318, #319); a reference page keeps the words of the outside thing it describes.

| Older word | Now |
|---|---|
| entry | entity |
| note | entry, the nearest concept: the spec allows any number of notes for a session, and a journal has at most one entry for it |
| system note | a line of the timeline, worked out from the history |
| an entry's timeline of notes | the entity's journal; "timeline" is now the view |
| a session's own notes | the entry for that session in the campaign's own journal |
| roster member | member |
| a campaign's title (the answers of 27 December 2026 and the pages written from them) | a campaign's name |
| person, as `login.md` and the code (`LoggedInPerson`) used it until #318 | user |
| session, as `login.md` and the code (`rpg_tracker.api.sessions`) used it until #318 | the login session, a development concept |
| login username | credential, for what a login finds a user by; `preferred_username`, for the name |
| a roster member's character name | character |
| presence | the mark Present |
| change set, change log | change, history |
| purse change | transaction |
| coin purse | purse |
| currency denominations | coin kinds |
| a picture on a note | a picture in an entry |

## Open

Nothing is open here now. What was, and where it is answered:

- what happens when two users change one entry, title or summary at the same moment: the [flow page](../superpowers/specs/2026-12-20-capture-flow.md), section 2;
- how a session started by mistake is taken back: [#390](https://github.com/pvliesdonk/whatshisname/issues/390), 22 December 2026 (Session, above);
- whether a user sees only the campaigns they have a member in, who links a user to a member, and who may make a campaign: research issue [#328](https://github.com/pvliesdonk/whatshisname/issues/328), 27 December 2026 (Admin and Member, above; the [model page](../superpowers/specs/2026-12-27-who-may-do-what.md)). Since [#681](https://github.com/pvliesdonk/whatshisname/issues/681) a user reads and changes only the campaigns they are part of; whoever is part of one links a user to a member through the API since [#727](https://github.com/pvliesdonk/whatshisname/issues/727), and in the app ([#733](https://github.com/pvliesdonk/whatshisname/issues/733)); of the rest, an admin reads every user through the API since [#743](https://github.com/pvliesdonk/whatshisname/issues/743), makes a campaign with its first member since [#730](https://github.com/pvliesdonk/whatshisname/issues/730), reads every campaign by its name, with how many members it has, reads and changes the roster of any, and renames, archives and brings back any ([#731](https://github.com/pvliesdonk/whatshisname/issues/731)), the reading by name, the reading and changing of the rosters, the renaming, the archiving, the bringing back and the making, with every user to choose its first member from, in the app too ([#735](https://github.com/pvliesdonk/whatshisname/issues/735)).

## Choosing or changing a term

The owner decides each term. Propose one with its definition and its place among the others, and judge it inside the domain only:

1. One word, one concept: would someone in the group use the word for two things in this ontology?
2. The word says what the thing is, without its definition having to rule out the obvious reading.
3. The part-whole sentences read naturally: "a journal has entries", "the journal of an entity".

What a word means outside the ontology (in a database, in a framework, in an older page) is no reason for or against it. When a term changes, add the old word to Words no longer used, and reword the pages that use it in the pull request that changes it or list them there as still to do.
