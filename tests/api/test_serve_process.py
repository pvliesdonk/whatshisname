# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the ``whatshisname`` command as a running process.

The in-process tests never pass through uvicorn, so only a real server can
show what uvicorn itself adds to an answer and writes in its access log.
That proxy headers are off is pinned by ``test_serve.py``, from the
arguments the command passes to uvicorn: nothing reads the client address a
forwarding header could set
(docs/design/reference/uvicorn-proxy-headers.md).
"""

import os
import queue
import re
import signal
import socket
import subprocess
import sys
import threading
import time
from contextlib import closing, contextmanager
from datetime import timedelta
from pathlib import Path
from typing import TYPE_CHECKING

import httpx2
import pytest

from tests.support.database import read_generation
from tests.support.revisions import Revisions
from whatshisname.api.login_sessions import LOGIN_SESSION_COOKIE
from whatshisname.api.serve import NO_CAMPAIGN_NO_ADMIN
from whatshisname.storage.engines import open_database
from whatshisname.storage.login_sessions import LoginSessions
from whatshisname.storage.revisions import make_database
from whatshisname.storage.users import find_or_add_user

if TYPE_CHECKING:
    from collections.abc import Iterator
    from typing import IO

pytestmark = pytest.mark.medium

STARTED = "Application startup complete"
START_TIMEOUT = 30.0
README = Path(__file__).parents[2] / "README.md"
COMMAND = str(Path(sys.executable).parent / "whatshisname")


def _free_port() -> int:
    """A port nothing listens on now."""
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return int(probe.getsockname()[1])


def _wait_for_start(server: subprocess.Popen[str]) -> None:
    """Read the server's log until it has started, or fail at the deadline.

    A thread reads the log line by line for as long as the server runs, so a
    line is never lost between the pipe and a buffer, and the pipe never
    fills while the test waits on the server.
    """
    assert server.stderr is not None
    lines: queue.Queue[str] = queue.Queue()
    threading.Thread(target=_read_lines, args=(server.stderr, lines), daemon=True).start()
    deadline = time.monotonic() + START_TIMEOUT
    while (left := deadline - time.monotonic()) > 0:
        try:
            line = lines.get(timeout=left)
        except queue.Empty:
            break
        if not line:  # the server ended before it started
            break
        if STARTED in line:
            return
    pytest.fail(f"whatshisname did not start within {START_TIMEOUT} s")


def _read_lines(stream: IO[str], lines: queue.Queue[str]) -> None:
    """Put each line of ``stream`` on ``lines``, then an empty one when it ends."""
    for line in stream:
        lines.put(line)
    lines.put("")


@pytest.fixture
def data_folder(tmp_path: Path) -> Path:
    """The folder the running server keeps its database in, empty before it starts."""
    folder = tmp_path / "data"
    folder.mkdir()
    return folder


@pytest.fixture
def server(data_folder: Path) -> Iterator[tuple[subprocess.Popen[str], str]]:
    """A running ``whatshisname`` on loopback, and its address."""
    with _running(data_folder) as running:
        yield running


@contextmanager
def _running(
    data_folder: Path, *, stdout: IO[str] | None = None
) -> Iterator[tuple[subprocess.Popen[str], str]]:
    """Run ``whatshisname`` on loopback, and give its address once it has started.

    Starting does not reach the login service. ``stdout`` takes uvicorn's
    access log; without it, the log goes where the test run's own output goes.
    """
    port = _free_port()
    with subprocess.Popen(  # noqa: S603 -- the project's own command, with fixed arguments
        [COMMAND, "--port", str(port)],
        env=_environment(data_folder),
        stdout=stdout,
        stderr=subprocess.PIPE,
        text=True,
    ) as process:
        try:
            _wait_for_start(process)
            yield process, f"http://127.0.0.1:{port}"
        finally:
            process.terminate()
            process.wait(timeout=START_TIMEOUT)


def _environment(data_folder: Path) -> dict[str, str]:
    """Only what the command needs.

    An inherited WHATSHISNAME_OIDC_ISSUER, FORWARDED_ALLOW_IPS or UVICORN_*
    would change what the test checks.
    """
    return {
        "PATH": os.environ["PATH"],
        "WHATSHISNAME_OIDC_ISSUER": "https://login.example.invalid",
        "WHATSHISNAME_OIDC_CLIENT_ID": "process-test",
        "WHATSHISNAME_OIDC_CLIENT_SECRET": "not-a-secret",
        "WHATSHISNAME_PUBLIC_URL": "https://notebook.example.invalid",
        "WHATSHISNAME_DATA_DIR": str(data_folder),
    }


def test_the_health_answer_does_not_name_the_server_software(
    server: tuple[subprocess.Popen[str], str],
) -> None:
    _, url = server
    with httpx2.Client(base_url=url) as http:
        health = http.get("/api/health")
    assert health.status_code == 200
    assert "server" not in health.headers


def test_the_access_log_has_each_request_without_its_query(
    data_folder: Path, tmp_path: Path
) -> None:
    # Only a real start shows it: uvicorn sets up its logging after serve has
    # added the filter (docs/design/reference/uvicorn-access-log.md).
    # The callback does not reach the login service: no login is in progress.
    log = tmp_path / "access.log"
    with (
        log.open("w", encoding="utf-8") as stdout,
        _running(data_folder, stdout=stdout) as (_, url),
        httpx2.Client(base_url=url) as http,
    ):
        http.get("/api/login/callback", params={"code": "s3cret", "state": "abc"})
        http.get("/api/campaigns/1/title_matches?typed=Mill")
        http.get("/api/health")

    lines = [re.sub(r"127\.0\.0\.1:\d+", "CLIENT", line) for line in log.read_text().splitlines()]
    assert lines == [
        'INFO:     CLIENT - "GET /api/login/callback HTTP/1.1" 400 Bad Request',
        'INFO:     CLIENT - "GET /api/campaigns/1/title_matches HTTP/1.1" 401 Unauthorized',
        'INFO:     CLIENT - "GET /api/health HTTP/1.1" 200 OK',
    ]


def test_a_login_session_outlives_a_restart(data_folder: Path) -> None:
    statuses = []
    session_id = ""
    for _ in range(2):
        with _running(data_folder) as (_, url), httpx2.Client(base_url=url) as http:
            # Logged in once, as the server would, whose login service does not exist.
            session_id = session_id or _log_in(data_folder)
            cookie = {"cookie": f"{LOGIN_SESSION_COOKIE}={session_id}"}
            statuses.append(http.get("/api/me", headers=cookie).status_code)

    assert statuses == [200, 200]


def _log_in(data_folder: Path) -> str:
    """Begin a login session in the database of a running server, and give its id."""
    with closing(open_database(data_folder / "notebook.db")) as database:
        alice = find_or_add_user(database, issuer="https://login.example.invalid", subject="a1b2")
        login_sessions = LoginSessions(database, idle=timedelta(days=7), absolute=timedelta(days=7))
        return login_sessions.begin(user_id=alice, name="Alice")


def test_a_stopped_server_has_closed_its_database(
    server: tuple[subprocess.Popen[str], str], data_folder: Path
) -> None:
    # SIGTERM, as `docker stop` sends it, after which nothing past uvicorn.run
    # runs. A database left open keeps its write-ahead log beside it.
    process, _ = server
    assert (data_folder / "notebook.db-wal").exists()

    process.terminate()
    process.wait(timeout=START_TIMEOUT)

    assert [path.name for path in data_folder.iterdir()] == ["notebook.db"]


@pytest.mark.parametrize(
    ("stop", "keeps"),
    [
        pytest.param(signal.SIGTERM, True, id="docker stop"),
        pytest.param(signal.SIGINT, True, id="Ctrl+C"),
        pytest.param(signal.SIGKILL, False, id="killed"),
    ],
)
def test_the_next_start_renews_the_generation_only_after_a_stop_that_was_not_clean(
    data_folder: Path, stop: signal.Signals, *, keeps: bool
) -> None:
    database = data_folder / "notebook.db"
    with _running(data_folder) as (process, _):
        before = read_generation(database)
        process.send_signal(stop)
        process.wait(timeout=START_TIMEOUT)

    with _running(data_folder):
        after = read_generation(database)

    assert (after == before) is keeps


def test_a_second_server_on_the_same_folder_does_not_start(data_folder: Path) -> None:
    with (
        _running(data_folder) as (_, url),
        subprocess.Popen(  # noqa: S603 -- the project's own command, with fixed arguments
            [COMMAND, "--port", str(_free_port())],
            env=_environment(data_folder),
            stderr=subprocess.PIPE,
            text=True,
        ) as second,
    ):
        _, told = second.communicate(timeout=START_TIMEOUT)
        with httpx2.Client(base_url=url) as http:
            assert http.get("/api/health").status_code == 200

    assert second.returncode == 1
    assert told.startswith("whatshisname: WHATSHISNAME_DATA_DIR: a server is already running")


def test_a_start_says_how_to_name_an_admin_in_the_words_of_the_readme(data_folder: Path) -> None:
    # In a process, since only there is standard error what an operator reads.
    told = subprocess.run(
        [
            sys.executable,
            "-c",
            "from whatshisname.api.serve import main; main([], run=lambda *_, **__: None)",
        ],
        env=_environment(data_folder),
        check=True,
        capture_output=True,
        text=True,
    ).stderr.splitlines()

    assert told == [f"whatshisname: {NO_CAMPAIGN_NO_ADMIN}"]
    assert told[0] in README.read_text(encoding="utf-8")


def test_an_upgrade_is_told_on_standard_error(data_folder: Path, tmp_path: Path) -> None:
    # In a process, since pytest sets up logging of its own. The login is one
    # that records nobody at the start.
    revisions = Revisions(tmp_path)
    revisions.add_generation()
    make_database(data_folder / "notebook.db", tmp_path)
    revisions.add("pass")
    program = (
        "import logging, sys; from pathlib import Path;"
        "from tests.support.login import WITHOUT_A_LOGIN_SESSION;"
        "from whatshisname.api import serve; from whatshisname.api.admins import Admins;"
        "made_for_the_test = Path(sys.argv[2]); real = serve.open_data_folder;"
        "serve.open_data_folder = lambda folder: real(folder, made_for_the_test);"
        "serve.serve(WITHOUT_A_LOGIN_SESSION,"
        # With an admin, so that no campaign is looked for: the test's database has none of them.
        " serve.NotebookSettings(Path(sys.argv[1]), Admins('', frozenset('a'))), host='', port=0,"
        " run=lambda *_, **__: logging.getLogger('another').warning('bare'))"
    )

    told = subprocess.run(  # noqa: S603 -- a fixed command
        [sys.executable, "-c", program, data_folder, tmp_path],
        check=True,
        capture_output=True,
        text=True,
    ).stderr.splitlines()

    assert len(told) == 4
    assert told[0].startswith("whatshisname: the database is at revision 1")
    assert told[2:] == ["whatshisname: the database is at revision 2 now", "bare"]
