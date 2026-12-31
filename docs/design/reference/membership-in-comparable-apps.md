---
type: Reference
title: "Who may do what in comparable applications for small groups: the first administrator, joining a space, roles and what an outsider sees"
description: What the documentation of eleven applications for small groups says about how the first administrator comes to exist, how a person joins a shared space, which roles exist there, and what people outside it see.
subject_version: "Kanka docs at commit 2cac259 and interface strings on branch develop (fdb4a9a); Foundry VTT 13.350; LegendKeeper help of October 2026 and changelog 0.19.0.1; Vikunja 2.9.1 (website commit e30b245); Mealie 3.33.0; Outline guide as published (1.14.1 current); BookStack 26.12.1 (website commit 508bf14); Immich 4.0.1; Forgejo docs branch next (db11c0c, 17.0.5 current); Nextcloud admin manual branch master (7f23b6a); Paperless-ngx 3.6.3"
valid_for: "the documentation of each product as read on 2026-12-27; products change without notice"
generated:
  by: process:researching-references
  at: 2026-12-27T09:17:00+01:00
verified:
  - by: process:researching-references
    at: 2026-12-27T10:03:00+01:00
stale_after: 2027-06-27T00:00:00+00:00
status: stable
sources:
  - id: kanka-docs
    title: "Kanka user documentation at commit 2cac259; the page is named after each marker"
    resource: https://github.com/owlchester/kanka-docs/tree/2cac259/docs
    accessed: 2026-12-27
  - id: kanka-strings
    title: "Kanka source, English interface strings for campaigns, branch develop at fdb4a9a"
    resource: https://github.com/owlchester/kanka/blob/fdb4a9a/lang/en/campaigns.php
    accessed: 2026-12-27
  - id: foundry-users
    title: "Foundry VTT knowledge base, Users and Permissions (version 13.350)"
    resource: https://foundryvtt.com/article/users/
    accessed: 2026-12-27
  - id: foundry-role-image
    title: "Screenshot on that page, The default role permissions for all roles, read by eye"
    resource: https://r2.foundryvtt.com/website-uploads-public/screen/user_681/role-permission-defaults-2025-07-25.webp
    accessed: 2026-12-27
  - id: foundry-worlds
    title: "Foundry VTT knowledge base, Game Worlds"
    resource: https://foundryvtt.com/article/game-worlds/
    accessed: 2026-12-27
  - id: foundry-admin-password
    title: "Foundry VTT knowledge base, How to Reset Your Administrator Password"
    resource: https://foundryvtt.com/article/reset-admin-password/
    accessed: 2026-12-27
  - id: legendkeeper-help
    title: "LegendKeeper help, Sharing and settings and the how-to pages it lists (October 2026)"
    resource: https://www.legendkeeper.com/help/sharing-and-settings/
    accessed: 2026-12-27
  - id: legendkeeper-changelog
    title: "LegendKeeper 0.19.0.1 changelog"
    resource: https://www.legendkeeper.com/changelog/legendkeeper-0-19-0-1/
    accessed: 2026-12-27
  - id: vikunja-site
    title: "Vikunja documentation and help at website commit e30b245; the page is named after each marker"
    resource: https://github.com/go-vikunja/website/tree/e30b245/src/content
    accessed: 2026-12-27
  - id: mealie-docs
    title: "Mealie 3.33.0 documentation, getting-started"
    resource: https://github.com/mealie-recipes/mealie/tree/v3.33.0/docs/docs/documentation/getting-started
    accessed: 2026-12-27
  - id: outline-guide
    title: "Outline guide; the page is named after each marker"
    resource: https://docs.getoutline.com/s/guide
    accessed: 2026-12-27
  - id: bookstack-docs
    title: "BookStack documentation at website commit 508bf14; user/roles-and-permissions read on bookstackapp.com"
    resource: https://codeberg.org/bookstack/website/src/commit/508bf14/content/docs
    accessed: 2026-12-27
  - id: immich-docs
    title: "Immich 4.0.1 documentation"
    resource: https://github.com/immich-app/immich/tree/v4.0.1/docs/docs
    accessed: 2026-12-27
  - id: forgejo-docs
    title: "Forgejo documentation, branch next at commit db11c0c"
    resource: https://codeberg.org/forgejo/docs/src/commit/db11c0c/docs
    accessed: 2026-12-27
  - id: forgejo-strings
    title: "Forgejo source, English interface strings, branch forgejo at 4fa5a3f; the string cited is also in release 17.0.5"
    resource: https://codeberg.org/forgejo/forgejo/src/commit/4fa5a3f/options/locale/locale_en-US.ini
    accessed: 2026-12-27
  - id: nextcloud-manual
    title: "Nextcloud administration manual, branch master at commit 7f23b6a"
    resource: https://github.com/nextcloud/documentation/tree/7f23b6a/admin_manual
    accessed: 2026-12-27
  - id: paperless-docs
    title: "Paperless-ngx 3.6.3 documentation"
    resource: https://github.com/paperless-ngx/paperless-ngx/tree/v3.6.3/docs
    accessed: 2026-12-27
---

# Who may do what in comparable applications for small groups: the first administrator, joining a space, roles and what an outsider sees

What the documentation of eleven applications says about who may do what in a
shared space: two tools for tabletop roleplaying with real documentation
(Kanka, Foundry VTT), one with thin help pages (LegendKeeper), and eight
self-hosted applications for groups. It records what the pages state and
judges none of it.

## Scope

- Covers: the first administrator, server-wide administrators, joining, a member before a first login, roles and ownership, what an outsider sees, the list of users, making and deleting a space, deleting and history, and when a change takes effect.
- Does not cover: what the published guidance asks ([models of who may do what](access-control-guidance.md)), how a check is enforced in code ([what the login service, FastAPI and Python libraries offer](authorization-mechanisms.md)), the login itself ([Authelia](authelia.md)), or what any product does where its pages are silent.
- Depended on by: the model of who may do what that research issue [#328](https://github.com/pvliesdonk/whatshisname/issues/328) decides; no code depends on it yet.

A "space" is the unit a group works in: a campaign in Kanka, a World in
Foundry VTT, a project in LegendKeeper and Vikunja, a group in Mealie and
Nextcloud, a collection in Outline, a shared album in Immich, a repository in
Forgejo. BookStack and Paperless-ngx have
none: BookStack gives rights by server-wide roles, Paperless-ngx by an owner
and grants on each object. A count that names either of them counts what its
pages say of those roles, groups and objects. Every count below counts what the pages state, not
what the products do, and names the products whose pages are silent. A
count's markers cite the products that have no claim of their own after it, a file by
its name alone where that is unique in the source.

These limit how far a claim can be trusted. Kanka's interface strings are
from its `develop` branch and Forgejo's documentation from branch `next`,
so either may describe something not yet released. Foundry's table of default
permissions is a screenshot, read by eye. Vikunja's instance admin and audit
log need a paid Vikunja Pro licence, Outline's group sync a paid plan. Of
Nextcloud's manual only a part was read.

## Claims

### The first administrator

- Nine of the eleven say how (not Kanka for its own server, not LegendKeeper): the first to register or open the application in 4 (Outline, Immich, Forgejo, Paperless-ngx), a ready-made account in 3 (Mealie, BookStack, Foundry VTT), a question of the installer in 3 (Nextcloud, Forgejo, BookStack), a command on the server in 7 (Vikunja, Mealie, BookStack, Immich, Forgejo, Nextcloud, Paperless-ngx), a claim or group from the login service in 5 (Mealie, Immich, Forgejo, BookStack, Paperless-ngx), an environment variable in 1 (Paperless-ngx). [source: outline-guide] (Users & roles, Admin) [source: immich-docs] (_register-admin.md; oauth.md; server-commands.md) [source: forgejo-strings] (`admin_setting.description`) [source: forgejo-docs] (admin/installation/binary.md; command-line.md) [source: paperless-docs] (setup.md; usage.md, Superusers; configuration.md) [source: mealie-docs] (installation-checklist.md; faq.md; oidc-v2.md) [source: bookstack-docs] (installation.md; commands.md; oidc-auth.md) [source: nextcloud-manual] (installation_wizard.rst; command_line_installation.rst) [source: vikunja-site] (pro.mdx)
- Foundry VTT: "By default all newly created worlds begin with a single Gamemaster user account without a password." [source: foundry-worlds] (Launching Worlds)
- Foundry VTT's server has an optional Administrator password, reset by deleting `Config/admin.txt`. [source: foundry-admin-password] (Resetting Your Administrator Password)
- Kanka: "each campaign is created with an Admin role, a Players role, and a Public role"; the page does not say that the creator is put in the Admin role. [source: kanka-docs] (permissions.md, Campaign Permissions)

### Server-wide administrators and spaces they are not in

- Six of the eleven say anything (not Kanka, LegendKeeper, Mealie, Immich, Forgejo): the administrator reaches everything in 3 (Vikunja, BookStack, Paperless-ngx), has a way in without that being said in 2 (Outline, Foundry VTT), and Nextcloud says it only of server-side encryption, where that is switched on: with the default master key "Admins can decrypt any user’s files", with user keys they "cannot (readily)". [source: vikunja-site] (pro.mdx, What Admins Can Do) [source: bookstack-docs] (roles-and-permissions.md) [source: paperless-docs] (usage.md, Superusers) [source: nextcloud-manual] (encryption_configuration.rst)
- Outline's table gives a "Workspace Admin" the rights "Edit collection details" and "Edit collection permissions" on a collection, and leaves its cells for viewing, editing and creating documents empty. [source: outline-guide] (Collections, Permissions)
- Foundry VTT: "There are no global, cross-world, user accounts"; from the Setup screen a World can "have all of the user passwords reset, including any gamemaster level users". [source: foundry-users] (User Management) [source: foundry-worlds] (Editing Worlds)

### Joining a space

- All eleven say how: someone picks an existing user of the server, with no acceptance step described, in 7 (Vikunja, Outline, Immich, Forgejo; an administrator in BookStack, Nextcloud, Paperless-ngx); an invite link in 2 (Kanka, Mealie); an invitation by email in 2 (LegendKeeper, Mealie); a claim of the login service in 5 (Vikunja, BookStack, Forgejo, Paperless-ngx, Outline); an application in 1 (Kanka); users made by hand in 1 (Foundry VTT). [source: vikunja-site] (sharing-and-teams.mdx; openid.mdx) [source: outline-guide] (Collections, Users; Group sync) [source: immich-docs] (sharing.md) [source: forgejo-docs] (repo-permissions.md; command-line.md, `--group-team-map`) [source: bookstack-docs] (roles-and-permissions.md; oidc-auth.md) [source: nextcloud-manual] (user_configuration.rst) [source: paperless-docs] (usage.md, Users and Groups; configuration.md) [source: mealie-docs] (permissions-and-public-access.md; faq.md) [source: legendkeeper-help] (How to invite players to a LegendKeeper project)
- Kanka: "To invite members, you need an **invite link**", with an expiry and a role: "For security purposes, it isn't possible to set this as the admin role". [source: kanka-docs] (members.md, Inviting members)
- In Kanka the right to invite can be given to a role: "Allow inviting new members to the campaign." [source: kanka-strings] (`roles.permissions.helpers.members`)
- A public Kanka campaign can take applications; on approval, with a role the admin picks, "The applicant is immediately added to the campaign as a member". [source: kanka-docs] (open.md, Approving an Application)
- Foundry VTT's User Management screen is where to "add new users, remove existing users, change passwords, and change roles"; the page describes no invitation and no registration. [source: foundry-users] (User Management)

### A member before a first login

- Seven of the eleven say anything (not Kanka, LegendKeeper, Outline, Paperless-ngx): a member with no person behind it yet in 1 (Foundry VTT), an account made beforehand and matched by a claim in 2 (Mealie, BookStack), one linked by its user in 3 (Vikunja, Forgejo, and Immich in one line on an address "for manually linking OAuth"), one activated by a mailed link in 1 (Nextcloud). [source: forgejo-docs] (config-cheat-sheet.md, `ACCOUNT_LINKING`) [source: immich-docs] (oauth.md) [source: nextcloud-manual] (user_configuration.rst, Creating a new account)
- Foundry VTT's User Management screen makes "a generic user in a new slot named "Player" plus a number", and "New users do not start with a password". [source: foundry-users] (Configuration Elements)
- A person takes such a user on the World's join page: "Users can select the user account they want to log in with, which may require a password". [source: foundry-worlds] (Launching Worlds)
- Vikunja has no such member: "you cannot assign a user to a task or team until they have logged in at least once"; a local account made beforehand stays separate until its user links it or a deprecated fallback matches it. [source: vikunja-site] (openid.mdx, Users must log in before they can be assigned to tasks)
- Mealie: "Signing in with OAuth will automatically find your account in Mealie and link to it", by the `email` claim by default, and unless that check is switched off only when `email_verified` is true. [source: mealie-docs] (oidc-v2.md, Account Linking; Email Verification)
- BookStack links by the `sub` claim to an "External Authentication ID" that an admin fills in, and "will not link OIDC user accounts to existing BookStack users, where the email address is matching". [source: bookstack-docs] (oidc-auth.md, Switching to OIDC with Existing Users)

### Roles in a space, the last administrator and ownership

- All eleven name roles or rights: a short ladder of named levels in 7 (Vikunja, Outline, Forgejo, Immich, Nextcloud, LegendKeeper, and Foundry VTT, where what each level may do can be changed), roles the administrator defines in 2 (Kanka, BookStack), separate rights per user in 1 (Mealie), rights on a single item beside the role in 5 (Kanka, Foundry VTT, BookStack, Outline, Paperless-ngx), a marker that keeps an item to the administrators in 3 (Kanka, LegendKeeper, Foundry VTT). [source: vikunja-site] (help/permissions.mdx) [source: outline-guide] (Collections, Permissions; Sharing) [source: forgejo-docs] (repo-permissions.md) [source: immich-docs] (sharing.md) [source: nextcloud-manual] (user_configuration.rst) [source: bookstack-docs] (roles-and-permissions.md) [source: mealie-docs] (permissions-and-public-access.md) [source: paperless-docs] (usage.md, Permissions) [source: kanka-docs] (permissions.md)
- An owner of a space is named in 4 (Vikunja, Forgejo, Outline, LegendKeeper), an owner of a single item in 4 (Paperless-ngx, BookStack, Foundry VTT, Outline); a rule for the last administrator is stated in 3 (Kanka; for the server's, Vikunja, and Paperless-ngx, where a claim takes superuser away "with no exemption for the last remaining admin"). [source: vikunja-site] (pro.mdx) [source: forgejo-docs] (repo-permissions.md) [source: outline-guide] (Owners) [source: paperless-docs] (usage.md; configuration.md) [source: bookstack-docs] (roles-and-permissions.md)
- Kanka's Admin role covers "changing the campaign, adding or removing members, creating, updating or deleting any entry, and most dangerously deleting the campaign". [source: kanka-docs] (permissions.md, The Admin Role)
- Kanka's Player role "has no permissions" by default; a campaign can add roles ("New role"), each with view, create, edit and delete per category. [source: kanka-docs] (permissions.md, The Player Role) [source: kanka-strings] (`roles.create.title`, `roles.permissions.helpers`)
- Kanka has no single owner: "admins cannot remove other members from the admin role. Members have to remove themselves", except within 15 minutes of adding them. [source: kanka-docs] (removing-admins.md)
- Kanka: "You cannot leave a campaign if you are it's only admin, as this would leave the campaign widowed." [source: kanka-docs] (leaving.md)
- Foundry VTT has four roles besides "None" (blocked): Player, Trusted, Assistant and Game Master, who has "administrative control over this specific World". [source: foundry-users] (User Roles)
- By default creating Actors and Items is ticked for Assistant Gamemaster and Gamemaster only, and "some actions cannot be disabled for Game Master users". [source: foundry-role-image] (read by eye)
- Each Foundry document has an ownership level per user: None, Limited, Observer (view "as if they were owner") or Owner; documents "are only visible and editable by gamemaster accounts" until that is set. [source: foundry-users] (Ownership Configuration)
- LegendKeeper names owners, admins and members without listing rights: "Hidden pages are visible only to admins." [source: legendkeeper-help] (How to hide pages from players in LegendKeeper) [source: legendkeeper-changelog] (Permissions & visibility)

### What an outsider sees

- Seven of the eleven say what an outsider sees of a closed space (not Vikunja for projects, Immich or BookStack; Nextcloud was not read for it): nothing, stated in 3 (Mealie, Outline, Forgejo) and implied in 2 (Kanka, LegendKeeper); the join page in 1 (Foundry VTT); "_'Private'_ in place of the object name" in 1 (Paperless-ngx). A public or by-link option exists in 10, all but Foundry VTT. [source: mealie-docs] (features.md, Groups; permissions-and-public-access.md) [source: forgejo-docs] (repo-permissions.md) [source: bookstack-docs] (admin/security.md, "Allow public viewing?") [source: outline-guide] (Collections, Default access; Sharing) [source: paperless-docs] (usage.md, Detailed Explanation of Object Permissions; Share Links) [source: vikunja-site] (sharing-and-teams.mdx) [source: immich-docs] (sharing.md) [source: nextcloud-manual] (file_sharing_configuration.rst)
- Kanka: "Campaigns are private by default, and can be made public", and the values are "Private", "Public" and "Public (unlisted)". [source: kanka-strings] (`public.helpers.introduction`, `visibilities`)
- A visitor of a public Kanka campaign gets "the public role's permissions", which are view only and empty until the admin sets them. [source: kanka-docs] (permissions.md, The Public Role; public-campaigns.md)
- Foundry VTT's join page shows the World's title and description, and its user names in "the dropdown list on the game login page", to whoever reaches it. [source: foundry-worlds] (Launching Worlds) [source: foundry-users] (Configuration Elements)
- LegendKeeper: "A public project can be read by anyone with its link, without an account. Hidden pages and secret blocks stay hidden." [source: legendkeeper-help] (How to make a LegendKeeper project public)

### Who sees the list of users

- Nine of the eleven say something (not BookStack, not LegendKeeper): a setting or a permission limits it in 5 (Kanka, Vikunja, Forgejo, Nextcloud, Paperless-ngx), members see each other in 2 (Outline, Foundry VTT), and only an administrator's page or command is described in 2 (Mealie, Immich). [source: vikunja-site] (settings.mdx, Privacy settings) [source: forgejo-docs] (config-cheat-sheet.md, `DISABLE_USERS_PAGE`) [source: nextcloud-manual] (file_sharing_configuration.rst) [source: paperless-docs] (usage.md, Detailed Explanation of Global Permissions) [source: outline-guide] (Users & roles, Editor) [source: foundry-users] (Configuration Elements) [source: mealie-docs] (permissions-and-public-access.md) [source: immich-docs] (user-management.mdx; FAQ.mdx)
- Kanka has a setting per campaign for "who can see the campaign's member list": "Only visible to admins" or "Visible to members". [source: kanka-docs] (campaign-settings.md, Campaign's member list) [source: kanka-strings] (`ui.members`)

### Who creates or deletes a space

- Eight of the eleven say something (not LegendKeeper, not Immich; Paperless-ngx has no space): a user creates one, with no limit named by default, in 4 (Kanka, Vikunja, Outline, Forgejo), an administration area in 3 (Foundry VTT, Mealie, Nextcloud), a role permission in 1 (BookStack); deleting is for the space's admin or owner in 3 (Kanka, Vikunja, Forgejo). [source: kanka-docs] (campaign-settings.md) [source: foundry-worlds] (Deleting Worlds) [source: vikunja-site] (projects.mdx; trash.mdx) [source: outline-guide] (Collections, Create a collection) [source: forgejo-docs] (config-cheat-sheet.md, `MAX_CREATION_LIMIT`; repo-permissions.md) [source: mealie-docs] (features.md, Server Administration) [source: nextcloud-manual] (user_configuration.rst) [source: bookstack-docs] (roles-and-permissions.md)
- Kanka: a campaign is deleted by "an admin of the campaign" who is "the only member left in the campaign". [source: kanka-docs] (deleting.md)

### Deleting, restoring and reading the history

- Ten of the eleven say something (not Mealie): six keep deleted things for 30 days, fixed or by default (Kanka, Vikunja, BookStack, Immich, Nextcloud, Paperless-ngx), four of those say they can be restored (Kanka, Vikunja, Nextcloud, Paperless-ngx), two say who may restore (Vikunja; Nextcloud, each account its own); seven keep a history or log (Kanka, Outline, BookStack, Paperless-ngx, LegendKeeper, Nextcloud, Vikunja), and two say who may read it (Kanka, Outline); Foundry VTT and Forgejo say only who may delete, a gamemaster and the Owner. [source: vikunja-site] (trash.mdx; pro.mdx) [source: bookstack-docs] (other-config.md) [source: immich-docs] (system-settings.md) [source: nextcloud-manual] (trashbin_configuration.rst; audit_log.rst) [source: paperless-docs] (usage.md, Document Trash; Document History) [source: outline-guide] (Revision history; Audit log; Users & roles, Guest) [source: forgejo-docs] (repo-permissions.md) [source: foundry-users] (Ownership Configuration)
- Kanka, on premium campaigns only: "Deleted entities and articles are recoverable for up to `30 days`". [source: kanka-docs] (recovery.md)
- Kanka: "Whenever an entry is created, modified, deleted or restored, a log is saved with that information for 90 days"; a setting per campaign decides "who can see individual entry's change logs", admins or all members. [source: kanka-docs] (history.md; campaign-settings.md, Entry history logs) [source: kanka-strings] (`ui.entity_history`)
- Removing a member from a Kanka campaign keeps their work: "None of the content they've created in the campaign is deleted." [source: kanka-docs] (members.md, Removing members)
- LegendKeeper's activity feed lists "pages created, renamed and edited, and who made each change". [source: legendkeeper-help] (How to see recent changes in a LegendKeeper project)

### When a change takes effect

- Nine of the eleven say something (not LegendKeeper, not Mealie): gaining access at once in 2 (Nextcloud, Kanka), losing it at once for a deleted link or a deleted or suspended account in 4 (Vikunja, Outline, Immich, Nextcloud), a change from the login service applied at the next login in 5 (Vikunja, BookStack, Paperless-ngx, Immich, Outline) or by a nightly sync in 1 (Forgejo with LDAP), a change to a World's users applied on saving in 1 (Foundry VTT). [source: nextcloud-manual] (user_configuration.rst) [source: kanka-docs] (open.md) [source: vikunja-site] (sharing-and-teams.mdx; openid.mdx) [source: outline-guide] (Users & roles, Suspending users; Group sync) [source: immich-docs] (user-management.mdx; oauth.md) [source: bookstack-docs] (oidc-auth.md) [source: paperless-docs] (configuration.md) [source: forgejo-docs] (config-cheat-sheet.md, `cron.sync_external_users`) [source: foundry-users] (Configuration Elements)
- Apart from Foundry VTT, no page read says how soon a member whom someone removes from a space in the product itself, or gives a lower role there, loses what they had. [observed: a search of each product's pages for words on timing]

## Where this project departs from the subject

A member "need not ever log in" and "May be linked to one user", so a member
without a user is part of the domain; as built, having a member in a campaign
is what lets a user read and change it, an admin has its roster, its name and
its archiving besides, and "**DM** (or GM) is not a concept"
([ontology](../ontology.md), The group). A member of the campaign links a user
to a member in the app, and for the first of them the operator writes who has a user in a file, each with a name
and a `subject`, "her identifier at the login service, never a username or an email address"
([storage](../storage.md), Temporary: the roster from a file). That file leaves
out a member whose user has never logged in, until the first start after that
login, so none that the file gives exists before a first login (the same
section); one added in the app has the user chosen for them, who has logged in,
or none.
Who links a
user to a member and who may make a campaign, the owner answered on
27 December 2026 ([ontology](../ontology.md), Admin and Member; research issue
[#328](https://github.com/pvliesdonk/whatshisname/issues/328)): any member or
an admin links a user, and an admin makes a campaign. That is
built, for an admin in a campaign they are not part of too
([API](../api.md), Linking a user, Making a campaign, and An admin and any
campaign).

## Not covered

- What the products do, as opposed to what their pages say; nothing was installed or run.
- World Anvil (its help page refused the reader with 403) and Obsidian Portal (its knowledge base needs a browser): not read.
- LegendKeeper beyond a few lines per help page: its roles and rights, who may invite, and its trash, named under Organizing.
- Kanka's server-wide roles and the first administrator of a self-hosted Kanka: reading its source would settle them.
- Who besides the Game Master may open Foundry's User Management; the screenshot has no row for it.
- Outline's trash and archive, BookStack's recycle bin and audit log (who may open them), and Nextcloud's OIDC login, team folders and LDAP.
