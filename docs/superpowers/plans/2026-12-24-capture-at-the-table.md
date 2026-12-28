# Capture at the table: plan

Status: agent-authored, 24 December 2026. Milestone [Capture at the table](https://github.com/pvliesdonk/whatshisname/milestone/3): its sixteen `ready` issues, [#502](https://github.com/pvliesdonk/whatshisname/issues/502) to [#517](https://github.com/pvliesdonk/whatshisname/issues/517), as one stack (the `stacking-prs` skill). What each issue asks for and what the owner decided stands on the issue; how it works, in the [capture flow](../specs/2026-12-20-capture-flow.md) (section 12 wins over the rest), the [API design](../specs/2026-12-23-api-design.md), the [storage design](../specs/2026-12-22-storage-design.md) and the [model page](../specs/2026-12-19-domain-model.md). This page only divides the work.

- **The order** follows GitHub's issue dependencies. Where they leave a choice, what the API gains stands directly below the screen that uses it, so that a shape the screen proves wrong is near.
- **[#518](https://github.com/pvliesdonk/whatshisname/issues/518) is not here**: the owner times capture against paper. It waits for #508, so it can be done once the stack is merged up to section 25b.
- **Sizes** are an estimate against the `shipping-prs` skill's limits. A section that turns out bigger is split before it is coded, and this page changes with it.
- **One subagent builds each pull request** and answers its hosted review. The next one starts when it is settled.
- **A section is marked done in the pull request above it**, since a commit on a settled branch would restack everything above.
- **Every section ends with the same task**: pass the gates in `AGENTS.md`, run the `self-reviewing` skill against the pull request's base, fix or justify every finding, push, open the pull request as a draft on its base, add it to the stack, and take it through the `shipping-prs` skill, steps 5 and 6, until it is settled.
- **Each section's base** is the branch of the section above it on this page; the first one's is `main`.

What holds for every section:

- **The server works out what is worked out** (API design, section 10), and the client shows it. A moment is served, never a yes or no that the clock changes: the shapes `entrySession` and `askSession` of `client/src/lib/view/types.ts` came before that design and go.
- **The screens take the API's generated types.** What `types.ts` has in place of the API's own shapes goes as each screen is connected.
- **The sample page** at `#/sample` stays while a later section still needs it, and goes in section 37b.
- **What is typed is never replaced** by something read from the server.
- **The drawings** are on the [canvas](https://claude.ai/artifact/6DyRJLtqfHg4S7BriUrD82), read again before a screen is built from one.

## The notebook opens on the campaign (#502)

### 1. feat(api): give the entities most recently changed first

Branch `feat/502-entity-order`. Refs #502. Done: [#520](https://github.com/pvliesdonk/whatshisname/pull/520).

The order the owner chose, as a rule of the server's domain. What counts as a change of an entity is worked out from the history, so that a later section adds its entries.

- **For later sections:** the rule is `most_recently_changed_first` in `whatshisname.domain.order`, which takes the number of each entity's last change. `find_entities` in storage works that number out, since section 15c from the versions of the entity and of the entries in its journal.
- **Of entities last touched by one change**, such as those of sections 18 and 33, the one added last comes first.

### 2. refactor(client): give the screens the API's shapes

Branch `refactor/502-api-shapes`. Refs #502. Done: [#521](https://github.com/pvliesdonk/whatshisname/pull/521).

The main screen, the list and the panel's title and summary take the generated types; the sample is brought into those shapes. No behaviour changes.

- **For later sections:** `List` and `Entity` come from `client/src/lib/api/client.ts`. `MainScreen` takes the lists and all entities, and filters each list's rows itself, by `list_id`.
- **Leaving archived lists out** is section 3's: `CampaignReader` does it once, before the lists reach the main screen and the sheet. `MainScreen` shows every list it is given, and an entity in a list it is not given has no row.
- **An entity's latest session is an optional input beside it** (`latestSessions`, by the entity's id), until section 19b shows the one the API gives since section 15b. The panel takes the journal's entries beside the entity too.

### 3. feat(client): open the notebook on the campaign

Branch `feat/502-open-campaign`. Refs #502. Done: [#524](https://github.com/pvliesdonk/whatshisname/pull/524).

The start page shows the campaign's lists and entities in place of the example coins, keeps the menu, and says when the campaign cannot be read, with a way to try again.

- **For later sections:** `CampaignReader` (`client/src/lib/campaign.svelte.ts`) holds what was read. `read()` reads everything again and keeps the old content until the new is there, or if it fails; the page then shows nothing of that failure, which section 5 decides. Of reads that overlap, the one asked for last counts.
- **Positions:** the lists and the entities each keep the `position` of their own read, for `based_on`.
- **`href` and `onadd` of `MainScreen` are optional:** without them a row is text and there is no ＋. Section 4 gives `href` and can make it required again; section 7 needs the screen without ＋.
- **On a tablet** the list takes the whole width until section 4 puts the panel beside it.
- **Browser tests:** `client/e2e/campaign.ts` gives the real campaign and its lists, and answers the read of the entities with a test's own. The tests' user is a member since section 8a, and every test shares one database, so an entity a test really adds shows in the others: look for it by a title of its own. For Vitest, `client/tests/support/campaign.ts` stands in for the server.

### 4. feat(client): open an entity from its row

Branch `feat/502-entity-panel`. Refs #502. Done: [#525](https://github.com/pvliesdonk/whatshisname/pull/525).

The panel over the list on a phone and beside it on a tablet, with an address of its own. No journal, and no control that does nothing.

- **For later sections:** `MainAndPanel` (`client/src/lib/view/`) lays out the main screen and the panel, finds the entity the address names, and holds Back, the history and the document's title. The front page and the sample share it.
- **The address** is `#/<an entity's id>`, `resolve('/[[entity]]', { entity })`. A route added later with a name of its own goes before it.
- **`EntityPanel` offers what it is given:** the journal with `entries` (section 19), the bar with `onanswer` and a session or a question (20; since section 37c with `text`, `session`, `asks`, `onanswer` and `onsave` together), Edit with `onedit` (26), More with `onmore` (29), Correct with `oncorrect` (31), which is not told the entry yet.
- **For section 5:** the open panel follows new content in place, with its focus. When the entity itself is gone, or its list, the panel closes and the page says "There is no entity to show at this address."; focus is then nowhere.
- **`href` of `MainScreen` is always given now**, so it can be required again, and `EntityList`'s row without a link can go.
- **The pane says "to see its journal"**, the owner's words, which come true in section 19.
- **The page has the window's height from the layout**, under what that says of an ended login.

### 5. feat(client): read the campaign again when the user returns

Branch `feat/502-read-again`. Closes #502 and #369. Done: [#526](https://github.com/pvliesdonk/whatshisname/pull/526).

On returning to the notebook and on opening an entity. When the list in view is gone, the first list shows and the row follows its tab ([#369](https://github.com/pvliesdonk/whatshisname/issues/369)).

- **For later sections:** `read()` in the front page is the one way to read the campaign again; call it after each save. It does nothing once the login has ended.
- **Content changes in place:** the open panel stays the same element while its entity is there, so what is typed in it stays. It closes when a read finds the entity or its list gone, and takes a field's text with it: sections 20 and 23 to 26 meet that. Nothing in this milestone removes either.
- **A field that starts from read content** (sections 26 and 31) must copy it once and not follow it.
- **Focus:** the page gives it back after a read when a row moved or went. A sheet opened over the page needs nothing for that while it keeps its own focus.
- **When a read fails** over what is shown, a line above everything says so (`reader.failed`). A save that failed is another thing, and is said where the text is (section 24).
- **Left out, a refactoring:** `href` of `MainScreen` can still be required, and `EntityList`'s row without a link can go (section 4).

## Who the user is (#514, #515)

### 6. feat(api): tell a user who they are

Branch `feat/514-who-am-i`. Closes #514. Done: [#527](https://github.com/pvliesdonk/whatshisname/pull/527).

The user's id and subject on `/api/me`, to that user only. Threat model.

- **For section 7:** `readCurrentUser` gives `id`, `name` and `subject`, none of them ever null. The line shows `subject`, which the roster file needs, and not `id`. The README, "Temporary: the campaign's members", sends people to `/api/me` for it until the screen shows it.
- **Whether the user is a member** a client works out itself: one of the campaign's members (`GET .../members`, which `client.ts` does not call yet) has `user_id` equal to `id` and is not `archived`.
- **The browser tests' user** has a name for a subject, the one given to the developer's script.

### 7. feat(client): tell a user without a member why they cannot write

Branch `feat/515-not-in-roster`. Closes #515. Done: [#528](https://github.com/pvliesdonk/whatshisname/pull/528).

Before any screen writes, so that every later one asks the same question in one place.

- **For later sections:** `reader.content.member` is the member the user writes as, and `undefined` when they may not write: offer ＋ (section 8a), the panel's field (20), Edit (26), More (29) and Correct (31) only with one. Without `content` it is not known, and there is nothing to offer them on.
- **The line is already there,** once, at the foot of the window on every width, so none of them says anything in place of its control.
- **A write can still be refused** with `not-a-member`, when the user's member went while the page was open; `read()` then brings the line.
- **Browser tests:** `giveMembers(page, [])` in `client/e2e/campaign.ts` makes the user one without a member, whatever the tests' server has, so the tests of this section hold now that section 8a made that user a member.
- **`/api/me` is asked with each read of the campaign,** so a test that counts loads of the page counts `/api/version`.

## Adding an entity (#503)

Section 8 was split in two before it was coded, being past the size limit, and so was section 9, since the matching is a rule of the server's (API design, section 10); the numbers of the other sections stay.

### 8a. feat(client): add an entity from the sheet

Branch `feat/503-add-entity`. Refs #503. Done: [#529](https://github.com/pvliesdonk/whatshisname/pull/529).

Saves with a `request_id` and closes when the server has confirmed. Only Cancel throws the text away. How it behaves: [The look](../../design/look.md), The sheet.

- **For later sections:** `UnsavedEntity` (`client/src/lib/new-entity.svelte.ts`) holds what is typed, the `request_id` and what became of the save, apart from the sheet. The page holds one, in memory, also over a read that finds another user, until section 23b.
- **A sheet that saves** passes `held` to `Sheet.svelte` while it does ([reference](../../design/reference/closing-a-dialog.md)). `SAVE_TIMEOUT` ends a save nobody answers.
- **For section 21:** the first entry, its session line and the question come back in the sheet when the page passes `onanswer`, with `session` or `asks`. The save has to take the entry with it.
- **The browser tests' user is `dev`** (`TESTS_USER`), a member. `giveEntities` answers reads only, so a test can answer the save itself. An entity a test really adds stays in the database all tests share, so it needs a title of its own. For Vitest, `serving()` in `client/tests/support/campaign.ts` adds the entity it is sent, on top, and recognises no repeat; `problems.ts` beside it has the refusals.

### 8b. feat(client): bring an entity just added into view

Branch `feat/503-show-added`. Refs #503. Done: [#530](https://github.com/pvliesdonk/whatshisname/pull/530).

Brings the list the entity went into into view and highlights its row, in `secondary-container`, as the canvas draws the top row of `Main`.

How it behaves: [The look](../../design/look.md), Main screen.

- **For later sections:** `MainScreen` takes the id of the entity just added (`added`), and acts once its row is there. The next ＋ therefore starts on the list the last entity went into.
- **What counts as going on** is counted from the last tap on ＋. The highlight belongs to ＋ (section 3 of the capture flow, step 6): an entity made from a mention (33 and 36) gets none, and its list is not brought into view.
- **On a tablet** the highlight has a bar beside an open panel, since the open entity's row has the same colour.
- **In a browser test** the highlight lasts 3 seconds. `holdLongTimers` in `client/e2e/floor.ts` keeps it for the quality floor's checks.

### 9a. feat(api): find the entities whose title matches

Branch `feat/503-match-titles`. Refs #503. Done: [#531](https://github.com/pvliesdonk/whatshisname/pull/531).

The matching the owner agreed, which the popup of section 35 uses too. How it behaves: [API](../../design/api.md), Titles that match.

- **`GET /api/campaigns/{campaign_id}/title_matches?typed=...`** answers the envelope with at most 20 entities, whole, in the order to show them. The client sorts and filters nothing. The call in `client/src/lib/api/client.ts` comes with its first user, 9b.
- **For section 35:** a blank text matches nothing, so right after the `@` the popup shows the campaign's entities the page already has, which come in their order. Of the spec's matching, leaving out the entity that is being edited is not built.

### 9b. feat(client): show the entities that match a title being typed

Branch `feat/503-matches`. Closes #503. Done: [#532](https://github.com/pvliesdonk/whatshisname/pull/532).

Shows the matches under the title; a tap on one closed the sheet and opened the entity until section 21b, which turns the sheet into writing on it. How it behaves: [The look](../../design/look.md), The sheet.

- **For section 21:** the height of the matches' list takes off what the rest of the sheet needs (section 18b), which a first entry makes taller.
- **For section 19b:** the canvas gives each match its latest session, which also tells two of the same title in one list apart. The API gives it since section 15b.
- **For section 35:** `TitleMatches` (`client/src/lib/title-matches.svelte.ts`) decides when to ask and which answer counts, apart from the sheet, so the popup can use one of its own.
- **`reader.reading`** says that a read is under way, so what the page lacks may still come. The page reads as it leaves for an entity's address (`onNavigate`), before it is there.
- **In tests** `serving()` answers the matches by a simple rule, and `giveMatches` in `client/e2e/campaign.ts` gives a browser test its own. A browser test that types a title on the front page without it gets those of the database all tests share.

## Sessions (#504, #505)

Section 10 was split in two before it was coded, being past the size limit: a table is in the history by itself, so its kind in the API comes with it. So was section 13: showing the latest session and starting the next are two behaviours.

### 10a. feat(storage): keep a campaign's sessions

Branch `feat/504-session-table`. Refs #504. Done: [#534](https://github.com/pvliesdonk/whatshisname/pull/534).

`session` and its versions, a date's stored form, and sessions as a kind of thing in the history. How it is kept: [Storage](../../design/storage.md), The tables of the history.

- **For later sections:** nothing makes a session yet. `add_session` in `tests/support/campaigns.py` gives a test one.
- **`date_column`** gives and takes a Python `date`; the API gives it as `2026-12-23`.
- **`place`** is the place among the campaign's sessions of one date, from 1. The number and the start are not recorded.
- **The pages that say nothing makes a session yet** (`storage.md`, `api.md`, `architecture.md`, `threat-model.md`) change with section 12, where a user can.

### 10b. feat(storage): start the session that follows another

Branch `feat/504-follow-session`. Refs #504. Done: [#535](https://github.com/pvliesdonk/whatshisname/pull/535).

The rules in `whatshisname.domain`, free of the database: the order of the sessions, their numbers counted from the campaign's `first_session_number`, the 20 hours as a named constant, and the date rule. The start itself in `whatshisname.storage`, in one database transaction.

- **Which session a start means** ([API design](../specs/2026-12-23-api-design.md), section 4). It names the latest session its client knows, or none:

  | Sessions after the one it names; with none named, all of the campaign's | The start |
  |---|---|
  | none | makes the next one |
  | exactly one | means that one, and makes none |
  | two or more, or the campaign has no session as named | is refused with the latest session (`session-moved-on`) |

- **The new session comes last**: on the starting phone's date or, when that is before the latest session's, on the latest session's date; and last among the sessions of its date. The start counts its `place` from 1, since the table takes any whole number.
- **Two starts at the same moment** that follow the same session make one, tested with two threads as in `tests/storage/test_entities.py`.

How it behaves: [Storage](../../design/storage.md), Starting a session.

- **For section 11:** `find_sessions` in `whatshisname.storage.sessions` gives the sessions in order, each with `started`. `number_sessions` and `asks_from` in `whatshisname.domain.sessions` give the numbers, from the campaign's `first_session_number`, and the moment to serve. A new entry asks at that moment too, so sections 13 and 20 compare with "at or after".
- **For section 12:** `start_session` says whether the session was there already (`already_started`: 200, not 201). `SessionMovedOnError` carries no session, so the route reads the latest for its answer. There is none when a start names a session and the campaign has no sessions, so the refusal's shape has to allow that. `storage.md` and `architecture.md` now say that no route starts a session yet, besides the pages section 10a names.
- **For section 17:** `start_session_within(write, start)` starts it in the write's own change. `find_sessions` misses a session the same write added, since its change is recorded at the end.
- **A start from an old reading** can mean a session that is long over. A phone that knows of no session, or of session N, gets the one session made since, also when that was last week's, and its text goes there without a question. The designs do not cover this: the API design (section 4) refuses a start only from two sessions on, so that text does not "land in an evening that is over", while the capture flow (section 3) has a new entry ask from 20 hours after the latest session started. **Open, for the owner, before section 17:** whether a start with text is refused too when the one session it finds started 20 hours ago or more, so that the phone can ask. (Answered by the owner on 27 December 2026: it is refused, [#637](https://github.com/pvliesdonk/whatshisname/issues/637).) Whatever the answer:
  - **Sections 12 and 17** answer with the session itself, with its number, its date and the moment from which a new entry asks, and with whether it was there already.
  - **Section 13** does not say that it started a session that was there already. It shows that session with its date, from which the user can start the next one. A start by hand holds no text, so nothing lands in the wrong evening.
  - **Sections 20 and 21** say which session the text went into when it was there already. They read the campaign again before a save that starts a session, when the last reading is old or failed. That makes the case rarer and does not end it.

### 11. feat(api): read the campaign's sessions

Branch `feat/504-read-sessions`. Refs #504. Done: [#536](https://github.com/pvliesdonk/whatshisname/pull/536).

With each session's number and date, and the moment from which a new entry asks. The history has sessions since section 10a. How it answers: [API](../../design/api.md), Resources.

- **`GET /api/campaigns/{campaign_id}/sessions`** gives every session, the latest last: `id`, `number`, `date`, `title`, `asks_from`. `asks_from` is null on all but the latest. A campaign without a session gives an empty array.
- **For section 12:** `sessions_of(connection, campaign)` in `whatshisname.api.sessions` gives them in that shape. A start answers with its session, found there by its `id` and not by being the last: another can be started between the write and the read that answers it, and `asks_from` is then null. The refusal answers with the last one, if there is any.
- **For section 13:** the client has no call for this route yet, and `types.ts` still has the sample's shapes. `entrySession` and `askSession` follow from `asks_from` and the phone's clock.
- **Also for section 13:** the number in "Start session N+1" is the campaign's `next_session_number`, on both routes that give a campaign, also when it has no session. The client adds nothing up. `CampaignReader` reads the campaigns before the rest, so a session started between the two is among the sessions and not yet in that number, until the next read.

### 12. feat(api): start a session

Branch `feat/504-start-session`. Closes #504. Done: [#538](https://github.com/pvliesdonk/whatshisname/pull/538).

`POST /sessions/start` with `follows`, and the refusal `session-moved-on`. How it answers: [API](../../design/api.md), Starting a session.

- **For section 13:** the client has no call for this route yet. 201 is a new session, 200 one that was there already; both give the session as the campaign's sessions do. The refusal's `data` is the latest session, or null. `follows` has to be sent, also as null. `date` is the phone's own date as `2026-12-23`, which `toISOString()` does not give: that is the date in UTC. The campaigns have to be read again after a start, for their `next_session_number`.
- **Also for section 13:** a repeat after no answer or a 503 sends the same start again.
- **For section 17:** `SessionToStart` in `whatshisname.api.schemas` is the shape of a start, and `CalendarDate` that of a date a client sends. Here only the status says that the session was there already; a write of text answers 201 for the text it added, so it has to say that another way. `SessionMovedOn` is the refusal, made by `refusal_of_a_start` in `whatshisname.api.sessions`.

### 13a. feat(client): show the latest session

Branch `feat/505-show-session`. Refs #505. Done: [#539](https://github.com/pvliesdonk/whatshisname/pull/539).

The session button in the front page's bar and the sheet it opens, without a Start. How it behaves: [The look](../../design/look.md), The session sheet.

- **For later sections:** `reader.content.latestSession` is the latest session, in the API's shape, and `undefined` while there is none. `takesEntries(latest, now)` (`client/src/lib/campaign.svelte.ts`) says whether a new entry goes into it without a question at that moment, which sections 20 and 21 ask as the text is saved or shown.
- **`now` in the front page** is the moment of opening the session sheet or of the last call of `read()`, also one that reads nothing because the login has ended. A field that stays open longer (20) has to look at the clock itself.
- **`types.ts` keeps `entrySession` and `askSession`** for the sample only; the front page uses neither.
- **In tests** `afterTwoSessions()` in `client/tests/support/campaign.ts` is the campaign in session 2, and `saltRoad()` has none. `giveSessions` and `latestSession` in `client/e2e/campaign.ts` give a browser test its session; the quality floor's front page is in session 3. A test that needs a bar without a session has to give none itself, once section 13b starts sessions in the database all tests share.
- **What the capture flow asks and no section has yet:** a phone that learns of a session it did not start "says so" (section 3). Here the button and the sheet show it, in silence, since #505 asks that the phone shows it (agent's call, open to the owner).

### 13b. feat(client): start the next session

Branch `feat/505-session-sheet`. Closes #505. Done: [#540](https://github.com/pvliesdonk/whatshisname/pull/540).

Start on the front page's sheet, saved after its one confirmation, and what a member sees while the campaign has no session. Expected in `client.ts`, `SessionSheet.svelte`, `TopBar.svelte`, the front page, and a small module that holds the start, as `UnsavedEntity` holds an entity: five files.

- **The call** sends `follows`, the latest session's `id` or null, always, and `date` from `dateOn(new Date())`; it gives up after `SAVE_TIMEOUT`. `answerOf` in `client.ts` drops the status, and 200 has to be told from 201: the screen does not say that this phone started a session that was there already.
- **On `session-moved-on`** the sheet shows the latest session of the refusal, or that there is none, and starts nothing by itself. After no answer or a 503 the same start can be sent again. While it saves, the sheet is `held` (section 8a).
- **What is confirmed is what is sent.** A read can bring a later session, and with it another number, while the question shows: today the heading and the button would then change under the user's finger. Keep `follows` and the number of the moment Start was chosen, or go back to the session.
- **After a start** the campaign is read again, for the session and its `next_session_number`. The number is read just before the sessions, so it can be behind by one session until the next read (section 11): never offer "Start session 4" beside session 4.
- **Only a member** gets Start: leave out `onstart` for everyone else.
- **No session yet:** the canvas and the pages leave open what the bar shows. For a member the session button's place holds "Start session 1", with the campaign's `next_session_number`, which opens the same sheet on its question; for a user without a member nothing (agent's call, open to the owner). Check that the member can still be going while the sheet is open.
- **Whether the sheet is open** is `sessionSheet` in the front page, which is there only while `hasSessionButton` holds and starts closed whenever that comes to hold. Now that is whether there is a session. With "Start session 1" in the bar it has to become whether the bar has either button: otherwise there is nothing to open on while the campaign has no session.
- **For sections 17, 20 and 21:** `sessionsNow` in `client/src/lib/session-start.svelte.ts` gives the latest session and the number of the next one. The front page has them as `latestSession` and `nextSession`, which is `undefined` for a user without a member and while the number is not known: then no "Start session N" is offered, and a question that needs it has to wait for a read. `takeLatest` in the front page takes what a start's answer says of the latest session and reads again.
- **`SessionStart`** holds a start without text and sends its first date again. A start with text has a `request_id`, so its repeat is recognised by that (section 17), and the text goes with it.
- **The refusal** is `session-moved-on` in `StartSessionFailure`, with `latest` or null; `wasThere` tells 200 from 201. A write of text answers 201 either way, so section 17 has to say it in the body, and sections 20 and 21 say which session the text went into.
- **In tests** `serving()` starts sessions as the server does, `addSession` in `client/tests/support/campaign.ts` is another user's start, and `sessionMovedOn()` the refusal. In a browser test `giveSessions` gives the campaign's next number too, and `answerStart` answers the start.
- **One browser test starts a session on the real server,** so any other may find none, session 1 or session 2 there. A test that looks at a session, or measures the bar, gives its own.
- **Browser tests** answer the start themselves, except one that starts a real session: every test shares the database, and nothing removes a session. Quality floor: the question, saving, not saved, moved on, and the bar without a session.

## Journals and entries (#506, #507)

Section 14 was split in two before it was coded, as section 10 was: the tables, and the write.

### 14a. feat(storage): keep the entries of a journal

Branch `feat/506-entry-table`. Refs #506. Done: [#542](https://github.com/pvliesdonk/whatshisname/pull/542).

`entry` and its versions, and entries as a kind of thing in the history. How it is kept: [Storage](../../design/storage.md), The tables of the history.

- **For later sections:** `add_entry` in `tests/support/campaigns.py` gives a test one, and `add_entity_in` an entity to write about.
- **The campaign's own journal** has its place in the table, an entry without an entity, as the storage design draws it. This milestone writes nothing there.
- **A change that touches only an entry** is in the campaign's history from here on, and counts for its entity since section 15c. Who wrote an entry is worked out from the changes of its versions.

### 14b. feat(storage): add text to a session's entry

Branch `feat/506-add-text`. Refs #506. Done: [#543](https://github.com/pvliesdonk/whatshisname/pull/543).

The write that adds text to an entity's entry for a session: it makes the entry when there is none, and puts the text after what is there otherwise.

- **How added text is separated** is a rule in `whatshisname.domain`: an empty line, so that each addition is a paragraph of its own. The panel already starts a paragraph at an empty line and keeps a single line break ([The look](../../design/look.md), The panel), and in Markdown, which an export may write, an empty line does the same.
- **Text is stored as typed**, line breaks at its ends included. Blank text is no text, as for an entity's title, and is refused.
- **Once however often it arrives**, by the `request_id` and fingerprint that `add_entity` uses ([Storage](../../design/storage.md), A request that arrives twice). A repeat finds its entry by the change it made. The refusal `saved-and-removed` is not needed yet: nothing removes an entry before section 30.
- **Two members who add at the same moment** both keep their text: what is there is read in the write's own database transaction. Tested with two threads, as the start of a session is.
- **A form that takes an open write**, as `start_session_within` does, for sections 17 and 18. `find_sessions` misses a session the same write added, so whether the campaign has the session is looked up in `session` itself.

How it behaves: [Storage](../../design/storage.md), Adding text to an entry.

- **For sections 17 and 18:** `add_text_within(write, addition)` in `whatshisname.storage.entries` comes after the new entity in the same block; a start it does itself, since section 17. The block's own `record_change` recognises the repeat. `find_entry_written_by` then finds the entry by the number of the change.

Section 15 was split in three before it was coded: what one entity's answer gives, what the entities' answer gives, and what counts as a change of an entity.

### 15a. feat(api): read an entity with its journal

Branch `feat/506-read-journal`. Refs #506. Done: [#544](https://github.com/pvliesdonk/whatshisname/pull/544).

The entries in session order, each with its session, its text and who wrote it. How it looks: [API](../../design/api.md), A journal; how it is read: [Storage](../../design/storage.md), Reading a journal.

- **For sections 16 to 18:** `_read_whole` in `whatshisname.api.entities` answers with one entity and its journal, as every write that gives an entity does. The journal of an entity just added is empty.
- **For section 19:** the client's type is `EntityWithJournal` in the generated types; `client.ts` has no call yet that reads one entity. A writer without a member has a null `name`, for which the panel needs words. The text comes with its line breaks, and without a list of mentions until section 32.
- **For section 30:** whoever corrects an entry counts as one who wrote it, and so does whoever empties one that is written again. A change of the design's words would be made in `writers` in `whatshisname.domain.entries`.

### 15b. feat(api): give each entity's latest session

Branch `feat/506-latest-session`. Refs #506. Done: [#545](https://github.com/pvliesdonk/whatshisname/pull/545).

The latest session with an entry in the entity's journal, or none, on each entity: in the campaign's entities, in the titles that match, and on an entity by itself. One query for all entities. How it looks: [API](../../design/api.md), Resources; how it is read: [Storage](../../design/storage.md), The latest session of each entity.

- **`latest_session_number`** is the number alone, or null: a row and a match show no more of the session (agent's call).
- **Beside section 15c:** `with_latest_sessions` in `whatshisname.api.entities` adds the number to what it gives, for the campaign's entities and the matches alike, by the entries there are now. So an entry that was emptied (section 30) no longer counts for the latest session, while it still counts for the last change.
- **For sections 16 to 18:** a write that answers with one entity has the number from its journal (`_with_journal`), and needs nothing for it.
- **For section 19b:** the client's fixtures have the field, mostly null, and nothing shows it yet. In the sample each entity has it beside `latestSessions`, held equal by a test; the map and the input of that name on `MainScreen` and `EntityList` can go.

### 15c. feat(api): count a change to an entry as a change to its entity

Branch `feat/506-entry-changes`. Refs #506. Done: [#547](https://github.com/pvliesdonk/whatshisname/pull/547).

In the entity's own history, and in the order of section 1. How: [Storage](../../design/storage.md), The changes of an entity.

- **`changes_of_entity`** in `whatshisname.storage.history` is the one place that says what a change of an entity is; both ask it. A later kind of thing that is to count, such as a picture, is added there.
- **An index** on `entry_version (entity_id, change_number)`, revision `0011`: without it every reading of the entities went through all versions of all entries.
- **For sections 16 to 18 and 30:** nothing to do for the order or the history. A change that touches an entity and its entries comes once, whole, and a correction that meets an entry written meanwhile is not refused. An entry that is emptied brings its entity to the top once more.
- **For section 28:** an entity that is moved is changed, so it comes to the top of its new list, with whatever the same change takes along.
- **For section 32:** an entry that mentions another entity counts for its own entity only, as it stands.

### 16. feat(api): add text to an entity's journal

Branch `feat/506-append`. Refs #506. Done: [#549](https://github.com/pvliesdonk/whatshisname/pull/549).

`POST /entities/{entity_id}/journal/append` with `request_id`, `session_id` and `text`, by the write of section 14b. How it answers: [API](../../design/api.md), Adding text to a journal.

- **One `request_id` for two kinds of addition:** a user can send one that added an entity with a text, or the other way round. `request-id-reused` shows the entity either way, the one that was added or written about, which `find_entity_written_by` in `whatshisname.storage.entities` finds. It took the place of `find_entity_added_by`.
- **For section 17:** `TextToAdd` in `whatshisname.api.schemas` has a required `session_id`; the design has a text name its session or carry a start. `add_text` in `whatshisname.api.entities` turns each error of the write into its answer. Only the status says that a repeat was one: 200, and 201 for a text that was added. `EntityAddress` there is both identifiers as one parameter, since a function has at most five.
- **For section 18:** a change that adds an entity and its first entry is found by `find_entity_written_by` as it is. `EntryText` is the shape of a text a client sends; the route has to answer `BlankTextError` too, as this one does.
- **For section 20:** the client has no call for this route yet. The answer is the entity with its whole journal. A 404 says in its `detail` whether the entity or the session is not there. The `session_id` that a repeat sends stays the first one, also when a new session was started since.
- **For section 33:** a text that creates entities touches several, and `find_entity_written_by` then fails: it has to say which one the text is about.

### 17. feat(api): start a session with the text that needs one

Branch `feat/506-start-with-text`. Refs #506. Done: [#550](https://github.com/pvliesdonk/whatshisname/pull/550).

One change for both: a text names its session by `session_id`, or carries a `start` with `follows` and `date`. How it answers: [API](../../design/api.md), Adding text to a journal; how it is written: [Storage](../../design/storage.md), Adding text to an entry.

- **The answer says where the text went**: beside `data`, `session` is the session itself, in the shape of the campaign's sessions, and `session_started` says whether this request started it, for a repeat too. This is what section 10b asks for.
- **For section 18:** `TextForSession` in `whatshisname.api.schemas` is a text with either of the two, and can stand inside another body as it is. `add_text_within` settles the start itself, so an entity with a first entry only passes the `SessionStart` on (`_session_for` in `whatshisname.api.entities`). `_find_added_text` in `whatshisname.storage.entries` tells from a change which session its text went into and whether it started it; an entity without a first entry has none. The route's 409 then has two types too, given as a union with `discriminator="type"`.
- **For sections 20 and 21:** the generated type has `session_id` and `start` both optional, so the client has to see to it that it sends exactly one. After `session-moved-on` the text keeps its `request_id`, since nothing was saved. The client says which session a text went into when it sent a start and `session_started` is false.

### 18. feat(api): add an entity with its first entry

Branch `feat/506-first-entry`. Closes #506. Done: [#551](https://github.com/pvliesdonk/whatshisname/pull/551).

An entity can carry its `first_entry`, a `TextForSession` as section 17 made it; entity, entry and session are one change. How it answers: [API](../../design/api.md), An entity with its first entry; how it is written: [Storage](../../design/storage.md), Adding text to an entry.

- **For section 21:** `first_entry` is left out when there is none; null is refused. The answer has `session` and `session_started` as that of a text has, with `session` null for an entity without a first entry. `addEntity` in `client.ts` still gives back a `Read`, and `refusalToAdd` does not know what a first entry adds: the 409 `session-moved-on`, and a 404 for a session there is not, which it would take for an unknown list. Only the `detail` tells those two apart. `serving()` in `client/tests/support/campaign.ts` does not look at a first entry yet.
- **For section 33:** `_adding` in `whatshisname.api.entities` turns each refusal of a write that adds into its answer, for both routes. `find_entity_written_by` still finds one entity for each of today's changes.

### 18b. fix(client): fit the sheet above a phone's keyboard

Branch `fix/548-sheet-above-keyboard`. Closes [#548](https://github.com/pvliesdonk/whatshisname/issues/548), a bug the owner found on a phone while the stack was built. Done: [#552](https://github.com/pvliesdonk/whatshisname/pull/552). With less than 30rem on screen the sheet fills it all, and in Chromium the keyboard shrinks the page itself. How: [The look](../../design/look.md), The sheet.

- **For section 21:** a first entry takes room the sheet above a keyboard has no more of: at 334 CSS px the title, one match and a bit, the list and the buttons fill it. What does not fit scrolls under Cancel and Add. The list of matches takes off 20rem for the rest of the sheet, 16.5rem where it is tight (`NewEntitySheet.svelte`), and the sheet turns tight under 30rem (`Sheet.svelte`); all three count the rest of the sheet as it is now.
- **For whoever tests on a phone:** only a phone shows whether the strip of page under the sheet is gone.

### 19. feat(client): show an entity's journal

Branch `feat/507-show-journal`. Refs #507. Done: [#553](https://github.com/pvliesdonk/whatshisname/pull/553).

Section 19 was split in two before it was coded: the journal in the panel, and the latest session in the rows and the matches (19b).

The entries of the open entity, read from the API. How it behaves: [The look](../../design/look.md), The panel.

- **For later sections:** `JournalReader` (`client/src/lib/journal.svelte.ts`) holds one entity's entries, in the API's shape; the front page makes one for each entity it opens (`journal`), and its `read()` reads that again with the campaign.
- **For section 20:** `read()` after a save brings the new text. The answer of the write has the whole journal too; taking it from there needs a method on the reader, that also outdates a read under way.
- **For section 31:** the panel gets an entry through `entryView` (`client/src/lib/view/entry.ts`), without its `id` and without the position of its read. Correct needs both.
- **For section 32:** `entryView` makes the text one part and takes the blanks off its ends. Mentions make it several, and then only the first and the last part have an end of the text.
- **On a tablet the pane is a stop for Tab**, so that a long journal scrolls by the keyboard also for a user without a member, who never gets a control in it.
- **In tests** `entry()` in `client/tests/support/campaign.ts` makes one, `journals` of its notebook holds them, and `giveJournal` in `client/e2e/campaign.ts` gives a browser test its own; after `giveEntities` each entity has an empty one.

### 19b. feat(client): show each entity's latest session

Branch `feat/507-latest-session`. Refs #507. Done: [#555](https://github.com/pvliesdonk/whatshisname/pull/555).

`latest_session_number` (section 15b) in each entity's row and at each match in the sheet, where section 9b left it out. The input `latestSessions` of `MainScreen` and `EntityList`, and the sample's map of that name, go. How it looks: [The look](../../design/look.md), Main screen and The sheet.

- **For sections 20 and 21:** the number is each entity's as the campaign was last read, so it changes with the read after a save, as the row's place does.
- **For section 21:** a match says its list and its session on one line where they fit, and its row is then as high as before (56 px), so the heights of section 18b still hold. After a long list name, or with large text on a narrow phone, the session goes to a line of its own and the row is higher. "Write on it" stands beside them on the canvas and narrows that line, so that comes sooner.

### 20. feat(client): add to an entity's journal from its panel

Branch `feat/507-write-in-panel`. Refs #507. Done: [#557](https://github.com/pvliesdonk/whatshisname/pull/557).

A member writes in the bar at the foot of an entity's panel, with the question a while later. The open page keeps the answer; keeping it on the phone is section 20b. Together they would pass six files and two behaviours, writing and storing something on the phone. How it works: [The look](../../design/look.md), The panel and Asking a while later.

- **`UnsavedText`** (`src/lib/journal.svelte.ts`) is a text on its way to one journal, with its `request_id` and what a next try sends. `JournalReader.take` shows the journal a write's answer gives, over a read under way. `addText` (`src/lib/api/client.ts`) is the call.
- **Which session** a new entry goes into, `entrySession`, whether to ask, `asks`, and what a text sends for it, `sessionOfText`, are in the front page. Section 21 needs the same for the sheet's first entry; section 20b takes the first two out of the page first.
- **`request_id` stays when a text is edited,** until a save is confirmed or the server says it was used, as the API's design has it. The same text goes again as the same request, its session included, also hours later: nobody has decided yet whether such a start may still begin a session (section 10b).
- **What is typed outlives its panel** since section 23, also when it was never sent.
- **For section 24:** the bar says "Not saved." and why, and names send "Retry", as the sheet does. That section has the general case, and can take it over.
- **An open panel or sheet follows the clock** to the minute, so what depends on `asks_from` need not look at it by itself, but for a save, which does.

### 20b. feat(client): keep the answer about the session on the phone

Branch `feat/507-keep-answer`. Refs #507. Done: [#558](https://github.com/pvliesdonk/whatshisname/pull/558).

The answer "add to this session" outlasts a reload, for at most 20 hours from the moment it was given (capture flow, section 3).

- Kept with the `id` of the latest session it was asked about and the moment it ends, as the page's `answer` has it now, so it holds for no later session. An answer "start the next session" that no text has followed yet is one too.
- `ANSWER_HOLDS`, `answer`, `entrySession` and `asks` move from the front page into a module of their own first, which section 21 uses as well.
- The first thing about a campaign that the client keeps on the phone, so it extends the [threat model](../../design/threat-model.md): what is kept, for how long, and what becomes of it at a logout and for another user on the same phone. A browser that refuses storage asks again, and nothing else fails.
- **For section 21:** `SessionChoice` (`src/lib/session-choice.svelte.ts`) gives the session's number and whether to ask, and takes the answer. The page has one, and the sheet is on that page, so it takes the page's `entrySession`, `asks` and `answerSession`, and `sessionOfText` for what to send. That last one stayed in the page: it reads the campaign again and moves the page's clock.
- **For section 23:** the answer stays at a logout and counts only for the same user, as unsaved text will. It is one small value in `localStorage`; whether that does for text is section 22's to find out.

### 21. feat(client): write a first entry while adding an entity

Branch `feat/507-first-entry`. Refs #507. Done: [#559](https://github.com/pvliesdonk/whatshisname/pull/559).

The sheet on the front page takes a first entry, saves it with the entity in one request, and says which session it went into. The match that turns the sheet into writing on an entity is section 21b: a second behaviour. How it works: [The look](../../design/look.md), The sheet and Asking a while later.

- **`UnsavedEntity`** (`src/lib/new-entity.svelte.ts`) has the first entry, `entry`, beside the title and the list. `save` takes `sessionOfText` of the page and asks it only when there is a first entry. `sentFor` is the session a next try sends again. `addEntity` (`src/lib/api/client.ts`) gives the entity, its session and whether that was started.
- **`learnFrom` and `showWrittenIn`** in the front page serve both a text and an entity: what a refusal tells the page, and the session a save went into.
- **The sheet scrolls** the field that has focus back into sight when matches, the question or a failure come in. Whatever a later section adds to it above the field has to do the same (`NewEntitySheet.svelte`), and `client/e2e/page.spec.ts` checks it on four sizes of screen.
- **For section 23b:** the title, the list, the first entry, the `request_id` and what was sent with it belong together. The sheet's words for an ended login, to copy the text first, are true of the first entry too until then.
- **For section 24:** `ANOTHER_REQUEST` in `NewEntitySheet.svelte` lists after which failures the button stays Add.
- **For section 33:** a first entry goes to the server through `UnsavedEntity.save`, not `addText`, so what a text's mentions create has to go through both.

### 21b. feat(client): write on an entity that matches, from the sheet

Branch `feat/507-write-on-match`. Closes #507. Done: [#560](https://github.com/pvliesdonk/whatshisname/pull/560).

A tap on a match turns the sheet into writing on that entity, as the owner decided (capture flow, section 2, "Agreed with all" on #311): the sheet stays open, and no panel opens. The whole row is the target, with the canvas's "Write on it" at its end. How it works: [The look](../../design/look.md), The sheet, Writing on an entity that matches.

- **To confirm by the owner:** the title, the list and the text are kept until the text is saved, with "New entity instead" to go back, and all go then. This also answers the question on [#532](https://github.com/pvliesdonk/whatshisname/pull/532), whether following a match clears the title.
- **`UnsavedEntity`** has `writingOn`, the entity and an `UnsavedText` of its own, once the sheet has turned (`writeOn`, `addInstead`). `toSave` is what a save sends: that text, or the entity itself. `canWriteOn` and `canAddInstead` keep the same text from going to two places after a try that arrived or may have, whatever becomes of the next one.
- **`SheetEntry.svelte`** is the foot of both sheets: the field, the session or the question, the failure, Cancel and the button that saves. What a later section changes about a text in the sheet goes there. The sheet's texts are not in the page's `keptTexts`, which has those of the panels.
- **For section 23b:** a turned sheet has more to keep: the entity it writes on, its text, and that text's `request_id` and what was sent, beside the title and the list to go back to. An entity can have two texts at once, one in its panel and one in the sheet.
- **For section 24:** the page says a failed text of the sheet in a line of its own, which sends the user to ＋, and one of a panel in another, which sends them to the panel.
- **A turned sheet stays turned:** ＋ brings it back as it was.
- **For section 33:** a text written on a match goes through `addText`, as the panel's does.
- **For section 35:** `@` in the sheet has to work in both fields of `SheetEntry`: the first entry and the text for a match.

## Text that is not saved yet (#508)

### 22. docs(reference): how a browser keeps text that is not saved

Branch `docs/508-kept-text`. Refs #508. Done: [#561](https://github.com/pvliesdonk/whatshisname/pull/561).

By the `researching-references` skill, from primary sources. The comment on #508 is working notes. The page is [how a browser keeps text that is not saved](../../design/reference/kept-text.md).

- **For section 23, the storage:** `localStorage`. `sessionStorage` does not outlive a closed tab or the end of Chrome on Android, and an IndexedDB write begun as the page goes can be lost. SvelteKit's `snapshot` rests on `sessionStorage`; do not use both for one field.
- **For section 23, when to write:** at each input. It costs a fraction of a millisecond on a desktop computer, and nothing fires before a crash. The change to `hidden` is the last event a page can rely on, but writing again then adds nothing: each input was written before it.
- **For section 23, a refusal:** reading the property can throw, and so can `setItem`; `SessionChoice` catches both. Private browsing, a full disk and a later deletion do not show. `navigator.storage.persist()` does not help. After 7 days without a visit Safari may delete the text by its documentation, and after 30 by its source; the agreed 7 stay.
- **For section 23, who can read it:** every application on the same host, also when the notebook has a path prefix, and whoever uses the browser next. The threat model says so for the answer about the session (T26); it has to say so for the text.
- **For section 23, the code:** the module that keeps the text names the page, and so should `session-choice.svelte.ts`. Section 22 changed nothing under `client/`.
- **For section 23, found on the way:** the layout reads `sessionStorage` without catching a refusal (`takePlace` and `keepPlace` in `+layout.svelte`). With storage refused, the error comes before the page starts to ask who is logged in when it is shown again. Blocking cookies, the one refusal that was seen, blocks the login too.
- **For section 24:** keep the `request_id` and what was sent with the text, in one value under one key, so that a crash cannot part them.
- **For section 25:** two tabs can write the same key, and the last one wins. The `storage` event tells the other tab, but read the key again when the page is shown and before writing over it.

### 23. feat(client): keep text that is not saved in an entity's panel

Branch `feat/508-keep-text`. Refs #508. Done: [#562](https://github.com/pvliesdonk/whatshisname/pull/562).

What is typed in the bar of an entity's panel is still there after a reload, a closed tab and logging in again, for the same user only, with a warning when the browser refuses. The sheet is section 23b: together they pass five files and one behaviour. The bar comes first, because it lost text in the most ways, and because the sheet's text for a match is an `UnsavedText` too and takes up what this section makes. How it works: [The look](../../design/look.md), The panel, Text that is not saved; what is kept: [threat model](../../design/threat-model.md), Assets, On the phone.

- **`KeptTexts`** (`client/src/lib/kept-texts.svelte.ts`) gives the text of a user and an entity (`of`), and all that a user left (`waitingOf`). One value under one key each, `whatshisname.text.<user>.<entity>`: the title, the text, the `request_id`, what was sent, whether an earlier try did arrive, and the moment of the last input. A value of another shape is removed when it is read, so a section that changes the shape loses the texts kept before it.
- **`UnsavedText`** takes a `TextKeeper` and writes at each input and before each save. Without one it goes with the page and asks nobody who is logged in.
- **Emptying the field throws the text away,** its `request_id` with it once the page is gone. Whoever empties a text that may have arrived and types it again after a reload adds it twice.
- **Before a text goes, the page asks `/api/me`,** so another tab's login cannot make it someone else's. After that refusal the campaign is not read again at once, or the reason would go with the text. When that question gets no answer nothing counts as sent (`repeats`), and the button still says Retry (`retries`). A test that silences every GET silences that too, and nothing is sent. The server's own check of the user would close the moment that is left; the API has no place for it.
- **To confirm by the owner:** the main screen names every text that waits, also one never sent; a text about an entity that is gone stands there with "Throw it away"; a second tab's field follows the first while it has no focus; and the words of the messages.
- **For a test:** `client/tests/support/storage.ts` has a storage that refuses or is full, and another tab; `refuseToKeep` in `client/e2e/campaign.ts` does the first in a browser. Playwright gives every page focus, so a field there with text in it does not follow another tab.

### 23b. feat(client): keep what is typed in the sheet

Branch `feat/508-keep-sheet`. Refs #508. Done: [#563](https://github.com/pvliesdonk/whatshisname/pull/563).

The same for the sheet that adds an entity, turned to a match or not. How it works: [The look](../../design/look.md), The sheet, On the front page; what is kept: [threat model](../../design/threat-model.md), Assets, On the phone.

- **`KeptSheets`** (`client/src/lib/kept-texts.svelte.ts`) gives what a user types in the sheet (`ofUser`), what waits in it (`waitingFor`), and lets go of it once it is saved or thrown away (`letGoOf`). One value under `whatshisname.sheet.<user>.new`. It shares everything but the shape with `KeptTexts`, through a class of the module's own. A section that changes the shape loses what was kept before it.
- **`UnsavedEntity`** keeps itself at each input, with the text for a match as a part of it, and saves both itself (`save`) and that text (`saveText`). `typedAt` stands at the top of the kept value and is that of the text for a match too, so section 25 compares one moment with those of the panels' texts; neither class gives it out yet.
- **For section 24:** `mayHaveArrived` says after a reload that a try was made. What is known after a reload of a try that never left the page: section 24.
- **For section 25:** the main screen names what waits (`leftInSheet` in `+page.svelte`) and ＋ brings it back; until section 25 nothing opens the sheet by itself.
- **For sections 33 and 35:** what was sent is kept as the request it was and checked when it is read (`isSentEntity`, `isSentText`), so a new field of a request needs a check there.
- **＋ stays for a user who lost their member** while something waits in the sheet, so `onadd` no longer says that the user may write.
- **To confirm by the owner:** the main screen names what waits in the sheet also when it was never sent; the words for a first entry without a title; ＋ for a user who lost their member; and that Add saves nothing when another tab has made something else of the sheet, and shows that.

### 24. feat(client): say that a save failed and offer to retry

Branch `feat/508-retry`. Refs #508. Done: [#566](https://github.com/pvliesdonk/whatshisname/pull/566).

The same request again, so that a retry never saves twice, also after a reload.

The sheet that adds an entity says "Not saved" and why, and retries, since section 8a. The panel's bar does so since section 20, and since section 23 a text sent before a reload goes again as the same request. This section says after a reload, and after logging in again, that it was not saved. How it works: [The look](../../design/look.md), The panel, Text that is not saved.

- **`tried`** of `UnsavedText` and `UnsavedEntity` says that a save was tried which no answer confirmed. It is kept from just before the page asks who is logged in, because an ended login shows there, before anything is sent. It never counts as sent: `repeats`, `sentFor` and `mayHaveArrived` go by what was sent.
- **The reason is not kept,** so one sentence serves every cause. A value kept before this section is still read, and `sent` in it says that a save was tried.
- **The main screen's lines are as they were:** they say that a text is not saved, tried or not.
- **To confirm by the owner:** the words, "Your last try was not confirmed. You can try again: nothing is added twice."
- **For section 25:** the alert shows by itself wherever the text is opened, so going on where the user typed last needs nothing for it. An earlier try that arrived comes before `tried` in what is said (`notSaved` and `whyNotInSheet` in `+page.svelte`).

### 25. feat(client): go on where the user typed last

Branch `feat/508-go-on`. Refs #508. Done: [#567](https://github.com/pvliesdonk/whatshisname/pull/567).

After a reload, in a new tab or on logging in again the notebook opens on the text the user typed last, in its field. The cases, and what is open to the owner: [The look](../../design/look.md), The panel, Text that is not saved, "The notebook opens where the user typed last".

- **`lastTyped`** (`client/src/lib/kept-texts.svelte.ts`) compares `typedAt` of the panels' texts and of the sheet. `goOn` in `+page.svelte` acts on it, once in each page, after the first read of the campaign that succeeds. Until then nothing of the campaign shows (`hasOpened`), so a test that loads `#/` with something kept is taken elsewhere.
- **`beside`** is new in what is kept of the sheet: the address it was opened at. A value without it is still read. From `#/` the page goes to that panel first, then opens the sheet.
- **An address that names an entity wins** over the text typed last elsewhere. So a link from another part of the notebook (sections 34 and 35) needs nothing for it.
- **It is a navigation of the page's own,** which adds an entry to the history and does not read the campaign again.
- **To confirm by the owner:** that a text goes on opening the notebook however long it has waited; that a reload on one entity's panel stays there when the user typed last about another; that a second tab opens on the text the first one types.
- **For section 37:** going back from `#/sample` makes the notebook's page anew, which counts as opening it.

### 25b. feat(client): let the user choose between the saved text and the changed one

Branch `feat/508-both-texts`. Closes #508. Done: [#569](https://github.com/pvliesdonk/whatshisname/pull/569).

The text was changed after "Not saved" and the first attempt had arrived. The notebook then says so, shows both, and the user chooses, in the panel, in the sheet that adds an entity, and in that sheet writing on an entity. How it works: [The look](../../design/look.md), The panel, When an earlier try did arrive.

- **`choice`** of `UnsavedText` and `UnsavedEntity` says that there is something to choose, and `addToo` and `leave` do what was chosen. `choosing` in `+page.svelte` says for which of the two the sheet is open.
- **What is kept:** every text that was sent with one `request_id` (`sentTexts`, `sentContents`), since the refusal says that one arrived and not which. This page said before that the arrived words were still in `sent` at the refusal. They were not: the changed request takes its place before it goes. A value kept by an earlier build is still read, and its words then count as not known.
- **To confirm by the owner:** that the choice is between adding the changed text too and throwing it away; that for an entity, adding makes another one; that a text can be changed in the choice; the words.
- **`BothTexts.svelte`** shows two versions and knows nothing of requests. Its caller gives the heading, what happened, both versions and the words of the choice to add.
- **For section 27 and 31:** it can show a correction that met another too: the canvas has the same sheet for both. Since section 27 its caller gives all its words but "Yours, not saved" and what is said when both are the same. The choices mean something else there: a correction takes the place of what is there. `choice` and `sentTexts` are of additions and no use for a correction, which has `based_on`. Since section 36b one that adds entities has a `request_id` too, and keeps what was sent with it by itself (`adding`).
- **For sections 28 and 30:** what arrived is found by its own words in the journal, and for an entity by its title and list. A title can be corrected since section 26, and once a list and an entry can be changed too, someone can have done so between the try and the refusal. The words then count as not known, and nothing is claimed.
- **For section 30:** `saved-and-removed` is another refusal for the same moment: what arrived was taken out since. There is no saved version to show then.
- **For section 33:** a text goes to the server from the choice through the same saves as from the bar and the sheet (`saveText`, `saveSheet`).

## Correcting and moving (#509 to #513)

### 26. feat(client): correct a title or a summary

Branch `feat/509-correct-entity`. Refs #509. Done: [#570](https://github.com/pvliesdonk/whatshisname/pull/570).

Edit in the panel opens a sheet with the title and the summary, and Save corrects them. A correction that meets another's overwrites nothing; what was typed is kept, also over a reload. How it works: [The look](../../design/look.md), The panel, Edit corrects the title and the summary.

- **`UnsavedCorrection`** (`client/src/lib/correction.svelte.ts`) holds both fields as typed, what the user began from, and what became of a save. `EditEntitySheet.svelte` shows it. In `+page.svelte`, `correcting` is the open sheet, `saveCorrection` saves it and `showCorrected` shows the answer.
- **What is kept:** `KeptCorrections`, one value for each user and entity. What the builds before this kept is read as before. `lastTyped` counts corrections too, and `goOnAbout` opens the sheet on one.
- **A retry after a lost answer** needs nothing from the server but its rule that a field that has the value already is no conflict. When the user typed on in between, the refusal names their own earlier words: these are known by `sent`, and the correction goes once more, based on the refusal's `position`.
- **For section 27:** `changed` gives the refused fields as they are now (`now`) and the `position` of that, also after a reload; `title` and `summary` are what is typed. `whatChanged` in `+page.svelte` has the sentences for the sheet itself.
- **For section 28:** the client sends `correctEntity` only the title and the summary, and a refusal names only fields that were sent, so a `list_id` in both shapes changes nothing for this sheet. `EntityFields` and `EntityToCorrect` in `client/src/lib/api/client.ts` are the server's shapes and get it by themselves; `fieldsWhere` and the read-back checks know the title and the summary alone.
- **For section 29b:** an entity that moves is one more correction of the same resource: `correctEntity` and its refusals are there, and `alsoCorrected` and `withCorrected` show its answer at once in the lists and the panel, each corrected entity with the `position` of its own answer (`startOf`), until the campaign is read again. More is still left out of the panel (#513).
- **For section 31:** `KeptByPlace` keeps by user and entity; an entry needs its own identifier in the key. `UnsavedCorrection` is of a title and a summary; what it does about a lost answer, a refusal and another tab holds for an entry's text too.
- **For tests:** `serving()` corrects as the server does, with `correct()` for what someone else does meanwhile, and `changedSince()` is the refusal; in a browser test, `answerCorrection` and `refuseAsChanged` of `client/e2e/campaign.ts`.
- **To confirm by the owner:** the words; that an empty title only holds Save back; that a save says nothing when it worked; that the panel does not say that a correction waits, though the main screen does; that a correction that waits opens the notebook as a text does.

### 27. feat(client): show both versions when a correction meets another

Branch `feat/509-two-versions`. Closes #509. Done: [#571](https://github.com/pvliesdonk/whatshisname/pull/571).

Both versions show in `BothTexts.svelte`, over the sheet that corrects, and one choice serves all refused fields. How it works: [The look](../../design/look.md), The panel, When a correction meets another.

- **`choice`** of `UnsavedCorrection` gives both versions of the refused fields and what else is to be saved (`besides`), and `choose` goes on with one. `goOnWith` in `+page.svelte` saves then, through the same `saveCorrection` as Save.
- **The start's `position` does not move to that of the refusal,** as this page said before. A refusal names only fields that were sent: a field the user corrects after the choice can have been changed too, and would be overwritten unseen. So `choose` puts the other's version in the start, and `#replacingKnown` sends once more, based on the refusal's `position`, when the refusal names nothing else. What is kept has the same shape as in section 26.
- **For section 29b:** a refusal of `list_id` alone has no version to type over, so a move does not use this choice. `choice` knows the title and the summary alone (`NAMES`, `fieldsWhere`). When both are sent in one correction, the rule above holds for the list too: it can be refused though the user chose about the title.
- **For section 31:** the sheet serves an entry as it is: the canvas's "Two versions of an entry" has the user's text changed in it, which is `text`, bindable, where a correction of an entity gives `typed`. `heading`, `about`, `savedLabel`, `add` and `leave` are the caller's; `versions_now`, `versions_leave` and `versions_save` hold for an entry, `versions_about` as well. In the page, `inFront` and `choosing` say what the sheet is open for, and `orChoose` around a save opens it when the save ends in a choice. An entry is one text, so nothing is `besides`, and its `position` can move with the choice.
- **For tests:** `refuseMug`, `versionsOf` and `chooseVersion` in the page's test; in a browser test, `refuseAsChanged`, after which the choice is a dialog over the one with the fields.
- **To confirm by the owner:** one choice for both fields, and not one for each; that the user's own version is changed in the sheet beneath and not in the choice, as the canvas has it for an entry; that a field changed and changed back is saved without a question; the words, among them that the other's version "stays in the history", which no screen shows yet.

### 28. feat(api): move an entity to another list

Branch `feat/512-move-entity`. Closes #512. Done: [#572](https://github.com/pvliesdonk/whatshisname/pull/572).

`list_id` is one more field of the correction of an entity, with the same `based_on` and the same refusals. How it answers: [API](../../design/api.md), Changing: `based_on`; in what order it is refused: [Storage](../../design/storage.md), A correction that meets another.

- **For section 29b:** `correctEntity` takes `list_id` and gives the entity in its new list; a `changed-since` can name `list_id`, the list the entity is in now. `refusalToCorrect` does not know the 404 "There is no such list in this campaign" yet, which now comes back as a plain status. The entity comes first of its campaign, so at the top of its new list, after the next read and, since section 29a, in `withCorrected` before it.
- **For tests in section 29b:** `serving()` moves an entity that is sent a `list_id`, but does not name the list when it refuses, and refuses no unknown list.
- **`EntityWords`** in `client/src/lib/correction.svelte.ts` is the title and the summary only, now that `EntityFields` has the list too.
- **Parents:** a move takes the entity alone, and does not clear a parent. Nothing sets one. What builds parents has to do both, also as a field that the move changes without naming it ([API design](../specs/2026-12-23-api-design.md), section 4).

### 29a. fix(client): keep up with an entity that was corrected

Branch `fix/513-corrected-entity`. Refs #513. Done: [#573](https://github.com/pvliesdonk/whatshisname/pull/573).

Every place shows an entity as it is after a correction. Its row comes to the top of its list at once, and the sheet of ＋ that writes on it names its title, its list and its latest session as the main screen has them. Both were wrong before anything moved an entity from the client.

- **For section 29b:** the answer to a move, given to `alsoCorrected`, puts the entity first of its campaign, so at the top of its new list. `CorrectedSince.entities` is a list, the last answer first. `NewEntitySheet` takes the entity as the page shows it (`entityNow`), so its list follows a move by itself.

### 29b. feat(client): move an entity to another list

Branch `feat/513-move-entity`. Closes #513. Done: [#574](https://github.com/pvliesdonk/whatshisname/pull/574).

Section 29 came to six source files, so it was split before it was coded. The design for this half:

- **More** opens a popover menu with one choice, "Move to another list", as the top bar's menu does. The panel's header scrolls and the top bar does not, so the menu needs a place of its own: with plain CSS and no anchor positioning, or, if that cannot be done, with a reference page first. It cannot: the panel measures where More is as it is chosen ([reference](../../design/reference/popover-menu.md), Placing a popover).
- **The sheet** follows the canvas's "Move to another list": a button for each list, "In this list now" on the one it is in, and Cancel. A tap on another list moves the entity at once. A tap on the one it is in only closes the sheet, unless an earlier try failed.
- **The request** is a `correctEntity` of its own with `list_id` alone, once the server has said who is logged in. It does not go through `UnsavedCorrection`: a title that waits would go along, and nothing of a move is kept over a reload.
- **A move that meets another's** has no version to choose from. The sheet stays, says that the entity was moved meanwhile and which list it is in now, and the next tap is based on the refusal's `position`, also when the read after it fails.
- **Any other refusal** is said in the sheet, and a tap tries again. For an entity that is gone it offers no lists.
- **While a move is under way** the sheet is held against Esc and a second tap does nothing. The browser's Back closes the sheet, and the main screen says what became of the move.
- **Once it worked,** "Moved to Places." stands in the panel's header, in a polite live region, since a phone hides the main screen's lines under the panel. It goes with the next action, another entity, another user and a logout. Focus goes back to More, or to the panel when More is gone.
- **On a tablet** the list it moved to keeps how far it was scrolled, so the row can be out of sight at its top. That stays so, and [The look](../../design/look.md) says it.

What later sections can rely on or will meet:

- **More** is there when `EntityPanel` gets `onmove`, and its menu has that one choice. Another choice is another button in the same `Menu`, with a prop of its own; `onmore` is gone. `focusMore` gives More focus back after what it opened.
- **For section 31:** Correct is the last control of the panel that does nothing on the front page. `aboutMove` is what the panel says of a move; `stopSaying` in the page takes it away, so a new action calls that.
- **`EntityMove`** (`client/src/lib/move.svelte.ts`) is the pattern for a write with nothing typed: no keeper, `place` for what the next try is based on. The page has `moveTo`, `endMove` and `leaveMove` for it.
- **For tests:** `serving()` names the list when it refuses a move. It still takes a list the campaign does not have. The client has no words of its own for that 404: nothing removes a list, so it shows as an error of the server's.
- **For sections 34 to 36:** a mention leads to an entity whatever list it is in, so a move changes nothing there.
- **For section 37:** the sample's `onmove` does nothing and goes with the page.

Section 30 came to eight source files, so it was split before it was coded: the write, and the route.

### 30a. feat(storage): correct an entry, unless someone else did since

Branch `feat/510-correct-entry-storage`. Refs #510. Done: [#575](https://github.com/pvliesdonk/whatshisname/pull/575).

The write that replaces an entry's text, and empties it when the text is blank. An emptied entry no longer exists, and its versions stay. Writing there again continues the same entry ([ontology](../../design/ontology.md), Entry). How it works: [Storage](../../design/storage.md), Correcting an entry.

- **For section 30b:** `correct_entry` gives the entity to answer with, and raises `NoSuchEntryError` and `ChangedSinceError`, whose `present` has the `text`, empty for an emptied entry. `add_text` raises `SavedAndRemovedError` for a repeat whose entry was emptied since, which no route answers yet: until section 30b nothing empties an entry.
- **For section 32:** a text gets into an entry in two places now, `add_text_within` and `correct_entry`.
- **For whoever takes back a session:** the session of an emptied entry has no key that keeps it.

### 30b. feat(api): correct an entry

Branch `feat/510-correct-entry`. Closes #510. Done: [#576](https://github.com/pvliesdonk/whatshisname/pull/576).

`PATCH /entries/{entry_id}`, answered with the entity and its journal, and the refusal `saved-and-removed`.

- **`saved-and-removed` is for a repeat of adding text to a journal only.** What adding an entity makes is the entity, which is still there when its first entry was emptied since, so its repeat gets 200 with the entity as it is now ([API design](../specs/2026-12-23-api-design.md), section 4).
- **The generated tests** have an entry for each known entity. With one, a correction that is saved makes the known positions too old for the next: 9 of 144 requests then succeeded, just above the least the test takes, and 27 do now.
- **An entry that is brought back with the text it had** has an empty `changed` in the history, and `removed` false.

How it works: [API](../../design/api.md), Correcting an entry. What later sections can rely on or will meet:

- **For section 31:** the operation is `correct_entry`, so the client's call is `correctEntry`; it is not made yet. It sends `based_on` and `text`, both always, and is answered as `correctEntity` is, with the entity and its journal. Its refusal is `ChangedSince_RefusedEntryFields_`, whose `data` always has `text`. A 404 has the `detail` "There is no such entry in this campaign".
- **For section 31:** `add_text` can answer 410 `saved-and-removed` now, and `refusalToAddText` in `client.ts` does not know it: `addText` gives `{ reason: 'status', status: 410 }` for it, as for any answer it does not know.
- **For whoever shows the history:** an empty `changed` does not say that nothing happened. The entry was removed in an earlier change and is back.
- **For sections 32, 33 and 36:** `EntryToCorrect` is the second request that carries a text for an entry, beside `TextForSession`. Its `text` has no pattern, since blank text means something there. `read_whole` in `whatshisname.api.entities` gives the answer of both corrections.
- **For sections 34 and 35:** nothing here changes what they use.

Section 31 came to about ten source files and more than a thousand lines, so it was split before it was coded: what a removed entry does to what the client has already, what an entry's correction shares with an entity's, what is kept of it, and the screen in three steps.

### 31a. fix(client): say that a saved text was taken out since

Branch `fix/511-saved-and-removed`. Refs #511. Done: [#577](https://github.com/pvliesdonk/whatshisname/pull/577).

What the client says once an entry that it added was removed: a text whose answer was lost, in the bar and in the sheet that writes on a match, and the first entry of an entity. How it works: [The look](../../design/look.md), The panel, When the entry of an earlier try was removed. Also: the campaign is read again as the sheet of a move or of Edit goes after a try that failed, by Back too.

- **For section 31b:** `mayBeBehind` in the page says when what it shows may be out of date by a correction, for closing the sheet, Cancel and Back. A correction of an entry asks the same.
- **For section 31c:** a text knows that its entry was `removed`, and a value kept before that has no such field. `savedAndRemoved()` in `client/tests/support/problems.ts` is the refusal.
- **For section 31d:** `dropSheets` in the page takes a sheet off the page when Back leads elsewhere; the sheet for an entry goes there too.
- **For section 31e:** emptying an entry can meet a text of the user's own that waits in the bar for the same entry. When that arrived before, it is refused as above; when not, it brings the entry back.

### 31b. refactor(client): share what holds for every correction

Branch `refactor/511-shared-correction`. Refs #511. Done: [#578](https://github.com/pvliesdonk/whatshisname/pull/578).

What `UnsavedCorrection` does about a lost answer, a refusal and another tab, apart from the title and the summary. No behaviour and no test changes. It is `UnsavedFields` in `client/src/lib/unsaved-fields.svelte.ts`, over the names of the fields.

- **For section 31c:** the correction of an entry is an `UnsavedFields` with one field, `text`. It gives `isComplete`, the request, and the text as an answer has it: an entry that is not in the journal there is a removed one. With one field, "only what was changed" is always the text.
- **For section 31c:** a refusal for an entry that does not exist is not among the failures of `UnsavedFields` yet, nor in its `SAVED_NOTHING`.
- **For section 31c:** `areKeptFields` in `kept-texts.svelte.ts` checks what was kept of a correction, given its fields and what is right for each. `KeptByPlace` knows keys of a user and an entity only, and removes any other under its prefix, so a key with the entry's id needs a place that has it.
- **For section 31e:** a text of only spaces and line breaks is stored as an empty one. After a lost answer the refusal has the empty text, which is not the same as the one sent: to know it for the user's own, send it empty.

### 31c. feat(client): keep a correction of an entry

Branch `feat/511-keep-entry-correction`. Refs #511. Done: [#582](https://github.com/pvliesdonk/whatshisname/pull/582).

`correctEntry` in the API client, and a correction of an entry that is kept until the server has it. No screen uses it before section 31d.

- **Its key is its own,** `whatshisname.entry.<user>.<entity>.<entry>`: what reads the corrections of entities removes what it does not know under theirs.
- **For section 31d:** `KeptEntryCorrections` in `kept-texts.svelte.ts` keeps them, by a place with the `entry`, the `title` of its entity and the number of its `session`. Each `UnsavedEntryCorrection` begins from `{ position, text }` and is saved with `save(api, campaign, entry)`. The page still has to make one, with `refresh`, `showAgain` and `followTabs` beside the others, and `lastTyped` has to know of them.
- **For section 31d:** its `problem` can be `no-such-entry`, which has no words yet. Its `isComplete` is always true, since blank text removes the entry: that Save waits for text until section 31e is for the sheet to say.
- **For section 31d:** the threat model (Today, Assets, On the phone) and the architecture say that no screen uses this yet.
- **For section 31e:** a text of only spaces and line breaks shows as it is typed and is kept and sent as an empty one.
- **For sections 31d to 31f:** `correctText` in `client/tests/support/campaign.ts` corrects an entry as someone else, and `serving()` answers `correctEntry` as the server does.

### 31d. feat(client): correct an entry

Branch `feat/511-correct-entry`. Refs #511. Done: [#585](https://github.com/pvliesdonk/whatshisname/pull/585).

Correct, its sheet, and the notebook that opens on it. `entryView` drops an entry's `id` and the position of the read, and a correction needs both: the journal's reader holds its entries and their position together. Until section 31e Save waits while the text is blank, and the sheet says why.

- **For section 31e:** `CorrectEntrySheet.svelte` holds Save back while the text is blank (`isEmpty`, `correct_entry_empty`), and `docs/design/look.md` says so under "Correct replaces the text of an entry". Once an entry is removed its Correct is gone, so focus after the sheet closes goes to the panel, as it does after Go on.
- **For section 31f:** the page's `ofEntity` keeps the sheet with both versions closed for an entry. `changed` of an entry then goes from the sheet (`theirs`, `versions_now`) to that choice, and `correct_entry_changed` needs other words. The sheet needs a `takeFocus` as `EditEntitySheet.svelte` has, for when that choice goes by itself.
- **For sections 32 to 37:** a correction is of the whole text as the server has it (`entry.text`), not of what the panel shows, so a mention's syntax will show in the field unless that is changed.

### 31e. feat(client): remove an entry by clearing it

Branch `feat/511-remove-entry`. Refs #511. Done: [#587](https://github.com/pvliesdonk/whatshisname/pull/587).

- **Blank text empties the entry**, spaces and line breaks included, so "Remove this entry?" is asked for those too. The question is in `CorrectEntrySheet.svelte`, which alone knows how far the user is with it (`removal`).
- **For section 31f:** a removal that meets someone else's text ends in `changed`, with the sheet back at the empty field, their text above it and the page not knowing that the user said "Remove". The choice then has an empty text as the user's own, which needs words of its own, and a button that says that it removes the entry. `choose('mine')` and a save then remove it without the sheet's question, so that button is the question.
- **For section 31f:** the panel says that an entry was removed by `removed` in the page, which `showCorrected` sets for any correction whose entry is not in the answer.

### 31f. feat(client): show both versions when an entry meets another

Branch `feat/511-entry-versions`. Closes #511. Done: [#588](https://github.com/pvliesdonk/whatshisname/pull/588).

The sheet with both versions, `BothTexts.svelte`, for an entry too. How it works: [The look](../../design/look.md), The panel, Correct replaces the text of an entry.

- **The text of an emptied entry** comes as an empty one in `changed-since`: that version is a removed entry.
- **The user's own is a field in the choice,** as on the canvas, and not only read as an entity's title and summary are.
- **For sections 32 to 35:** both versions show an entry's text as it is stored, and so does the field, so a mention's syntax would show in three places: that field, "As it is now", and the sheet that corrects the entry. What `versionsOfEntry` gives as `saved` is where the text of the other's version can be made readable.
- **For section 35:** the popup after an @ has two more fields to work in, "Entry" in `CorrectEntrySheet.svelte` (through `SheetEntry.svelte`) and "Yours, not saved" in `BothTexts.svelte`.

## Mentions (#516, #517)

### 32. feat(api): keep and read mentions in an entry's text

Branch `feat/516-mentions`. Refs #516. Done: [#589](https://github.com/pvliesdonk/whatshisname/pull/589).

The token `@[e:<id>]`, checked to name an entity of the campaign, and the present titles beside each text. How it works: [Storage](../../design/storage.md), Mentions in a text, and [API](../../design/api.md), A journal and Adding text to a journal.

- **For section 33:** both ways to add a text go through `add_text_within`, and its check (`_check_mentioned`) finds entities that the same write added before it. `@[new:<key>]` is plain text in this section, so an older text can hold it. `find_entity_written_by` expects one entity to a change, which a save that creates several no longer has. A correction has no `request_id`, and one that creates entities needs what makes it safe to arrive twice.
- **For sections 33 to 36:** a text that is refused for a mention is a 404 with a `detail` of its own. The client tells it apart since section 35a.
- **For section 34:** `mentioned_entities` stands beside `text` in an entry of a journal and in a refused correction (`changed-since`). Whatever `@[e:<id>]` has no `id` there is plain text. The history has no titles.
- **For sections 34 and 35:** the server takes an identifier in lower case only, as it gives it.

### 33a. feat(api): create the entities an added text mentions with its save

Branch `feat/516-new-entities`. Refs #516. Done: [#591](https://github.com/pvliesdonk/whatshisname/pull/591).

Section 33 is two behaviours: an addition has a `request_id` already, and a correction first needs one. Together they also touch a sixth source file. This is the first: adding text, and a first entry. How it works: [API](../../design/api.md), Adding text to a journal, and [Storage](../../design/storage.md), Mentions in a text.

- **For section 33b:** `EntityToMention` and the check that a text and `new_entities` name the same are in `TextForSession`, which a correction is not. `_add_mentioned` in `whatshisname.storage.entries` takes a `TextToAdd`. `sent_request` writes `POST` and takes an `Addition`. `find_entity_written_by` already finds the entity of a change that wrote an entry, whatever entities it added.
- **For section 33b:** an entry can hold `@[new:…]` as plain text: from before this section, or from a correction until 33b. What a correction that keeps such a text, without `new_entities`, then gets has to be settled there.
- **For sections 35 and 36:** the client makes the keys, and sends an entity in `new_entities` only while the text still mentions it: one that no text mentions is a 422, and so is a mention without its entity. For a first entry `new_entities` is inside `first_entry`. The answer does not tell which key became which entity; the entry it gives has the text with the identifiers, and their titles beside it. The lists have the new entities after the next read of the campaign.
- **For section 36:** what the browser keeps of a request that was sent (`isSentEntity`, `isSentText`) needs a check of `new_entities`.

### 33b. feat(api): create the entities a corrected entry mentions with its save

Branch `feat/516-new-entities-corrected`. Closes #516. Done: [#592](https://github.com/pvliesdonk/whatshisname/pull/592).

A correction with `new_entities` carries a `request_id` beside `based_on` ([API design](../specs/2026-12-23-api-design.md), section 4): the stored text has other tokens than the one sent, so a repeat cannot be told by its text. How it works: [API](../../design/api.md), Correcting an entry.

- **For section 34:** an entry can hold `@[new:…]` from before section 33 as plain text; show it as text. A correction that keeps it is a 422.
- **For sections 35 and 36:** a correction has `request_id` and `new_entities` together, or neither. The generated type has both as optional and does not hold that. The `request_id` is made for the unsaved correction and kept with it, as for a text that is added, also when it is edited or chosen again after `changed-since`; a correction from which the last new mention was removed goes without both.
- **For section 36:** a correction with new entities can also be refused as `request-id-reused` and `saved-and-removed`, and with a 404 for a list. Since 36b `correctEntry` in `client/src/lib/api/client.ts` tells these apart, and the browser keeps the `request_id` with an entry's correction (`adding`).

### 34a. feat(client): open an entity from a mention

Branch `feat/517-mention-link`. Refs #517. Done: [#593](https://github.com/pvliesdonk/whatshisname/pull/593).

Section 34 is two behaviours, a link in the panel and a title in the sheet with both versions of an entry, and together they touch more than five source files. This is the first. How it works: [The look](../../design/look.md), The panel, An entry's text and A mention shows in the accent.

- **For section 34b:** `entryView` in `client/src/lib/view/entry.ts` cuts a text into parts, given the entities it mentions; `EntityPanel.svelte` draws the parts.
- **For sections 34b and 35:** only `.entry p > a.mention` may be smaller than 44 px (`client/e2e/floor.ts`).

### 34b. feat(client): show titles in the two versions of an entry

Branch `feat/517-mention-versions`, on 34a. Refs #517. Done: [#596](https://github.com/pvliesdonk/whatshisname/pull/596).

In the sheet with both versions a mention is its title in the tint, without a link, as the canvas draws it ("Two versions of an entry"). How it works: [The look](../../design/look.md), The panel, When someone else changed the entry meanwhile.

- **`MentionedText.svelte`** draws a text that is cut into parts, with links when it gets an `href`. `partsAmong` in `client/src/lib/view/entry.ts` cuts one that comes without titles, given the campaign's entities; one that is not among them is "an entity".
- **Only an entry's text has mentions:** a `Version` of `BothTexts.svelte` has a `summary` beside its `text`.
- **For section 35:** what is left to it are the texts in a field: the one Correct opens, "Yours, not saved" of an entry or an added text, and the read-only field on the lists with a text whose entity is gone. That last one shows a mention in the form section 35 chooses for a field.

### 35a. feat(client): say when a text mentions an entity that is not there

Branch `feat/517-mention-not-there`, on 34b. Refs #517. Done: [#597](https://github.com/pvliesdonk/whatshisname/pull/597).

Section 35 is eight pull requests: the popup needs a field that shows a mention by its title, and such a field needs to know which of its characters are one. This is the first: the client told the 404 for such a text as a list that is gone, or as an error of the server. How it works: [The look](../../design/look.md), The sheet, "When the first entry mentions an entity that the campaign does not have".

- **What holds for the whole section:** the unsaved texts and what the browser keeps of them stay in the stored form, `@[e:<id>]`. Only the field knows the shown text, and which ranges of it stand for which token. So a repeat, a comparison and a value kept by an earlier version stay as they are.

### 35b. feat(client): know which characters of a typed text are a mention

Branch `feat/517-typed-mentions`, on 35a. Refs #517. Done: [#598](https://github.com/pvliesdonk/whatshisname/pull/598).

A module without a component, `client/src/lib/view/typed-mentions.ts`: from the stored text to the shown one with its ranges (`typedText`), back (`storedText`), and what an input does to the ranges (`afterInput`).

- **How an edit is read:** by comparing the text before and after an `input`, with the end of the selection to place it. An edit before or after a range moves it; one that touches its letters ends it, and those letters are plain text then. Not by comparing with the title, which a rename changes. What browsers report, during a composition too: [What a text area reports while its text is changed](../../design/reference/text-input-events.md).
- **A field that is open does not follow a rename;** opened again it shows the new title. An unknown `id` shows as "@an entity", as `partsAmong` has it, and keeps its token.
- **The form of a mention is one function,** `mentionLabel`, so that `@[Old Mill]` is a change in one place. Any run of blanks in a title is one space there, since a title can hold line breaks.
- **A range holds a token, not an `id`,** so that `@[new:<key>]` of section 36 fits. `typedText` knows that token since section 36c2.
- **A token typed by hand** is plain text in the field. The stored form cannot say so: once saved it is a mention, as the server reads it, and shows as one when the field is opened again.
- **For section 35c:** call `afterInput` at every `input`, also during a composition, with the field's `value` and `selectionEnd`. Set the field's `value` only when it differs, since a changed one ends a composition. Write a text to the notebook's unsaved one only after an `input`: `storedText` of a text that nobody touched has `\n` where the stored one had `\r\n`.
- **What ends a mention although nobody changed its letters:** taking a letter away and undoing it, a drag across it within the field in WebKit, and an input method of WebKit's that takes its word away and puts it back. The tint goes, so it shows; the popup can mention the entity again.

### 35c. feat(client): show a mention by its title in the sheets' fields

Branch `feat/517-mention-in-sheets`, on 35b. Refs #517. Done: [#600](https://github.com/pvliesdonk/whatshisname/pull/600).

A field of its own, `MentionField.svelte`, for the first entry and the correction of an entry.

- **The tint is a layer behind the textarea,** with the same text, whose mentions are tinted; the textarea's own ground is then transparent. A mention gets no padding, which would move the text after it. In 600 random texts in Chromium and in Playwright's WebKit the layer was as high as the textarea, when it adds an invisible character after a final line break and only there.
- **Tested by its letters:** `client/e2e/mention-field.spec.ts` draws the letters of the field and those of the layer apart and compares the two pictures, with the sheet scrolled, at three widths and with wider text ([#580](https://github.com/pvliesdonk/whatshisname/issues/580)). In forced colours, which take the tint, a mention is underlined.
- **Safari on an iPhone** has rules of its own for a textarea (`line-break: after-white-space`, `-webkit-nbsp-mode: space`, 2 px of padding), which Playwright's WebKit lacks. WebKit's source says that both properties do to the layer what they do to the field, so the layer gets both there, and that a page's own padding replaces the 2 px: [Colouring words in a text area with a layer under it](../../design/reference/text-over-a-layer.md). That the tint lies right on a real iPhone is for the owner to see.
- **How it works:** [The look](../../design/look.md), A field with mentions.
- **For section 35d:** the bar's field has a style of its own, stops growing at a height and scrolls from there, so its layer has to follow its `scrollTop`; the sheets' never scrolls. The layer's padding is that of m3-svelte's field. The user's own text in the sheet with both versions (`BothTexts.svelte`) shows the stored form until then, over a sheet that shows titles.

### 35d. feat(client): show a mention by its title in every other field

Branch `feat/517-mention-in-fields`, on 35c. Refs #517. Done: [#601](https://github.com/pvliesdonk/whatshisname/pull/601).

The panel's bar, "Yours, not saved" of an entry and of a text that arrived before, and the read-only field on the lists for a text whose entity is gone. That last one shows "@Old Mill" without a tint.

- **One layer for two fields:** `MentionLayer.svelte` has what `MentionField.svelte` did, and takes the text area as a snippet, since the bar's pill is not m3-svelte's field.
- **The bar's layer follows its field's scrolling** on the `scroll` event, and has a scrollbar when the field has one.
- **A sheet's field takes its layer's height,** not the one m3-svelte's script gives it: since 35c it stayed as high as a long text in WebKit, once a short one took its place.
- **The layer's letters are drawn by the style sheet,** no longer written: tests that looked for a text on the page found it there too.
- **No field shows a token now,** but for one that was typed by hand, until it is saved or read back, and one that names no entity the way the server does. In a title and a summary it is text. The sample's fields show what was typed.
- **For section 35h:** the bar's field stands in `MentionLayer.svelte`, not in the bar itself, so a row above it goes in the bar's grid.
- **For sections 35e to 35h:** a field now has the `@` of each mention among its letters, "@The Old Mill", and that one asks nothing, also with the caret in or behind the mention. `MentionLayer.svelte` gives out which letters are a mention, since section 35e.

### 35e. feat(client): know what is typed after an @

Branch `feat/517-mention-query`, on 35d. Refs #517. Done: [#602](https://github.com/pvliesdonk/whatshisname/pull/602).

Two modules without a component: what is asked, and what matches (`client/src/lib/view/mention-search.svelte.ts`, `client/src/lib/title-matches.svelte.ts`). How it works: [The look](../../design/look.md), What is typed after an @.

- **The query** is the text between the `@` and the caret, read from the input and the selection, not from keys. An `@` counts at the start, after a blank and after opening punctuation, so an e-mail address asks nothing. It ends at a line break, at `. , ; : ! ? ) ] }` and at a closing double quote, not at an apostrophe or a hyphen.
- **A bare `@`** shows the first 20 entities of the campaign's last read, without those of an archived list. From one letter on the server answers, through `TitleMatches`.
- **After an answer without matches** nothing more is asked while the text still begins with the one that matched nothing, so that a sentence typed on does not go to the server letter by letter. `TitleMatches` tells no matches from a failure for that. After signs alone it does ask again, since the server reads those in another way.
- **A blank right after the `@`** ends it, so "@ the mill" asks nothing.
- **Typing starts a search and a moved caret ends it,** so a tap in a text with an `@` in it asks nothing, and no answer comes in for another place.
- **During a composition** it asks as at any other time, since a phone's keyboard can compose every word it types.
- **For section 35g:** make one `MentionSearch` for each open field, with a `TitleMatches` of its own, and give no campaign once the login has ended.

### 35f. feat(client): make a chosen entity a mention in the text

Branch `feat/517-choose-mention`, on 35e. Refs #517. Done: [#603](https://github.com/pvliesdonk/whatshisname/pull/603).

The popup came to nine source files, so it was split before it was coded: what a choice does to the text, the popup in the sheets, and the popup in the bar. This is the first, without a screen. How it works: [The look](../../design/look.md), Choosing what an @ means.

- **`MentionOffer`** (`client/src/lib/view/mention-offer.svelte.ts`) has one field's `MentionSearch`, the entity that is selected, the keys, and the `@` that Esc closed it for. Nothing is selected at first, so Enter breaks the line.
- **The field's `choose`** (`MentionLayer.svelte`) puts the entity in by `execCommand('insertText')`, which keeps the undo, and knows that the letters are a mention: letters alone never become one. After an undo and a redo they are letters only, which is left so.
- **In the middle of a composition** Chromium keeps every letter. What an iPhone's input method does can only be seen on one.
- **For section 35g:** make one `MentionOffer` for each open field, with `shown.choose`. Call `typed` after each input, `moved` at each `selectionchange`, `pressed` at each `keydown`, and `stop` when the field loses focus or is being saved. A row calls `choose`. Call `moved` too once the text was changed from outside, as when it was sent: the offer remembers by its place which `@` Esc closed it for.

### 35g. feat(client): offer the entities that match after an @ in a sheet

Branch `feat/517-popup`, on 35f. Refs #517. Done: [#606](https://github.com/pvliesdonk/whatshisname/pull/606).

The popup, `MentionPopup.svelte`, in the fields of `SheetEntry.svelte`. How it works: [The look](../../design/look.md), The popup after an @.

- **What the search needs** comes through a typed Svelte context that `+page.svelte` sets (`setMentionSource`), read at each use: the campaign, its lists and whether the login has ended. A field without it offers nothing.
- **Its place is in the flow,** above Cancel and Add, with the line of the `@` scrolled clear of it.
- **A row keeps the focus in the field** by preventing `mousedown`. Back is not caught.
- **For a screen reader** a textarea may have no role but `textbox`, and no `aria-expanded`. So it gets `aria-autocomplete`, `aria-haspopup`, `aria-controls` and `aria-activedescendant`, and a polite line says how many match. axe exempts a list that scrolls from its rule on keyboard access only under a `combobox`. The list and its options have `tabindex="-1"`, so axe leaves that rule undecided, not passed, and `client/e2e/mention-popup.spec.ts` answers it.
- **The threat model's T25** is extended: what follows an `@` now goes to the server as it is typed.
- **For section 36:** "Create" is a second group of options, and there the search goes on without matches. The popup shows nothing while there are none, so that changes too.
- **For section 35h:** a field offers only where its caller takes `onoffer`, and that caller shows the `MentionPopup`, calls `stop` when the text is being saved, and keeps the line of the `@` (`[data-asked]` in the layer) in sight, also when the visual viewport is resized. The list's height comes from `--sheet-room`, which the bar does not have.

### 35h. feat(client): offer the entities that match after an @ in the bar

Branch `feat/517-popup-in-bar`, on 35g. Refs #517. Done: [#608](https://github.com/pvliesdonk/whatshisname/pull/608).

A row above the field in the bar's grid, and the popup in "Yours, not saved" beside another version (`BothTexts.svelte`), which has no `SheetEntry`. How it works: [The look](../../design/look.md), The popup after an @.

- **What keeps the line of the `@` in sight** is in `client/src/lib/view/mention-sight.svelte.ts`: `whileOffered` for the bar, which scrolls its own field, and `keepClearOfFoot` for a sheet, which moved there from `SheetEntry.svelte`.
- **The list closes behind the click** (`closeOnLeaving` in `MentionLayer.svelte`). In 35g it closed as the field lost the focus, which moved "New entity instead" and the question's answers away under the mouse, so that the click was lost. This mends it in the sheets too.
- **In the bar the list gives way,** down to a row, by its row in the grid of `EntryBar.svelte`, which also sets `--popup-room` for its greatest height.
- **For the owner to try** on an iPhone, once 35c and this one run.

### 36. feat(client): create an entity from a mention

Issue #517, in eight pull requests, 36a to 36f with 36c and 36f in two. What they have to do together stands above, in the notes for section 36. What sections 35e to 35h leave them:

- **To use again:** `MentionSearch` finds the `@` and asks, `MentionOffer` has the selection and the keys, `MentionPopup.svelte` draws the rows, the context of `setMentionSource` has the lists, and `whileOffered` keeps the line in sight. One popup serves all five fields, so "Create" in it is in all of them.
- **The offer goes by the entities that match.** `MentionOffer` counts, selects and handles keys only while `entities` has some, `MentionPopup.svelte` shows itself only then, and so do `whileOffered`, the class `offers` in `EntryBar.svelte` and `offered` in `SheetEntry.svelte`. With nothing but "Create" to choose, each of them has to count that too. Since 36d they all ask `size` of `MentionOffer`.
- **When nothing matches the search stops asking** for the rest of the sentence (`#isKnownToMatchNothing` in `mention-search.svelte.ts`). "Create" would stand there for every word typed on after a loose `@`: settle when it goes. No answer from the server also gives no entities, and is not the same as no match.
- **"Create" is a second group of options** in the same `listbox`: each needs an id for `aria-activedescendant`, and a place in `aria-posinset` and `aria-setsize`. "To mention: 6" counts the entities only.
- **A choice puts in a mention of an entity that has no id yet.** `withMention` writes `@[e:<id>]`, and `typedText` and `partsAmong` read only that form (`MENTION` in `entry.ts`). `@[new:<key>]` needs its title beside the text, in the field, in what the browser keeps, and in both versions of `BothTexts.svelte`; without it a reload shows the token. Since 36c and 36c2 both read the token of a new entity too; `withMention` is left to 36f1.
- **A mention ends as soon as its letters change,** and an undo brings back the letters alone. So `new_entities` has to be worked out from the text as it is sent, not from what was chosen.
- **What was sent is compared to tell whether an earlier try arrived.** The entry that comes back has identifiers where the text sent has keys, so `arrivedAmong` in `journal.svelte.ts`, which looks for the text as sent, does not find it.
- **A row that scrolls out of sight** leaves axe undecided, not passed (The quality floor). `client/e2e/mention-popup.spec.ts` has to reach the new rows by the arrows too.
- **What stands above the list moves when it closes or changes height.** A press must keep the field's focus (`onmousedown` on the list), and the list goes only behind the click.

**The split.** The parts that save come first, so that nobody can make a mention that a later part has to save, show or bring back. Only 36f2 offers to make one.

**The token.** Until it is saved, a mention of a new entity is a token in the browser's text with the entity's list and title in it. So what is kept, sent again and compared stays one text. How it works: [The look](../../design/look.md), An entity that is still to be made.

**Choices** for 36c to 36f2, the agent's call where the owner said nothing:

- **"Create" stays** until a choice, a new line or closing punctuation, which is the owner's rule, and shows from the first letter or digit. Whether it should also go after six words is a question to the owner: `titleFrom` in `mention-search.svelte.ts` is the one place where such a limit fits.
- **It waits for the server,** which has to have answered for this `@`. From then on it stays in place and its title is always what is typed now, also while an answer is under way, so a tap makes what stands in the field. When the server cannot be asked nothing is offered, unless nothing matched a beginning of the text.
- **It offers every list in use,** in the campaign's order, as buttons of 44 px or more under "Create “old” in", last in the same scrolling list. The arrows go on into them from the entities, and nothing is selected at first. An option is named "Create “old” in Places". "To mention: 6" counts entities only, and says "No matches" for none.
- **The title** is what was typed, without blanks at its ends and with one space for a run of them. It is offered too when an entity has just that title.
- **The mention has the tint of any other, with a dashed underline** until its entity is made. A reload brings it back. Changing its letters ends it, and nothing is made. Undo brings back what was typed, and doing it again gives plain letters.
- **The same name and list chosen again in one text** is the same entity, whatever its capitals. Another list makes another entity. The popup does not list entities that are not saved, so two texts that are not saved can each make one.
- **For the owner to see on an iPhone:** that the keyboard stays when a list is tapped, and that the dashed line lies right.

#### 36a. feat(client): save the entities an added text mentions with it

Branch `feat/517-new-mentions-added`, on 35h. Refs #517. Done: [#609](https://github.com/pvliesdonk/whatshisname/pull/609).

`client/src/lib/new-mentions.ts` has the token. `addText` and `addEntity` send what it stands for, and `UnsavedText` and `UnsavedEntity` learn which entities an earlier try made.

- **For section 36b:** `asSent` gives a correction's text and `new_entities` too. `findMade` in `journal.svelte.ts` and `madeBy`, `madeIn` and `withMade` in `new-mentions.ts` do for a correction what they do for a text that is added.
- **For section 36c:** `cut` in `new-mentions.ts` finds the token.
- **For section 36f1:** `newMention(list, title)` gives the token to put in.
- **For section 36f2:** the stand-in for the server in `client/tests/support/campaign.ts` makes the entities of `new_entities` for a corrected entry since 36b, and for a text that is added since 36f2.

#### 36b. feat(client): save the entities a corrected entry mentions with it

Branch `feat/517-new-mentions-corrected`, on 36a. Refs #517. Done: [#610](https://github.com/pvliesdonk/whatshisname/pull/610).

`correctEntry` sends what the token stands for. `UnsavedEntryCorrection` has the `request_id` for it, kept with the correction as `adding` in `unsaved-fields.svelte.ts`, and learns which entities an earlier try made. That such a try arrived becomes what the page already does for a refused correction: it goes over the user's own words by itself, or shows both versions.

- **For section 36c:** both versions of an entry (`versionsOfEntry` in `entry-versions.ts`) can have the token in the user's own, which is in a field.
- **For section 36f2:** no request has the token in it any more, whichever field it is in.

#### 36c. feat(client): show a mention of an entity that is still to be made

Branch `feat/517-new-mention-shown`, on 36b. Refs #517. Done: [#611](https://github.com/pvliesdonk/whatshisname/pull/611).

Where a text is read and not typed: the sheet with both versions, outside its field. `partsAmong` gives a new kind of part, `newMention`, and `MentionedText.svelte` draws it by its title.

- **For section 36c2:** the part has the `token` letter for letter, which `storedText` has to give back. `withTitles` in `+page.svelte`, which names a text whose entity is gone over the lists, goes through `typedText` too.
- **For the owner:** a screen reader reads the title alone. Whether it should say that the entity is still to be made, and in what words, is open.

#### 36c2. feat(client): show an entity still to be made by its name while typing

Branch `feat/517-new-mention-typed`, on 36c. Refs #517. Done: [#614](https://github.com/pvliesdonk/whatshisname/pull/614).

The same in every field: `typed-mentions.ts` takes the `newMention` part for a mention, "@The Dam", and `MentionLayer.svelte` draws the tint and the dashed line with it. In forced colours the layer now lies over the field, since Chromium hid the underline of every mention there.

- **For section 36f1:** a mention in a field knows whether its entity is there (`isMade` of `TypedMention`). `withMention` puts in one of an entity that is there, and has to learn to put in the other.

#### 36d. refactor(client): have the offer say how much it offers

Branch `feat/517-offer-size`, on 36c2. Refs #517. Done: [#617](https://github.com/pvliesdonk/whatshisname/pull/617).

`MentionOffer` has `size`, how much there is to choose from. The field's attributes and keys, the list, the room it gets in the bar and the line with the `@` go by it, and no longer by how many entities there are. Nothing changes for the user.

- **For section 36f2:** count "Create" in `size`, and all of these follow. `selected`, `#go`, `rowId` and `choose` of `MentionOffer` still know entities only, and so does the line "To mention: 6", which is to count no more than those.

#### 36e. feat(client): know when a typed name can become an entity

Branch `feat/517-name-to-create`, on 36d. Refs #517. Done: [#618](https://github.com/pvliesdonk/whatshisname/pull/618).

`MentionSearch` has `newTitle`, the title that what is typed after an `@` gives a new entity, or nothing. It asks the server no more than before. How it works: [The look](../../design/look.md), What is typed after an @.

- **For section 36f2:** `newTitle` says nothing of the lists: without a list in use there is nothing to offer.

#### 36f1. feat(client): put a mention of an entity to be made in a text

Branch `feat/517-new-mention-put`, on 36e. Refs #517. Done: [#619](https://github.com/pvliesdonk/whatshisname/pull/619).

`withMention` in `typed-mentions.ts`, and the `choose` of a field in `MentionLayer.svelte`, take an entity that is still to be made too, as its list and its title. The same name and list chosen again in one text is the same entity, whatever the capitals, and shows as the first one does. No user could reach it before 36f2.

- **For section 36f2:** `MentionOffer` gets its `choose` from `offerHere`, and passes on entities only. "Create" gives it `{ list, title }`, with `newTitle` of the search.

#### 36f2. feat(client): create an entity from a mention

Branch `feat/517-create-from-mention`, on 36f1. Closes #517. Done: [#620](https://github.com/pvliesdonk/whatshisname/pull/620).

`mention-offer.svelte.ts` has options of two kinds, for what is selected, the arrows, the ids and a choice. `MentionPopup.svelte` draws "Create “old” in" with its lists. Then the texts, the stand-in for the server, the browser tests, the quality floor and `look.md`.

- **To test, beside the behaviour:** `size` while the offer is closed and while it is open, with options of either kind and of both; that "To mention: 6" leaves "Create" out; that "Create" appears with an answer that brings no entities (the tests of `newTitle` do not run as Svelte does in a browser, so they do not show that it is reactive); and that the sheet scrolls to the line with the `@`. Before 36f2 nothing failed when `offered` in `SheetEntry.svelte` was 0.

### 37. The sample page goes

Every screen runs on the campaign, so the sample, its data and its page go. Most browser tests of Back, the history and the tablet layout ran on the sample, though the notebook's own page shares that code, so the tests move first, in a pull request of their own.

#### 37a. test(client): run the sample's browser tests on the notebook's own page

Branch `test/502-tests-on-page`, on 36f2. Refs #502. Done: [#621](https://github.com/pvliesdonk/whatshisname/pull/621).

The tests of `client/e2e/sample.spec.ts` move to `client/e2e/screens.spec.ts`, which gives the notebook's page a campaign of its own; `page.spec.ts` was too long to take them. The sample's tests in `safe-areas.spec.ts` and its states in `quality-floor.spec.ts` move to the notebook's page in place. A test or state that another one held already goes, once a change that breaks the behaviour was seen to fail that other one. What the sample's component test held of the one answer that settles the bar and both sheets is in the component test of the notebook's page too. No file of the client but tests changes.

- **For section 37b:** `sample.spec.ts` holds one test, that the sample's address shows its page. The sample's component test and that of its data are as they were, and hold nothing else that stays.

#### 37b. refactor(client): remove the sample page

Branch `refactor/502-remove-sample`, on 37a. Refs #502. Done: [#624](https://github.com/pvliesdonk/whatshisname/pull/624).

- **What goes whole:** `client/src/routes/sample/`, `client/src/lib/sample/` with its entry in `REUSE.toml`, `client/e2e/sample.spec.ts`, and `sample_notice` in `client/messages/en.json`.
- **What only it used:** `CampaignView` in `client/src/lib/view/types.ts`, with `entrySession`, `askSession` and `nextSession`. `SessionView`, `EntryPart` and `EntryView` stay: the screens take them.
- **What only names it:** the addresses `#/sample/…` in the tests of `EntityList` and `MainScreen`.
- **The documents:** `README.md`, `architecture.md`, `look.md`, `roadmap.md`, and the reference pages on hash navigation, component tests and static testing. What a reference page observed on the sample stays, as what was observed then.
- **What an old address does:** `#/sample` is the notebook's page now, which takes `sample` for an entity's identity and says that there is no entity to show, over the lists. `#/sample/<id>` has no page, and shows SvelteKit's own "404 Not Found", as every address of two parts does.

#### 37c. refactor(client): require what only the sample page left out

Branch `refactor/502-required-inputs`, on 37b. Refs #502. Done: [#627](https://github.com/pvliesdonk/whatshisname/pull/627).

- **What goes:** a bar without a menu (`TopBar`); the paths in `EntryBar`, `EntityPanel` and `NewEntitySheet` for a caller that saves nothing, which clear a field or close the sheet by themselves; the paths there for a caller that gives no entities, no matches, no address for a mention or nothing to say of the journal; and in `SessionSheet` what stands in for a caller that gives no `follows`, `start` or `oncancel`; with the tests that hold them. These inputs become required. `NewEntitySheet` has no `list` any more: what is typed holds the list chosen. `EntityPanel` takes what its bar needs all together or not at all, and always shows its journal's section.
- **What stays optional:** an input that is left out for a user without a member, while the campaign has no session, or while there is nothing to give yet, such as the entries of a journal that is still being read. `hasMentionSource` stays too: without a page around it a field offers nothing for an @.
