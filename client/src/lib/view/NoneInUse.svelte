<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	// m3-svelte's state layer, the m3-layer class its own list items take.
	import 'm3-svelte/etc/layer';
	import iconOpen from '@ktibow/iconset-material-symbols/chevron-right';
	import { Icon } from 'm3-svelte';
	import type { Campaign } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * Tells a user whose campaigns are all archived that none is in use, over a list of them, the
	 * newest first, in place of a campaign's lists (docs/design/look.md, None in use). Each is a
	 * link to its campaign's address.
	 */
	let {
		campaigns,
		href
	}: {
		/** The user's campaigns, in the server's order: as they were made. */
		campaigns: readonly Campaign[];
		/** The address of a campaign, given its id. */
		href: (campaign: string) => string;
	} = $props();

	const headingId = $props.id();
	const newestFirst = $derived([...campaigns].reverse());
</script>

<section aria-labelledby={headingId}>
	<h2 id={headingId} class="type-title-large">{m.none_in_use()}</h2>
	<p class="type-body-medium">{m.none_in_use_what_to_do()}</p>
	<ul aria-labelledby={headingId}>
		{#each newestFirst as { id, name } (id)}
			<li>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- href is the caller's, which passes an address from resolve() -->
				<a class="m3-layer" href={href(id)}>
					<span class="name type-body-large">{name}</span>
					<Icon icon={iconOpen} />
				</a>
			</li>
		{/each}
	</ul>
</section>

<style>
	/* Its end is the window's, clear of the phone's home bar. */
	section {
		box-sizing: border-box;
		flex: none;
		padding-block: 1.5rem calc(1.5rem + env(safe-area-inset-bottom));
	}

	h2,
	p {
		margin: 0;
		padding-inline: 1rem;
	}

	p {
		padding-block-start: 0.5rem;
		color: var(--m3c-on-surface-variant);
	}

	ul {
		margin: 1rem 0 0;
		padding: 0;
		list-style: none;
	}

	/* Full width on a phone; inset and rounded where the page sets these, as a list's rows. */
	li {
		margin-inline: var(--row-inset, 0);
	}

	a {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 4rem;
		padding: 0.5rem 1rem;
		border-radius: var(--row-corner, 0);
		color: inherit;
		text-decoration: none;
	}

	/* Keyboard focus as a ring inside the row, as on a list's. */
	a:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}

	.name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	a :global(svg) {
		flex: none;
		width: 1.25rem;
		height: 1.25rem;
		color: var(--m3c-on-surface-variant);
	}
</style>
