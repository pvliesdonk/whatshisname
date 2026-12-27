<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { EntryPart } from './types.ts';

	/**
	 * A text with its mentions, inside the paragraph its caller gives it: each mention is
	 * its entity's title in the accent, and a link where the caller has an address for it.
	 * One of an entity that is still to be made is no link, and has a dashed line under it.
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
		<span class={['mention', { unsaved: !part.newMention.isMade }]}>{part.newMention.title}</span>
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
		text-decoration: underline dashed;
		text-underline-offset: 0.2em;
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
