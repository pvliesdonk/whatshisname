<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * Tells a user who is part of no campaign that they are not, in place of the
	 * lists, with the identifier that whoever runs the notebook needs to add them
	 * (docs/design/look.md, Part of no campaign).
	 */
	let {
		subject
	}: {
		/** What the login service knows the user by, which the roster file takes. */
		subject: string;
	} = $props();

	const headingId = $props.id();

	/** What became of the last Copy: a new object each time, so that it shows as a new element. */
	let said: { text: string } | undefined = $state.raw();

	// In the click itself, as Safari asks; without https there is no clipboard,
	// and a browser may refuse (docs/design/reference/copying-text.md).
	async function copy(): Promise<void> {
		said = undefined;
		try {
			await navigator.clipboard.writeText(subject);
			said = { text: m.not_in_roster_copied() };
		} catch {
			said = { text: m.not_in_roster_not_copied() };
		}
	}
</script>

<section aria-labelledby={headingId}>
	<h2 id={headingId} class="type-title-medium">{m.in_no_campaign()}</h2>
	<p class="type-body-medium">{m.in_no_campaign_what_to_do()}</p>
	<div class="identifier">
		<code>{subject}</code>
		<Button variant="text" aria-label={m.not_in_roster_copy_label()} onclick={copy}>
			{m.not_in_roster_copy()}
		</Button>
	</div>
	<!-- Kept while it is empty, so that what it says is announced; a new element
	     for each Copy, so that the same words are announced again. -->
	<p class="type-body-medium" aria-live="polite">
		{#key said}<span>{said?.text}</span>{/key}
	</p>
</section>

<style>
	/* Its end is the window's, clear of the phone's home bar. */
	section {
		box-sizing: border-box;
		flex: none;
		padding: 1rem 1rem calc(1.5rem + env(safe-area-inset-bottom));
	}

	h2,
	p {
		margin: 0;
	}

	h2 {
		margin-block-end: 0.5rem;
	}

	p {
		color: var(--m3c-on-surface-variant);
	}

	.identifier {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-block-start: 0.5rem;
		/* As wide as on a phone, so that on a tablet Copy stays beside it. */
		max-width: 23.75rem;
		/* Copy stays on one line; the identifier beside it wraps. */
		white-space: nowrap;
	}

	/* A long identifier breaks anywhere, and one tap selects all of it. */
	code {
		flex: 1;
		min-width: 0;
		font-size: 0.8125rem;
		line-height: 1.25rem;
		white-space: normal;
		overflow-wrap: anywhere;
		-webkit-user-select: all;
		user-select: all;
	}
</style>
