# Errors

What the server answers under `/api` when a request fails. Every such answer is an [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html) problem, `application/problem+json` (decision [0017](../decisions/0017-one-format-for-errors.md); [API design](../superpowers/specs/2026-12-23-api-design.md), section 5), except the answers under Not a problem, below. It is made in one place, `problem_response` in `whatshisname.api.problems`: its three exception handlers replace FastAPI's own ([reference](reference/http-api-errors.md), Replacing the answers), and the refusals of the login and of a forged request, which are answered in front of the routes, use it too.

This page is also where the address in a problem's `type` leads. **Neither this page nor a heading under Types may move or be renamed once released**: the address is part of the API, and `tests/api/test_problems.py` holds it. One was taken away: `not-a-member`, the 403 that a write by a user without a member got until [#681](https://github.com/pvliesdonk/whatshisname/issues/681). The owner decided that on 28 December 2026 ([#615](https://github.com/pvliesdonk/whatshisname/issues/615), Q5), since such a user now gets the 404 "There is no such campaign".

## What a problem holds

```json
{ "type": "about:blank", "title": "Not Found", "status": 404 }
```

| Member | Holds |
|---|---|
| `type` | Which error it is: an address on this page, or `about:blank` when the error says no more than its status. A client decides by it |
| `title` | What the type means, in English; for `about:blank`, the status's own phrase |
| `status` | The HTTP status again |
| `detail` | Left out unless there is more to say about this one occurrence, in English |

- `title` and `detail` are for whoever builds a client. Each client writes the text its user reads.
- **No error repeats what was sent**: `request-id-reused` shows only the entity that an earlier request of the same user added, wrote about, or corrected an entry of, or the member or the list it added, as every read gives them, and only when that user is part of its campaign; `user-has-a-member` shows the member that the user has in the campaign of the address, whose members the user who asks can read, and `username-waited-for` the member there who waits; `list-name-taken` shows the list in use there that has the name, and `list-archived` the archived list there that the request names; and `changed-since` and `session-moved-on` show what the notebook has now. And a failure of the server says nothing about itself: its traceback goes to the server's log only.
- A client ignores a member it does not know, and treats a `type` it does not know by its status.
- Every problem carries `Cache-Control: no-store`, and keeps the header fields its error came with, such as the `Allow` of a 405. The answer to a `HEAD` request has the same status and header fields.

## Errors without a type of their own

They have `about:blank`:

| Status | When |
|---|---|
| 404 | No such address under `/api`, to a user who is logged in: a browser opening it gets the 404 too, never the client's page. Without a login it is the 401 `not-logged-in`, as for an address there is. Or no such campaign, or one the user is not part of, both with the `detail` "There is no such campaign", on every route in one, but for an admin on those of its roster and on the correction of the campaign, unless that has the number of the first session in it ([API](api.md), Who may read and change a campaign), by which words the client knows to read the list of campaigns again ([The look](look.md), Part of no campaign), or no such entity in the campaign, to read, to correct or to add text to, with the `detail` "There is no such entity in this campaign", or no such entry to correct, with "There is no such entry in this campaign", or no such list there to add one to or to move one to, or for a new entity that a text mentions, with "There is no such list in this campaign", or no such entity there to put one below, with "The entity to put this one below is not in this campaign", which does not say whether another campaign has it, or no such session there to add text for, with "There is no such session in this campaign", or no such entity there as a text for an entry mentions, with "The text mentions an entity that this campaign does not have", which says neither which one nor whether another campaign has it. Also logging out under a login that has no logout, with the `detail` "This login has no logout" ([Login](login.md), Logging out) |
| 405 | The address does not take this method; `Allow` names one it does |
| 500 | The server failed. A login session that cannot be looked up, since the database cannot be read, is one: nobody knows then whether the login has ended |
| 503 | The notebook cannot save right now, mostly because another write holds the database for longer than ten seconds, or its disk is full: nothing was wrong with the request, and the same one can be sent again. For a write in a campaign the `detail` is "The notebook cannot save this right now; send the same request again" ([API](api.md), A route that writes). When logging out failed, the user is still logged in, and the `detail` says so ([Login](login.md), Logging out) |

Any other error a route or FastAPI raises as an `HTTPException` is answered the same way, with its text as `detail` when that adds something to the status. FastAPI itself does so for one more: 400 for a JSON body that is not UTF-8, or that has a whole number of more than 4,300 digits, which Python does not read.

## Types

### not-logged-in

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-logged-in`, status 401. The request has no live login session, because nobody logged in or because the login session ended ([Login](login.md), What is refused). Every address under `/api` can answer it, an unknown one included, except those open without a login.

### forged-request

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#forged-request`, status 403. The request may change something and does not show that the notebook's page sent it, so another site may have made the browser send it ([Login](login.md), Forged requests). A client avoids it by sending the header `X-Requested-With`.

### not-an-admin

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-an-admin`, status 403. Only an admin may do what the request asks, and the user is not one ([Login](login.md), Who is an admin). Logging in again or asking again does not change that; `/api/me` tells a client beforehand whether its user is an admin. The routes that answer it are those that are the admin's ([API](api.md), What only an admin may do).

### invalid-request

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#invalid-request`, status 422. The request does not fit the API's description. Every operation can answer it, since every one refuses a query parameter the description does not name for it (`RefuseUnknownParameters` in `whatshisname.api.parameters`): FastAPI ignores one, so that a typing mistake would go unseen ([API design](../superpowers/specs/2026-12-23-api-design.md), section 12). When there is such a parameter, `errors` lists only those.

One more member, `errors`, lists each mistake:

```json
{
  "type": "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#invalid-request",
  "title": "The request does not fit the API's description",
  "status": 422,
  "errors": [{ "place": ["body", "name"], "kind": "missing" }]
}
```

- `place` leads to the mistake: the part of the request (`body`, `query`, `path`, `header` or `cookie`), then names and, in a list, positions counted from 0. For a body that is not JSON, the number after `body` is the character where reading it stopped.
- `kind` is [Pydantic's name](https://docs.pydantic.dev/latest/errors/validation_errors/) for what is wrong, such as `missing`, `string_type` or `json_invalid`. The names come from the library, so an update of it can change one.
- Neither holds a value that was sent. A blank text that only the server's own rule finds has the `kind` of the pattern, `string_pattern_mismatch` ([API](api.md), Adding text to a journal), also in an entity's first entry. A text and `new_entities` that do not name the same new entities have the `kind` `value_error`, with the place of the object that has both. So does a `place` that no list in use can have, or another than its own for an archived list, with the place `["body", "place"]`; a `place` for a list to archive has the place `["body"]` ([API](api.md), Correcting a list). The client tells the answer to a move of a list by that place (`moveList` in `client/src/lib/api/client.ts`) and then reads the lists again (`client/src/lib/move-list.svelte.ts`; [The look](look.md), Moving a list). A field the description does not know is named in `place`, by the name it was sent under, so that a typing mistake shows. Pydantic's own message is left out, since it can quote the value.

### request-id-reused

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#request-id-reused`, status 409. The request adds something, or corrects an entry and adds the entities that its text mentions, and its user has sent its `request_id` before with another request, which was saved ([API](api.md), Adding: `request_id`). Nothing of this one is saved. It happens when a user edits a text after a save that seemed to fail and had arrived.

Two more fields show what was saved then: `data`, which is as it is now and of the kind that the refused request is about, and `position`, up to which change that is true. They are as in the answer to a read. For an entity, a text or a correction of an entry, `data` is the entity that the first request added, wrote about or corrected an entry of, with its journal, and never one that it added because the text mentions it. For a member or a list it is the one that the first request added, and for a campaign the one that it made. `data` can be in another campaign than the address, when that is where the first request went. **It is null when the user is not part of that campaign**, whose content is not theirs to see: they were put out of it since, or are an admin who made it or changed its roster without being part of it. Such an admin finds the member they added among the campaign's members ([API](api.md), An admin and any campaign; [model page](../superpowers/specs/2026-12-27-who-may-do-what.md), section 5; owner, [#615](https://github.com/pvliesdonk/whatshisname/issues/615), Q6). **It is also null when the first request was about something of another kind**: it added a member and this one is about an entity or a list, or any other two of these kinds. A request that made a campaign was about the campaign, and not about its first member or its lists. A client that makes a new value for each thing it adds never meets that. Between an entity, a text and a correction of an entry `data` is the same whichever the first request was, and does not say which.

The client can offer the edited text as a correction of what is there, or as a new addition elsewhere, with a new `request_id`. It should not send it with a new one unasked, nor make a new one whenever the text is edited: the notebook would then have both texts. The notebook's own page shows both and lets the user choose ([The look](look.md), The panel, When an earlier try did arrive). For the correction of an entry it does as after [`changed-since`](#changed-since): it sends the edited text by itself where the entry still has the user's own words, and shows both where someone changed it since ([The look](look.md), An entity that is still to be made). Without an entity there is nothing to show or to correct: the client says that an earlier request arrived elsewhere, and a user who wants the text here too sends it with a new `request_id` ([The look](look.md), The sheet).

### changed-since

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#changed-since`, status 409. The request corrects something, and a field it would make different was changed after its `based_on`, or its `based_on` is an unknown position and nobody can tell ([API](api.md), Changing: `based_on`). Nothing of the request is saved, also not a field that nobody else changed.

Two more members show what is there: `data` has each refused field with its value now, and no other field, an entity's list by its `id` as `list_id` and its parent as `parent_id`, null when it has none now, which a move can be refused for too, and `position` says up to which change that is true.

```json
{
  "type": "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#changed-since",
  "title": "What the correction would overwrite was changed after based_on",
  "status": 409,
  "position": "AAECAwQFBgcICQoLDA0ODwAAAAAAAAAH",
  "data": { "title": "Aldric" }
}
```

For a campaign `data` has those of `name`, `first_session_number` and `archived` that were refused ([API](api.md), Correcting a campaign). For a list it has those of `name`, `place`, `has_checkbox`, `has_nesting` and `archived` that were refused; its place also changes when another list is moved, archived or brought back, or when a list is added ([API](api.md), Correcting a list). For a member it has those of `name`, `user_id`, `waits_for` and `archived` that were refused ([API](api.md), Correcting a member); a `user_id` of null says that the member has no user now, and a `waits_for` of null that they wait for nobody. A link and a name to wait for take each other's place, so `data` can have one of these two that the correction did not name ([API](api.md), Waiting for a user). For an entry it has the `text`, always, which is empty when the entry was emptied since ([API](api.md), Correcting an entry), and beside it `mentioned_entities`, the entities that this text mentions with their titles now ([API](api.md), A journal).

A client shows its user both texts and sends what they choose, with every field that is still to change, based on the `position` of the refusal: if someone changed a refused field once more in between, that is refused again. A field that was not refused can go with it: nobody had changed it up to that position, or it already had the value sent.

The notebook's own page does so in one sheet for all refused fields ([The look](look.md), The panel, When a correction meets another). By itself it sends a correction once more, based on the `position` of the refusal, when its user knows each value in `data`: they began from it, chose to replace it, or sent it themselves in a try whose answer was lost. When archiving a campaign or bringing it back is refused so, there are no versions to choose from: it reads the campaign again, says why, and leaves another try to its user (there, Archiving the campaign and Part of no campaign). The move of a list has none either, and goes the same way (`client/src/lib/move-list.svelte.ts`), and so does archiving a list or bringing one back (`client/src/lib/archive-list.svelte.ts`).

### no-such-user

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#no-such-user`, status 404. The request links a member, or the first member of a campaign to make, to a user, by the `user_id` in its body, and the notebook has no user with that identifier: nobody who has logged in has it ([API](api.md), Linking a user). Nothing of the request is saved. It has a type of its own so that a client can tell it from the 404 of a campaign or a member there is not.

### user-has-a-member

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#user-has-a-member`, status 409. The request links a member to a user, by the `user_id` or by the `preferred_username` in `waits_for`, who has a member in the campaign already, and a user has at most one there ([API](api.md), Linking a user). Nothing of the request is saved.

Two more fields show that member: `data`, the member as the campaign's members have them, archived or not, and `position`, up to which change that is true.

```json
{
  "type": "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#user-has-a-member",
  "title": "The user has a member in this campaign",
  "status": 409,
  "position": "AAECAwQFBgcICQoLDA0ODwAAAAAAAAAH",
  "data": { "id": "…", "name": "Bram", "user_id": "…", "waits_for": null, "archived": true }
}
```

A client can offer what its user is likely to want: to bring that member back when they are archived, or to unlink the user from them first. The notebook's own names the member, and offers neither there ([The look](look.md), Linking a user).

### member-is-linked

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#member-is-linked`, status 409. The request links a member to a user, or has them wait for one, and the member is linked to another one ([API](api.md), Linking a user; Waiting for a user). Nothing of the request is saved. Linking someone in their place would put that other user out, so it takes a request that says so: a correction with `user_id` null. Only a correction can answer it, since a new member has no user yet.

### username-waited-for

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#username-waited-for`, status 409. The request has a member wait for a `preferred_username` that no user has yet, and another member of the campaign waits for it already, however its capitals are written ([API](api.md), Waiting for a user). A login could link only one of the two. Nothing of the request is saved.

Two more fields show the member who waits: `data`, as the campaign's members have them, archived or not, and `position`, up to which change that is true. A client can offer to take the name away from that one first. The notebook's own names that member and says to do it there, or to bring them back for it when they are archived, and leaves what was typed where it can be changed ([The look](look.md), Waiting for a username). It does so in the sheet of a member on the roster and in the one that adds a member (there, Adding a member), where the name stays and the username goes.

### campaign-archived

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#campaign-archived`, status 409. The request may change something in a campaign that is archived, and nothing in one changes until it is brought back ([API](api.md), An archived campaign). Nothing of the request is saved. Every operation that may change something in a campaign can answer it, and the correction of the campaign unless it only brings the campaign back. A user who is not part of the campaign gets the 404 instead, but for an admin who changes its roster or corrects the campaign, who gets this one ([API](api.md), An admin and any campaign).

It comes before most of what else could be wrong with the request, so it does not say that the request would be taken once the campaign is back. Nor does it say that an earlier arrival of the same request was not saved. A client keeps what its user typed, reads the campaign again, and can offer to bring it back. The same request, with its `request_id`, can be sent again after that.

### list-name-taken

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#list-name-taken`, status 409. The request gives a list a name that another list in use in the campaign has ([API](api.md), Adding a list, Correcting a list). It is also the answer when an archived list is brought back and its name was taken meanwhile. Nothing of the request is saved.

Two more fields show the list that has the name: `data`, as the campaign's lists have it, and `position`, up to which change that is true.

```json
{
  "type": "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#list-name-taken",
  "title": "Another list in use has that name",
  "status": 409,
  "position": "AAECAwQFBgcICQoLDA0ODwAAAAAAAAAH",
  "data": { "id": "…", "name": "Loot", "place": 5, "has_checkbox": true, "has_nesting": false, "archived": false }
}
```

It is shown because a client may not have it: someone can have added it since the client read the lists, and its name can be written with other capitals than the one sent. A client keeps what its user typed, and can offer that list or ask for another name. A request that adds a list can be sent with that and the same `request_id`. The notebook's own page names that list at the field, keeps what was typed, and takes the words away once another name is typed ([The look](look.md), Adding a list, Correcting a list). When it is an archived list that is brought back, `client/src/lib/archive-list.svelte.ts` names the list that has the name and says to rename that one first, until a read finds no list in use with that name ([The look](look.md), Bringing a list back).

### list-archived

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#list-archived`, status 409. The request adds an entity to an archived list of the campaign, or moves one into it ([API](api.md), An entity and an archived list). It is also the answer to a text, or a correction of an entry, when the list is that of a new entity it mentions. Nothing of the request is saved.

Two more fields show the list: `data`, as the campaign's lists have it, and `position`, up to which change that is true.

```json
{
  "type": "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#list-archived",
  "title": "Nothing is added to an archived list or moved into it",
  "status": 409,
  "position": "AAECAwQFBgcICQoLDA0ODwAAAAAAAAAH",
  "data": { "id": "…", "name": "Loot", "place": 5, "has_checkbox": true, "has_nesting": false, "archived": true }
}
```

It is shown because one request can name several lists, and `data` says which of them it is: the first archived one that the server came to, so that another can be refused next. A client keeps what its user typed and asks for another list. A request that adds something can be sent with that and the same `request_id`.

### last-list-in-use

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#last-list-in-use`, status 409. The request archives the one list of the campaign that is in use, and a campaign keeps at least one ([API](api.md), Correcting a list). Nothing of the request is saved. A client can say that another list has to be added or brought back first, and reads the lists again, since someone else can have archived the others. The notebook's client says that it is the last list in use and reads the campaign again; once a read finds another list in use, it says that the lists were changed instead (`client/src/lib/archive-list.svelte.ts`).

### not-possible

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-possible`, status 409. A rule of the notebook does not allow what the request asks, with what the notebook has now. Nothing of the request is saved. Today only a correction that puts an entity below another answers it ([API](api.md), Changing: `based_on`).

One more member, `rule`, names the rule:

| `rule` | Says |
|---|---|
| `parent-in-another-list` | A parent is in the same list as the entity |
| `parent-in-a-cycle` | No entity is below itself, so a parent is neither the entity nor anywhere below it |

```json
{
  "type": "https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#not-possible",
  "title": "A rule of the notebook does not allow it",
  "status": 409,
  "rule": "parent-in-a-cycle"
}
```

It can come to a client that offered only what was possible when it read: someone else moved one of the two entities since, or put one below the other. The client reads the entities again, and its user chooses anew. A client treats a `rule` it does not know as the type alone.

### saved-and-removed

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#saved-and-removed`, status 410. The request adds text to a journal, or corrects an entry and adds the entities that its text mentions; the same request was saved before, and the entry the text went into was emptied since ([API](api.md), Adding: `request_id`). Nothing is changed. The text did arrive, so there is nothing to send again: a client that still holds it can let go of it. A user who wants the text there all the same adds it with a new `request_id`, which continues the entry. Only these two can answer it: any other correction is not remembered, and gets `changed-since` then.

The notebook's own page keeps the text and says so, and sends it again only when the user does ([The look](look.md), The panel, When the entry of an earlier try was removed). For the correction of an entry it shows that the entry was removed, and the user chooses.

### session-moved-on

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#session-moved-on`, status 409. The request starts a session, and the campaign has moved on since the one it `follows`. Either nobody can tell which session it means: two or more were started after that one, or in all when `follows` is null, or the campaign does not have that session ([API](api.md), Starting a session: `follows`). Or it carries a text, and the one session started since is one about which a new entry asks, from 20 hours after its start ([API](api.md), Adding text to a journal): only the user can say whether the text goes there. No session is started. A text that carries the start is not saved either, nor is the entity whose first entry it is, and the `request_id` is still free ([API](api.md), Adding text to a journal and An entity with its first entry).

Two more members show how far the campaign is: `data`, its latest session as in the campaign's sessions, or null when it has none, and `position`, up to which change that is true.

The client shows its user that session. When they still want to start the next one, it sends a new start that follows it. A text it sends again, with such a start or with that session's `id`, keeps its `request_id`, and so does an entity with its first entry.

### position-unknown

`https://github.com/pvliesdonk/whatshisname/blob/main/docs/design/errors.md#position-unknown`, status 410. The request reads the history from a position the server does not know: `after`, or the one in `cursor`, is of another generation, as after a restore or a stop that was not clean, its number was never handed out, or the text is none the server writes ([API](api.md), Pages and Positions). Nobody can tell what came after it. Asking again gives the same: the client reads afresh what it shows, and goes on from the `position` of that.

## In the API's description

Every operation has a `default` answer, `PlainProblem`, whose `type` is always `about:blank`: an error the operation does not list by its status says no more than that status. An error with a type of its own is listed by its status, with a model that fixes the `type`, so that a client can tell the types apart by checking it. Every operation lists `InvalidRequest` as its 422, which the router they all hang on declares, in place of FastAPI's `HTTPValidationError`, which the description no longer holds (`describe_problems`).

The refusals are given in front of the routes, where FastAPI does not see them, so `describe_problems` adds them from what the refusals are decided by: `NotLoggedIn` as the 401 of every operation whose path is not in `OPEN_PATHS`, and `ForgedRequest` as the 403 of every operation whose method is not in `SAFE_METHODS`. `CampaignArchived` is given by a dependency of both routers of a campaign, whose own `responses` a route's 409 would replace, so it is added in the same way: as a 409 of every such operation at or below a campaign's path, beside those the operation lists itself. It goes by the path alone, so it would describe the refusal of a router without that dependency too; `tests/api/test_who_may_ask.py` asks each route for it. A new route therefore has them without naming them. The [API design](../superpowers/specs/2026-12-23-api-design.md), section 9, has a dependency on each route declare them; in FastAPI a dependency can declare how to log in but not an answer, so that dependency waits for the second way to log in ([#278](https://github.com/pvliesdonk/whatshisname/issues/278)). An error a route lists itself without a body, such as the logout's 404, is described as a `PlainProblem`. One with a type of its own is given as the route's `model`, such as `RequestIdReused[EntityWithJournal]`, `ChangedSince[RefusedEntityFields]` or `SavedAndRemoved`, and is moved from `application/json`, where FastAPI puts a model, to `application/problem+json`. Several types at one status, as the 409 of adding an entity or a text has, are given as a union told apart by `type`, which is described as a `oneOf`. A `PlainProblem` can be one of them, as in the 404 of adding and of correcting a member, beside `NoSuchUser`. A 403 a route lists itself, as the admin's routes do with `NotAnAdmin`, stands beside `ForgedRequest` in such a `oneOf` when the method is not in `SAFE_METHODS`, and alone otherwise. The 401 above replaces any a route lists itself: the first route with yet another 401 needs it added there.

`tests/api/test_route_errors.py` walks every route, asks each one without a login, as another site would, with a query parameter it cannot know, and as a user who is part of the campaign, and fails when it takes that parameter, when an answer is not a problem the description names for it, when an operation lists an error that is no problem, or when a route is in neither the description nor that test's list of exceptions.

## Not a problem

A body that is too large is not a problem yet: nothing limits the size of a body today, so no request is refused for it ([threat model](threat-model.md), T5). Setting FastAPI's `max_body_size` is not enough to get a problem: the 413 decided from `Content-Length` is plain text that no exception handler sees ([reference](reference/http-api-errors.md), Replacing the answers).

The two steps of a browser's login, `/api/login` and `/api/login/callback`, answer their own failures with a small page, since a person's browser opens them and no client calls them ([Login](login.md), The notebook's own login). They ignore a query parameter they do not know: the login service may add one to the address it sends the browser back to, and OAuth 2.0 has a client ignore it (RFC 6749, 4.1.2).

Outside `/api` errors stay as the framework and the login make them: those answers are for a browser opening a page. A WebSocket to an address that does not exist is closed.
