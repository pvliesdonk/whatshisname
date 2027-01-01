<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { CampaignForAdmin, Member } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Roster from './Roster.svelte';

	/**
	 * What an admin sees of one campaign, under its name: whether it is archived, whether they are
	 * part of it, and its roster, to read, the archived members apart. On a tablet it stands in a
	 * column in the middle, as the roster's own screen does.
	 */
	let {
		campaign,
		members,
		user
	}: {
		/** The campaign, of which it shows whether it is archived. */
		campaign: Pick<CampaignForAdmin, 'archived'>;
		/** Its members, in the server's order; none until they were read, when it says nothing of them. */
		members: readonly Member[] | undefined;
		/** The admin's id. */
		user: string;
	} = $props();

	const inUse = $derived(members?.filter(({ archived }) => !archived) ?? []);
	const archived = $derived(members?.filter((each) => each.archived) ?? []);
	const isPartOfIt = $derived(inUse.some(({ user_id }) => user_id === user));
</script>

{#if campaign.archived}<p class="archived type-body-medium">{m.campaign_archived()}</p>{/if}
{#if members}
	<div class="column">
		{#if !isPartOfIt}<p class="type-body-medium">{m.one_campaign_not_part()}</p>{/if}
		<h2 class="type-title-small">{m.roster()}</h2>
		{#if inUse.length > 0}
			<Roster members={inUse} {user} />
		{:else}
			<p class="type-body-medium">{m.all_campaigns_no_members()}</p>
		{/if}
		{#if archived.length > 0}
			<h2 class="type-title-small">{m.one_campaign_archived_members()}</h2>
			<Roster members={archived} {user} />
		{/if}
	</div>
{/if}

<style>
	h2,
	p {
		margin: 0;
		color: var(--m3c-on-surface-variant);
	}

	p {
		padding-inline: 1rem;
	}

	h2 {
		padding: 1.25rem 1rem 0.25rem;
	}

	/* As the line that says so on a campaign's own screens. */
	.archived {
		padding-block: 1rem;
		background-color: var(--m3c-surface-container);
		color: var(--m3c-on-surface);
	}

	.archived + .column {
		padding-block-start: 0.5rem;
	}

	/* As wide as the roster's own screen has it on a tablet. */
	.column {
		max-width: 40rem;
		margin-inline: auto;
	}
</style>
