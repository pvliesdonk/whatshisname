# How the notebook's API looks and behaves (#391)

Status: agent-authored, 23 December 2026, from the owner's answers in the conversation that researched it. The agent put 17 numbered questions to the owner in two rounds, each with a recommended answer (the round comments on [#391](https://github.com/pvliesdonk/whatshisname/issues/391)). The owner agreed to each as proposed, except where their words are quoted. Working the answers out against each other raised three more. The owner answered them on 23 December 2026: "18, 19 agreed", and refused Q20 (§14). The wording and the details below the level of the answers are the agent's; §15 lists what the owner was not asked. Issue: #391, milestone Storage and the API.

The owner approved this page on 23 December 2026, and its decisions are recorded in [0015](../../decisions/0015-api-resources.md) (resources), [0016](../../decisions/0016-writes-that-meet-and-repeat.md) (writes), [0017](../../decisions/0017-one-format-for-errors.md) (errors), [0018](../../decisions/0018-shape-of-a-change.md) (the shape of a change, and positions) and [0019](../../decisions/0019-programs-and-permission.md) (programs and permission). Nothing of it is built. Once a feature builds a part, that part is described in `docs/design/`.

It builds on these and repeats none of them:

- **The terms:** the [ontology](../../design/ontology.md).
- **What is recorded and worked out:** the [model page](2026-12-19-domain-model.md), sections 2 and 3.
- **How it is stored and written:** the [storage design](2026-12-22-storage-design.md).
- **What a user sees:** the [flow page](2026-12-20-capture-flow.md).
- **The evidence:** the pages under [`docs/design/reference/`](../../design/reference/index.md), cited where they decide something.

## 1. The shape

The API serves **resources**: a campaign, an entity with its journal, a session, the purse. It has no answer made for one screen (Q1). The owner: "We don't know what kind of screens we want to make in the future". The page in the browser is one client of it, and a program outside the browser uses the same routes.

- **A resource carries what is worked out about it.** A session carries its number, an entry carries who wrote it, the purse carries its totals. A client works out none of these (Q14).
- **A resource is not a table.** An entity comes with its entries, a transaction with its amounts.
- **A fact that the clock changes is served as the moment at which it changes**, not as a yes or no that is wrong an hour later. The latest session carries the moment from which a new entry asks "Start session N+1, or add to session N?" (flow page, section 3).

## 2. Addresses, identifiers and names

- **Everything in a campaign sits directly under it** (Q3): `/api/campaigns/{campaign_id}/entities/{entity_id}`, `/api/campaigns/{campaign_id}/entries/{entry_id}`. There is no deeper nesting, so moving an entity does not change its address. A thing asked for under another campaign is not found.
- **An identifier is a UUID as text** (decision [0010](../../decisions/0010-identifiers-and-moments.md)). A client stores it and never reads anything from it.
- **Readable addresses may come later, as an alias.** The owner: "ideally we would have recognizable urls. I understand the difficulty though. So this, with maybe an alias later". An alias would lead to the same resource, whose own address stays the one with the identifier. None is built.
- **Names** are the ontology's words in `snake_case`: collections in the plural (`entities`), fields as storage names them (`list_id`, `done_session_id`).
- **Moments** are UTC text, `YYYY-MM-DDTHH:MM:SS.sssZ`. **Dates** are `YYYY-MM-DD`.
- **There is no API version in the address** (Q15; §12).

## 3. Reading

Every answer that reads the notebook's data has one envelope:

```json
{
  "position": "<opaque text>",
  "data": { "id": "…", "title": "The hooded stranger", "…": "…" }
}
```

`data` is one resource, or an array of them for a collection.

### Position

- **`position` says up to which change the answer is true** (Q10). It is read in the same database transaction as the data.
- **It holds the generation and the number of the latest change** (decision [0014](../../decisions/0014-backups-and-restores.md)), as one piece of text that a client only hands back.
- **A position can be unknown**: its generation is not the current one, after a restore or a stop that was not clean, or its number was never handed out. The client then has to read afresh (§5, §7).

### Text and mentions

A text is sent as it is stored, with its mention tokens `@[e:<id>]`, and beside it a list of the entities it mentions, each with its identifier and present title (Q2). A client shows the title in place of the token. A client that edits the text sends the tokens back.

### Collections

- **A campaign's lists, sessions and entities come whole** (Q9), and so do its members, marks and transactions. Entities come without their journals.
- **The history and search results come in pages.** Such an answer has a third member, `next`: text to send back as the parameter `cursor`, or null on the last page. Its content is the server's business.

## 4. Writing

**A write does one or more of three things**, and carries for each what makes it safe for two people to write at once and for one request to arrive twice.

| It | Carries | Because |
|---|---|---|
| adds something | `request_id` | Nothing in the request itself tells a repeat from a second, equal addition |
| changes what exists | `based_on` | The change must not overwrite one the user has not seen |
| starts a session | `follows` | It names the session it follows (flow page, section 3), which settles both |

A write that does two of them carries both. Text that starts a session has `request_id` and `follows`. A corrected entry that also creates an entity from a mention has `based_on` and `request_id`: the stored text then has another token than the one sent, so a repeat cannot be recognised by its text.

### Which write is which

The addresses are under `/api/campaigns/{campaign_id}`. Each milestone may adjust a name when it builds the route; what a write does and carries is the convention.

| Write | Request | It |
|---|---|---|
| Add an entity, with an optional first entry | `POST /entities` | adds |
| Add text to a journal's entry for a session | `POST /entities/{entity_id}/journal/append`, and `POST /journal/append` for the campaign's own journal | adds |
| Correct a title or summary, move to another list or parent, mark as done or not | `PATCH /entities/{entity_id}` | changes |
| Correct an entry | `PATCH /entries/{entry_id}` | changes |
| Delete or restore an entity | `POST /entities/{entity_id}/delete`, `…/restore` | changes |
| Undo a change | `POST /changes/undo`, whose `based_on` is that change's own position | changes |
| Start a session | `POST /sessions/start`, or inside a write of text | starts a session |
| Add a session that was missed | `POST /sessions` | adds |
| Correct a session, take one back | `PATCH /sessions/{session_id}`, `POST …/take-back` | changes |
| Add a transaction | `POST /transactions` | adds |
| Correct or remove a transaction | `PATCH /transactions/{transaction_id}`, `POST …/remove` | changes |
| Add a picture to an entry | the Pictures milestone decides how the bytes travel | adds |
| Remove a picture, or change the order of an entry's pictures | an action on the picture or the entry | changes |
| Add a list, member, mark, coin kind or character | `POST` to its collection | adds |
| Correct or archive one of those, end a character | `PATCH`, or an action | changes |
| Give a member a mark, or take it back | an action on the mark | changes |
| Correct or archive the campaign | `PATCH` on the campaign itself | changes |

Making a campaign (`POST /api/campaigns`) adds. Who may do that is for Campaigns and their setup.

- **A correction sends only the fields it changes** (Q17). A field left out stays as it is; a field sent as null is emptied, where the model allows that.
- **An action has an address of its own**, always with `POST`. Deleting is an action and not the method `DELETE`, because a deleted entity still exists and can be restored.
- **What belongs together travels in one request** and becomes one change: a new entity with its first entry, the entities created from mentions in a text, and the session a first entry starts. In the request, a mention of an entity that does not exist yet is the token `@[new:<key>]`, whose key names one of the request's `new_entities`. The server replaces it with the real token.
- **The answer to a write** is the envelope of §3 with the resource as it now is, and the position after the change: 201 when it added something, 200 otherwise.

### Adding: `request_id`

The need: after a lost connection a save must not happen twice (flow page, section 5). A browser can cause this without the page's code: Chromium sent a POST a second time by itself when a reused connection broke ([reference](../../design/reference/recognising-a-repeated-request.md), What browsers do by themselves).

The owner asked of the first proposal, a header on every write with a table of its own, "can this not be done simpler?", and agreed to a value sent only by writes that add, stored on the change with a fingerprint of the content (Q7). In detail:

- **`request_id` is a random UUID the client makes.** It belongs to the unsaved text, not to the form: it is kept with that text across a reload, and replaced by a new one once the server has confirmed the save. A field that stays open for a second addition therefore uses a second one.
- **The client keeps the whole request, and sends the same one again** while the user changes nothing. A phone that has meanwhile learned of a new session does not alter the request it is repeating.
- **The server stores it on the change the write makes**, with a fingerprint of the request: its method, its address and its body. No separate table is needed.
- **The same value from the same user again does nothing** and is answered with 200 and the resource as it is now. If that resource has been removed since, the answer is the error `saved-and-removed`: the save did arrive, and there is nothing to retry.
- **The same value with another request is refused** (`request-id-reused`), with the resource as it is now and the position of that answer. This is the retry of a text that was edited, or given to another entity, after a failed save that had in fact arrived. Treated as a plain repeat, the edit would be lost silently. The client can offer it as a correction, or as a new addition elsewhere.
- **Only a write that was committed is remembered.** One that was refused or failed can be sent again with the same value.
- **It is looked up before the content is checked against the notebook**, so a repeat is recognised although its session or list has changed meanwhile.

It is a device of storage and not a fact the model records, so it does not appear in the history (§6).

### Changing: `based_on`

- **`based_on` is the `position` of the read the user started from.** One value covers every field and every kind of thing, and no resource needs a version of its own. Correcting without it is refused.
- **A correction is refused per field** (Q6): only when a field it would change was changed after that position. That includes a field it changes without naming it: moving an entity to another list also clears its parent. Two people correcting an entity's title and its summary do not meet.
- **The refusal is 409**, `changed-since`, with each refused field's present value and the position at which that was read. The client shows both texts (flow page, section 2), and sends the user's choice based on that new position, so a third change in between is refused again. Nothing of the refused request is saved. 412 is for conditions in a request's header fields, which this is not ([reference](../../design/reference/http-conditional-requests.md), 412 or 409).
- **A field that already has the value sent is no conflict** and changes nothing. If nothing is left to change, the answer is 200 and no change is recorded. Without this rule, a correction whose answer was lost would be refused on its retry, showing the user their own text twice. RFC 9110 allows the same for `If-Match`, and warns against it only for things like counters (Q18).
- **A field that was changed and changed back counts as changed**, so a late repeat cannot redo what someone reversed.
- **With an unknown position** the server cannot tell what the user had seen, so it refuses every field that differs, in the same way.
- **An action follows the same rule** for the fact it changes. Deleting what is already deleted succeeds and records nothing. An undo is based on the change it undoes: it is refused when a field that change altered was altered again since, and an undo that arrives twice finds everything as it would leave it and succeeds. What a user is offered after a refusal is for Nothing is lost.

### Starting a session: `follows`

A start names the latest session the client knows, or null for none, and the starting phone's date.

- If that session is still the latest, the server makes the next one.
- If exactly one session has been started after it, that is the one meant: the server uses it and makes none. Two phones that start at the same moment get one session (flow page, section 3), and so does a start that arrives twice.
- In any other case, two sessions further on or with the named session taken back, the start is refused (`session-moved-on`) with the latest session. Text would otherwise land in an evening that is over.
- A start that carries text is refused in the same way when the one session it means started 20 hours ago or more, so that the phone asks (the owner, 27 December 2026, [#637](https://github.com/pvliesdonk/whatshisname/issues/637)). A start by hand still gets that session.

A start by hand carries no `request_id`. If its answer is lost and another phone starts the session after it before the retry, the retry is refused although the first attempt worked. Nothing is lost by that: such a start holds no text, and the refusal shows the latest session, from which the user can go on. A start inside a write of text has the text's `request_id`, so its retry is recognised first.

A write of text either names its session or carries such a start.

## 5. Errors

- **Every error has one format**, RFC 9457 problem details, as `application/problem+json` (Q4). That includes the existing refusals (not logged in, a forged request, no logout), an unknown address, a wrong method, a body that is too large and a failure of the server itself. FastAPI produces three formats today ([reference](../../design/reference/http-api-errors.md), What FastAPI answers by default).
- **Outside `/api`** the refusals stay as they are: those answers are for a browser opening a page.
- **`type` says which error it is.** It is a fixed address in the repository's documentation, ending in a short name such as `changed-since`; once released it does not change. An error that says no more than its status has `about:blank`.
- **Each client writes the text a user reads**, from the type (Q5). `title` and `detail` are English, for whoever builds a client.
- **An error never repeats what was sent.** FastAPI's own 422 returns the refused input, a password field included. The notebook's names the place and the kind of each mistake, in a member `errors`.
- **Every error has a body**, so that a client always learns its type.
- **An unknown address under `/api` is always a 404 error**, also for a browser's navigation, which today gets the client's page with 200.

The types this design needs:

| Status | `type` ends in | When |
|---|---|---|
| 401 | `not-logged-in` | No live login session, or a token that is not accepted |
| 403 | `forged-request` | [Login](../../design/login.md), Forged requests |
| 403 | `not-a-member` | A write in a campaign where the user has no member |
| 404 | `about:blank` | No such address, or no such thing in this campaign |
| 409 | `changed-since` | §4 |
| 409 | `request-id-reused` | §4 |
| 409 | `session-moved-on` | §4 |
| 409 | `not-possible` | A rule of the model refuses it: a purse below nothing, a parent in a cycle, taking back a session that something names. A member `rule` names which |
| 410 | `saved-and-removed` | §4 |
| 410 | `position-unknown` | Reading the history from an unknown position, or undoing a change at one |
| 422 | `invalid-request` | The request does not fit the description |
| 503 | `login-service-unavailable` | §9 |

## 6. A change

One shape serves the history, the live updates, undo and an export (Q10):

```json
{
  "position": "<opaque text>",
  "moment": "2026-12-23T20:14:07.312Z",
  "made_by": { "user_id": "…", "name": "Anna" },
  "things": [
    {
      "kind": "entity",
      "id": "…",
      "removed": false,
      "changed": ["title"],
      "value": { "list_id": "…", "title": "The hooded stranger", "…": "…" }
    }
  ]
}
```

- **`made_by` is null** when the notebook itself made the change. Its `name` is the present name of that user's member in the campaign, or null when there is none. It is the one part that can differ between two readings, and is there so that a change says who made it without a second request.
- **`things` has every thing the change touched**, each whole, as the change left it. That is what a version is (ontology, Version).
- **`value` holds recorded facts only.** Facts worked out from other things, such as a session's number or the present title of a mentioned entity, would become untrue later, and a change never changes.
- **`changed` names the fields that differ from the version before**, all of them for a new thing. The server works it out, so that a history view need not compare. Unlike the facts above, it stays true.
- **`kind` is one of** campaign, list, session, entity, entry, picture, coin_kind, transaction (with its amounts), member, character, mark and mark_held. A picture's bytes are not in the change; its address is. A client ignores a kind it does not know.
- **There is no label** such as "moved" or "restored" (ontology, Change).
- **It is readable outside the app**: it is plain JSON in the ontology's words, and needs no other file but the things its identifiers name. Whether the export carries the history stays with Taking it with you.

None of the five published change feeds that were read sends the state before as well as after ([reference](../../design/reference/published-change-feeds.md)). The state before is the thing's previous version, which its own history gives.

## 7. Reading the history, and live updates

- **`GET /api/campaigns/{campaign_id}/changes`** gives the campaign's history, newest first, in pages. With `after=<position>` it gives what came after that position, oldest first. `GET …/entities/{entity_id}/changes` gives one entity's. The notebook's own history, which holds users first seen, gets no address: whether every user may see the list of users is open (model page, section 10).
- **The live updates are the same changes over server-sent events**, at an address of their own, with the position as the event's id (decision [0006](../../decisions/0006-one-change-log.md)).
- **An open screen reads again what it shows** when a change arrives (Q19). One change can alter facts on things it did not touch: renaming an entity changes the titles shown in every entry that mentions it, and a new session changes numbers. A client that patched its own copy would have to know those rules, which live in the server. The change says who did what; the resources say what is now true.
- **An unknown position** gets 410 on a read. On the stream it gets a normal answer whose first event says to start over, since any other status ends a browser's `EventSource` for good (decision 0006).

Decision 0006 left to Live between devices whether an event carries the change or only a position. This page answers that: it carries the change. When a long gap gets a fresh read instead of a replay stays there, and so does what happens to an open stream when its login ends.

## 8. Who may do what

- **The login check stays in front of everything** (Q11), as it is built.
- **Being a member is checked in one place**: a dependency on the router that every campaign route hangs on. It lets a safe method pass and refuses any other without a member in that campaign.
- **It takes `campaign_id` explicitly from the path.** Declared loosely, on a route without that part FastAPI silently reads it from the query, so that the caller chooses which campaign is checked ([reference](../../design/reference/fastapi-shared-checks.md), A check that reads a path parameter).
- **A test walks every route** and fails when one that can change something is without the check. Routes outside a campaign are listed by name with a reason, such as logging out.
- **It is the place where a later model would go.** Who may do what beyond being a member stays postponed ([#328](https://github.com/pvliesdonk/whatshisname/issues/328)); showing a user only their own campaigns would be a rule for the same dependency.

## 9. A program outside the browser

This is OAuth 2.0 as the standards describe it, with the login service as the authorization server and the notebook's API as the resource server. The notebook adds no step or rule of its own. The owner, on a rule the agent had proposed here: this "is a typical oauth flow that you should not be inventing yourself" (Q20). The evidence is in the [reference](../../design/reference/program-access-tokens.md).

| Part | Follows |
|---|---|
| A program without a browser gets a token | the device grant, RFC 8628 |
| A program with a browser gets a token | the authorization code grant with PKCE, RFC 8252 |
| It asks for a token for the notebook | `resource`, RFC 8707. The notebook's identifier is its public address followed by `/api` |
| It sends the token | `Authorization: Bearer`, RFC 6750 |
| The server checks the token | introspection, RFC 7662, on every request (Q12), as the client the notebook already is at the login service |
| The token must be meant for the notebook | its audience, RFC 9700 §2.3 |
| Who the person is | the token's issuer and subject, OpenID Connect Core §5.7 |
| A token without a person is refused | RFC 9700 §4.15: a client must not pass for a person. Authelia gives such a token the client's own id as its subject |
| A refusal | 401 with `WWW-Authenticate: Bearer` and at least one parameter, `error="invalid_token"` when a token was sent, RFC 6750 §3. Today's 401 lacks the header |
| Where to get a token | protected resource metadata, RFC 9728, below |

- **A program acts as a person, with that person's permissions** (Q12). The issuer and subject are what the web login identifies a user by, so both lead to the same user. A user first seen through a program is made in the same way as one first seen through the web login.
- **The operator registers the program** with the login service, since Authelia offers no way for a program to register itself.
- **When the login service does not answer**, or refuses because of too many requests, the program gets 503. Nobody using a browser notices, because a login session does not depend on it.

### Token and cookie

- **With a bearer token, only the token counts** (Q13). The cookie is not looked at, also when the token is refused. Another scheme in `Authorization` does not count as a token, since a proxy or browser may add one by itself.
- **So the forged-request check is skipped for a request whose user came from a token.** A browser never adds one by itself, and the cookie that it does add has no effect.

### Finding out how, from the description

- **The API's description names both ways to log in**: the cookie, and the login service by the address of its discovery document, which lists the device grant's address. OpenAPI 3.1 cannot describe that grant itself.
- **A dependency on every route that needs a login declares this**, with the 401 and 403 it can give, because a check in a middleware leaves nothing in the description.
- **The metadata document** names the notebook's identifier and its login service. RFC 9728 §3.1 puts it on the host, before the path: for `https://example.org/tracker/api` at `https://example.org/.well-known/oauth-protected-resource/tracker/api`. A proxy that passes on only `/tracker` has to pass on that address too, which the README says once it is built. The 401 does not point to it, because a client that comes that way must refuse a document whose identifier is not exactly the address it called (§3.3), and the API has many addresses.

### What is not certain

- **That Authelia gives a program and the web login the same subject** follows from its documentation and source and was not run. It holds unless the operator registers one of them with a sector identifier of its own. It is settled by registering a test program and logging in once, when [#278](https://github.com/pvliesdonk/whatshisname/issues/278) is built.
- **A refresh token also counts as active at Authelia**, whose answer does not say which kind a token is. A program that sent its refresh token by mistake would be let in as the same person. The threat model takes this in when #278 is built.
- **Anybody who reaches the server can make it ask the login service**, by sending made-up tokens. If the operator limits how often that may be asked, such tokens can use the allowance up, and programs then get 503. The server does not know a caller's address behind the proxy, so it cannot limit them itself; the proxy can. Addresses that are open without a login never ask. This too goes to the threat model with #278.

## 10. Rules of the domain

Every rule sits in the server's domain layer (Q14), which knows nothing of HTTP or the database. That covers the purse's totals, session numbers, the 20 hours, who wrote an entry, and the order of a list.

- **The purse's totals leave the client**: `client/src/lib/domain/purse.ts` goes, with its tests, when The purse is connected to the API.
- **The screens' input shapes are not what the API serves** (Q1). They were made from sample data before this design, and connecting each is rework: names become `snake_case`; an entry's text arrives with tokens and a list of mentions, not as parts; sessions are named by identifier, with their number beside it; one large answer for the campaign becomes several resources. `client/src/lib/view/types.ts` then goes, in favour of the types generated from the description.

## 11. How the conventions are checked

No separate linter for the description is used (Q16). Two kinds of test hold the conventions.

**Our own tests** walk the routes and the description, and fail when:

- a route that can change something lacks the member check, or a route that needs a login does not declare it;
- the body of a write has none of `request_id`, `based_on` and `follows`, or one that adds has no `request_id`. Writes that touch none of the notebook's data are listed by name, such as logging out;
- a read's answer lacks the envelope, or an error has another format;
- a name is not `snake_case`, or a request accepts an unknown field;
- a route is outside `/api`, except the metadata document (§9), which is also open without a login.

They use FastAPI's `iter_route_contexts`. The present test for the `/api` prefix loops over `app.routes`, which does not see the routes of an included router; it moves to the same walk.

**Generated tests**, by Schemathesis (#22), send made-up requests to every route and compare each answer with the description. What the reference found decides how they are set up ([reference](../../design/reference/api-description-tests.md)):

- they run in process, with a fixed seed, against a notebook with known data, since made-up identifiers never reached a success;
- requests are read strictly, so that `false` is no number;
- each check that reports a planned refusal as a failure is adjusted for that one status, with the reason beside it.

They cannot tell whether a rule is right, only whether the answer fits the description. The rules keep their own tests.

## 12. Changing the API later

- **Changes only add** (Q15): a route, an optional field in a request, a field in an answer, an error type, a kind of thing in a change. A client ignores what it does not know.
- **A request with a field or parameter the server does not know is refused**, so that a typing mistake shows.
- **Removing or renaming breaks clients**, and is marked with `!` in the pull request's title. The page in the browser comes from the same image as the server, so an older one lives only until it is reloaded; a program outside does not have that.

## 13. Where this departs from earlier pages

| Page | Says | This page |
|---|---|---|
| Storage design, §2 | `change` has a number, a campaign, a user and a moment | Two more columns, `request_id` and `request_fingerprint`, both null for a change that adds nothing; unique per user (§4). Corrected there in this pull request |
| Flow page, §5 | How the server recognises a repeat is the feature's design | §4 |
| Flow page, §2 | A save is refused when the entry changed since it was opened | The same, per field for an entity, and not when the text already is what was sent (§4) |
| Decision 0006 | Whether an event carries the change is left to Live between devices | It carries the change (§7) |
| [Login](../../design/login.md) | Refusals are `{"detail": …}` | Problem details under `/api`, once built (§5) |
| `client/src/lib/domain/purse.ts` | The client works out the purse's totals | The server does (§10) |

## 14. Questions raised while writing

Working the accepted answers out against each other raised these. The owner answered them on 23 December 2026. No question is open.

- **Q18. A correction that arrives twice succeeds quietly when the text already is what was sent.** The agent told the owner, when asking Q7, that sending a correction twice gives the same result. Under the refusal of Q6 that is not so by itself: the second would be refused, because the first changed the field. Agreed: the rule in §4.
- **Q19. When a change arrives, an open screen reads again what it shows**, and does not patch its own copy from the change. Agreed, because worked-out facts elsewhere may have changed too (§7). It costs one or two small requests per change.
- **Q20. Somebody logs in once with a browser before a program can act as them.** Refused: "20 is a typical oauth flow that you should not be inventing yourself". The rule is gone, and §9 was rewritten to name the standard each part follows. That also brought in the metadata document of RFC 9728, which the agent had left out.

## 15. What the agent filled in without asking

- The envelope, and the names `position`, `data`, `next`, `cursor`, `based_on`, `follows`, `new_entities` (§3, §4). "Position" is decision 0006's word for a place in the history.
- That `based_on` is a read's position. The owner agreed that the client names the version it started from; a position names every version at once.
- That deleting is an action with `POST`, and every address in §4's table.
- That `request_id` belongs to the unsaved text and is renewed after each save (§4). The question said it is made when the form opens, which would have treated a second addition from an open field as a repeat.
- That members, marks and transactions come whole, as lists, sessions and entities do (§3).
- When a start of a session is refused (§4).
- That the notebook's own history has no address (§7).
- That a mark follows the same rule as a text when two people set it at once.
- The token `@[new:<key>]` (§4).
- The error types, and that their addresses are in the repository's documentation (§5).
- `changed` in a change (§6).
- Serving the moment at which the question about a new session starts (§1).
- That a program's login has no narrower permissions, such as read-only: Q12 says it has the person's.
- What happens when the login service does not answer, and that the 401 does not point to the metadata document (§9).

## 16. What it means for the roadmap

The agent's proposal, for refining Storage and the API ([#392](https://github.com/pvliesdonk/whatshisname/issues/392)). Each is one behaviour, beside the storage design's features (its section 14):

- every error in one format, the existing ones included (§5);
- the read envelope with positions, and `request_id`, `based_on` and the refusal per field in the write path (§3, §4), after the storage design's write path;
- the member check and the test that walks the routes (§8, §11);
- a program's login (§9, #278);
- the generated tests (§11, #22);
- reading the history (§7), whose stream is Live between devices'.

The milestone's acceptance asks for the machinery and the checks, not for each product milestone's routes. At least one real resource has to go through all of it to show that it works: the campaign with its lists, which the server makes itself (flow page, section 6), needs no screen.

**Decision records**, added once the owner approved the page: [0015](../../decisions/0015-api-resources.md) (resources), [0016](../../decisions/0016-writes-that-meet-and-repeat.md) (writes), [0017](../../decisions/0017-one-format-for-errors.md) (errors), [0018](../../decisions/0018-shape-of-a-change.md) (the shape of a change, and positions) and [0019](../../decisions/0019-programs-and-permission.md) (programs and permission).
