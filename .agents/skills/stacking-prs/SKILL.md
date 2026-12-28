---
name: stacking-prs
description: >-
  Use when work ships as several dependent pull requests: when asked to build stacked PRs or a stack, or when sizing a change splits it into more than one PR. Sets the plan's shape, the rule that each PR is settled before the next one starts, how the chain becomes a GitHub stack with or without the gh-stack extension, and the restack after a lower PR changes.
---

# Stacking pull requests

A stack is a chain of dependent pull requests, each based on the branch of the one below it, that GitHub lists as one stack and the owner merges at once. Chained bases alone are not a stack: until the chain is linked, each PR above the bottom one merges into the branch below it, not into `main` (`docs/design/reference/github-stacks.md`).

## 1. Plan the stack before the first edit

- Write the implementation plan with one section per PR, bottom first. Head each section with the PR's title, its branch, and its base: `main` for the bottom PR, the branch below for every other.
- Size each PR by the `shipping-prs` skill's "Size the change before coding" step.
- End every PR's section with this task: pass the gates in `AGENTS.md`, run the `self-reviewing` skill against the PR's base, fix or justify every finding, push, open the PR as a draft with the section's base, add it to the stack from the second PR on (step 3), and take it through the `shipping-prs` skill, steps 5 and 6, until it is settled.
- Mark a section done in the plan once its PR is settled. After a compaction, re-read the plan and resume at the first section not done.

## 2. Build one PR at a time

- Create a PR's branch only when the PR below is settled (the `shipping-prs` skill, step 6), and branch it from that PR's pushed branch. While the hosted review or CI below still runs, wait: start no work on the next PR, on a local branch either.
- With one subagent per PR, the same gate holds. The session that started them keeps the plan, waits for CI and the hosted review, sends each finding to the subagent that built that PR, and starts the next subagent once the PR is settled.
- Run the `self-reviewing` skill on each PR against its own base. A plan executor's own review step does not replace it, and one review over the whole stack is not a review of any PR in it.
- Write `Stacked on #<PR below>` in each PR body. Close each issue from the PR that completes it, and write `Refs #<issue>` in the PRs before that one.
- When a lower PR needs a change, commit it on that PR's branch, restack (step 4), and run `self-reviewing` again on each PR above before you push it: the `self-review` hook keys its record by commit, and a restack rewrites every commit above.

## 3. Make the chain a GitHub stack

Link the second PR to the first as soon as it is open, and add each later one when it opens. Use the first of these that works:

1. **The `gh-stack` extension**, when `gh extension list` names it or `gh extension install github/gh-stack` succeeds, and `gh api graphql -f query='{viewer{login}}'` is not refused. Follow the `gh-stack` skill's non-interactive rules where your agent has it.
   - Open a PR with `gh stack submit --auto`, then replace the title it made with a conventional commit and fill in the PR template. Always pass `--auto`, and never `--open`: without the first or with the second, PRs open as ready for review.
   - Link PRs that are open already with `gh stack link <bottom PR> <next PR> ...`.
2. **GitHub's REST API** (`docs/design/reference/github-stacks.md`, "Linking through the REST API"). Open each PR with the branch below as its base, then:

   ```bash
   gh api repos/OWNER/REPO/stacks --input - <<<'{"pull_requests": [<bottom PR>, <next PR>]}'
   gh api repos/OWNER/REPO/stacks/<stack number>/add --input - <<<'{"pull_requests": [<new PR>]}'
   ```

   The first call creates the stack and answers with its `number`; the second adds a PR on top.
3. **The owner, on the website.** Ask them to link the PRs, and name them from bottom to top.

Then check that `gh api repos/OWNER/REPO/pulls/<PR> --jq .stack` names the stack. The bottom PR can settle before the stack exists. From the second PR on, a PR that is not in the stack is not settled.

## 4. Restack

When a lower PR's branch gained commits, restack with `gh stack rebase --no-trunk`, which leaves `main` out of it, where the extension works. Otherwise use git, from the top branch of the stack: `git rebase --update-refs <that branch>`, which moves every branch in between along with the top one.

Then push each restacked branch, bottom first, each after its `self-reviewing` run: `git push --force-with-lease origin <branch>`.

When `main` moved, leave the stack as it is until every PR in it is settled (step 5).

### Recovery

After a partial merge GitHub points the lowest open PR at `main` and rebases the rest itself. Check that PR's base and commits first, and use these commands only when it did not. From the top branch of the stack:

```bash
git fetch origin
git rebase --update-refs --onto origin/main origin/<merged-branch>
gh pr edit <PR above it> --base main
```

After a squash merge, never rebase onto `main` without `--onto`: git replays the merged commits and conflicts with their squash. If `origin/<merged-branch>` is gone or no longer at the merged tip, pass the merged PR's last commit instead: `gh pr view <merged PR> --json headRefOid --jq .headRefOid`.

## 5. Hand the stack to the owner

When every PR is settled and GitHub lists them all as one stack, tell the owner that the whole stack can be merged at once, from the top PR, with a squash merge: `main` also allows a merge commit, which is not for a stack (`docs/contribute/repository-protection.md`). Never merge any of it yourself, with `gh stack merge` either.

If `main` moved, say that the stack needs one rebase first: the owner clicks "Rebase Stack" on the website, or asks you for it. When asked, run `git fetch origin main && git rebase --update-refs origin/main` from the top branch, or `gh stack rebase`, push as in step 4, and wait for green CI. The PRs stay settled and get no new hosted review (`docs/contribute/lifecycle.md`, "Pull request").
