# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT

# One documented way to run each gate, and all of them. AGENTS.md ("Hard PR
# Acceptance Gates") says before which pushes `make check` runs.
#
# Each gate has one target per side (`lint-server`, `lint-client`), which is
# what CI runs, and one target for both (`lint`).

# Two client targets write the same generated files, so nothing here runs
# side by side.
.NOTPARALLEL:

.DEFAULT_GOAL := help

.PHONY: help
help: ## List the targets
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | sed -E 's/:.*## /\t/' | expand -t 18

.PHONY: install install-server install-client install-hooks install-browser
install: install-server install-client install-hooks ## Install both sides' locked dependencies and the git hooks
install-server: ## Install the server's locked dependencies and link FastAPI's skill
	uv sync --locked
	@# Links .agents/skills/fastapi and .claude/skills/fastapi into the installed
	@# package; both are gitignored, so they follow the local Python version.
	uv run library-skills --claude --yes --no-tool-skill -s fastapi
install-client: ## Install the client's locked dependencies
	cd client && npm ci
	@# For an editor: the gates below generate these files themselves.
	cd client && npm run generate
install-hooks: install-server ## Install the git hooks of lefthook.yml (not run in CI)
	@# Writes to the hooks directory every worktree of this clone shares.
	uv run lefthook install
# 1 runs the browser tests' WebKit in Playwright's own image, in CI and for a Linux
# other than Debian and Ubuntu, where Playwright's WebKit does not run (README.md,
# Development).
export WEBKIT_IN_DOCKER
install-browser: ## Install the Chromium and WebKit the browser tests run in (WEBKIT_IN_DOCKER=1, as in CI, pulls Playwright's image for WebKit)
ifeq ($(WEBKIT_IN_DOCKER),1)
	cd client && npx --no-install playwright install --only-shell chromium
	docker pull "mcr.microsoft.com/playwright:v$$(cd client && node -p "require('@playwright/test/package.json').version")-noble"
else
	cd client && npx --no-install playwright install --only-shell chromium webkit
endif

.PHONY: serve-api serve-client
DEV_USER ?= dev
serve-api: ## Run the server on port 8000, where the client's dev server sends /api, with every request from DEV_USER (default dev)
	env -u WHATSHISNAME_CLIENT_DIR uv run python -m scripts.developer_server --port 8000 --name "$(DEV_USER)"
serve-client: ## Run the client's dev server, which sends /api to API_PROXY_TARGET (default http://127.0.0.1:8000)
	cd client && npm run dev

.PHONY: lint lint-server lint-client
lint: lint-server lint-client ## Lint and check formatting on both sides
lint-server: ## Lint the server and check its formatting
	uv run ruff check .
	uv run ruff format --check .
lint-client: ## Lint the client and check its formatting
	cd client && npm run lint

.PHONY: format
format: ## Apply lint fixes and formatting on both sides
	uv run ruff check --fix .
	uv run ruff format .
	cd client && npm run format

.PHONY: types types-server types-client
types: types-server types-client ## Check types on both sides
types-server: ## Check the server's types
	uv run mypy
types-client: ## Check the client's types
	cd client && npm run check

.PHONY: boundary boundary-server boundary-client
boundary: boundary-server boundary-client ## Run both boundary checks (lint-client checks the client's imports)
boundary-server: ## Check that the server's domain imports only the standard library and itself
	uv run python -m scripts.check_boundary src/whatshisname/domain
boundary-client: ## Check that the client's domain uses no browser or Node API (lint-client checks its imports)
	cd client && npm run boundary

.PHONY: test test-server test-client
test: test-server test-client ## Run the tests of both sides
test-server: ## Run the server's tests with coverage
	uv run pytest --cov --cov-report=term-missing --cov-report=xml
test-client: ## Run the client's tests
	cd client && npm test

.PHONY: test-browser test-browser-isolated
# Passed on to Playwright: --project=phone, --shard=1/3, a file's name.
BROWSER_TEST_ARGS ?=
test-browser: ## Run the browser tests: the built page and the server, at the root and under a path prefix, in Chromium on an Android phone and WebKit on an iPhone (BROWSER_TEST_ARGS="--project=phone" runs a part)
	cd client && npm run test:browser -- $(BROWSER_TEST_ARGS)
# Chromium drops requests, those to this machine too, when a container starts or
# stops (docs/design/reference/playwright-browser-tests.md, Chromium and the
# machine's network). A network namespace of its own has only a loopback interface,
# so uv works offline there, and WebKit's container, on the host's network, is
# left out.
test-browser-isolated: ## Run the browser tests of Chromium alone, on Linux, in a network that Docker does not change; run WebKit's with test-browser and BROWSER_TEST_ARGS="--project=iphone"
	cd client && UV_OFFLINE=1 WEBKIT_IN_DOCKER= unshare --user --map-current-user --net --keep-caps \
		sh -c 'ip link set lo up && exec npm run test:browser -- --project=phone "$$@"' sh $(BROWSER_TEST_ARGS)

.PHONY: coverage coverage-server coverage-client
coverage: coverage-server coverage-client ## Hold the coverage floors on both sides
coverage-server: test-server ## Hold the server's floors: statements, branches and changed lines
	@# One recipe line, so that a missed total floor does not stop the
	@# changed-line check from running and naming its own failure.
	@total=0; changed=0; \
	uv run python -m scripts.check_coverage coverage.xml --min-lines 90 --min-branches 80 || total=$$?; \
	uv run diff-cover coverage.xml --compare-branch=origin/main --fail-under=90 || changed=$$?; \
	[ $$total -eq 0 ] && [ $$changed -eq 0 ]
coverage-client: ## Hold the client's floors: statements, branches and changed lines
	@# One recipe line, for the same reason. Vitest holds the two total
	@# floors itself (thresholds in vite.config.ts). The changed-line check
	@# passes when it finds none of its files in the report, so a report
	@# that names no client file is refused here; and Vitest writes no
	@# report at all when a test fails.
	@total=0; changed=0; report=client/coverage/cobertura-coverage.xml; \
	(cd client && npm run test:coverage) || total=$$?; \
	if [ ! -f $$report ]; then \
	  echo "coverage-client: no coverage report was written (a test failed), so the changed-line floor was not checked" >&2; changed=1; \
	elif ! grep -q 'filename="client/src/' $$report; then \
	  echo "coverage-client: the report names no file as client/src/..., so the changed-line check would see nothing" >&2; changed=1; \
	else \
	  uv run diff-cover $$report --compare-branch=origin/main --fail-under=90 || changed=$$?; \
	fi; \
	[ $$total -eq 0 ] && [ $$changed -eq 0 ]

# The client's API types, generated from the server's API description. The
# description itself is not committed: it carries the package version, which
# the types do not, so a version bump changes nothing here. It and the
# generator's raw output go to a scratch directory that git ignores.
API_SCHEMA := client/src/lib/api/generated/schema.ts
API_SCRATCH := client/.svelte-kit/api-contract

# Write the API types generated from the server's description to file $(1),
# with the two header lines every source file carries.
define generate-api-schema
mkdir -p $(API_SCRATCH) && \
uv run python -m scripts.export_openapi > $(API_SCRATCH)/openapi.json && \
(cd client && npx --no-install --loglevel=warn openapi-typescript .svelte-kit/api-contract/openapi.json -o .svelte-kit/api-contract/raw.ts >/dev/null) && \
{ printf '%s\n' '// SPDX-FileCopyrightText: 2026 Peter van Liesdonk' '// SPDX-License-Identifier: MIT' ''; cat $(API_SCRATCH)/raw.ts; } > $(1)
endef

# The generator is a client dependency: without it, npx would fail with a
# message that does not say what to do.
.PHONY: api-generator
api-generator:
	@test -x client/node_modules/.bin/openapi-typescript || { \
	  echo "the API client's generator is not installed; run 'make install-client' first" >&2; exit 1; }

.PHONY: api-client contract
api-client: api-generator ## Regenerate the client's API types from the server's API description
	@$(call generate-api-schema,$(API_SCHEMA))
contract: api-generator ## Fail when the client's API types differ from what the server's API description gives
	@$(call generate-api-schema,$(API_SCRATCH)/schema.ts) && \
	if ! diff -u --label '$(API_SCHEMA) (as it is)' --label '$(API_SCHEMA) (as generated)' $(API_SCHEMA) $(API_SCRATCH)/schema.ts; then \
	  echo "contract: the client's API types do not match the server's API; run 'make api-client' and commit the result" >&2; \
	  exit 1; \
	fi

.PHONY: build-client
build-client: ## Build the client and check that it is a single-page build
	cd client && npm run build
	@# The page that answers every path the build does not know.
	test -f client/build/index.html

.PHONY: references
references: ## Check the reference pages and their bundle in docs/design/reference/
	@# A page whose stale_after has come is marked RE-RESEARCH; it fails only with --strict.
	uv run python -m scripts.check_references

.PHONY: licences
# How REUSE decides what is covered: docs/design/reference/reuse.md.
licences: ## Check that every file states its copyright and licence (REUSE; REUSE.toml covers files without comments)
	uv run reuse lint

.PHONY: pr-title
pr-title: ## Check that PR_TITLE is a Conventional Commit subject (CI runs it on pull requests)
	uv run python -m scripts.check_pr_title "$$PR_TITLE"

.PHONY: sign-off
# The commits a sign-off check reads: by default, those on this branch and
# not on main, as for the secret scan. CI passes the pull request's range,
# which holds commits of main when the pull request merges main into an
# integration branch: those were checked before they got there (#805).
SIGN_OFF_MAIN = $(shell git rev-parse --verify -q origin/main >/dev/null && echo origin/main || echo main)
SIGN_OFF_RANGE ?= $(SIGN_OFF_MAIN)..HEAD
sign-off: ## Check that every commit in SIGN_OFF_RANGE that main lacks is signed off by its author (CI runs it on pull requests)
	uv run python -m scripts.check_sign_off "$(SIGN_OFF_RANGE)" --not-on "$(SIGN_OFF_MAIN)"

.PHONY: merge-method
merge-method: ## Check that each merge commit in BEFORE..AFTER came from an integration branch (CI runs it on a push to main; needs gh and REPO=owner/name)
	uv run python -m scripts.check_merge_method "$(BEFORE)" "$(AFTER)"

.PHONY: audit audit-server audit-client
audit: audit-server audit-client ## Look up the locked dependencies of both sides in vulnerability databases
audit-server: ## Audit uv.lock (uv's audit command, a preview feature in this uv)
	uv audit --locked --preview-features audit-command
audit-client: ## Audit client/package-lock.json
	cd client && npm audit

# The commits a secret scan reads: by default, those on this branch and not on
# main (origin/main when it has been fetched, the local main otherwise). CI
# passes the range of the pull request or push.
SECRETS_RANGE ?= $(shell git rev-parse --verify -q origin/main >/dev/null && echo origin/main || echo main)..HEAD
# gitleaks v8.30.1, pinned by digest.
GITLEAKS_IMAGE := ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f

.PHONY: image image-check
# What image-check runs inside the container, under the notebook's own login
# with a stand-in login service it never reaches: the API's description
# answers, a call without a login is refused, and a navigation to / is sent
# to log in. That the client's build is there shows in the start itself:
# the server does not start without it. Before that, two things the image's
# Python must bring: the SQLite the notebook's database needs (OLDEST_SQLITE
# in src/whatshisname/storage/engines.py), and the certificate authorities by
# which a login checks the login service, which debian:trixie-slim does not
# carry.
define IMAGE_CHECK
import json
import os
import sqlite3
import ssl
import urllib.error
import urllib.request

from whatshisname.storage.engines import check_sqlite_version

print('SQLite', sqlite3.sqlite_version)
check_sqlite_version()
authorities = ssl.get_default_verify_paths()
assert authorities.cafile or (authorities.capath and os.listdir(authorities.capath)), (
    'the image carries no certificate authorities where its Python looks for them'
)


class Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args):
        return None


def ask(path, **headers):
    request = urllib.request.Request('http://127.0.0.1:8000' + path, headers=headers)
    try:
        with urllib.request.build_opener(Stay).open(request) as answer:
            return answer.status, answer.headers, answer.read()
    except urllib.error.HTTPError as error:
        return error.code, error.headers, error.read()


status, _, body = ask('/api/openapi.json')
assert status == 200, f'/api/openapi.json answered {status}'
print(json.loads(body)['info'])
status, _, _ = ask('/api/version')
assert status == 401, f'/api/version without a login answered {status}'
status, headers, _ = ask('/', **{'Accept': 'text/html', 'Sec-Fetch-Mode': 'navigate'})
login = 'https://notebook.example.invalid/api/login'
assert (status, headers['location']) == (303, login), f'/ answered {status}, not a 303 to {login}'


# Past the login, the page is the image's own build: asked of the image's
# application, in process, behind a login of this check's own that lets
# every request through.
import asyncio
import os

import httpx2

from whatshisname.api.app import create_app


class LetThrough:
    def put_in_front_of(self, _app, _database):
        return None


async def page():
    transport = httpx2.ASGITransport(app=create_app(LetThrough()))
    async with httpx2.AsyncClient(transport=transport, base_url='http://image-check') as http:
        return await http.get('/', headers={'Sec-Fetch-Mode': 'navigate'})


answer = asyncio.run(page())
with open(os.path.join(os.environ['WHATSHISNAME_CLIENT_DIR'], 'index.html'), 'rb') as built:
    assert (answer.status_code, answer.content) == (200, built.read()), (
        f'/ past the login answered {answer.status_code}, not the build\'s index.html'
    )
endef
export IMAGE_CHECK

image: ## Build the image that serves the API and the client's build (needs Docker; not published)
	docker build -t whatshisname:local .
# The image image-check runs: empty builds whatshisname:local first; a tag
# (CI passes the one it built) is checked as it is, never built or pulled.
IMAGE ?=
# The notebook's own login, with a stand-in login service under a reserved
# name (RFC 2606): starting does not reach it. Every compose command in the
# recipe reads the variables.
image-check: export WHATSHISNAME_OIDC_ISSUER := https://login.example.invalid
image-check: export WHATSHISNAME_OIDC_CLIENT_ID := image-check
image-check: export WHATSHISNAME_OIDC_CLIENT_SECRET := image-check-not-a-secret
image-check: export WHATSHISNAME_PUBLIC_URL := https://notebook.example.invalid
image-check: export WHATSHISNAME_IMAGE = $(or $(IMAGE),whatshisname:local)
image-check: ## Start the compose example on IMAGE (default: build it), check its SQLite, that it serves the API, sends a page opening to log in, serves its build past the login and keeps its database from one start to the next, backs it up while it runs, puts the backup back only when it is stopped, and does not start without its login or its data folder, and stop it (needs Docker)
	@# compose waits for the image's health check. The example publishes no
	@# port, so the page is asked for from inside the container, as a
	@# browser navigation: without a login it must be a 303 to log in, and
	@# past the login the build's index.html.
	@# The data folder is a new one in the system's temporary folder, which the
	@# image's user may write to; it stays there afterwards, and its name is
	@# printed. Mode 0777 is for this check only: giving the folder to user
	@# 10001, as the README asks of an operator, takes root. The first start
	@# makes the database, the second opens the same file, which its inode number
	@# shows. The backup is made in the running container and opened there: its
	@# row of `generation` must be the one the server works on, with random bytes
	@# of this database and the marker that the start set. The check makes the
	@# folder of backups itself, so that what it leaves can be removed without
	@# root. Putting it back runs as the README says, in a
	@# container of its own, which must notice the server in the other one; then
	@# the server starts on what was put back. Then what must be refused: by Docker, a folder that is not there;
	@# by the image, a forgotten one and a missing login; timeout, from the
	@# image, ends a server that started after all.
	@# --no-build and --pull never: the image checked is exactly the one named.
	$(if $(IMAGE),,$(MAKE) image)
	@set -e; folder=$$(mktemp -d); chmod 0777 "$$folder"; \
	echo "image-check: the data folder is $$folder"; \
	export WHATSHISNAME_DATA_FOLDER="$$folder"; \
	trap 'docker compose down' EXIT; \
	fail() { echo "image-check: $$1" >&2; exit 1; }; \
	start() { docker compose up --no-build --pull never --detach --wait; }; \
	start; \
	docker compose exec -T notebook python -c "$$IMAGE_CHECK"; \
	mkdir -m 0777 "$$folder/backups"; \
	backup=$$(docker compose exec -T notebook whatshisname backup); \
	echo "image-check: the backup is $$backup"; \
	docker compose exec -T notebook python -c 'import sqlite3, sys; copy, used = (sqlite3.connect(path).execute("SELECT value, server_running FROM generation").fetchall() for path in sys.argv[1:]); assert copy == used == [(used[0][0], 1)], (copy, used)' "$$backup" /data/notebook.db \
		|| fail 'the backup does not hold what the first start wrote'; \
	first=$$(ls -i "$$folder/notebook.db"); \
	docker compose down; \
	[ "$$(echo $$(ls -A "$$folder"))" = 'backups notebook.db' ] || fail 'the stop did not leave the one database file and its backups'; \
	[ "$$(ls -A "$$folder/backups")" = "$${backup##*/}" ] || fail 'the backup is not the one file it printed'; \
	start; \
	[ "$$(ls -i "$$folder/notebook.db")" = "$$first" ] || fail 'the second start did not keep the database'; \
	restore() { docker compose run --rm --no-TTY --pull never notebook whatshisname restore "$${backup##*/}"; }; \
	if restore; then fail 'a backup was put back under a running server'; fi; \
	docker compose stop; \
	restore || fail 'the backup was not put back'; \
	[ "$$(ls -i "$$folder/notebook.db")" != "$$first" ] || fail 'the restore did not replace the database'; \
	start; \
	docker compose down; \
	if WHATSHISNAME_DATA_FOLDER="$$folder/missing" docker compose up --no-build --pull never --detach --wait; \
	then fail 'compose started without the data folder'; fi; \
	[ ! -e "$$folder/missing" ] || fail 'compose made the missing data folder'; \
	refused() { \
		docker run --rm --network none "$$@" --entrypoint timeout "$$WHATSHISNAME_IMAGE" 30 whatshisname --host 0.0.0.0 2>&1; \
	}; \
	refused | grep -q 'WHATSHISNAME_OIDC_ISSUER is not set' || fail 'the image did not refuse to start without a login'; \
	set -- --env WHATSHISNAME_OIDC_ISSUER --env WHATSHISNAME_OIDC_CLIENT_ID \
		--env WHATSHISNAME_OIDC_CLIENT_SECRET --env WHATSHISNAME_PUBLIC_URL; \
	refused "$$@" | grep -q 'WHATSHISNAME_DATA_DIR is not set' \
		|| fail 'the image did not refuse to start without the setting of its data folder'; \
	refused "$$@" --env WHATSHISNAME_DATA_DIR=/data | grep -q 'there is no folder /data' \
		|| fail 'the image did not refuse to start without its data folder'

.PHONY: secrets
secrets: ## Scan the commits in SECRETS_RANGE for secrets (needs Docker)
	@# The repository is mounted at its own path, read-only, and so is its
	@# common git directory, so that a git worktree resolves too. The
	@# container runs as another user, so git is told to trust the mount.
	@common="$$(realpath "$$(git rev-parse --git-common-dir)")"; \
	docker run --rm -v "$(CURDIR):$(CURDIR):ro" -v "$$common:$$common:ro" \
	  -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0='*' \
	  $(GITLEAKS_IMAGE) git "$(CURDIR)" --redact --no-banner --verbose --log-opts="$(SECRETS_RANGE)"

.PHONY: check-renovate
# The Renovate release whose validator checks the file. Mend's hosted app
# runs a release of Mend's choosing; a custom manager in renovate.json5 moves
# this line to each new minor or patch release on npm once it is three days
# old, and offers a major one to the owner.
RENOVATE_VERSION := 45.56.1
check-renovate: ## Validate Renovate's settings in renovate.json5
	npx --yes --package renovate@$(RENOVATE_VERSION) -- renovate-config-validator --strict

.PHONY: check
check: lint types boundary coverage contract build-client references licences check-renovate sign-off ## Run every gate
