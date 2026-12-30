---
name: stacking-prs
description: >-
  Use when work ships as several dependent pull requests: when asked to build stacked PRs or a stack, or when sizing a change splits it into more than one PR. Sets the plan's shape, when the next PR may start and when it may be pushed, how the chain becomes a GitHub stack with or without the gh-stack extension, and the restack after a lower PR changes.
---

# Stacking pull requests

A stack is a chain of dependent pull requests, each based on the branch of the one below it, that GitHub lists as one stack and that merges at once. Chained bases alone are not a stack: until the chain is linked, each PR above the bottom one merges into the branch below it, not into `main` (`docs/design/reference/github-stacks.md`).

`AGENTS.md`, "PR Discipline", says when a stack goes on an integration branch instead of `main`; when you cannot tell yet whether three PRs will hold the whole of the work, use an integration branch. There, a stack holds one issue: merge it before you start the next issue that needs it (`docs/contribute/integration-branches.md`, step 3).

## 1. Plan the stack before the first edit

- Write the implementation plan with one section per PR, bottom first. Head each section with the PR's title, its branch, and its base: `main` or the integration branch the plan names for the bottom PR, the branch below for every other.
- Size each PR by the `shipping-prs` skill's "Size the change before coding" step.
- End every PR's section with this task: run the gates and the `self-reviewing` skill, against the PR's base, as `AGENTS.md`, "Hard PR Acceptance Gates", says, fix or justify every finding, wait until the PR below is settled, push, open the PR as a draft with the section's base, add it to the stack from the second PR on (step 3), and take it through the `shipping-prs` skill, steps 5 and 6, until it is settled.
- Mark a section started when its builder starts, and done once its PR is settled. After a compaction, re-read the plan and resume at the first section not done.

## 2. Build from the bottom up

- **With one subagent per PR**, start the next subagent once the PR below is self-reviewed and pushed, on a branch from that pushed branch and in a git worktree of its own. It need not wait for CI and the hosted review below, because the self-review leaves only a low chance of a change, and the subagent that built that PR still has the context to make it.
- **Push a PR only once the PR below is settled** (the `shipping-prs` skill, step 6), because a change below costs a restack and a full CI run for every PR already pushed above it, and no CI run for a local branch. So at most one PR below is unsettled.
- **When the PR below gains a commit before you push**, rebase your local branch on its pushed branch before your own self-review and full gate, so that both judge what you will push. When they ran already, rebase and run the review again; the full gate only after a conflict.
- **Building the stack alone, without subagents**, start the next PR only when the current one is settled, not on a local branch either, because once you have built a second you can no longer answer the review of the first.
- The session that started the subagents keeps the plan, waits for CI and the hosted review, sends each finding to the subagent that built that PR, and tells the subagent above when the PR below gained a commit and when it is settled.
- Run the `self-reviewing` skill on each PR against its own base. A plan executor's own review step does not replace it, and one review over the whole stack is not a review of any PR in it.
- Write `Stacked on #<PR below>` in each PR body. Close each issue from the PR that completes it, and write `Refs #<issue>` in the PRs before that one. A stack on an integration branch writes them the same way, and the final PR lists every `Closes` line as well.
- When a lower PR needs a change, commit it on that PR's branch, restack the pushed PRs above (step 4), and run `self-reviewing` again on each of them before you push it: the `self-review` hook keys its record by commit, and a restack rewrites every commit above.

## 3. Make the chain a GitHub stack

Link the second PR to the first as soon as it is open, and add each later one when it opens. Use the first of these that works:

1. **The `gh-stack` extension**, when `gh extension list` names it or `gh extension install github/gh-stack` succeeds, and `gh api graphql -f query='{viewer{login}}'` is not refused. Follow the `gh-stack` skill's non-interactive rules where your agent has it.
   - Open a PR with `gh stack submit --auto`, then replace the title it made with a conventional commit and fill in the PR template. Always pass `--auto`, and never `--open`: without the first or with the second, PRs open as ready for review.
   - Link PRs that are open already with `gh stack link <bottom PR> <next PR> ...`.
   - On an integration branch, pass `--base integration/<name>` to `gh stack link`, and to the `gh stack init` that starts a stack for `submit`. Without it both take `main` as the base, and `link` moves the bottom PR there.
2. **GitHub's REST API** (`docs/design/reference/github-stacks.md`, "Linking through the REST API"). Open each PR with the branch below as its base, then:

   ```bash
   gh api repos/OWNER/REPO/stacks --input - <<<'{"pull_requests": [<bottom PR>, <next PR>]}'
   gh api repos/OWNER/REPO/stacks/<stack number>/add --input - <<<'{"pull_requests": [<new PR>]}'
   ```

   The first call creates the stack and answers with its `number`; the second adds a PR on top.
3. **The owner, on the website.** Ask them to link the PRs, and name them from bottom to top.

Then check that `gh api repos/OWNER/REPO/pulls/<PR> --jq .stack` names the stack, and that the bottom PR still has the base the plan gives it. The bottom PR can settle before the stack exists. From the second PR on, a PR that is not in the stack is not settled.

## 4. Restack

This step is for PRs that are pushed already; a local branch above them follows step 2 and stays unpushed. When a lower PR's branch gained commits, restack with `gh stack rebase --no-trunk`, which leaves the stack's base out of it, where the extension works. Otherwise use git, from the top branch of the stack: `git rebase --update-refs <that branch>`, which moves every branch in between along with the top one. It skips, without an error, a branch that is checked out in another worktree: detach those worktrees first (`git -C <worktree> switch --detach`), and switch them back to their branch after.

Then push each restacked branch, bottom first, each after its `self-reviewing` run: `git push --force-with-lease origin <branch>`. A branch restacked without conflicts needs no full gate first, because CI runs it on the push.

When the branch the stack is based on moved, leave the stack as it is. Only a conflict with it, or GitHub refusing the merge, calls for a rebase, and only once every PR in the stack is settled (step 5). A stack on an integration branch is not restacked when `main` moves.

### Recovery

After a partial merge GitHub points the lowest open PR at `main` and rebases the rest itself. Check that PR's base and commits first, and use these commands only when it did not. On an integration branch, `integration/<name>` stands for `main` in this section. From the top branch of the stack:

```bash
git fetch origin
git rebase --update-refs --onto origin/main origin/<merged-branch>
gh pr edit <PR above it> --base main
```

After a squash merge, never rebase onto `main` without `--onto`: git replays the merged commits and conflicts with their squash. If `origin/<merged-branch>` is gone or no longer at the merged tip, pass the merged PR's last commit instead: `gh pr view <merged PR> --json headRefOid --jq .headRefOid`.

## 5. Merge the stack, or hand it to the owner

A stack merges once every PR in it is settled and GitHub lists them all as one stack: whole, from the top PR, with a squash merge. `main` and `integration/*` also allow a merge commit, which is not for a stack (`docs/contribute/repository-protection.md`).

- **On an integration branch**, merge it yourself, then go on with the final PR and the next issue (`docs/contribute/integration-branches.md`, steps 2 and 3).
- **On `main`**, tell the owner that the whole stack can be merged. Never merge any of it yourself, with `gh stack merge` either.

A stack need not be up to date with the branch it is based on (`main` or `integration/<name>`). When it conflicts with that branch, or GitHub refuses the merge until it is rebased, it needs one rebase first. On `main`, say so: the owner clicks "Rebase Stack" on the website, or asks you for it. On an integration branch, or when asked, run `git fetch origin <base> && git rebase --update-refs origin/<base>` from the top branch, or `gh stack rebase`, push as in step 4, and wait for green CI. The PRs stay settled and get no new hosted review (`docs/contribute/lifecycle.md`, "Pull request").
