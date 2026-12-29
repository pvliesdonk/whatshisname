# The notebook's model of who may do what (#328)

Status: agent-authored, 27 December 2026, from the owner's answers in the conversation that researched it. The agent put 30 questions to the owner (Q1 to Q29, and Q1b) in five rounds, each with a recommended answer (the round comments on [#328](https://github.com/pvliesdonk/whatshisname/issues/328), whose Decisions section has every answer with its date). The owner's answers changed the agent's recommendation five times: on the DM, on what an admin sees, on who changes a roster, on where it is kept who is an admin, and on how a user is linked. The wording and everything below the level of the answers are the agent's. The owner approved this page on 27 December 2026 ("Approved.", the [verdict](https://github.com/pvliesdonk/whatshisname/issues/328#issuecomment-8126468052) on #328), with the ontology's wording for Admin and Member and the rule that an archived member does not count; decision [0020](../../decisions/0020-campaigns-apart-admin-above.md) records what was decided. Section 9 holds the eight questions raised while writing it, which the owner answered the same day, and section 10 lists what the agent filled in without asking.

On 29 December 2026 the owner replaced Q20, how a user is linked to a member, and the part of Q12 that asks for a login first ([#726, Verdict](https://github.com/pvliesdonk/whatshisname/issues/726#issuecomment-8193571608)); decision [0021](../../decisions/0021-users-found-by-name.md) records it. The lines below that rested on them say what holds now, and are marked (0021).

Nothing of it is built. Once a feature builds a part, that part is described in `docs/design/`.

Three marks say where a line comes from:

- **(Q*n*)**: the owner's answer to that question.
- **(follows)**: what two or more answers give together; the reasoning is the agent's.
- **(agent)**: filled in by the agent. The owner approved these with the page; a feature that builds one may still change it with the owner.

*Admin* is a term of the ontology since Q22. *DM* is the owner's word in these answers; in the ontology it stays a mark that a group may define (Q23).

It builds on these and repeats none of them:

- **The terms:** the [ontology](../../design/ontology.md).
- **What is built today:** [API](../../design/api.md), Who may read and change a campaign; decision [0019](../../decisions/0019-programs-and-permission.md).
- **The evidence:** three references, each read against its sources a second time: [what the published guidance asks](../../design/reference/access-control-guidance.md), [what the login service, FastAPI and Python libraries offer](../../design/reference/authorization-mechanisms.md), and [what the documentation of comparable applications says](../../design/reference/membership-in-comparable-apps.md).

## 1. The model in the owner's words

The owner, 27 December 2026:

> A campaign is a group of people playing together. They need to be separated, because people from on campaign have not per definition any reason to see an other campaign. That is more of a security separation.
>
> I see an admin role as a necessity for a campaign overarching management.
>
> Within the campaign, these are just people having a good time, tracking their own campaign. The DM role is a *spoiler* separation. Just like I cannot prevent a player from reading the dm guide or a prepublished adventure, I'm not going to bother here to *enforce* that. A spoiler warning is fine. *That* is what the dm role (or GM perhaps) is about. If a group cannot be trusted, then the gm should not rely on it.

So the server enforces one separation, between campaigns, and knows one function above the campaigns, the admin. Inside a campaign it enforces nothing between the people in it (follows).

## 2. Who

- **A user** is someone who has logged in (ontology). The notebook makes and changes no users: a user exists from their first login, and who may log in at all is the login service's (Q21).
- **A user is part of a campaign** when a member of that campaign is linked to them and is not archived (agent, as the check has it today; approved by name with the page). The owner: "A user is a member when part of a campaign." A member need not have a user, and a member without one can do nothing in the notebook: they are a name in the roster. A user has zero or more members, at most one in a campaign; a member has zero or one user (Q12).
- **An admin** is a user whom the operator has named in a setting of the notebook (Q16). Being an admin is something a user is in the notebook, and not something a member is in a campaign (Q7). The owner: "A user is an admin which means he can do administrative tasks over campaigns."
- **The DM** is a member, in one campaign (Q6). The server gives a DM nothing more than a member, and a member nothing less (Q8).

Outside the model, as today:

- **The operator** runs the server, has its data folder and its settings, and can read everything.
- **The login service** decides who may log in, and whoever it says logged in is that user.
- **A program** acts as a person, with what that person may do (decision 0019). So a program that acts for an admin is an admin (follows).

## 3. The rules

1. **Reading a campaign takes being part of it, as changing it does** (Q2). Today only a change asks. What an admin sees of a campaign they are not part of is rule 10.
2. **A user who is no admin sees nothing of a campaign they are not part of, not even that it exists** (Q13). The list of campaigns shows only their own. An address inside another campaign answers as an address that does not exist. A user who is part of no campaign sees an empty notebook and is told whom to ask.
3. **Inside a campaign everyone who is part of it is equal in what the group writes** (Q1b). Each reads everything, the campaign's whole history included, and may add, correct, delete, bring back and undo anything, whoever wrote it. Nothing is private to one member. The same goes for a campaign's setup: its lists, marks, coin kinds and the number of its first session (Q28).
4. **The server enforces nothing for a DM** (Q8). The model leaves room for something a DM adds early and shows the others later (Q1), as a spoiler warning: when one is built, it is something the screen shows, and the server gives every member what it warns about.
5. **Any member lets someone in** (Q17): adds a member, renames one, and links a user to one.
6. **Any member puts someone out** (Q18): archives a member, and unlinks a user from one. Someone put out cannot undo it; an admin can (Q18), and so can another member, by rule 5 and by bringing an archived member back (follows).
7. **A user is linked to a member by choosing them from a list, or by their exact `preferred_username`** (0021), at once when the notebook knows a user with that name. When it does not, the member waits with the name, and the first user who logs in with it is linked. The link is to the user, so a `preferred_username` that changes later changes nothing. Their subject at the login service is shown to nobody else. The notebook sends no invitation and keeps no codes: the owner wants no "invite/registration system inside the server".
8. **Making a campaign is the admin's** (Q19). Renaming it, archiving it and bringing it back are its members' as well.
9. **An admin does to any campaign's roster what a member does to their own** (Q7, Q17), and must add the first member of a new campaign, linked to a user, so that someone can go on from there.
10. **An admin sees every campaign, by its title, and its roster** (Q15), since those are what they manage, and whether it is archived (agent).
11. **An admin reads what a group writes only as part of the campaign** (Q15). They get there by adding themselves, which rule 9 allows and the campaign's history shows. No path lets an admin read without a member. The owner: "An admin can likely add himself to any campaign, which means nothing in any campaign can be secret anyway."
12. **A member is shown the users they share a campaign with and the users who are part of no campaign; an admin is shown every user** (0021). A member links anyone else by the exact `preferred_username`.
13. **Who is an admin is a setting of the notebook that lists them by their identifier at the login service** (Q16). It acts when the server starts. A group at the login service is not used; it can be added later without changing the model.

## 4. Who may do what, for the whole domain

The model covers every concept of the ontology, also what is not built yet (Q3). "Member" in the table means a user who is part of the campaign; "admin" means an admin who is not. An admin who is part of a campaign has both columns.

| What | A user who is not part of the campaign | Member | Admin |
|---|---|---|---|
| The list of campaigns | sees their own only (Q13) | sees their own | sees all (Q15) |
| A campaign: its title and whether it is archived | nothing (Q13) | reads; renames, archives, brings back (Q19) | reads (Q15); makes one; renames, archives, brings back (Q19) |
| Its roster and members | nothing | reads; adds, renames, links, unlinks, archives (Q17, Q18); brings back (follows) | the same, in any campaign (Q7) |
| Its setup: lists, marks, coin kinds, the number of its first session | nothing | reads; changes it (Q28) | nothing (Q15) |
| Its sessions, also correcting one and taking one back | nothing | reads and changes (Q1b) | nothing |
| Its entities, with summary, parent, list, done and deleted | nothing | reads and changes | nothing |
| Its journals, entries, mentions and pictures | nothing | reads and changes | nothing |
| Its purse, coin kinds and transactions | nothing | reads and changes | nothing |
| Its characters, and which member holds which mark, Present among them | nothing | reads and changes | nothing |
| Its history: every change and version; undoing and restoring | nothing | reads all of it; undoes and restores anything (Q1b) | nothing of what the group wrote |
| What is worked out from these: a timeline, search, titles that match | nothing | reads, within the campaign (agent) | nothing |
| An export of the campaign | nothing | makes one (agent: an export is a reading of everything) | nothing |
| Live updates of the campaign | nothing | receives them, until they are put out (agent) | nothing |
| Themselves (`/api/me`): the notebook's identifier, name, subject | their own (Q20) | their own | their own |
| A list of users | nothing | those they share a campaign with, those who are part of no campaign, and anyone else by the exact `preferred_username` (0021) | every user (0021) |
| The notebook's own history | nothing (Q25) | nothing (Q25) | reads; it has no address until something needs one (Q25) |
| Logging in and out, the version | as today | as today | as today |

Four things that the answers do not reach, and how they are filled:

- **An export** is one reading of everything in a campaign, so whoever reads the campaign may make one (agent).
- **Backup and restore** stay the operator's commands on the server, outside the model, as built.
- **Live updates** go to whoever may read the campaign, and a stream that is open ends when its user is put out (agent).
- **A member leaves** by rule 6: unlinking yourself, or archiving your own member, is putting someone out (follows).

## 5. How it is held

This section is the agent's, from the references, except the two lines that carry a question's mark (Q26, Q29); the features of the milestone decide the details.

- **One check, for every method.** `require_member` on the router of everything in a campaign asks today only when a request changes something. It asks for every request. Decision 0019's "checked in one place" stays as it is.
- **Refused unless allowed.** A route outside a campaign is named with its reason in the test that walks the routes, as `POST /api/logout` is today, and that test covers reads as well. OWASP asks that access is denied by default and that the rules are test input: one table of who may do what, tried by two users in two campaigns against every route (`access-control-guidance.md`, Where the check is enforced; Tests).
- **Not part of it, and not there, answer alike.** OWASP's sheet on several groups in one application chooses it: "Return 404 rather than 403 so the response does not reveal that the object exists in another tenant" (same page, 401, 403 and 404). The 403 `not-a-member` is then no longer answered: a user who is not part of a campaign gets the 404 for a change as for a read. What becomes of its type, which the description and the clients name today, the feature decides.
- **The admin's routes have a check of their own**: making a campaign, and reading or changing a campaign's title, archiving and roster from outside it.
- **A link is refused** when the user already has a member in that campaign. A name that no user has yet is not refused: the member waits with it (0021).
- **A refused request is logged**, which OWASP's standard asks at its second level (`access-control-guidance.md`, Logging what is refused).
- **It is asked at each request.** Who is part of a campaign is read from the database for every request, as built, so letting in and putting out act at the next request. A change that was already let through still arrives; it is in the history and any member can reverse it (Q26). Who is an admin is read when the server starts.
- **Two things cross campaigns today and stop doing so.** The list of campaigns gives every campaign. And the refusal `request-id-reused` shows the entity an earlier request of the same user made, in whatever campaign; it must not show one of a campaign the user has since been put out of ([API](../../design/api.md), Resources, already says so).
- **A change names a user, not a member.** So an admin can change a roster in a campaign they are not part of. The history has no member's name for such a change and says that an admin made it (Q29). That goes for a roster and for a campaign's title and archiving only: whatever an admin does to what the group writes, they do as a member.
- **The temporary roster file goes** with the roster's screen, as planned ([#488](https://github.com/pvliesdonk/whatshisname/issues/488)). Until then the operator fills the roster, which is what an admin does afterwards.

Of a user the notebook keeps the issuer and the subject, as today, and, since 0021, the claims `name` and `preferred_username`, which it refreshes at each login; and with a member who waits, the `preferred_username` they wait for. Until that is built, the name that the login service gives stays with each login session ([Storage](../../design/storage.md), Login sessions).

## 6. What a group can and cannot expect

For the threat model, when a feature builds this:

- **A group can expect** that users who are not part of its campaign read nothing of it and do not learn that it exists. One thing tells them that other groups are writing, and how much: a position counts the changes of the whole notebook (Q27).
- **It cannot expect that of an admin**, who can add themselves, nor of the operator, who has the data folder. Adding themselves is a change in the campaign's history that its members can see.
- **It cannot expect anything of its own members.** Every member reads everything, changes everything, lets people in and puts people out. One member can let in any user, or whoever first logs in with a name they typed (0021), without asking the others, and whoever is let in reads the campaign's whole history (follows, rules 3, 5 and 7). One member can put out all the others; an admin repairs that.
- **A spoiler warning is a courtesy and no protection.** A member who wants to read what it covers can, in the history, in an export and through the API. The owner: "If a group cannot be trusted, then the gm should not rely on it."

## 7. What the model leaves out, and why

- **No roles that an admin defines, and no rights per thing.** OWASP prefers models built on attributes or relations, and concedes that rules written in the application's own code "can suit a small application with a limited policy surface" (`access-control-guidance.md`, Which model OWASP prefers, and what it concedes). This model has two questions, "is this user part of this campaign" and "is this user an admin", so it stays in the application's own code. No library is added (`authorization-mechanisms.md` lists what was tried).
- **Nothing is taken from the login service but who logged in.** OpenID Connect defines no claim for groups; Authelia's `groups` is its own, and the notebook asks the login service only at the login, so a change there would act up to 30 days later (`authorization-mechanisms.md`; [Login](../../design/login.md), Its settings). Who is part of which campaign cannot live there at all: a member need not ever log in and has a name in the history. Scopes say what a program may do with a person's access and never who the person is; they are for the program login ([#278](https://github.com/pvliesdonk/whatshisname/issues/278)).
- **No first admin to claim.** The operator names the admins, so nobody becomes one by being first, which OWASP's testing guide warns of (`access-control-guidance.md`, The first administrator). No rule for a last admin is needed either.
- **No invitation.** Seven of the eleven applications read let someone pick from the users of the server, two send an invite link and two invite by email (`membership-in-comparable-apps.md`, Joining a space). The notebook sends no link and no email: a link has to be kept, guarded and ended. It lets a member pick from a list, or name someone who has not logged in yet (0021). That name gives nobody a login: who may log in stays the login service's.
- **The roleplaying tools join what is kept apart here.** In Kanka one Admin role of a campaign holds its secrets and its running; Foundry VTT keeps making a World apart from running one (same page, Roles in a space, the last administrator and ownership; Who creates or deletes a space).

## 8. Where this departs from earlier pages

Pages under `docs/design/` describe what is built, and change when a feature builds a part. The ontology governs words from the day a term is decided, so it has the new text since 27 December 2026 (Admin by Q22; Member by Q2, Q13, Q17, Q28 and Q29); its rows give what it said until then. The dated pages keep their text.

| Page | What it says today | What changes |
|---|---|---|
| Product spec, non-goals | "Roles or permissions. Every authenticated user can do everything." | There is an admin, and reading and changing take being part of a campaign |
| Product spec | "Content hidden from some users (DM secrets, per-player private notes). Everyone sees everything." | Stays, inside a campaign: nothing is hidden by the server. Between campaigns everything is |
| Product spec | "The DM has no special role: he can read and correct like anyone else." | The second half stays. The notebook may come to know who the DM is, for a warning |
| [Ontology](../../design/ontology.md), Member, until 27 December 2026 | "Every user reads every campaign, and writes in the ones they have a member in: being a member is the notebook's one permission"; "Reading needs none" | Rule 1, and the admin of rules 8 to 13 |
| Ontology, Member, until 27 December 2026 | "A user has a member in a campaign before their first write there, so that every write has a member's name." | Rule 9: an admin changes a roster where they have no member (Q29) |
| Ontology, Open, until 27 December 2026 | whether a user sees only their campaigns, who links a user to a member, who may make a campaign | Answered: rules 2, 5, 7 and 8 |
| [Threat model](../../design/threat-model.md), What users can and cannot expect, Intended | "a wrong edit or a delete can be seen and undone by anyone" | Reads as anyone who is part of the campaign (Q24) |
| [Threat model](../../design/threat-model.md), What users can and cannot expect | "protection from the notebook's other users" is not to be expected; every user reads every campaign and its history | Section 6 |
| [API](../../design/api.md), Resources and Who may change something in a campaign | "Every user who is logged in reads every campaign"; the check asks by the method; an archived member does not count | Section 5 |
| [Errors](../../design/errors.md), not-a-member | 403 for a change by a user without a member | Section 5: an address that is not there |
| [The look](../../design/look.md), Not in the roster | "You are not in this campaign's roster yet", and that they can read everything | Rules 2, 7 and 13: an empty notebook, whom to ask, and their `preferred_username`; their `sub` only while the notebook has no admin (0021) |
| `README.md` | "Everyone who logs in can read the notebook." | Rule 1 |
| [Roadmap](../../design/roadmap.md), Campaigns and their setup | the unknown "Whether a user sees only the campaigns they have a member in" | Answered here |
| Decision [0019](../../decisions/0019-programs-and-permission.md) | "Being a member is checked in one place"; "The model of who may do what stays postponed" | The first stays, and asks for reads too. The second is answered |
| [Storage](../../design/storage.md), the roster file | a member whose user has never logged in is left out | A member can be added with no user (rule 5), wait for one by name, or be linked later (rule 7) |

## 9. Questions raised while writing, and their answers

The owner answered all eight on 27 December 2026: "All agreed" (the questions as [Round 4](https://github.com/pvliesdonk/whatshisname/issues/328#issuecomment-8121401157) on #328, and the [answers as recorded](https://github.com/pvliesdonk/whatshisname/issues/328#issuecomment-8122900563) there). Each is given as it was put, with its recommendation, which is what was agreed.

- **Q22 - The term *admin*.** Proposed for the ontology, under The notebook and its users: "**Admin**: a user whom the operator has named to manage the notebook's campaigns and their rosters. Belongs to: the notebook, not a campaign. Avoid: administrator, operator (who runs the server and need not be a user), owner." No general word such as *role* is added: the ontology says an admin and a member, and keeps *role* as a word to avoid for a mark. Recommended: yes.
- **Q23 - The DM stays what the ontology has, until something uses it.** Today the ontology says a campaign that wants a DM defines a mark for it, and a mark is held by a member in one campaign, which is Q6. The feature that first shows a spoiler warning decides whether the notebook has to know that mark, as it knows Present, and whether it is called DM or GM. Recommended: yes.
- **Q24 - How Nothing is lost's acceptance is read.** Its frozen words are "Any edit or delete, by anyone, can be seen and reversed by anyone". With rules 1 and 6 that reads: by anyone who is part of the campaign; and a member who was put out is brought back by another member or an admin, not by themselves. The words stay as they are. Recommended: yes.
- **Q25 - The notebook's own history is read by an admin only, and gets no address until something needs one.** It holds each user's first login, with their issuer and subject, and nothing else today. Recommended: yes.
- **Q26 - Being put out acts at the next request, and a change that was already let through still arrives.** The check and the write are two database transactions today, which did no harm while nothing could put a member out. Such a change is in the history and any member can reverse it. OWASP's standard asks for one transaction only at its highest level (`access-control-guidance.md`, When a permission changes). Recommended: yes, accept it.
- **Q27 - A position goes on counting the changes of the whole notebook.** A member who decodes one learns that other groups are writing, and how much, not what or who ([API](../../design/api.md), Positions; decision [0018](../../decisions/0018-shape-of-a-change.md)). Recommended: yes, accept it; a count per campaign would change how every read and the history are numbered.
- **Q28 - A campaign's setup is its members', like what they write.** Any member adds, renames, reorders and archives a list, defines and archives a mark and a coin kind, and sets the number of the campaign's first session. Round 2 put this inside Q11, and the answer to Q11 spoke of the roster only, so it is not answered. Recommended: yes; it is "tracking their own campaign", and nothing in it decides who reads.
- **Q29 - An admin changes a roster in a campaign they are not part of, and that change has no member's name.** The ontology has, from the owner's answer of 19 December 2026: "A user has a member in a campaign before their first write there, so that every write has a member's name." An admin who adds the first member of a new campaign cannot have one there. The history then says that an admin made the change. Recommended: yes, for changes to a roster and to a campaign's title and archiving only; whatever an admin does to what the group writes, they do as a member.

## 10. What the agent filled in without asking

The owner approved these with the page; the first was named in the question.

- That "part of a campaign" needs a member that is not archived, as the check has it today.
- Three of the four things under the table in section 4: the export, backup and restore, and live updates.
- That an admin sees whether a campaign is archived, and that a search and a timeline stay inside one campaign.
- That an admin who is not part of a campaign gets, for what the group writes, the same answer as any other user.
- That a link is refused when the user already has a member in that campaign, and that refused requests are logged (section 5); the feature decides both.
- All of section 5 below the level of the rules, except its two lines marked Q26 and Q29, and the name of the setting, which the feature chooses.

## 11. What it means for the roadmap

This section is the agent's proposal; refining each milestone decides.

- **Who may do what** ([milestone 17](https://github.com/pvliesdonk/whatshisname/milestone/17), refinement issue [#615](https://github.com/pvliesdonk/whatshisname/issues/615)) was refined on 28 December 2026, and the owner's answers there replace what this line proposed until then: that it "builds the part that needs no screen of its own". It has a screen: the client cannot show a user who is part of no campaign anything today. Its four features, in their order: that screen ([#680](https://github.com/pvliesdonk/whatshisname/issues/680)); the check for reads, the list of campaigns and the two things that cross campaigns ([#681](https://github.com/pvliesdonk/whatshisname/issues/681)); the check of every route, with the table as its test input ([#682](https://github.com/pvliesdonk/whatshisname/issues/682)); and the admin from a setting ([#683](https://github.com/pvliesdonk/whatshisname/issues/683)), which waits for the refinement of Campaigns and their setup and is built directly under the first route that is the admin's. Each page of section 8 changes with the feature that builds what it describes.
- **Campaigns and their setup** ([#9](https://github.com/pvliesdonk/whatshisname/issues/9)) builds on rules 5 to 9: the roster's screen, linking a user, making a campaign, and with them the routes that are the admin's. Its unknown about who sees which campaign is answered. It was refined on 29 December 2026, and the owner's answers there go further than this page in five places: a change carries the name of the member its user had when it was made, where section 5 says that a change names a user and not a member; an archived campaign refuses every change but bringing it back; a route that only an admin has answers anyone else with a 403, while a campaign's roster, name and archiving are changed at the campaign's own addresses; a refused link says why; and a new notebook starts with no campaign. Its features: the roster ([#727](https://github.com/pvliesdonk/whatshisname/issues/727), [#733](https://github.com/pvliesdonk/whatshisname/issues/733)), the users to choose from ([#743](https://github.com/pvliesdonk/whatshisname/issues/743)), a member who waits for a user ([#745](https://github.com/pvliesdonk/whatshisname/issues/745)), a campaign's name, archiving and lists ([#728](https://github.com/pvliesdonk/whatshisname/issues/728), [#729](https://github.com/pvliesdonk/whatshisname/issues/729), [#734](https://github.com/pvliesdonk/whatshisname/issues/734)), making a campaign ([#730](https://github.com/pvliesdonk/whatshisname/issues/730)), an admin in any campaign ([#731](https://github.com/pvliesdonk/whatshisname/issues/731), [#735](https://github.com/pvliesdonk/whatshisname/issues/735)), choosing between campaigns ([#732](https://github.com/pvliesdonk/whatshisname/issues/732)), and the end of the roster file ([#488](https://github.com/pvliesdonk/whatshisname/issues/488)).
- **Nothing is lost** ([#4](https://github.com/pvliesdonk/whatshisname/issues/4)) builds on rule 3 and Q24: who reads the history and who undoes.
- **Live between devices** ([#5](https://github.com/pvliesdonk/whatshisname/issues/5)): a stream is of one campaign, for those who may read it, and ends for someone put out.
- **Finding it again** ([#6](https://github.com/pvliesdonk/whatshisname/issues/6)): a search never leaves the campaign (agent).
- **Taking it with you** ([#10](https://github.com/pvliesdonk/whatshisname/issues/10)): any member exports their campaign.
- **Pictures and The purse** need nothing of their own: both are inside a campaign.
