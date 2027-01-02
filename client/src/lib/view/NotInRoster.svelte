<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import type { User } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * Tells a user who is part of no campaign that they are not and whom to ask, in
	 * place of the lists, with the username by which others find them. While the
	 * notebook has no admin it also shows their identifier, which the operator needs
	 * to name one. An admin reads what they can do themselves, with the way to every
	 * campaign (docs/design/look.md, Part of no campaign).
	 */
	let {
		user,
		allCampaigns
	}: {
		/** Who is logged in, as the last read of the campaigns found them. */
		user: User;
		/** The address of every campaign of the notebook, from resolve(), for an admin alone. */
		allCampaigns?: string | undefined;
	} = $props();

	const headingId = $props.id();

	/** What became of the last Copy: a new object each time, so that it shows as a new element. */
	let said: { text: string } | undefined = $state.raw();

	// In the click itself, as Safari asks; without https there is no clipboard,
	// and a browser may refuse (docs/design/reference/copying-text.md).
	async function copy(): Promise<void> {
		said = undefined;
		try {
			await navigator.clipboard.writeText(user.subject);
			said = { text: m.not_in_roster_copied() };
		} catch {
			said = { text: m.not_in_roster_not_copied() };
		}
	}
</script>

<section aria-labelledby={headingId}>
	<h2 id={headingId} class="type-title-large">{m.in_no_campaign()}</h2>
	<p class="type-body-large">{m.in_no_campaign_what_to_do()}</p>
	{#if user.preferred_username !== null}
		<dl>
			<dt class="type-body-medium">{m.in_no_campaign_username()}</dt>
			<dd class="type-title-large">{user.preferred_username}</dd>
		</dl>
	{/if}
	{#if allCampaigns !== undefined}
		<div class="apart">
			<p class="type-body-large">{m.in_no_campaign_admin()}</p>
			<div class="to-all">
				<Button variant="tonal" href={allCampaigns}>{m.all_campaigns()}</Button>
			</div>
		</div>
	{/if}
	{#if !user.notebook_has_admin}
		<div class="apart">
			<p class="type-body-large">{m.in_no_campaign_no_admin()}</p>
			<div class="identifier">
				<code>{user.subject}</code>
				<Button variant="text" aria-label={m.not_in_roster_copy_label()} onclick={copy}>
					{m.not_in_roster_copy()}
				</Button>
			</div>
			<!-- Kept while it is empty, so that what it says is announced; a new element
			     for each Copy, so that the same words are announced again. -->
			<p class="type-body-medium" aria-live="polite">
				{#key said}<span>{said?.text}</span>{/key}
			</p>
		</div>
	{/if}
</section>

<style>
	/* Its end is the window's, clear of the phone's home bar. */
	section {
		box-sizing: border-box;
		flex: none;
		padding: 1.5rem 1rem calc(1.5rem + env(safe-area-inset-bottom));
	}

	h2,
	p,
	dl,
	dd {
		margin: 0;
	}

	h2 {
		margin-block-end: 0.5rem;
	}

	p,
	dt {
		color: var(--m3c-on-surface-variant);
	}

	dl {
		margin-block-start: 1rem;
	}

	dd {
		overflow-wrap: anywhere;
	}

	/* What is for an admin, or for the operator, under a line across. */
	.apart {
		margin-block-start: 1.5rem;
		border-block-start: 1px solid var(--m3c-outline-variant);
		padding-block-start: 1.5rem;
	}

	.to-all {
		display: flex;
		margin-block-start: 1rem;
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
		font-size: 0.875rem;
		line-height: 1.25rem;
		white-space: normal;
		overflow-wrap: anywhere;
		-webkit-user-select: all;
		user-select: all;
	}
</style>
