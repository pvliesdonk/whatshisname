---
name: refining
description: 'Turn a milestone into feature issues, or get a filed issue ready to build. Use this when asked to refine a milestone, epic or issue, to judge whether an issue is ready, to settle what a feature must do before work on it starts, or to put an issue''s open questions to the owner.'
---

# Refining

Two things to refine, one method: a whole milestone, or one filed issue that
comes up next or that the owner names. The states, the definition of ready
and what makes a question major are in `docs/contribute/lifecycle.md`; the
model and the stop rules are in the `roadmapping` skill. Read both first.

## The method

1. **Read what is there:** the issue or, for a milestone, its index entry, its
   acceptance, its closed research issues and the issues already filed in it.
2. **Look up the facts before you ask.** The evidence rule in `roadmapping`
   defers research while charting; refining is when it is done. A fact too
   big to look up now becomes a research issue.
3. **Put every major question to the owner** with the `grilling` skill, across
   the whole milestone at once. Without a major question, skip this step.
4. **Record the answers** as below.
5. **Label the issue `ready`** when it meets the definition of ready, and tell
   the owner. Otherwise its open questions stay on it, without the label.

## Recording answers

The body of the issue is the current truth. Correct whatever the answers
contradict, and keep three sections:

- **Decisions:** only what the owner answered or confirmed. Open each entry
  with the date and "the owner", and quote the owner where an answer changed
  your proposal. An entry without that opening is a proposal, not a decision.
- **Left to the implementer:** the smaller choices, with your proposal if you
  have one.
- **Open questions:** what still keeps the issue from `ready`.

Answers too long for an issue go on a page in `docs/superpowers/specs/`,
linked under Decisions. A term goes to the ontology and a decision that is
costly to reverse to `docs/decisions/`, each under its own rules.

What stands under Decisions as the owner's dated answer, on a `ready` issue,
is the owner's decision, so do not ask it again. When a major question
surfaces after the label, also halfway through the work, take `ready` off,
write the question under Open questions, and ask the owner before you build
on an answer.

## Refining a milestone

Refinement turns a milestone description into a set of feature issues. File
them with the `filing-issues` skill once the questions are answered; each
starts without `ready` until it meets the definition. This is ordinary agile
refinement, not a novel ceremony, and calling it what it is helps reviewers
know what they are looking at.

This is where the evidence rule is under most pressure, because you now have
to say something concrete per feature. Hold the line: features may be
incomplete and left without `ready`. They may not be invented.

- Use the repository's issue template if one exists. Read it first. Note that
  issue forms are enforced in the web UI only and are bypassed by
  `gh issue create`, so treat the template as a convention you follow
  deliberately, and never assume the fields are present when reading back.
- Set dependencies as you go (the `filing-issues` skill, step 5).
- **Check for blockers outside this milestone.** This is the single most
  commonly missed step, because you are looking at one milestone while the
  blocker sits in another. Weaving across milestones is normal and expected.
- **Check coverage against the acceptance criterion.** Would every feature
  here closing actually satisfy it? Decomposition loses things quietly, and
  this is the only moment the loss is cheap to spot. If there is a gap, add a
  feature or record the shortfall; do not edit the criterion to fit.
- Close the refinement issue only once that coverage check holds and every
  major question that can be answered now has been.
- Decide whether the milestone runs on an integration branch
  (`docs/contribute/integration-branches.md`); record the choice on the
  refinement issue, since it sets every PR's base branch. Each feature gets a
  stack or pull request of its own there, so record a dependency only where a
  feature really needs the other.
- Refinement may contradict the direction: you discover a feature here that
  blocks a feature in an already-refined milestone. This is not a failure, it
  is evidence overturning direction, and it is the event the roadmap exists to
  surface. The graph wins. Rewrite the argument in the index; never bend the
  graph to match the prose.

Then run the review in `../roadmapping/references/refinement-review.md` before finishing.

## Handing off

When an issue is `ready`, this skill is finished with it. Building it starts
with the `shipping-prs` skill, and with `superpowers:writing-plans` when that
is installed and the change needs a plan. `superpowers:brainstorming` is
optional and short: it starts from the recorded decisions and reopens none.
Do not try to be the whole methodology.
