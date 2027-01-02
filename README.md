# Whatshisname

Whatshisname: a self-hosted, shared notebook for a tabletop roleplaying group, kept from the players' side of the table. Everyone in the group can add quests, places, people, lore and loot during a session, and find them again between sessions.

## Status

Nothing is released, and there is no notebook to use yet. The server logs users in and keeps a campaign with its lists, members, sessions and entities. Its API reads all of these, adds and corrects entities, moves them to another list, adds text to their journals, corrects the entries there, starts sessions, adds and corrects members and lists, and corrects the campaign, archiving and bringing back included, and an admin makes a campaign with it, reads the names of all campaigns, reads and changes the members of any, and renames, archives and brings back any. The client shows an admin the names of all campaigns and the members of each, both of which they can change there, makes a campaign with its first member, archives each and brings it back there, and lets a user who is part of several campaigns choose between them, archives one, shows an archived one to read only and brings it back, shows the campaign's lists, entities and latest session and each entity's journal, adds an entity with a first entry, adds text to an entity's journal, also from the sheet that adds an entity, corrects an entity's title and summary, corrects and removes the entries of a journal, mentions entities in all these texts of a journal, new ones too, which the save of the text adds, shows both versions to choose from when someone else changed the same meanwhile, moves an entity to another list, opens one whose list is archived from a mention, shows a campaign's members, adds one, corrects their names, links a user to one, unlinks them, archives one, the last two the user's own too, and brings one back, shows a campaign's setup, its lists included, those in use and the archived ones, changes the campaign's name and the number of its first session there, adds a list to it, corrects a list's name and whether it has a checkbox, moves one among the others, archives one and brings one back, keeps what is typed in the browser until it is saved, and starts the next session. What comes next is in the [roadmap](docs/design/roadmap.md), Capture at the table.

## Where to look

- [`docs/design/roadmap.md`](docs/design/roadmap.md): where the project is going, in what order, and what is not yet known. The [milestones](https://github.com/pvliesdonk/whatshisname/milestones) hold the work itself.
- [`prototype/index.html`](prototype/index.html): a clickable prototype with invented sample data. Open it in a browser at phone and tablet widths.
- [`docs/design/architecture.md`](docs/design/architecture.md): the system as built, with the server in `src/whatshisname/` and the client in `client/`; next to it, the [threat model](docs/design/threat-model.md) and, in [`docs/decisions/`](docs/decisions/), the decisions behind the shape.
- [`docs/contribute/`](docs/contribute/): how the project is run, starting with [where each kind of document goes](docs/contribute/where-docs-go.md), and the [OpenSSF criteria map](docs/contribute/openssf-criteria-map.md), which records how the project meets each best-practice criterion.
- [`docs/superpowers/specs/`](docs/superpowers/specs/): the product spec, which is provisional, and the approved design for the repository's foundation.

## Development

You need [uv](https://docs.astral.sh/uv/), `make`, and [Node.js](https://nodejs.org/) 26 with its npm. uv must be a release `pyproject.toml` accepts (`required-version`; `uv self update` brings a uv installed by its own installer up to date), and it fetches the right Python itself: the project uses only uv's own builds, never the system's Python, because SQLite comes with the interpreter and the notebook needs 3.55.0 or later.

A Python that uv installed earlier keeps the older SQLite it came with, and `make test` then fails and names the version. Bring it up to date with the command below; the environment in `.venv` follows, and if yours does not, remove `.venv` and run `make install` again. The command changes that minor version of uv's Python for your other projects too, and leaves the older patch release installed.

```sh
uv python upgrade "$(cat .python-version)"
```

Working with Claude Code, `.claude/settings.json` enables the plugins the repository expects. Claude Code registers their marketplaces once you trust the folder; then install each plugin it enables once per clone, one command per plugin:

```sh
claude plugin install svelte@svelte --scope project
claude plugin install pyright-lsp@claude-plugins-official --scope project
```

The Python language server plugin also needs `pyright-langserver` on your `PATH` (`npm install -g pyright`, or `uv tool install pyright`).

```sh
make install   # install the locked dependencies of the server and the client, and the git hooks
make check     # lint, types, the boundary checks, tests, the coverage floors, the API contract, the client build, the reference pages, every file's copyright and licence, the Renovate settings, and each commit's sign-off
make serve-api      # in one terminal
make serve-client   # in another
```

`make serve-api` serves <http://127.0.0.1:8000/api/version> with no proxy and no login, on this machine only: every request is from the fixed name `dev` (`make serve-api DEV_USER=zoë` picks another). `dev` is a member of the campaign, by [`scripts/developer_roster.toml`](scripts/developer_roster.toml); another name is a user who is part of no campaign, and sees none. `dev` is an admin too, and no other name is; `WHATSHISNAME_ADMINS` is not read here. Its database is in `.data/`, which git ignores; remove that folder to start with an empty one. `make serve-client` serves the client's page and prints its address; it passes `/api` on to the server at `API_PROXY_TARGET` (default `http://127.0.0.1:8000`), and the page shows the campaign, and its menu the server's version and who is logged in. After the drawing in `client/static/favicon.svg` changes, `cd client && node scripts/render-icons.ts` renders the icons a phone installs the notebook with. `make check` leaves out the browser tests, which CI runs after merge, on `main`, and before merge only on Renovate's pull requests. [`AGENTS.md`](AGENTS.md) (Hard PR Acceptance Gates, 7) says before which pushes to run them; never run them while `make check` runs, since both write `client/.svelte-kit/output`: `make install-browser` once, then `make test-browser`. They run in Chromium and in WebKit. Playwright's WebKit runs only on Debian and Ubuntu among Linux systems; elsewhere on Linux, with Docker, set `WEBKIT_IN_DOCKER=1` for both commands, and WebKit runs in Playwright's own image. It reaches the tests' servers through the host's network, which Docker Desktop on macOS and Windows does not share, so the option is for Linux. A Docker container that starts or stops on the same machine can make Chromium drop requests, which fails a test now and then. On Linux, `make test-browser-isolated` runs Chromium's tests in a network of their own, and `make test-browser BROWSER_TEST_ARGS="--project=iphone"` then runs WebKit's; the first needs `unshare`, `ip` and a system that lets a user make a network namespace. `make help` lists the single checks, and [`AGENTS.md`](AGENTS.md) holds the conventions.

## Running the image

One image serves the API and the client's page from one origin. CI builds it, checks it, and publishes it from `main` as `ghcr.io/pvliesdonk/whatshisname:edge`, together with `sha-<commit>` for each build it publishes. It needs Docker with Compose.

**If you already run the `edge` image, do two things before you update to a build that needs them.** An updater that takes `edge` by itself meets this too. The notebook now keeps a database in a folder of yours, and makes a campaign in it that needs a name; it does not start without either.

1. Make the folder ([The data folder](#the-data-folder)), and add to your compose file what [`compose.yaml`](compose.yaml) now has for it: `WHATSHISNAME_DATA_DIR: /data` under `environment`, and the whole `volumes` part. Skip this if you have it already.
2. Choose the campaign's name ([The first campaign](#the-first-campaign)), and set it as `WHATSHISNAME_FIRST_CAMPAIGN_NAME` under `environment`.

Only then update. If you updated first, the container restarts over and over, the page does not open, and `docker compose logs notebook` says which is missing: `whatshisname: WHATSHISNAME_DATA_DIR is not set`, or the same of `WHATSHISNAME_FIRST_CAMPAIGN_NAME`. Nothing is lost: do what is missing and run `docker compose up --detach`.

[`compose.yaml`](compose.yaml) is the example to run it from. It needs the data folder, a name for the campaign and the login's settings, all below; then `docker compose up --detach` starts it. It publishes no port on purpose: the notebook is meant to sit behind your own reverse proxy, which terminates TLS ([threat model](docs/design/threat-model.md), T10). Put the service on your proxy's network and send the proxy to `http://notebook:8000`.

To bring a newer build into use, from the directory with your compose file:

```sh
docker compose up --detach --pull always
```

A newer build may need another layout of the database. The server then changes it when it starts, after making a backup in `backups` whose name ends in `-before-upgrade.db`. `docker compose logs notebook` tells what it does and where the backup is.

- **A large database takes a while**, since it is copied and checked first, and the page does not open until it is done. After about a minute Docker calls the container `unhealthy`. Compose leaves it running, so leave it too. If you have a tool that restarts unhealthy containers, turn it off for the update.
- **The disk needs room** for the backup and for what the change writes.
- **When it fails, the database is as it was** and the server does not start; the log says why. The container then starts over and over, and tries again each time. It makes no new backup while the database stays the same. To go on playing, go back to the build you came from.

One update logs everyone out, once: the one to the first build that keeps login sessions in the database. Earlier builds kept them in memory.

To go back, set `WHATSHISNAME_IMAGE` to an earlier `ghcr.io/pvliesdonk/whatshisname:sha-<commit>` and run the same command. That works until a newer build has changed the layout of the database: an earlier one then refuses it and changes nothing. The container restarts over and over, and `docker compose logs notebook` says that `a newer version of the server has changed it`. Go forward again, to the build you came from or a later one; the way back past such a change is the backup from before it, whose name ends in `-before-upgrade.db`: stop the server, set `WHATSHISNAME_IMAGE` to the earlier build, and put that backup back as [The data folder](#the-data-folder) says. `edge` follows `main`: there are no releases or version tags yet ([#11](https://github.com/pvliesdonk/whatshisname/milestone/11)).

To build and check the image from a checkout instead:

```sh
make image        # build whatshisname:local
make image-check  # start the compose example on it with a data folder of its own, check its API, its login, its page, its database, a backup and putting it back, and stop it
```

Run your own build with `WHATSHISNAME_IMAGE=whatshisname:local docker compose up --detach`, without `--pull always`, which would look for that tag in a registry. The published image pulls without a login: the package is public, like the repository.

### The data folder

The server keeps its database, `notebook.db`, in one folder on your machine. You make the folder; the server never does, so that a forgotten one is noticed instead of being answered with an empty notebook. In the directory with your compose file:

```sh
sudo install -d -o 10001 -m 700 data
```

That makes `data`, which `compose.yaml` binds into the container at `/data`. To keep it elsewhere, make that folder instead and set `WHATSHISNAME_DATA_FOLDER` to its path in the `.env` file beside the compose file.

- **It belongs to user 10001**, the user in the container, who must be able to write to it.
- **Nobody else should be able to read it**, hence mode 700. The database will hold everything the group writes, not encrypted, and the server does not guard the file against other users of the machine. Whoever is root there, or may run Docker, can read it all the same.
- **It is on a disk of this machine, not on a network share.** SQLite's write-ahead log does not work over a network file system. The server refuses to start where SQLite says so, but a share may claim to support it, and the database can then be damaged.
- **It is a folder on the disk, not the disk itself.** On a day the disk is not mounted, a folder on it is missing and Docker refuses to start the container. The disk's own mount point would still be there, empty, and would look like a new notebook.

At the start, the server goes by what is in the folder:

| The folder | What happens |
|---|---|
| is empty | a first start: the server makes the database |
| holds `notebook.db` | the server opens it, unless a newer build has changed it or the notebook did not make it; then it does not start, and leaves it as it is |
| holds anything else, but no `notebook.db` | it does not start: the database has gone, and has to be put back from a backup, as below |
| is not there | Docker does not start the container (`bind source path does not exist`) |
| has a server running on it already | it does not start, and changes nothing (`a server is already running on the folder`); stop the other one first |

A refusal of the server's own is in `docker compose logs notebook`, begins with `whatshisname:` and says what to do. While the server runs, SQLite keeps two more files beside the database, `notebook.db-wal` and `notebook.db-shm`; they are part of it, so leave them there.

When the log says `the server did not stop cleanly last time`, the server was killed, or the machine crashed or lost its power. The server goes on by itself. Only a crash of the machine or a power loss can have undone what was saved in the last moments before it, so have the group look at what they wrote last.

**Back it up with one command**, while the server runs and the group goes on writing. Never copy `notebook.db` itself while the server runs: such a copy can be damaged without anyone noticing. In the directory with your compose file:

```sh
docker compose exec -T notebook whatshisname backup
```

It makes a complete copy in `backups`, a folder beside the database that it makes itself, and prints the copy's name as the container sees it, such as `/data/backups/notebook-2026-12-23T03-00-00.123456Z.db`. The time in the name is UTC, so the names sort by age. When it cannot make a complete copy, it says why, beginning with `whatshisname:`, and ends with a status other than 0.

By itself the notebook makes a backup only before it changes the layout of the database, so have your machine run the command. With cron, every night at three, under an account that may run Docker:

```
0 3 * * * cd /srv/notebook && docker compose exec -T notebook whatshisname backup >/dev/null
```

What is left to cron is then only the reason of a failure, which it mails if your machine can send mail.

- **Copy `backups` to another machine too.** It is on the same disk as the database, and a broken disk takes both.
- **Delete old backups yourself.** The notebook never deletes one, and each is as large as the database.
- **Keep them as private as the database.** A backup holds everything the database does, not encrypted, the names of who was logged in included. Nobody can log in with what is in it. The command lets only the user in the container read it (and root), so copy it as root.
- **Leave `unfinished.db` out of your copies.** That is a backup being made, or one that was cut off; the next backup removes it.

**Put a backup back with one command too**, while the server is stopped. The notebook is then as it was when the backup was made: what the group wrote after that is no longer in it. In the directory with your compose file, with the name of the backup you want:

```sh
docker compose stop notebook
sudo ls data/backups
docker compose run --rm notebook whatshisname restore notebook-2026-12-23T03-00-00.123456Z.db
docker compose up --detach notebook
```

The command says what it put back and where the database it replaced is. When it refuses, it says why, beginning with `whatshisname:`, and the database is as it was.

- **Everyone has to log in again**: a restore ends every login session.
- **To undo it, do the same again** with the file the command named, in `backups`, whose name ends in `-before-restore.db`. That is the database as it was just before.
- **Run it as it stands here**, not as root: the server could not open a database that belongs to root.
- **A backup is only read**, so you can put the same one back twice. One that is damaged, or that a newer build made, is refused. One an older build made is brought up to date at the next start.
- **The disk needs room** for the backup and for the database it replaces, both once more.
- **A lost or damaged database is no obstacle.** What is left of a damaged one goes beside the new one, under a name with `-damaged`. When the command cannot read the present database for another reason, such as a failing disk, it stops; then move `notebook.db`, `notebook.db-wal` and `notebook.db-shm` to another folder yourself, together, and run it again.
- **A backup from elsewhere**, as on a new machine, goes into `backups` first, for user 10001 to read: `sudo install -d -o 10001 -m 700 data/backups`, then `sudo install -o 10001 -m 600 <file> data/backups/`.

Do not put a backup back by hand. If the old database's `notebook.db-wal` is still there, SQLite adds its changes to the backup, and you get a mix of the two without any error. Login sessions in the backup come back to life, also of those who have logged out since. And nothing tells the notebook that it went back in time, so once devices keep their place in its history, they would show the wrong things.

### The first campaign

At its first start the server makes one campaign, with five lists: Quests, Places, People & things, Lore & rumours, and Loot. You choose its name, with `WHATSHISNAME_FIRST_CAMPAIGN_NAME`. In the `.env` file beside the compose file, put it in single quotes, so that a space, a `#` or a `$` in it stays as it is; write an apostrophe as `\'`:

```sh
WHATSHISNAME_FIRST_CAMPAIGN_NAME='The Salt Road'
```

- **It can be changed later**, by anyone who is part of the campaign, under Campaign setup in the menu. There its name and the number of its first session can be changed, which moves the number of every session with it, and the campaign can be archived: whoever is part of it can still read it, and nothing in it can be changed until one of them brings it back, with the button at the top of it. Its lists show there too: one can be added, with a checkbox or without, and each can be renamed, given a checkbox or not, and moved up or down with the two arrows in its row, which is also the order of the lists on the main screen. One that is not needed any more can be archived, behind the pencil in its row, unless it is the last one in use. Archived lists, if there are any, show apart under those, each with a button that brings it back.
- **An admin can make more campaigns** (`WHATSHISNAME_ADMINS`, [The login](#the-login)), each with the same five lists and its first member, by Make a campaign under All campaigns, in the menu ([Making a campaign](docs/design/look.md#making-a-campaign)). A user who is part of more than one gets the one that was open last on their device, if it is in use, or else the newest in use, and opens another by the campaign's name in the top bar. Who is in a campaign shows under Roster, in the menu there, where a member can be added too, by name, alone or with a user or the username of someone who has not logged in yet, renamed, linked to a user, unlinked from theirs, archived, and brought back, and can wait for such a username later as well; you can unlink and archive yourself too; every other change is through the API so far; the campaign's name, the number of its first session and its lists show under Campaign setup, in the same menu, where the first two can be changed, a list added, renamed, given a checkbox or not, moved, archived and brought back, and the campaign archived; the roster file can link a user too. While you have a [roster file](#temporary-the-campaigns-members), take it out of the settings before you make a second campaign: the server does not start with both.
- **It is needed until there is a campaign.** Without it the server does not start, and `docker compose logs notebook` says that it `is not set, and there is no campaign yet`. A database that an earlier build made without a campaign gets one in the same way.
- **After that it does nothing**, and another name there changes nothing. Best remove it then: if the server ever finds an empty folder where your database should be, such as when a disk is not mounted, it then refuses to start, where it would otherwise make a new campaign. Only a backup from before there was a campaign asks for the name again.

### The login

The notebook logs users in itself: it sends them to your OpenID Connect login service, such as Authelia, and keeps a login session of its own ([Login](docs/design/login.md)); the server does not start without it. It has been run against Authelia, on the owner's deployment and phone ([#284](https://github.com/pvliesdonk/whatshisname/issues/284)). Register the notebook there as a confidential client, with the redirect address `<public address>/api/login/callback`, and set:

- `WHATSHISNAME_OIDC_ISSUER`: the login service's issuer, exactly as its tokens carry it, such as `https://auth.example.org`.
- `WHATSHISNAME_OIDC_CLIENT_ID` and `WHATSHISNAME_OIDC_CLIENT_SECRET`: the client id and secret you registered, as they are: the notebook URL-encodes them itself, so do not give it a secret that is already encoded. Keep the secret out of the compose file, in an `.env` file beside it that only you can read.
- `WHATSHISNAME_PUBLIC_URL`: the `https` address browsers open, with the path prefix if there is one, such as `https://notebook.example.org` or `https://example.org/tracker`.
- `WHATSHISNAME_SESSION_IDLE_HOURS` and `WHATSHISNAME_SESSION_MAX_HOURS`: when a login session ends, in hours without a request and in hours after the login; 168 (a week) and 720 (30 days) by default.
- `WHATSHISNAME_ADMINS`: optional, who the notebook's admins are: each one's subject at the login service, with commas between them, such as `0b7c9a52-6a0e-4f0f-9d0e-2f1f6f0c5f3e,c1d5e8f4-3b2a-4c6d-8e7f-9a0b1c2d3e4f`. For the first admin, log in before you are part of a campaign: the page shows your subject, as your identifier, with a button to copy it, for as long as the notebook has no admin. [Temporary: the campaign's members](#temporary-the-campaigns-members), step 2, has the other ways to find a subject. So far an admin can read the name and username of every user of the notebook, and the name of every campaign with how many members it has, make a campaign with its first member, read and change who is in any campaign, themselves included, and rename any campaign, archive it and bring it back. All of it is under All campaigns in the menu: every campaign by its name, with how many members it has, and Make a campaign; from there its name and who is in it, to read and to change, and there it can be archived and brought back. Add yourself there to read what a group writes. The users show where one is chosen for a member. The server reads it when it starts, so run `docker compose up --detach` after a change; `docker compose restart` keeps the old value. It does not start with a mistake in it, such as a comma too many, and the log says where. A subject that has a comma or a space in it cannot be named.

On an Android phone, once logged in, Chrome's menu installs the notebook as an app that opens without the browser's address bar, under whatever path prefix it is served ([#296](https://github.com/pvliesdonk/whatshisname/issues/296)).

Login sessions are kept in the database, so nobody has to log in again after a restart or an update. The login session cookie covers the whole host, whatever the path prefix, so give the notebook a host of its own if anything else you do not trust runs on that host.

`WHATSHISNAME_ROOT_PATH` names the path prefix your proxy strips, such as `/tracker`, when the notebook is not at the root of its host; it starts with `/` and does not end with one. The page works without it; the API's documentation page (`/api/docs`) and the server list in its description (`/api/openapi.json`), which other programs use to find the API, need it.

Every page and API call then needs a login; only `/api/health`, the API's description (`/api/openapi.json`), its page (`/api/docs`), the tab's icon (`/favicon.svg`) and an iPhone's home-screen icon (`/apple-touch-icon.png`) answer without one. The description lists routes and shapes, no campaign data. The image has no login but this one: the script behind `make serve-api` is not in it, and `WHATSHISNAME_DEV_USER`, which earlier builds read, no longer does anything. To check on this machine alone that the image starts, publish the port to loopback only; starting does not reach the login service, so stand-in settings do. It needs a data folder and a name for the campaign as well. The campaign it makes stays in that folder, so give it one of its own and never your notebook's: `check-data` in the directory you are in, made as [The data folder](#the-data-folder) says; `--mount` refuses a folder that is not there, where `--volume` would make one:

```sh
docker run --detach --rm --name notebook-check -p 127.0.0.1:8000:8000 \
  --mount type=bind,src="$PWD/check-data",dst=/data -e WHATSHISNAME_DATA_DIR=/data \
  -e WHATSHISNAME_FIRST_CAMPAIGN_NAME=Check \
  -e WHATSHISNAME_OIDC_ISSUER=https://login.example.invalid \
  -e WHATSHISNAME_OIDC_CLIENT_ID=check -e WHATSHISNAME_OIDC_CLIENT_SECRET=check \
  -e WHATSHISNAME_PUBLIC_URL=https://notebook.example.invalid \
  ghcr.io/pvliesdonk/whatshisname:edge
curl --retry 10 --retry-all-errors http://127.0.0.1:8000/api/health
docker stop notebook-check
```

### Temporary: the campaign's members

To read the campaign and write in it, a user has to be a member of it. Anyone else who logs in sees no campaign, and reads that someone in the campaign, or you, can add them. Whoever is part of it can let someone in under Roster: Add a member, with their name and, by Choose, their user, found by name or by their exact username. For a member who is on the roster already, Choose is behind the pencil at their name. For someone who has not logged in yet, type their exact username in either place, and choose "Wait for" with that username: the member then waits for them, a new one from Add on. Whoever first logs in with it is linked to the member and is in, so look twice at how it is spelled; until then Remove, behind the pencil at the member's name, takes it away. For the first of them, who has nobody to do that, you list the members in a small file, and the server reads it when it starts. The members themselves are kept in the database. The file goes once the app can do all of this ([#488](https://github.com/pvliesdonk/whatshisname/issues/488)), so build nothing on it.

1. **Have each person log in once.** Only then does the notebook know them, and only then does Authelia have an identifier for them, the *subject*.
2. **Look up their subjects.** Authelia writes them to a new file with `authelia storage user identifiers export`, run where Authelia runs: the subject is the `identifier` beside the `username`, of the entry whose `service` is `openid`. Delete that file afterwards. With another login service, look for the user's `sub`. It is not their username or email address, which can change or go to someone else. Each person who is part of no campaign yet can also send you what the notebook shows them once they are logged in: their username, by which you find them in that file, and, as long as the notebook has no admin (`WHATSHISNAME_ADMINS`, [The login](#the-login)), their subject, called their identifier, with a button to copy it.
3. **List them in `roster.toml`** beside your compose file, and restart the notebook.

```toml
[[member]]
name = "Anna"
subject = "0b7c9a52-6a0e-4f0f-9d0e-2f1f6f0c5f3e"

[[member]]
name = "Bram"
subject = "c1d5e8f4-3b2a-4c6d-8e7f-9a0b1c2d3e4f"
```

The first time, give the container the file: remove the `#` before the lines for it in [`compose.yaml`](compose.yaml), `WHATSHISNAME_TEMPORARY_ROSTER_FILE` and the part under `volumes`, and run `docker compose up --detach`. After a later change to the file, this is enough; nobody has to log in again, and someone who was not in the roster yet sees the campaign once they return to the page:

```sh
docker compose restart notebook
docker compose logs notebook
```

- **Whoever the file lists may read the campaign and write in it**, so only you should be able to change it. So may anyone whom a member lets in, under Roster in the app. User 10001 must be able to read it, and it is bound read-only.
- **The file's name for a subject is the member's name** at each start: another one renames the member, also when someone renamed them in the notebook since. Another subject names another user, and gives a second member.
- **Taking someone out of the file does not take them out of the campaign.** Anyone else who is part of it can, by archiving their member: under Roster, the pencil at their name, Archive. The file does not bring them back; Bring back, under Archived there, does. They can archive or unlink themselves the same way, after one more question; only another member or an admin can let them in again. An admin who is not part of the campaign does all this under All campaigns. Unlink, at their user in the same place, takes them out too, but is not enough while the file lists them: the next start gives them a new member. While the campaign is archived, a start passes the file over. To keep someone out of the whole notebook, refuse them at your login service. A login session they already have in the notebook ends after `WHATSHISNAME_SESSION_MAX_HOURS` at the latest.
- **Someone who has not logged in yet is left out**, and the log says so: `member 2 of the temporary roster file is not in the campaign`. Have them log in, and restart. The log counts the members from the top of the file and repeats no name.
- **With a mistake in the file the server does not start** and changes nothing. The log says where, such as `whatshisname: WHATSHISNAME_TEMPORARY_ROSTER_FILE: /roster.toml: member 2 has no name`.
- **With a second campaign the server does not start** while the file is in the settings, since the file does not say which campaign it is for. Put the `#` back before its lines in `compose.yaml` and run `docker compose up --detach`: the members stay.

### Behind Traefik, with Authelia

Traefik ends TLS and passes requests on; it does not ask Authelia about each one. Instead, the notebook sends each browser to Authelia's login page and back, as an OpenID Connect client. It assumes Traefik runs, and Authelia with its OpenID Connect provider switched on, as in [Authelia's OpenID Connect guide](https://www.authelia.com/configuration/identity-providers/openid-connect/provider/). What Authelia's provider offers, with sources: [Authelia 4.39](docs/design/reference/authelia.md).

In Authelia's `configuration.yml`, register the notebook as a client. For the notebook at `https://notebook.example.org/` (under a prefix, the redirect address carries it: `https://example.org/tracker/api/login/callback`):

```yaml
identity_providers:
  oidc:
    clients:
      - client_id: whatshisname
        client_name: whatshisname
        # The client's secret; Authelia's client documentation says how to
        # store it as a digest here, and you give the notebook the secret itself.
        client_secret: '$pbkdf2-sha512$...'
        public: false
        token_endpoint_auth_method: client_secret_basic
        redirect_uris:
          - https://notebook.example.org/api/login/callback
        scopes: [openid, profile]
        grant_types: [authorization_code]
        response_types: [code]
        require_pkce: true
        pkce_challenge_method: S256
        authorization_policy: one_factor
        # Remembers consent for a week (pre_configured_consent_duration's
        # default) rather than asking at every login.
        consent_mode: pre-configured
```

Authelia matches the redirect address exactly, letter case included. A login finds its user by their credential: Authelia's issuer, and the subject, a random identifier Authelia keeps in its database. The notebook stores both at a user's first login. At every login it also stores the user's name and username at Authelia (the claims `name` and `preferred_username`), in the place of the ones before, and no email address; a login never finds its user by them. Whoever is part of a campaign can read them of the users they share a campaign with and of those who are part of none, and can find anyone else by their exact username. They can also type the username of someone who has not logged in yet, for a member to wait for, one on the roster or one they add: the first user who logs in with that username is linked to the member, and so is part of that campaign. The notebook stores the username, and keeps it in that campaign's history. A user's credential cannot be replaced yet ([#746](https://github.com/pvliesdonk/whatshisname/issues/746), decision [0022](docs/decisions/0022-user-and-credential.md)). So everyone is a new user to the notebook after a move to another login service, and also when Authelia's database is lost, unless its identifiers were exported (`authelia storage user identifiers export`).

In the notebook's compose file, beside the data folder's part and the campaign's name, set the login and give the route no ForwardAuth middleware:

```yaml
services:
  notebook:
    environment:
      WHATSHISNAME_OIDC_ISSUER: https://auth.example.org
      WHATSHISNAME_OIDC_CLIENT_ID: whatshisname
      WHATSHISNAME_OIDC_CLIENT_SECRET: ${WHATSHISNAME_OIDC_CLIENT_SECRET}
      WHATSHISNAME_PUBLIC_URL: https://notebook.example.org
    networks: [proxy]
    labels:
      traefik.enable: "true"
      traefik.docker.network: proxy
      traefik.http.routers.notebook.rule: Host(`notebook.example.org`)
      traefik.http.routers.notebook.entrypoints: websecure
      traefik.http.services.notebook.loadbalancer.server.port: "8000"
networks:
  proxy:
    external: true
```

To serve it under a path on a host you already use, `https://example.org/tracker/`, set `WHATSHISNAME_ROOT_PATH` and `WHATSHISNAME_PUBLIC_URL` with the prefix, strip the prefix, and redirect the address without the trailing slash to the one with it (in a compose file, `$$` stands for one `$`):

```yaml
    environment:
      WHATSHISNAME_PUBLIC_URL: https://example.org/tracker
      WHATSHISNAME_ROOT_PATH: /tracker
    labels:
      traefik.enable: "true"
      traefik.docker.network: proxy
      traefik.http.routers.tracker.rule: Host(`example.org`) && (Path(`/tracker`) || PathPrefix(`/tracker/`))
      traefik.http.routers.tracker.entrypoints: websecure
      traefik.http.routers.tracker.middlewares: tracker-slash,tracker-strip
      traefik.http.middlewares.tracker-slash.redirectregex.regex: "^(https?://[^/]+/tracker)(\\?.*)?$$"
      traefik.http.middlewares.tracker-slash.redirectregex.replacement: "$${1}/$${2}"
      traefik.http.middlewares.tracker-strip.stripprefix.prefixes: /tracker
      traefik.http.services.tracker.loadbalancer.server.port: "8000"
```

Addresses inside the notebook then look like `https://example.org/tracker/#/...`; the page is only ever loaded at `/tracker/`, and an address deeper than that (`/tracker/a/b`) gets a blank page.

Who may log in to the notebook is the client's `authorization_policy`: Authelia's `access_control` rules do not apply to OpenID Connect, so the notebook needs no rule there, and its route no ForwardAuth middleware. Then check from outside: `https://notebook.example.org/` sends you to Authelia's login and back, logged in by name, and `https://notebook.example.org/api/me` without a login answers 401.

The server's access log leaves out what follows the `?` in an address, since that can be a login's code or what a user is typing. If your proxy keeps an access log, it may still write it, so mind who can read that log.

The container runs one server process as an unprivileged user. Never start more than one: the notebook will record every change in its database, but wake the open live-update streams from that process's memory ([decision 0003](docs/decisions/0003-single-server-process.md), [decision 0006](docs/decisions/0006-one-change-log.md)).

## Feedback and contributing

Bug reports and ideas are welcome as [issues](https://github.com/pvliesdonk/whatshisname/issues). Before contributing, read [`CONTRIBUTING.md`](CONTRIBUTING.md); everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md), and [`GOVERNANCE.md`](GOVERNANCE.md) says who decides. Report a vulnerability privately, as [`SECURITY.md`](SECURITY.md) says, never in a public issue.

## Licence

MIT. See [`LICENSE`](LICENSE).
