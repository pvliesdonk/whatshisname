# Campaigns and their setup: plan

Status: agent-authored, 29 December 2026. Milestone [Campaigns and their setup](https://github.com/pvliesdonk/whatshisname/milestone/9): its twelve open `ready` issues in 104 pull requests, two of them fixes: that of #763 (#845), which section 33 begins with, and that of #860 (section 35a). Sections 1 to 22b were one stack, merged into the integration branch on 30 December 2026; from section 23 on each issue has a stack of its own (the `stacking-prs` skill). What each issue asks for and what the owner decided stands on the issue. How it works stands in the [model page](../specs/2026-12-27-who-may-do-what.md), the [API design](../specs/2026-12-23-api-design.md) and decisions [0020](../../decisions/0020-campaigns-apart-admin-above.md) and [0021](../../decisions/0021-users-found-by-name.md). This page divides the work and settles what more than one section depends on. What an issue leaves to the implementer and this page settles is marked **Proposal** the first time; the owner can overrule each.

- **The integration branch** is `integration/campaigns-and-their-setup` ([how](../../contribute/integration-branches.md)). It is the base of section 1 and of the first section of each later stack; every other section's base is the branch of the section above it on this page.
- **The stacks from section 23 on:** 23 to 26 ([#732](https://github.com/pvliesdonk/whatshisname/issues/732), with 24a, 25a and 25b, and with 23b for [#635](https://github.com/pvliesdonk/whatshisname/issues/635)), 27 to 32 ([#733](https://github.com/pvliesdonk/whatshisname/issues/733), with 28a, 28b, 29a, 30a, 30b, 30c, 31a, 31e, 31b, 31c, 31d, 32a, 32b and 32c), the fix of [#763](https://github.com/pvliesdonk/whatshisname/issues/763), a pull request by itself, 33 to 39 ([#734](https://github.com/pvliesdonk/whatshisname/issues/734), with 33a, 33b, 33c and 33e before 33, 33f and 33d after it, 34a before 34, 35a after 35, 36a and 36b before 36 and 36c, 36e and 36d after it, 37a and 37b before 37, and 38a, 38b, 38c and 38d before 38), 40 to 42 ([#735](https://github.com/pvliesdonk/whatshisname/issues/735), with 40a, 40b, 40c and 40d before 40, 41a, 41e, 41b, 41f, 41g, 41h, 41c, 41d, 41i and 41j before 41, and 42a, 42b, 42c, 42d and 42e before 42), and 43 and 44 ([#488](https://github.com/pvliesdonk/whatshisname/issues/488)). The agent merges each into the integration branch once every pull request in it is settled, and the next starts from there.
- **The order** follows GitHub's issue dependencies, with one more that they do not have: the choice of a campaign (#732) stands on archiving one (#728), whose Bring back it shows.
- **Sizes** are an estimate against the `shipping-prs` skill's limits. A section that turns out bigger is split before it is coded, and this page changes with it: section 16 became 16a and 16b, section 23 became 21b, 23 and 23b, the first of them before section 22, which needs to know the open campaign, section 22 became 22 and 22b, section 24 became 24a and 24, section 25 became 25a, 25 and 25b, section 28 became 28a, 28b and 28, section 29 became 29a and 29, section 30 became 30a, 30b, 30c and 30, section 31 became 31a, 31e, 31, 31b, 31c and 31d, of which 31e, split off last, comes before 31, section 32 became 32a, 32b, 32c and 32, section 33 became 33a, 33b, 33c, 33e, 33, 33f and 33d, of which 33e comes before 33 and 33f, split off last, before 33d, section 34 became 34a and 34, section 36 became 36a, 36b, 36, 36c, 36e and 36d, of which 36e, split off last, comes before 36d, section 37 became 37a, 37b and 37, section 38 became 38a, 38b, 38c, 38d and 38, section 40 became 40a, 40b, 40c, 40d and 40, section 41 became 41a, 41e, 41b, 41f, 41g, 41h, 41c, 41d, 41i, 41j and 41, of which 41e comes after 41a and before 41b, 41f after 41b, and 41g and 41h, split off last, before 41c, and section 42 became 42a, 42b, 42c, 42d, 42e and 42. The numbers after them stayed.
- **One subagent builds each pull request** and answers its hosted review. The next one starts once the one below is self-reviewed and pushed, and is pushed once that one is settled.
- **A section is marked done in the pull request above it,** the last of a stack in the first of the next stack. The builder adds "For later sections" where it settled something a later one needs.
- **Every section ends with the same task**: run the gates and the `self-reviewing` skill, against the pull request's base, as `AGENTS.md`, "Hard PR Acceptance Gates", says (gate 7 for the browser tests), fix or justify every finding, wait until the pull request below is settled, push, open the pull request as a draft on its base, add it to its stack from the second one on (`gh stack link --base integration/campaigns-and-their-setup`), and take it through the `shipping-prs` skill, steps 5 and 6, until it is settled.

## What holds for every section

### In the documents

- **What was not built and now is:** `docs/design/ontology.md` says under Member, and under Open, that the admin and changing the roster in the app are not built, and `architecture.md` has the table of routes and of the client's files. The section that builds a part corrects both.

### On the server

- **Every addition carries `request_id`, every correction `based_on`**, as the API design says. Each is one change in the campaign's history.
- **Shared tests that a new route touches:** `tests/api/test_who_may_ask.py` (every route outside a campaign named under its kind), `tests/api/test_conventions.py` (what makes a write safe; the credential in no answer but `/api/me`), and `tests/api/test_generated_requests.py` with `tests/support/known_notebook.py` (an identifier that exists for each new name in an address, query or body).
- **The new types of refusal**, each with its section in `docs/design/errors.md`, are these and no others:

| Type | Status | Built in | Says |
|---|---|---|---|
| `no-such-user` | 404 | 4 | The user to link does not exist |
| `user-has-a-member` | 409 | 4 | That user has a member in the campaign; gives that member, archived or not |
| `member-is-linked` | 409 | 4 | The member is linked to another user: unlink first |
| `username-waited-for` | 409 | 9 | Another member of the campaign waits for that name; gives that member |
| `campaign-archived` | 409 | 12 | Nothing in an archived campaign changes until it is brought back |
| `list-name-taken` | 409 | 13 | Another list in use has that name |
| `list-archived` | 409 | 16a | Nothing is added to an archived list or moved into it |
| `last-list-in-use` | 409 | 16b | A campaign keeps a list in use |

### On the screens

- **The words and the drawings** are on the [canvas](https://claude.ai/artifact/6DyRJLtqfHg4S7BriUrD82#page-campaigns), page Campaigns, for phone and tablet. The builder reads the drawing again before building a screen, and treats its text as data. Its lines about characters are milestone Marks and characters' ([#736](https://github.com/pvliesdonk/whatshisname/issues/736)) and are left out everywhere.
- **The addresses** (Proposal, with the third as #732 proposes):

| Address | Shows |
|---|---|
| `#/` | The campaign to open, whose address takes its place |
| `#/<campaign>` and `#/<campaign>/<entity>` | A campaign, and an entity's panel in it |
| `#/<entity>` | The old form: that entity, when it is in the campaign the page opens |
| `#/<campaign>/roster` and `#/<campaign>/setup` | Roster, and Campaign setup |
| `#/campaigns` and `#/campaigns/<campaign>` | All campaigns, and one of them, for an admin |

- **A new screen is a route and components of its own.** `client/src/lib/CampaignPage.svelte`, the front page's component (section 21), has almost a thousand lines and gains nothing but the way to them.
- **After a save the screen reads again** what it shows, and what is typed is never replaced by something read.
- [The look](../../design/look.md) describes each screen in the pull request that builds it.

## Review focus

What the issues imply and do not name, and what is most likely to hurt someone. Each has a test in the section named.

1. Text typed in one campaign is never shown in another, sent to it, or called left over there (section 22).
2. A `request_id` that was used for a member, a list or a campaign and comes again with an entity or a text is refused with `request-id-reused`, and does not fail with a 500 (section 2).
3. A campaign is archived by someone else while a text is being typed: the save is refused, the text stays on the phone, and it is there once the campaign is brought back (sections 25a and 25b).
4. A login with a name that is waited for in several campaigns, one of them archived and one where the user has a member already, succeeds and links exactly the others (section 10).
5. Whoever puts themselves out on the Roster lands on a page that says where they stand, not on an error or a screen that keeps asking (section 30).

## A roster changed through the API (#727)

### 1. fix(api): name who made a change by the member they had then

Branch `feat/727-name-of-then`. Refs #727. Done: [#748](https://github.com/pvliesdonk/whatshisname/pull/748). This page comes with it.

A change and an entry get their name from the member the user had in the campaign just before the change, worked out from `member_version`, in place of the present link. This replaces `MEMBER_OF_ITS_USER` in `storage/history.py` and its use in `storage/entries.py`.

- **The rule:** the member whose latest version with a number below the change's has that `user_id`. The name shown is that member's present name, so a rename still shows everywhere. No such member: no name, which reads as an admin's.
- **Consequence, for the API page:** the change that links a user, made by that user, has no name; the one that unlinks them has. A change let through just before the unlinking that arrives after it has none (as the issue proposes).
- **Tests:** unlinked, linked to another member since, renamed since, linked by their own change, unlinked by their own change. One entry written by a user under two members in turn names both.
- **For later sections:** a test that expects a name adds the linked member before the user's change; one linked afterwards gives none.
- **For sections 3, 4, 9 and 10:** `MEMBER_ITS_USER_HAD` in `storage/history.py` finds at most one member, because nothing removes a member's row, and it reads `member_version`. So every write to `member` goes through `record_change`, and none removes one.
- **For the screens:** `written_by` can have one user twice, once for each member they had. The client takes names from `entryView`, which drops a repeat of one user with one name.
- **For sections 3 and 4:** [the API page](../../design/api.md) says which name the changes that link and unlink their own user have. Its "Who may read and change a campaign" says that the check and the write being two database transactions does no harm, because nothing archives or relinks a member while the server serves. These sections make that untrue, and correct it: a change that was let through still arrives (#328, Q26).

### 2. feat(api): add a member to a campaign

Branch `feat/727-add-member`. Refs #727. Done: [#750](https://github.com/pvliesdonk/whatshisname/pull/750).

`POST /api/campaigns/{campaign_id}/members` with `request_id` and `name`. Two members may share a name.

- **`request-id-reused` learns of other kinds here.** `find_entity_written_by` raises when the earlier change touched no entity. Proposal: `data` holds what the earlier request added when that is of the kind the refused route adds and the user is part of its campaign, and is null otherwise. Sections 13 and 17 use the same for a list and a campaign.
- **Two pull requests** if it passes five source files: what `request-id-reused` learns first, then the route.
- **Tests:** a member's `request_id` sent again with an entity, with a text and with a correction that adds entities, and an entity's sent again with a member.
- **For sections 3 and 4:** `members_router` in `api/members.py` has the roster's routes; `campaign_router` includes it. [The API page](../../design/api.md) (Adding a member; Who may read and change a campaign), the ontology (Member) and the threat model (what users cannot expect) say that a member can be added and not linked, renamed or archived: each section corrects its part.
- **For sections 4 and 9:** `MemberToAdd` and `NewMember` have a name only. `sent_request` leaves out what was not sent, so an optional field changes no request that is still being repeated.
- **For sections 13 and 17:** a `find_<kind>_added_by` gives None for another kind, and the route refuses with what it finds. `_refusal_of_another` is in `api/entities.py` and in `api/members.py`: share it when the third comes.
- **For section 13:** the description of `Addition.request_id` speaks of "the text it has not saved yet": word it for anything that is added.
- **For sections 13 and 17:** the generated tests leave out a `name` that is blank to only one of the description and the server, as they do a title.
- **For section 17:** `find_member_added_by` finds any member that a requested change touched, so a change that makes a campaign with its first member would be shown as that member.
- **For section 43:** while the roster file exists, someone who is added without a user and then listed in the file gets a second member, since the file matches by user only.

### 3. feat(api): correct a member

Branch `feat/727-correct-member`. Refs #727. Done: [#752](https://github.com/pvliesdonk/whatshisname/pull/752).

`PATCH /api/campaigns/{campaign_id}/members/{member_id}` with `based_on` and at least one of `name` and `archived`; `changed-since` per field, with `refuse_what_changed_since`. Archiving puts the member's user out at their next request, also when that is the user who asks, and also when nobody is left.

- **An archived member can be corrected** like any other; bringing back is `archived: false`.
- **For sections 4 and 9:** a new field of a member goes into `CORRECTABLE` and `Correctable` in `storage/members.py`, and into `MemberToCorrect` and `RefusedMemberFields`. `minProperties` still holds; the message and the docstring of the validator name the fields. `correct_member` has its open `Write`, where a link can be checked.
- **For section 4:** [the API page](../../design/api.md) (Adding a member, Correcting a member, Who may read and change a campaign), the ontology (Member, Open) and the threat model say that nothing links a user.
- **For sections 11 and 14:** `correct_member` is the pattern. A correction with no field is a 422 for a member, said by `minProperties`, since an `anyOf` makes the client's type `unknown`; for an entity it is a 200, and the API page says that they differ. A campaign and a list do as a member does.
- **For section 19:** the API page and the threat model say that nothing in the notebook brings back the last member who was put out, until #731. Correct both there.
- **For section 43:** until the roster file goes, each start gives a member it lists the file's name again.

### 4. feat(api): link a user to a member

Branch `feat/727-link-user`. Closes #727. Done: [#753](https://github.com/pvliesdonk/whatshisname/pull/753).

`user_id` as a field of the correction, null to unlink, and as an optional field of the addition, so that adding someone with their user is one change. The three refusals of the table above.

- **The checks and the write are in one transaction.** The function that checks a link and gives the row's values takes an open `Write`, since sections 9, 10 and 17 use it.
- **Threat model:** what a group cannot expect of its own members.
- **For sections 9, 10 and 17:** `checked_link(write, campaign_id, user_id, *, instead_of=None)` in `storage/members.py` gives the columns of the member to write, or raises `NoSuchUserError`, `UserHasAMemberError` (with `member` and `position`) or `MemberIsLinkedError`, all of them a `LinkRefusedError`. The order of refusals is `changed-since`, `no-such-user`, `user-has-a-member`, `member-is-linked`.
- **For section 9:** `username-waited-for` joins the unions of the 409s of both member routes, `_refusal_to_link` in `api/members.py`, and the parametrized list in `tests/api/test_problems.py`.
- **For section 10:** a user with an archived member has one, so a login passes that campaign over.
- **For sections 7 and 8:** [the API page](../../design/api.md) (Adding a member) says that no address gives the identifier of a user who is in none of your campaigns. Correct it there.
- **For section 7:** the threat model says there that a member can also learn whether a user identifier they hold exists here, from `no-such-user`.
- **For section 7 and every later section with a route:** a route with a typed 404 replaces the 404 of the campaign's router, so its model is a union with `PlainProblem`, as `_NOT_THERE` is. For the generated tests, `USER_IDS` in `known_notebook.py` has 20 users without a member.
- **For section 19:** the API page and the threat model cover unlinking the last user too, with the roster file as the exception. Correct both there.
- **For section 43:** until the roster file goes, a user who was unlinked and is still listed gets a new linked member at the next start.

## Users found by name (#743)

### 5. feat(login): keep the names the login service gives a user

Branch `feat/743-keep-names`. Refs #743. Done: [#754](https://github.com/pvliesdonk/whatshisname/pull/754).

A table `user_claims`, one row per user: `user_id`, `name`, `preferred_username`, both nullable, and `logged_in_at`. Each login writes it.

- **Proposal: a table of its own, outside the history** (`_OUTSIDE_THE_HISTORY` in `storage/changes.py`), as the names are the login service's. On `user` they would make a version at every login.
- **`logged_in_at`** is there because, of two users with one `preferred_username`, the last to log in is meant (#745).
- **Values:** stored as given; a blank one is none. `name` is the claim and not what `_name` of `api/oidc.py` falls back to.
- **Users from before have no row** until their next login, and the pages say so. The developer's login (`FixedNameLogin`) gives a `preferred_username` too.
- **Docs:** login, storage, and the threat model for what is newly stored.
- **For later sections:** `keep_claims` in `storage/users.py` writes the names at each login of the notebook's own. A user has no row until they log in again after this is deployed: read it with an outer join.
- **For sections 6, 7 and 8:** `login.md`, `architecture.md` and the threat model (Who is in the group) say that no route gives the names yet. Correct that there.
- **For sections 7 and 9:** names are compared without capitals and without the spaces around them; what is stored keeps both. `logged_in_at` is cut to the millisecond, so of two users with one name and one moment the user added last is meant.
- **From section 7 on:** in tests `find_or_add_user` alone gives a user without names; call `keep_claims` too, also for the users of `known_notebook.py`.
- **For section 10:** the place to link is `OidcRoutes._log_in` in `api/oidc.py`, between `keep_claims` and `login_sessions.begin`. A failed link is caught there, because an `SQLAlchemyError` that leaves `_log_in` becomes the 503.

### 6. feat(api): tell a user their username

Branch `feat/743-own-username`. Refs #743. Done: [#755](https://github.com/pvliesdonk/whatshisname/pull/755).

`/api/me` gains `preferred_username`, null when there is none, and `notebook_has_admin`: whether any user is an admin, not whether the setting names anyone. A named subject that no user has is no admin yet, and may be a typing mistake, which a user who is part of no campaign has to be able to help correct.

- **For sections 7 and 8:** `login.md` (Telling the client; The user behind a login), `api.md` (the bullet about the subject), `architecture.md` ("The notebook holds little of a campaign yet") and the threat model (Who is in the group) say that only the user themselves gets `preferred_username`, and nobody the claim `name`. Correct them there.
- **For section 7:** `storage.md`, The names of a user, says who writes `user_claims` and not who reads it: add `/api/me` and this list.
- **For section 8:** `login.md` (Who is an admin) and T28 say that no route is the admin's yet.
- **For section 27:** `notebook_has_admin` is true once a user whom the setting names has logged in, so with a mistyped name the page goes on showing the identifier. It stays true for an admin whom the login service no longer lets in. The developer's run had no admin until section 40a; a browser test that needs a notebook without one says so with `giveUser` in `client/e2e/campaign.ts`. `preferred_username` can have spaces around it.
- **For every later section:** a new field of `User` breaks `tests/api/test_login_database.py` and has to be added to the users in 16 client test files.

### 7. feat(api): list the users a member can link

Branch `feat/743-users-to-link`. Refs #743. Done: [#757](https://github.com/pvliesdonk/whatshisname/pull/757).

`GET /api/campaigns/{campaign_id}/users`. Each has `id`, `name`, `preferred_username` and `member`: the member they are in this campaign, archived or not, or null.

- **Who is in it:** users with a member in this campaign, in any state; users who are part of a campaign that the asker is part of; and users who are part of none. An admin who asks gets every user.
- **With `?preferred_username=`** it gives the one user who has exactly that name, whoever they are, or an empty list. One function in storage compares names, without capitals (`str.casefold` in Python: SQLite folds ASCII only), and gives the last to log in; section 9 uses it too.
- **A user without names** is not in it; one without a `preferred_username` is, by `name`.
- **Threat model:** a member can learn whether a name exists here by trying it.
- **For section 8:** `find_named_users(connection)` in `storage/users.py` without `among` gives every user who has a name, sorted.
- **For sections 9, 10 and 17:** `find_user_by_preferred_username(connection, preferred_username)` gives a `NamedUser` or None, and works inside a write with `write.connection`. The comparison is the private `_comparable`: share it to match a login against the members who wait.
- **For section 9:** the type `PreferredUsername` in `schemas.py` refuses a blank name with `\S`. The characters U+001C to U+001F may pass it while `str.strip` removes them. As `waits_for` that would be a name nobody can have, so refuse it there.
- **From section 9 on:** `known_notebook.py` has `PREFERRED_USERNAMES`, for Alice and each of `USER_IDS`. The generated tests leave out a query parameter that is blank to only one of the description and the server.
- **For section 19:** `users_router` in `api/users.py` is included on `campaign_router` beside `members_router`. The admin check is inside the route (`_to_choose_from`). [The API page](../../design/api.md) (Users to link; Who may read and change a campaign) says that an admin who is not part of the campaign cannot ask: correct it there.
- **For section 31:** a member can be linked to a user who is not in the list, because that one has no names yet.
- **Open, for the owner:** someone who is found by exact name and is not in the list is part of a campaign the member does not know of. The threat model has it; section 6 of the model page and decision 0021 are left as they are.

### 8. feat(api): list every user for an admin

Branch `feat/743-every-user`. Closes #743. Done: [#758](https://github.com/pvliesdonk/whatshisname/pull/758).

`GET /api/admin/users`, the first route on `admin_router`: the same shape without `member`, for a campaign still to be made. The generated tests ask as Alice, who is no admin and would get nothing but the 403: they name her one for the operations that are the admin's, which sections 17 and 18 use too. `docs/design/errors.md` says of `not-an-admin` that no route answers it; that goes. `Kind.FOR_ADMINS` gets its first entry.

- **For section 17:** `admin_router` has no prefix, so `POST /api/campaigns` goes straight on it, named under `Kind.FOR_ADMINS` in `test_who_may_ask.py`. The generated tests make Alice an admin for every operation whose 403 lists `NotAnAdmin`. It is the admin's first change, so `test_admin_routes.py`, `test_route_errors.py` and `_add_routes_for_admins` in `test_who_may_ask.py` can lose their made-up POST; [the API page](../../design/api.md) (What only an admin may do) and [the errors page](../../design/errors.md) (the end of In the API's description) mention those.
- **For section 18:** follow `every_user_router` in `api/users.py`: a router with the prefix `/admin/campaigns`, included on `admin_router`. The log test in `test_admin_routes.py` keeps its own read until an address of the admin's has a parameter.
- **For sections 17 to 20:** the README (`WHATSHISNAME_ADMINS`), `login.md` (Who is an admin), the API page (What only an admin may do), the ontology (Member, Open) and the threat model (what users cannot expect; T28) say what an admin can do so far.
- **For section 42:** the first member's user is chosen from `read_every_user`, which leaves out who has not logged in since #754 is deployed.
- **For the final pull request:** `docs/design/roadmap.md` says in two places that making a campaign is the admin's first route; by this order it is the list of users.

## A member who waits (#745)

### 9. feat(api): let a member wait for a username

Branch `feat/745-wait`. Refs #745. Done: [#759](https://github.com/pvliesdonk/whatshisname/pull/759).

`member` and `member_version` gain `waits_for`, nullable, with a CHECK that a member does not both wait and have a user. It is a field of the addition and the correction, beside `user_id`; both with a value in one request is a 422.

- **When a user has the name, `waits_for` links them** at once, with section 4's refusals, and the answer has `user_id` and no `waits_for`.
- **Null takes the name away.** Linking a user to a waiting member clears it. Unlinking leaves it null. On a linked member it is refused with `member-is-linked`.
- **The word:** `waits_for` is the ontology's verb and adds no term. Its description names the claim.
- **Threat model:** names of people who never logged in are stored.
- **For sections 10 and 17:** the notes at sections 4 and 7 name older forms. Now it is `checked_link(write, campaign_id, Link(...), *, member_id=, instead_of=)`, with `find_link(connection, user_id, waits_for)` beside it, and `_comparable` is the public `comparable_username`.
- **For section 10:** a member can still wait for a name whose user has since been linked to another member there, so the login handles `UserHasAMemberError`.
- **For section 17:** `checked_link(write, campaign_id, find_link(write.connection, user_id, waits_for))`.
- **For sections 28 and 32:** `waits_for` is in every member answer. After taking a name away, look at the answer, since it may show a `user_id`.
- **For section 43:** until the roster file goes, a user it lists gets a second member beside one who waits for them. Section 10 leaves that only for a user whom a login has not linked by then.

### 10. feat(login): link the member who waits for a user

Branch `feat/745-link-at-login`. Closes #745. Done: [#760](https://github.com/pvliesdonk/whatshisname/pull/760).

After a login has written the names, every member who waits for that name is linked, in every campaign, one change per campaign (`HistoryOfAnotherError` asks for that).

- **Proposal: the notebook itself makes these changes**, with no user, so the history does not read as an admin's doing. Who made the member wait is in the earlier change.
- **Passed over, and still waiting:** where the user has a member already, and in an archived campaign once section 12 is there, since nothing in one changes. Bringing the campaign back links it (section 12). An archived member in a campaign in use is linked.
- **Each change looks again** at whether the member still waits and the user still has none there.
- **A link that fails is logged and does not stop the login**; the next login tries again.
- **Passed over for a member the user had already:** when that member is unlinked later, the one who waits is linked at the user's next login and not before. The API page says so.
- **Threat model:** whoever the login service lets in can claim a waiting member, and any member can undo that.
- **For section 12, passing over:** the check for an archived campaign belongs inside `link_who_waits`, in its `record_change` block.
- **For section 12, tests:** `add_another_campaign` in `tests/support/campaigns.py` makes archived campaigns; the login tests in `tests/api/test_login_database.py` and those in `tests/storage/test_waiting_members.py` need campaigns in use from then on. The archived half of Review focus 4 goes into `test_a_login_links_who_waits_in_every_campaign_where_it_can`.
- **For section 12, bringing back:** `link_who_waits` opens its own change, made by the notebook, so it cannot be used within the change that brings a campaign back. Use `checked_link(write, campaign_id, Link(user_id=...), member_id=...)` there, and pass over on `UserHasAMemberError`.
- **For section 12, the API page:** it says that a login's link is recognised by `made_by` null with `user_id` and `waits_for` in `changed`; a link made by bringing a campaign back has a user instead.
- **For sections 28 and 32:** a member can go from `waits_for` to `user_id` between two reads without any member doing it.
- **For section 43:** the bullet "A member who waits is not recognised" in `storage.md` goes with the roster file.

## A campaign renamed and archived (#728)

### 11. feat(api): correct a campaign

Branch `feat/728-correct-campaign`. Refs #728. Done: [#761](https://github.com/pvliesdonk/whatshisname/pull/761).

`PATCH /api/campaigns/{campaign_id}` with `based_on`, `name` and `first_session_number`. Names need not differ. The number is 0 or more (Proposal: the canvas shows a Session 0 and nothing below), and moves every session's number.

- **For section 12, the field:** `archived` goes into `CORRECTABLE` and `Correctable` in `storage/campaigns.py`, into `CampaignToCorrect` and `RefusedCampaignFields`, and into the validator's message. The `archived` case in `tests/api/test_correcting_a_campaign.py` turns around, and the last bullet of Correcting a campaign in [the API page](../../design/api.md) goes.
- **For section 12, bringing back:** `correct_campaign` has its open `write`, where `checked_link` can be used.
- **For section 12, the generated tests:** correcting a campaign succeeds in 11 of 151 requests, about 7% against a floor of 5%, because all of them share one campaign. `archived` will probably lower that, and may need more in `known_notebook.py`.
- **For section 14:** `refusal_to_overwrite` is in `api/writes.py`.
- **For section 20:** `correct_campaign` in storage does not look at who asks, so an admin's route can use it. `NoSuchCampaignError` can then be reached.
- **For section 33:** the first number is 0 to 1,000,000. First a pull request of its own, `fix(client): keep the choice of a session apart from its number`, branch `fix/763-session-choice`, Closes [#763](https://github.com/pvliesdonk/whatshisname/issues/763).

### 12. feat(api): archive a campaign

Branch `feat/728-archive-campaign`. Closes #728. Done: [#764](https://github.com/pvliesdonk/whatshisname/pull/764).

`archived` joins the correction, and every change in an archived campaign is refused with `campaign-archived`.

- **One place:** a dependency beside `require_member` on the campaign's router, for every method that changes something, so a route added later has it. The correction of the campaign is the one route that lets a request through, and only with `archived: false` and nothing else.
- **A write already let through still arrives**, as for a user put out (#328, Q26). The API page says so. So does it that a request sent again after the archiving is refused also when the first one arrived.
- **Section 10's linking** passes an archived campaign over, checked within its change. Bringing the campaign back links, in the same change, each member who waits for a name that a user has by then (Proposal), so that nobody has to log in again for it.
- **`tests/support/known_notebook.py` leaves its campaign archived**, and every generated write would be refused: it ends with one in use, which changes the number of changes in `_LATEST`.
- **The walk over every route** tries each write in an archived campaign. `add_another_campaign` in `tests/support/campaigns.py` makes an archived one today, so tests that write there need one in use.
- **For sections 13 to 16:** a route on `campaign_router` gets the refusal `campaign-archived` and the description of its 409 by itself, and the walk in `tests/api/test_who_may_ask.py` tests it.
- **For sections 17 and 43:** with more than one campaign, archived or not, the roster file still refuses the start. The passing over of an archived campaign goes when the roster file goes.
- **For section 19:** a second router for a campaign needs `require_in_use` too. `describe_problems` works by path, so it would describe the refusal even where the dependency is missing.
- **For section 20:** what is let through depends on the function name `correct_campaign`, so renaming that breaks bringing back.
- **For sections 25 and 34:** the client treats `campaign-archived` as any other failure so far. After a lost answer to archiving it has to read the campaign again.
- **For the generated tests:** `_PARAMETERS_OF_ITS_OWN` gives one operation its own parameters; an `operations` entry in the config stops `include` from leaving anything out. The lowest share of successes is that of correcting an entry, about one in eleven.

## The lists (#729)

### 13. feat(api): add a list

Branch `feat/729-add-list`. Refs #729. Done: [#766](https://github.com/pvliesdonk/whatshisname/pull/766).

`POST /api/campaigns/{campaign_id}/lists` with `request_id`, `name` and `has_checkbox`. It stands last of the lists in use. `list-name-taken` compares names in use without capitals and outer spaces.

- **For sections 14 to 16, the code:** `find_list` and `find_lists` are in `storage/lists.py`. `_refuse_a_name_in_use(connection, in_use, name)` there takes the lists to compare with, so leave the list itself out of them when it is renamed or brought back. `_refusal_of_a_name` in `api/lists.py` makes the 409.
- **For sections 14 to 16, the documents:** Adding a list in [the API page](../../design/api.md) says that renaming, moving, archiving and changing the checkbox are not built, and the ontology (Member) that the API does nothing else to a list. Each section corrects its part.
- **For sections 15 and 16:** one change can touch several lists, so `find_list_added_by` looks for the list whose first version the change made.
- **For section 16:** the bullet "An archived list takes a new entity" in the API page still stands.
- **For section 17:** `find_list_added_by` raises `MultipleResultsFound` for a change that adds several lists. A `request_id` that made a campaign and comes again with a list would then be a 500, so section 17 handles that.
- **For section 17:** `refusal_of_another(database, earlier, user_id, find=, show=)` is in `api/writes.py`. What `find` gives needs a `campaign_id`, which a campaign's own row lacks, and it shows only what is in a campaign the user is part of.
- **For sections 35 and 36:** a sixth list can exist through the API; section 35 draws the line under its tab.

### 14. feat(api): correct a list

Branch `feat/729-correct-list`. Refs #729. Done: [#767](https://github.com/pvliesdonk/whatshisname/pull/767).

`PATCH /api/campaigns/{campaign_id}/lists/{list_id}` with `based_on`, `name` and `has_checkbox`. Taking the checkbox off changes no entity: a test puts it back and finds what was done.

- **For sections 15 and 16, the code:** a new field goes into `CORRECTABLE` and `Correctable` in `storage/lists.py`, and into `ListToCorrect` (with its validator's message) and `RefusedListFields` in `schemas.py`. The `place` and `archived` cases of `test_a_correction_that_does_not_fit_is_refused` in `tests/api/test_lists.py` turn around.
- **For sections 15 and 16, the documents:** Adding a list and Correcting a list in [the API page](../../design/api.md), the ontology (Member) and The first campaign in `README.md` say that moving and archiving are not built.
- **For section 15:** adding a list moves the archived ones, which counts as a change of their `place`. A correction of the name based on an older read still succeeds, with a test.
- **For section 16:** `_refuse_a_name_in_use` runs only for a list in use. Bringing one back has to run it also when the name is not in the correction, and with the new name when it is.
- **For section 16, the generated tests:** correcting a list succeeds in 15 of 152 requests, against a floor of 5%, because all share one list; `archived` will probably lower that. The remedy is several lists in `known_notebook.py`, as `CAMPAIGN_IDS_TO_CORRECT` does for campaigns.
- **For sections 36 to 38:** the client has the generated types only, and no call in `client.ts`.
- **For whoever builds done** (milestone Marks and characters): it is not stored yet, so a test holds that no row of an entity changes when the checkbox goes and comes back. Done must not be cleared when the checkbox goes.

### 15. feat(api): move a list among the campaign's lists

Branch `feat/729-move-list`. Refs #729. Done: [#769](https://github.com/pvliesdonk/whatshisname/pull/769).

`place` joins the correction. Proposal: a new place and not the whole order, since the screen moves a list one step at a time.

- **The places** run from 1 without a gap, the lists in use first and the archived ones after them. A move takes the lists between along, in the same change.
- **A place** outside those of the lists in use is a 422, as is any place for an archived list. Two moves at once: the second gets `changed-since` when its list has shifted.
- **For section 16, a repeated move:** a move to the last place is saved and its answer is lost, the list is archived and keeps that place, and the request comes again. It gets a 422, where Changing: `based_on` in [the API page](../../design/api.md) promises 200 for a repeat. Decide or document it.
- **For section 16, a place that is gone:** once lists can be archived, a list that did not shift can find the place asked for gone because another one was archived. That is a 422 and not `changed-since`.
- **For section 16, the code:** `_make_room_at(write, place, others)` in `storage/lists.py` numbers the other lists and leaves one place free among those in use, so it can serve bringing a list back. Archiving needs the list itself after those in use. What `archived` together with `place` means is still to decide.
- **For section 16, the generated tests:** `known_notebook.py` has twenty lists to correct. `_checks_that_do_not_know` counts all of them as in use, so its bound is too high once a generated request archives one.
- **For section 37:** the client has the generated types only. After a move it reads the lists again.

### 16a. feat(api): refuse an entity for an archived list

Branch `feat/729-refuse-archived-list`. Refs #729. Done: [#778](https://github.com/pvliesdonk/whatshisname/pull/778).

`list-archived` on every way in, with the list and the `position` as `list-name-taken` has them: a new entity, an entity that a text adds with it, and a move. It is below 16b, so that no list can be archived while it still takes entities. What an earlier section says for section 16 about entities is for this one, and the rest for 16b.

- **One place:** `_check_list` in `storage/entities.py`, which every way in passes. It stands where "no such list" does, before `changed-since` and after a repeat is recognised.
- **Reading, correcting, writing about and moving out** of an entity in an archived list are unchanged, with a test for each. A correction may name the list the entity is in.
- **The entities below a moved one:** nothing sets a parent yet, so a move takes the entity alone. Whoever builds setting a parent has a move take those below along, and checks the list for each of them. [Storage](../../design/storage.md) says so.
- **For section 16b:** `set_archived` in `tests/support/campaigns.py` archives a list past the API and leaves its place as it is.
- **For section 38:** the client treats `list-archived` as any other failed save so far. It can meet one when someone else archives a list after the page read it. The refusal has the list, so the sheet can say which it was and ask for another.

### 16b. feat(api): archive a list

Branch `feat/729-archive-list`. Closes #729. Done: [#779](https://github.com/pvliesdonk/whatshisname/pull/779).

`archived` joins the correction. An archived list goes to the end of those in use, before the ones archived earlier; one brought back stands last of those in use, and is refused with `list-name-taken` when its name was taken meanwhile.

- **`last-list-in-use`** when no other list is in use.
- **A repeated move:** a `place` equal to the one the list has is left as it is, also for an archived list, as any other field is. So a move to the last place whose answer was lost gets its 200 when the list was archived since. Any other place for an archived list stays refused. This changes what section 15 documents and tests ("its own too").
- **`archived` with a `place`:** false brings the list back at that place, from 1 to one more than are in use; false alone puts it last of those in use. True with a place is a 422 by its form.
- **A place that is gone** because another list was archived stays a 422. The API page says so, and that the client reads the lists again.
- **The order of the refusals:** `changed-since`, the place, `last-list-in-use`, the name. A name beside `archived` true is not compared.
- **In the documents:** `architecture.md` says after its first diagram "A user can write three things", which this stack made untrue. The API page, An entity and an archived list, says that no route archives a list.
- **For sections 36 to 38:** the client has the generated types only.
- **For section 37:** a 422 with the place `["body", "place"]` can mean that another list was archived since: read the lists again.
- **For section 38, bringing back:** send `archived` false and no `place`, so that it is never refused for a shift. On `list-name-taken`, send `archived` false with a new `name`, saved in one change.
- **For section 38, `last-list-in-use`** can also come when someone else archived the others meanwhile: read the lists again.
- **For section 38, the order:** the archived lists come with the last archived first.

## The admin on the server (#730, #731)

### 17. feat(api): make a campaign

Branch `feat/730-make-campaign`. Closes #730. Done: [#783](https://github.com/pvliesdonk/whatshisname/pull/783).

`POST /api/campaigns` on `admin_router`, with `request_id`, `name` and `first_member`: a `name` and exactly one of `user_id` and `waits_for`, a 422 otherwise. The issue's "identifier of a user at the login service" is older than decision 0021. All of it is one change, and section 4's refusals refuse all of it.

- **The five lists** come from one function in `storage/campaigns.py` that takes an open `Write`. `make_first_campaign` and the test support use it, so that section 43 can take the first away.
- **The answer** is the campaign, also to an admin who is not part of it: they just wrote all that is in it.
- **For section 18:** follow `every_user_router`. The log test in `test_admin_routes.py` keeps its made-up read.
- **For sections 19 and 20:** neither the answer to a repeat nor `request-id-reused` tells an admin who is not part of the campaign its present state. Keep it so.
- **For section 43, the tests:** `write_new_campaign`, and `add_campaign_with_lists` in `tests/support/campaigns.py`, are ready. The storage tests still use `make_first_campaign`.
- **For section 43, the documents:** the warnings about the roster file and a second campaign in `README.md`, `storage.md` and `compose.yaml` go then.

### 18. feat(api): list every campaign for an admin

Branch `feat/731-every-campaign`. Refs #731. Done: [#786](https://github.com/pvliesdonk/whatshisname/pull/786).

`GET /api/admin/campaigns`: each with `id`, `name`, `archived`, `members` (how many are not archived) and `linked_members` (how many of those have a user), from which the screen says that nobody can open it. No number of the first session and no lists. `GET /api/campaigns` stays as it is, also for an admin.

- **For section 19, the documents:** these say that an admin cannot yet read or change the roster of a campaign they are not part of: [the API page](../../design/api.md) (Resources; Users to link; Who may read and change a campaign; What only an admin may do; Correcting a member), the ontology (introduction, Member, Open), the threat model (what users cannot expect; T29), and the reference pages `access-control-guidance.md` and `membership-in-comparable-apps.md`. The threat model's T21 and T28 describe the admin's routes; T28 counts three, as do `login.md` (Who is an admin) and the API page (What only an admin may do).
- **For section 20:** the same places for renaming and archiving. The list of every campaign needs no change.
- **For section 40:** `linked_members` 0 means that nobody can open the campaign. A member who waits counts in `members` only. The client has only the generated types, no call in `client.ts`.

### 19. feat(api): let an admin change any campaign's roster

Branch `feat/731-any-roster`. Refs #731. Done: [#787](https://github.com/pvliesdonk/whatshisname/pull/787).

A second router with the campaign's prefix and `require_member_or_admin`, to which the routes of sections 2, 3 and 7 and the reading of the members move. Everything left on `campaign_router` stays the members' alone, also a route added later. Both routers have section 12's refusal.

- **The walk over every route** gets the kind "a member or an admin", and tries every route in a campaign as an admin outside it. The answer elsewhere is the 404.
- **For section 20, the code:** put `correct_campaign` on `member_or_admin_router`, and name `PATCH /api/campaigns/{campaign_id}` in `FOR_AN_ADMIN_TOO`. Without a body the walk gets a 422 there, so the 404 for `first_session_number` and the null number need tests of their own. `GET` of the campaign stays shut to an admin outside it.
- **For section 20, the documents:** these say that an admin cannot yet rename, archive or bring back any campaign: [the API page](../../design/api.md) (Who may read and change a campaign; What the check is measured against), the ontology (Member, Open), `README.md` (`WHATSHISNAME_ADMINS`), the threat model (what users cannot expect: "nothing else yet"; T21: the second router has "the roster and the users to link and nothing else") and `access-control-guidance.md`. `login.md` (Who is an admin) and the API page (An admin and any campaign) list what an admin gets.

### 20. feat(api): let an admin rename any campaign

Branch `feat/731-any-campaign`. Closes #731. Done: [#788](https://github.com/pvliesdonk/whatshisname/pull/788).

The correction of a campaign moves to that router: `name` and `archived` are an admin's too. With `first_session_number` in it, a request from an admin outside the campaign is refused whole with the 404.

- **The number stays hidden from them:** in this route's answers, `changed-since` included, `first_session_number` is null for an admin outside the campaign. `Campaign` elsewhere keeps it as a number.
- **For sections 33, 34 and 41:** the answer to `PATCH /api/campaigns/{id}` is `CorrectedCampaign`, whose two numbers are nullable in the client's type. Read the campaign again, and do not put that answer in its place.
- **For any later route on `member_or_admin_router`:** take `IsPartOfIt` as a parameter to know which of the two is asking.

## Choosing a campaign (#732)

### 21. refactor(client): give a campaign's page a component of its own

Branch `refactor/732-campaign-page`. Refs #732. Done: [#790](https://github.com/pvliesdonk/whatshisname/pull/790).

What `[[entity]]/+page.svelte` does for one campaign moves to `src/lib/CampaignPage.svelte`. The route keeps what stands outside a campaign and gives it to the component: the menu with the login and logging out, what a user reads who is part of none, and what is typed and not saved (`KeptTyped`). No behaviour changes. `git diff -C` shows the component as a copy of the route with its few changes.

- **The component is not given the campaign yet.** It reads it itself, the first of the user's list, and one instance lives as long as the page, also while the user is part of none: that is found by the same read. Section 21b gives it the campaign.
- **Nothing at module level belongs to a campaign.** What outlasts a component is `KeptTyped`, which the route holds, so that a text in a browser that refuses to keep it is not lost with the component, and the answer to which session, in the browser: section 22 keeps the first apart by campaign, and section 22b the second.
- **The page's tests stay beside the route,** since each renders it at an address.
- **For section 21b:** do not make the component anew when the first campaign becomes known, or an open menu and the focus go.
- **For sections 22 and 22b:** two things carry over from one campaign to the next: `KeptTyped` (22) and the browser's `whatshisname.session-answer` (22b).
- **For section 23:** `onNavigate` runs in the component that goes, not in the one that comes, so it must not read its old campaign again. `resolve('/[[entity]]', ...)` stands twice in `CampaignPage.svelte`, and `to.params.entity` once.
- **For section 24:** what becomes of a move under way is not said once the component went (section 21b).

### 21b. refactor(client): give the campaign's page its campaign

Branch `refactor/732-campaign-prop`. Refs #732. Done: [#794](https://github.com/pvliesdonk/whatshisname/pull/794).

The route reads the list of campaigns, and the page still opens the first one, at the address it has today.

- **The component gets the campaign as a prop** (left by section 21): an `OpenCampaign`, which holds what the reads gave of one campaign. The route holds the `CampaignReader`, which goes on reading the list and the parts as one read (Proposal; an earlier one had the route read the list and the component the parts). So what one read does today stays: a part that is refused as not there has the list read once more and never a third time, Try again and each return read the list too, and a failure of either shows as one.
- **The component is made anew when another campaign takes the place of the one it shows,** so that its sheets, choice and opening start afresh. That is once the other was read, so the first stays on the screen until then. It is not when the first campaign becomes known, or an open menu and the focus would go with it.
- **Being put out keeps the component,** as `page-put-out.svelte.test.ts` holds: while the user is part of none it stays on the campaign it had, so that the focus goes to its `main`, and, since it opens once, no sheet opens by itself when they are back in that campaign.
- **In the new component** focus goes to `main` when what had it went with the old one, and no sheet opens by itself (`isFirst`). A save that ends in the old one after that says and reads nothing (`isGone`).
- **For section 22:** the open campaign is `own.content?.campaign.id` in `CampaignPage.svelte`. While the user is part of none, `OpenCampaign` keeps the id of the one they were in to itself (`#id`).
- **For section 23:** which campaign is open is decided in `readOnce` (`client/src/lib/campaign.svelte.ts`), once per read, and `OpenCampaign` changes only when that campaign was read. Until then the page of the campaign before shows, at the address of the next, so say there what shows meanwhile. The list itself is not kept yet.
- **For section 24:** how a move under way ended goes unsaid once another campaign's page took this one's place.

### 22. feat(client): keep what is typed with its campaign

Branch `feat/732-kept-by-campaign`. Refs #732. Done: [#797](https://github.com/pvliesdonk/whatshisname/pull/797).

What the phone keeps names its campaign: texts, corrections, what the sheet behind ＋ holds, and which was typed in last. The answer to which session is section 22b's.

- **Only the open campaign's** is taken up, offered and called left over. The rest waits for its own.
- **Kept from before**, without a campaign: taken up by the campaign that has its entity or list, and lost nowhere.
- **The key has the campaign before the kind** (Proposal): `whatshisname.<campaign>.text.<user>.<entity>`. After the user it would make a key that a tab with a build of before removes at its next read.
- **Where the open campaign does not have it, the page reads the lists and entities of the user's campaigns** (Proposal), each once per page and only while something without a campaign is left. A read that fails means "not known yet", and nothing is said.
- **What none of them has is left over in the open campaign** (Proposal), to read and throw away, never to send, in words that do not say where its entity is. It goes on naming no campaign, so that its own still takes it up when the user is added there again.
- **Put out of one campaign and part of another,** a user no longer sees there what they typed in the first. It waits for it, and shows once they are part of none.
- **For section 22b:** `OpenCampaign` gives the open campaign's `id`, also while the user is part of none; it is not known before the first read.
- **For section 23:** `CampaignContent.campaigns` has every campaign of the user's, as the read of the open one found them, and none while they are part of none.
- **For sections 23 to 25:** `KeptCampaigns.refresh` is called with each read of the open campaign, and is all that takes up what was typed there. Something kept in another campaign of the user's is said nowhere until that one opens.

### 22b. feat(client): keep the answer to which session with its campaign

Branch `feat/732-answer-by-campaign`. Refs #732. Done: [#803](https://github.com/pvliesdonk/whatshisname/pull/803).

The answer to which session (`whatshisname.session-answer`) is kept per campaign. The way the answer itself is stored stays as it is: #763 changes that (section 33).

- **`SessionChoice` read the answer as it was made,** before the campaign was known, so that the question never showed first. With an answer for each campaign it reads it when it is first asked which session it is, once the campaign is known: so before anything shows.
- **The key has the campaign before the kind,** as in section 22: `whatshisname.<campaign>.session-answer`.
- **An answer from before** counts for the campaign whose latest session it names. Where it does not count it can be another campaign's, so it is not removed there before its moment. It is not moved to the new key, and beside an answer that names the campaign the one given last counts (Proposal): a tab with a build of before can still give one.
- **For section 33:** what is stored under both keys has one form, read by `parsed` in `session-choice.svelte.ts`. Once the old form is dropped, `KEY_OF_BEFORE` can only hold an answer that is dropped too, so all that reads it can go; what it still holds is then to be removed.

### 23. feat(client): name the campaign in an address

Branch `feat/732-address`. Refs #732. Done: [#807](https://github.com/pvliesdonk/whatshisname/pull/807).

The route becomes `[[campaign]]/[[entity]]`, with the first three rows of the addresses above. Rows, mentions and the way back use the new form. The page opens the campaign that the address names. The [reference](../../design/reference/sveltekit-hash-navigation.md) knows one optional parameter and not two in a row: this section adds that to it first (the `researching-references` skill).

- **An address that names nothing here**, a campaign the user is not part of included, shows the campaign the page opens, with "There is no campaign or entity to show at this address.", the same for one that does not exist. The address stays, nothing opens by itself, and the server is not asked about it.
- **The old form** is told apart by not being a campaign of the user's (`placeAt` in `src/lib/address.ts`). It gives way to the new one, as `#/` does, without a step in the history (Proposal).
- **The campaign the page opens** is the first of the user's list, wherever the address names none of theirs.
- **A step to another campaign's address** runs the `onNavigate` of the component that goes and not of the one that comes. The first must not read its campaign again for it. It goes from the page at once with its address, before the other was read (Proposal): "Reading the campaign…", or why it could not be read with "Try again", shows in its place. No sheet opens by itself, and each campaign keeps its own text.
- **Put out of the campaign the address names** while part of another: the first of the others opens, under the same line.
- **Until section 25 an archived campaign offers all that one in use does:** ＋, Edit, More, Correct, the session button and the entry bar. The server refuses each save with `campaign-archived`, of which the page says "The server answered with error 409.", and what is typed stays; section 25a gives it words of its own. At `#/` the first campaign opens even when it is archived, until section 24.
- **For section 23b:** three parts match no route. One and two match this one, whatever they are.
- **For section 24:** `placeAt` is where "the campaign the page opens" is decided; its last lines take the first of the list. A choice only has to be a link to `#/<campaign>`: the route's `$effect.pre` goes there. Until the other was read, the bar has the notebook's name. The page's `main` has focus then.
- **For section 25:** `CampaignReader.campaigns` has the user's campaigns, archived ones too, also before the open one was read.
- **For sections 28, 33 and 40:** a static part wins over an optional one, so `roster`, `setup` and `campaigns` can be routes beside this one.

### 23b. fix(client): answer an address that is too long with a page of ours

Branch `fix/635-long-address`. Closes #635. Done: [#808](https://github.com/pvliesdonk/whatshisname/pull/808).

An address with more parts than the route knows shows a bare 404 today. It gets an error page of ours with a way back.

- **For section 24:** the button "Open the notebook" of `client/src/routes/+error.svelte` leads to `#/`, so it follows whatever that opens.
- **For sections 28, 33 and 40:** an address with more parts than their routes take gets that page. When a `load` throws or a page fails to render, it says "This page could not be shown."
- **For tests that replace `goto`:** Vitest hides a rejection from a promise that a `vi.fn` returns; `layout.svelte.test.ts` shows a way round.
- **An address whose percent signs do not decode** still shows a blank page: [#810](https://github.com/pvliesdonk/whatshisname/issues/810), outside this milestone's sections.

### 24a. feat(client): open the campaign that was open last

Branch `feat/732-last-open`. Refs #732. Done: [#811](https://github.com/pvliesdonk/whatshisname/pull/811).

At `#/`, and wherever an address names none of the user's campaigns, the one that was open last on this device opens when it is in use, and else the newest in use. It is kept per user (`src/lib/last-campaign.ts`).

- **The newest** is the last of the server's list that is in use: a campaign's answer has no moment of its own, and the API promises the order in which they were made (`docs/design/api.md`, Resources).
- **What was open last** is noted once a campaign was read, an archived one too. That one does not open by itself while another is in use, so the newest in use does (the decision's "if that one is archived").
- **While all are archived** none opens (section 26).
- **Who the user is** is asked before that choice, only when it depends on it: the address names none of theirs, and more than one is in use. It is one request more.
- **A page goes by what it opened itself** (Proposal), so that it does not change campaign when another tab opens one.
- **A link of the old form**, `#/<entity>`, leads nowhere once another campaign than its own opens by itself: "There is no campaign or entity to show at this address." It follows from the decisions, since the old form opens in the campaign the page opens.
- **A step to `#/` in an open page** reads nothing: the open campaign stays, and its address takes the place of `#/` only at the next read.
- **For section 24:** a campaign that was chosen needs nothing more to be the one that opens next time. `placeAt` gives the campaign only by what was open last when it is told that, as `CampaignReader` does; `CampaignPage.svelte` uses the rest of its answer.
- **For the browser tests:** `giveLowTide` in `client/e2e/campaign.ts` gives a campaign that is the newest, so it opens at `#/`. In the page's tests `keptKeys` gives what the browser keeps without the campaign that was open last, which every page keeps.

### 24. feat(client): choose between campaigns

Branch `feat/732-choose`. Refs #732. Done: [#812](https://github.com/pvliesdonk/whatshisname/pull/812).

The campaign's name in the top bar opens the choice for a user with more than one, the archived ones apart ([the look](../../design/look.md), Choosing a campaign).

- **As the canvas draws it** (`CampMain`, `CampChoose`, `TabletCampChoose`): the name with the arrow of the session button, in a button inside the heading. It opens a sheet "Campaigns", with a row for each campaign in use, the open one marked and with "Open now", then "Archived" as a heading over the others, and Close.
- **The rows are links,** where the canvas draws buttons, since the look has rows that open something as links, so that they open in a new tab too. A tap on the open one only closes the sheet (Proposal).
- **Newest first,** in each group (Proposal; no source says it): the newest is most likely the one played now and what opens by itself where none was open before, and the order does not change with what is open.
- **A campaign the user is put out of** leaves the choice at the next read, the open choice included, and focus on its row goes to the open one's. When only one is left the choice goes with its button. When it was the open one, the page opens another as at `#/`, as section 21b has it.
- **A move or a start of a session under way** as the user chooses another campaign goes on, and how it ended stays unsaid (Proposal): nothing typed can be lost by it, the first campaign is read afresh when it opens again, and the line would stand on another campaign's page. The sheet is held while it saves, so only a phone's second Back in a row, which closes any dialog, leads away from it.
- **While another campaign is read or could not be,** the bar has the notebook's name, which is no campaign's, and no choice: Back leads to the first again, and Try again reads.
- **For section 25:** the choice leads to an archived campaign, whose page has all that one in use has until then. Its name in the bar goes on opening the choice there.
- **For section 26:** while all are archived the choice has only the group "Archived". `giveCampaigns` in `client/e2e/campaign.ts` gives a page's user more campaigns, archived ones too, without their parts.
- **The styles of the rows** are in `CampaignsSheet.svelte` and, for buttons, in `MoveEntitySheet.svelte`. A third sheet with such rows is the moment to take them out, in a pull request of its own.
- **For the browser tests:** `page.goto` to a campaign's lists, after typing in one of its panels, opens that panel again. The panel's Back button leads to the lists.
- **For a sheet that leaves the page while it is open:** WebKit gives focus to what comes in its place only because `Sheet.svelte` has the browser work out the styles first, in one line.

### 25a. feat(client): say that a campaign was archived when a save is refused

Branch `feat/732-archived-refusal`. Refs #732. Done: [#813](https://github.com/pvliesdonk/whatshisname/pull/813).

A save that the server refuses with `campaign-archived` says why, keeps the text and reads the campaign again ([the look](../../design/look.md), Part of no campaign). The archived campaign still offers all that one in use does.

- **The words** are "The campaign was archived. Nothing in it can be changed until it is brought back." (Proposal). They are true right after the refusal, while the campaign is archived, and beside a kept text once it is back.
- **Caught in one place,** `onCampaignArchived` of `createApi` beside `onCampaignGone`, so that a text, a new entity, a correction, a move and a start of a session all have the campaign read again.
- **What was sent stays kept** with its `request_id`, and the next try sends the same: the refusal does not say that an earlier try did not arrive ([Errors](../../design/errors.md), campaign-archived).
- **For the tests:** the fake server refuses a change in an archived campaign, and `setArchived` in `client/tests/support/campaign.ts` archives the campaigns of a notebook or brings them back.

### 25. feat(client): read an archived campaign

Branch `feat/732-archived`. Refs #732. Done: [#814](https://github.com/pvliesdonk/whatshisname/pull/814).

The line "This campaign is archived. Nothing in it can be changed.", without Bring back until section 25b. No session button, ＋, Edit, More, Correct or entry bar. Files: a component for the line, `CampaignPage.svelte`, `EntityPanel.svelte`, `opening.svelte.ts`, `waiting.svelte.ts`, and `session-sheet.svelte.ts` or `campaign-sessions.svelte.ts`.

- **Where the line stands,** as the canvas draws it (`CampArchived`, `TabletCampArchived`, `CampArchivedPanel`): under the top bar on `surface-container`, and in a phone's panel at its foot, where the entry bar was. Not in the tablet's pane, beside which the first is in sight. `EntityPanel` has no place at its foot for it yet.
- **Something typed as a read finds the campaign archived** (Proposal): the open sheet, or the entry bar of the open panel, stays with its text and says why until the user leaves it. Its Save stays usable, since someone else may have brought the campaign back; refused again it says the same and loses nothing. Once left, the text shows nowhere until the campaign is back.
- **Nothing typed** (Proposal): the sheet or the bar goes at once, and so do the sheets that move an entity and start a session.
- **What goes too, which the issue does not name** (Proposal): "Go on" above a journal (`waiting.withoutCorrect`), the "not saved" lines over the lists (`notSaved` in `WhatWaits`, `leftInSheet`), what the page opens by itself after a reload (`Opening.goOn`), and both versions of a correction (`BothTexts`) unless its sheet is the one that stays.
- **A text about an entity that is gone,** with its "Throw it away", is hidden while its campaign is archived. One that names no campaign still shows.
- **At an address that names no campaign of the user's** an archived campaign still gives way to one in use, as the look says. The open sheet goes with it, and its text is kept.
- **Focus:** the effect in `CampaignPage.svelte` that gives it back when what shows changes should do for what goes here.
- **What is kept on the phone** for it stays kept, and is offered again once it is brought back.
- **The quality floor** gets an archived campaign as a state.
- **What stays is what showed before** (Proposal): `StaysOpen` in `client/src/lib/stays-open.svelte.ts` remembers the text in the open panel's bar at each read, so that a text that was left, or that waits from an earlier page, does not come up in an archived campaign. A field that is emptied there goes at the next read, not under the user's hands.
- **For section 25b:** the line is `ArchivedLine.svelte`, twice on the page on a phone with a panel open, of which one is out of sight. Its height already has room for a button. Once a read finds the campaign in use all is offered again, so Bring back needs only that read. In a browser test, `giveArchived` in `client/e2e/campaign.ts` archives the page's campaign; call it after `giveSessions`.

### 25b. feat(client): bring an archived campaign back

Branch `feat/732-bring-back`. Refs #732. Done: [#817](https://github.com/pvliesdonk/whatshisname/pull/817).

Bring back in the line of section 25. Files: `api/client.ts`, `campaign.svelte.ts`, a module for the state of the try, the line's component and `CampaignPage.svelte`.

- **The request** is a PATCH of `/api/campaigns/{id}` with `archived: false` and `based_on`, the `position` of the read of the list of campaigns. The client throws that away: `readOnce` in `campaign.svelte.ts` keeps only the campaigns.
- **Someone else brought it back already** (Proposal): the server answers 200 and changes nothing. That is a success: the page reads again and says nothing of the other user.
- **`changed-since`** comes only when it was brought back and archived again since the read (Proposal): the page reads again, says so, and leaves it to the user to choose Bring back again.
- **Any other refusal, or no answer,** is said as for a move, with the same care for a login that is someone else's by now (`notTheirs`).
- **What was kept for the campaign** is offered again where it was typed. The test of Review focus 3 from end to end is here.
- **What it says** (Proposal): "The campaign is in use again." after every 200, since the answer does not tell who brought it back, by way of `LastDone`, so `last-done.svelte.ts` and `view/WhatWasDone.svelte` change too. A failure gives only its reason, in the line itself; after one that leaves open whether the try arrived, a read tells.
- **For section 26:** `CampaignReader.broughtBack` shows a campaign in use by its id before the next read, also one that is not open. `BringBack` in `client/src/lib/bring-back.svelte.ts` brings back only the open one. Since section 34a these are `showArchived` and `ArchiveCampaign`.
- **For the browser tests** of sections 26 to 41: `answerBringBack` and `bringBack` in `client/e2e/campaign.ts` answer the request, because `giveArchived` archives nothing in the database that all tests share.
- **For the page's tests:** the position of the fake server's list of campaigns changes each time `setArchived` archives them or brings them back (`campaignCorrections` in `client/tests/support/campaign.ts`).
- **On a phone** a panel whose bar stayed with a typed text has no Bring back until the user leaves the text: its foot has the bar, and the lists have the line.

### 26. feat(client): open none of the campaigns when all are archived

Branch `feat/732-none-in-use`. Closes #732. Done: [#818](https://github.com/pvliesdonk/whatshisname/pull/818).

"None of your campaigns is in use" over the list of them. None opens by itself, also not the last one open on this device.

- **A read has a third outcome,** `noneInUse` in `client/src/lib/campaign.svelte.ts`: the user and their campaigns, beside the campaign's content and `outsider`. `CampaignPage.svelte` shows it, with `view/NoneInUse.svelte`.
- **At an address that names no campaign of the user's** the list shows under the line that says so (Proposal), so a link of the old form, `#/<entity>`, leads there too while all are archived.
- **The way back** to the list is the browser's Back or `#/`, since the canvas draws no control for it. With one archived campaign there is none in the page itself.
- **The last campaign, archived while it is open,** stays where the address names it. Elsewhere the list takes its place, with an open sheet, and the text is kept (Proposal).
- **The order** is newest first, as in the choice of a campaign (Proposal).
- **When the login ends by itself** the list stays, as a campaign does; logging out takes it off (Proposal).
- **For section 27:** `NotInRoster.svelte` is still for a user who is part of no campaign alone. A user whose campaigns are all archived is part of them, and never gets it.
- **For sections 33 and 34:** archiving the last campaign in use from a screen at its own address leaves it open, to read only.
- **For the browser tests:** `giveArchived(page, others)` in `client/e2e/campaign.ts` archives the page's campaign and gives its user more archived ones. A test that wants the campaign has to open it at `addressOf`, since `#/` has the list.

## The roster's screen (#733)

### 27. feat(client): tell a user without a campaign whom to ask

Branch `feat/733-in-none`. Refs #733. Done: [#821](https://github.com/pvliesdonk/whatshisname/pull/821).

`NotInRoster.svelte` says whom to ask, with the user's username; their identifier with Copy only while the notebook has no admin. A user without a `preferred_username` gets no line for it.

- **The identifier is the subject,** which `WHATSHISNAME_ADMINS` takes, and not the notebook's own identifier of the user.
- **The words over it and the layout** are the canvas's (`CampNone`, `CampNoAdmin`).
- **For sections 29 to 32:** the page sends a user to someone in the campaign, who can add them only through the API until these are there. The README (Temporary: the campaign's members) and the look (Part of no campaign, "through the API so far") say so, and `login.md` (Telling the client) says that no screen shows others' usernames: correct each in the section that makes it untrue.
- **For section 43:** the README explains how to find a subject in the part on the roster file, step 2, and `WHATSHISNAME_ADMINS` points there: keep that text when the part goes.

### 28a. refactor(client): keep what a campaign's screens share above them

Branch `refactor/733-shared-above`. Refs #733. Done: [#822](https://github.com/pvliesdonk/whatshisname/pull/822).

The `CampaignReader`, what is typed (`KeptCampaigns`) and the load function move from the page `[[campaign]]/[[entity]]/` to a layout in `[[campaign]]/`, which gives the first two to its screens as a context (`src/lib/campaign-screens.ts`). There is one screen until section 28, so nothing changes for a user; what the page's tests and the browser tests check stays as it is.

- **Why a layout:** SvelteKit takes a page away as a link leads to another route, and what it holds with it. In a browser that keeps nothing, a text that is typed would be lost by a look at the roster ([reference](../../design/reference/sveltekit-hash-navigation.md), Two routes under one layout).
- **For sections 28 and 33:** a page under the layout takes the context with `campaignScreens()` and has the answers for the menu in its `data`. The tests render a page in its layout by `client/tests/support/PageInLayout.svelte`.
- **For section 33:** after a page that threw, Back mounts the layout anew with the old `data`, without a new load. After an address with no route it loads again.

### 28b. fix(client): let a campaign's page come back as it was left

Branch `refactor/733-page-comes-back`. Refs #733. Done: [#824](https://github.com/pvliesdonk/whatshisname/pull/824).

The page of a campaign is made anew when the user comes back to it, from another campaign and, from section 28 on, from the roster. It then shows what they left, and what became of a save that was under way.

- **A fix, not a refactoring,** although the branch says so: a user could notice part of it before there is a roster. Someone who went to another campaign and back while a save was under way did not see the entry it added until the next read.
- **A change that ends after its page went** has the campaign read again by `CampaignReader.readUnseen`, if that campaign is open by then, and the open journal with it. The campaigns are compared by their id and not by their `OpenCampaign`, because that is another object after a step to another campaign and back.
- **Coming back** opens no panel and no sheet by itself, also when something is typed and not saved (Proposal). The lists name what is typed, as they do for any text left elsewhere. `OpenCampaign.isFirst` cannot tell, since it stays true for the campaign the page opened with. The route tells `CampaignPage.svelte` (`comesBack`): the open campaign had been read (`OpenCampaign.wasRead`) as the route's component was made.
- **Focus** goes to the open panel, or else to the page's `main`, unless something has it already (Proposal). A read that puts another campaign in the page's place still gives none when nothing had it.
- **Left as it is:** when the user opens ＋ again on the page they came back to, while its save is still under way, the sheet goes empty once that is saved and does not close. Nothing is sent twice.
- **For sections 28 and 33:** `client/tests/support/PageInLayout.svelte` puts another screen in the page's place with `isAway`, which is how `page-coming-back.svelte.test.ts` checks this without a second route.

### 28. feat(client): show a campaign's roster

Branch `feat/733-roster`. Refs #733. Done: [#825](https://github.com/pvliesdonk/whatshisname/pull/825).

Roster in the menu, and its screen: the members, "You", "No user linked", "Not logged in yet", and the archived ones apart. On a tablet as drawn. In an archived campaign it is the same without what changes it.

Eight files and about 500 new lines with styles and comments, beside about 100 that only moved; the coordinator of this milestone's builders accepted 400 to 450 for one behaviour.

- **The drawings** are `Roster`, `RosterDark`, `TabletRoster` and `TabletRosterDark`, and `CampMenu` for the menu. `AdminCampaign` has the same rows without the line over them, and "Archived members" for the heading: leave both to who shows the component. The screen has Back, "Roster" and the campaign's name in its bar, and no menu. The order of `CampMenu` (Logged in as, Log out, Server) differs from today's menu, which stays as it is.
- **The route** is `[[campaign]]/roster` under the layout of section 28a. Tried in the browser: it wins at `#/<campaign>/roster` and at `#/roster`, an address with a part more gets the error page, and the layout stays as a link, Back and Forward lead between the campaign's page and the roster.
- **The files:**

| File | What it does |
|---|---|
| `routes/[[campaign]]/roster/+page.svelte` | The route: takes `campaignScreens()`, decides between the roster and the campaign's page, and holds `afterNavigate` |
| `src/lib/RosterPage.svelte` | The screen: its reads, the archived line, Back and focus |
| `src/lib/view/Roster.svelte` | The rows. It gets only the members and the user's id, since section 41 shows it to an admin who cannot read the campaign itself, and leaves the line over the rows and the heading of the archived ones to its caller, which shows it twice: with the members in use, and with the archived ones |
| `src/lib/view/ScreenBar.svelte` | The bar with Back, the screen's title and the campaign's name; Campaign setup (section 33) uses it too |
| `src/lib/view/CampaignLinks.svelte` | The link to the roster, with a divider, above the menu's lines about the user, only while a campaign's content shows; sections 33 and 40 add theirs |
| `src/lib/CampaignRoute.svelte` | The wrapper by which both routes show `CampaignPage.svelte`: the `{#key reader.open}`, the menu, what a user reads who is part of no campaign and `comesBack`, all of which `[[entity]]/+page.svelte` has now |
| `src/lib/view/BehindLine.svelte` | The line "What others wrote lately may be missing here." with Try again, taken out of `CampaignPage.svelte` and shown by both screens |
| `src/lib/campaign.svelte.ts` | Keeps `members`, a `Read<readonly Member[]>`, in `CampaignContent` |

- **The members come with the read of the campaign** (Proposal): `readPartsOf` reads them already and keeps nothing of them. Keep them with the `position` of their read, which sections 29 to 32 need for `based_on`. Each fixture that builds a `CampaignContent` needs them then.
- **When the roster shows:** while nobody logged out, there is content, and `content.campaign.id` is the address's `campaign`. In every other case, the first read and its failure included, the route shows the campaign's page through the wrapper, with `{ campaign: params.campaign, entity: 'roster' }`, or `{ campaign: 'roster' }` at `#/roster`. Key the screen on `reader.open` and the user's id.
- **Where the address leads to no campaign of the user's** (Proposal), the campaign's page therefore shows, exactly as at `#/<not theirs>/<entity>`, without a step to another address. So it does for someone who is put out while they look at the roster, or who is part of none, or whose campaigns are all archived.
- **`#/roster` without a campaign** (Proposal) says "There is no campaign or entity to show at this address.", as any other first part that names nothing. `CampaignPage.svelte` does so by itself when it is given `roster` for the part that names nothing.
- **It reads again** in the route's `afterNavigate`, when the user comes from another route, no read is under way and the login lasts; and when it is shown again (`onShownAgain`), where it also calls `kept.showAgain(user)`, as the campaign's page does. It has an API client of its own, whose `onCampaignGone` and `onCampaignArchived` read again.
- **The rows:** in the server's order, as they were added, at least 60 px high. "· You"; "· No user linked" without a `user_id` and a `waits_for`; "· Not logged in yet" with a `waits_for`; on archived members too. The name in `waits_for` is not shown, so that [login](../../design/login.md) stays right that no screen shows others'. Over them "Whoever is linked to a user reads everything in this campaign and can change it.", and "Archived" as an `h2`. No pencil, no Add and no Bring back of a member yet.
- **The archived line** is the whole line of section 25b, with Bring back, which works on the roster too (Proposal). The screen has its own `LastDone` and `BringBack` for it, and says "The campaign is in use again." politely.
- **Back** is `history.back()` when the campaign's own page is one step behind: the user came from another route in the same campaign by a link, or by `popstate` with a delta of 1. Otherwise it is `goto('#/<campaign>', { replace: true })`. After a return to an entity's panel, the panel's own Back replaces its entry, as after a reload.
- **Layout:** `<main aria-labelledby tabindex="-1">` holds the bar, the archived line and the rows, and scrolls as one, as a phone's panel does; with Back inside it, a keyboard can scroll it. On a tablet the content is 640 px wide and centred. It keeps to the safe areas. The document title is "Roster · Whatshisname".
- **Focus** goes to `main` as the screen opens, and again when Bring back or Try again had it and goes. The way back is section 28b's.
- **Browser tests:** to the roster by the menu, and back by the bar's Back and the browser's, and Forward, with focus on both sides; a typed text that survives the way there and back in a browser that keeps nothing (`refuseToKeep`); a save under way meanwhile; put out while looking; the address of someone else's campaign; archived, with Bring back; where all stands on a phone and a tablet; the safe areas; the quality floor for a phone, a tablet and an archived campaign, light, dark and with reduced motion; and the menu in `e2e/top-bar.spec.ts`. The members that a test gives have to link the server's own user (`servedUser`), as `giveLowTide` does, or the read takes them for put out.
- **For sections 29 to 32:** `RosterPage.svelte` has the API client, the reads and `content.members.position`. A control in a row is a prop of `Roster.svelte`. A change that ends after the screen went calls `reader.readUnseen`, as its Bring back does. Nothing on this screen is kept in the browser yet. The document [The look](../../design/look.md), The roster, says that it changes no member.
- **For section 33:** `ScreenBar.svelte` takes the title and the campaign's name, `m.screen_page_title` makes the document's title, `CampaignLinks.svelte` gets a prop for each address, and `CampaignRoute.svelte` shows the campaign's page while there is nothing for the screen to show. The route's `isStepForward`, `isThisPage` and `back` are the roster's own; a second screen is the moment to share them, with what `MainAndPanel.svelte` has like them.
- **For the tests of these:** `giveMembers` in `client/e2e/campaign.ts` answers with a member in every state, and `PageInLayout.svelte` shows the roster with `isOnRoster`. A browser test that looks for Back by name needs `exact: true`, or it finds Bring back too.
- **For section 40:** the link to all campaigns shows also without a campaign, when `CampaignRoute.svelte` leaves `CampaignLinks.svelte` out.

### 29a. feat(client): keep a member's name until the server has it

Branch `feat/733-keep-member-name`. Refs #733.

Done: [#826](https://github.com/pvliesdonk/whatshisname/pull/826).

What the sheet of section 29 stands on, without a screen: the call that adds a member, and the name that is typed, with its `request_id`, until the server has it.

- **The browser keeps the name with its `request_id`** (Proposal), as a fifth kind beside those of `kept-texts.svelte.ts`. [The look](../../design/look.md) promises of what is typed in a sheet that it is there after a reload, a closed tab and logging in again, and logging in loads the page afresh. Without the `request_id`, a save whose answer was lost would then add the member twice.
- **It is no place where the campaign opens by itself** (Proposal): `lastOf` leaves it out, and only the sheet's own control brings it back. The lists do not name it either, nor does what a user reads who is part of no campaign: it is one name, and it means nothing outside its campaign. It stays in the browser then.
- **An earlier try that arrived under another name** (Proposal): the refusal `request-id-reused` gives the member which that added, `UnsavedMember.arrived` has that name, also in a page loaded later, and the next save goes with a new `request_id` and adds what is typed as one more. An entity's sheet shows both versions there; with one field there is nothing more to show than the name.

### 29. feat(client): add a member

Branch `feat/733-add-member`. Refs #733.

Done: [#827](https://github.com/pvliesdonk/whatshisname/pull/827).

The sheet with a name. Its line for the user comes with section 31d. A failed save keeps what was typed and sends the same `request_id`. Section 29a has the call and what is typed; this one is the screen.

- **The drawings** are `RosterAdd` and `RosterAddDark` for the sheet, `Roster`, `TabletRoster` and their dark ones for the button, and `SheetNotSaved` for a save that failed. The button "Add a member" is tonal, 44 px high, at the left, with 12 px above it and 16 px beside it, below the rows of the members in use and above "Archived". The sheet has the heading "Add a member", one filled field "Name" with the focus, and Cancel and Add at the right of its foot. Its lines "User" and "Characters" are section 31d's and another milestone's: leave them out.
- **The files:**

| File | What it does |
|---|---|
| `src/lib/view/MemberSheet.svelte`, new | The sheet, on `Sheet.svelte`: the field, the line `m.text_not_kept()` while `kept` is false, and the foot. `held` while it saves, and the field `readonly` then: a name that changes while the page asks who is logged in is not sent, and nothing says so. Sections 30 and 31 put more in it |
| `src/lib/add-member.svelte.ts`, new | What the open sheet holds, saving, and why it is not saved: `AddMemberState`, apart from the screen as `AddSheetState` and `BringBack` are, so that it is tested without one |
| `src/lib/RosterPage.svelte` | The button, the sheet, and where focus goes |
| `src/lib/last-done.svelte.ts` | That a member was added, until the user goes on |
| `client/messages/en.json` | The new words |

- **The foot is `SheetEntry.svelte` without `onanswer`,** which shows no field then: the alert "Not saved.", "Saving…", Cancel, and Add or Retry (`retries`). Give it an empty `label` and `text`, and no `session`, `asks` or `onanswer`. The existing sheets stay as they are.
- **What is typed** is `kept.in(<campaign>).members.ofUser(<user>)`. Take it once, as the sheet opens, and hold it until the sheet has closed: while nothing is typed each call makes another. Esc and a tap beside the sheet keep it, and the button brings it back. Cancel is `discard()`. That and a save that succeeds empty it at once, so ask `mayHaveArrived` before `discard()`: a try that may have arrived has the campaign read again, as in `AddSheetState.discard`.
- **Why it is not saved:** `whyRefused` has the words for most reasons, and `not_saved_elsewhere` for `saved-elsewhere`. Without a `problem`, as in a page loaded since: `not_saved_unconfirmed` when `tried`, then `arrived`; nothing while the name is blank. When both are set, `tried` is a try after the one that arrived, and the button is Retry, which the words for `arrived` do not fit. What stands of someone else being logged in goes with the next read (`KeptMembers.refresh`). `m.text_kept()` follows while `kept` is true. In an archived campaign `whyInArchived` puts its words before it.
- **For an earlier try that arrived** (`saved-before`, or `arrived`), a line of its own (Proposal): "An earlier try did arrive: “{name}” is on the roster already. Add puts what you typed there as one more." The button is Add then, not Retry. Have the campaign read again, so that the roster shows that member.
- **After a save** the sheet closes, the campaign is read again, and a polite live region over the members says "Added “{name}”." (Proposal), by the name in the answer. When the screen went meanwhile it calls `reader.readUnseen`, as Bring back does; what was typed is gone from the browser by then. When someone else is logged in by then, it says and closes nothing for them (`AddSheetState`).
- **Focus** goes back to the button as the dialog closes. Where the button went, since the campaign was archived, it goes to `main` (`takeFocus`).
- **In an archived campaign** there is no button. A sheet that is open as a read finds it archived stays while something is typed, says why, and goes when nothing is.
- **When a name can be sent:** once it has something besides blanks (`isBlank`). It goes as it was typed, without a longest length, and two members may have the same one. Nothing in the client says otherwise.
- **Someone put out** loses the screen and the sheet with it at the next read: the route is keyed on that already.
- **The documents:** `look.md`, The roster ("changes none of them"), with its paragraph on the tests, and Part of no campaign; `api.md`, what the client uses; under Member and Open in `ontology.md`; `RosterPage.svelte`'s row in `architecture.md` ("It saves nothing else") and `UnsavedMember`'s ("No screen shows it yet"); in `threat-model.md` the row of the name ("No screen types one yet"), what the browser keeps under Today, and what is not sent as someone else (T21); and `README.md`, "Temporary: the campaign's members" and what the app does. The file is still needed: a member added here is linked to nobody until section 31.
- **Browser tests:** adding a member on a phone and on a tablet, with the focus and the live region; a save that fails, then Retry; a reload with a name typed; the safe areas; and the quality floor for the open sheet and for one that was not saved. `giveMembers` in `client/e2e/campaign.ts` answers every method on `/members` with the list, so an add would get the list back: answer by method, as `answerCorrection` does.
- **Component tests:** `serving` in `client/tests/support/campaign.ts` adds a member, knows a repeat and refuses another name with the same `request_id`, and `losingFirstAnswer` loses the first answer.
- **For section 30b:** `MemberSheet`'s `unsaved` prop has the type `UnsavedMember`, to be widened for a correction; its heading and "Add" are fixed in the component.
- **For the browser tests of sections 30b, 30c and 31:** `giveMembers` in `client/e2e/campaign.ts` answers GET only, and `answerMember` and `addMember` answer the POST; another method needs a helper of its own.
- **For section 31d:** the README, the look (Adding a member) and the ontology say that a member added in the app is linked to nobody.
- **For all that follow:** `RosterPage.seeThrough(change)` wraps a save that may outlast the screen, and `LastDone.sayMemberAdded` is the pattern for what the roster says.

### 30a. feat(client): keep a member's correction until the server has it

Branch `feat/733-keep-member-correction`. Refs #733.

Done: [#828](https://github.com/pvliesdonk/whatshisname/pull/828).

What the sheet of section 30b stands on, without a screen: the call that corrects a member's name, and the name that is typed, with what the user began from, until the server has it.

- **It is a correction like that of an entity:** `UnsavedMemberCorrection` (`src/lib/member-correction.svelte.ts`) is a third class on `UnsavedFields`, with the one field `name`. A lost answer, a `changed-since` with both versions, a reload, a new login and another tab are then as they are for a title. `UnsavedFields` gets the kind of answer as a parameter, since this one is answered with a member and not with an entity.
- **The browser keeps it as a sixth kind** (Proposal), one for each user and member, under `whatshisname.<campaign>.rename.<user>.<member>`. As with the member that is being added, it is no place where the campaign opens by itself, the lists do not name it, and neither does what a user reads who is part of no campaign.
- **`correctMember` takes the name alone.** Section 30c adds `archived` to what it sends, and section 31 the link with its refusals.

### 30b. feat(client): correct a member's name

Branch `feat/733-correct-member`. Refs #733.

Done: [#829](https://github.com/pvliesdonk/whatshisname/pull/829).

The pencil in each row, and the sheet behind it with the name. Section 30a has the call and what is typed; this one is the screen.

- **The drawings** are `RosterMember` and its dark one for the sheet, `Roster`, `TabletRoster` and their dark ones for the pencil. The pencil is a button at the end of each row of the members in use, named "Edit Joost", with the icon that Edit has in an entity's panel. It is 44 px and in the accent, as every icon button of the app, where the canvas draws 48 px in grey. The archived members have none, as drawn: they have Bring back (section 30c). The sheet has the heading "Edit member", the field "Name" with the focus, and Cancel and Save at the right of its foot. Its lines "User" and "Characters", and Archive at the left of the foot, are section 31's, another milestone's and section 30c's: leave them out.
- **The files:**

| File | What it does |
|---|---|
| `src/lib/correct-member.svelte.ts`, new | What the open sheet holds, saving, and why it is not saved: `CorrectMemberState`, as `AddMemberState` is, with the words for a changed name and for both versions |
| `src/lib/view/MemberSheet.svelte` | Takes a correction too: the heading and the words of the button are its caller's |
| `src/lib/view/Roster.svelte` | The pencil, only when it is given `onedit`: an archived campaign and an archived member's row have none |
| `src/lib/RosterPage.svelte` | The sheet, the choice between two versions, and where focus goes |
| `src/lib/choice.svelte.ts` | `Typed` gets the correction of a member |

- **What is typed** is `kept.in(<campaign>).memberNames.of({ user, member: <member>, title: <name> })`, and `begin` gives it what the user reads: the name, with `content.members.position`. As with an entity, `begin` leaves alone what was typed before.
- **After a save** the campaign is read again and the sheet closes. Nothing is said, as after a correction of a title: the row has the new name. With nothing corrected Save only closes the sheet. When the screen went meanwhile, `seeThrough` has the next one read.
- **When someone else changed the name** (Proposal), the sheet does as the one for a title (`CorrectSheetState`, `versionsOfCorrection`): `BothTexts` opens over it, "This name has changed", with "Save mine" and "Keep it as it is now". Its `Version` shows a name as it does a title. After a reload the sheet says that the name was changed, and "Save shows both, and you choose."
- **Why it is not saved:** `whyRefused` has the words for most reasons, `m.correct_unconfirmed()` those for a try that was not confirmed, and `no-such-member` needs its own, "This member is no longer there.": no member is ever deleted, so only an answer from another notebook gives it. `m.text_kept()` follows while `kept` is true, and `whyInArchived` puts its words before all of it. `not-corrected.ts` is about entities and entries, and stays as it is.
- **Cancel** is `discard()`. A try that may have arrived, or was refused, has the campaign read again as the sheet closes, whichever way.
- **Focus** goes back to the pencil as the dialog closes. Where that went, since the campaign or the member was archived, it goes to `main` (`takeFocus`).
- **In an archived campaign** there is no pencil. A sheet that is open as a read finds it archived stays while something is typed, says why, and goes when nothing is, as in section 29. A member whom someone else archived meanwhile can still be renamed ([API](../../design/api.md), Correcting a member), so that sheet stays as it is.
- **The user's own name** in the top bar's menu is what the login service gives, and not the member's: nothing there follows a rename. An entry's writers are named by their member, so the panels show the new name at their next read.
- **The documents:** `look.md`, The roster ("correcting, linking and archiving one is through the API so far") with a section Correcting a member and its tests; the ontology under Member and Open; `api.md`, what the client uses; `architecture.md`, the new file and "No screen shows it yet" at `UnsavedMemberCorrection`; in the threat model "No screen types one yet" in the row of section 30a, what the browser keeps under Today, and what is not sent as someone else (T21); in the look also Part of no campaign, which says that the name of a member who was not added is not shown there; and the README, what the app does.
- **Browser tests:** a rename on a phone and on a tablet, with the focus; a save that fails, then a reload and Retry; both versions; the pencil's place and size; the safe areas; and the quality floor for the sheet and for the roster with its pencils, a long name among them. The PATCH needs a helper of its own in `client/e2e/campaign.ts`.

### 30c. feat(client): archive a member

Branch `feat/733-archive-member`. Refs #733.

Done: [#830](https://github.com/pvliesdonk/whatshisname/pull/830).

Archive in the sheet of anyone but yourself, and Bring back at each archived member. Archiving yourself leaves the campaign, which is most of the work and touches other files: section 30 has it.

- **The drawings** are `RosterMember` for Archive, a text button at the left of the sheet's foot, and `Roster` for Bring back, a text button 44 px high at the end of an archived member's row.
- **The call** is `correctMember` with `archived` alone, which widens `MemberToCorrect` and what a `changed-since` can name. It needs no `UnsavedFields`: nothing is typed. `ArchiveMember` (`src/lib/archive-member.svelte.ts`) follows `BringBack`, for both ways: one try at a time, `notTheirs` first, and a read after a try that may have arrived, which then says what became of it.
- **It shows what the server said until the next read** (Proposal), and a next try starts from the `position` of that answer. Without this a read that fails after Archive would leave the member in the wrong list, and Bring back would be refused as if someone else had changed them.
- **Archive says nothing of a name that is typed in the sheet** (Proposal): it sends `archived` alone, and the name stays in the browser until the member is in use again and their pencil is back.
- **Your own sheet has no Archive** until section 30, the one whose member's `user_id` is the user's.
- **What is said** (Proposal): "Archived “Joost”." and "“Joost” is in use again." in the roster's polite live region, by `LastDone`, by the name in the answer, until the user goes on.
- **Why it was not done** (Proposal) stands in an alert in the sheet, above its foot, and after Bring back under the name in the member's row. It is the reason alone, without "Not saved.": without an answer nobody knows. It goes with the next try, as a sheet opens or closes, and once a read shows that it is over.
- **Focus** (Proposal): the row has moved to the other list, and its button with it. After Archive it goes to that member's Bring back, and after Bring back to their pencil, so that the change can be undone at once; where that is not there, to `main`; and nowhere when the user has put it on something else by then.
- **A `changed-since`** says that someone brought the member back, or archived them again, meanwhile. The campaign is read again and shows what is true; the user chooses again. A member who is archived already, or in use already, is no conflict.
- **Bringing back is never refused for another member of the same user:** a user has at most one member in a campaign, archived or not, and that is checked at each link ([API](../../design/api.md), Linking a user; `_refuse_a_user_with_a_member` in `whatshisname.storage.members`). So there is no refusal to put in words here; section 31 has `user-has-a-member`.
- **In an archived campaign** there is no Archive and no Bring back of a member. In a sheet that stays open for what is typed, Archive goes as well.
- **After adding a member** focus goes to "Add a member" also where a tap gave that no focus, as Safari does: the look promises it, and section 29 left it on `main` there.
- **For section 30:** `archive` in `RosterPage.svelte` leaves out the user's own member, and `ArchiveMember.send` must not run for them as it is: its `read` and `follow` are the roster's, which is gone by then.
- **For section 31:** `MemberSheet.svelte` takes `archive`, and has room above it for the user's line. While `archive.saving` or `unsaved.saving` holds, the sheet is held and its field read-only: a link under way has to do the same, and `saveCorrection` in `RosterPage.svelte` has to wait for it.
- **For sections 31 and 32:** `ArchiveMember.members` is what the roster shows, and a link has to go through it, or read again, before its row is right.
- **For the browser tests:** `correctMember` in `client/e2e/campaign.ts` answers a PATCH with a name or `archived`. It starts from the members of `giveMembers` without the extra ones at each PATCH, so a second change in one test loses the first, and the extra members with it. `giveMembers` takes members with their fields. The name "Back" of the bar's button needs `exact: true` beside "Bring back".

### 30. feat(client): archive yourself

Branch `feat/733-archive-yourself`. Refs #733.

Done: [#831](https://github.com/pvliesdonk/whatshisname/pull/831).

Archive in your own sheet, the question before it, and the way out of the campaign. Section 30c has the button, the call and what a failed try says.

- **The drawing** is `RosterYourself` with its dark one: a sheet with the heading "Archive yourself?", "You then no longer see Ember Coast. Another member or an admin can bring you back." with the campaign's name, Cancel, and a filled Archive in the place of Save.
- **Only your own member is asked about,** the one whose `user_id` is the user's. The question is in the same sheet, as that before an entry is removed (`CorrectEntrySheet.svelte`), with focus on Cancel, which leads back to the name with what is typed. Its Archive is clear of where the first Archive stood, so that a double tap archives nobody (#640). The question goes when a read finds the campaign archived.
- **The last member with a user** can archive themselves too ([API](../../design/api.md), Correcting a member). The question says who can bring them back, as drawn, and no more.
- **After archiving yourself** (Proposal) the page shows what `#/` leads to, with that address in the roster's place in the history: the campaign that was open last or the newest in use opens (section 24a), the list of the archived ones when only those are left (section 26), or section 27's page. Nothing is said of it: another page has taken the roster's place.
- **The way out, as built.** The plan first had the page let go, go to `#/`, wait for that and only then read. That left Back open, which leads to an address of the campaign again and would say that there is nothing at it. Instead the address of a campaign that the user left leads where `#/` does:
  1. `archive-member.svelte.ts` calls `reader.startLeaving(id)` before the request. The reader keeps that in memory and never clears it, since a request can still arrive after its answer was lost.
  2. `reader.hasLeft(id)` holds once the user asked to leave and the campaign is not in `campaigns`. `CampaignRoute.svelte` then takes the address for `#/`, and an effect in `[[campaign]]/+layout.svelte` puts `#/` in its place without a step in the history. That covers the way out, a lost answer and Back.
  3. After the answer `leaveCampaign` in `RosterPage.svelte` calls `reader.leave(id)`, which drops reads under way, takes the campaign out of `campaigns` and opens an `OpenCampaign` for what `#/` leads to, and then `reader.read()`, which is the reader's own and outlasts the screen.
- **When the answer is lost,** the read that follows a failed try finds the campaign gone, and `hasLeft` does the rest.
- **A failed try** leads back to the name with why, and the next Archive asks again.
- **The refusal of any request after it** is no surprise then: `onCampaignGone` reads again, which finds the same.
- **What was typed in the campaign** stays in the browser, as for anyone who is put out ([look](../../design/look.md), Part of no campaign). The new `OpenCampaign` gets the one that was left, so that the titles for the mentions in it (`lostEntities`) are there still for a user who is left in no campaign.
- **For the tests:** `serving` in `client/tests/support/campaign.ts` and `giveMembers` in `client/e2e/campaign.ts` went on giving the campaign to a user whose own member is archived. `serving` stops now, and in the browser tests `archiveYourself` answers the request and stops giving it, as `putOut` does. A double tap is two clicks of the mouse at the place of the first Archive, so that the second lands on whatever is there by then.
- **The documents:** `look.md`, Archiving a member and Part of no campaign; the ontology, Member; `api.md`; `architecture.md`; the README, twice, each where they say that archiving yourself is through the API; and the threat model, where it says what stays in the browser of someone who is put out.
- **Browser tests:** archiving yourself with another campaign and without one, with the address, Back, and nothing of the campaign on the page while the read is held up and when it fails; a lost answer; a double tap on Archive in your own sheet; the safe areas; and the quality floor for the question.
- **For section 31b:** unlinking yourself is the same way out: `reader.startLeaving` before the request and `leaveCampaign` in `RosterPage.svelte` after it. `RosterUnlink` has the shape of `RosterYourself`; the question's markup is in `MemberSheet.svelte`, by `archive.question`, and `archiveYourself` in `client/e2e/campaign.ts` shows how a browser test answers it.

### 31a. feat(client): find a user to link

Branch `feat/733-find-user`. Refs #733.

Done: [#832](https://github.com/pvliesdonk/whatshisname/pull/832).

What the picker of section 31 stands on, without a screen: the two reads of the users to link, and `UsersToLink` (`src/lib/users-to-link.svelte.ts`), which holds the list, finds what is typed in it, and asks who has it as their exact username.

- **The list is read each time it is asked for** (`read()`), and never by its `position`, of which the names are no part ([API](../../design/api.md), Users to link). With a username typed `read()` asks for that again too, so one call is enough after a refusal. What was read before stays until the answer.
- **The search in the list** (Proposal) finds a part of a name or of a username, without regard to capitals and accents.
- **The exact username is always asked for** (Proposal), 250 ms after the last letter, also when the text matches someone in the list: of several users with one username the server means the last who logged in, who need not be the one listed. Who is found so comes after those in the list, so that nothing shifts under a finger.
- **`unknown`** is the username of which the server said that nobody has it, and only for the text that is typed now. A request that failed is `failure`, and says nothing of the username.
- **For section 31:** make one `UsersToLink` for each open sheet, call `read()` as it opens and after a refusal, and `stop()` as the picker closes. A username can be unknown and also a part of a listed one ("ann" in "sanne").
- **For the component tests:** `serving` gives the users to link, from `usersToLink` and `otherUsers` in the notebook; Sanne has no member there, and `meilin` is found by her username alone. It still refuses a `user_id`, until section 31e.

### 31e. feat(client): send a link of a user to a member

Branch `feat/733-send-link`. Refs #733.

Done: [#833](https://github.com/pvliesdonk/whatshisname/pull/833).

What the picker of section 31 does once a user is chosen, without a screen: the call, and `LinkMember` (`src/lib/link-member.svelte.ts`), which sends a link and holds what became of it, as `ArchiveMember` does for archiving.

- **Its call is its own** beside `correctMember`: `linkMember` sends `based_on` and `user_id` alone, never null, and has the failures `no-such-user`, `user-has-a-member`, `member-is-linked` and a `changed-since` that says whom the member is linked to or waits for. A rename and archiving never get these.
- **A `changed-since` has three meanings,** each with words of its own: the member was linked to someone else, waits for someone, or has no user now, since they were linked and unlinked again or the server cannot tell. Only after the last can a user be chosen again.
- **Nobody is replaced or unlinked unseen:** nothing is sent for a member who is known to be linked or to wait, nor for a user who has a member in the campaign, whatever a screen offers. Nothing is sent again by itself.
- **After a lost answer** the read says what is so: that it was done, or that someone else was first.
- **For section 31:** make one `LinkMember` for the screen, as `ArchiveMember` is, and call `look()` after each read of the campaign and `forget()` as the user goes on. Its page's `members` are `archiving.members`, and the roster and `archive` then go by `linking.members`. Its `read` reads both the campaign and `UsersToLink`. `whyNot(member)` is for the picker while that is open and else for the sheet, and `said(member)` for the sheet: the roster's live region is behind it.
- **For section 31:** `shownNameOf` in `users-to-link.svelte.ts` gives the name of a user, or the username of one without a name.
- **For section 31b:** `LinkMember` never unlinks. Its `members` give a member who was just linked, whose `position` an unlinking has to start from too, or it is refused as if someone else had linked them.
- **For the tests:** `serving` links a user, in the server's order of refusals, and still refuses a `user_id` of null and a `waits_for`. `link` in `client/tests/support/campaign.ts` is someone else who links, unlinks or has a member wait.

### 31. feat(client): link a user to a member

Branch `feat/733-link-user`. Refs #733.

Done: [#834](https://github.com/pvliesdonk/whatshisname/pull/834).

The user's line in the sheet of a member, and the picker "Which user is Sanne?" behind Choose. Only the sheet that corrects a member: section 31d has the one that adds one.

- **The drawings** are `RosterMember` for the line, `RosterAdd` for a member without a user ("No user linked", "A name in the roster, until you link one.", Choose), and `RosterUser` and `RosterRefusedTaken` for the picker, each with its dark one. Leave out "Characters", and Unlink until section 31b.
- **Choosing links at once** (Proposal), as Archive does: the picker has Cancel and no Save. `LinkMember.send` does it (section 31e), and sends nothing of a name that is typed. While it is under way the sheet is held as with `archive.saving`, and saving a name and archiving wait for it, as it does for them. After it the campaign is read again.
- **A user who has a member** in the campaign is shown with that member and cannot be chosen: "Already in this campaign as Bram", or "In this campaign as Ruben, archived". Tell it by the word `archived` of the member.
- **The picker is open only while the member can be linked:** in use, without a user and waiting for nobody, by `linking.members`. It closes once a user is linked, and once a refusal or a read says that someone else was first: the sheet then says why. After `user-has-a-member`, `no-such-user`, a member who was linked and unlinked again, and a failure of any call it stays, and says why itself.
- **When someone archived the member meanwhile** (Proposal), Choose goes from their sheet as Archive does.
- **Focus** goes back to Choose as the picker closes, and to the name where Choose went, and what `said` gives is announced in the sheet.
- **The line for a linked user** has their name and username from the list. A user without names is not in it, and a read can fail: the line then says only that a user is linked. It never shows the identifier.
- **A member who waits for a username** gets no Choose until section 32, since a link takes that name away without a word. The line says "Not logged in yet", as their row does.
- **When nobody is found** it says so, by the username once that is `unknown`, and nothing of waiting: "also when they have not logged in yet" and "The first who does is linked" are section 32's.
- **In an archived campaign** Choose goes from a sheet that stays open for what is typed, as Archive does, and the picker with it.
- **The documents:** the README ("Temporary: the campaign's members"), `look.md`, the ontology, `api.md` and `errors.md` where they say what the client does, `login.md` ("no screen shows others' yet"), `architecture.md`, and the threat model: T21 for what is not sent as someone else, T25 for what is typed, and among what users cannot expect the line about a proxy's log, which names only titles and what follows an `@`.
- **The picker is a sheet of its own** (Proposal), over the member's, as both versions of a name are (`BothTexts.svelte`): what is typed in the first stays as it is, and Esc leads back to it.
- **What a link does** (Proposal) stands in the picker in the roster's words, "Whoever is linked to a user reads everything in this campaign and can change it.", since nothing can unlink a user in the app before section 31b.
- **A double tap** (Proposal) is stopped by time and place on the whole roster screen (`view/double-tap.ts`), since users lie wherever Choose is and Save lies under the picker's Cancel.
- **For sections 31b and 31d:** the user's line is a prop of `MemberSheet.svelte` (`user`, with `onpick`), and `ChooseUserState` holds it for the member whose sheet is open. A member to add has no id yet, so section 31d gives `UserPicker.svelte` a `UsersToLink` of its own and takes `onchoose` as the choice, without a link. Unlink stands where Choose is, and a double tap on it is stopped already.
- **For section 32:** `UsersToLink.unknown` is the username that nobody has, and the picker says so only when nobody else is found either; the words for a member who waits are in `ChooseUserState` (`line`), without a Choose.
- **For the browser tests:** `giveUsers` in `client/e2e/campaign.ts` answers for the users to link of the members of `giveMembers`, and `correctMember` links one of them. Two taps at one place within half a second count as a double tap in a browser test too.

### 31b. feat(client): unlink a user from a member

Branch `feat/733-unlink-user`. Refs #733.

Done: [#835](https://github.com/pvliesdonk/whatshisname/pull/835).

Unlink at the user's line, asked once more, and the way out when it is yourself.

- **The drawing** is `RosterUnlink`: "Unlink Joost?", "Joost no longer sees Ember Coast. What Joost wrote keeps that name, and anyone in the campaign can link them again.", Cancel with the focus, and a filled Unlink. Clear of where the first Unlink stood, for a double tap (#640).
- **It comes after section 31**, since the question promises that they can be linked again.
- **An archived member** has no sheet, so the question is only of members in use.
- **Unlinking yourself leaves the campaign**, and the question says so in words of its own (Proposal), as `RosterYourself` does: you no longer see it, and another member or an admin can link you again. `reader.startLeaving(id)` before the request and `leaveCampaign()` in `RosterPage.svelte` after it, as in section 30; `reader.hasLeft` and `CampaignReader.leave` do the rest. It holds for whoever is linked by the time of the request.
- **The question's markup** is in `MemberSheet.svelte`, by `archive.question`: make it serve both, and keep it one question at a time.
- **It goes with `based_on`**, so a user whom someone else linked meanwhile is not unlinked unseen: a `changed-since` reads again, and the user chooses again.
- **For the tests:** `serving` stops giving the campaign once the user's own member is unlinked, as once it is archived; `archiveYourself` in `client/e2e/campaign.ts` is the example for the browser tests. That is `putYourselfOut` now, and answers either.
- **The question's words** (Proposal) are not the drawing's where those are not always true ([look](../../design/look.md), Unlinking a user): an admin still sees that there is a campaign and who is in it, what was written has the member's name and not the user's, and a user who shares no campaign with the others is found by their exact username alone.
- **The question is about one user** (Proposal): once a read finds another one linked, it goes, and does not come back for that one.
- **Its state** is in `ChooseUserState` (`line.question`, `askToUnlink`, `unlink`, `keep`), and `LinkMember.unlink` sends it, with the call `unlinkMember`, apart from `linkMember`, whose `user_id` stays never null. `LinkMember` has `startLeaving` and `leave` from its page, as `ArchiveMember` has.
- **Unlinking leaves `waits_for` alone:** the member waits for nobody after it, since one who is linked does not wait.
- **For section 31d:** a member to add gets no Unlink as long as its `UserLine` has `canUnlink` false.
- **For section 32:** in `MemberSheet.svelte` everything that changes the member waits by `waits`, and a question of any kind goes through `question`. `serving` takes a `user_id` of null, and still refuses a `waits_for`.
- **For section 40:** once an admin sees every campaign on a screen, "You then no longer see Ember Coast." of archiving yourself is not true of an admin.
- **For the component tests:** `openToLeave`, `hearing` and `lowTide` in `client/tests/support/page-roster.ts` are what leaving a campaign is tested with.

### 31c. feat(client): keep the user of a member to add

Branch `feat/733-keep-chosen-user`. Refs #733.

Done: [#836](https://github.com/pvliesdonk/whatshisname/pull/836).

What the sheet of section 31d stands on, without a screen: `UnsavedMember` has the user who was chosen, keeps them with the name, and sends `user_id` with it.

- **The user is part of the request.** The server tells a repeat by all that was sent, `user_id` too (`SentRequest`), so `UnsavedMember` compares the user where it compares the name, and the browser keeps the user with the `request_id`. Otherwise Retry after a reload would be another request.
- **Kept in the browser** (Proposal): the user's `id` with the name and username they were chosen by, so that the sheet can show them before the list is read. The threat model gets it in the row of the name and at T26.
- **Its refusals** are `no-such-user` and `user-has-a-member`; the `request_id` is still free after either. Take the user away then and keep the name.
- **With a user chosen and no name typed** it is not blank for keeping, and still cannot be sent.
- **Names that only the browser kept are not enough to send a user** (Proposal). A user who is linked is let into the campaign, so whoever can write the browser's storage could have someone else let in under a trusted name. Nothing is sent until the server gave this page the names for that `id`, and those take the place of the kept ones.
- **After either refusal** the `request_id` stays, since an earlier try may still arrive, and what is left counts as never tried: the button is Add, in a later page too. `problem.user` is who it was, for the words.
- **An earlier try that arrived with the same user** (Proposal): nobody is chosen any more then, since that member has them.

### 31d. feat(client): add a member with their user

Branch `feat/733-add-with-user`. Refs #733.

Done: [#837](https://github.com/pvliesdonk/whatshisname/pull/837).

The user's line and the picker in the sheet that adds a member, as `RosterAdd` draws it.

- **Nothing is linked until Add**, so the line of a chosen user does not say that they are, and offers to choose another or nobody (Proposal), and no Unlink. Nobody is a button before Choose, so that Choose does not move.
- **The picker's heading** has the name that is typed; without one it needs words of its own.
- **After a refusal** the name stays, the sheet says why, and the list is read again.
- **What the sheet has** of `UnsavedMember` (`adding.inSheet`):

| Name | For |
|---|---|
| `user: ChosenUser \| undefined` | Who is chosen: `id`, `name` and `preferred_username`, for `shownNameOf`. Set it to what `onchoose` of the picker gives, or to `undefined` for nobody. That also ends the words of a refusal of the one before |
| `recognise(users: readonly ChosenUser[]): void` | To be called with the users that the server gave, after each read of them: it takes their names for the one who is chosen, and does nothing when they are not among these |
| `isUserKnown: boolean` | Whether the server gave this page the names of who is chosen: true after a choice, false for one whom the browser kept, or another tab chose, until `recognise` finds them |
| `isReady: boolean` | Whether Add can be chosen: a name, and nobody chosen or one who is known. `RosterPage.svelte` has it as `ready` already |
| `isBlank`, `hasName` | Nothing to keep, and whether there is a name. With a user alone the sheet stays open in an archived campaign |

- **A user whom the browser kept has to be recognised before Add:** as the sheet opens, and when `isUserKnown` becomes false while it is open, read the list and call `recognise(users.listed)`. Who is not in it can be one who was found by their exact username: ask `readUserByUsername` for the kept `preferred_username` and call `recognise` with what it gives. When neither has that `id`, choose nobody and say so. Until it is known, show no kept name as who will be let in, and say why Add waits; when the list cannot be read, say that. The words "You can try again" (`not_saved_unconfirmed`) stand there too then.
- **The words for a refusal** are in `AddMemberState.whyNot` already, by the user's name; reading the campaign and the list after it is this section's, since `save` returns before the read then.
- **The words for an earlier try that arrived** speak of the name alone: "“Sanne” is on the roster already. Add puts what you typed there as one more." With only the user changed since, or chosen since, that would add a second Sanne, where linking the first one is what is meant: this section's words say so.
- **Add works half a second after the names came in** (Proposal) of a user whom the browser kept: a tap that was on its way to Add would otherwise let in someone whom nobody saw.
- **Who cannot be found any more** is named by the kept name (Proposal), since nobody is let in by it then.
- **The user after an earlier try that arrived** is not named: after a reload nothing but that member's name is kept. The words send the user to that member's pencil.
- **The documents** that say that a member who is added in the app is linked to nobody: the README, `look.md` (Adding a member) and the ontology; and those that say that no screen lets a user choose one yet: `threat-model.md` (Today, the row under Assets, T26: "so far no screen shows that user, and none is sent"), `login.md` and `architecture.md` (`UnsavedMember`).
- **For the tests:** `serving` adds a member with a `user_id`, in the server's order of refusals, and still refuses a `waits_for`. `SANNE`, `MEILIN` and `linksIn` are in `client/tests/support/adding-members.ts`.

### 32a. feat(client): send a wait for a username

Branch `feat/733-send-wait`. Refs #733.

Done: [#838](https://github.com/pvliesdonk/whatshisname/pull/838).

What the screens of sections 32b and 32 do once someone is to be waited for, without a screen: the calls, and `LinkMember` (`src/lib/link-member.svelte.ts`), which has a member wait and takes the username away as it links and unlinks.

- **`wait(id, username)`** sends `waits_for` alone, without the spaces around it, for a member who is known to have no user and to wait for nobody. **`stopWaiting(id, username)`** sends null, for one who waits for the username that the user who asks saw.
- **An answer can be another than was asked.** A user who has the username by then is linked at once, and one who was linked before the username was taken away stays: `said` says so, by the answer. Who that is stands in the member's line, once the list is read, and Unlink starts from that answer.
- **After a lost answer** a read that finds a user linked cannot tell whose doing that is, so the words are true of both: "“Joost” was linked to a user meanwhile."
- **A member who waits is linked to a user, or waits for another username, only after Remove** (Proposal), as the issue has Remove alone: the user then sees which username goes.
- **`username-waited-for`** names the member who waits, archived or not, and what to do there first. Whoever has the username and a member already is named by that username, since nothing else is known of them.
- **For section 32c:** `username-waited-for` is a part of `LinkMemberFailure`, and `refusalToLink` in `api/client.ts` reads it: `AddMemberFailure` and `refusalToAddMember` need it too. The words for it, and for whoever has the username and a member, are in `link-member.svelte.ts` (`wordsForWaitedFor`, `wordsForTaken`); the first is not exported yet.
- **For the tests:** `serving` corrects a `waits_for`, in the server's order of refusals, and still refuses one in an addition. `logInAs` in `client/tests/support/campaign.ts` is someone who logs in for the first time, and is linked to who waits for them.

### 32b. feat(client): let a member on the roster wait for a username

Branch `feat/733-wait-on-roster`. Refs #733.

Done: [#840](https://github.com/pvliesdonk/whatshisname/pull/840).

"Nobody with this username has logged in yet. The first who does is linked to Sanne.", with the button to wait, and the waiting member's sheet with the username and Remove. Only in the sheet that corrects a member.

- **The drawings** are `RosterRefusedUnknown` for the picker, with "Wait for sannevos" as a filled button beside Cancel, and `RosterWaiting` for the sheet: the username, "Not logged in yet. The first who logs in with this username is linked." and Remove. Each has its dark one. Leave out "Characters".
- **It is clear before the tap** what waiting does: whoever first logs in with that username reads and changes everything in the campaign, and a typing mistake lets in whoever has the mistyped one. The username stands there exactly as it was typed, without the spaces around it.
- **The button is there by `UsersToLink.unknown` alone**, and not by nobody being found: "ann" is a part of "Sanne", and someone can still be waited for as "ann". It goes as soon as the text changes. Nothing moves under a finger as it comes. Take the username from `unknown` as it is tapped.
- **It is a callback of `UserPicker.svelte`** that only `RosterPage.svelte` gives for the sheet that corrects a member. Without it the picker has no button and says nothing of who is linked first, so the sheet that adds one gains nothing before section 32. The callback goes through `ChooseUserState` to `LinkMember.wait`.
- **When someone logged in meanwhile** the picker closes, the sheet says that they are linked, and the line has their names once they are read, with Unlink.
- **Remove** stands where Unlink does (`UserLine`), and goes to `LinkMember.stopWaiting` with the username that the line shows. It asks nothing first (Proposal), since it puts nobody out and the username can be typed again. When a user was linked meanwhile the sheet says so, and the line offers Unlink.
- **`canChoose` stays as it is:** a member who waits gets no Choose. Focus goes to the name, or to Choose, where Remove went.
- **A read that finds a waiting member linked by a login** shows who it is, also while the sheet is open: `#findNames` reads the names.
- **What cannot be changed:** an archived member has no sheet; in an archived campaign the line of a member who waits still says what is so, without Remove, and not that a login links them, since it does not until the campaign is brought back.
- **The documents** say what the sheet that corrects a member does: the README, `look.md` (The roster says that the username is not shown, which stays true of the row; Linking a user), the ontology, `api.md`, `errors.md` (`username-waited-for`: what a client can offer), `login.md`, `architecture.md` (`LinkMember`: "No screen has a member wait") and the threat model (T21, T25, T29). The sheet that adds a member has no waiting until section 32, and they say that too.
- **For the browser tests:** `giveUsers` and `correctMember` in `client/e2e/campaign.ts` need a `waits_for`.

As built, it differs from the above in this:

- **The button is not beside Cancel** (Proposal), but with its words in what scrolls, after the users who match. With text at 200% on a phone 320 px wide the foot covered the field. Its place is kept from the first letter on, so that neither a user nor the field moves as the answer comes; for a username that somebody has it stays empty.
- **The words stand beside matches too** (Proposal), so that the button is never there without them.
- **In an archived campaign** the line says "Nobody with this username is linked until the campaign is brought back." (Proposal).
- **`username-waited-for` says "Another member, “Bram”, …"** (Proposal), since the member who waits can have the same name as the one it is asked for.

### 32c. feat(client): keep the username that a member to add waits for

Branch `feat/733-keep-wait`. Refs #733.

Done: [#841](https://github.com/pvliesdonk/whatshisname/pull/841).

What the sheet of section 32 stands on, without a screen, as section 31c did for a user.

- **`UnsavedMember` has the username to wait for**, never beside a user: in what is kept and its check in `kept-texts.svelte.ts`, in the request, in the comparison that tells a repeat, in `isBlank`, and in what stays after an earlier try arrived. `MemberToAdd` in `api/client.ts` picks no `waits_for` yet, and `AddMemberFailure` has no `username-waited-for`; its words are in `link-member.svelte.ts`.
- **It is what a person typed**, and not the server's word on who someone is, so there is nobody to recognise. Judge what someone who can write the browser's storage gains by it: they could have a member wait for their own username under a trusted name (threat model, T26, T29). Hold it to the standard of the kept user: nothing is sent that the user did not see, a username that came from storage or another tab included.
- **A refusal** leaves the name and the `request_id`, as after `no-such-user`; the username goes, or stays to be seen, as the section decides.
- **The answer can be a linked member**, when someone logged in with the username meanwhile.
- **For the tests:** `serving` refuses a `waits_for` in an addition: teach it, a repeat by it included.

As built:

- **What tells a repeat** is the username to the letter, as the server's `SentRequest` compares it. The spaces around it are left out as it is typed, so they make no other request. With other capitals it is another: the server then answers with the member of the first try, and since that one waits for the same username, it goes from the sheet and nobody is added twice.
- **What the browser kept may be sent once this page has shown it** (Proposal), and not before: there are no names to check a username by, so to see it exactly as it is sent is all there is. One that another tab typed has to be shown too, also with only its capitals changed.
- **The username goes after a refusal** (Proposal), as a user does. The words name it: "Another member, “Bram”, waits for “sannevos” already. …", and "sannevos is already in this campaign as Joost.", since nothing else is known of who has it.
- **After an earlier try that arrived** the username goes when that member waits for it. It stays when that member is linked to someone, since it is not known whether they have this username, unless the answer is to the very request that had it, as when the name was typed on meanwhile. When they do, Add is refused with `user-has-a-member`, whose words name that member.

What the sheet of section 32 has of `UnsavedMember` (`adding.inSheet`), beside what section 31c gave:

| Name | For |
|---|---|
| `waitsFor: string \| undefined` | The username to wait for, exactly as it is sent. Show it as it is, its spaces and capitals too. `user` is `undefined` beside it |
| `waitFor(username: string): void` | To be called with the `unknown` that the picker showed as it was tapped. It takes the place of a user, ends the words of a refusal of the one before, and counts as seen. For Nobody set `user` to `undefined`, which takes a username away too |
| `isUsernameSeen: boolean` | False for one that the browser kept or another tab typed, until `see` |
| `see(username: string): void` | To be called with the username that the line shows, once it has stood there for half a second (`TIME_TO_SEE`), as the sheet opens and each time that `isUsernameSeen` becomes false while it is open. It does nothing when it is another by now. Until then `isReady` is false |
| `save(…)` gives `SavedMember` | `waitedFor`, the username as it was sent, `wasThere`, whether an earlier try had added the member already, and `data`, the member as they are now |

- **What the sheet may say of a member who is linked** although it asked to wait (`waitedFor` with a `data.user_id`): `member_linked_at_once` is true only when `wasThere` is false. After an earlier try, anyone can have linked them since, to any user: `member_linked_by_now` is true of both. `AddMemberState.save` says "Added “Sanne”." alone so far.
- **`UserToAdd` knows nothing of a username yet:** its line says "No user linked" beside one, and `canChooseNobody` is false. No screen can put one there before section 32 but by writing in the storage, and Add then stays off.
- **The words for a refusal and for an earlier try that arrived** are in `AddMemberState.whyNot`; `save` has the campaign and the users read again after each refusal.
- **For the threat model:** T26 says "So far no screen shows one", and the row under Assets and Today that no screen lets a user choose one: section 32 corrects them, and says in T26 and T29 what the sheet shows and for how long.
- **For the tests:** `serving` adds a member with a `waits_for`. In `client/tests/support/adding-members.ts`, `SANNEVOS` is someone who has yet to log in, and `waitsIn` gives who waits for what. `SANNE` has the username `sanne` from the start, so nobody waits for that.

### 32. feat(client): add a member who waits for a username

Branch `feat/733-wait`. Closes #733.

Done: [#842](https://github.com/pvliesdonk/whatshisname/pull/842).

The button to wait and the username in the sheet that adds a member. Nothing waits until Add.

- **The callback of `UserPicker.svelte`** (section 32b), `onwait`, is given for this sheet too, by `picking` in `RosterPage.svelte`, where it is `undefined` in the branch of `adding.user.picking`. It keeps the username through `UserToAdd`, as `choose` keeps a user. The picker then has the button, its words, their place and their focus without a change of its own but one: `users_nobody_waits` names the member, so it needs a form for a blank name, as the picker's heading has. `users_nobody`, which only a picker without `onwait` says, goes then.
- **What the sheet shows** comes from `MemberSheet.svelte` as it is: the line's heading keeps the spaces in a username. `UserLine.removable` gives Remove, which stands where Choose does; this sheet has Choose with Nobody beside it instead, and leaves `removable` out.
- **The line of a username to wait for** comes from `UserToAdd.#wordsOf`, and Nobody takes it away. It says what happens on Add. `unknown` is `undefined` then, and Add waits only for what section 32c asks.
- **When someone logged in with it meanwhile**, the member is added and linked at once, and the roster says so.
- **`username-waited-for`** names the member who waits, archived or not, in this sheet too.
- **The documents:** all that still says that no member can be added so: the README, `look.md` (Adding a member), the ontology, `api.md`, `errors.md`, `login.md`, `storage.md`, `architecture.md` and the threat model. They then describe the roster as a whole as it is. The roster file goes in section 43.
- **As it completes #733**, the issue's Desired outcome is read line by line against the app, and the report has each line as held or not.
- **For the tests:** `addMember` of `client/e2e/campaign.ts` answers with `waits_for: null` always. `waiting-for-username.svelte.test.ts` has a test that this sheet has no button and promises none, which goes.

As built, with the proposals open to the owner:

- **The line of a username** (Proposal) has it as its heading, and under it "Once the member is added, whoever has the username “sannevos” is linked, or else the first who logs in with it." The canvas does not draw it. It does not say "Not logged in yet", as the sheet of a member who waits does: a username that the browser kept can have been used to log in since, and nothing asks the server.
- **The button in this sheet's picker** (Proposal) has the words of section 32b with the name that is typed, and "… is linked to the new member." while none is.
- **After Add** (Proposal) the roster says "Added “Sanne”." and then what became of the username, by the member in the answer. `waitedFor`, what this page sent, is in the words only when `wasThere` is false: an earlier try can have had another username or a user.
- **The half second** (Proposal) counts only while the page is visible and the picker is not over the sheet. `UserToAdd` has the username that still has to be seen as `unseen`, and `show()` starts the time and gives what stops it; the effect in `RosterPage.svelte` calls them.
- **`no-such-user`** is no answer to a `waits_for`: the server links whoever has the username, or has the member wait.

For the sections after this one:

- **`UserPicker.svelte`** always has `onwait` now, and `users_nobody` is gone.
- **`LastDone.sayMemberAdded(name, link?)`** takes what gives a second sentence, which goes once it is no longer so.
- **The roster file** goes in section 43, and what the README says of it with it.

## The campaign's setup (#734)

### 33a. refactor(client): share what a campaign's screens have in common

Branch `refactor/734-shared-screen`. Refs #734.

Done: [#846](https://github.com/pvliesdonk/whatshisname/pull/846).

This was one section, 33, and what the sections above have "For section 33" is for 33a to 33d. It began with a pull request of its own, merged before this stack: `fix(client): keep the choice of a session apart from its number`, branch `fix/763-session-choice`, Closes [#763](https://github.com/pvliesdonk/whatshisname/issues/763). The phone keeps the answer to "which session?" as a number, which means another session once the numbers move. As decided there, the choice ("this" or "next") decides where the text goes, and the user is told the new number.

Done: [#845](https://github.com/pvliesdonk/whatshisname/pull/845).

What section 33d needs to know of it:

- **After the first number is changed, a read of the campaign is enough:** `SessionChoice` tells apart new numbers and a new session by the latest session's `id`. The user who changes the number is told of it too, in the bar and in the sheet that adds an entity, when they had answered. The setup screen need not say it.
- **`CampaignSessions.renumbered`** has the choice, the number the user knew and the one it has, and `showWritten` ends it.
- **For the tests:** `renumber(notebook, first)` in `client/tests/support/campaign.ts` moves every session's number, with those in the journals and at the entities; what the fake server answers to a correction of a campaign is under section 33b. In a browser test `longAgo(number)` of `client/e2e/campaign.ts` is session 3 by another number.
- **The question of the session sheet** ("Start session 4?") keeps the number it was asked with, also when the numbers move while it is open. The start goes by the session it follows, so it starts the right one. On the phone where the first number is changed, that sheet is not open.
- **A correction of an entry that is not saved** is named by its session's old number: [#843](https://github.com/pvliesdonk/whatshisname/issues/843).

What the roster had to itself and a second screen needs too stands apart, and nothing changes for a user. The tests of the roster and of the panel stay as they are, which is what shows that.

- **The files:**

| File | What it does |
|---|---|
| `src/lib/ScreenRoute.svelte`, new | The whole route of such a screen: when it shows and when the campaign's page has its place, the read as the user comes to it, and where Back leads. A route gives it the `part` of the address and the component |
| `src/lib/CampaignScreen.svelte`, new | What is around a screen's own content: the bar, the archived line with Bring back, the line of a read that failed, what was done last, the document's title, the focus, the read as the page is shown again, and the guard against a second tap |
| `src/lib/screen-reads.ts`, new | `ScreenReads`: the screen's API client, its reads, and `seeThrough` for a change that may outlast it |
| `src/lib/RosterPage.svelte` | Has only what is the roster's |
| `src/lib/arrival.ts`, new | `isStepForward`, which `MainAndPanel.svelte` uses too. The rest of what that does with the history is its own: it moves within one route |

- **For section 33c:** `src/lib/RosterPage.svelte` shows how a screen is made: it takes `ScreenProps` (`campaign-screens.ts`), keeps the `campaign` it began with, since the prop gives another one once the screen has gone, makes a `ScreenReads` and calls its `end` first of all in `onDestroy`, and gives both to `CampaignScreen`. `onread` is called as it opens and after each read. `isCovered` says whether a sheet lies over it, and `takeFocus()` does nothing then.

### 33b. feat(client): keep a campaign's correction until the server has it

Branch `feat/734-keep-name`. Refs #734.

Done: [#847](https://github.com/pvliesdonk/whatshisname/pull/847).

What the sheets of sections 33 and 33d stand on, without a screen, as section 30a did for a member's name.

- **A fourth class on `UnsavedFields`,** with the two fields `name` and `first_session_number`, as an entity's correction has a title and a summary. Only what changed is sent. Both are words there: the number is kept as it is typed, and is a number only in the request and out of the answer (`wordsIn`).
- **Typed another way it is still the same number:** "05" or " 5" for 5 corrects nothing, so compare the number and not its letters, or send nothing for it.
- **What can be sent** (`isComplete`): a name with something besides blanks, and digits alone that make 0 to 1,000,000, spaces around them left out. Empty, "1.5", "-1", "1e3" and "+3" cannot.
- **`based_on`** is `content.campaignsPosition`, as `BringBack` has it: the campaign is read with the list of them, and not with its parts.
- **The answer** is `CorrectedCampaign`, whose numbers are null for an admin who is not part of the campaign. `wordsIn` needs a word for that; the number then has not been sent. Nothing puts the answer in the place of the campaign that was read.
- **`changed-since`** names `name`, `first_session_number` or both (`RefusedCampaignFields`), so the choice between two versions can be about either or both.
- **The refusals:** `campaign-archived`, and the 404 of a campaign that is gone, both of which have `ScreenReads` read again; there is no `Gone` of its own for a campaign.
- **The browser keeps it** as a seventh kind, one for each user and campaign (Proposal), under `whatshisname.<campaign>.setup.<user>`. As a member's name it is no place where the campaign opens by itself, and the lists do not name it. The threat model gets its row.
- **For the tests:** `serving` in `client/tests/support/campaign.ts` answers no correction of a campaign but Bring back: teach it. `renumber` there moves every session's number.

What sections 33c, 33 and 33d need to know of it:

| For | What it gives |
|---|---|
| 33c | Nothing to show yet. `CampaignScreen` has the campaign read, and the screen's `onread` is where 33 has the correction take up what the browser keeps (below) |
| 33 | The correction: `kept.in(<campaign>).setup.of({ user, title: <the campaign's name> })`, then `begin(startOfCampaign(content.campaign, content.campaignsPosition))`, which leaves alone what was typed before. `name` is the field, and `save(api, <campaign>)` sends what changed |
| 33 | After each read `kept.in(<campaign>).setup.refresh(user.id)`, as `CorrectMemberState.look` does for a name; without it "someone else is logged in" stays said |
| 33 | `problem` has no reason of its own for this kind: `whyRefused` has the words for all of them. A campaign that is gone is `status` with 404, and stays `mayHaveArrived` |
| 33 | `Typed` in `choice.svelte.ts` needs `UnsavedCampaignCorrection`. |
| 33 | The documents that say "No screen shows it yet" and "No screen types one yet": `architecture.md` and the row in the threat model. In `look.md`, Part of no campaign, what is not shown there gets this correction too |
| 33d | `firstSessionNumber` is the field, a text as it is typed. `firstNumberIn(typed)` of `campaign-correction.svelte.ts` gives the number it says, or `undefined` for what the line has to refuse. `isComplete` is false for a blank name as well, so ask `firstNumberIn` which of the two it is |
| 33d | `isBlank` is true for the same number typed another way: Save then only closes the sheet |
| 33d | `choice` has `theirs`, `mine` and `besides`, each with the name, the number or both. The number in them is a text as the server writes it: "03" shows as "3" |
| 33d | A number that the server did not give is an empty `firstSessionNumber`. It is not sent, and the name can be saved without it. A sheet without the field must not set it |
| 34a | `serving` throws at a correction with `archived` true: teach it |
| Tests | `serving` corrects the name and the number, and refuses as the server does. `nameCampaign` and `renumber` are someone else's corrections, and both move the position of the list of campaigns, as `setArchived` does. `losingAnswers` in `client/tests/support/losing-answers.ts` is an API client that loses the first answers and has what was sent |

### 33c. feat(client): show a campaign's setup

Branch `feat/734-setup`. Refs #734.

Done: [#849](https://github.com/pvliesdonk/whatshisname/pull/849).

Campaign setup in the menu, under Roster and above the divider, and its screen at `#/<campaign>/setup`, with the campaign's name and "First session: Session 1", as last read. Nothing on it changes yet but Bring back in the archived line, which it has as the roster does.

- **The drawings** are `Setup`, `TabletSetup` and their dark ones, and `CampMenu`. The row is 60 px high at least. Leave out the pencil (section 33), and Lists, Archived lists, the line above "Archive this campaign" and that button (sections 34 to 38).
- **The bar** has no name of the campaign under "Campaign setup" in the drawing, since the first row says it. `ScreenBar.svelte` always shows it: make that one optional (Proposal).
- **The route** is `<ScreenRoute {data} {params} part="setup" screen={SetupPage} />`. `CampaignLinks.svelte` gets a prop for the address, and `PageInLayout.svelte` shows the screen for the tests.
- **From the roster's address to this one** no link leads, only an address typed by hand: Back then goes to the campaign's page in this one's place.
- **In an archived campaign** the screen is there to read (section 26 counts on it), under the archived line.
- **`#/setup` without a campaign** says that nothing is there, as `#/roster` does.
- **Without a session** (Proposal) the line under the name is "The first session will be Session 1.", since there is no first session yet.

What the sections after this one need to know of it:

| For | What it gives |
|---|---|
| 33 | `SetupPage.svelte` has a `LastDone`, an empty `onread` and `isCovered={false}`: the sheet's state goes there, as in `RosterPage.svelte`. `CampaignScreen`'s `takeFocus` is not bound yet |
| 33 | The row is a `div` with two `p`s, a column. The pencil makes it a row of two, with 4 px at its end as `Roster.svelte` has |
| 33 | "It changes neither yet" stands in `SetupPage.svelte` and in `architecture.md`; `look.md`, Campaign setup, says that it is there to read, and `README.md`, The first campaign, that the name and the number are changed through the API. The first test of `setup.svelte.test.ts` holds that Back is the only button |
| 33d | `m.campaign_first_session` and `m.campaign_first_session_to_come` are the line's words, by whether `content.latestSession` is there. What the sheet says for a campaign with no session should agree with the second |
| 34 to 38 | Everything goes in the children of `CampaignScreen`, under the row. An archived campaign shows the same screen, so each control asks `content.campaign.archived`. `content.lists` has no archived list: section 38 needs them read |
| 34 | Archiving from here leaves the user on this screen, which then has the archived line with Bring back |
| Tests | `PageInLayout.svelte` shows the screen with `isOnSetup`. `giveSetup` in `client/e2e/campaign.ts` gives a browser test the name, the first number, a session or none, and whether the campaign is archived. It and `giveSessions`, `giveArchived` and `giveCampaigns` each answer the read of the campaigns whole, so the last one called counts. `SETUPS` in `quality-floor.spec.ts` has the screen's states |

### 33e. refactor(client): share what a sheet that corrects a name does

Branch `refactor/734-screen-correction`. Refs #734.

Done: [#850](https://github.com/pvliesdonk/whatshisname/pull/850).

What `CorrectMemberState` had to itself and the campaign's name needs too stands apart, and nothing changes for a user. The tests of the roster stay as they are, which is what shows that. Split off from section 33, since with it that has seven source files, and a refactoring is a pull request of its own.

- **The files:**

| File | What it does |
|---|---|
| `src/lib/screen-correction.svelte.ts`, new | `ScreenCorrection`: what is open, why it is not saved, both versions, leaving, throwing away, saving, and what a read changes |
| `src/lib/correct-member.svelte.ts` | Has only what is a member's: where the name is kept, how it is sent, and the words for a member who is not there |
| `src/lib/campaign-screens.ts` | `ScreenSheetPage`, what a screen knows and does for a sheet on it, which was `AddMemberPage` in `add-member.svelte.ts` |

- **For section 33:** a subclass gives `send`, `whyRefused` and `refresh`, and an `open` of its own that ends in `show`. The words for a changed name are the same for a member and a campaign, so they are here.
- **Not shared:** the sheet's view and the screen's effect that ends the choice when it goes by itself. `MemberSheet.svelte` has a member's user and archiving in it, which a campaign's name has nothing of.

### 33. feat(client): change a campaign's name

Branch `feat/734-name`, on section 33e's. Refs #734.

Done: [#852](https://github.com/pvliesdonk/whatshisname/pull/852).

The pencil, "Edit name and first session", and the sheet behind it, with the name alone so far. The top bar, the sheet with the campaigns and this screen have the new name without a reload. No document's title has a campaign's name in it.

- **The drawings** are `SetupCampaign` and its dark one. The heading is "Name and first session" once section 33d adds the number; until then the pencil says "Edit name" and the sheet "Name" (Proposal). The field "Name" has the focus, and Cancel and Save stand at the right of the foot.
- **The files:**

| File | What it does |
|---|---|
| `src/lib/correct-campaign.svelte.ts`, new | `CorrectCampaignState` on `ScreenCorrection`, about 40 lines: `open` begins `setup.of(…)` with `startOfCampaign`, `send` is its `save`, whose answer is only asked whether it is there |
| `src/lib/view/CampaignSheet.svelte`, new | The heading, the line for a browser that keeps nothing, the name, and the foot of `SheetEntry.svelte`, as `MemberSheet.svelte` has them |
| `src/lib/SetupPage.svelte` | The pencil, the sheet, `BothTexts`, and the focus, as in `RosterPage.svelte`: `isCovered`, `onread` with `look`, `takeFocus`, `seeThrough` around each save, and the effect that ends the choice |
| `src/lib/choice.svelte.ts` | `Typed` gets `UnsavedCampaignCorrection`; `ScreenCorrection` takes it as it is then |

- **It follows section 30b:** the choice between both versions in `BothTexts.svelte`, focus back on the pencil, a sheet that stays open in an archived campaign only while something is typed, and nothing said after a save. A blank name makes Save wait without words, as in the sheet for a member.
- **In an archived campaign** there is no pencil. Archived meanwhile, the refusal is said in the sheet by `whyInArchived`.
- **No longer part of the campaign:** the 404 has the campaign read again, and the screen goes with it. The name stays in the storage for its user, and `look.md`, Part of no campaign, says that it is not shown there.
- **The name's length:** the server sets no limit of its own, so the field has none.
- **The documents** beside those of the tables above: `api.md` (what the client uses), the ontology under Member ("Not built there"), `README.md` (what the app does, and twice under The first campaign), `kept-text.md`, and in `look.md` the states of the quality floor.
- **For section 33d:** the second field goes in `CampaignSheet.svelte`, whose words `campaign_edit` and `campaign_edit_heading` change with it. `UnsavedCampaignCorrection` holds the number already, and sends it once it differs. The tests' support is there: `openSetup` in `page-roster.ts`, and in `e2e/campaign.ts` `answerCampaignCorrection` and `correctCampaign`, which knows a name alone.
- **For section 34:** once Archive stands on this screen, saving the name and archiving have to wait for each other, as `RosterPage.svelte` does for a member. After a refusal in an archived campaign the sheet goes on saying that it was archived once it was brought back, as the roster's does ([#851](https://github.com/pvliesdonk/whatshisname/issues/851)); Retry saves.

### 33f. feat(client): show both versions of a campaign's first number

Branch `feat/734-both-numbers`, on section 33's. Refs #734.

Done: [#853](https://github.com/pvliesdonk/whatshisname/pull/853).

What the sheets say once someone else changed the number of the first session, or the name and the number, while the user corrected them. Split off from section 33d, since with it that has nine source files. Without a field for the number no user sees it yet.

- **The files:**

| File | What it does |
|---|---|
| `src/lib/campaign-versions.ts`, new | The words for the name, the number or both: `versionsOfCampaign` for the sheet with both versions, which also says what else is saved whichever the user chooses, and `whatChangedOfCampaign` for the sheet beneath |
| `src/lib/screen-correction.svelte.ts` | `versionsOf` and `whatChanged`, which a subclass can give; without that they are a name's, as for a member |
| `src/lib/correct-campaign.svelte.ts` | Gives both |
| `src/lib/view/BothTexts.svelte` | `Version` has a `number`, a line of words |

- **The number stands there as** "Number of the first session: 4" (Proposal), which holds with a session and without one.
- **The tests** set `firstSessionNumber` on what is typed, below the screen.

### 33d. feat(client): change the number of a campaign's first session

Branch `feat/734-first-session`, on section 33f's. Refs #734.

Done: [#855](https://github.com/pvliesdonk/whatshisname/pull/855).

The second field of that sheet, "Number of the first session", with a line under it that says what the numbers become.

- **The files:**

| File | What it does |
|---|---|
| `src/lib/campaign-numbers.ts`, new | `lineUnderNumber`: the line under the number, by the campaign as it was last read, what is typed and whether that is a correction, with every line that could stand there. `firstSessionOf`: the words of the screen's first row |
| `src/lib/campaign-correction.svelte.ts` | `correctsNumber`, since `corrects` is protected |
| `src/lib/view/after-typing.svelte.ts`, new | Words that follow others once those have rested for a moment, for a screen reader |
| `src/lib/view/CampaignSheet.svelte` | The field and the line, both left out when the caller gives no line |
| `src/lib/SetupPage.svelte` | Gives the line to the sheet, and takes the words of its first row from `campaign-numbers.ts` |

- **The words of the pencil and the heading** become "Edit name and first session" and "Name and first session". Without the number the heading stays "Name".
- **What someone else changed meanwhile** is said since section 33f. The layout's tests have it with either choice, and the quality floor both versions with a number.
- **The line** follows what is typed, "Every session’s number moves with it: Sessions 1 to 13 become Sessions 0 to 12.", and needs no list of the sessions: they are numbered from `first_session_number` to one below `next_session_number` without a gap. With one session it speaks of one, with none it says what number the first one gets, with the number unchanged it says what they are, and with something that is no such number it says what is needed instead (each a Proposal).
- **The line goes by the last read, and a save by what the user began from.** When someone else moved the number while the sheet was open and the user did not touch it, the field has the old number, and a save leaves the new one alone. The line then says that the number was changed meanwhile and which sessions there are, not that they move. A number that is typed as it was read last is unchanged, whatever the user began from.
- **Whether there is a session** follows from the campaign alone, `next_session_number` above `first_session_number`. `content.latestSession` comes from a later read, so the two can differ for a moment. The screen's own line, "The first session will be Session 1.", has to go by the same, or the two contradict each other.
- **The announcement** waits until the typing has paused. The line that shows follows each letter and is hidden from a screen reader. A live region beside it, out of sight, takes the words after the pause and describes the field.
- **Nothing moves under a finger:** the sheet stands at the bottom, so a line that wraps once more pushes both fields up. The sheet keeps room for the longest of the lines, also at 320 px with large text: each lies unseen in the same place. The label of the field takes a second line there, and the field is higher.
- **The keyboard:** `type="text"` with `inputmode="numeric"`, since `type="number"` gives an empty value for what is no number. Which keyboard each browser then asks the phone for: `docs/design/reference/numeric-keyboard.md`. Nobody has looked at it on a phone yet.
- **A number that cannot be sent** is refused in the sheet, in words, and Save sends nothing.
- **After a save** a read of the campaign is enough for the sessions, the rows and the bar. A journal that is open is read by itself, and a panel that Back leads to shows the new numbers. Whoever had answered which session is told by `SessionChoice`, so this screen does not say it.
- **The tests' support:** `giveSetup` in `client/e2e/campaign.ts` gives as many sessions as told, and `correctCampaign` takes the setup that was given before and corrects the name, the number or both in it. No journal follows there: in the layout `serving` moves them all, so what a panel shows is tested there.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 34 | A save of the number moves every session's, and is a save as the name's: saving and archiving have to wait for each other. `correctCampaign` in the browser tests' support answers a name and a number, not `archived` |
| 34, 36 and 38 | A row on the setup that goes by the campaign's sessions asks `campaign-numbers.ts`, not `content.latestSession`, which comes from a later read |
| 36 and 37 | `onceRested` of `view/after-typing.svelte.ts` gives a live region words that follow what is typed, once that rests. Words that follow a tap, as a list's new place, need no wait |
| 36 | A sheet's second field can lie behind the foot when that takes two rows, with large text on a narrow phone: `scroll-margin-block-end` on it, and `keepFieldInSight` of `SheetEntry.svelte` as it gets focus, since WebKit's own scrolling left the field there all the same, as `CampaignSheet.svelte` has them. A label too long for one line there lies over what is typed: that sheet makes the field higher by a container query |

### 34a. feat(client): send the archiving of a campaign

Branch `feat/734-archive-campaign`, on section 33d's. Refs #734.

Done: [#858](https://github.com/pvliesdonk/whatshisname/pull/858).

What Campaign setup does once a campaign is to be archived, without a screen: the call, and `ArchiveCampaign` (`src/lib/archive-campaign.svelte.ts`), which was `BringBack` and does both ways.

- **One for both**, so that archiving and bringing back wait for each other and a double tap sends one request: `archive()`, `bringBack()`, one `saving`, and why the last try failed for each (`whyNotArchived`, `whyNotBroughtBack`).
- **`archiveOrBringBack`** in `api/client.ts` takes the place of `bringCampaignBack`. `changed-since` now has its `position` for both.
- **A campaign that is archived already counts as archived**, whoever did it: the server refuses it with `campaign-archived`, also where an earlier try of the same user lost its answer.
- **Archived and brought back meanwhile**, which the server refuses with `changed-since`: "The campaign was archived meanwhile, and then brought back." (Proposal), and the user chooses again.
- **Nothing is said of a success** by the class: the archived line comes on the screen, in a live region.
- **The next try starts from the server's last word.** An answer and a `changed-since` each have a position, and it goes in `archivedPosition` of `CampaignContent` until the next read. Without it, whoever archived the campaign and could read nothing after that would be told, on Bring back, that it was brought back and archived again. It is apart from `campaignsPosition`, from which a correction of the name starts: with a later one there, a name that someone else changed meanwhile would be overwritten without a word.
- **One case is left:** when someone else archived it, the refusal has no position. If no read succeeds after that either, the first Bring back is refused with words that are not true, and the second works.
- **`look()`**, which the screens call after each read, takes away what is no longer true: the reason for a try once the campaign is as it was to be, and that a login ended or was another user's once a read succeeded. The second is new for Bring back too.
- **For the tests:** `serving` archives the campaign that is asked for, and refuses as the server does.

### 34. feat(client): archive a campaign

Branch `feat/734-archive-on-setup`, on section 34a's. Refs #734.

Done: [#859](https://github.com/pvliesdonk/whatshisname/pull/859).

The line and the button on Campaign setup, asked once more. The campaign stays open afterwards, as section 25 shows it.

- **The drawings** are `Setup`, `TabletSetup` and `SetupArchive`. Under the row with the name: a line of 1 px (`outline-variant`), "An archived campaign can be read, and not changed, until someone brings it back." (14 on 20 px, `on-surface-variant`) and 12 px below that the outlined button "Archive this campaign", 44 px high, with 16 px around the whole. The lists that the drawings have above it are sections 36 to 38's.
- **The question** is a sheet, "Archive Ember Coast?", with "Everyone in the roster can still read it. Nothing in it can be changed, by anyone, until someone brings it back.", Cancel and a filled Archive. Its first sentence is not true of everyone: a member without a user reads nothing, nor does an archived one. Built with "Everyone who is part of the campaign can still read it." (Proposal). The second sentence holds for an admin too: the server takes nothing but bringing it back.
- **The files:** `SetupPage.svelte`, `view/ArchiveCampaignSheet.svelte` (new), `CampaignScreen.svelte`, `screen-reads.ts`, whose `archiving` makes the `ArchiveCampaign`, and `correct-campaign.svelte.ts`, whose `saving` says whether a save is under way.
- **One `ArchiveCampaign` for the screen.** `CampaignScreen.svelte` makes its own for Bring back. Setup has to use the same one, or the two do not wait for each other: `CampaignScreen` takes it as the optional prop `archiving`. The roster gives none and stays as it is.
- **Everything that changes something asks `content.campaign.archived`:** the pencil, the line and the button are gone from an archived campaign, and there again once it is brought back. `whyNotArchived` goes in the question, beside its buttons.
- **Saving the name or the number and archiving wait for each other**, as `RosterPage.svelte` does for a member. A save can outlast its sheet, since Back closes that: ask the kept corrections whether one is saving, not `inSheet`. Then "Saving…" stands under the button, and so does why archiving failed when Back closed the question (agent's calls). The pencil waits for the archiving alone, so that the sheet can be opened again during its own save, as before. #851 stays as it is.
- **The question goes** when a read finds the campaign archived by someone else. `ArchiveCampaign.archive` then sends nothing by itself, but the sheet has to close. It does not come back by itself, and it goes too when another user is logged in, since the screen is then made anew.
- **Focus** goes into the question, on Cancel, to the button after Cancel, and to the screen after archiving, since the button is gone. `CampaignScreen.takeFocus` does nothing while `isCovered`: the question counts there, and one `tick` has to pass after it closed.
- **A screen reader** hears the archived line, which is in a live region.
- **Text that is typed and not saved** stays, on this screen and elsewhere in the campaign: the layout's tests type a name and a text in a panel, archive, bring back and find both.
- **The last campaign in use**, archived at its own address, stays open. The bar's menu and the sheet with the campaigns go by `reader.campaigns`, which `showArchived` changes at once: test both in the layout.
- **The browser tests:** `correctCampaign` in `client/e2e/campaign.ts` answers a name and a number: teach it `archived`. `SETUPS` in `quality-floor.spec.ts` gets the question, saving and failed. At 320 px with text at 200% the button's words take two lines, and a long name in the question's heading has to break. `safe-areas.spec.ts` for the button at the end of the page.
- **The documents:** `look.md` (Campaign setup says that "Archive this campaign" is not built; Part of no campaign), `architecture.md` (the paragraph that says what goes through the API alone, `SetupPage.svelte`, `ArchiveCampaign`), `api.md` (what the client uses), `errors.md` (changed-since: what a client shows when bringing back is refused so holds for archiving too), the ontology (Member and what is not built), and `README.md` (The first campaign: "Through the API alone so far"). The threat model has nothing of it: nothing new is stored, and the server refuses as before.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 35 and 39 | Nothing of these two |
| 36 to 38 | The lists go between the row with the name and `.archive` in `SetupPage.svelte`. A save of a list and archiving the campaign have to wait for each other as the name's does: add it to `saving` there, which the button and the words under it go by, and have it wait for `archiving.saving` as the pencil does. Whatever says that it saves is asked while a value is derived, and `KeptCampaigns.in` makes what it is asked for: ask for it once before that, as the constructor of `CorrectCampaignState` does, or the screen does not follow it. What changes something goes from an archived campaign, and a sheet over the screen counts in `isCovered`. A list's refusal `campaign-archived` has the screen read again by itself (`ScreenReads`) |
| 38 | `ArchiveCampaign` is the pattern for a list's Archive and Bring back: one try at a time for both ways, `look()` after each read, and the server's position kept for the next try. `ArchiveCampaignSheet.svelte` is the pattern for its question |
| 36 to 39 | `correctCampaign` in `client/e2e/campaign.ts` answers `archived` both ways, and `doubleTap` is in `client/e2e/double-tap.ts` |

### 35. fix(client): draw the line under every list's tab

Branch `fix/734-sixth-tab`. Refs #734.

Done: [#861](https://github.com/pvliesdonk/whatshisname/pull/861).

m3-svelte draws the indicator for the first five tabs only. First, since section 36 makes a sixth list possible.

- **What the library does** (7.3.0): a tab after the fifth stands in its place, and the line behind the last tab.
- **The rule** is ours, in `MainScreen.svelte`, beside the library's component: the line gets the column of the chosen tab, whose number the screen gives as a custom property. There is no maximum. The line has a grid row of its own, since in that of the tabs it would push a tab after the fifth aside.
- **The first five** keep the line's place, width and movement.
- **What is not built here:** the chosen tab is not always in sight, which was so before ([#860](https://github.com/pvliesdonk/whatshisname/issues/860)). That is section 35a.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 35a | `client/e2e/tabs.spec.ts` has the names of twelve lists and what puts them in the page |
| 36 to 38 | A list that is added, renamed, moved or archived needs nothing for its tab or the line. `giveListsNamed` in `tabs.spec.ts`, followed by `returnToPage`, has an open page read other lists |
| 39 | Nothing |

### 35a. fix(client): keep the chosen tab in sight

Branch `fix/734-tab-in-sight`, on section 35's. Closes #860. Refs #734.

Done: [#862](https://github.com/pvliesdonk/whatshisname/pull/862).

When the tabs do not fit the window, the tab of the chosen list can be out of sight, with the line under it, and a tap on a tab that was scrolled to throws the tabs back to their start. Five lists on a window 360 px wide are enough. What was measured stands on the issue, and what m3-svelte does in [the reference](../../design/reference/cross-platform-look.md).

- **A tap does not throw the tabs back.** The library's radio buttons all stand at the start of the tabs, and the focus that a tap gives one scrolls there.
- **The chosen tab is wholly in sight, with its line,** after a tap, an arrow key, a swipe and an address, when the page chooses the list (an entity just added, a chosen list that went), when a read moves or renames lists, and when the screen opens. A tab wider than the window, which a long name with large text can be, shows its start.
- **Nothing moves** when the tab is wholly in sight already.
- **Focus stays where it is:** the scrolling neither takes nor gives it. The ring on a tab that has keyboard focus is in sight with the tab.
- **The page itself does not scroll,** nor do the lists: only the tabs move, sideways.
- **Under reduced motion** the tabs jump there at once. The theme's rule makes smooth scrolling jump, but not one that a script asks for with `behavior: 'smooth'`.
- **What to test where:** that each of these leaves the tab in sight, that a tab in sight does not move, that the page's own scroll stays and that focus stays, in the browser and in both engines (`tabs.spec.ts`), since jsdom neither lays out nor scrolls. With a phone 360 px wide and five lists, with twelve lists, and at 320 px with text at 200%. In Vitest only what is decided without layout, such as when the screen asks for it.
- **The documents:** `look.md`, whose words on the line under the chosen tab name #860.
- **Built as** a script, `view/tab-in-sight.ts`, that scrolls the tabs' own element, and a rule that takes the radio buttons out of what scrolls. A read that adds, renames, moves or takes away a list has the chosen tab in sight at once, without a glide, also when a hand had scrolled the tabs (Proposal).

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 36 to 38 | Nothing to do for the tabs: `MainScreen.svelte` goes by the ids, the names and the order of the lists it is given. A component test that shows the main screen without `setUp()` puts `FakeResizeObserver` (`client/tests/support/resize.ts`) in place, and one that gives a tab focus needs `scrollIntoView()`, as `standInForDialogs()` has it |
| 39 | Nothing |

Section 36 is six pull requests, 36a, 36b, 36, 36c, 36e and 36d in this order. As one it would show the lists, add one and correct one, over some ten source files. The notes above "for section 36" and "for sections 36 to 38" are for these parts:

| Note | For |
|---|---|
| No call in `client.ts` (13, 14, 16b) | 36a for adding, 36c for correcting |
| Where the lists stand (34) | 36b |
| `saving` on the setup, `isCovered` (34) | 36, and 36d for the correction |
| A sheet's second field, a label too long for one line (33d) | 36 |
| `onceRested` (33d), if words are to follow what is typed | 36 |
| `giveListsNamed`, `FakeResizeObserver` (35, 35a) | 36 and 36d |

### 36a. feat(client): keep a list to add until the server has it

Branch `feat/734-keep-list`, on section 35a's. Refs #734.

Done: [#863](https://github.com/pvliesdonk/whatshisname/pull/863).

What the sheet of section 36 stands on, without a screen, as section 29a is for section 29: the call that adds a list, and its name and checkbox as they are typed, with their `request_id`, until the server has them.

- **The files:** `addList` in `api/client.ts`, `UnsavedList` in `src/lib/new-list.svelte.ts` (new), and `KeptLists` in `kept-texts.svelte.ts`, which `kept-typed.ts` takes in with the other kinds.
- **The browser keeps it as an eighth kind** (Proposal), one for each user and campaign, as it keeps a member to add. `lastOf` leaves it out: the campaign does not open on it by itself, and only the sheet's own button brings it back.
- **The checkbox is off until the user says so** (Proposal). The canvas has no drawing of a sheet that adds a list. Of the five first lists two have a checkbox.
- **Without a name there is nothing to keep** (Proposal), whatever the checkbox: a checkbox alone says nothing worth bringing back.
- **`list-name-taken`** has the list that has the name in `problem`. What is typed stays, with its `request_id`: an earlier try by another name can still arrive. It counts as never tried, so the button is Add and not Retry, also in a page loaded later, which does not know why.
- **The refusal is over once another name is typed,** here or in another tab. Capitals and the spaces around a name make no other name, and another checkbox leaves the refusal too. That comparison only decides how long the words stand: the server judges each name, so the same one can be sent again, as someone can have archived the other list.
- **An earlier try that arrived** with another name or another checkbox is `saved-before`, and `arrived` has its name, also in a page loaded later. The next save goes with a new `request_id`.
- **For the tests:** `serving` adds a list, knows a repeat before it looks at the name, as the server does, and refuses; `losingFirstAnswer` loses the first answer. `askingToAddList` and `listNamesIn` are in `client/tests/support/adding-lists.ts`.

### 36b. feat(client): show a campaign's lists on its setup

Branch `feat/734-show-lists`, on section 36a's. Refs #734.

Done: [#864](https://github.com/pvliesdonk/whatshisname/pull/864).

The lists in use on Campaign setup, in their order, without anything that changes them. An archived campaign shows them too.

- **The drawings** are `Setup`, `TabletSetup` and their dark ones. Between the row with the name and `.archive` in `SetupPage.svelte`: the heading "Lists" (500, 14 on 20 px, `on-surface-variant`, 20 px above and 4 px below), and a row of at least 60 px for each list, with its name (16 on 24 px) and below it "With a checkbox" (14 on 20 px, `on-surface-variant`) for a list that has one alone. The buttons that move a list are section 37's, the pencil is 36d's, the tonal "Add a list" is 36's, and "Archived lists" is section 38's: leave them out, and leave no gap in their place.
- **They are `content.lists`,** as the main screen has them, so a list that someone else added, renamed, moved or archived shows after the next read. It has no archived lists.
- **What to test:** the order, the second line, an archived campaign, a long name that has to break, and a list that goes with a read. The quality floor for the screen with lists, at 320 px and with large text; `safe-areas.spec.ts` as it scrolls now.
- **The documents:** `look.md` (Campaign setup), `architecture.md` (`SetupPage.svelte`), and `README.md` where it says what the setup shows.
- **Built as** `view/Lists.svelte`, the rows alone, as `Roster.svelte` has a member's; the heading is `SetupPage.svelte`'s. It is given `content.lists.data`.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 36 | "Add a list" goes between `Lists` and `.archive` in `SetupPage.svelte`, 12 px under the last row, as `.add` in `RosterPage.svelte`. The tests of the setup say which buttons there are, in `setup.svelte.test.ts`, and that the line across stands right under the last list, in `setup.spec.ts`: both change |
| 36, 36d and 37 | `setup.spec.ts` gives the page its lists with `giveLists` and has `list` and `listRows` for them |
| 36d and 37 | The buttons go at the end of a row in `Lists.svelte`, after `.words`, and only when it is given something to call, as `onedit` in `Roster.svelte`: an archived campaign shows the lists without them. A row with a button has 4 px at its end in place of 16. A row stays the same element when a read moves it, since the rows are keyed by the list's id; whether the focus stays in it then is not tested yet. `focusButtonOf` in `Roster.svelte` is the pattern for giving a row's button the focus |
| 37 | Three buttons of 44 px and the room at both ends leave a name 168 px of a window of 320 px, where text can be at 200%. The test of the long names in `setup.spec.ts` has a list for that |
| 38 | `content.lists` has the lists in use alone. The archived ones have to be kept as the campaign is read (`campaign.svelte.ts`), without the main screen getting them. `Lists.svelte` can show them under a heading of their own; their names are `on-surface-variant` there |

### 36. feat(client): add a list

Branch `feat/734-add-list`, on section 36b's. Refs #734.

Done: [#866](https://github.com/pvliesdonk/whatshisname/pull/866).

The tonal button "Add a list" under the lists, 44 px high, and the sheet with a name and a checkbox. Section 36a has the call and what is typed. Section 29 and `AddMemberState` (`add-member.svelte.ts`) are the pattern.

- **The drawing** is `SetupList`, which corrects a list. The sheet that adds one has none, so its heading "Add a list" and its button "Add" are proposals. The filled field "Name" has the focus; under it a row "Checkbox", with "What is in this list can be marked as done." and a switch (`role="switch"`). Archive at the left of the foot is section 38's. 36d uses the same sheet, so make it a component that is given its heading and its button.
- **What is typed** is `kept.in(<campaign>).lists.ofUser(<user>)`. Take it once as the sheet opens, and hold it until the sheet has closed: without a name each call makes another. Esc and a tap beside the sheet keep it, and the button brings it back; Cancel is `discard()`, before which `mayHaveArrived` says whether to have the campaign read again.
- **`list-name-taken`** is said at the name: it names the list that has it, as that list writes it (`problem.list.name`), which can differ in capitals. `aria-describedby` and `aria-invalid` on the field, and focus goes there. The list may not be on the screen yet: read the campaign again.
- **An earlier try that arrived** is said as for a member, by `arrived`. **When only the checkbox changed since,** or the name is typed as it was, the list is there already, and adding it once more is refused with that very list: say then that the list is there and is corrected in its own sheet. Before 36d is there nothing can correct it, so 36d may add the last words.
- **The answer to a repeat** is the list as it is now: someone can have renamed or archived it since. Say "Added" by what was sent or read again first; do not put the answer among the lists.
- **After a save** the sheet closes, focus goes to the button, a live region says what was added (`last-done.svelte.ts`), and the campaign is read again. If that read fails, the list is saved all the same: say what `BehindLine.svelte` says, and offer no second try.
- **The switch is held with the name** while it saves: a change of either during the save counts as one more list.
- **Saving and archiving the campaign wait for each other.** `lists.waitingOf(<user>).some(({ text }) => text.saving)` says whether one saves, also after its sheet closed: add it to `saving` in `SetupPage.svelte`. Ask `KeptCampaigns.in` once before anything derived, as the constructor of `CorrectCampaignState` does. The sheet waits for `archiving.saving`, and counts in `isCovered`.
- **In an archived campaign** there is no button. A sheet that is open as a read finds it archived says why and stays while something is typed.
- **The login ended, or is another user's,** each other refusal and a double tap: as in the member's sheet. What waits stays the user's who typed it.
- **Without a reload** the tabs of the main screen, the sheet that adds an entity, the one that moves one and the offer after an `@` have the new list. Test each in the layout, on one page that goes from the setup to the lists.
- **A second field** stays clear of the foot with large text: compare #856 and `CampaignSheet.svelte`. The switch is that field here: have the focus ring in sight too.
- **Browser tests:** the lists of a run are shared, so answer the write in the page. A phone and a tablet, focus and the live region, a failure and Retry, a taken name, a reload with a name typed, a double tap (`e2e/double-tap.ts`), and the quality floor for the sheet, saving, not saved and with a taken name, in both schemes, at 320 px and with text at 200%.
- **The documents:** `look.md` (Campaign setup, and where it says which typed texts are kept), `api.md` (what the client uses), `errors.md` (list-name-taken: what the client shows), `ontology.md` (List, and what is not built), `architecture.md` ("No screen shows it yet" in `UnsavedList`'s row), `threat-model.md` ("No screen types one yet" in the row of the list, and Today, which lists what the browser keeps), and `README.md` ("Its lists can be changed through the API so far").

- **Built as** `AddListState` in `add-list.svelte.ts` and `view/ListSheet.svelte`, which is given its heading, its button, what is typed, and why it is not saved in two parts: `nameTaken`, said at the name, and `notSaved`, said above the buttons. The words that no drawing has are proposals: `list_*` and `not_saved_list_*` in the messages.
- **The switch is a button of this project's own,** the whole row of it, and not m3-svelte's, for the reasons in [the reference](../../design/reference/cross-platform-look.md) (m3-svelte).
- **The words for a list that is there already** do not say where it is corrected, since nothing corrects one before 36d.
- **After a repeat** "Added" has the name that was sent.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 36c | `ListSheet` reads and writes `name`, a text, and `hasCheckbox`, true or false, of what it is given, and reads `saving`, `kept` and `retries`. With the checkbox as a word in `UnsavedFields`, the correction needs `hasCheckbox` as a property that reads and writes that word. `isSameName` in `new-list.svelte.ts` is the comparison that ends `list-name-taken` once another name is typed |
| 36d | `ListSheet` is ready for "Edit list" and Save. `takeFocus`, which the choice between both versions needs once it goes by itself, is not in it yet: `CampaignSheet.svelte` has it. `not_saved_list_same` can say by then that the list is corrected with the pencil at its name. `SetupPage.svelte` has a sheet, its state and its way back for the focus for each thing: the correction adds a third to `saving`, `isCovered`, `.said` and `lookAgain`. "Added" goes with `lastDone.forget()`, which `ScreenCorrection` calls as its sheet opens |
| 36d and 37 | `e2e/setup-adding-list.spec.ts` has the browser tests of a list that is added; `answerList`, `addList`, `refuseNameOf`, `leaveListUnanswered` and `listNamed` in `e2e/campaign.ts` answer in place of the server, and `giveLists` answers reads alone now |
| 37 | The list just added is the last row, right above "Add a list". `CampaignScreen.svelte` says what was done from `LastDone`: `ofMember`, then `ofList`, then `broughtBack` |
| 38 | Archive stands at the left of the foot of `ListSheet`, which passes no `start` to `SheetEntry.svelte` yet, as `MemberSheet.svelte` does. "Archive this campaign" and the pencil and buttons of the lists wait for each other through `saving` and `archiving.saving` |

### 36c. feat(client): keep a list's correction until the server has it

Branch `feat/734-keep-list-correction`, on section 36's. Refs #734.

Done: [#868](https://github.com/pvliesdonk/whatshisname/pull/868).

What 36d stands on, without a screen: `correctList` in `api/client.ts` for the name and the checkbox, and what is typed to correct a list, kept in the browser until the server has it, as `UnsavedMemberCorrection` is. When it turns out no larger than `member-correction.svelte.ts` with its call, build it with 36d as one pull request, and correct the count on this page.

- **`UnsavedFields`** has every field as text, so the checkbox is a word there, "true" or "false", as the number of the first session is one for the campaign. One key for each list, and a kind of its own in `KINDS`: `list` is taken.
- **The refusals:** `changed-since` with the fields that someone else changed, `list-name-taken` with the list that has the name, and a 404 for a list that is not there. After `list-name-taken` nothing arrived of that try.
- **Only what changed is sent,** with `based_on`. An archived list takes any name, and `list-name-taken` comes as it is brought back: that is section 38's.
- **For the tests:** `serving` learns to correct a list, by what is said of a member there. `serving` keeps the places, for section 37.
- **Built alone:** beside its call and its class it changes `unsaved-fields.svelte.ts`, `kept-texts.svelte.ts` and `kept-typed.ts`, five source files before 36d's screen begins.
- **The browser keeps it as a ninth kind** (Proposal), one for each user and list, under `whatshisname.<campaign>.list-correction.<user>.<list>`. As a member's name it is no place where the campaign opens by itself.
- **After `list-name-taken`** what is typed counts as never tried (Proposal), as for a list to add, so the button is Save and not Retry, also in a page loaded later, which does not know why. Another tab that was open on it during the try can still say Retry, as after any refusal of a correction, which sends the same and is safe. The refusal is over once another name is typed, here or in another tab.
- **For a list that is not there** the button is Retry (Proposal), as for a member who is not.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 36d | The correction: `kept.in(<campaign>).listCorrections.of({ user, list: <the list's id>, title: <its name> })`, then `begin(startOfList(<list>, content.lists.position))`, which leaves alone what was typed before. `name`, `hasCheckbox`, `saving`, `kept` and `retries` are what `ListSheet` asks for, and `save(api, <campaign>, <list>)` sends what changed. After each read `listCorrections.refresh(user.id)`, as for the campaign's own correction |
| 36d | `problem.list` is the list that has the name, only while `problem.reason` is `list-name-taken`. `whyRefused` has words for `no-such-list` that are about an entity's list ("not_saved_no_list"), so this sheet needs its own |
| 36d | Only the name can be in `choice.theirs`: a checkbox that someone else set is as the user began from or as they want it, so it is saved without a question. It is in `choice.besides` when it goes with the name, as a word: "true" or "false" |
| 36d | `changed-since` goes before `list-name-taken`, so a name can be refused for the second reason after the user chose their own version for the first |
| 36d | `Typed` in `choice.svelte.ts` needs `UnsavedListCorrection`. "No screen shows it yet" in `architecture.md` and "No screen types one yet" in the threat model go |
| 36d | In a sheet, what can be tapped scrolls into sight on focus for `:focus-visible` alone, or the press moves it from under the finger and the tap is lost |
| 37 and 38 | `correctList` takes the name and the checkbox alone: `ListFields` and `ListToCorrect` in `api/client.ts` get `place` and `archived`, and `last-list-in-use` is not told apart yet. A correction in `UnsavedFields` is something typed and kept; a move and an Archive are not, as `ArchiveMember` shows |
| 37 and 38 | In the tests `serving` refuses to know `place` and `archived` in a correction of a list, and keeps every place: teach it. `changeList` is someone else's correction, and the position of the lists says how many there were |

### 36e. refactor(client): share what a screen does for its sheets

Branch `refactor/734-choose-version`, on section 36c's. Refs #734.

Done: [#869](https://github.com/pvliesdonk/whatshisname/pull/869).

What the roster and Campaign setup each do around a sheet that corrects a name stands once, before section 36d brings a third such sheet, and nothing changes for a user. The tests of both screens stay as they are, which is what shows that; `ChooseVersion.svelte.test.ts` adds what none of them held, that a choice that went by itself does not open again unasked. Split off from section 36d, since a refactoring is a pull request of its own.

- **The files:**

| File | What it does |
|---|---|
| `src/lib/ChooseVersion.svelte`, new | The sheet with both versions over one that corrects a name, and what happens as the choice goes, by itself too. Section 33e left that with the screens; a third copy is one too many |
| `src/lib/RosterPage.svelte` | Has it in place of its own |
| `src/lib/SetupPage.svelte` | The same, and says once what it knows and does for a sheet (`sheetPage`), and how the focus goes back to the button that opened one (`giveFocusBack`) |

- **Left as it is:** the front page's choice, in `CampaignPage.svelte`, which is about texts and entities too, and what each screen says, waits for and looks at after a read.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 36d | A sheet on the setup takes its state, made with `sheetPage(() => <the sheet>)`, a function that leaves it, which ends in `giveFocusBack`, and its `ChooseVersion`, which asks for `takeFocus` of `ListSheet`. `giveFocusBack` takes the first button in a part of the screen: the pencil in a list's row needs a way of its own, as `focusRowOf` in `RosterPage.svelte` has one |
| 37 and 38 | What moves a list, archives one and brings one back is for the lists alone, which section 37a takes out of `SetupPage.svelte` first |

### 36d. feat(client): correct a list's name and checkbox

Branch `feat/734-correct-list`, on section 36e's. Refs #734.

Done: [#870](https://github.com/pvliesdonk/whatshisname/pull/870).

The pencil in each row, "Edit Quests", and the sheet of section 36 with the heading "Edit list" and Save.

- **A correction that meets another's** shows both versions, as for a member and for the campaign's name (`ScreenCorrection`, `CorrectMemberState`, `CorrectCampaignState`).
- **What is typed and not saved** is kept for this user, this campaign and this list, and the pencil of that list brings it back.
- **The list went meanwhile,** since someone archived it: say so, and keep what is typed readable. `content.lists` has it no more. Bringing it back is section 38's. The server still takes the correction: an archived list is corrected like any other ([API](../../design/api.md), Correcting a list), and only one that the campaign does not have is a 404, which nothing in the notebook makes of a list. So the sheet has to find it in a read, and what Save does then is this section's to settle.
- **A name that is taken** has the campaign read again at once, since the list may be new. `ScreenCorrection` reads after a refusal only as the sheet closes.
- **The pencil is found by itself,** and not as the first button in its row: section 37 puts two before it.
- **`list-name-taken`** at the name, as in section 36.
- **Saving and archiving the campaign wait for each other** here too, and the pencil goes from an archived campaign.
- **Without a reload** a new name is on the tab, in the sheets and in the offer after an `@`. Nothing on the main screen goes by the checkbox yet: marking an entity as done is not built.
- **Focus** goes back to the pencil of the same list, also when a read moved its row.
- **The documents:** those of section 36, and `README.md` where it says that a list is corrected through the API alone.

What was settled in building it:

- **Save waits while the list is out of use,** and nothing is sent. The setup shows no archived list, so a user could see neither what became of the correction nor that a list in use has the name. The sheet says "Not saved. This list is no longer in use.", keeps what is typed, and Save works again once a read finds the list. A sheet with nothing corrected goes. A save that is sent before the read found it is taken by the server, and the row goes without a word.
- **The checkbox is never chosen about.** Beside a name that is, the sheet with both versions says that it is saved either way; changed twice during a save, the sheet says that it was changed, and the next Save goes through.
- **A read that moves a row** leaves the focus on what had it, for every button in a row, and gives it to the screen when that went.

What sections 37 to 39 need to know of these parts:

| Section | What it finds |
|---|---|
| 37 and 38 | An addition puts the new list last of those in use and moves the archived ones on, so a move or an Archive that was asked for from an older read can meet `changed-since`, or another place than was shown. Each of their saves counts in `saving` of `SetupListsState` (section 37a) |
| 38 | Bringing a list back can be refused with `list-name-taken`, as an addition is: `listNameTaken` in `client/tests/support/problems.ts` gives that answer. A list that waits to be added keeps its refusal on the screen while its name is the same, also when the other list was archived since: saving again is safe and works then |
| 37 | At 200% text on a window 320 px wide a button in a row is 88 px wide, and with the pencil alone the name has 192 px. Two more in the same line leave it 16, so they have to go on a line of their own there |
| 37 and 38 | `Lists.svelte` gets `onedit` and `waits`, and a button of a row goes with neither in an archived campaign. `focusPencilOf` finds the pencil as the button with `aria-haspopup="dialog"`, so a button that moves a list has none. `keepFocus` in `SetupPage.svelte` keeps the focus on any button of a row that a read moves, without scrolling to it, but not on one that is disabled by then: the first list has no way up |
| 38 | Archive goes at the left of the foot of `ListSheet.svelte` (`start` of `SheetEntry.svelte`), for a list that is corrected alone. `CorrectListState` finds that its list went in `content.lists`: once the user archived it from its own sheet, a sheet with nothing corrected closes by itself at the read, and one with something corrected says that it is not saved, so say there what becomes of that before it is archived. When a list is brought back, what was typed for it is behind its pencil again |
| 37 and 38 | `answerListCorrection` in `e2e/campaign.ts` gets every change of a list, and `correctList` there answers one of the name and the checkbox alone; `leaveListCorrectionUnanswered` holds any |
| 39 | What is typed to correct an archived list is kept, and no screen shows it |

### 37a. refactor(client): give the lists on the setup a component of their own

Branch `refactor/734-setup-lists`, on section 36d's. Refs #734.

Done: [#871](https://github.com/pvliesdonk/whatshisname/pull/871).

The campaign's lists and their sheets leave `SetupPage.svelte`, before sections 37 and 38 add to them, and nothing changes for a user. The tests of the setup that were there stay as they are, which is what shows that. Split off from section 37, since a refactoring is a pull request of its own.

- **The files:**

| File | What it does |
|---|---|
| `src/lib/setup-lists.svelte.ts`, new | `SetupListsState`: the two sheets' states, whether one is open, whether anything of the lists is saved, what becomes of the sheets after a read, and that nothing opens while the campaign is being archived |
| `src/lib/SetupLists.svelte`, new | The heading, the rows and "Add a list", inside the screen, given that state and the campaign as it was read |
| `src/lib/SetupListSheets.svelte`, new | The two sheets and the choice between both versions, beside the screen |
| `src/lib/SetupPage.svelte` | Makes the state and shows both. It keeps what is the whole screen's: archiving, where the focus goes, and what is said under the button that archives |

- **Not one component:** the screen asks for the state before anything of it is on the page, as when it opens during a save that outlasted it. And the sheets stand after the screen's `main`, as every sheet does: in one component with the rows they would be inside it, which a screen reader can tell.
- **Tests added** for what none held: a list's correction that ends after the user left the setup, a sheet that says that it closed after a read took it away, "Saving…" said by the open sheet alone, and that a save that ends leaves the other sheet open (`setup-lists.test.ts`).

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 37 and 38 | A save of theirs goes into `SetupListsState`, counts in its `saving`, starts only while its `waits` is false, and ends what was said of archiving (`#open` does both for a sheet). `SetupPage.svelte` then waits for it and says "Saving…" without a change. What says why one failed is for `SetupLists.svelte`, or for the sheet that asked |
| 37 | The buttons go in `Lists.svelte`, called through `SetupLists.svelte`. A move outlasts the screen, so it goes through `seeThrough`, which `SetupLists.svelte` is not given yet. `keepFocus` is still in `SetupPage.svelte`, as is what is said was done last: `CampaignScreen.svelte` shows `LastDone` |
| 38 | "Archived lists" goes in `SetupLists.svelte`, apart from those in use. Archive in the sheet is `SetupListSheets.svelte`'s. A list archived from its own sheet has no pencil any more once it closed, and the focus goes to the screen: `oncorrectclosed` in `SetupPage.svelte` decides that |
| 39 | Nothing: it is about the campaign's page |

### 37b. feat(client): send the move of a list

Branch `feat/734-send-move`, on section 37a's. Refs #734.

Done: [#872](https://github.com/pvliesdonk/whatshisname/pull/872).

What Campaign setup does once a list is to be moved, without a screen: the call, `MoveList` (`src/lib/move-list.svelte.ts`), and what the open campaign and `LastDone` keep of it. Split off from section 37, as 34a was from 34: with the buttons it was nine source files.

- **A call of its own,** `moveList`, and not `place` in `correctList`, as section 36c expected: a move answers other refusals (no such place), its `changed-since` needs no values, and nothing typed is kept for it. Both send through one helper.
- **A move is one place up or down from where the user sees the list,** counted in the lists on the screen, so also after a move whose read failed.
- **One move at a time.** `saving` has the id of the list that is moved. A tap meanwhile does nothing (Proposal): it is not kept for later. The rows have changed places once the answer is there, so the same spot on the screen is another list's button by then.
- **The new place shows and is said as soon as the server answers,** and the campaign is read after that, since others can have moved the lists around it. What is said: "“Quests” is 2 of 6 now.", and in short "2 of 6" (Proposal).
- **The next move starts from the server's last word,** in `placesPosition` of `CampaignContent` until the next read, as `archivedPosition` is for archiving. It is apart from the position of the lists, from which a correction of a name starts: with a later one there, a name that someone else changed meanwhile would be overwritten without a word. So a move and a kept correction of a name do not spoil each other.
- **One case is left:** when no read succeeds after a move, the next one starts from that answer, and what someone else moved between the read and that answer is on no screen yet. The list then goes to the place that is said, among lists that can be others than the user sees, until a read succeeds.
- **What others did,** with words that are Proposals:

| What the move meets | What is said once the campaign was read again |
|---|---|
| The list has another place (`changed-since`), or there are fewer lists now (a 422 for `place`) | "The lists were changed meanwhile. “Quests” is 3 of 6 now." |
| It is at the place that was asked for already | "“Quests” is 2 of 6 now.": no failure |
| Only other lists have moved | The same: the move is saved |
| The list was archived, which can be a `changed-since`, a 422 or a 200 with an archived list | "“Quests” is no longer in use." |
| The campaign was archived | The reason for a save that is refused, until the screen itself says that it is archived |
| No answer, or a server that cannot save | The usual reason, or where the list is when the read finds that the move did arrive |
| Someone else logged in, or the login ended | The usual words for those, until a read succeeds. Nothing is sent for another user |

- **When that read fails too,** only what the answer said is said: "The lists were changed meanwhile." Until it has ended nothing is said of such a refusal, and then also to a user who went on (Proposal): they have not been told that their list was not moved. A next move that begins during that read leaves it unsaid, since what is said is of the last move; holding `saving` until the read ends would hold every save of the setup for as long as a read takes, which has no limit.
- **The words go** when the user goes on, when a later read finds the list elsewhere, under another name or among more or fewer lists, and when a next move starts. `look()`, called after each read, does the second.
- **For the tests:** `serving` moves a list as the server does, with the places of all lists. `putList` and `putListAway` are someone else's move and archiving, and `noSuchPlace` the 422.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 37 | `new MoveList(api, lastDone, page)` with `content`, `show` (`reader.showPlace`) and `read`, as `ScreenReads.archiving` makes an `ArchiveCampaign`; `move(<list>, -1)` is up and `1` down. `look()` after each read. It goes by nothing else that saves: what waits for what is the screen's. `move` settles once the read after it has ended, and `saving` is empty from the answer on |
| 37 | `lastDone.ofMovedList` has the `list` it is about, the `words`, and `place` only when the place is all there is to say: that one can stand in the row, the words without it are why it was not moved, or what else happened. `list` can be one that has no row any more. `CampaignScreen.svelte` does not show it |
| 37 | `move` forgets what `LastDone` said, so "Added “Ships”." goes as a list is moved |
| 38 | `MoveList` is a pattern for a save from a row, without a sheet. Archiving a list or bringing one back changes the places of others, so read the campaign after it: that takes away `placesPosition` and `look()` corrects the words. `patchList` in `api/client.ts` sends any correction of a list |
| 38 | In the tests `putListAway` archives a list on the server. `serving` does not take `archived` from the client yet, nor bring a list back |
| 39 | Nothing |

### 37. feat(client): move a list

Branch `feat/734-move-list`, on section 37b's. Refs #734.

Done: [#873](https://github.com/pvliesdonk/whatshisname/pull/873).

Two buttons in each row of the setup's lists, up and down, no dragging. The new place shows and is announced.

- **The files:** `screen-reads.ts` (`moving(lastDone)`, as `archiving`), `setup-lists.svelte.ts`, `SetupLists.svelte`, `view/Lists.svelte` and `SetupPage.svelte`. Of `view/double-tap.ts` only the length of its pause is used, which it exports now.
- **The buttons** come before the pencil, in the order up, down, pencil, for the eye and for the keyboard, each at least 44 px. Each names the list and the way: "Move Quests up", "Move Quests down". Icons `arrow-upward` and `arrow-downward`, in the pencil's colour. An archived campaign shows none.
- **The first has no way up and the last none down;** a single list has neither. As on the canvas those buttons are there and dimmed, to 38%, on the icon alone, so that the focus ring stays whole. They are `aria-disabled` and not `disabled`: a button that is `disabled` loses the focus as soon as its list reaches the end.
- **Focus stays on the button that was tapped,** also when a read puts the rows in another order. WebKit gives a tapped button no focus by itself, so the tap does. `keepFocus` in `SetupPage.svelte` then holds it. The row with the focus scrolls into sight when another order takes it out of the window, no further than needed, and not when the user had scrolled it away before the answer came (Proposal).
- **Several taps in a row: each waits for the one before** (Proposal). After a move the button under the finger is the neighbour's, and a second tap would move that list back. So all arrows are dimmed and do nothing while a move is under way and for 500 ms after the order of the rows changed, by an answer or a read; that is `LONGEST_PAUSE` of `view/double-tap.ts`, within which the screen drops a second tap at the same spot anyway. Every tap that does nothing falls on a dimmed button. To move a list far, the user taps, waits and taps again.
- **What building it added to that pause:** a tap on a dimmed arrow starts it again, also on one at an end of the order. `double-tap.ts` counts the tap it stops as the first of a next pair, so without this the first tap on an arrow that looks usable again was dropped without a sign. And the pause also follows a change of what is said in the rows, since the line of a failure makes a row higher, and the start of a move, which takes "Added “Ships”." away above them.
- **The pencils of the lists are dimmed too while a list is moved,** other than this plan said at first: they do nothing then, and the rule is that a tap without effect falls on a dimmed button. In the 500 ms after it they stay as they are.
- **What waits for what:** a move, archiving the campaign, an addition and a correction of a list wait for each other, one at a time. A move counts in `saving` of `SetupListsState`, for which archiving waits; `waits` is true while the campaign is being archived or a list is being moved, so no sheet opens and no sheet's save starts; and the arrows wait while an addition or a correction is saved. A move ends what was said of archiving. It goes through `seeThrough`, since it can outlast the screen. The constructor of `SetupListsState` has five parameters: give it archiving and moving as one.
- **What is said:** the row's second line has the place, "With a checkbox · 2 of 6", and "Saving…" during the move, so no row grows at the usual text size; at 320 px and text at 200% the place takes a line more in the row of a list with a checkbox. Why a list was not moved is a line of its own in its row. One polite live region under the rows has the full words, for a screen reader also when the focus did not move, and is seen only when the list has no row any more. Not in the line of `CampaignScreen.svelte` above the page, which would shift the rows from under the finger. Announced once: the row's own words are in no live region.
- **At 320 px and text at 200%** the three buttons go on a line of their own, together, below the name; at the usual size they stay beside it, with a long name breaking in the 168 px that are left. On their own line they stand at the row's end, where they are in the other rows. The browser test "a pencil leaves a list's name most of a narrow phone" gave way to one in `setup-moving-list.spec.ts`, for all three.
- **Without a reload** the main screen's tabs, the sheet that adds an entity, the one that moves one and the offer after an `@` have the new order. That "the tab that was chosen stays chosen", as this plan had it, is so of a read that reorders the lists under an open main screen, which #369 built and tests. Back from the setup opens the main screen anew, on the list that is first then, as Back from every screen does; to remember the tab across screens is no part of this. Tested in the layout, with a name typed in the list's sheet before the move that is saved after it.
- **The browser tests,** in both engines: `correctList` in `e2e/campaign.ts` learns `place`. Answer the write in the page and never on the server, since the tests share one database. `correctList` gives the lists as they are after it, for a next one. The states of `quality-floor.spec.ts` are a move under way, one just done and one that failed; the setup with many lists has the first, a middle and the last row. `safe-areas.spec.ts` has a row that scrolls into sight.
- **The documents:** `look.md` (Campaign setup, and a part of its own for moving a list), `architecture.md` ("Through the API alone", `MoveList`, `LastDone`, `SetupListsState`), `api.md` (what the client uses), `errors.md`, `ontology.md`, `README.md`. The threat model has nothing of it: nothing is stored.

What sections 38 and 39 need to know is what section 37b says of them, and:

| Section | What it finds |
|---|---|
| 38 | An Archive or Bring back of a list waits for a move and a move for it: add it to `saving`, `waits` and `movesWait` of `SetupListsState`, with what archives a list among its `SetupActions`, so that the constructor keeps five parameters. A list that is archived takes its row with it, and `keepFocus` gives the focus to the screen |
| 38 | `layout` in `SetupLists.svelte` holds what decides where a row stands, and each change of it starts the pause. Whatever 38 puts above the rows, or in one, goes in there. "Archived lists" stands below them and does not |
| 38 | `view/Lists.svelte` takes `moves` and `onedit` or leaves their buttons out; a row with a word for a button, as Bring back, is not among its buttons yet. The live region under the rows is for moves alone |
| 39 | Nothing |

### 38a. feat(client): show a campaign's archived lists on its setup

Branch `feat/734-archived-lists`, on section 37's. Refs #734.

Done: [#877](https://github.com/pvliesdonk/whatshisname/pull/877).

The archived lists stand apart under those in use, to read alone. Split off from section 38, which was eleven source files or more and four behaviours: seeing the archived lists, saying where a list went, bringing one back and archiving one. The parts come in that order, so that no list can be archived in the app before it can be brought back there.

- **The files:** `campaign.svelte.ts` (`archivedLists`), `SetupLists.svelte` and `view/Lists.svelte`.
- **`archivedLists` is apart from `lists`,** from the same read, so that all that goes by the lists in use (the tabs, the sheets, the offer after an `@`, the places of a move) still gets those alone.
- **Under "Add a list", below the heading "Archived lists",** in the campaign's order, and nothing of it when there are none. A row has the name alone, quieter than a list in use, also for a list with a checkbox, as the canvas draws it.
- **An archived campaign** shows them in the same way.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 38b, 38c | `content.archivedLists`, as last read: a list that went is in there, or it is not there at all |
| 38d | The rows have nothing that takes focus yet. `view/Lists.svelte` can take what brings a list back, as `view/Roster.svelte` does for a member. They stand outside `layout` of `SetupLists.svelte`, so a change there starts no pause of the arrows |
| 38d, 38 | `keepFocus` in `SetupPage.svelte` runs on a change of `content.lists` alone |
| 39 | `content.archivedLists` has the lists for the panel; no other screen uses it |

### 38b. feat(client): say that a list that went is archived

Branch `feat/734-say-archived`, on section 38a's. Refs #734.

Done: [#878](https://github.com/pvliesdonk/whatshisname/pull/878).

Two lines said that a list "is no longer in use" and not where it is: `not_saved_list_gone`, over a correction that is not saved, and `list_gone`, after a move. Once the campaign was read again and the list is in `archivedLists`, two others stand in their place: `not_saved_list_archived` and `list_archived`, "“Quests” was archived. It is under “Archived lists” now."

- **Only when it is in there.** The old words stay where no read tells more: after a move while the read that follows the refusal fails (`wordsBeforeRead` of `move-list.svelte.ts`), after a `no-such-list` in `correct-list.svelte.ts`, and for a list that is in neither. When a later read finds the list, the words follow.
- **"Was archived"** is true also once the list was brought back and this page does not know it yet; the next read takes the words away. They do not say how to bring it back: no button does that before section 38d.
- **They name the heading** by the heading's own message (`campaign_lists_archived`), so that the two stay the same.
- **What is typed for such a list** is in its sheet again once it is back.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 38c | `whereItIs` in `move-list.svelte.ts` says of the list moved last where it is, archived too. Archiving a list or bringing one back begins with `lastDone.forget()`, as a move does, so that this does not stand beside what was done |
| 38d | These words can stay as they are once a row has Bring back |
| 38 | A sheet still open on a list that went, with something corrected in it, says `not_saved_list_archived` by itself once the campaign was read |
| 39 | Nothing |

### 38c. feat(client): send whether a list is archived

Branch `feat/734-send-list-archived`, on section 38b's. Refs #734.

Done: [#879](https://github.com/pvliesdonk/whatshisname/pull/879).

What archives a list and brings one back, without a screen, as 37b was for a move: the call, `ArchiveList` (`src/lib/archive-list.svelte.ts`), and what `LastDone` keeps of it. Archiving was to be a section of its own, 38e: both ways are one call and one class with another value, as in `archive-member.svelte.ts`, and apart the second would rewrite the first. No screen archives a list before section 38, so in the app bringing back still comes first.

- **The words are worked out, not kept.** `LastDone` has a function that gives what is true by the campaign as it was last read, each time it is asked. So nothing has to correct the words after a read: there is no `look()`, and no note of whether a read has ended.
- **Nothing is shown before the server answered,** and no position is kept between the answer and the read. After the answer it is said what was done, and the campaign is read again, as after an addition.
- **What that gives up:** while no read succeeds after it, the list stands where it was, under words that say otherwise. Asked again then, it is no error: the server answers 200. And after a refusal since someone archived it and brought it back, or the other way round, another try is refused in the same way until a read succeeds.
- **One class for both ways,** so that they wait for each other. Both go through `patchList` of `api/client.ts`, in `archiveOrBringBackList`.
- **The server checks in this order:** `changed-since`, the last list in use, the name.
- **What either way meets,** with words that are Proposals. "The lists were changed meanwhile." comes with where the list is now: "“Quests” is in use now.", or "“Quests” was archived. It is under “Archived lists” now."

| What it meets | What is said at once | What is said once the campaign was read again |
|---|---|---|
| Nothing, or someone else did it already | "Archived “Quests”.", or "“Quests” is in use again." | The same, for as long as it is so. Otherwise that the lists were changed, and where it is |
| Someone did the same and undid it (`changed-since`) | "The lists were changed meanwhile." | That, and where it is |
| It is the last list in use | "This is the last list in use, so it cannot be archived." | The same while it is the only one. Otherwise that the lists were changed, and where it is |
| Another list in use has its name | "Another list in use has this name: “Loot”. Rename that one, and then bring this one back." | The same while a list in use has it. Otherwise that the lists were changed, and where it is |
| The campaign does not have the list | "“Quests” is no longer in use." | The same, or that the lists were changed and where it is, when the read finds it after all |
| The campaign was archived | The reason for a save that is refused | Nothing: the screen itself says that it is archived |
| No answer, or a server that cannot save | The usual reason, which does not say that it was not done | That it was done, when the read finds it so; otherwise the same |
| Someone else logged in, or the login ended | The usual words for those | Nothing |
| Any of these but the first, and the campaign was archived after it | As above | Nothing, as in the row of the archived campaign. What was done is still said |

- **For the tests:** `serving` archives a list and brings one back, and refuses to, as the server does, with the places of all lists. `putListAway` counts as a correction of whether the list is archived too, `bringListBack` is someone else who brings one back, and `lastListInUse` is the refusal.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 38d, 38 | `new ArchiveList(api, lastDone, page)` with `content` and `read`, made in `ScreenReads` as `moving` is; `send(list, false)` brings back and `send(list, true)` archives. `saving` has the id of the list, and is empty from the answer on; `send` settles once the read after it has ended. Nothing is to be called after a read |
| 38d, 38 | `lastDone.ofArchivedList` has the `list`, the `words`, and `isDone`: then the words are what was done, and the list has gone from its row once the campaign was read. Without it they are why not, for the row or the sheet that asked. "This list" in two of them is that one. They can change with any read, also from one to the other, until the user goes on (`forget`), and `list` can be one that the page does not have |
| 38d, 38 | Between the answer and the end of the read the row still stands where it was, with its button. A tap there is no harm: it asks for what was done already |
| 38d, 38 | It goes by nothing else that saves, nor by whether the campaign is archived: what waits for what, and that an archived campaign has no such buttons, is the screen's |
| 38 | `list_last_in_use` has the words that section 38 gives for the last list in use, for the sheet to say before the user tries |
| 39 | Nothing |

### 38d. feat(client): bring an archived list back

Branch `feat/734-bring-list-back`, on section 38c's. Refs #734.

Done: [#880](https://github.com/pvliesdonk/whatshisname/pull/880).

A text button "Bring back", 44 px, in each row of the archived lists, as on the canvas and on the roster. The list comes last among those in use.

- **The files:** `screen-reads.ts` (`archivingList(lastDone)`, as `moving`), `setup-lists.svelte.ts`, `SetupLists.svelte`, `view/Lists.svelte` and `SetupPage.svelte`.
- **An archived campaign** has no such buttons.
- **What waits for what:** a move, an addition, a correction, archiving the campaign and bringing a list back wait for each other, both ways, and nothing waits for ever after a save that failed. The list's id is `returning` of `SetupListsState`, which counts in `saving` and `waits`; `returnsWait` is what the button waits for, without the pause of the arrows. The words of a button that waits are dimmed to 38%, as the arrows' icons are.
- **Another button does come where the one tapped was.** The row of the list stays until the campaign was read after the answer. Then the archived rows above it come down by 60 px, the row that those in use get, and the Bring back of the list before it lies under the finger; for the first or the only archived list that is the heading or the page. The second tap of a double tap is dropped, as on all of the campaign's screens; a later one brings that list back too. No place for the button within the canvas's drawing avoids it, and there is no pause, guard or other layout for it ([#874](https://github.com/pvliesdonk/whatshisname/issues/874)). Until section 38 such a list can be archived again through the API alone.
- **What was done** stands in a polite live region under the archived rows (Proposal), and not above the page, where "Added “Ships”." stands: that would move all rows at the answer, with the finger on them. Why it was not done stands at the row, and in full in that region for a screen reader alone; the region shows it when no row does.
- **Focus** goes to the pencil of the list, as on the roster, unless the user put it elsewhere. The browser scrolls to a pencil that is out of sight, as it does there.
- **The main screen has its tab again,** last, without a reload.
- **Tests:** `bringing-list-back.svelte.test.ts`, `setup-bringing-list-back.spec.ts`, and the setup with a list under way and with one that failed in `quality-floor.spec.ts`. `correctList` in `e2e/campaign.ts` brings a list back; it throws for one that is to be archived.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 38 | The `ArchiveList` of the screen is `archivingList` in `SetupActions`, whose `send` takes both ways. One that archives counts in `saving`, `waits` and `returnsWait` by itself, since these go by the id that it gives; `returning` then needs another name |
| 38 | `told` in `SetupLists.svelte` under the archived rows says what was done, also that a list was archived, and why not when no archived row does. For a try to archive, the sheet says why not: while it is open, leave that out there |
| 38 | `bringListBack` in `SetupPage.svelte` gives the focus after the read. A list that is archived from its sheet has no pencil, and its Bring back is no target of `focusPencilOf` |
| 38 | `view/Lists.svelte` says "Saving…" and why not in an archived row by `returns`. The rows in use are not given it |
| 39 | Nothing |

### 38. feat(client): archive a list

Branch `feat/734-archive-list`, on section 38d's. Refs #734. Done: [#881](https://github.com/pvliesdonk/whatshisname/pull/881).

A text button Archive at the left of the foot of the list's sheet, and a question in place of the sheet's content before it is done, as for a member (canvas: `SetupList`, `SetupListArchive`, `SetupLast`).

- **The files:** `setup-lists.svelte.ts` (`archive`, what the sheet shows of it, and `archiveInSheet`; `returning` and `returnsWait` of section 38d are `switching` and `switchesWait`, now that they hold for both ways), `view/ListSheet.svelte`, `SetupListSheets.svelte` and `SetupLists.svelte`.
- **What becomes of its entities is said before it is done,** in the canvas's words: "What is in it stays, and opens from a mention. Nothing can be added to Places until someone brings it back." That a mention opens one is section 39's.
- **The question stands as the canvas draws it,** without a pause, a guard, a timer or another layout of ours (#874). Nothing comes under the finger: on one line the question's Archive stands where Save was, and the place of the first Archive is free. At 320 px with the text at 200%, where the buttons stand under each other, words of the question lie there.
- **The last list in use says why it cannot be archived,** before the user tries: "This is the last list in use, so it cannot be archived.", with Archive dimmed. The server's refusal says the same, when the lists were changed since.
- **What is typed in the sheet and not saved** is not sent along, and is behind the pencil again once the list is back. The question says so (the words are a Proposal): "What you changed here is not saved. It is in this sheet again once the list is back."
- **The sheet closes at the server's answer,** and does not wait for the read after it (Proposal). A try that failed leads back to the sheet, which says why, as for a member. On a narrow phone with large text that is under the foot, and the name is in sight, as in a member's sheet.
- **What waits for what,** as in 38d, now with both ways.
- **Focus** goes back to the pencil as the sheet closes, and to the screen with the read, which takes the pencil away. Nothing new does that.
- **The main screen** follows without a reload, also when the archived list was the chosen tab: the first list is chosen then.
- **Tests:** `archiving-list.svelte.test.ts`, `setup-archiving-list.spec.ts`, the question's foot in `safe-areas.spec.ts`, and in `quality-floor.spec.ts` the sheet of the last list, the question, one under way, one that failed and the setup after it. `correctList` in `e2e/campaign.ts` archives a list too.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 39 | The question says already that what is in the list opens from a mention. That was not so until section 39, so this section does not reach `main` without it |
| 39 | An entity whose panel is open, and whose list is archived on the setup, is in none of the lists in use after the read |
| 39 | `client/e2e/campaign.ts` has `correctList` and `giveLists` for an archived list in a browser test, and `putListAway` in `tests/support/campaign.ts` archives one in the layout's tests |

### 39. feat(client): open an entity of an archived list

Branch `feat/734-archived-panel`. Closes #734. Done: [#883](https://github.com/pvliesdonk/whatshisname/pull/883).

A mention, or an address, opens its panel, which says that its list is archived, with Move. There it is read, corrected and written about (canvas: `PanelListArchived`, `TabletPanelListArchived`).

- **The files:** `view/MainAndPanel.svelte` and `hasPanel` in `shown-campaign.svelte.ts`, which both decide whether an entity has a panel and now look among `archivedLists` too; `view/EntityPanel.svelte`, the line; `CampaignPage.svelte`; and a condition each in `view/MoveEntitySheet.svelte` and `view/MainScreen.svelte`. Six with changed logic, for one behaviour: without the last two a held key moves the entity, and Back after Move leads to another tab than the one it names.
- **`content.lists` stays the lists in use,** so the tabs, the sheets and the offer after an @ are unchanged.
- **The line** stands under the summary in a region of its own that is there from the start, so a read that finds the list archived is heard.
- **Back** is "Back" there, as on the canvas. With no row to go to, the page's `main` gets the focus.
- **After Move's sheet** focus is on More, as it always was after that sheet, also when Move opened it (Proposal): one way for both, and Move is gone once the entity moved.
- **The sheet of Move** has the focus on Cancel, since no list offered is the entity's own.
- **A text kept for such an entity** is named as not saved, and is in its field. The line says "Open it", which takes a mention, its address or bringing the list back: a link in the line would be a control that the canvas does not have (for the owner). What is about an entity that is gone is left over as before.
- **Left as it is:** the sheet of ＋ leaves such an entity out of what matches the title, as an @ does. The client has no words of its own for `list-archived`: a list archived since the last read, and then chosen in the sheet of ＋ or of Move, gives the words for any other refusal (409).
- **Tests:** `page-archived-list.svelte.test.ts`, `e2e/archived-list.spec.ts`, and a state in `quality-floor.spec.ts`, on a phone and a tablet. What was pinned on "has no panel" with an entity in an archived list, in `waiting.test.ts` and `opening.test.ts`, is now about one that is gone.

What later sections need to know of it: nothing for 40 to 42, the admin's screen, which shows no list and no entity.

## The admin's screen (#735)

These were three sections, 40 to 42. What the sections above have "For section 40" is for 40a to 40, and so on.

### 40a. chore: name an admin in the developer's run

Branch `chore/735-developer-admin`. Refs #735. Done: [#886](https://github.com/pvliesdonk/whatshisname/pull/886).

`scripts/developer_server.py` hands the server its admins, as the `whatshisname` command does from `WHATSHISNAME_ADMINS`: the user called `dev` and no other. Nothing in the client changes.

- **By name and without an option** (Proposal), as the roster file beside the script makes `dev` the one member. So each kind of user can be looked at: `make serve-api` is an admin who is part of the campaign, `make serve-api DEV_USER=zoë` someone who is neither, beside an admin once `dev` has run in the same folder, and before that in a notebook without one. An admin who is part of no campaign is `dev` after archiving themselves on the roster.
- **The browser tests' user is an admin** from here on, since they run as `dev`. Those that read the identifier on the page of a user who is part of no campaign need a notebook without an admin, and now say so.
- **For section 40, the tests:** `giveUser(page, { is_admin: false })` in `client/e2e/campaign.ts` makes the page's user no admin. Only the page is told: the server goes on answering what an admin may read. What it refuses anyone else has its tests in `tests/api/`.
- **For section 43:** the script makes the campaign through the API as an admin, so a new folder that is first started under another name has nobody to make it.

### 40b. feat(client): read every campaign for an admin

Branch `feat/735-read-every-campaign`. Refs #735. Done: [#887](https://github.com/pvliesdonk/whatshisname/pull/887).

What the screen reads, without the screen: three files of source, `client.ts`, `every-campaign.svelte.ts` and `campaign.svelte.ts`, and their tests.

- **The call,** `readEveryCampaign` in `client.ts`: `GET /api/admin/campaigns`, whose `CampaignForAdmin` has `id`, `name`, `archived`, `members` and `linked_members`. That is all the canvas needs, so the server does not change. It gives up after 30 seconds without an answer, as a write does (Proposal; the other reads do not), since nothing else ends a read that is never answered.
- **What holds it,** `EveryCampaign`, a state of its own beside `campaign.svelte.ts`: what was last read, why the last read failed, and whether one is under way. Of reads that overlap only the last one counts, and a read that fails leaves what there is.
- **A 403** (`not-an-admin`) means that the user is an admin no more, or that someone else logged in in another tab. What was read goes at once, and whoever made the state is told, so that the screen has the campaigns read again, which says who the user is.
- **The user as last read:** `CampaignReader` keeps the id of whom its last read found. It keeps the whole user (Proposal), which stays when another campaign is opened: without that, the way from an archived campaign to All campaigns would show a campaign's page for a moment, since an address that names no campaign opens one that is in use.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 40c | Nothing |
| 40 | `new EveryCampaign(api, onNotAnAdmin)` is for one user. The screen makes it, under a key of the id of `reader.user`, and not the layout: the list does not say for whom it was read |
| 40 | `onNotAnAdmin` has the `CampaignReader` read, and never the list itself, which would ask without end. `reader.user` then says who the user is |
| 40 | When the page is shown again both are read: the list alone does not say that another admin logged in |
| 40 | `reader.user` is another object after each read, so a key or a comparison goes by its `id`. It stays after the login ended or the user logged out, when `login` says so |
| 40 | The `api` is one with `onLoginEnded`, as for the other reads. When to read, and not once the login ended, is the screen's |
| 40 | `failure` stays while the next read is under way, which `reading` tells. After a 403 there is no list, and the `failure` is `not-an-admin` |
| 40 | `serving` in `tests/support/campaign.ts` has no `/api/admin/campaigns` yet; `notAnAdmin()` in `problems.ts` is the refusal |

### 40c. refactor(client): share what a screen outside a campaign needs

Branch `refactor/735-screen-frame`. Refs #735. Done: [#889](https://github.com/pvliesdonk/whatshisname/pull/889).

`CampaignScreen.svelte` needs a campaign that was read. What a screen has without one moves to a component of its own, which `CampaignScreen.svelte` then uses: the document's title, `main` with its bar, the focus as it opens and when a control goes, the scrolling and the safe areas. Nothing changes for a user, and the tests of the roster and the setup stay as they are.

- **The guard against double taps stays in `CampaignScreen.svelte`** ([#874](https://github.com/pvliesdonk/whatshisname/issues/874)): a list with no more than Back needs none.
- **The links in the menu:** `CampaignLinks.svelte` becomes a component that shows the links it is given and a divider, so that the menu can have it twice. It is `MenuLinks.svelte` from then on, since not every link is a campaign's.
- **What stays in `CampaignScreen.svelte`:** the lines and the column of 40rem. The line of a failed read has words about the campaign, and the list that comes next is 412 px wide.
- **When a control goes:** what had the focus has to be looked at before the line with that control goes, and the line of a failed read stands outside `main`. So whoever shows the lines does that, in its own script, with `takeFocusAsLinesGo`.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 40 | `view/ScreenFrame.svelte` takes `title`, `onback`, `isCovered`, the content and, for the bar, `campaign`, which a screen without one leaves out. The content fills the width. Bound with `bind:this` it has `takeFocus()` and `isFocusFree()`; before it is on the page there is nothing bound, so call them as `frame?.takeFocus()` |
| 40 | `takeFocusAsLinesGo(() => [<whether each line shows>], () => frame?.takeFocus())` in `view/as-lines-go.svelte.ts`, called in the script of the component that shows the lines: for a line with Try again |
| 40 | `view/MenuLinks.svelte` takes `links`, each with a `name` and an `address` from `resolve()`, and ends with the divider. A second one under the first, in `CampaignRoute.svelte`, gives All campaigns its two dividers, and alone it is the menu's first line |
| 40 | The screen takes the focus as it opens before its caller's own `onMount` and `$effect` run, `onread` of `CampaignScreen.svelte` included. So none of these may open a sheet by itself then; none does |

### 40d. feat(client): show an admin every campaign

Branch `feat/735-every-campaign`. Refs #735. Done: [#890](https://github.com/pvliesdonk/whatshisname/pull/890).

The screen at its address, `#/campaigns`, for an admin only: each campaign with its number of members, the archived ones apart, and "nobody can open it" where that is so. The empty notebook's text too. Anyone else sees there what an unknown address shows. Nothing of what a group wrote is read for it or shown, nothing opens a campaign, and nothing leads to it yet: section 40 does, split off since the screen alone is one behaviour and five files of source, and its tests are of other pages.

- **The drawings** are `Admin`, `AdminEmpty`, the list in `TabletAdmin`, and their dark ones.
- **The route** is `[[campaign]]/campaigns`, under the layout that holds what is typed: outside it, a look at this screen would lose a text in a browser that keeps nothing. With a campaign in front of it (`#/<campaign>/campaigns`) it shows what it did before.
- **Who sees it** goes by `is_admin` of the user as last read (section 40b), and not by the `me` that the layout asked once. For anyone else, and while nobody is known, the route shows `CampaignRoute.svelte` with `{ campaign: 'campaigns' }`. A test holds that this is the same as at another word that names nothing.
- **The rows** have no arrow and lead nowhere until section 41b. "Make a campaign" comes with section 42, here and in the empty notebook.
- **The words:** "5 members", "1 member, no user linked: nobody can open it". With no member in use at all (Proposal): "No members: nobody can open it".
- **The empty notebook** says "This notebook has no campaign yet" and "Make the first one and give it its first member. That can be you." The second promises what section 42 builds. The canvas's sentence stays without its button, since an admin can do it through the API by then and none of it reaches `main` before the whole does.
- **On a tablet** the list stands at the start, 412 px wide with its rows in 12 px, as drawn, so that section 41b puts the campaign beside it without moving it. The drawing leaves out the line "Every campaign of this notebook. You read what a group writes only in a campaign you are part of." there.
- **Back** is `history.back()` when the user came a step forward in the notebook, and otherwise goes to `#/` in this entry's place, as the other screens do. Until section 40 the one step forward is the browser's own Forward: an address typed in the bar loads the notebook anew.
- **A read** as the screen opens and when the page is shown again, not once the login ended. The words for a read that fails are this screen's own, in the screen under its bar, which the canvas does not draw (Proposal): the ones there are say "the campaign" and "what others wrote".

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 40 | The address to lead to is `resolve('/[[campaign]]/campaigns', {})`. By a link Back goes back in the history, to the page as it was |
| 40, 41b | In the layout's tests `isOnCampaigns` of `PageInLayout.svelte` shows it, and `serving` answers an admin (`notebook.user.is_admin`) with the notebook's own campaigns and its `othersCampaigns`. In a browser test `giveEveryCampaign(page, [campaignNamed('Ember Coast')])` answers the read, since how many campaigns the server has depends on the other tests |
| 41b | `view/AllCampaigns.svelte` has the rows, each a plain `li` in a snippet, in use and archived alike; the links and their arrows go there. Its column is 412 px wide from 840 px on, and nothing stands beside it |
| 41b | `#/campaigns/<id>` is an address of two parts, so until then it is taken for an entity in a campaign called `campaigns`: nothing is there |
| 41b | The line that a read failed stands above the rows and moves them as it comes. Once a row leads somewhere, a tap can then land on another one ([#874](https://github.com/pvliesdonk/whatshisname/issues/874)): settle by the layout where that line goes, not by a guard |
| 41b | The `EveryCampaign` belongs to `AllCampaignsPage.svelte`, one for each admin. A route with `[[shown]]` keeps that component, and so the list, from one campaign to the next |
| 42 | "Make a campaign" goes between the campaigns in use and "Archived", and in the empty notebook under its text, filled, as the canvas draws it |

### 40. feat(client): lead an admin to every campaign

Branch `feat/735-to-every-campaign`. Refs #735. Done: [#891](https://github.com/pvliesdonk/whatshisname/pull/891).

All campaigns in the menu and on the page of a user who is part of no campaign, for an admin only, and the words of archiving yourself for one.

- **The drawings** are `CampMenu`, `AdminNone`, and their dark ones.
- **The files:** `CampaignRoute.svelte`, `view/NotInRoster.svelte`, `view/TopBar.svelte`, the question of archiving yourself in `RosterPage.svelte`, and the messages. Who is an admin goes by `reader.user`, as on the screen, and nobody is once the user logged out.
- **The menu in a low window** (Proposal): one more link made it reach past the foot of a phone on its side, where nothing of it could be scrolled into sight. Its box ends above the window's foot and scrolls, by CSS alone.
- **The menu** has All campaigns between two dividers, under Campaign setup, and as its first line while no campaign shows: a second `MenuLinks.svelte` under the first.
- **On the page of a user who is part of no campaign** an admin reads, under a line across, "You are an admin of this notebook. You can make a campaign, or add yourself to one.", with All campaigns under it, a tonal button. Someone who is no admin reads there what they do today, also in a notebook without a campaign: it does not say which of the two it is. The line promises what 41c and 42 build, and stays as the canvas has it, for the reason in section 40d.
- **Archiving yourself** asks with "You then no longer see Ember Coast.", which is not true of an admin once there is a way to this screen (section 31b, "For section 40"). The canvas has no words for them, so the question says (Proposal): "You then no longer see what is written in Ember Coast. As an admin you can bring yourself back." It is true through the API now, and on the screen from section 41c on. Unlinking yourself says "what is written in" already, and "Another member or an admin can link you again.", which is true of an admin too, and stays.
- **The tests:** the quality floor gets the page of an admin who is part of no campaign, on a phone and a tablet; a browser test goes there by the menu and by that button, and back with the focus.
- **For the documents:** these say that nothing leads to the screen: `README.md` (the introduction; `WHATSHISNAME_ADMINS`) and `look.md` (All campaigns). `look.md` gets the rest under Top bar, Part of no campaign and Archiving yourself, and `architecture.md` in the line of `view/`, which says what the menu's links are.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 41a | The question of archiving yourself goes by `user.is_admin`, so the `user` of the type that the sheets take has that too |
| 41b | From an archived campaign All campaigns has the layout open what the front page leads to, as any address without a campaign does, and Back opens the archived one again, with the focus on `main` |
| 42 | `in_no_campaign_admin` promises what it builds: nothing to change but that line in `look.md`, and what `README.md` says of `WHATSHISNAME_ADMINS` |
| 42 | `NotInRoster.svelte` has the way to the list alone. Making the first campaign starts there, on the list |

### 41a. refactor(client): give the roster's sheets no more than a roster

Branch `refactor/735-roster-members`. Refs #735. Done: [#893](https://github.com/pvliesdonk/whatshisname/pull/893).

The states behind the roster's sheets and rows take a whole `CampaignContent`, which an admin outside the campaign cannot read. They take a type with just what they use in its place, `RosterContent` in `campaign.svelte.ts`. Only types change: the JavaScript is the same, and the tests stay as they are. The component is section 41e, split off since it moves some 300 lines and the two together are more than five files.

- **`RosterContent`** is the campaign's `id`, `name` and `archived`, the members as they were read with their `position`, and of the user `id`, `is_admin` and `preferred_username`. The last is for the question before you unlink yourself: it says for sure that you can be linked again only when your username is known. `is_admin` is for the question before you archive yourself, which is in `RosterPage.svelte` until section 41e moves it.
- **Who takes it:** `AddMemberState`, `CorrectMemberState`, `ArchiveMember`, `ChooseUserState` and `LinkMember`. `ScreenSheetPage` and `ScreenCorrection` serve Campaign setup's sheets too, which read the lists, so these two say which content they have, and have the whole campaign unless told otherwise.
- **Left as they are:** `UserToAdd` asks for less already, `LastDone` takes the lists and the entities and not the campaign, and `CorrectSheetState` is the front page's.

### 41e. refactor(client): give the roster's members and sheets a component of their own

Branch `refactor/735-roster-component`. Refs #735. Done: [#894](https://github.com/pvliesdonk/whatshisname/pull/894).

The rows with their sheets, and what opens, closes and saves these, move out of `RosterPage.svelte` into `RosterMembers.svelte`, which gets a `RosterContent`, so that section 41c can show it on the admin's screen. Nothing changes for a user. Section 41h changed how it stands to its screen, and has the table for 41c.

- **What stays in `RosterPage.svelte`:** `CampaignScreen.svelte`, the line about the roster, the `ScreenReads`, the `LastDone`, and what happens when the user leaves the campaign (`startLeaving`, `leaveCampaign`), which the component is given.
- **The sheets stand after the screen's `main`,** as section 37a has it, and the rows inside it. Section 37a made two components and a state of that. Here one component does: it took the screen around the rows as a snippet, until section 41h. The focus, the effects and the sheets are moved as they stood, where a state between two components would have them written anew.
- **What holds by order alone,** checked by a log of the running code before and after the move, over opening, reading again, each sheet, and going with two sheets open:
  - `CampaignScreen.svelte` calls `onread` in an effect, which runs before those of the component (`recognise`, `show`, the focus after the picker). That is as it was.
  - After a read `lookAgain` has archiving look first, then the user's line, then both sheets, and lets go of the user's line only when the sheet that corrects went. It is moved as it was.
  - As the screen goes, `choosing.leave()` and `adding.user.leave()` now come before `reads.end()`, where they came after it. That is the one thing that changed in the log, and it makes no difference: neither asks whether the screen is gone, and the three run in one go, before anything that waits can go on.
- **Tests:** those of the roster stay as they are. None of them held that a sheet stands outside `main`, which `sheets-beside.svelte.test.ts` now does for each of the four.

### 41b. feat(client): show an admin one campaign

Branch `feat/735-one-campaign`. Refs #735. Done: [#896](https://github.com/pvliesdonk/whatshisname/pull/896).

A row leads to `#/campaigns/<campaign>`: its name, "You are not part of this campaign." where that holds, and its roster to read, with "Archived members" apart. An archived one says so. Nothing there opens it. It takes the list's place at every width: beside the list on a tablet is section 41f, split off since this one is over five files of source without it, and is right on a tablet by itself. What is left is still over the limits, by what one way from a row to what it leads to needs: the address, two reads, the screen and the way back.

- **The drawings** are `AdminCampaign` and its dark one. None shows an archived campaign as an admin sees it.
- **The route** becomes `[[campaign]]/campaigns/[[shown]]`. SvelteKit's own sorting, tried on the ids, puts it before `[[campaign]]/[[entity]]`, and gives `#/campaigns/y` `{ shown: 'y' }`. It takes `#/x/campaigns/y` too, which no route had: its `load` answers that with a 404, so that the page for an address without a route shows, as before. The layout's `load` runs there now and asks who is logged in and for the version, which nobody sees and which asks for no campaign. And who logs in again there comes back to that page, where from any other address of three parts they come to the front page. Neither would be so with the layout in a group, `(notebook)/`, above `[[campaign]]/` and `campaigns/[[shown]]/` side by side. That moves every route and the many places that name one, so it is no part of this section.
- **Its name and whether it is archived** come from the list of section 40b, and the members from `readMembers`, since `GET` of the campaign is a 404 for an admin outside it.
- **The id of no campaign** is an address that names nothing, which only the list can tell. Until that was read, and when it could not be, the screen is that of All campaigns, with what that says. Once the name is known the bar has it, and what is said of the members stands under it.
- **The members** are read by `AnyRoster`, one for each campaign, so that those of the one never stand under the name of the other. It has no members any more once the server answers 404: an admin gets every campaign's, so the user is none by then, and the list is read again, whose own refusal takes the name too.
- **Nothing moves as the line comes** that a read failed ([#874](https://github.com/pvliesdonk/whatshisname/issues/874)): it stands in a band at the window's foot, under the part that scrolls, for the list too. The canvas draws no such line.
- **The list is not kept under the campaign,** as the lists are under an entity's panel. It is gone while a campaign has its place, so the document's title and the focus need nothing of their own; what was read stays in `AllCampaignsPage.svelte`. So the list forgets where it was scrolled to, and the row that gets the focus after Back comes into view.
- **The rows** are `view/Roster.svelte`, twice, without `onedit` and `onbringback`, and not section 41e's `RosterMembers.svelte`: that one needs the sheets' states and what was done last, and shows nothing without them that the rows do not.
- **The words** that the canvas lacks (Proposal): "Reading the roster…" and "The roster could not be read."; "No members: nobody can open it" where nobody is in use, as in the list; and "This campaign is archived. Nothing in it can be changed.", as on a campaign's own screens.
- **Left out of the drawing:** "Edit the name" (41d); the pencils, "Add a member" and Bring back at a member (41c); "Archive this campaign" with the line over it and its words (41).

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 41f | `AllCampaignsPage.svelte` shows the list or the campaign, each in a `ScreenFrame.svelte` of its own, and after either the band. The list's column is 412 px wide from 840 px on already. A row is an `a` in `view/AllCampaigns.svelte`, which has `focusRowOf` |
| 42 | A campaign that was just made can be led to at `resolve('/[[campaign]]/campaigns/[[shown]]', { shown: id })`, once the list was read again: until then its id names nothing |
| 42 | In the layout's tests `tests/support/every-campaign.ts` opens this screen (`forAdmin`, `openAt`), and `othersMembers` of the test's notebook has the members of the campaigns in `othersCampaigns`. In a browser test `giveOthersMembers(page, 'ember-coast', [...])` answers the read |

### 41f. feat(client): show a campaign beside the list on a tablet

Branch `feat/735-campaign-beside-list`. Refs #735. Done: [#897](https://github.com/pvliesdonk/whatshisname/pull/897).

From 840 px on a campaign stands beside the list and not in its place, as `TabletAdmin` and its dark one draw it: one bar, "All campaigns" with Back, over both; the list 412 px wide, with the open row on `--m3c-secondary-container`; and the campaign in a pane to its right, 24 px from the list and from the window's right and bottom, with corners of 24 px, on `--m3c-surface-container-low`, its name a heading of the second level. Section 41b's screen stays as it is on a phone.

- **Which row is open** is said to a screen reader too, by `aria-current="page"`, as in a list of entities beside a panel.
- **How it is built:** the width chooses in `AllCampaignsPage.svelte`, by a `MediaQuery` as in `MainAndPanel.svelte`, so that only one of the two layouts is there and what was read stays. `view/ListAndPane.svelte` is the new one, with its pane, its focus and its ring as an entity's panel has them. It is six files with changed logic for one behaviour: none of them shows anything right without the others.
- **Back in the bar** leads out of All campaigns. The route counts how many entries back the notebook is, since each campaign opened from another is a step in the history, and goes back that many at once. Where that is not known, as after a reload, the front page takes this entry's place, as before. The browser's Back goes through the campaigns one by one.
- **Across 840 px** the same campaign stays open and nothing is read, and the focus is on the campaign. Where a part was scrolled to is not kept, nor the focus on a row of the list while no campaign is open.
- **The line that a read failed** stays at the foot, under the whole window, and speaks of the list and of the roster that is there. A roster that is not there yet says so in the pane. So both can show, as the line above the lists and the one in a journal can.
- **With no campaign chosen** the pane says (Proposal) "Choose a campaign in the list to see its roster.", since the owner chose such a line beside a campaign's lists on 21 December 2026 ([the look](../../design/look.md), On a tablet). Without any campaign there is no pane.
- **The document's title** has the name of the open campaign, while the bar and the one `h1` have "All campaigns".

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 42 | "Make a campaign" goes in `view/AllCampaigns.svelte`, at each width. After it, the new campaign opens beside the list by its address, as a row does. Going there by a link is one more step for Back, which the route counts; `goto` without `replace` is not counted, so use `replace` or count it in `stepsAfter` |
| 42 | In the layout's tests `mediaQueries({ width: 840 })` shows the tablet's layout, as in `campaign-beside-list.svelte.test.ts`. In a browser test the campaign is a `region` by its name there, and a `main` on a phone |

### 41g. feat(client): go on with a roster after leaving its campaign

Branch `feat/735-go-on-after-leaving`. Refs #735. Done: [#898](https://github.com/pvliesdonk/whatshisname/pull/898).

Once the server has archived or unlinked the user's own member, `ArchiveMember` and `LinkMember` call `leave` and nothing else, since the roster's own screen goes with the campaign. On the admin's screen the roster stays. From here on both hand `leave` what they do after anyone else's member: say what was done, have the row show it, follow the member to the other list, which closes the sheet after archiving, and read again. The screen that stays does it, and the other one leaves it. No screen stays yet, so nothing changes for a user. Three files of source; split off from 41c, which shows it.

- **The difference is in the screen's own `leave`,** and neither state asks where it is or whether the user is an admin. A `leave` that takes nothing is one that leaves, so the roster's screen and its tests stay as they are.
- **A try whose answer was lost** does not call `leave`, as before: the read after it finds what became of it, and the states then say that it was done by themselves.

### 41h. refactor(client): let a roster's sheets stand without its screen in them

Branch `refactor/735-roster-apart`. Refs #735. Done: [#899](https://github.com/pvliesdonk/whatshisname/pull/899).

`RosterMembers.svelte` rendered the whole screen around its rows, and it is there for one campaign, once its roster was read. This section was to divide it into a state, one component for the rows and one for the sheets, as `setup-lists.svelte.ts`, `SetupLists.svelte` and `SetupListSheets.svelte` are for the lists. A trial on the admin's screen, in Chromium and WebKit, showed that it needs a smaller change: the component stands after the screen, with its sheets, and gives the screen its rows as a snippet, to render in `main` or in the pane. Nothing changes for a user, and the tests of the roster stay as they are.

- **What was tried,** at 1280 px with the list scrolled and two rows chosen after each other, and on a phone with the focus on Back while the roster is read for the first time:

| The component | The list | Back | A sheet that is open as the browser goes back to another campaign |
|---|---|---|---|
| Around the screen, one for each campaign, as it was | Made anew, at its top | Loses the focus, to `main` | Goes |
| Around the screen, always the same one, with no members before the first read | Stays, where it was scrolled to | Keeps it | Stays open over the other campaign |
| After the screen, one for each campaign | Stays, where it was scrolled to | Keeps it | Goes |

- **The third is what this section does.** A sheet that is open there also stays, with what is typed and the focus, as the window crosses 840 px. The first two were tried in Chromium alone.
- **What holds by order alone** is under section 41e, and the log of the running code was compared again, now over every test of the roster, going with two sheets open and with both versions open. What is called, sent, said and given the focus is the same and in the same order, but for one thing: the screen is there first, and its rows come right after it, once the component has given them, so `main` takes the focus just before they are in it. A browser shows no frame between the two: frame by frame the page was the same before and after, in both engines.
- **As the component opens** it calls `lookAgain` by itself, since the screen's first `onread` comes before it is there.

What section 41c needed to know of the component is in the docstrings of its props, and in `AnyCampaignChanges.svelte`, which has it on the admin's screen.

### 41c. feat(client): change any campaign's roster as an admin

Branch `feat/735-any-roster`. Refs #735. Done: [#900](https://github.com/pvliesdonk/whatshisname/pull/900).

The roster's rows and sheets on that screen, by `RosterMembers.svelte` (section 41h). An admin who adds themselves finds the campaign in the choice at once, and one who archives or unlinks themselves stays where they are. The questions before those two are true there as they are (section 40).

- **The files:** `AnyRosterMembers.svelte`, new (`AnyCampaignChanges.svelte` since section 41d), which gives `RosterMembers.svelte` what this screen does after a change; `AllCampaignsPage.svelte`, which has it after the screen; `RosterMembers.svelte`, which passes on what there is to do after leaving, and takes the words and the level of its heading; `view/OneCampaign.svelte`, which renders the rows it is given; and `view/ListAndPane.svelte`, which says whether the pane has the focus.
- **The user's own campaigns are part of this section** and not of one after it, since the screen is wrong without them. `leaveCampaign` is `reader.leave`, which takes the campaign from what is open behind the screen at once, also when nothing can be read after that, and then what it is given (section 41g). What is read after a change is the list, the roster, and `reader`: by that an admin who added themselves or brought themselves back finds the campaign, and the screen goes when they are an admin no more.
- **The pane needs nothing to know of a sheet,** against what section 41f expected: a sheet is a modal dialog, so the browser gives the pane no focus under it. Tried in Chromium and WebKit, with the sheet open as the window crosses 840 px both ways.
- **What was done last** ("“Joost” is archived.") has no place in the drawing. On the roster's own screen it stands above the line about the roster, where it moves the rows as it comes. Here it stands in the band at the window's foot, above the line that a read failed, and no row moves (Proposal).
- **The guard against a double tap** is the one of the other screens, `stopSecondTaps`, unchanged, and with the members. Around the whole screen it broke what the list does: Back twice, and a row twice, are two steps there. So a second tap on a row of the list, on a phone, can land on what the campaign brings under it, as one on the menu's Roster can on that screen ([#874](https://github.com/pvliesdonk/whatshisname/issues/874)).
- **What is typed** is kept by the campaign's id, as on the roster's own screen, so a name that is typed on the one is there on the other.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 42 | The fake server of the tests moves a campaign between `campaigns` and `othersCampaigns` as the admin leaves or joins it, with its members in `othersMembers`. A campaign that is made goes to the one or the other by who its first member is |

### 41d. feat(client): rename any campaign as an admin

Branch `feat/735-rename-any`. Refs #735. Done: [#903](https://github.com/pvliesdonk/whatshisname/pull/903).

"Edit the name" and its sheet, which has the name alone: the number of the first session is never sent (section 20).

- **The files with changed logic:** `correct-any-name.svelte.ts`, new, a subclass of Campaign setup's `CorrectCampaignState`; that one, which takes a `NamedContent` in place of the whole campaign; `AnyCampaignChanges.svelte`, which was `AnyRosterMembers.svelte` and has the sheet and the pencil beside the members; `AllCampaignsPage.svelte`; and `view/CampaignSheet.svelte`, whose Save waits for a number that it does not show. `view/ScreenBar.svelte`, `view/ScreenFrame.svelte` and `view/ListAndPane.svelte` render a control that they are given. None shows anything right without the others.
- **What is typed is kept under the key of Campaign setup's correction,** so it is the same text on both. A number typed there has to be saved there, or thrown away with Cancel, before the name can be saved here, and the sheet says so (Proposal). The other ways were to send the name and leave the number, which every state between `UnsavedFields` and the sheet would have to know of, and to drop the number unasked.
- **What it starts from** is one read: for the admin's own campaign the name, the number and the position of their own read, so that Campaign setup goes on with a number; for any other the name and the position of the list, and no number. The name of one read with the position of another would overwrite, unseen, what someone else changed between the two. While all the admin's own campaigns are archived their numbers are not known here, and none of those can be renamed.
- **The pencil is there once the roster was read,** with the guard against a double tap, which needed nothing new. So while the roster cannot be read the name cannot be changed.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 42 | `view/ScreenBar.svelte` takes a `control` for its end. Nothing else here is for the sheet that makes a campaign: `NamedContent` is of one that is there |

### 41i. feat(client): bring any campaign back as an admin

Branch `feat/735-bring-any-back`. Refs #735. Done: [#904](https://github.com/pvliesdonk/whatshisname/pull/904).

Bring back in the line that says that a campaign is archived, the one thing an archived campaign offers here. Split off from section 41, since it is right by itself: in an archived campaign nothing else can be changed, so nothing has to wait for it. The rest of the archiving, with what does wait, is sections 41j and 41.

- **The files with changed logic:** `every-campaign.svelte.ts`, which shows a campaign as the server said it is until the next read; `AnyCampaignChanges.svelte`, which has an `ArchiveCampaign`; `AllCampaignsPage.svelte`; `view/OneCampaign.svelte` and `view/ArchivedLine.svelte`. Of `archive-campaign.svelte.ts` only a type changes, and `last-done.svelte.ts` can say that the campaign is in use again on a screen without its lists.
- **`based_on`** is the position of the list, which says that the campaign is archived, also for the admin's own campaign, whose own read has another position. What the server answers has a position of its own, which is for the archiving alone: the name is still the one of the read, and a correction of it goes on starting there.
- **The drawings** have no archived campaign for an admin. The line, its words and what is said after it are those of a campaign's own screens, and the last stands in the band at the foot, as what was done to a member does (Proposal).
- **Until the roster was read** the line has no button, as the other controls are not there.
- **Left as it is:** once the admin's last campaign is back and until their own campaigns were read, a name that is begun here is kept without the number of the first session, as one begun before they were part of the campaign (section 41d). Campaign setup then shows no number, and saves the name alone.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 42 | `showArchived` of `every-campaign.svelte.ts` shows what the server said of one campaign before the list was read again. Nothing shows one that is not in the list yet |

### 41j. refactor(client): let a roster wait for the archiving of its campaign

Branch `refactor/735-roster-waits`. Refs #735. Done: [#905](https://github.com/pvliesdonk/whatshisname/pull/905).

On Campaign setup each save waits for the archiving of the campaign, and the archiving for each save. A campaign's roster has no archiving on its screen, so its states do neither. This section gives them both, for section 41, and nothing changes for a user: no screen has a roster wait yet.

- **The files with changed logic:** `add-member.svelte.ts`, `correct-member.svelte.ts`, `RosterMembers.svelte` and `view/Roster.svelte`.
- **A save that is under way,** also one that outlasts its sheet: `AddMemberState` and `CorrectMemberState` have a `saving`, asked of the texts that are kept for the user, as `AddListState` and `CorrectListState` have it.
- **`RosterMembers.svelte`** says whether anything in it is being saved, the archiving of a member and the linking of a user included, and takes whether it has to wait. While it has, no sheet of it opens or saves and no member is archived or brought back, and `view/Roster.svelte` dims its buttons. "Add a member" is `aria-disabled` alone, as "Add a list" is.

### 41. feat(client): archive any campaign as an admin

Branch `feat/735-archive-any`. Refs #735. Done: [#906](https://github.com/pvliesdonk/whatshisname/pull/906).

"Archive this campaign" under the roster, over a line across and its words, as `AdminCampaign` and `TabletAdmin` draw it, with its question. No drawing has the question for an admin: it is Campaign setup's, whose words are true here too. "Everyone who is part of the campaign can still read it. Nothing in it can be changed, by anyone, until someone brings it back." says nothing of the admin.

- **Saving the name, changing a member and archiving wait for each other,** as on Campaign setup, also for a save that began on another screen.
- **After it** the admin stays, the list, the pane and the campaigns to choose from are right without a reload, and focus is on the screen or the pane. What is typed is kept and not sent.
- **When someone else did it meanwhile,** the question says what it says on Campaign setup.
- **The files with changed logic:** `AnyCampaignChanges.svelte`, which has the question, the button among the rows that it gives the screen, and the waiting, and `view/ArchiveCampaignButton.svelte`, new: the line, the words, the button and what is said under it, which were in `SetupPage.svelte`, and are the same on both screens.
- **"Edit the name" is dimmed** while the campaign is being archived, as the members' pencils beside it are. Campaign setup's pencil is `aria-disabled` alone, and stays so.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 42 | After "Make a campaign" the new campaign's screen has everything that changes it, and nothing of that is for the sheet that makes one. That sheet is the list's and not of one campaign, so it does not belong in `AnyCampaignChanges.svelte`, which is there only once a roster was read; it counts in `isCovered` of `AllCampaignsPage.svelte` beside that component's `isCovering()` |
| 42 | The guard against a double tap is in `AnyCampaignChanges.svelte`, so there is none while no campaign is open ([#874](https://github.com/pvliesdonk/whatshisname/issues/874)) |

### 42a. feat(client): send a campaign to make

Branch `feat/735-send-campaign`. Refs #735. Done: [#907](https://github.com/pvliesdonk/whatshisname/pull/907).

`makeCampaign` in `client.ts`, with its refusals, and what is typed of a campaign to make, `UnsavedCampaign`: the two names, the first member's user or username, the `request_id`, and what becomes of a try. No screen uses it yet.

- **Kept in the browser,** as everything typed and unsaved is: one value for each user, `whatshisname.campaign.<user>.new`, beside the campaigns and in none of them.
- **The first member is an `UnsavedMember`** inside it that is never saved by itself, so that a user or a username that only the browser kept is no more sent here than for a member to add.
- **The files with changed logic:** `client.ts`, `new-campaign.svelte.ts`, new, `kept-texts.svelte.ts` and `kept-campaigns.svelte.ts`.
- **`saved-before` can have `saved` null,** for an admin who made the earlier campaign for someone else. That is the ordinary case here, and says no more than that there is one, so it is no `saved-elsewhere`.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 42 | `toMake.ofUser(user)` of `KeptCampaigns` gives what that user typed. Take it once, as the sheet opens: it is a new one each time while nothing is typed |
| 42 | `KeptCampaigns.refresh` leaves it alone, since it runs when a campaign's screen was read. Call `toMake.refresh(user)` once a read says who is logged in: that ends `another-user` |
| 42 | `isReady` says whether Make is possible, and `save` does nothing before. It gives the campaign as it was made, whose `id` opens it once the list is read again |
| 42 | `problem` is a failure of any write, `not-an-admin`, `no-such-user` with the user, `saved-before` or `another-user`. `whyRefused` has words for `not-an-admin` since section 42b, "Only an admin may do this."; there are none yet for `no-such-user` and `saved-before`, which it does not take. `retries` says whether the next try is the same request. After `no-such-user` the names stay and the user is gone |
| 42 | `arrived` is null, not undefined, for a campaign that was made and whose name the server does not give. The list has it after a read. `mayHaveArrived` asks for that read before `discard()`, which forgets it |
| 42 | `serving()` of the tests makes campaigns, and `making-campaigns.ts` has an admin's notebook |

### 42b. feat(client): find any user of the notebook

Branch `feat/735-any-user`. Refs #735. Done: [#910](https://github.com/pvliesdonk/whatshisname/pull/910).

`UsersToLink` asks for the users of one campaign. For a campaign that is still to be made the list is that of `GET /api/admin/users`, which has every user, so an exact username needs no request of its own. No screen uses it yet.

- **One picker and one state:** `UsersToLink` and `UserToAdd` take `undefined` for the campaign, and then ask for every user. `UserPicker.svelte` does not change. With a campaign, as on the roster, nothing changes.
- **Who is in the list,** by the server's code: each user with a name or a `preferred_username` from their last login, whatever they are part of. Nobody in it is said to be in a campaign, so the picker offers everyone.
- **An exact username that is in the list** (Proposal) is that user's, and nobody can be waited for by it. Of several who have it all are offered, to be told apart by their names, since the list does not say who logged in last.
- **One that is not in it** can be waited for, from the same pause in typing on as elsewhere. It is compared as the server does, without capitals and the spaces around it, and accents count: for "zoë" the user `zoe` is offered, and so is waiting. Only a few rare letters differ: a dotless ı counts as an i here (`isSameUsername`, as before), so with a user `ismail` nobody can be waited for as `ısmail`. Who logged in with it after the list was read is linked at once by the server, which the line of a username to wait for says already.
- **A user without any name** cannot be chosen or found. Their username can be waited for, and their next login links them, as it does a user the notebook knew already.
- **Nothing is said of a username while the list was not read,** or its last read failed, unlike in a campaign, where the username is asked for apart. Try again reads the list, and then says it of what is typed by then.
- **`not-an-admin`** is a reason of its own, with words of its own (Proposal): "Only an admin may do this." The users who were read go at once, as every campaign does then.
- **A user whom the browser kept** is known by this list alone. When it does not have them, nobody is chosen any more; their username is not asked for.
- **The files with changed logic:** `client.ts`, `users-to-link.svelte.ts`, `user-to-add.svelte.ts` and `not-saved.ts`. `isSameUsername` moved from `link-member.svelte.ts` to `users-to-link.svelte.ts`.

What section 42 needs to know of it:

| Section | What it finds |
|---|---|
| 42 | `new UserToAdd(api, sheet)` with a `content` of `undefined` and, as `typed`, the `firstMember` of the open `UnsavedCampaign`, or `undefined` while the sheet is closed. Its `line` is for the user's line, and its `picking` for `UserPicker.svelte`, with `choose` and `wait`, as `RosterMembers.svelte` has them |
| 42 | The sheet calls `enter` and `leave`, `recognise` each time that `unknown` is another, and `show` while `unseen` is there and the page is visible. The effects that do this are in `RosterMembers.svelte` |
| 42 | Make waits for `isReady` of both the `UnsavedCampaign` and the `UserToAdd`: the second has the half second in which the names of a kept user can be seen |
| 42 | After `no-such-user` call `readAgain()`, as `AddMemberState` does. After `not-an-admin`, from this list too, have the campaigns read, which says who the user is, as `EveryCampaign` does: `UsersToLink` tells nobody but by its `failure` |
| 42 | The words of `line` are about a member to add: "… once the member is added" (`member_user_on_add`, `member_waits_on_add`), "The member can be added once …" (`member_user_unknown_about`), "… or add the member without a user" (`member_user_lost`) and "A name in the roster, until you link one." (`member_no_user_about`). The last two are not true of a first member, who needs a user or a username. The canvas has Change for who is chosen; section 42e has the line say so |
| 42 | `serving()` gives an admin every user, in `making-campaigns.ts` too: `usersToLink` and `otherUsers` together |

### 42c. feat(client): hold what the sheet that makes a campaign says and does

Branch `feat/735-make-sheet`. Refs #735. Done: [#911](https://github.com/pvliesdonk/whatshisname/pull/911).

`MakeCampaignState` in `make-campaign.svelte.ts`: whether the sheet is open and on what, whether Make is possible, why a try failed in the user's words, and what is read after each answer. With it the words of `UserToAdd` for a first member. No screen uses it yet.

What the sections above have for 42 is for 42c to 42. What 42a and 42b say there of `ofUser`, `refresh`, `isReady`, `problem`, `arrived`, `mayHaveArrived`, `readAgain` and the words of `line` is done here.

- **What is read after a try:** the campaigns, when one was made, when an earlier try turns out to have made one (`saved-before`), when the user is no admin any more, and when another tab changed, sent or threw away what was typed. The users, when the chosen one is not there. Nothing after no answer, as for a member to add: the next try tells.
- **After `another-user`** nothing is read here. `look()` ends it once a read finds the admin again.
- **The words** (Proposal), of the first member: "The first member needs a user, or a username to wait for.", "{user} is linked once the campaign is made.", "Once the campaign is made, whoever has the username “{username}” is linked, or else the first who logs in with it.", "The campaign can be made once it is known who that is." and "{user}, whom you chose earlier, cannot be found any more. Choose someone else."
- **The words** (Proposal), of a try: "{user} is no longer there. Choose someone else.", "An earlier try did arrive: there is a campaign “{name}” already. Make adds what you typed as one more." and, where the server gives no name, "An earlier try did arrive: that campaign is there already. Make adds what you typed as one more."
- **The files with changed logic:** `make-campaign.svelte.ts`, new, and `user-to-add.svelte.ts`.

What later sections need to know of it:

| Section | What it finds |
|---|---|
| 42 | `new MakeCampaignState(api, kept, { user, read, close })` is for one admin: `user` is their id, `read` reads every campaign and the admin's own, and `close` closes the sheet on the screen, if it is there. `open()` opens it, and `closed()` is for the sheet's `onclose`. `inSheet` is what the fields hold, and `user` the `UserToAdd` |
| 42 | `save()` gives the campaign that was made, and has asked for `close` and `read` by then. `discard()` is for Cancel, before the sheet closes |
| 42 | Call `look()` after each read that finds this admin logged in |
| 42 | `user.isNoAdmin` says that the list of users, or the question who was chosen earlier, was refused for it. Have the campaigns read then, which says who the user is |

### 42d. refactor(client): give a member's user lines of their own

Branch `refactor/735-user-lines`. Refs #735. Done: [#912](https://github.com/pvliesdonk/whatshisname/pull/912).

The heading User, who is chosen with the button beside it, and what is said under it leave `view/MemberSheet.svelte` for a component of their own, `view/UserLines.svelte`, which the sheet that makes a campaign uses too. With them go the focus that is saved when a button goes (the effects of Choose, Nobody, Try again, Unlink and Remove) and their styles. Nothing changes on the page.

- **The sheets are two:** `MemberSheet.svelte` was 470 lines and is about a member that is added or corrected. A second name field, a second heading and a line under them would be one more thing for it to choose between.
- **What stays in `MemberSheet.svelte`:** the name field, the question about unlinking and its answer, whether the sheet is held, and `takeFocusBack`, which asks the component for the focus.
- **The files with changed logic:** `view/MemberSheet.svelte` and `view/UserLines.svelte`, new.

What section 42 needs to know of it:

| Section | What it finds |
|---|---|
| 42 | `UserLines` takes `user`, a `UserLine`, and `waits`, whether nothing of it can be changed now. It does not look at `user.saving`, `user.waits` or `user.question`: the sheet does |
| 42 | `onpick` is for Choose, `onpicknobody` for Nobody and `onagain` for Try again. `onasktounlink` and `onremove` can be left out: a first member has neither Unlink nor Remove |
| 42 | `saidId` is an id that the sheet makes, for what is said under the line. The sheet's field for the member's name has it as `aria-describedby`, since that field has the focus as it is said |
| 42 | `focusName` gives that field the focus, where no button of the component is to have it. The sheet has two name fields, so it cannot take the first `input` in it, as `MemberSheet` does |
| 42 | `scrollIntoSight` is called with why a try failed as that comes in. `MemberSheet` scrolls it into sight, and then the field that someone types in, by `keepFieldInSight` of `SheetEntry` |
| 42 | `takeFocus()` of the component gives Choose the focus, or the name when Choose is not there: for once the picker has closed |
| 42 | Nobody stands beside the button while `user.canChooseNobody` holds, which it never does for a first member since section 42e. The button says Change while `user.canChange` holds, and Choose otherwise |
| 42 | It stands straight in the sheet, whose distances between its parts it counts on: what is said takes no room while it is empty |

### 42e. feat(client): show the sheet that makes a campaign

Branch `feat/735-make-campaign`. Refs #735. Done: [#913](https://github.com/pvliesdonk/whatshisname/pull/913).

The sheet that section 42's button opens, `view/MakeCampaignSheet.svelte`, on what 42c holds and with the lines of 42d: the two fields, "Its first member", the user with one button, and what the campaign starts with (`AdminMake`). No screen opens it yet.

- **The line of the user** says Change for who is chosen, and has no Nobody, for a first member alone: `canChange` of `UserLine`, which `UserToAdd` gives in place of `canChooseNobody`. The roster's sheets stay as they are. Where nobody is chosen yet the button says Choose (Proposal).
- **What the campaign starts with** is one sentence of the client's. A test in `tests/api/test_new_campaigns.py` has the server make a campaign and compares its lists and its next session with that sentence, so it fails when they part.
- **With large text on a narrow phone** the foot has two rows, and a browser's own scrolling leaves the second field partly under it. The fields scroll clear of it as they get the focus, as in the sheet of a list. The campaign's field is higher where its label takes a second line, as in `CampaignSheet.svelte`.
- **The words** (Proposal): "Change the user", what a screen reader says for Change. The others are the canvas's.
- **The files with changed logic:** `view/MakeCampaignSheet.svelte`, new, `view/UserLines.svelte` and `user-to-add.svelte.ts`.

What section 42 needs to know of it:

| Section | What it finds |
|---|---|
| 42 | The sheet takes `unsaved` (`inSheet` of `MakeCampaignState`), `user` (`user.line`), `ready` (`isReady`), `notSaved` (`whyNot`), `onpick` (`user.ask`), `onagain` (`user.recognise`), `onsave`, `oncancel` (`discard`) and `onclose` (`closed`) |
| 42 | `close()` closes it, and `takeFocusBack()` is for once the picker has closed |
| 42 | Nothing of it was held in a browser test yet: where the fields stand with text at 200 % at 320 px, that the focused one is clear of the foot, and that the label of two lines lies over no typed name, is for the quality floor there. By hand all were so in Chromium and WebKit |
| 42 | `look.md` has Making a campaign under All campaigns: it says that no screen opens the sheet yet |

### 42. feat(client): make a campaign

Branch `feat/735-make-button`. Closes #735.

"Make a campaign" on the list and in the empty notebook opens the sheet of section 42e, and the campaign that is made opens beside the list.

- **As drawn:** the button is tonal between the campaigns in use and "Archived", and filled under the text of the empty notebook. The line of the empty notebook that says to make one is there already. There is no drawing of the sheet on a tablet.
- **A component after the screen** has the sheet and the picker, outside the choice between the phone's and the tablet's layout, as `AnyCampaignChanges.svelte` is, so that crossing 840 px loses nothing. It tells `isCovered` of `AllCampaignsPage.svelte` whether it covers the page. Once it closes, focus goes to the button, or to the screen when that is not there.
- **The effects** are those of `RosterMembers.svelte`: `recognise` at another `unknown`, `show` while `unseen` is there and the page is visible, `user.leave()` when the component goes, and focus back in the sheet after the picker. A save that outlasts the screen has the campaigns read by the next one (`readUnseen`, as `seeThrough` does).
- **The new campaign opens** once the list that is read after it has its id, which names nothing before, and only when the admin is still at the address where they chose Make. If that read fails, the page says that the campaign was made.
- **Going there is the route's,** by a callback. `goto` to an address with `shown` adds a step, so `stepsAfter` in the route counts it, which it does now for a link and for Back alone, and the list behind it is one step back.
- **A second tap** on Make or Cancel, or on what opens the sheet, can land on what comes in its place. `stopSecondTaps` is the one guard for it ([#874](https://github.com/pvliesdonk/whatshisname/issues/874)): use it as it is, for taps in the sheet and the one that opens it, so that two taps on Back or on two rows stay two.
- **When the empty notebook's button goes** with the focus on it, as a read finds a campaign, the focus goes to the screen: `takeFocusAsLinesGo` in `AllCampaignsPage.svelte` has to know of it.
- **What says that it goes through the API only** changes with it, in the README, `look.md` and the other pages of `docs/design/`: search for "API only" and "through the API".
- **Tests that change with it:** `every-campaign.svelte.test.ts` lists the screen's buttons, `all-campaigns.spec.ts` pins where "Archived" stands, `openAt` of `tests/support/every-campaign.ts` never lets `goto` navigate, and `giveNoCampaign` of the browser tests answers every method on `/api/campaigns`.
- **Tests:** in the layout, in both browsers, and the quality floor for the button, the empty notebook, the sheet and the picker over it, at 320 px, with text at 200 % and in both colour schemes.

## The end of the roster file (#488)

### 43. feat!: start a notebook without a campaign

Branch `feat/488-no-first-campaign`. Refs #488.

`storage/temporary_roster.py`, `make_first_campaign`, both settings and what reads them go, with `scripts/developer_roster.toml` and what `compose.yaml`, the README, the storage and login pages and the threat model (T20) say of them. Nothing is built for a setting that is left over.

- **A developer's run and the browser tests** have an admin since section 40a, the user called `dev`, and make their campaign and its first member through the API, at the start of the run (Proposal), since every browser test shares one database.
- **`make image-check`** looks for a campaign's name in the backup: it looks for something else that the first start wrote.
- **The tests' own campaigns** come from section 17's function. If the tests alone pass the size limit, they move in a pull request before this one.

### 44. feat: say in the log how to name an admin

Branch `feat/488-say-no-admin`. Closes #488.

At each start with no campaign and no admin named, the log says so, with `WHATSHISNAME_ADMINS` to fill in. The README's installation steps follow: start, log in, copy the identifier, name it, restart, make the campaign.

## After the last stack

The final pull request to `main` lists `Closes` for all twelve issues, #635, #763 and #860, `main` is merged in, `make test-browser` runs on the branch, and the owner merges with a merge commit. The roadmap's entry for the milestone changes there.
