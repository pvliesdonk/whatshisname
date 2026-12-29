# 0021. A user is linked by choosing them from a list or by `preferred_username`, and a member can wait for one who has not logged in

- Status: Accepted
- Date: 29 December 2026
- Supersedes: in [0020](0020-campaigns-apart-admin-above.md), that a user is linked by the identifier they pass on, that nobody can be named before their first login (Q12), and that only an admin may be shown a list of users (Q20), both of [#328](https://github.com/pvliesdonk/whatshisname/issues/328). Everything else in 0020 stands.
- Decided by: the owner, in the conversation that designed the screens of Campaigns and their setup for [#726](https://github.com/pvliesdonk/whatshisname/issues/726), answering Q8, Q12, Q13 and Q14 of that conversation on 29 December 2026 ([#726, Verdict](https://github.com/pvliesdonk/whatshisname/issues/726#issuecomment-8193571608)); and, later that day, in the conversation about this record, what a typed name does; recorded by the agent

## Context

Decision 0020 had a user pass on their identifier at the login service, for a member to paste. The agent had recommended it, because it stores nothing and shows no group who else uses the notebook. With Authelia that identifier is a random UUID ([reference](../design/reference/authelia.md), Claims and the subject).

The owner, on seeing the screens: "The identifier route really doesn't work. If that were an email address or username that might be feasible, but for an app entry that is not good enough. Especially since it is a uuid for authelia." And: "There is a difference between what the user enters and what the database links underneath."

The login service gives the claims `name` and `preferred_username` in the scope `profile`, which the notebook asks for already. Authelia says that `preferred_username` has no guarantee of staying the same (same reference). The standard says the same of every login service: "other Claims such as email, phone_number, preferred_username, and name MUST NOT be used as unique identifiers for the End-User" ([OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html), section 5.7, as the owner quoted it on 29 December 2026). So `preferred_username` can find a user and cannot be the link.

The first draft of this record let a member link only someone who had logged in already. The owner corrected it: "For other users: we don't *know* the iss/sub. So we put a username as placeholder. The first user who logs in with that preferred username is automatically linked (until unlinked)". And of a typed name that belongs to a user the notebook knows, who is not in the member's list: "Then that is the user we intend to link to. Per definition."

The owner, asked the same day whether the ontology should define "username": "we did not want to *introduce* a username as unique identifier in this server", and "probably better use oidc terminology". So this record uses the claims' own names. On a screen, `preferred_username` has the label "username".

## Options considered

The summaries are the record writer's.

- **What a member enters** (Q8, Q12).
  - *The identifier that the user passes on*, as 0020 has it.
  - *An exact `preferred_username` only.* Nothing shows who else uses the notebook, and a member has to know how it is spelled.
  - *A choice from every user of the notebook.* The easiest, and it tells one group who is in another.
  - *A choice from the users whom the member may know of, with the exact `preferred_username` for anyone else.*
- **What happens with a name that no user has yet.**
  - *It is refused*, and the member asks that person to log in first. The first draft had this.
  - *The member waits for it*, and the first user who logs in with it is linked.
- **What the notebook keeps for it** (Q13).
  - *`name` and `preferred_username`.*
  - *An email address too*, which needs another scope and keeps more about people.
- **How the operator names an admin** (Q14).
  - *By `preferred_username`.* Where the login service lets people change their own, someone could take an admin's.
  - *By the identifier*, as built.

## Decision

- **A member links a user by choosing them from a list, or by typing their exact `preferred_username`** (Q8). When a user of the notebook has that name, they are linked at once, also when they are not in the list.
- **When no user has that name yet, the member waits with it.** The first user who logs in with that `preferred_username` is linked, and the name is no longer kept with the member. Any member can take the name away before that, and unlink the user after it.
- **The link is to the user, not to a name** (Q8). A `preferred_username` that changes later changes no link. The notebook has no username of its own.
- **A member's list has the users they share a campaign with and the users who are part of no campaign.** An admin's has every user (Q12).
- **The notebook keeps each user's `name` and `preferred_username`, and refreshes both at each login.** It asks for no email address and keeps none (Q13).
- **An admin is still named by their `sub`**, in the setting of 0020. The owner: "For now uuid is fine"; [#739](https://github.com/pvliesdonk/whatshisname/issues/739) is about a group at the login service instead (Q14).

## Consequences

The reasoning below is the record writer's.

- **Something about people is newly stored**, where 0020 said that nothing is. The features that build it, the users to choose from ([#743](https://github.com/pvliesdonk/whatshisname/issues/743)) and the member who waits ([#745](https://github.com/pvliesdonk/whatshisname/issues/745)), put it in the [threat model](../design/threat-model.md).
- **Someone whom the login service lets in can claim a waiting member**, by logging in with that name before the person it was meant for, and then reads the campaign. The owner accepts it: it takes someone who already has access, in a small group, and it "can immediately be unlinked by all the group members that personally know him".
- **A member can learn that a user exists**, by typing a name, and sees the names of users who are part of no campaign yet. This breaks no promise: what a group can expect is that others read nothing of its campaign and do not learn that it exists ([model page](../superpowers/specs/2026-12-27-who-may-do-what.md), section 6). The owner: there need not be "ironclad privacy protection between them", which "does not work with the (small) scale the server is intended to be used at".
- **A user who logged in before this is built has no name stored** until their next login.
- **Revisit** if a notebook's users should not know of each other at all, or if a login service gives no `preferred_username`.
