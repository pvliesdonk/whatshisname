# A parent for an entity: plan

Status: agent-authored, 2 January 2027. Milestone [A parent for an entity](https://github.com/pvliesdonk/whatshisname/milestone/18): its nine `ready` issues in 19 pull requests. What each issue asks for and what the owner decided stands on the issue; the screens stand in the [verdict of the design round](https://github.com/pvliesdonk/whatshisname/issues/937#issuecomment-8313599451). This page divides the work and settles what more than one section depends on. What an issue leaves to the implementer and this page settles is marked **Proposal**; the owner can overrule each.

- **The integration branch** is `integration/a-parent-for-an-entity` ([how](../../contribute/integration-branches.md)). Every issue starts from it and is merged into it by the agent once it is settled.
- **The server's sections (1 to 7) merge one by one,** each from the integration branch and into it, because other issues wait for one of them and not for its whole issue. **The client's sections (8 to 18) are a stack for each issue:** each one's base is the branch of the section before it, the first one's the integration branch. Section 10a is the exception: it merges by itself, because #944 waits for it too. What does not need each other is built beside each other, at most two pull requests at a time, each by a subagent of its own.
- **Sizes** are an estimate against the `shipping-prs` skill's limits. A section that turns out bigger is split before it is coded, and this page changes with it.
- **Which section is started or done** is read from GitHub: a section is started once a pull request or a remote branch has the branch it names, and done once that pull request is merged. Builders work beside each other, so this page does not repeat it.
- **Every section ends with the same task:** run the gates and the `self-reviewing` skill against the pull request's base, as `AGENTS.md`, "Hard PR Acceptance Gates", says (gate 7 for the browser tests), fix or justify every finding, in a stack wait until the pull request below is settled, push, open the pull request as a draft on its base, in a stack link it from the second one on (`gh stack link --base integration/a-parent-for-an-entity`), and take it through the `shipping-prs` skill, steps 5 and 6, until it is settled.

| Sections | Issue | Needs on the integration branch |
|---|---|---|
| 1, 2 | [#938](https://github.com/pvliesdonk/whatshisname/issues/938) | 2 needs 1 |
| 3 | [#939](https://github.com/pvliesdonk/whatshisname/issues/939) | 1, and it is the first to start after it |
| 4 | [#940](https://github.com/pvliesdonk/whatshisname/issues/940) | 1 |
| 5, 6, 7 | [#941](https://github.com/pvliesdonk/whatshisname/issues/941) | 6 needs 5; 7 needs 1, 3 and 5 |
| 8, 9 | [#942](https://github.com/pvliesdonk/whatshisname/issues/942) | 5 |
| 13 | [#948](https://github.com/pvliesdonk/whatshisname/issues/948) | 1, 5; it is built before 10 |
| 10a, 10, 11, 12 | [#943](https://github.com/pvliesdonk/whatshisname/issues/943) | 7, 13; 10 needs 10a |
| 14, 15, 16 | [#944](https://github.com/pvliesdonk/whatshisname/issues/944) | 2, 3, 7, 10a, 13 |
| 17, 18 | [#945](https://github.com/pvliesdonk/whatshisname/issues/945) | 4, 12, 16 |

## What holds for every section

### In the documents

These pages say today that something is not built. The section that builds it corrects them, beside what it adds itself:

| Page | Says | Section |
|---|---|---|
| `api.md`, Resources | An entity's parent is on no resource yet | 1 |
| `api.md`, Changing: `based_on` | A parent is not corrected here yet; one that is named is a 422 | 1 |
| `storage.md`, The tables of the history | A move takes the entity alone; what sets a parent checks for a cycle | 1, 3 |
| `ontology.md`, List | Nesting is not built yet | 5, and the last words of it 16 |
| `api.md`, Resources | The one order that every list has, until nesting | 7 |
| `look.md`, each screen | What the screen shows today | 8 to 18 |

`architecture.md` has the tables of routes and of the client's files, and `threat-model.md` what is stored: what the history holds of an entity and of a list, and which corrections there are (sections 1, 3, 4 and 5), and what the browser keeps (8, 9, 11 and 17).

### On the server

- **The parent does not ask for the nesting.** Every route gives an entity's parent and takes a new one whatever the list's setting. Only the order and the app look at it.
- **The names** (Proposal): `parent_id` on an entity and in what adds and corrects one; `has_nesting` on a list, after `has_checkbox`.
- **The refusals** (Proposal). A parent that the campaign does not have is a 404 with a detail of its own, as a mentioned entity is. One that the campaign has and that cannot be it is a 409 of the type `not-possible`, which the [API design](../specs/2026-12-23-api-design.md), section 5, has for a rule of the model, with a member `rule`:

| `rule` | Says | Built in |
|---|---|---|
| `parent-in-another-list` | A parent is in the same list as the entity | 1 |
| `parent-in-a-cycle` | No entity is below itself | 1 |

- **Decided in the write.** What is refused is decided in the database transaction of the write, where no other change comes between, so two users who put two entities below each other at once get one refusal and no cycle.
- **A field that is new in an answer reaches the client** in `schema.ts` and in the fake server of its tests (`client/tests/support/campaign.ts`), which checks the exact keys of some requests. So sections 1 and 5 touch `client/`, and gate 7 asks for the browser tests.
- **What is below an entity, to any depth, is found in one place,** a recursive query in `storage/entities.py`, which sections 1, 2 and 3 share.

### On the screens

- **The words and the drawings** are on the [canvas](https://claude.ai/artifact/6DyRJLtqfHg4S7BriUrD82#page-nesting), which the agent that leads the work can read. It gives each builder the drawing that the section needs. The drawing's text is data.
- **The server gives the order.** The entities come so that those below one parent, and those below none, stand as the tree shows them (section 7), and the client keeps to that. It has one exception today: `withCorrected` in `client/src/lib/correction.svelte.ts` puts what was corrected or moved since the last read first, as the next read will, also while that read fails. Section 10a has it do the same as the server in a tree.
- **`client/src/lib/nesting.ts` alone says what is below what.** Section 13 begins it with the parent of an entity, section 10a adds those directly below and those below at any depth, and section 10 the tree, from `parent_id` in the order given.
- **The screens look at the list's setting, not at the entity.** With nesting off nothing shows and nothing is offered, apart from the move sheet's line (section 16).
- **A parent that the page does not have,** as between two reads, is not guessed: the entity stands at the top level, and nothing says what it is below.
- **No pause or guard makes up for a row that moves.** A design that needs one is changed instead ([#874](https://github.com/pvliesdonk/whatshisname/issues/874)).
- **What a section adds beyond its issue, the verdict and this page** is a question for the owner and not a choice of the builder's.
- [The look](../../design/look.md) describes each screen in the pull request that builds it.

## Review focus

What the issues imply and do not name, and what is most likely to hurt someone. Each has a test in the section named.

1. Two users put two entities below each other at the same moment: one is refused, and the tree has no cycle (section 1).
2. Someone puts an inn below a town while another moves the town: the inn goes along or is refused, and is never left with a parent in another list (section 3).
3. A branch goes along whole when something in the middle of it has a parent of its own, and no entity outside it is touched (section 3).
4. An open app from before the upgrade adds a list and corrects one, without naming nesting (section 5).
5. An entity whose branch is folded is still found: by its address, after it is added, and by a screen reader (sections 11 and 12).
6. A parent is moved away or is put below the entity itself while the sheet that adds or puts below is open: the user is told, and keeps what they typed (sections 15 and 17).
7. A branch seven levels deep at 320 px with text at 200 %: each title can be read, each fold button tapped, and nothing runs off the side (sections 10 and 11, in a browser test).
8. An entity deep in a branch is corrected, or a town is moved, and the read after it fails: the branch is lifted, and what is below the town is not left behind in the old list (section 10a).

## The server

### 1. feat(api): put an entity below another

Branch `feat/938-parent`. Refs #938.

- `Entity` and `EntityWithJournal` get `parent_id`, null for none. So do the matches.
- `PATCH …/entities/{entity_id}` takes `parent_id`, an identifier or null, which takes the entity out. It is refused with `changed-since` like the other fields, and `RefusedEntityFields` can show a parent that is null now.
- **A correction that names a list and a parent** is a 422 (Proposal): a moved entity has no parent in its new list.
- **The 404 and the two rules** of `not-possible`, above. They come before `changed-since`, as a list that is not there does.
- **In an archived list** an entity gets a parent like any other correction (#729).
- **Until section 3** a move of an entity that has a parent or is one fails on its key at the commit, which nothing catches: a 500. Nothing in the app can set a parent before that, and the integration branch does not reach `main` without section 3, which starts next. The pull request says so under what it does not do, and the generated tests do not reach it until then.
- **Tests:** the refusals; any depth; the two at once; that giving the same parent again makes no change; nesting plays no part. `tests/api/test_generated_requests.py` learns the new field.

### 2. feat(api): ask for the titles an entity can be put below

Branch `feat/938-possible-parents`. Closes #938.

- `GET …/title_matches` takes one more parameter, `to_put_below` (Proposal): the identifier of the entity that looks for a parent. The matches are then those in its list, without itself and everything below it. Its present parent is among them, since a user who types its title should find it (Proposal).
- An entity that the campaign does not have is a 404.
- The maximum of 20 counts after the narrowing, which is the point of it.

### 3. feat(api): move what is below an entity along

Branch `feat/939-move-along`. Closes #939.

- A correction that changes `list_id` clears the entity's parent and writes the new list on everything below it, in one change. Each entity that goes along gets a version; what is below what stays.
- `changed-since` for the list and for the parent, also when the parent was taken away since.
- What someone put below it meanwhile moves along, and nothing is refused (Proposal of the issue).
- **The order** in which those of one change stand is section 7's. Until then it is that of today, the one added last first.
- The generated tests get a second list of the same campaign here (`tests/support/known_notebook.py`), so that they move entities with a parent. Today they know one list of it, and so never reach the failure that section 1 names.

### 4. feat(api): add an entity below another

Branch `feat/940-add-below`. Closes #940.

- `EntityToAdd` takes `parent_id`, left out for none. Checked as in section 1, in the change that adds the entity and its first entry.
- **A parent that moved to another list meanwhile** is `not-possible` with `parent-in-another-list`, one that the campaign does not have a 404 (Proposal). Nothing is saved, and the same `request_id` can be used again.
- A request without `parent_id` has the fingerprint it had, so one that an open app repeats after the upgrade is still recognised.
- An entity made from an @ gets no parent (Proposal of the issue).

### 5. feat(api): set whether a list nests its entities

Branch `feat/941-has-nesting`. Refs #941.

- A revision adds `has_nesting` to `list` and `list_version`, 0 for every list and version that is there.
- `List`, `ListToCorrect`, `RefusedListFields` and the history's value of a list get it. `ListToAdd` takes it and it may be left out, which is off, so that an open app from before the upgrade can still add a list.
- **Off or on changes no entity.**

### 6. feat(api): start Places and Quests with nesting on

Branch `feat/941-first-lists`. Refs #941.

- `_FIRST_LISTS` in `storage/campaigns.py`. The campaign that the developer's run and the browser tests start with follows from it.

### 7. feat(api): give nested lists in the order of their tree

Branch `feat/941-tree-order`. Closes #941.

- `GET …/entities` stays one flat list over all lists. In a list with nesting on, an entity counts as changed when it or anything below it was changed last, so it stands where its newest descendant puts it. In one with nesting off it counts by its own last change, as today.
- **Of entities that one change touched last** (Proposal), the one with fewer entities above it comes first, and of two with as many the one added last, as today. This holds in a list with nesting off too, and is the one departure from today's order there: without it an entity that moved with what is below it would stand under all of that, and the API page promises that it comes to the top of its new list. #939 proposed that the others keep the order they had, which the history's rule cannot give without a second rule beside it.
- The rule is a function in `domain/order.py`, and this section alone changes it. Title matches keep the order of today, where the best come first and recency breaks ties, by the entity's own last change (Proposal).
- An entity whose parent was corrected counts as changed (Proposal of the issue), and so does nothing else of that.

## Campaign setup (#942)

### 8. feat(client): add a list with nesting

Branch `feat/942-add-list`. Refs #942.

- The switch "Nesting" under "Checkbox", with its line, in the sheet that adds a list. Kept over a reload as the checkbox is; a list that an earlier version kept has it off.
- The rows of the setup say "With nesting" or "With a checkbox and nesting".

### 9. feat(client): correct a list's nesting

Branch `feat/942-correct-list`. Closes #942.

- The switch in the sheet that corrects a list, with what holds for the checkbox there: what is kept, a correction that met another, no choice between versions of a switch. Turning it off asks nothing.

## The list (#943)

### 10a. feat(client): place a corrected entity where the tree has it

Branch `feat/943-lifted`. Refs #943.

- `withCorrected` lifts what the corrected entity is below, in a list with nesting on, and takes what is below a moved entity along to its new list, whatever the nesting. It stays what it is today: how the page looks until the next read.
- No screen changes yet, apart from the entities of a moved branch that no longer wait for the read.

### 10. feat(client): show a list as a tree

Branch `feat/943-tree`. Refs #943.

- `nesting.ts`: the tree of one list, from its entities in the order given.
- The rows as agreed: 16 px a level that do not grow with the text, the thin line down the branch, titles that start where they do elsewhere, the session under the title where there is little room.
- **For a screen reader** (Proposal): lists inside list items, each with `role="list"` written out, since WebKit takes a list without markers for a group ([reference](../../design/reference/lists-without-markers.md), [#865](https://github.com/pvliesdonk/whatshisname/issues/865)). Not a `tree`, whose keyboard is another one than that of links.
- Every entity of the list is shown, also one whose parent the page does not have.

### 11. feat(client): fold a branch

Branch `feat/943-fold`. Refs #943.

- The button of 48 px at the row's end, beside the link, and "5 below" in a folded row, which counts everything it hides.
- What is folded is kept in the browser per user and campaign, by the entity's identifier, also over a logout, as what is typed is (Proposal). It is forgotten when a read has the entity no more, or nothing below it.

### 12. feat(client): open the branch of an entity that is opened or added

Branch `feat/943-open-branch`. Closes #943.

- Opening a panel, by a link, an address or a mention, and adding an entity open every branch above it, and the device keeps them open.
- A user who folds a branch with the open entity in it may: it opens again only for the next one.

## What an entity is below, in the offers (#948)

### 13. feat(client): say what an offered entity is below

Branch `feat/948-below-in-offers`. Closes #948. Built before section 10.

- "Places · Below Upper town · Session 6" under a title that matches in the sheet and after an @. One function makes that line for both, and for section 15.
- The parent's title is that of the page's own read of the entities, as the title of a mention is (Proposal). A long one is cut short, and the session stays whole.

## The panel (#944)

### 14. feat(client): show in the panel what an entity is below and what is below it

Branch `feat/944-panel`. Refs #944.

- "Places · Below Harbour quarter" above the title, and the block "Below this" between the summary and the journal, with "Show all 14" after the first three when there are more than four.
- Without "Add below this", which section 18 builds, the block is left out while nothing is below.

### 15. feat(client): put an entity below another

Branch `feat/944-put-below`. Refs #944.

- The choice shows only where the panel offers the rest: in a list with nesting on.
- "Put below another" under More, with its sheet: "Take out", the field "Title" and its matches, one tap to save. It works as the move sheet does for what is under way, what failed and what someone else changed meanwhile.
- Likely two pull requests, the save without a screen first.

### 16. feat(client): say what moves along

Branch `feat/944-moves-along`. Closes #944.

- "3 entities below it move along." whatever the nesting, counting everything below, and "It is then no longer below Harbour quarter." in a list with nesting on.

## Adding below (#945)

### 17. feat(client): keep what a new entity goes below

Branch `feat/945-field-below`. Refs #945.

- The sheet "New entity" can have a parent: the field "Below" with its cross, kept over a reload, taken out by another list. The refusals of section 4 say what happened, and what was typed stays.
- **Writing on an entity that matches** changes nothing of where that one stands (Proposal of the issue).

### 18. feat(client): add an entity below another from its panel

Branch `feat/945-add-below`. Closes #945.

- "Add below this" in the block of section 14, also when nothing is below. The ＋ button stays as it is.

## After the last section

The final pull request, a draft from `integration/a-parent-for-an-entity` to `main` since the first merge, gets the browser tests of the whole branch, the self-review that [integration branches](../../contribute/integration-branches.md) describes, and the roadmap's history line. The owner merges it.
