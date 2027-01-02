# API

What the routes under `/api` share, and the resources they serve. It is the built part of the [API design](../superpowers/specs/2026-12-23-api-design.md) (decisions [0015](../decisions/0015-api-resources.md), [0016](../decisions/0016-writes-that-meet-and-repeat.md) and [0018](../decisions/0018-shape-of-a-change.md)): reading, the history too, adding an entity, with a first entry or without one, and correcting one, its list included, adding text to its journal, correcting an entry there, starting a session, by itself or with a text, adding a member and correcting one, the users to link to one, adding a list and correcting one, archiving it and bringing it back included, making a campaign, correcting, archiving and bringing one back, and, for an admin, every campaign, every user, the roster of any campaign, and renaming, archiving and bringing back any. What fails is in [Errors](errors.md), who may ask in [Login](login.md). The shapes themselves are in the API's description (`/api/openapi.json`, or `/api/docs` for a person), which the client's types are made from ([Architecture](architecture.md), Contract between server and client).

## Resources

| `GET` | Answers |
|---|---|
| `/api/campaigns` | The campaigns the user is part of, in the order they were made: each as one campaign, below |
| `/api/campaigns/{campaign_id}` | One campaign: `id`, `name`, `archived`, `first_session_number`, `next_session_number` |
| `/api/campaigns/{campaign_id}/lists` | The campaign's lists in their order, the archived ones too: `id`, `name`, `place`, `has_checkbox`, `has_nesting`, `archived` |
| `/api/campaigns/{campaign_id}/members` | The campaign's members in the order they were added, the archived ones too: `id`, `name`, `user_id`, `waits_for`, `archived` |
| `/api/campaigns/{campaign_id}/users` | The users to choose from when a member is linked, by name: `id`, `name`, `preferred_username`, `member`; with `preferred_username`, the one user who has that name (Users to link, below) |
| `/api/campaigns/{campaign_id}/sessions` | The campaign's sessions in their order, the latest last: `id`, `number`, `date`, `title`, `asks_from` |
| `/api/campaigns/{campaign_id}/entities` | The campaign's entities, whatever their list, the most recently changed first: `id`, `list_id`, `title`, `summary`, `parent_id`, `latest_session_number` |
| `/api/campaigns/{campaign_id}/entities/{entity_id}` | One entity with its journal: the same fields, and `journal`, its entries in the order of their sessions: `id`, `session_id`, `session_number`, `text`, `written_by` (A journal, below) |
| `/api/campaigns/{campaign_id}/title_matches` | The entities whose title matches `typed`, the best first: at most 20 (Titles that match, below) |
| `/api/campaigns/{campaign_id}/changes` | The campaign's history, in pages: every change (The history, below) |
| `/api/campaigns/{campaign_id}/entities/{entity_id}/changes` | The changes of one entity, those of its entries among them, in pages |
| `/api/admin/campaigns` | Every campaign, for an admin, in the order they were made: `id`, `name`, `archived`, `members`, `linked_members` (What only an admin may do, below) |
| `/api/admin/users` | Every user who has a name, for an admin, by name: `id`, `name`, `preferred_username` (What only an admin may do, below) |

| `POST` | Does |
|---|---|
| `/api/campaigns` | Makes a campaign with its first member, for an admin: `request_id`, `name`, `first_member` (Making a campaign, below) |
| `/api/campaigns/{campaign_id}/entities` | Adds an entity to one of the campaign's lists, and its first entry when it has one, with the new entities that one mentions: `request_id`, `list_id`, `title`, `summary`, `first_entry` (An entity with its first entry, below) |
| `/api/campaigns/{campaign_id}/entities/{entity_id}/journal/append` | Adds text to the entity's entry for a session, starts that session when it has to, and adds the new entities that the text mentions: `request_id`, `session_id` or `start`, `text`, `new_entities` (Adding text to a journal, below) |
| `/api/campaigns/{campaign_id}/sessions/start` | Starts the session that follows another, or gives the one started since: `follows`, `date` (Starting a session: `follows`, below) |
| `/api/campaigns/{campaign_id}/members` | Adds a member to the campaign's roster, with their user, waiting for one, or without: `request_id`, `name`, `user_id` or `waits_for` (Adding a member, below) |
| `/api/campaigns/{campaign_id}/lists` | Adds a list after the campaign's others that are in use: `request_id`, `name`, `has_checkbox`, `has_nesting` (Adding a list, below) |

| `PATCH` | Does |
|---|---|
| `/api/campaigns/{campaign_id}` | Renames a campaign, gives its first session another number, which every other session's follows, archives the campaign or brings it back: `based_on` and one or more of `name`, `first_session_number` and `archived` (Correcting a campaign, below) |
| `/api/campaigns/{campaign_id}/entities/{entity_id}` | Corrects an entity's `title` or its `summary`, moves it to another list with everything below it, `list_id`, or puts it below another entity, `parent_id`: `based_on` and the fields it changes, one or more (Changing: `based_on`, below) |
| `/api/campaigns/{campaign_id}/entries/{entry_id}` | Replaces the text of an entry in an entity's journal, for any session, or empties the entry, and adds the new entities that the text mentions: `based_on`, `text`, `new_entities` with a `request_id` (Correcting an entry, below) |
| `/api/campaigns/{campaign_id}/lists/{list_id}` | Renames a list, moves it among those in use, sets its checkbox and its nesting, archives it or brings it back: `based_on` and at least one of `name`, `place`, `has_checkbox`, `has_nesting` and `archived` (Correcting a list, below) |
| `/api/campaigns/{campaign_id}/members/{member_id}` | Renames a member, links or unlinks their user, has them wait for one, archives them or brings them back: `based_on` and one or more of `name`, `user_id`, `waits_for` and `archived` (Correcting a member, below) |

The client reads the user's campaigns and, for an admin, every campaign ([The look](look.md), All campaigns), the lists, the entities, the members and the sessions ([The look](look.md), Main screen and The session sheet), and one entity for its journal ([The look](look.md), The panel), adds entities, adds text to an entity's journal, also with the start of a session ([The look](look.md), The panel and The sheet), starts sessions, asks for the titles that match while one is typed ([The look](look.md), The sheet) and after an `@` in a text (there, The popup after an @), corrects an entity's title and summary, moves one to another list, corrects or empties an entry ([The look](look.md), The panel), archives a campaign ([The look](look.md), Archiving the campaign; any campaign, for an admin: there, Archiving any campaign) and brings one back (there, Part of no campaign; any, for an admin: there, Bringing any campaign back), corrects a campaign's name and the number of its first session (there, Correcting the campaign's name and first session; of any campaign the name, for an admin: there, Renaming any campaign), adds a list (there, Adding a list), corrects a list's name and whether it has a checkbox (there, Correcting a list), moves one (there, Moving a list), archives one (there, Archiving a list) and brings one back (there, Bringing a list back), makes a campaign, for an admin, and reads every user to choose its first member from (there, Making a campaign), and adds a member, with a user, a username to wait for or neither, corrects a member's name, reads the users to link, links one to a member and unlinks one, the user themselves too, has a member wait for a username and takes that away again, and archives a member, the user's own too, and brings one back ([The look](look.md), Adding a member, Correcting a member, Linking a user, Unlinking a user, Waiting for a username and Archiving a member). Of the routes above it does not use three: the `GET` of one campaign, and the two of the history, a campaign's and an entity's.

- **Everything in a campaign has its address under that campaign.** A campaign there is not gives a 404 on every one of them, with the `detail` "There is no such campaign". An entity that is not in the campaign of the address is a 404 too, also when another campaign has it, with the `detail` "There is no such entity in this campaign", and so is an entry, with "There is no such entry in this campaign". A list or a session that a write names in its body likewise has to be in that campaign. An identifier that is no UUID gives a 422.
- **An identifier is a UUID as text.** A client reads nothing from it.
- **Names** are the ontology's words in `snake_case`: collections in the plural, fields as storage names them.
- **A collection comes whole**, except the history, the titles that match and the users to link, which leave some out. The lists' `place` counts from 1, without a gap, over those in use and then the archived ones.
- **Entities come most recently changed first**, across the lists, so a client that shows one list only has to leave out the others. It is the one order every list has ([capture flow](../superpowers/specs/2026-12-20-capture-flow.md), section 2), until a list with nesting on gets the order of a tree ([#941](https://github.com/pvliesdonk/whatshisname/issues/941)) and [Finding it again](https://github.com/pvliesdonk/whatshisname/milestone/6) decides where done entities go. Adding an entity or correcting it changes it, a move to another list included, so an entity that is moved comes to the top of its new list, together with those below it that went along. So does a change to an entry in its journal, also one that empties the entry; a correction that leaves everything as it was does not, and neither does an entry in the campaign's own journal. What was changed later is told by the order of the history, not by the clock. Of entities that one change touched last, the one added last comes first, so a moved entity can stand under one that went along with it, until #941. The rule is `most_recently_changed_first` in `whatshisname.domain.order`; what counts as a change of an entity is the same here as in its own history ([Storage](storage.md), The changes of an entity).
- **Sessions come in the campaign's order of them** ([ontology](ontology.md), Session), so the latest is the last one. A campaign that has none gives an empty array.
- **A session's `number` is worked out** as it is read, from its place in that order and the campaign's `first_session_number`. Its `title` is null when it has none.
- **A campaign's `next_session_number` is the number a session started now gets**: the one after the latest session's, or `first_session_number` when there is none. It is worked out too, so that a client can offer to start a session by its number and adds nothing up itself. Like everything read, it is true up to the `position`: once someone has started that session, the next read gives the number after it.
- **`asks_from` is the moment from which a new entry asks** whether it still goes into the latest session: before that moment it does, without a question, and at it or later the client asks ([Storage](storage.md), Starting a session). Only the latest session has one; on every other it is null, since no new entry asks about those. It is the moment, not a yes or no, which would be untrue later. A session does not say at what moment it started, because a client needs that only to know when to ask. It does not give its `place` either, which the order already shows. The history has both: the moment of the change that made the session, and the `place` it was given.
- **An entity's `summary` is empty when nobody wrote one.** Its title and summary are stored and given exactly as they were sent, with whatever a user typed. Spaces around them stay, and no letter is written another way (Unicode normalisation). A client shows them as text and never as markup.
- **An entity's `latest_session_number` is the present number of the latest session its journal has an entry for**, or null when nobody wrote about it. The latest is the last in the campaign's order of sessions, whenever its entry was written: text added today for a session of last month does not make that one the latest. It is worked out as it is read ([Storage](storage.md), The latest session of each entity), and an entity has it wherever it is given, except in the history, which has nothing worked out. It is the number alone, which is what a row shows; an entity by itself has the session's identifier in its journal, and the campaign's sessions have the rest.
- **A title needs something besides spaces**, which the sheet that adds an entity waits for too ([Look](look.md), The sheet). **A summary is one line** ([ontology](ontology.md), Entity): a line feed or a carriage return in it is refused. Neither has a longest length, and two entities may have the same title ([flow page](../superpowers/specs/2026-12-20-capture-flow.md), section 2).
- **An entity's `parent_id` is its parent**, the entity of the same list that it is directly below ([ontology](ontology.md), Entity), or null when it has none. Every entity has it wherever it is given, whatever its list ([#938](https://github.com/pvliesdonk/whatshisname/issues/938); the owner, 2 January 2027, [#616](https://github.com/pvliesdonk/whatshisname/issues/616#issuecomment-8312303885), Q3). What is below an entity is on no resource: a client finds it in the campaign's entities.
- **Whether an entity is deleted is on no resource yet.** Storage has a place for it ([Storage](storage.md), The tables of the history) and nothing sets it. It comes with what does. A change does show it, as `deleted`, since it has all that is recorded of a thing.
- **A user reads the campaigns they are part of, and no other** (Who may read and change a campaign, below; [threat model](threat-model.md), What users can and cannot expect). `/api/campaigns` gives those alone, to an admin too, and an empty list to a user who is part of none. What an admin gets of the others is their name and little more, at an address of its own, and their roster, and they correct the name and the archiving (An admin and any campaign; What only an admin may do, below). Every other address in another campaign answers as if that campaign were not there. The entity that [`request-id-reused`](errors.md#request-id-reused) shows can be in another campaign than the address, and is shown only to a user who is part of that one: they may have been put out of it since the first request.
- **A member names their user by `user_id`**, the user's identifier in the database, or null for a member without a user. A user has at most one member in a campaign, so a `user_id` is there at most once. It is the `id` that `/api/me` gives that user, so a client finds the member of its own user in this list. Whoever reads the list has one there that is not archived, but for an admin who is not part of the campaign (An admin and any campaign, below).
- **A member who waits has `waits_for`**, the `preferred_username` of someone who has not logged in yet, and then no `user_id`; it is null for a member who waits for nobody (Waiting for a user, below).
- **The login service's subject for a user is on one answer**, `/api/me`, to that user only ([Login](login.md), Telling the client). The issuer is on none. The user's own `preferred_username` is on that answer too, and others get it, with the claim `name`, from two lists alone: the users to link (Users to link, below), and every user, which is an admin's (What only an admin may do, below). Also on `/api/me` is whether any user of the notebook is an admin, which is the same answer to every user.

### A journal

An entity comes with its journal wherever it comes alone: at its own address, in the answer to a write that adds it, corrects it, adds to its journal or corrects an entry there, and in [`request-id-reused`](errors.md#request-id-reused). The entities of a campaign, and the titles that match, come without. The journal of an entity nobody wrote about is an empty array.

```json
"journal": [
  {
    "id": "…",
    "session_id": "…",
    "session_number": 12,
    "text": "Asked for @[e:019b2a00-0000-7000-8000-00000000abcd].\n\nPaid in salt.",
    "mentioned_entities": [{ "id": "019b2a00-0000-7000-8000-00000000abcd", "title": "Aldric" }],
    "written_by": [{ "user_id": "…", "name": "Anna" }, { "user_id": "…", "name": null }]
  }
]
```

- **The entries are in the order of their sessions**, the latest last. A session without an entry is left out.
- **`session_number` is the session's number now**, worked out as the sessions give it (Resources, above). The session's date and title are with the sessions.
- **`text` is exactly what is stored**, spaces and line breaks at its ends included. An empty line in it starts a paragraph.
- **`@[e:<id>]` in a `text` mentions an entity** ([ontology](ontology.md), Mention), and `mentioned_entities` has each entity that the text mentions, once, in the order in which they first come, with its `id` as it stands in the text and its `title` now. So a client shows a title in place of the mention without another request, whatever list the entity is in. An `id` of a text that is not there is not of an entity in this campaign, and the client's journal shows that part as it stands. Where the client has a text without them, such as one it kept in the browser, it takes the titles from the campaign's entities ([The look](look.md), When someone else changed the entry meanwhile). What exactly is a mention is in [Storage](storage.md), Mentions in a text.
- **The titles come wherever the text of an entry comes, except in the history** (A change, below): with a journal, and with the text in [`changed-since`](errors.md#changed-since).
- **`written_by` has each user who changed the entry**, by adding to it or by correcting it, in the order in which they first did: once, or once for each member they had in the campaign as they did. So a `user_id` can be there twice, and so can a `name`, also both together: a client that shows the names leaves out such a repeat ([The look](look.md), The panel), and not a second user of the same name. It is worked out from the history ([Storage](storage.md), Reading a journal). What the notebook itself changed names nobody.
- **Its `name` follows the rule of a change's `made_by`** (A change, below): what the member that user had as they wrote is called now, an archived one too, or null when they had none. A client says something of its own for null, so that somebody is not left out unseen ([The look](look.md), The panel, has the words).

### Titles that match

`/api/campaigns/{campaign_id}/title_matches?typed=old+mi` gives the entities whose title matches what a user is typing, from every list, each whole as in the campaign's entities. It is for the sheet that adds an entity ([The look](look.md), The sheet) and for the popup of `@` in an entry's text (there, The popup after an @; [capture flow](../superpowers/specs/2026-12-20-capture-flow.md), sections 2 and 4). It is not the notebook's search, which also looks in summaries and entries and comes with [Finding it again](https://github.com/pvliesdonk/whatshisname/milestone/6).

- **The best come first**: the titles that start with what was typed, then those with a later word that starts with it, then the others that contain it. Of equally good ones the most recently changed comes first, as in every list. The rule is `best_matches_first` in `whatshisname.domain.matching`.
- **Case and accents make no difference**, by `fold` in `whatshisname.domain.text`. What `fold` does with some letters, such as the ø that it leaves apart from o, is [#43](https://github.com/pvliesdonk/whatshisname/issues/43)'s.
- **A word is a run of letters and digits.** What stands between words makes no difference either: "half elf" finds "The half-elf". What was typed may have several words, beside each other in the title, of which the last always counts as unfinished: "old mi" finds "The Old Mill", and "old" with a space after it, which a phone's keyboard adds by itself, still finds "Oldfield".
- **An apostrophe inside a word may be left out**, and may be a straight one, a curly one or another sign that keyboards give for it: "millers" and "miller's" both find "Miller's rest". What follows it also counts as a word, so "brien" finds "O'Brien" as well as "obrien" does.
- **A text without a letter or a digit is looked for as it is**, so "???" finds the entity that is called that.
- **A blank text matches nothing**, and so does one of accents alone, or none sent.
- **An answer has at most 20**, `MOST_MATCHES` in `whatshisname.api.title_matches`, and does not say whether there are more. Typing on narrows them.
- **`typed` has at most 200 characters** (Unicode code points), so that the address stays short; a longer one is a 422. A title itself has no longest length.
- **It says `Cache-Control: no-store`**, since what was typed is in the address, which a cache would keep. The other reads of a campaign say nothing about caches. The server's access log leaves it out; a proxy's may not ([threat model](threat-model.md), T25).
- **It is a `GET`**, since it changes nothing.

### Users to link

`/api/campaigns/{campaign_id}/users` gives the users whom someone can choose from when they link a user to a member (Linking a user, below; [#743](https://github.com/pvliesdonk/whatshisname/issues/743); decision [0021](../decisions/0021-users-found-by-name.md)). Whoever is part of the campaign may ask, and an admin who is not (Who may read and change a campaign, below). For a campaign still to be made, an admin has every user at an address of its own (What only an admin may do, below).

| Who asks | Gets the users who |
|---|---|
| A user who is part of the campaign | have a member in this campaign, archived or not; or are part of a campaign that the asker is part of, an archived one too; or are part of no campaign, those who were put out of their last one among them |
| An admin, part of the campaign or not | are anyone |

- **Each has `id`, `name`, `preferred_username` and `member`.** The `id` is what a link takes as `user_id`. The two names are the claims exactly as the login service gave them at the user's last login, each null when it gave none ([Storage](storage.md), The names of a user). `member` is the member the user has in this campaign, whole, archived or not, or null: a user with one cannot be linked to another. The user who asks is among them.
- **Nothing says that a user is part of another campaign.** That they are can follow all the same ([threat model](threat-model.md), T21).
- **A user without names is left out**, for an admin too, also when they have a member here: whoever has not logged in since the notebook keeps the names, until their next login, and whoever's login service gives neither. One without a `preferred_username` is there by `name`, and one without a `name` by `preferred_username`.
- **They come by name**, the `name` or else the `preferred_username`, without regard to capitals and accents (`fold` in `whatshisname.domain.text`). Of one name the `preferred_username` decides, and then who was added first.
- **`?preferred_username=` gives the one user who has exactly that name**, whoever they are, in the list or not, or an empty list when nobody has it. Capitals and the spaces around it make no difference, in what was typed and in what is kept; accents do. Of several users with the name it means the last to have logged in, and of two at the same moment the one added last. The rule is `find_user_by_preferred_username` in `whatshisname.storage.users`.
- **A blank `preferred_username` is a 422.**
- **The names have no part in the `position`**, since they are not in the history: a login can add a user's names or change them, and the position stays as it was. So a client asks again when it needs the list, and does not keep one by its position.
- **It says `Cache-Control: no-store`**, as the titles that match do: who was looked for is in the address (threat model, T25).

## The envelope

Every read of what the notebook records answers this:

```json
{ "position": "AAECAwQFBgcICQoLDA0ODwAAAAAAAAAB", "data": { "id": "…", "name": "The Salt Road", "…": "…" } }
```

`data` is one resource, or an array of them for a collection. A page of the history has a member beside these two (Pages, below), and so has the answer to a write that adds an entity or a text (An entity with its first entry and Adding text to a journal, below). `/api/health`, `/api/me` and `/api/version` have no envelope: the first and the last give nothing the notebook records, and who a user is does not change with the history.

### Positions

`position` says up to which change the answer is true. It is read in the same database transaction as the data, so a change made meanwhile is in both or in neither.

- **A client keeps it and hands it back, and reads nothing from it.** It is at most 100 letters, digits, `-` and `_`, so it needs no quoting in an address or as the id of a server-sent event. That one position differs from another says only that there was a change in between, somewhere in the notebook, or a new generation.
- **What is in it is the server's business**: the database's generation ([Storage](storage.md), The generation) and the number of the latest change, in whichever campaign's history or the notebook's own, 0 before the first. `position_text` in `whatshisname.api.reads` writes the 16 bytes of the one and the 8 of the other as base64url, 32 characters. It hides neither: whoever decodes it learns how many changes there have been, and a random value that opens nothing. The number counts the changes of every campaign, so it tells a user that something was written in campaigns they are not part of, and how much, but not what or by whom. The owner accepted that on 27 December 2026 ([#328](https://github.com/pvliesdonk/whatshisname/issues/328), Q27).
- **A correction takes one back**, as `based_on` (Changing: `based_on`, below), and so does the history, as `after` (The history, below).
- **A position can be unknown**: it is of another generation, after a restore or a stop that was not clean, or its number was never handed out ([Storage](storage.md), A correction that meets another). A correction is then refused for each field that differs, and the history answers 410: the client has to read afresh.
- **Any text of the described form, 1 to 100 of those characters, is taken for a position**, `Position` in `whatshisname.api.schemas`. `position_from_text` in `whatshisname.api.reads` is the one place that reads one back. A text that `position_text` never writes stands for nothing the server knows, so it is unknown too, and not a mistake in the request: a client cannot tell the two apart, and one that kept a position across a change of what is in it has to do the same as after a restore. Only a text of another form gives a 422.

## The history

`/api/campaigns/{campaign_id}/changes` gives the campaign's history ([ontology](ontology.md), Change and History; decision [0018](../decisions/0018-shape-of-a-change.md)), and `/api/campaigns/{campaign_id}/entities/{entity_id}/changes` the changes of it that touched one entity or an entry in its journal ([Storage](storage.md), The changes of an entity). The notebook's own history, which holds the first login of each user, has no address.

### A change

```json
{
  "position": "AAECAwQFBgcICQoLDA0ODwAAAAAAAAAH",
  "moment": "2026-12-23T20:14:07.312Z",
  "made_by": { "user_id": "…", "name": "Anna" },
  "things": [
    {
      "kind": "entity",
      "id": "…",
      "removed": false,
      "changed": ["title"],
      "value": { "list_id": "…", "title": "Aldric", "summary": "", "parent_id": null, "deleted": false }
    }
  ]
}
```

- **`position` is the change's own**: up to it, and with it, the history is as it was just after the change.
- **`made_by` is null when the notebook itself made the change**, such as the one by which a login links a member who waited for its user (Waiting for a user, below). Bringing a campaign back can link such members too, and that change has the user who brings it back. `name` is what the member that user had in the campaign just before the change is called now, an archived one too, or null when they had none there (the owner, 29 December 2026, [#727](https://github.com/pvliesdonk/whatshisname/issues/727)). So a rename shows on every change, and a change keeps its name when its user is unlinked or linked to another member later. It is the one part of a change that can differ between two readings.
- **A change without a member's name reads as an admin's.** Four cases follow from "just before":
  - The change that made a campaign has no name when an admin made it, also when they are its first member.
  - The change by which a user links themselves to a member has no name.
  - The change by which they unlink themselves has that member's.
  - A change that was let through before its user was unlinked, and arrives after that, has none.
- **`things` has every thing the change touched**, also in the history of one entity, where a change comes once however many of its things it touched. What else is there may be of another entity: an entry says of which by its `entity_id`. A text that added the entities it mentions is one change with all of them, which is in the history of each. The order is first by `kind`, in the order campaign, list, member, entity, session, entry, and then in the order the things were added.
- **`value` is the whole thing as the change left it**, with the names and forms the resources have. It has what is recorded and nothing worked out, which a later change would make untrue. The thing's `id` stands beside it, and its campaign is the one in the address.
- **A session has its `date`, its `title` (null for none) and its `place`** among the campaign's sessions of that date. Its number is worked out, so it is not here: a session added before it later would change it.
- **An entry has its `entity_id`, its `session_id` and its whole `text`.** Adding to an entry makes a version with all of it, what was there before included. The entities that it mentions stand in it by their `id` only, without their titles, which are worked out as the text is read. `entity_id` is null for an entry in the campaign's own journal, which no route writes yet.
- **`changed` names the members of `value` that differ from the version before**, all of them for a new thing. A thing that was `removed` has the `value` it had before, and so nothing in `changed`. An emptied entry is such a thing. When it is brought back, it is there with `removed` false and is held against what it had before: `changed` has `text`, or nothing when it got the same text back.
- **A client passes over a `kind` it does not know**: later parts of the notebook add kinds.
- **What a request to add something was recognised by is not shown** (Adding: `request_id`, below).

`Thing` in `whatshisname.api.schemas` is the one place that says what the history shows of each kind. A new kind is a model of its value and an entry there; `tests/api/test_history.py` fails for a versions table in a campaign, or a column of one, that has none.

### Pages

An answer has the envelope with a third member, `next`: a text to go on with, or null on the last page. A page has at most 50 changes, `CHANGES_ON_A_PAGE` in `whatshisname.api.changes`: several screens of a phone, which storage reads in a few milliseconds ([Storage](storage.md), Reading the history). There is no parameter for another number.

| Asked with | Gives |
|---|---|
| nothing | the latest changes, the newest first |
| `after=<position>` | what came after that position, the oldest first |
| `cursor=<next>` | the page after the one that gave it, in the same direction |

- **`cursor` goes alone.** It says itself which reading it goes on with, so with `after` beside it the request is refused with a 422 that names `after`.
- **No change comes twice and none is left out**, also when changes are made between two pages: a page goes on from the last change of the one before. Newest first, a change made meanwhile is not on a later page; oldest first, it comes at the end.
- **`after` takes the `position` of any read**, of the history or of something else, and of a change. Changes in another campaign, or in the notebook's own history, move the position of a read and are not among what came after it.
- **To follow the history**, a client asks for what came after the `position` of its last read. When that takes several pages, it goes on from the `position` of the last page, the one whose `next` is null: that of an earlier page is also later than changes it has not been given yet. After reading back, newest first, it is the other way around: it goes on from the `position` of the first page, since what was changed meanwhile is on none of the later ones.
- **An unknown position, or a cursor with one, is a 410**, [`position-unknown`](errors.md#position-unknown). So a reading that a restore interrupts starts again. A text of the described form that is no cursor is unknown too.

## A route that reads

```python
@lists_router.get("")
def read_lists(campaign_id: CampaignId, database: DatabaseDep) -> Answer[list[List]]:
    with read_notebook(database) as reading:
        existing_campaign(reading.connection, campaign_id)
        ...
        return answer(reading.position, lists)
```

- **`DatabaseDep`** (`whatshisname.api.reads`) gives the open database the application was made with, never a connection: FastAPI may run a dependency and its route on different threads ([reference](reference/python-sqlite-access.md), FastAPI: its tutorial and its threads), and a connection is one thread's at a time. In an application made without a database, as to export the description, the routes are there and fail when asked.
- **The route is a `def`**, so FastAPI runs it in a thread and the event loop never waits for the disk.
- **One `read_notebook` block** (`whatshisname.storage.reading`) holds everything the route reads: one database transaction, whose first read is the position.
- **A route in a campaign hangs on `campaign_router`** (`whatshisname.api.campaigns`), itself or in a router that one includes, as `lists_router` (`whatshisname.api.lists`), `entities_router` (`whatshisname.api.entities`), `changes_router` (`whatshisname.api.changes`), `entries_router` (`whatshisname.api.entries`), `title_matches_router` (`whatshisname.api.title_matches`) and `sessions_router` (`whatshisname.api.sessions`) are, or, when it is an admin's too, on `member_or_admin_router` beside it, as `members_router` (`whatshisname.api.members`) and `users_router` (`whatshisname.api.users`) and the correction of the campaign are. It takes `campaign_id` as `CampaignId`, from the address and nowhere else ([reference](reference/fastapi-shared-checks.md), A check that reads a path parameter). Either router has the check of who may ask (Who may read and change a campaign, below).

## Who may read and change a campaign

A user who is part of it: a member there, not archived, is linked to them ([ontology](ontology.md), Member). That is for reading and changing alike (decision [0020](../decisions/0020-campaigns-apart-admin-above.md)). An admin who is not part of it reads and changes its roster, renames it, archives it and brings it back, and gets nothing else in it (An admin and any campaign, below); what else being an admin gives is under What only an admin may do, below. The rule is in one place, `campaigns_of` in `whatshisname.storage.members`, which the list of campaigns and `request-id-reused` ask too. `require_member` in `whatshisname.api.campaigns` checks it: it is a dependency of `campaign_router`, so a route that hangs there has it without naming it.

- **It asks for every request, whatever its method.** So being let in or put out acts at the user's next request.
- **Whoever is not part of the campaign is answered as if it were not there**: the 404 "There is no such campaign" ([Errors](errors.md)), the same for a read and a change. Both cases take the same queries, so neither the answer nor its work says whether there is such a campaign.
- **A refused request is logged**, as a warning: the notebook's own identifier of the user, the method and the address without its query, which can hold what a user typed ([threat model](threat-model.md), T25). It is logged for a campaign there is not as well, since the check does not know the difference. The user's subject is not logged.
- **An archived member does not count**: archived means no longer in use. Whoever is part of the campaign, or an admin, archives a member and brings one back, links and unlinks their user, and has a member wait for one (Correcting a member, below). A member who waits lets nobody in until the user they wait for logs in. The owner approved the rule on 27 December 2026 ("Approved.", the [verdict](https://github.com/pvliesdonk/whatshisname/issues/328#issuecomment-8126468052) on #328; decision [0020](../decisions/0020-campaigns-apart-admin-above.md)).
- **It comes after the login and the check for a forged request, and before the rest.** Only a query parameter the description does not name, an identifier that is no UUID and a body that is no JSON are refused earlier: FastAPI reads the body before any dependency runs, whoever sent it ([reference](reference/fastapi-shared-checks.md), What an application-wide dependency covers). Whether the body fits is only looked at for a user who may ask.
- **The check and the write are two database transactions.** A member can be archived or unlinked between the two, so **a change that was let through just before its user was put out still arrives**. The owner accepted that on 27 December 2026 ([#328](https://github.com/pvliesdonk/whatshisname/issues/328), Q26): the change is in the history, and can be reversed. No write asks again whether its user is part of the campaign. Nor does its answer: whoever puts themselves out is told so.
- **A test asks every route as everyone it can be asked by** (`tests/api/test_who_may_ask.py`, [#682](https://github.com/pvliesdonk/whatshisname/issues/682)): someone who is not logged in, a user who is part of the campaign, one who is part of another campaign only, one whose member there is archived, an admin who is part of no campaign, and an admin whose member there is archived. Its table has the kinds of route there are (for anyone, for any user who is logged in, for whoever is part of the campaign, for them and for admins, for admins) and who may ask each. A route in a campaign is covered without being named, as one for whoever is part of it; one that is an admin's too is named there with the reason, and fails until it is, so none opens to an admin by mistake; one outside a campaign is named there with its kind and the reason, and a route of no kind the table knows fails. Whoever may not ask a route in the campaign has to get the same answer as for a campaign there is not, headers included.

### An admin and any campaign

An admin does to any campaign's roster, to its name and to its archiving what a member does to their own campaign's, at the same addresses ([model page](../superpowers/specs/2026-12-27-who-may-do-what.md), rules 9 and 10; [#731](https://github.com/pvliesdonk/whatshisname/issues/731)): they read the members, add one, correct one, get the users to link, and rename the campaign, archive it and bring it back (Correcting a campaign, below). So an admin can let in a group that nobody is part of any more, and can add themselves, which makes them part of the campaign like anyone.

- **These routes hang on `member_or_admin_router`** in `whatshisname.api.campaigns`, whose check is `require_member_or_admin`. Everything on `campaign_router` stays shut to an admin who is not part of the campaign, a route that is added there later too.
- **Everything else in the campaign answers them as it answers any other outsider**, with the 404: reading the campaign itself, its lists, its sessions, its entities and its history.
- **The number of the first session is the group's, and an admin does not learn it.** A correction of the campaign with `first_session_number` in it finds no such campaign: it is refused whole, with that 404, and logged, whatever else is in it, whether the number fits or not, and in an archived campaign too. The answer to a correction that is saved has null for `first_session_number`, and for `next_session_number`, which would say how often the group has played (a `CorrectedCampaign`). A refusal as [`changed-since`](errors.md#changed-since) names only fields that the correction has, so never the number. `require_member_or_admin` gives a route whether the user is part of the campaign, and one answer to that decides all of it (`tests/api/test_any_campaign.py`).
- **The `position` tells them nothing new**: it counts the changes of the whole notebook, and every read of an admin's own has it.
- **Whoever is neither part of the campaign nor an admin gets that 404 from these routes too**, and the request is logged in the same way. So does an admin who asks for a campaign that is not there.
- **An admin whose own member there is archived is an outsider like any other**, and is let through here as an admin. So they can bring themselves back.
- **In an archived campaign they change nothing either, but to bring it back** (An archived campaign, below).
- **What they change is in the campaign's history**, with their user and without a member's name (A change, above), unless they had a member there then.
- **An addition that is sent again is answered with the member**, as for anyone. Another request with its `request_id` is refused as [`request-id-reused`](errors.md#request-id-reused) with null in place of the member, since the admin is not part of the campaign; the campaign's members show whom the first one added.

### What the check is measured against

Three references say it: [what the published guidance asks](reference/access-control-guidance.md), which also lists where today's check departs from it, [what the login service, FastAPI and Python libraries offer](reference/authorization-mechanisms.md), and [what the documentation of comparable applications says](reference/membership-in-comparable-apps.md). The model of who may do what that follows from them and from the owner's answers on research issue [#328](https://github.com/pvliesdonk/whatshisname/issues/328) is on the [model page](../superpowers/specs/2026-12-27-who-may-do-what.md). The owner approved that page on 27 December 2026 (decision [0020](../decisions/0020-campaigns-apart-admin-above.md)). Of it, what this section says is built, and the setting that names the admins with the check for one (below); so is letting someone in, by adding them with their user, linking their user to a member who is there or having a member wait for them, and putting someone out, by unlinking or archiving their member (Adding a member and Correcting a member, below), for an admin in any campaign too; and so is that an admin renames, archives and brings back any campaign.

### An archived campaign

An archived campaign is kept and no longer in use ([ontology](ontology.md), Archived). **Whoever is part of it reads all of it as before, and every change in it is refused** with a 409, [`campaign-archived`](errors.md#campaign-archived), its roster and its lists included. Bringing it back is the one change let through (the owner, 29 December 2026, [#9, round 1](https://github.com/pvliesdonk/whatshisname/issues/9#issuecomment-8188221686), Q2; [#728](https://github.com/pvliesdonk/whatshisname/issues/728)).

- **The refusal is in one place**, `require_in_use` in `whatshisname.api.campaigns`, a dependency of both routers of a campaign, after the check of who asks. It looks at every method that may change something, so a route that hangs on either has it without naming it, and its description lists it ([Errors](errors.md), In the API's description).
- **Whoever is not part of the campaign gets the 404 as ever**, and does not learn that it is archived. An admin who changes its roster or its name gets the refusal, reads the roster as before, and can bring the campaign back.
- **The correction of the campaign is the one route it lets by**, since only the body says whether that brings the campaign back. `correct_campaign` in `whatshisname.storage.campaigns` decides it, in the database transaction of the write: `archived` false, and no other field beside `based_on`. Anything else is refused in the same way, `archived` true and a name the campaign already has included.
- **It comes before whether the body fits**, on every route but that one: a body of another shape gets `campaign-archived`. The correction of the campaign answers it with the 422. A body that is no JSON is a 422 on both, since FastAPI reads the body before any dependency runs.
- **A request that is sent again after the archiving is refused also when its first arrival was saved**: the refusal comes before the `request_id` is looked at. The correction that archived the campaign is refused in the same way when it is sent again, as after a lost answer. In both cases a client reads the campaign again to know.
- **The check and the write are two database transactions**, as for a user who was put out (above). So a change that was let through just before the campaign was archived still arrives. The correction of the campaign is the exception, being decided within its write.
- **The notebook itself changes nothing in it either**: a login links nobody there (Waiting for a user, below).
- **`tests/api/test_who_may_ask.py` tries every route in an archived campaign**: each change is refused to everyone it is for, each read is not, and nobody else can tell the campaign from one that is not there.

### What only an admin may do

Three routes are the admin's alone. `POST /api/campaigns` makes a campaign (Making a campaign, below), `GET /api/admin/campaigns` gives every campaign ([#731](https://github.com/pvliesdonk/whatshisname/issues/731)), and `GET /api/admin/users` gives every user of the notebook ([#743](https://github.com/pvliesdonk/whatshisname/issues/743); decision [0021](../decisions/0021-users-found-by-name.md)), to choose its first member's user from. The admin need not be part of any campaign. What an admin may do as well as a member is above (An admin and any campaign).

Of the list of campaigns:

- **Each campaign has `id`, `name` and `archived`, and two counts**, a `CampaignForAdmin`: `members`, how many members it has that are not archived, and `linked_members`, how many of those have a user. With no linked member nobody can open the campaign, which is what an admin has to be able to see. A member who waits for a user has none.
- **It has nothing else of a campaign**: not the number of its first session or of its next one, which would tell an admin that the group plays, nor its lists, nor who its members are, which the campaign's own roster says (An admin and any campaign, above).
- **It is apart from `/api/campaigns`**, which gives an admin the campaigns they are part of, as it gives anyone theirs. So a client opens only what it can read. The notebook's own shows this list on a screen for an admin, and from it a campaign's roster, the correction of its name and what archives it and brings it back ([The look](look.md), All campaigns, One campaign).

Of the list of users:

- **Each user has `id`, `name` and `preferred_username`**, a `UserWithName`: the same as among the users to link, without the `member`, since no campaign is asked about. Whom it leaves out, how it is sorted and what the `position` says of it are the same too (Users to link, above), and so nothing says who is part of a campaign.
- **It takes no `preferred_username`**: everyone who can be found by one is in the list. So the client looks for one there, and has the campaign's first member wait for a name that is not in it (`src/lib/users-to-link.svelte.ts`; [The look](look.md), Making a campaign). Someone who logged in with that name after the list was read is linked at once all the same (Waiting for a user, below).
- **It says nothing about caches**, as most reads do: nothing in the address says who was looked for.

A route that is the admin's hangs on `admin_router` in `whatshisname.api.admins`, whatever its address, and has the check, `require_admin`, and the description of its refusal without naming either ([#683](https://github.com/pvliesdonk/whatshisname/issues/683)).

- **Whoever is not an admin gets a 403 of the type `not-an-admin`** ([Errors](errors.md)), and not a 404, since the API's description shows that the route exists (answered on 29 December 2026, [#9, round 2](https://github.com/pvliesdonk/whatshisname/issues/9#issuecomment-8188697311), Q10). Someone who is not logged in gets the 401 of every route.
- **It asks for every request who the user is at the login service**, and compares that with the setting as the server read it at its start ([Login](login.md), Who is an admin).
- **A refused request is logged** as `require_member` logs its own: the notebook's own identifier of the user, the method and the address without its query, and not the subject.
- **The test that asks every route covers it**: a route of the admin's is named there as of that kind.

## A route that writes

```python
@entities_router.post("", status_code=201, responses={...})
def add_entity(campaign_id: CampaignId, new: EntityToAdd, request: Request, ...) -> AnswerToNewEntity:
    with saving():
        added = save_entity(
            database, NewEntity(...), user_id=request.user.user_id,
            request=sent_request(f"/campaigns/{campaign_id}/entities", new),
        )
    ...
```

- **It says what makes it safe** to meet another write and to arrive twice, in its body (decision [0016](../decisions/0016-writes-that-meet-and-repeat.md)): `request_id` when it adds something, `based_on` when it changes something, `follows` when it starts a session. One that does two of these has both.
- **Its body is a `RequestBody`** (`whatshisname.api.schemas`), which refuses a field it does not know; one that adds something is an `Addition`, which has the `request_id`, such as `EntityToAdd`, `TextToAdd`, `MemberToAdd`, `ListToAdd` and `CampaignToMake`, one that changes something a `Correction`, which has the `based_on`, such as `CampaignToCorrect`, `ListToCorrect`, `EntityToCorrect` and `EntryToCorrect`, and the one that starts a session `SessionToStart`. That one is also the `start` inside a text. A text for an entry is a `TextWithMentions`, each of whose `new_entities` is an `EntityToMention`. An `EntryToCorrect` is one, and so is a text for a session, a `TextForSession`: a `TextToAdd`, or the `first_entry` of an `EntityToAdd`.
- **The write is a function of `whatshisname.storage`**, with the user of the login session as the one who made the change. What the request names in the notebook, such as a list, a session or an entry, is looked at there, in the database transaction of the write.
- **It answers with the envelope and the resource as it now is**, read after the write in a database transaction of its own. The `position` can so be later than the write's own change, and is true of what is given. Making a campaign is the exception: it answers with the campaign as that change left it (Making a campaign, below).
- **`saving()`** (`whatshisname.api.writes`) answers 503 when SQLite says it cannot do the write now, or no connection comes free: mostly because another write held the database for longer than ten seconds, or its disk is full. The log gets the error, with the statement that failed and nothing of what was sent. Anything else that goes wrong is a 500. After either, and after no answer at all, the client can send the same request again.

### Adding: `request_id`

- **It is a random UUID the client makes for what is not saved yet**, a text, a member, a list or a campaign. It stays with that, also when the user edits it or the page is loaded again, and is replaced by a new one once the server has confirmed the save.
- **The first arrival of a request is answered with 201.** Every later one adds nothing and gets 200 with the resource as it is now, whatever became of the resource and its list, except for a text whose entry is gone (below) and for a campaign, which it gives as it was made (Making a campaign, below).
- **With another request it is refused**, as [`request-id-reused`](errors.md#request-id-reused), with the entity the first one added or wrote about, or whose entry it corrected, or with null in its place when the user is not part of that entity's campaign. That holds between the kinds of write as well: a value that added an entity cannot add a text or correct an entry, nor the other way round. What is shown is of the kind that the refused request is about, and otherwise null: a value that added a member or a list comes back with null for an entity, a text or an entry, and one that did any of those with null for a member or a list, as between these two. A campaign is a fourth kind: a value that made one comes back with null for anything else, also for a member or a list, though it added some with the campaign, and any other value with null for a campaign. The same entity with a first entry and without one are two requests too, and so are two that differ in the first entry only. With `new_entities` the entity shown is still the one that the text is about, or that was added with the text as its first entry. It counts per user: the same value from another user is another request.
- **Another request is one that says something else**: `sent_request` hashes the method, the address and the checked body, in one written form. Spaces between the fields, their order and the way an identifier is written make no difference; any change to a text does, a space at its end included. A field the client left out is left out of the hash too, so an optional field that is added to the API later changes no request that is still being repeated.
- **Only what was saved is remembered**, for good ([Storage](storage.md), A request that arrives twice). After a refusal or a 503 the same `request_id` is still free.
- **A repeat of a text whose entry was emptied since is refused**, as [`saved-and-removed`](errors.md#saved-and-removed): the text did arrive, and there is nothing to send again. Once the entry has text again, whoever wrote that, the repeat gets 200 like any other. This is for a text added to a journal, and for a correction with new entities (Correcting an entry, below). What an addition of an entity makes is the entity, which is still there when its first entry was emptied, so its repeat gets 200 with the entity as it is now.

### An entity and an archived list

An entity whose list is archived stays in it and is an entity like any other ([ontology](ontology.md), Archived), and nothing comes into that list (the owner, 29 December 2026, [#9, round 1](https://github.com/pvliesdonk/whatshisname/issues/9#issuecomment-8188221686), Q4, and [round 3](https://github.com/pvliesdonk/whatshisname/issues/9#issuecomment-8189304617), Q16; [#729](https://github.com/pvliesdonk/whatshisname/issues/729)). Correcting a list, below, archives one.

- **An addition to an archived list and a move into one are refused**, as [`list-archived`](errors.md#list-archived), with that list. So is every text that mentions a new entity for one: a text added to a journal, a first entry and a correction of an entry. Nothing of the request is saved then, and a `request_id` is still free.
- **It is looked at where a list the campaign does not have is**: before whether a field was changed since, and only once a request with a `request_id` turns out to be new. So a repeat of an addition that arrived before the list was archived gets its 200.
- **Only what comes into the list is refused.** An entity that is in it is read as before, also among the campaign's entities and the titles that match, and is corrected and written about. A correction may name the list the entity is in already, and so may a repeat of a move that arrived before the list was archived.
- **An entity can be moved out**, to a list in use.

### An entity with its first entry

`POST /api/campaigns/{campaign_id}/entities` takes a `first_entry` beside the entity's own fields: its `text`, the `new_entities` that this text mentions, and the session it is for, as either `session_id` or `start`. These four are as in a text for a journal (Adding text to a journal, below): which session they mean, what is refused, and that the text is stored as it was sent.

- **The entity, the entry, the session it starts and the new entities it mentions are one change, or none of them is saved.** An unknown or archived list, an unknown session, a blank text, a mention of an entity the campaign does not have, or a start that is refused leaves nothing behind, and the `request_id` is still free.
- **An entity without a first entry leaves `first_entry` out.** Null is a 422, as for `session_id` and `start`: there is one way to say that there is none. It gets no entry, and starts no session.
- **The answer has `session` and `session_started` beside `data`**, with the meaning they have for a text. Without a first entry `session` is null and `session_started` false, whatever was written about the entity since.
- **A repeat is recognised by its `request_id` before the list, the session or the start is looked at.** It adds nothing and starts nothing, also when others have started sessions or written in the entry since, and tells the same `session_started` as the first arrival.
- **In the history it is one change**, which has the entity, the entry, the session when it started one, and each new entity.

### Adding a member

`POST /api/campaigns/{campaign_id}/members` puts a member on the campaign's roster by their `name`. Whoever is part of the campaign may, and an admin ([Who may read and change a campaign](#who-may-read-and-change-a-campaign), above; [#727](https://github.com/pvliesdonk/whatshisname/issues/727)).

- **With a `user_id` the member is linked to that user**, who is part of the campaign from their next request on. It is the notebook's own identifier of a user who has logged in, the `id` that `/api/me` gives them. The users to link give it too (Users to link, above), and find anyone by their exact `preferred_username`. A link that cannot be made is refused (Linking a user, below).
- **With a `waits_for` in its place the member waits for that `preferred_username`**, or is linked at once when a user has it (Waiting for a user, below). Both in one request are a 422, with the place `["body"]`; the description says so with a `not`, and the client's generated type has both as optional and does not hold it.
- **Without a user both are left out**, and nobody gets into the campaign by it. Null for either is a 422, as for a `first_entry`.
- **A repeat is recognised by its `request_id` before the user is looked at**, so it is not refused for the member that its first arrival added. After a refusal the `request_id` is still free.
- **A name needs something besides spaces**, as a title does, and is otherwise stored and given as it was sent, with no longest length.
- **Two members may have the same name**, also when one of them is archived.
- **The answer is the member** as the campaign's members have them, 201 the first time and 200 for a repeat, also when they were renamed or archived since.

### Making a campaign

`POST /api/campaigns` makes a campaign, by its `name` and its `first_member` ([#730](https://github.com/pvliesdonk/whatshisname/issues/730); the owner, 29 December 2026, [#9, round 1](https://github.com/pvliesdonk/whatshisname/issues/9#issuecomment-8188221686), Q5). Only an admin may (What only an admin may do, above).

- **It starts with five lists**, the same for every campaign ([Storage](storage.md), A new campaign), a first session numbered 1, of which there is none yet, and one member.
- **`first_member` has a `name` and exactly one of `user_id` and `waits_for`**, as they are for a member who is added (Adding a member, above). Neither or both is a 422 with the place `["body", "first_member"]`, since a campaign whose one member has no user and waits for none is one that nobody can get into. The description says so by the number of its fields. With a name that no user has yet, the campaign is there and nobody can open it until whoever has the name logs in (Waiting for a user, below).
- **A `user_id` of nobody is refused** as [`no-such-user`](errors.md#no-such-user), and nothing is made. The other refusals of a link need another member in the campaign, and here there is none.
- **All of it is one change**, in the history of the new campaign.
- **The admin is part of it only when they are its first member, or when a member lets them in later, or they themselves.** Until then the campaign is not among their campaigns, and they get no more of it than any admin does: it is among all campaigns (What only an admin may do, above), and they read and change its roster, rename it, archive it and bring it back (An admin and any campaign, above). To anyone else who is not part of it the campaign is not there.
- **Another campaign may have the same name**, as when one is renamed.
- **The answer is the campaign as it was made**, 201 the first time and 200 for a repeat, with the `position` of the change that made it. A repeat does not say what became of it since: the admin who sends it need not be part of the campaign, and its `next_session_number` would tell them that the group plays.
- **Another request with its `request_id`** is refused as [`request-id-reused`](errors.md#request-id-reused), and shows the campaign as it is now to a user who is part of it, and null to anyone else, the admin who made it included.

### Adding a list

`POST /api/campaigns/{campaign_id}/lists` adds a list to the campaign, by its `name`, whether it has a checkbox, `has_checkbox`, and whether it nests its entities, `has_nesting` ([ontology](ontology.md), List). Whoever is part of the campaign may ([#729](https://github.com/pvliesdonk/whatshisname/issues/729)).

- **It stands last of the lists in use.** The archived ones come after those, and each goes one place on in the same change. The request names no place; one that does is a 422.
- **No two lists in use in a campaign have one name.** The second is refused as [`list-name-taken`](errors.md#list-name-taken), with the list that has the name. Capitals and the spaces around a name make no difference, and accents do: "loot" is taken by Loot. The name of an archived list is free, and so is one in another campaign.
- **A name needs something besides spaces**, as a title does, and is otherwise stored and given as it was sent, with no longest length. Since names are compared, one of only the control characters U+001C to U+001F is a 422 too, though the pattern in the description lets it through.
- **`has_checkbox` has to be sent**, as true or false; null, a text and a number are a 422.
- **`has_nesting` may be left out**, and the list then has it off, so that an app that was open before the server was upgraded can still add a list ([#941](https://github.com/pvliesdonk/whatshisname/issues/941)). When it is sent, it is true or false, as `has_checkbox`.
- **A repeat is recognised by its `request_id` before the name is looked at**, so it is not refused for the list that its first arrival added. After a refusal the `request_id` is still free.
- **The answer is the list** as the campaign's lists have it, 201 the first time and 200 for a repeat, whatever became of it since.

### Adding text to a journal

`POST /api/campaigns/{campaign_id}/entities/{entity_id}/journal/append` takes the new `text` alone, and the session it is for: either its `session_id`, or a `start` of it. The text goes after what the journal's entry for that session holds, as a paragraph of its own, or makes that entry; nothing that is there is overwritten ([Storage](storage.md), Adding text to an entry).

- **It is answered with the entity and its whole journal**, 201 the first time and 200 for a repeat, so a client has what others wrote meanwhile too.
- **Beside `data` it has `session`**, the session whose entry the text is in, as the campaign's sessions give it, **and `session_started`**, whether this request started that session. A client that sent a start learns from them where its text went, and whether someone else had started that session already: the status says only that the text was added. A repeat gets the same `session_started` as the first arrival, and the session as it is now. For a text that named its session, `session_started` is false.
- **With `session_id` the client names the session**, any one of the campaign's, and the server does not pick the latest. A session that is not in the campaign is a 404, with the `detail` "There is no such session in this campaign".
- **`start` has the `follows` and the `date` of a start by itself**, and means the same session (Starting a session: `follows`, below): the text starts the next one, goes into the one that was started since, or is refused with [`session-moved-on`](errors.md#session-moved-on).
- **A start does not put text in a session about which a new entry asks.** When the one session started since has reached its `asks_from` by the server's clock, the text is refused with `session-moved-on` too, and nothing is saved ([#637](https://github.com/pvliesdonk/whatshisname/issues/637)). The refusal has that session, so the client can ask the user, as for any other new entry. Their answer is then sent as the `session_id` of that session, which is never refused for its age, or as a start that follows it. A start by itself holds no text, and gives that session as before.
- **The session and the text are one change, or neither is saved.** A text that is refused, for whatever reason, leaves no session behind.
- **A repeat is recognised by its `request_id` before its start is looked at**, so it starts nothing and is not refused, also when others have started sessions since, or when the session it went into is one a new entry asks about by now.
- **Exactly one of `session_id` and `start` is sent.** Neither, both, or null for one of them is a 422. The description says so with a `oneOf`; the client's generated type has both as optional and does not hold it.
- **Blank text is refused** with [`invalid-request`](errors.md#invalid-request). What is blank is decided by `with_text_added` in `whatshisname.domain.entries`; the pattern in the description lets a text of only the control characters U+001C to U+001F through, which gets the same answer.
- **Anything else is stored as it was sent**, as a title is, and has no longest length.
- **A text may mention entities of its campaign**, as `@[e:<id>]` with the `id` as the API writes it (A journal, above), its own entity among them. A text that mentions one the campaign does not have is a 404, with the `detail` "The text mentions an entity that this campaign does not have". That holds for the text that is sent, not for what the entry holds already. The answer is the same whether another campaign has the entity or none does, and does not say which mention it is about. What is not exactly such a mention is no mistake but plain text.
- **A text may also mention an entity that is not there yet**, as `@[new:<key>]`. `new_entities` then has it, with that `key`, the `list_id` of its list and its `title`; it gets no summary. The key is the client's own, up to 64 letters, digits, `-` and `_`. It only ties the two together and is not kept: the saved text mentions the entity by its `id`, and the answer has that text, with the new entity among the `mentioned_entities`.
  - **The text, the new entities and the session it starts are one change, or none of them is saved.** A list the campaign does not have is a 404 with the `detail` "There is no such list in this campaign", and an archived one is refused as [`list-archived`](errors.md#list-archived).
  - **Each new entity is mentioned, and each such mention has its entity.** A text can mention one more than once. A key that only one of the two has, or that two entities have, is a 422, with the place of the object that has the text, `["body"]` or `["body", "first_entry"]`, and the `kind` `value_error`. The description says so in words only.
  - **A repeat adds none of them again**, like the text itself.
  - **An older text can hold `@[new:…]` as plain text**, from before `new_entities` were there, and keeps it when a text is added after it. A correction has to leave it out (Correcting an entry, below).
  - **In the lists** the new entities come in the reverse of the order in which they were sent, all above the entity that the text is about, also when that one is new as well (Resources, above: of entities that one change touched last, the one added last comes first).
- **The campaign's own journal has no such route**: it comes with [Finding it again](https://github.com/pvliesdonk/whatshisname/milestone/6).

### Changing: `based_on`

- **It is the `position` of the read the user started from**, or of the answer to their last save. Without it the request is refused.
- **Only the fields to change are sent.** One that is left out stays as it is. Of an entity only `parent_id` can be null: a title is never empty, a summary is emptied with an empty text, and every entity is in a list. A correction of an entity that names no field asks for nothing, and gets 200 like any other that leaves nothing to change; one of a campaign, of a list or of a member has to name one (Correcting a campaign, Correcting a list, Correcting a member, below).
- **It is refused per field**, as [`changed-since`](errors.md#changed-since), when a field it would make different was changed after `based_on`, one that was changed and changed back included. Two people who correct the title and the summary of one entity do not meet, nor does either meet someone who moves it or puts it below another. Those two meet each other, since a move changes the parent as well. Nothing of a refused correction is saved. What counts, and in what order, is in [Storage](storage.md), A correction that meets another.
- **A field that already has the value sent is no conflict** and changes nothing. So a correction whose answer was lost can be sent again: it gets 200 with the entity as it now is, and no second change is recorded.
- **With an unknown position every field that differs is refused**, with a 409 like any other: the server cannot tell what the user had seen.
- **`list_id` moves an entity to another list of its campaign.** It is a field like the others: a move that meets another is refused with the list the entity is in now, and with a title in the same request both are saved or neither. A list the campaign does not have is a 404 with the `detail` "There is no such list in this campaign", as when an entity is added, also when a field of the request would be refused as well. An archived one is refused at the same moment, as [`list-archived`](errors.md#list-archived) (An entity and an archived list, above). The entity keeps its `id`, its journal and its latest session, and in the history the move is a change of `list_id`, and of `parent_id` when it had a parent.
  - **Everything below the entity goes along**, to any depth, and what was below what stays so ([#939](https://github.com/pvliesdonk/whatshisname/issues/939); [ontology](ontology.md), Entity), whatever the nesting of either list. It is one change, saved whole or not at all, and the history shows each entity that it touched. The answer has the moved entity alone: a client finds the others by reading the entities again.
  - **The moved entity has no parent in its new list**, so a move is a change of `parent_id` too, which the request does not name. It is refused when someone else put the entity below another since, or took it out, and `data` then has the `parent_id` of now, null for none. With an unknown position it is there as well, null too.
  - **What became of the others since refuses nothing** (proposal of #939). An entity that someone put below it meanwhile goes along, one that was taken out from below it stays, and one that goes along keeps a title that was corrected since.
  - **A move to the list that the entity is in already changes nothing**, like any other field that has the value sent, so it leaves the entity below its parent, also when it came into that list along with its parent.
- **`parent_id` puts an entity below another, and null takes it out again** (#938). It is a field like the others too: one that someone else changed since is refused with the parent the entity has now, which is null when it was taken out meanwhile. What is below the entity stays below it, and in the history the change is one of `parent_id`.
  - **A parent is in the same list, and no entity is below itself**, to any depth ([ontology](ontology.md), Entity). A parent in another list, and one that is the entity itself or anywhere below it, are refused as [`not-possible`](errors.md#not-possible), whose `rule` says which of the two it is. Two users who put two entities below each other at the same moment get one refusal and no cycle.
  - **One that the campaign does not have is a 404** with the `detail` "The entity to put this one below is not in this campaign", which does not say whether another campaign has it. Like a list that is not there, all of these are refused also when a field of the request was changed since.
  - **It goes the same way in an archived list**, in which an entity is corrected like any other (An entity and an archived list, above).
  - **A request that names both `list_id` and `parent_id` is a 422** with the place `["body"]`, whatever they say, since an entity that moves has no parent in its new list. The description says so too.
- **Done and deleting are not corrected here yet**; a request that names one is a 422.

### Correcting a campaign

`PATCH /api/campaigns/{campaign_id}` takes `based_on` and at least one of `name`, `first_session_number` and `archived`, for which everything under Changing: `based_on`, above, holds. Whoever is part of the campaign may correct it ([#728](https://github.com/pvliesdonk/whatshisname/issues/728)), and an admin who is not may correct all but `first_session_number` (An admin and any campaign, above; [#731](https://github.com/pvliesdonk/whatshisname/issues/731)).

- **It is answered with the campaign** as a read of it is, with 200; to an admin who is not part of it, with null for both numbers.
- **A correction with none of the three is a 422**, with the place `["body"]`, said by `minProperties` as for a member (Correcting a member, below). Null for any of them is a 422 too, and so is an `archived` that is not true or false.
- **A `name` needs something besides spaces** and is otherwise anything, stored exactly as it was sent, as a title is. Two campaigns may have one name, and no answer says that another campaign has it.
- **`first_session_number` is a whole number from 0 to 1,000,000.** A group can so begin with a session 0. A text, `true` and half a number are a 422, and so is a number outside those bounds. The highest is more than any group needs, and keeps the number of every session far below 2^53, above which a client in JavaScript reads another number than was sent.
- **It moves the number of every session at once**, wherever one is given: the sessions, the campaign's `next_session_number`, an entity's `latest_session_number` and the entries of a journal. Nothing is written of a session, since its number is worked out as it is read, so a client that has read sessions before has their old numbers until it reads them again. In the history it is a change of the campaign alone.
- **`archived` true archives the campaign**, alone or with another field in one change. From then on every change in it is refused (An archived campaign, above). Whoever is part of it stays so, and `/api/campaigns` goes on giving it.
- **`archived` false brings it back, and goes alone.** With another field beside it, it is refused as `campaign-archived` while the campaign is archived. Based on a read from before the archiving, it is refused as `changed-since`, like any other field. In a campaign that is in use it changes nothing, and links nobody.
- **Bringing it back links who waits**, in the same change: each member who waits for a name that a user has by then (Waiting for a user, below).

### Correcting a list

`PATCH /api/campaigns/{campaign_id}/lists/{list_id}` takes `based_on` and at least one of `name`, `place`, `has_checkbox`, `has_nesting` and `archived`, for which everything under Changing: `based_on`, above, holds. Whoever is part of the campaign may correct any list of it ([#729](https://github.com/pvliesdonk/whatshisname/issues/729)).

- **It is answered with the list** as the campaign's lists have it, with 200.
- **A correction with none of the five is a 422**, with the place `["body"]`, said by `minProperties` as for a member (Correcting a member, below). Null for any of them is a 422 too, and so is a `has_checkbox`, a `has_nesting` or an `archived` that is not true or false.
- **A `name` is as for an addition**, and is refused in the same way, as [`list-name-taken`](errors.md#list-name-taken), when another list in use has it (Adding a list, above). The list's own name is no obstacle, so its capitals and the spaces around it can be corrected.
- **[`changed-since`](errors.md#changed-since) goes first**: when someone changed a field to correct and the new name is taken too, the answer says only the former. After it come a `place` that the list cannot have, `last-list-in-use` and the name, in that order.
- **`place` moves the list to that place**, counted from 1 among the lists in use, and the lists between move along in the same change. All of the campaign's lists then have places from 1 without a gap, the archived ones after those in use. With a new name beside it both are saved or neither, and the history tells each list that got another place.
- **A place that no list in use can have is a 422**, with the place `["body", "place"]` and the `kind` `value_error`, and so is any place but its own for an archived list. The description says that in words only, since it depends on how many lists are in use. A text, `true`, half a number and one below 1 are a 422 by their form.
- **Two moves can meet**, since moving one list changes the place of others:
  - **When the list to move has shifted since the user read it**, the answer is `changed-since`, with its place now. When it has shifted to the very place asked for, there is nothing left to change, and the answer is 200.
  - **When there are fewer lists in use since**, because another was archived, the place asked for can be gone. For a list that did not shift itself that is the 422 above, and not `changed-since`. A client reads the lists again after a 422 for a place, and shows its user the places there are.
  - **When only other lists have shifted**, the move is saved, and the list stands at the place that was asked for. The lists around it can then be others than the user saw there, so a client reads the lists again after a move.
- **`archived` true archives the list.** Its entities stay in it, and nothing is added to it or moved into it (An entity and an archived list, above). It goes right after the lists in use, before those archived earlier, so it goes without a `place`: one beside it is a 422 with the place `["body"]`, which the description says with a `not`. A name beside it may be one that a list in use has.
- **A campaign keeps at least one list in use**, so archiving the last one is refused, as [`last-list-in-use`](errors.md#last-list-in-use) (the owner, 29 December 2026, [#9, round 1](https://github.com/pvliesdonk/whatshisname/issues/9#issuecomment-8188221686), Q4).
- **`archived` false brings it back**, last of the lists in use, or at the `place` beside it, from 1 to one more than are in use. Its name is compared then, the one in the correction or else the one it has, and refused as [`list-name-taken`](errors.md#list-name-taken) when a list in use got it meanwhile; a new `name` can go with it. A `place` is a field like the others: when the list shifted among the archived ones since the user read it, because a list was added or brought back, the answer is `changed-since`. Without a `place` it is not.
- **Archiving, bringing back and a move can arrive twice** and get 200 the second time, as every correction does. So does a move to the last place when the list was archived in between, since it then keeps that place.
- **An archived list is corrected like any other**, but for its place, and may get a name that a list in use has: only the names of lists in use have to differ.
- **`has_checkbox` changes the list alone.** No entity in it is written, so what is recorded of them stays when the checkbox goes, and is there when it comes back ([ontology](ontology.md), Done). Whether an entity is done is not recorded yet.
- **`has_nesting` changes the list alone too.** It says whether a client shows which of the list's entities is below which, and a parent that is recorded stays while it is off. Nothing else that the server does depends on it yet.
- **A list the campaign does not have is a 404** with the `detail` "There is no such list in this campaign", the same for one of another campaign.

### Correcting an entry

`PATCH /api/campaigns/{campaign_id}/entries/{entry_id}` takes `based_on` and `text`, the whole text the entry has from now on. The entry can be of any session, and any member may correct it, whoever wrote it. It has one field to correct, for which everything above holds; the rest is in [Storage](storage.md), Correcting an entry.

- **It is answered with the entity and its whole journal**, as adding text is, with 200.
- **Blank text empties the entry**: the journal no longer has it, its session no longer counts for the entity's latest one, and its versions stay in the history. What is blank is the same as for an addition. Any other text is stored as it was sent, and has no longest length.
- **`text` has to be sent.** Leaving it out is a 422 and so is null, so that nobody empties an entry by mistake.
- **An emptied entry is still at its address**, with an empty text. Emptying it again is answered with 200 and changes nothing, and a text brings it back with its `id`.
- **A refusal has the `text` as it is now**, an empty one for an entry that was emptied since, and the `mentioned_entities` of that text. Someone's addition to the entry counts as a change too.
- **What the whole text mentions has to be in the campaign**, as for an addition, or the correction is a 404 with the same `detail`, also when the text was changed since. That holds for a mention that stood in the text before too. Sending the text that the entry already has changes nothing, so it is not looked at.
- **A correction can add the entities that its text mentions for the first time**, with `@[new:<key>]` and `new_entities` as for an addition (Adding text to a journal, above).
  - **It then has a `request_id` beside its `based_on`** ([API design](../superpowers/specs/2026-12-23-api-design.md), section 4: "A corrected entry that also creates an entity from a mention has `based_on` and `request_id`"). The entry gets other tokens than the ones sent, so a repeat cannot be told by its text. Any other correction has neither of the two, and no empty `new_entities` either. One without the other is a 422, and the description says so with a `dependentRequired`; the client's generated type has both as optional and does not hold it.
  - **All of it is one change, or nothing is saved.** A correction that is refused, with `changed-since` too, leaves no new entity, and its `request_id` is still free.
  - **A repeat is recognised before anything else is looked at**, so it is not refused for what was changed since. It adds nothing and gets the entity as it is now, with its journal. When the entry was emptied since and is still gone, it gets [`saved-and-removed`](errors.md#saved-and-removed). The first arrival is answered with 200 as well.
  - **The text and `new_entities` have to name the same**, as for an addition. So a text that empties the entry has no `new_entities`, and `@[new:…]` that an older text holds as plain text has to go from it before the entry can be corrected. That is a 422 also for the text that the entry already has, since the request is refused before the entry is looked at.
- **An entry the campaign never had is a 404**, and so is one in the campaign's own journal, which comes with [Finding it again](https://github.com/pvliesdonk/whatshisname/milestone/6).
- **Which session an entry is for cannot be corrected** ([ontology](ontology.md), Entry); a request that names one is a 422.

### Correcting a member

`PATCH /api/campaigns/{campaign_id}/members/{member_id}` takes `based_on` and at least one of `name`, `user_id`, `waits_for` and `archived`, for which everything under Changing: `based_on`, above, holds. Whoever is part of the campaign may correct any member of it, themselves included, and so may an admin (An admin and any campaign, above; [#727](https://github.com/pvliesdonk/whatshisname/issues/727)).

- **It is answered with the member** as the campaign's members have them, with 200.
- **A correction with none of the four is a 422**, with the place `["body"]`. The description says so with `minProperties`; the client's generated type has each as optional and does not hold it. Null for a `name` or for `archived` is a 422 too, and so is an `archived` that is not true or false.
- **A `name` is as for an addition**, and shows everywhere at once, also at what the member's user wrote before (A journal, above).
- **`user_id` links the member to that user, and null unlinks the user they have** (Linking a user, below). A user is out of the campaign from their next request on when they are unlinked, and what they wrote keeps the member's name (A change, above).
- **`waits_for` has the member wait for that `preferred_username`**, or links them to the user who has it, and null has them wait for nobody (Waiting for a user, below). With a `user_id` beside it, at most one of the two is not null, or the correction is a 422.
- **`archived` true puts the member's user out from their next request on**, and false lets them in again. The member stays on the roster, with their name and their user, and what the user wrote stays as it was.
- **A user can put themselves out**, by archiving their member or unlinking themselves. That request is answered like any other, with the member, and the next one as for a campaign there is not, so they cannot bring themselves back unless they are an admin.
- **The last member with a user can be archived or unlinked too**, by that user. Nobody is then part of the campaign, and an admin lets someone in again, by bringing the member back, linking their user or adding another (An admin and any campaign, above). In a notebook without an admin nobody can, until the operator names one ([Login](login.md), Who is an admin).
- **An archived member is corrected like any other**, renamed too, without being brought back.
- **A member the campaign does not have is a 404** with the `detail` "There is no such member in this campaign", the same for one of another campaign.

### Linking a user

An addition and a correction of a member link a user in the same way: `checked_link` in `whatshisname.storage.members` checks it in the database transaction of the write, for both. It is one change with the rest of the request, or nothing is saved. A link is refused, in this order:

| Refused | When |
|---|---|
| 404, [`no-such-user`](errors.md#no-such-user) | The notebook has no user with that identifier |
| 409, [`user-has-a-member`](errors.md#user-has-a-member) | The user has a member in the campaign already, archived or not. The refusal has that member |
| 409, [`member-is-linked`](errors.md#member-is-linked) | The member is linked to another user, who has to be unlinked first |

- **That the user has a member is said before that the member is linked**: to unlink someone first would put them out for nothing.
- **`changed-since` goes before all three**: when someone else changed the member's user since `based_on`, the user has not seen whom the link would replace. A list to move an entity to is looked at before it (Changing: `based_on`, above).
- **Linking the user whom the member has already changes nothing** and is no refusal, like any field that has the value sent.
- **Linking a member who waits takes the name away**, also when the user is another than the one they waited for. Unlinking does not bring it back: the member then has no user and waits for nobody.
- **An archived member can be linked**, which lets nobody in until the member is brought back.
- **To give a user another member**, unlink them from the one and then link them to the other: two requests, and they are out in between.

### Waiting for a user

Someone who has never logged in is no user yet, so nobody can be linked to them. A member can wait for them by their `preferred_username`, in `waits_for` ([#745](https://github.com/pvliesdonk/whatshisname/issues/745); decision [0021](../decisions/0021-users-found-by-name.md)). `find_link` and `checked_link` in `whatshisname.storage.members` decide it in the database transaction of the write, for an addition and a correction alike. The first user who then logs in with that name is linked to the member, at that login. The client asks for it by a correction, in the sheet of a member on the roster ([The look](look.md), Waiting for a username), and by an addition, in the sheet that adds one (there, Adding a member).

- **When a user has the name already, the member is linked to them at once**, whether or not they are in the list of users to link, and the answer has their `user_id` and a `waits_for` of null. Whose name it is is told as for `?preferred_username=` (Users to link, above). It is a link like any other, with its refusals.
- **When nobody has it, the member waits.** The name is kept and given as it was typed, capitals included, but without the spaces around it: they make no difference to whose it is, and nobody can see them.
- **A blank name is a 422.** The pattern in the description lets a name of only the control characters U+001C to U+001F through, which gets the same answer, here and in `?preferred_username=` (Users to link, above).
- **Two members of one campaign do not wait for the same name**, with capitals and the spaces around it left aside: the second is refused with a 409, [`username-waited-for`](errors.md#username-waited-for), which has the member who waits, archived or not. In two campaigns it can be waited for at once.
- **A member who is linked does not wait**, and is refused with [`member-is-linked`](errors.md#member-is-linked), unless the same correction unlinks them: `user_id` null with a `waits_for` is one change. When a user has the name, that change puts them in the other's place. That another member has the user, or waits for the name, is said before that the member is linked, as for a link.
- **A link and a name take each other's place, so a correction of one can change both**, and `changed-since` then looks at both. Someone who read a member without a user, and links one after someone else had the member wait, is refused with the `waits_for` they have not seen. Someone who read a member who waits, and sends another name after a user was linked, is refused with that `user_id`, and so is someone who unlinks. So nobody is unlinked and no name taken away unseen.
- **A `user_id` of null with the name of the user whom the member has leaves them as they are**, and is no refusal: a name that a user has means that user, so the correction asks for the link that is there.
- **A login links the member**, of a user the notebook knew already as well as of a new one, in every campaign where one waits for the name. The user is part of those campaigns from their first request on, but for one where the member is archived, which lets nobody in until the member is brought back ([Login](login.md), The user behind a login). In each it is one change, which the notebook itself makes. A name that changes at the login service later changes no link.
- **A login passes over a campaign where the user has a member already**, archived or not, and the one who waits goes on waiting. So linking a user by their `user_id` is allowed while another member waits for their name, and the linked one wins. When that one is unlinked, the one who waits is linked at the user's next login and not at the unlinking.
- **A login passes over an archived campaign too**, looked at within its change. Bringing the campaign back links them: each member who waits for a name that a user has by then, archived or not, so that nobody has to log in again for it. It passes over whose user has a member there already, as a login does, and is not refused for it.
- **Whoever is linked by a login can be unlinked by anyone who is part of the campaign, and by an admin**, like any other user, and the member then waits for nobody (Linking a user, above).
- **Taking the name away after a user was linked changes nothing and is no refusal**: the name is gone already. The answer has the `user_id`, so a client can show that someone is in after all, and the user can unlink them. The client does so.
- **Whoever may link a user may do this too, and it is seen**: the members have `waits_for`, and so has the history, which says who had a member wait, for which name, and who took it away. That the member was linked by waiting is seen by the `changed` of the member, which has `user_id` and `waits_for`. When a login did it, the change is the notebook's own and `made_by` is null. When it came with bringing the campaign back, `made_by` is the user who did that, and the campaign is among the change's `things` with `archived` in its `changed`. The history keeps the name for good.

### Starting a session: `follows`

`POST /api/campaigns/{campaign_id}/sessions/start` takes `follows`, the `id` of the latest session the client knows, or null when it knows of none, and `date`, the date on the phone that starts it. Which session a start means, and the date a new one gets, is in [Storage](storage.md), Starting a session.

| The start | Is answered with |
|---|---|
| makes the next session | 201 |
| means a session that is there already, such as one another phone started a moment before | 200; no change is recorded |
| can mean several, follows a session the campaign does not have, or came with a text and means a session about which a new entry asks | 409, [`session-moved-on`](errors.md#session-moved-on), with the latest session, or null when there is none |

- **The 201 and the 200 give the session as the campaign's sessions do**, with its number, its date and `asks_from`. Only the status tells whether it was there already. It can be long over, since a start says nothing of how long ago the client read: `date` and `asks_from` show that.
- **The session given is the one the start means**, also when another was started after it before the answer was read. Its `asks_from` is then null, as on every session but the latest.
- **It carries no `request_id`**: a start that arrives twice finds the session it made the first time. When yet another session was started in between, it is refused, and nothing is lost, since it holds no text.
- **`follows` has to be sent, also as null.** A client that left it out by mistake would otherwise ask for the campaign's first session.
- **A date is a text such as `2026-12-23`**, `CalendarDate` in `whatshisname.api.schemas`. A number, or a moment, is refused with a 422, where Pydantic by itself would take one for a date ([reference](reference/api-description-tests.md), What it found, and what it reported wrongly).
- **The server does not judge the date**: it has no "today" to hold it against ([capture flow](../superpowers/specs/2026-12-20-capture-flow.md), section 3). A phone with a wrong clock gives a wrong one. When that lies ahead, every session started before that day gets the same date. No route corrects a session or takes one back yet.
- **A session gets no title here**, and nothing gives it one yet.
- **Text can carry a start** in place of its session, also the text of an entity's first entry (Adding text to a journal and An entity with its first entry, above).
- **The front page starts one** from its session sheet ([The look](look.md), The session sheet).

## What holds the conventions

Tests go over every route, and each has a second test that shows it finds a departure:

- `tests/api/test_conventions.py`: every name is `snake_case`; every read has the envelope, or is listed there with a reason; every route that may change something says in its body what makes it safe, and has a `request_id` when it answers 201, or is listed there with a reason, as starting a session is, whose repeat `follows` tells; no body takes a field the description does not name; and only `/api/me` has a subject or an issuer in an answer, errors included.
- `tests/api/test_route_errors.py`: every error is the one described, and a query parameter the description does not name is refused ([Errors](errors.md)).
- `tests/api/test_who_may_ask.py`: every route answers those who may ask it, and nobody else, and every route in an archived campaign refuses a change and not a read (Who may read and change a campaign and An archived campaign, above).
- `tests/api/test_app.py`: every route is under `/api`.
- `tests/api/test_generated_requests.py`: every answer is one the description has, to requests that Schemathesis makes up from the description ([Testing](testing.md), Tests generated from the API's description). The second tests here are of its two own checks: that the status is listed, and that enough requests succeed.

`tests/storage/test_reading.py` makes a change in the middle of a read; `tests/api/test_reads.py` holds the form of a position.
