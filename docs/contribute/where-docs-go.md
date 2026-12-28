---
description: "Which file or directory each kind of documentation belongs in."
kind: reference
---

# Where documentation goes

A change updates the documentation it touches in the same pull request
(`AGENTS.md`, "Documentation Discipline"). This page says where each kind
goes.

## At the repository root

| File | Holds |
|---|---|
| `README.md` | What the project is, how to install, run and deploy it, and how to set up for development |
| `CONTRIBUTING.md` | How to file issues and open pull requests, what a contribution needs to be accepted, the coding standards, and where fixes go |
| `SECURITY.md` | How to report a vulnerability, the response targets, and the supported versions |
| `CODE_OF_CONDUCT.md` | The Contributor Covenant and how to report a conduct matter |
| `GOVERNANCE.md` | Who decides, how decisions are recorded, and how a maintainer is added |
| `AGENTS.md` | Instructions for coding agents; `CLAUDE.md` only imports it |
| `REVIEW.md` | The rules a review applies, for the `self-reviewing` skill and the hosted reviewer |

## Under `docs/`

| Directory | Holds |
|---|---|
| `docs/design/` | The system as built: `architecture.md` (the entry point of the specification every change conforms to), a page per part of the product once it is built, `testing.md` (the decisions on tests), `threat-model.md`, and `roadmap.md`. Also `ontology.md`, the domain's terms, which governs words from the day a term is decided and so runs ahead of what is built |
| `docs/design/reference/` | Dated, sourced pages on how something outside the repository behaves (the `researching-references` skill) |
| `docs/decisions/` | Architecture decision records; `README.md` lists them |
| `docs/superpowers/` | Specs and plans written with an agent |
| `docs/contribute/` | How the project is run: repository protection, the [OpenSSF criteria map](openssf-criteria-map.md), [the lifecycle of work](lifecycle.md), [integration branches](integration-branches.md), this page |

## Elsewhere

- A public function's behaviour: its Google-style docstring, next to the
  code.
- A skill's procedure: its `SKILL.md` under `.agents/skills/`.
- Status, order and ownership of work: GitHub issues, milestones and
  issue dependencies, not a file.
