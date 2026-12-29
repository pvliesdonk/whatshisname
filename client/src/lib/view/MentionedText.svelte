<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import type { EntryPart } from './types.ts';

	/**
	 * A text with its mentions, inside the paragraph its caller gives it: each mention is
	 * its entity's title in the accent, and a link where the caller has an address for it.
	 * One of an entity that is still to be made is no link, and has a dashed line under it, and
	 * unseen words behind its title for a screen reader, which a copy of the text leaves out.
	 */
	let {
		parts,
		href
	}: {
		/** The text, cut at its mentions. */
		parts: readonly EntryPart[];
		/** The address of an entity's panel, given the entity's id; without it no mention is a link. */
		href?: ((entity: string) => string) | undefined;
	} = $props();
</script>

{#each parts as part, at (at)}
	{#if 'text' in part}
		{part.text}
	{:else if 'newMention' in part}
		{#if part.newMention.isMade}
			<span class="mention">{part.newMention.title}</span>
		{:else}
			<span class="mention unsaved">
				{part.newMention.title}<span class="unseen">{m.mention_not_made()}</span>
			</span>
		{/if}
	{:else if href}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- href is the caller's, which passes an address from resolve() -->
		<a class="mention" href={href(part.mention.id)}>{part.mention.title}</a>
	{:else}
		<span class="mention">{part.mention.title}</span>
	{/if}
{/each}

<style>
	/* A mention shows in the accent: the tint behind, its text on it (design page, section 6). */
	.mention {
		padding-inline: 0.25rem;
		border-radius: var(--m3-shape-extra-small);
		background-color: var(--m3c-primary-container);
		color: var(--m3c-on-primary-container);
		font-weight: 500;
		text-decoration: none;
		/* WebKit knows it by the prefixed name only (docs/design/reference/text-over-a-layer.md). */
		-webkit-box-decoration-break: clone;
		box-decoration-break: clone;
	}

	/* Its entity is not in the notebook before this text is; forced colours leave the line. */
	.unsaved {
		/* So that the unseen words scroll and are cut off with the text they are in. */
		position: relative;
		text-decoration: underline dashed;
		text-underline-offset: 0.2em;
	}

	/* On the page for a screen reader, without a place in the line; not in what a user selects
	   and copies, who did not see them (docs/design/reference/copying-text.md). */
	.unseen {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
		-webkit-user-select: none;
		user-select: none;
	}

	/* A ring of its own: m3-svelte draws one as a shadow, which forced colours take away. */
	.mention:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: 1px;
		animation: none;
	}

	/* They take the tint away too, and an underline then tells a link from the text around it. */
	@media (forced-colors: active) {
		a.mention {
			text-decoration: underline;
		}
	}
</style>
