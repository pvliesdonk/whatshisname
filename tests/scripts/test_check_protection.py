# SPDX-FileCopyrightText: 2026 Peter van Liesdonk
# SPDX-License-Identifier: MIT
"""Tests of the script that compares live repository protection with its files."""

import io
import json
from pathlib import Path

import pytest
import yaml

from scripts.check_protection import Json, differences, evaluate, main
from tests.support.workflow_expressions import evaluated

ROOT = Path(__file__).resolve().parents[2]

SETTINGS: Json = {"allow_squash_merge": True, "allow_merge_commit": False}

RULESET: Json = {
    "name": "protect-main",
    "enforcement": "active",
    "rules": [
        {"type": "deletion"},
        {
            "type": "required_status_checks",
            "parameters": {"required_status_checks": [{"context": "CI Success"}]},
        },
    ],
}

# As GitHub returns it: the same rules in another order, with fields of its own.
LIVE_RULESET: Json = {
    "id": 7,
    "name": "protect-main",
    "enforcement": "active",
    "_links": {"self": {"href": "https://api.github.com/repos/o/r/rulesets/7"}},
    "rules": [
        {
            "type": "required_status_checks",
            "parameters": {
                "required_status_checks": [{"context": "CI Success", "integration_id": None}]
            },
        },
        {"type": "deletion"},
    ],
}

NO_MATCH_FOR_THE_CHECK_RULE = (
    'ruleset protect-main.rules: no live item matches {"type": "required_status_checks", '
    '"parameters": {"required_status_checks": [{"context": "CI Success"}]}}'
)

LIVE_SETTINGS: Json = {"name": "r", "allow_squash_merge": True, "allow_merge_commit": False}


@pytest.mark.small
def test_live_state_with_extra_fields_and_another_order_matches() -> None:
    assert evaluate(SETTINGS, [RULESET], LIVE_SETTINGS, [LIVE_RULESET]) == []


@pytest.mark.small
def test_a_setting_changed_by_hand_is_reported() -> None:
    live: Json = {"allow_squash_merge": True, "allow_merge_commit": True}

    assert evaluate(SETTINGS, [], live, []) == [
        "settings.allow_merge_commit: expected false, found true"
    ]


@pytest.mark.small
def test_a_missing_key_is_reported() -> None:
    assert differences({"a": 1}, {}, "x") == ["x.a: missing, expected 1"]


@pytest.mark.small
def test_an_unapplied_ruleset_is_reported() -> None:
    assert evaluate({}, [RULESET], {}, []) == ["ruleset protect-main: not applied"]


@pytest.mark.small
def test_a_live_ruleset_no_file_names_is_reported() -> None:
    assert evaluate({}, [], {}, [LIVE_RULESET]) == [
        "ruleset protect-main: live, but no file names it"
    ]


@pytest.mark.small
def test_a_required_check_added_by_hand_is_reported() -> None:
    live = json.loads(json.dumps(LIVE_RULESET))
    live["rules"][0]["parameters"]["required_status_checks"].append({"context": "Other"})

    assert evaluate({}, [RULESET], {}, [live]) == [
        (
            "ruleset protect-main.rules[required_status_checks].parameters.required_status_checks: "
            'expected [{"context": "CI Success"}], '
            'found [{"context": "CI Success", "integration_id": null}, {"context": "Other"}]'
        )
    ]


@pytest.mark.small
def test_a_rule_replaced_by_hand_is_reported() -> None:
    live = json.loads(json.dumps(LIVE_RULESET))
    live["rules"] = [{"type": "deletion"}, {"type": "non_fast_forward"}]

    assert evaluate({}, [RULESET], {}, [live]) == [NO_MATCH_FOR_THE_CHECK_RULE]


@pytest.mark.small
@pytest.mark.parametrize(
    ("expected", "live", "message"),
    [
        ({"a": 1}, [1], "x: expected an object, found [1]"),
        ([1], {"a": 1}, 'x: expected a list, found {"a": 1}'),
        ([1], [1, 2], "x: expected [1], found [1, 2]"),
        ("active", "evaluate", 'x: expected "active", found "evaluate"'),
        # Equal in Python, but not the same JSON value.
        (False, 0, "x: expected false, found 0"),
    ],
)
def test_a_value_of_another_shape_or_value_is_reported(
    expected: Json, live: Json, message: str
) -> None:
    assert differences(expected, live, "x") == [message]


@pytest.mark.small
@pytest.mark.parametrize(
    ("rulesets", "live", "kind", "error"),
    [
        ([{"target": "branch"}], [], TypeError, "a file ruleset has no name"),
        ([RULESET, RULESET], [], ValueError, "two file rulesets are named protect-main"),
        ([], {"name": "x"}, TypeError, "the live rulesets are not a list"),
    ],
)
def test_rulesets_that_cannot_be_matched_by_name_are_refused(
    rulesets: list[Json], live: Json, kind: type[Exception], error: str
) -> None:
    with pytest.raises(kind, match=error):
        evaluate({}, rulesets, {}, live)


def _files(root: Path) -> Path:
    """Write the settings and ruleset files under root, as the repository holds them."""
    (root / ".github/rulesets").mkdir(parents=True)
    (root / ".github/repository-settings.json").write_text(json.dumps(SETTINGS), encoding="utf-8")
    (root / ".github/rulesets/protect-main.json").write_text(json.dumps(RULESET), encoding="utf-8")
    return root


def _live(settings: Json, rulesets: Json) -> io.StringIO:
    """The live state as the workflow gives it on standard input."""
    return io.StringIO(json.dumps({"settings": settings, "rulesets": rulesets}))


@pytest.mark.medium
def test_main_reads_the_files_and_passes_when_they_match(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(root=_files(tmp_path), live=_live(LIVE_SETTINGS, [LIVE_RULESET])) == 0
    assert capsys.readouterr().out == "The live settings and 1 ruleset(s) match the files.\n"


@pytest.mark.medium
def test_main_fails_and_names_each_difference(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(root=_files(tmp_path), live=_live({"allow_squash_merge": True}, [])) == 1
    assert capsys.readouterr().err == (
        "settings.allow_merge_commit: missing, expected false\nruleset protect-main: not applied\n"
    )


@pytest.mark.medium
@pytest.mark.parametrize(
    ("content", "error"),
    [
        (None, "No such file or directory"),
        (b"{", "not JSON"),
        (b"\xff", "not JSON"),
    ],
)
def test_main_reports_a_file_it_cannot_use(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], content: bytes | None, error: str
) -> None:
    root = _files(tmp_path)
    ruleset = root / ".github/rulesets/protect-main.json"
    if content is None:
        (root / ".github/repository-settings.json").unlink()
    else:
        ruleset.write_bytes(content)

    assert main(root=root, live=_live(LIVE_SETTINGS, [])) == 2
    assert error in capsys.readouterr().err


@pytest.mark.medium
@pytest.mark.parametrize(
    ("live", "error"),
    [
        ("{", "the live state: not JSON"),
        ("[]", "the live state is not an object"),
        ('{"settings": {}, "rulesets": {"name": "x"}}', "the live rulesets are not a list"),
    ],
)
def test_main_reports_a_live_state_it_cannot_use(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], live: str, error: str
) -> None:
    assert main(root=_files(tmp_path), live=io.StringIO(live)) == 2
    assert error in capsys.readouterr().err


@pytest.mark.medium
def test_every_required_check_is_the_name_of_a_job_in_ci_on_a_pull_request() -> None:
    # A required check that no job reports blocks every merge, and the check
    # is named by the job's `name:`, so a renamed job must fail here.
    ci = yaml.safe_load((ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8"))
    # A check is named by the job's `name:`, or by its id when it has none.
    job_names = {
        evaluated(job.get("name", job_id), event="pull_request", ref="refs/pull/1/merge")
        for job_id, job in ci["jobs"].items()
    }
    required = [
        check["context"]
        for path in (ROOT / ".github/rulesets").glob("*.json")
        for rule in json.loads(path.read_text(encoding="utf-8"))["rules"]
        if rule["type"] == "required_status_checks"
        for check in rule["parameters"]["required_status_checks"]
    ]

    assert set(required) == {"CI Success"}
    assert set(required) <= job_names


# The repository setting that offers each merge method.
SETTING_OF_METHOD = {
    "squash": "allow_squash_merge",
    "merge": "allow_merge_commit",
    "rebase": "allow_rebase_merge",
}


@pytest.mark.medium
def test_every_ruleset_allows_the_two_merge_methods_the_repository_offers() -> None:
    # A pull request is squash-merged; an integration branch's final pull
    # request, and the one that brings main into it, take a merge commit
    # (docs/contribute/integration-branches.md).
    settings = json.loads((ROOT / ".github/repository-settings.json").read_text(encoding="utf-8"))
    offered = {m for m in ("squash", "merge", "rebase") if settings[SETTING_OF_METHOD[m]]}
    allowed = {
        path.stem: set(rule["parameters"]["allowed_merge_methods"])
        for path in (ROOT / ".github/rulesets").glob("*.json")
        for rule in json.loads(path.read_text(encoding="utf-8"))["rules"]
        if rule["type"] == "pull_request"
    }

    assert offered == {"squash", "merge"}
    assert allowed == {"protect-main": offered, "protect-integration-branches": offered}


# The GitHub Actions app (`gh api /apps/github-actions`), which reports CI's jobs.
GITHUB_ACTIONS_APP_ID = 15368


@pytest.mark.medium
def test_every_required_check_must_come_from_github_actions() -> None:
    # Unpinned, a required check is satisfied by a status of that name from
    # anyone who may post one, such as the Renovate app (#117). This holds the
    # files to the pin; check_protection.py compares the live ruleset with
    # them, so a pin dropped or changed live is reported there.
    pins = [
        check.get("integration_id")
        for path in (ROOT / ".github/rulesets").glob("*.json")
        for rule in json.loads(path.read_text(encoding="utf-8"))["rules"]
        if rule["type"] == "required_status_checks"
        for check in rule["parameters"]["required_status_checks"]
    ]

    assert pins
    assert set(pins) == {GITHUB_ACTIONS_APP_ID}


@pytest.mark.small
def test_a_list_matches_when_only_one_pairing_of_items_fits() -> None:
    # The first expected item fits both live items, the second only the first.
    expected: Json = [{"a": 1}, {"a": 1, "b": 2}]
    live: Json = [{"a": 1, "b": 2}, {"a": 1, "b": 3}]

    assert differences(expected, live, "x") == []


@pytest.mark.small
def test_one_live_item_is_not_matched_twice() -> None:
    expected: Json = [{"context": "CI Success"}, {"context": "CI Success"}]
    live: Json = [{"context": "CI Success"}, {"context": "Other"}]

    assert differences(expected, live, "x") == ['x: no live item matches {"context": "CI Success"}']


@pytest.mark.medium
def test_every_step_of_the_protection_workflow_fails_on_a_failed_pipe() -> None:
    # A step without an explicit shell runs `bash -e`, without pipefail: a
    # failed ruleset fetch inside `for ... | jq -s` would then pass unseen.
    # An explicit `shell: bash` runs `bash -eo pipefail`.
    workflow = yaml.safe_load(
        (ROOT / ".github/workflows/protection.yml").read_text(encoding="utf-8")
    )
    default = workflow.get("defaults", {}).get("run", {}).get("shell")
    shells = [
        step.get("shell", job.get("defaults", {}).get("run", {}).get("shell", default))
        for job in workflow["jobs"].values()
        for step in job["steps"]
        if "run" in step
    ]

    assert shells
    assert set(shells) == {"bash"}
