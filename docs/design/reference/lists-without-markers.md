---
type: Reference
title: "When a list without markers is no list to VoiceOver"
description: What WebKit tells a screen reader of a ul whose markers are taken away, and how it stays a list.
subject_version: "WebKit's source at 02a2c8eb of 28 December 2026; ARIA in HTML, W3C editor's draft, read 2026-12-31"
valid_for: "WebKit; read again when Safari is seen to announce a list without markers and without a role"
generated:
  by: process:researching-references
  at: 2026-12-31T19:55:24+01:00
verified:
  - by: process:researching-references
    at: 2026-12-31T19:55:24+01:00
stale_after: 2027-06-30T00:00:00+00:00
status: stable
sources:
  - id: webkit-list-role
    title: "WebKit's source at 02a2c8eb: determineListRoleWithCleanChildren and isListItemInNonListContainer (AccessibilityNodeObject.cpp)"
    resource: https://github.com/WebKit/WebKit/blob/02a2c8ebe82f267e963b3a0001e34380cb2c9ed1/Source/WebCore/accessibility/AccessibilityNodeObject.cpp
    accessed: 2026-12-31
  - id: html-aria
    title: "ARIA in HTML, W3C editor's draft: Avoid specifying redundant roles"
    resource: https://w3c.github.io/html-aria/
    accessed: 2026-12-31
  - id: mdn-list-style
    title: "MDN: list-style, Accessibility"
    resource: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/list-style
    accessed: 2026-12-31
---

# When a list without markers is no list to VoiceOver

## Scope

- Covers: which role WebKit gives a `ul` with `list-style: none`, and what a written-out `role="list"` does to that.
- Does not cover: what VoiceOver says, which nobody listened to, and other engines.
- Depended on by: `client/src/lib/view/Lists.svelte` and `client/src/lib/view/AllCampaigns.svelte`.

## Claims

- A `ul` or `ol` whose items show no marker becomes a group, not a list, unless it stands inside a navigation landmark. [source: webkit-list-role]
- MDN says the same of Safari and calls it intended. [source: mdn-list-style]
- With `role="list"` written on it, it is a list as soon as it has one item. [source: webkit-list-role]
- That holds for an `li` that is not laid out as a list item, such as one with `display: flex`: it keeps its role in a `ul` with that role, and is counted. [source: webkit-list-role]
- ARIA in HTML calls writing out an element's own role redundant in general, and names this as a case where authors can do so. [source: html-aria]
- No test here can see the difference: Testing Library and Playwright reckon the role from the markup, without regard to markers. `client/src/lib/view/Lists.svelte.test.ts` therefore holds the attribute itself, and so does `client/src/routes/[[campaign]]/campaigns/[[shown]]/every-campaign.svelte.test.ts`. [unverified] A look at Safari's accessibility inspector would show what the browser makes of it.

## Where this project departs from the subject

Nowhere on purpose. The other lists of the client without markers, such as those of the roster and of a list's entities, have no role written out yet.

## Not covered

What VoiceOver announces on a phone. Someone listening to Campaign setup would settle it.
