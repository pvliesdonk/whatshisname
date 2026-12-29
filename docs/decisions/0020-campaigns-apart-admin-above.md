# 0020. Campaigns are kept apart, an admin stands above them, and nothing is enforced inside a campaign

- Status: Accepted; how a user is linked to a member (Q12, Q20) is superseded by [0021](0021-users-found-by-name.md)
- Date: 27 December 2026
- Decided by: the owner, in the conversation that researched issue [#328](https://github.com/pvliesdonk/whatshisname/issues/328): answering its questions in five rounds on 27 December 2026 (the issue's Decisions section has the answers with the owner's words); then approving the model page the same day ("Approved.", [verdict](https://github.com/pvliesdonk/whatshisname/issues/328#issuecomment-8126468052)); recorded by the agent

## Context

Since 20 December 2026 the notebook has had one permission: a change in a campaign needs a member there ([flow page](../superpowers/specs/2026-12-20-capture-flow.md), section 8). Decision [0019](0019-programs-and-permission.md) has it checked in one place. Reading asks nothing, so every user reads every campaign of every group. A "further authX model" was postponed (the owner on [#327](https://github.com/pvliesdonk/whatshisname/pull/327)) until the owner named it a direct block while Nothing is lost was refined.

The owner's own summary of the model, 27 December 2026: "A campaign is a group of people playing together. They need to be separated, because people from on campaign have not per definition any reason to see an other campaign. That is more of a security separation. I see an admin role as a necessity for a campaign overarching management. Within the campaign, these are just people having a good time, tracking their own campaign. The DM role is a *spoiler* separation. Just like I cannot prevent a player from reading the dm guide or a prepublished adventure, I'm not going to bother here to *enforce* that."

The evidence is in three references, read on 27 December 2026: [what the published guidance asks](../design/reference/access-control-guidance.md), [what the login service, FastAPI and Python libraries offer](../design/reference/authorization-mechanisms.md), and [what comparable applications document](../design/reference/membership-in-comparable-apps.md). The [model page](../superpowers/specs/2026-12-27-who-may-do-what.md) holds the rules and, for every concept of the ontology, who may read and change it.

## Options considered

The summaries below are the record writer's, from the model page, the round comments on #328 and the references.

- **What the server keeps apart** (Q1, Q1b, Q2, Q8).
  - *Campaigns only.* Inside one, everyone who is part of it reads and changes everything.
  - *Also members inside a campaign*, with what a DM hides from the players enforced. The owner: "I'm not going to bother here to *enforce* that. A spoiler warning is fine."
  - *Nothing for reading*, as built: every user reads every campaign, and only a change asks for a member.
- **What a user sees of a campaign they are not part of** (Q13).
  - *Nothing, not even that it exists*, which OWASP's sheet on several groups in one application chooses.
  - *That it exists, and a refusal.*
- **Who manages across campaigns** (Q1, Q7).
  - *Nobody in the notebook*, as built: the operator fills the roster from a file.
  - *The DM of each campaign.* The owner: "DM role should not be conflated with an 'admin' type of role."
  - *An admin*, above the campaigns.
- **What an admin reads of a campaign** (Q9, Q15).
  - *Everything, through a path of their own.*
  - *What a group writes only as part of the campaign, which an admin can make themselves*, and which the campaign's history shows. The agent recommended it as keeping the separation whole for the admin too. The owner put it differently: "an admin is admin of the whole instance and *can* see everything. That does not mean special effort must be taken for an admin to see, but also no additional effort to hide things for an admin." So an admin reads a campaign by adding themselves, and that is no protection from an admin.
- **Where it is kept who is an admin** (Q10, Q16).
  - *A group at the login service.* OpenID Connect defines no claim for groups, and the notebook asks the login service only at the login, so someone taken out of the group stays an admin until their login session ends.
  - *A setting of the notebook*, which the operator writes.
- **How someone gets into a campaign** (Q11, Q12, Q17, Q20).
  - *An invitation or a registration in the server.* The owner: "I do not want the complexity of an invite/registration system inside the server."
  - *Picking from a list of the notebook's users*, which shows every member every user.
  - *A link by the identifier that the user passes on.*
- **Who changes a roster** (Q11, Q17, Q18).
  - *Only an admin.* The agent proposed it; the owner: "members can add other members to their own campaign. That means an admin must add the first member only."
  - *Any member of the campaign, and an admin in any campaign.*

## Decision

Each line is the owner's answer to the questions named, as #328's Decisions section has them; that an archived member does not count, the owner approved with the model page.

- **Reading a campaign takes being part of it, as changing it does** (Q2). A user is part of a campaign when a member there, not archived, is linked to them.
- **A user who is no admin sees nothing of a campaign they are not part of**, not even that it exists (Q13).
- **Inside a campaign the server enforces nothing between those who are part of it.** Each reads everything, its whole history included, and may change everything: what the group writes, the roster and the campaign's setup, and its title and archiving. Nothing is private to one member (Q1b, Q17 to Q19, Q28).
- **The server enforces nothing for a DM.** A spoiler warning, when one is built, is something the screen shows; the server gives every member what it warns about (Q1, Q8).
- **An admin is a user whom the operator has named**, in a setting of the notebook, by their identifier at the login service. It is something a user is in the notebook, not something a member is in a campaign, and it is not the DM (Q1, Q7, Q16).
- **An admin makes a campaign and adds its first member**, and may change any campaign's roster, title and archiving. Such a change may have no member's name; the history says that an admin made it (Q7, Q17, Q19, Q29). An admin sees every campaign by its title, and its roster (Q15).
- **An admin reads what a group writes only as part of that campaign.** They get there by adding themselves. Nothing in a campaign is secret from an admin, and nothing is built to hide it or to show it (Q15, and the owner's answer on what an admin sees).
- **A user is linked to a member by the identifier that user passes on**, once they have logged in. The notebook makes and changes no users, sends no invitation, and takes nothing from the login service but who logged in (Q12, Q16, Q20, Q21). Only an admin may be shown a list of users, and none is built now (Q20).
- **The notebook's own history is read by an admin only**, and has no address until something needs one (Q25).
- **Two things are accepted as they are**: a change that was already let through still arrives after its user is put out (Q26), and a position goes on counting the changes of the whole notebook, so a member can learn that other groups are writing, and how much (Q27).

## Consequences

The reasoning below is the record writer's.

- **Every read of a campaign gets the check** that only changes have today. Decision 0019's one place stays; its consequence that the model stays postponed is answered by this record, and nothing it decided is reversed.
- **The product spec's non-goals no longer hold as written**: "Roles or permissions. Every authenticated user can do everything." There is an admin, and reading takes being part of a campaign. "Everyone sees everything" holds inside a campaign.
- **A group can expect to be kept from other users, and not from an admin, the operator or its own members.** One member can put out all the others; an admin repairs that. The threat model says so when a feature builds it.
- **Changing who is an admin needs the operator**, who copies an identifier into a setting and restarts the server. A group at the login service can be added later without changing the model.
- **Nothing new is stored.** The notebook keeps a user's issuer and subject, as today.
- **Nothing of this is built.** The model page, section 11, proposes that [Who may do what](https://github.com/pvliesdonk/whatshisname/milestone/17) builds the check and the admin, and [Campaigns and their setup](https://github.com/pvliesdonk/whatshisname/milestone/9) the roster's screen, the linking and the making of a campaign; refining each milestone decides.
- **Revisit** if a group needs something kept from its own members by the server, which would be a second kind of separation inside a campaign; or if an operator wants the login service to say who is an admin.
