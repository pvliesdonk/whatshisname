# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of CI Success, the job that says whether a CI run passed.

They run the script of `.github/workflows/ci.yml` as the runner does, and read
the job's name and SonarQube's condition as GitHub does.
"""

import json
import os
import subprocess
from pathlib import Path

import pytest
import yaml

from tests.support.workflow_expressions import evaluated

CI = Path(__file__).resolve().parents[2] / ".github/workflows/ci.yml"

pytestmark = pytest.mark.medium


def _ci_success(
    *, event: str, ref: str, results: dict[str, str]
) -> subprocess.CompletedProcess[str]:
    """Run CI Success's script for a run in which every other gate succeeded.

    Args:
        event: The event that started the run.
        ref: The branch, tag or pull request it runs on, as `github.ref`.
        results: The gates that did not succeed, with their results.

    Returns:
        The script's exit code and output.
    """
    job = yaml.safe_load(CI.read_text(encoding="utf-8"))["jobs"]["ci-success"]
    assert results.keys() <= set(job["needs"])
    needs = {gate: {"result": results.get(gate, "success")} for gate in job["needs"]}
    # Without a `shell:`, the runner runs a step with `bash -e`.
    return subprocess.run(  # noqa: S603 -- the repository's own script
        ["bash", "-e", "-c", job["steps"][0]["run"]],  # noqa: S607 -- the runner's bash too comes from PATH
        env={
            "PATH": os.environ["PATH"],
            "NEEDS": json.dumps(needs),
            "EVENT": event,
            "REF": ref,
            "PR_AUTHOR": "",
            "PR_BRANCH": "",
        },
        capture_output=True,
        text=True,
        check=False,
    )


RUNS = pytest.mark.parametrize(
    ("event", "ref", "on_a_branch_by_hand"),
    [
        ("pull_request", "refs/pull/1/merge", False),
        ("push", "refs/heads/main", False),
        ("workflow_dispatch", "refs/heads/main", False),
        ("workflow_dispatch", "refs/heads/fix/1", True),
    ],
    ids=["pull-request", "main-by-push", "main-by-hand", "branch-by-hand"],
)


@RUNS
def test_only_a_run_by_hand_on_a_branch_has_a_name_that_no_ruleset_requires(
    event: str, ref: str, *, on_a_branch_by_hand: bool
) -> None:
    # Such a run reports on the same commit as the pull request, without the
    # gates it skips. test_check_protection.py holds the name that is required.
    name = yaml.safe_load(CI.read_text(encoding="utf-8"))["jobs"]["ci-success"]["name"]

    assert evaluated(name, event=event, ref=ref) == (
        "CI Success (by hand)" if on_a_branch_by_hand else "CI Success"
    )


@RUNS
def test_only_a_run_by_hand_on_a_branch_leaves_sonarqube_out(
    event: str, ref: str, *, on_a_branch_by_hand: bool
) -> None:
    condition = yaml.safe_load(CI.read_text(encoding="utf-8"))["jobs"]["sonar"]["if"]

    assert evaluated(condition, event=event, ref=ref) is not on_a_branch_by_hand


# What a run by hand skips, on any branch.
BY_HAND = {"pr-title": "skipped", "sign-off": "skipped", "merge-method": "skipped"}


def test_a_run_by_hand_on_a_branch_passes_without_sonarqube() -> None:
    run = _ci_success(
        event="workflow_dispatch", ref="refs/heads/fix/1", results=BY_HAND | {"sonar": "skipped"}
    )

    assert run.returncode == 0, run.stdout


@pytest.mark.parametrize(
    ("event", "ref", "skipped"),
    [
        ("workflow_dispatch", "refs/heads/main", BY_HAND),
        ("push", "refs/heads/main", {"pr-title": "skipped", "sign-off": "skipped"}),
        (
            "pull_request",
            "refs/pull/1/merge",
            {"merge-method": "skipped", "test-browser": "skipped"},
        ),
    ],
    ids=["main-by-hand", "main-by-push", "pull-request"],
)
def test_a_run_that_skipped_sonarqube_fails_anywhere_else(
    event: str, ref: str, skipped: dict[str, str]
) -> None:
    without_sonar = _ci_success(event=event, ref=ref, results=skipped | {"sonar": "skipped"})
    # The same run with SonarQube passes, so nothing else fails it.
    with_sonar = _ci_success(event=event, ref=ref, results=skipped)

    assert without_sonar.returncode == 1
    assert "Gate sonar did not pass (result: skipped)" in without_sonar.stdout
    assert with_sonar.returncode == 0, with_sonar.stdout


@pytest.mark.parametrize(
    ("gate", "result"),
    [("sonar", "failure"), ("coverage-server", "failure"), ("coverage-server", "skipped")],
)
def test_a_run_by_hand_on_a_branch_fails_on_any_other_gate_that_did_not_pass(
    gate: str, result: str
) -> None:
    run = _ci_success(
        event="workflow_dispatch",
        ref="refs/heads/fix/1",
        results=BY_HAND | {"sonar": "skipped"} | {gate: result},
    )

    assert run.returncode == 1
    assert f"Gate {gate} did not pass (result: {result})" in run.stdout
