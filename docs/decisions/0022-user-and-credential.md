# 0022. A user has a credential, and is not the credential

- Status: Accepted
- Date: 29 December 2026
- Refines: [0005](0005-own-login.md) and [0019](0019-programs-and-permission.md), by which the issuer and subject identify a user; a login, and later a program, still finds them that way
- Decided by: the owner, in the conversation about how a user is linked to a member (decision [0021](0021-users-found-by-name.md)), on 29 December 2026; recorded by the agent

## Context

The ontology said that two logins are the same user when they have the same issuer and subject at the login service, and the domain model that "a user is the login". The database says something else: a user has an identifier of the notebook's own, which their members and changes point to, and the issuer and the subject are two facts about them ([Storage](../design/storage.md), The tables of the history).

The two agree until the issuer or the subject changes. They change when the operator moves to another login service, and when Authelia loses its database without an export ([reference](../design/reference/authelia.md), Claims and the subject). By the ontology's words everyone is then someone else.

The owner: "The other thing if the difference between a user and his credential, which you are currently conflating. If I switch oidc provider I have all new credentials."

## Options considered

The summaries are the record writer's.

- **A user is the issuer and subject, literally.** Simple and consistent, but a move to another login service makes everyone a new user, and their members and what they wrote stay with the old ones.
- **A user has a credential.** The user stays who they are when it is replaced. Something has to say whose the new one is.

## Decision

- **A user is someone who has logged in to the notebook, as before, and has an identifier of the notebook's own.** Members and changes point to the user.
- **A credential is how a login service identifies a user**: the claims `iss` and `sub` of OpenID Connect. A login finds the user by it.
- **A user whose credential is replaced is the same user**, with the same members and the same history.
- **`name` and `preferred_username` are neither**: they describe a user, as of their last login (0021).

## Consequences

The reasoning below is the record writer's.

- **The tables stay as they are.** They hold one credential for each user, and a change of it can be recorded.
- **Nothing replaces a credential yet.** Until [#746](https://github.com/pvliesdonk/whatshisname/issues/746) is built, a login with an unknown credential makes a new user, so moving to another login service still does what the first option says. How the notebook learns whose a new credential is, and whether a user can have several, are open there.
- **An admin is named by their credential**, in a setting (0020), so the setting changes with the login service.
- **The code's word for a credential is `Identity`** (`whatshisname.storage.users`). It changes with #746, or earlier when that file is worked on.
