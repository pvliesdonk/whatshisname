<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { CampaignForAdmin, Member } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import ArchivedLine from './ArchivedLine.svelte';

	/**
	 * What an admin sees of one campaign, under its name: that it is archived, with Bring back,
	 * whether they are part of it, and its roster, whose rows it is given with what archives it. On a tablet it stands
	 * beside the list of campaigns, and in a narrower window in a column in the middle.
	 */
	let {
		campaign,
		members,
		user,
		rows,
		bringBack,
		beside
	}: {
		/** The campaign, of which it shows whether it is archived. */
		campaign: Pick<CampaignForAdmin, 'archived'>;
		/** Its members, in the server's order; none until they were read, when it says nothing of them. */
		members: readonly Member[] | undefined;
		/** The admin's id. */
		user: string;
		/** The members' rows, the archived ones apart, with what changes them (RosterMembers.svelte), and under them what archives the campaign, once they are there. */
		rows: Snippet | undefined;
		/** Bringing it back: whether that is under way, why it failed, and what does it. None until that can be done. */
		bringBack: { saving: boolean; whyNot: string | undefined; onbringback: () => void } | undefined;
		/** Whether it stands in a pane beside the list, under a name that is a heading of level 2, and not under the page's own. */
		beside: boolean;
	} = $props();

	const inUse = $derived(members?.filter(({ archived }) => !archived) ?? []);
	const isPartOfIt = $derived(inUse.some(({ user_id }) => user_id === user));
</script>

<!-- Kept while it is empty, so that what it says is announced. -->
<div class={{ archived: campaign.archived, beside }} aria-live="polite">
	{#if campaign.archived}
		<ArchivedLine
			saving={bringBack?.saving ?? false}
			whyNot={bringBack?.whyNot}
			onbringback={bringBack?.onbringback}
		/>
	{/if}
</div>
{#if members}
	<div class={{ column: !beside }}>
		{#if !isPartOfIt}<p class="type-body-medium">{m.one_campaign_not_part()}</p>{/if}
		<svelte:element this={beside ? 'h3' : 'h2'} class="heading type-title-small">
			{m.roster()}
		</svelte:element>
		{#if inUse.length === 0}
			<p class="type-body-medium">{m.all_campaigns_no_members()}</p>
		{/if}
		{@render rows?.()}
	</div>
{/if}

<style>
	.heading,
	p {
		margin: 0;
		color: var(--m3c-on-surface-variant);
	}

	p {
		padding-inline: 1rem;
	}

	.heading {
		padding: 1.25rem 1rem 0.25rem;
	}

	.archived + div {
		padding-block-start: 0.5rem;
	}

	/* As wide as the roster's own screen has it. */
	.column {
		max-width: 40rem;
		margin-inline: auto;
	}

	/* In the pane, which has room around it. */
	.archived.beside {
		margin-block-start: 0.5rem;
		border-radius: 1rem;
	}
</style>
