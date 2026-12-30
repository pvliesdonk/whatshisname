---
description: "How to run a stack, a feature of several pull requests or a milestone on an integration branch and bring it to main in one pull request."
kind: how-to
---

# Integration Branches

An integration branch parks the pull requests of a stack, a feature or a
milestone until the whole is done, then brings it to `main` in one pull request.
So `main` never holds half a feature.

Use one for a feature, or any other single issue, that takes several pull
requests, as a stack or merged one by one, and for a milestone whose features
must reach `main` together. These go straight to `main`:

- A single pull request. Pull requests for unrelated issues each go on their
  own.
- One stack of at most three that holds the whole of the work. The owner merges
  it at once, so it leaves no half feature either, and an integration branch
  would only add a final pull request and its CI run.

A long stack gains a second thing. A conflict with `main` would mean a rebase
that rewrites every branch, with a CI run and a new self-review record for each;
an integration branch takes one merge instead.

## What this repository provides

- `integration/*` branches are protected: child pull requests need a green
  `CI Success`, and force pushes are blocked. Checks added to the main
  ruleset's `required_status_checks` are required only on the final pull
  request to `main`. See
  [Repository Protection](repository-protection.md).
- `ci.yml` and `codeql.yml` run on pull requests that target an
  `integration/*` branch, as on every pull request. Neither runs on a push
  to one: the final pull request's CI checks the branch itself.
- The hosted review (`claude-code-review.yml`) runs on the child pull
  requests. It leaves out the final one and the one that brings `main` in
  (step 4).
- The gates that compare with `main` take the siblings already on the branch
  along: changed-line coverage always, and `make sign-off` and `make secrets`
  when run locally. A sibling passed them on its way in, so this adds no
  findings of its own.
- CI runs the browser tests on none of these pull requests, nor on the final
  one: its next run is after that one merges. Locally they run once for the
  whole branch (step 5); `AGENTS.md`, Hard PR Acceptance Gates, 7, says which
  child pull requests run them as well.

How GitHub and git behave here, with sources:
[GitHub integration branches](../design/reference/github-integration-branches.md).

## Running work on an integration branch

1. **Create the branch** from `main`, on GitHub and not with `git push`: the
   pre-push hook asks for a recorded self-review of every branch tip a push
   sends, and the tip of `main` has none in a clone. Status checks are not
   enforced on branch creation.

    ```bash
    git fetch origin main
    gh api repos/OWNER/REPO/git/refs -f ref=refs/heads/integration/<name> -f sha="$(git rev-parse origin/main)"
    git fetch origin integration/<name>
    ```

    Then check that `git config user.email` is the address GitHub writes as
    author on squash commits of the account that opens the pull requests
    (`git log origin/main --format='%an <%ae>'` shows it). The squash commit
    has that account as its author and copies the sign-off from the pull
    request's commits
    ([reference](../design/reference/github-squash-sign-off.md)), so another
    identity passes `Sign-off` on each child and fails it on the final pull
    request. When it differs, ask the owner now, before anything is built.

2. **Open the final pull request** as soon as the integration branch holds a
   commit that `main` lacks, as a draft from
   `integration/<name>` to `main`. That is right after the first stack or
   pull request merges into it. Its CI runs against `main` on every push,
   so a conflict or a broken build shows up while it is small, and its diff
   is the branch's running total.

3. **Give each issue pull requests of its own on the integration branch**: a
   single one, a stack (the `stacking-prs` skill), or several that each target
   `integration/<name>` and merge one by one. `AGENTS.md`, "PR Discipline",
   says when two may be open at once. A stack's bottom pull request targets
   `integration/<name>`. A title still has to be a conventional commit: the
   squash commit carries it to `main` later.

    **The agent merges it once it is settled**
    ([lifecycle](lifecycle.md), "Pull request"), a stack whole and from its top
    pull request, so that work goes on while the owner is away. The next issue
    starts from the updated integration branch. Do not stack it on the previous
    issue: a change at the bottom would then cost a rebase, a CI run and a
    self-review for every pull request above.

    Right before the merge, check on GitHub that the pull request, or the
    bottom one of the stack, targets an `integration/` branch, and that every
    pull request to be merged is settled at its current head commit: it is no
    draft, `CI Success` is green on that commit, and its hosted review has come
    and every finding but the nits is fixed or answered. Leave a pull request
    whose hosted review never came to the owner, because the final pull request
    gets none either. Then merge that commit, with a squash merge:

    ```bash
    gh api -X PUT repos/OWNER/REPO/pulls/N/merge-async -f merge_method=squash \
      -f sha=<head commit of N> -F bypass_rules=false
    ```

    GitHub merges in the background, a stack's lower pull requests along with
    its top one ([reference](../design/reference/github-stacks.md)). Ask for
    the result with the `uuid` of the answer, until it is no longer `pending`;
    only `merged` means that it landed:

    ```bash
    gh api repos/OWNER/REPO/pulls/N/merge-async/<uuid>
    ```

    When GitHub refuses the merge, repair the cause or tell the owner; never
    bypass a rule. This permission ends at the integration branch: only the
    owner merges into `main`, and an agent never enables auto-merge.

    An agent product may refuse to merge unless its user asks for it in the
    session, whatever the repository's files say (not verified, #801). The
    owner can say it when starting one:

    > You may merge settled pull requests and stacks into `integration/<name>`,
    > but never into `main`.

    An agent that may not merge tells the owner which pull requests are
    settled, and goes on with an issue that does not need them.

    Write `Closes #N` in a child's body for each issue it completes, as in a
    pull request to `main`, and `Refs #N` for an issue it only advances. The
    child's own merge closes no issue, because its base is not the default
    branch, so the issue stays open. The body becomes the message of the
    child's squash commit, and GitHub closes the issue once that commit is on
    `main`, after step 5.

    Write a `Closes` line for the same issues in the final pull request's
    body too, and add to it as children merge. A reader finds them all there,
    and an issue still closes when a child's keyword was forgotten or its
    commit message was changed at the merge.

    GitHub reads the keyword wherever it stands. "Does not close #N", under
    what a pull request leaves out, closes that issue too: write "#N stays
    open" instead.

4. **Merge `main` in when needed; never rebase.** Bring `main` into the
   integration branch to resolve a conflict, and before the browser run of
   step 5 when `main` gained changes to `client/`, `src/` or `uv.lock` that the
   branch lacks, so that the run tests what will merge. What `main` gains after
   that run sends the branch back only for a conflict. It goes through a pull
   request of its own:

    ```bash
    git fetch origin
    git switch -C sync/<name> origin/integration/<name>
    git merge origin/main
    ```

    What the merge brings in was reviewed on its way into `main`, so this pull
    request gets no hosted review, and the size limits do not apply to it.
    Before each push, self-review what nobody has read yet: the conflicts the
    merge resolved by hand, and any commit added on top of the merge, to turn
    CI green for one. Git 2.36 and later shows both:

    ```bash
    git log --first-parent --remerge-diff -p origin/integration/<name>..sync/<name>
    ```

    Record that self-review, which the pre-push hook asks for. Then push the
    branch, and open the pull request from `sync/<name>` into
    `integration/<name>`:

    ```bash
    git push -u origin sync/<name>
    ```

    It is settled on green CI and that self-review. The agent then merges it as
    in step 3, without a hosted review to wait for and with `merge_method=merge`, so that the ancestry of `main` is
    kept.

    A rebase rewrites every child commit already on the branch, so each open
    child pull request would suddenly show its siblings' changes as its own,
    and the reviewed commits would no longer exist. A merge keeps them, and
    it records any conflict resolution where a reviewer can find it.

5. **Finish with a merge commit.** Before merging the final pull request,
   check that no child pull request is still open: once the merged branch is
   deleted, GitHub retargets open children to `main`. Merge `main` in first
   when step 4 asks for it. Then run `make test-browser` on the branch: for
   most children this is the first run. Repair a break with a further pull
   request into the branch, which restacks nothing; to find the child that
   brought it, run the failing test on the children's commits.
   Run `make test-browser` again after a repair. Once that run and the final pull request's CI are green and it is
   self-reviewed as below, the owner merges it with **Create a merge commit**,
   never with squash.

    A pull request for one issue is squashed to drop its small fixes and
    review rounds, which leaves one commit on `main` per clearly defined piece
    of work. Squashing an integration branch of forty pull requests would
    throw exactly those commits away, and their `Closes` lines with them. The
    rules against orphan pull requests, several issues in one pull request and
    oversized pull requests exist so that each commit on `main` is such a
    piece; the merge commit keeps them.

    Every commit this brings to `main` is signed off: a squash commit carries
    the sign-offs of its pull request's commits
    ([reference](../design/reference/github-squash-sign-off.md)), and the
    `Sign-off` job checks them on the final pull request.

    The `merge-method` job in `ci.yml` (`scripts/check_merge_method.py`) fails
    on a push to `main` when a new commit on `main` is a merge commit whose
    pull request did not come from an `integration/*` branch.

6. **Delete the branch** through GitHub, and only after its final pull
   request has merged. Before that, deleting it closes every pull request
   associated with it.

## Reviewing the final pull request

The final pull request gets no hosted review: its whole diff against `main`
is too large to review, and each child was reviewed, at a size that can be, on
its way in. It is settled on green CI and on a self-review (the
`self-reviewing` skill) of what the children's reviews could not see:

- **Conflict resolutions.** Each merge of `main` into the branch may have
  resolved conflicts by hand. Git 2.36 and later shows exactly those
  resolutions, and nothing else:

    ```bash
    git log --remerge-diff --merges origin/main..origin/integration/<name>
    ```

- **Semantic conflicts.** Changes on `main` that merged cleanly but break an
  assumption the work relies on. The final pull request's CI is the
  mechanical check, against `main` as it was when that run started; the
  self-review is the other.
- **The work as a whole.** Whether the children fit together, and whether
  docs, configuration and migration notes describe the finished result
  rather than an intermediate step.
- **The `Closes` lines.** The final pull request's body lists every issue the
  branch completes. This lists the ones its children close with a keyword and
  `#N`, and errs on the side of listing too much:

    ```bash
    git log --no-merges --format=%B origin/main..origin/integration/<name> |
      grep -ioE '(close[sd]?|fix(e[sd])?|resolve[sd]?):? +#[0-9]+'
    ```

  An issue that is only in this list closes too. Add it to the final body, or,
  when it should stay open, tell the owner to reopen it after the merge.

If the branch was rebased after all, the reviewed commits no longer exist
and GitHub's "changes since last review" view cannot be relied on. Compare the old series
with the new one instead, using the branch tip from before the rebase:

```bash
git range-diff <old-base>..<old-tip> origin/main..origin/integration/<name>
```

It pairs each old commit with its rewritten form and shows only the ones
whose content changed, which is what needs a fresh look.
