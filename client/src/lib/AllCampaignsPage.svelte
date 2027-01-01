<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { onMount, untrack, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import type { Api } from '#lib/api/client.ts';
	import { AnyRoster } from '#lib/any-roster.svelte.ts';
	import type { CampaignReader } from '#lib/campaign.svelte.ts';
	import { EveryCampaign } from '#lib/every-campaign.svelte.ts';
	import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
	import { login, onShownAgain } from '#lib/login.svelte.ts';
	import { whyFailed } from '#lib/not-saved.ts';
	import { m } from '#lib/paraglide/messages.js';
	import AllCampaigns from '#lib/view/AllCampaigns.svelte';
	import { takeFocusAsLinesGo } from '#lib/view/as-lines-go.svelte.ts';
	import OneCampaign from '#lib/view/OneCampaign.svelte';
	import ScreenFrame from '#lib/view/ScreenFrame.svelte';

	/**
	 * Every campaign of the notebook, for an admin, part of them or not, and in its place the one that
	 * the address names, with its roster (docs/design/look.md, All campaigns and One campaign). It
	 * reads these as it opens them and as the page is shown again, and nothing of what a group wrote.
	 * Its route shows it to an admin alone.
	 */
	let {
		api,
		reader,
		kept,
		user,
		shown,
		onback,
		onbacktolist,
		nothing
	}: {
		/** The server. The same one for as long as the screen is there. */
		api: Api;
		/** Reads the user's own campaigns, and who they are. The same one for as long as the screen is there. */
		reader: CampaignReader;
		/** What the user typed and has not saved, on the other screens. */
		kept: KeptCampaigns;
		/** The admin's id. The same one for as long as the screen is there. */
		user: string;
		/** What the address gives for the id of a campaign, if anything; the notebook may have none with it. */
		shown: string | undefined;
		/** Called when Back is chosen on the list. */
		onback: () => void;
		/** Called when Back is chosen on one campaign. */
		onbacktolist: () => void;
		/** What an address shows that names nothing. */
		nothing: Snippet;
	} = $props();

	/** Read who the user is, by which this screen stays or goes: not once the login has ended, when that could only fail. */
	function readUser(): void {
		if (!login.ended) void reader.read();
	}
	/** Read the list, with the same exception. */
	function readList(): void {
		if (!login.ended) void every.read();
	}
	// A refusal has the user read again and never what was refused, or each would start the next one.
	const every = new EveryCampaign(
		untrack(() => api),
		readUser
	);
	/** The campaign that the address names, once the list has it. */
	const campaign = $derived(every.campaigns?.data.find(({ id }) => id === shown));
	const campaignId = $derived(campaign?.id);
	/** Its roster: one of its own for each campaign, and none once the list is gone. Refused it has the list read again, whose own refusal takes the name too; a list that is given has no such campaign any more. */
	const roster = $derived(
		campaignId === undefined ? undefined : new AnyRoster(api, campaignId, readList)
	);

	/** Read what shows, with the same exception. */
	function read(): void {
		if (login.ended) return;
		void every.read();
		void roster?.read();
	}
	onMount(readList);
	$effect(() => {
		const opened = roster;
		untrack(() => {
			if (!login.ended) void opened?.read();
		});
	});
	onMount(() =>
		onShownAgain(document, () => {
			kept.showAgain(user);
			readUser();
			read();
		})
	);

	/** Whether what the address names was read: then a read that fails leaves it. */
	const isRead = $derived((roster ? roster.members : every.campaigns) !== undefined);
	/** Why the last read failed; nothing once the login ended, which the layout says. Of a campaign's name, which is the list's, only once its roster is there. */
	const failure = $derived.by(() => {
		if (login.ended) return undefined;
		return roster ? (roster.failure ?? (isRead ? every.failure : undefined)) : every.failure;
	});
	const isReading = $derived((roster?.reading ?? false) || (every.reading && (isRead || !roster)));
	/** What to say of that, or of the read under way: of one that goes well nothing, once there is something to show. */
	const said = $derived.by(() => {
		if (isReading && (failure !== undefined || !isRead))
			return roster ? m.one_campaign_reading() : m.all_campaigns_reading();
		if (!failure) return undefined;
		const why = failure.reason === 'not-an-admin' ? undefined : whyFailed(failure);
		const notRead = roster ? m.one_campaign_not_read() : m.all_campaigns_not_read();
		return [isRead ? m.all_campaigns_behind() : notRead, why].filter(Boolean).join(' ');
	});

	let frame: { takeFocus: () => void } | undefined = $state();
	// Try again goes once a read went well, and its focus with it: for good, or for the one at the foot.
	takeFocusAsLinesGo(
		() => [failure !== undefined && !isRead, failure !== undefined && isRead],
		() => frame?.takeFocus()
	);

	let list: { focusRowOf: (campaign: string) => void } | undefined = $state();
	/** Gives focus to the row of a campaign, as once its Back led to the list. */
	export function focusRowOf(left: string): void {
		list?.focusRowOf(left);
	}

	const addressOf = (id: string) => resolve('/[[campaign]]/campaigns/[[shown]]', { shown: id });
</script>

{#snippet lines()}
	<!-- Kept while it is empty, so that what it says is announced. -->
	<div aria-live="polite">
		{#if said}<p class={{ 'type-body-medium': isRead }}>{said}</p>{/if}
	</div>
	{#if failure}
		<!-- Not disabled while it reads: that would take its focus, and choosing it
		     again starts over when the answer does not come. -->
		<Button variant={isRead ? 'text' : 'filled'} onclick={read}>
			{m.campaign_try_again()}
		</Button>
	{/if}
{/snippet}

{#if every.campaigns && shown !== undefined && !campaign}
	{@render nothing()}
{:else}
	{#if campaign}
		<!-- One of its own for each, which starts at its top and takes the focus. -->
		{#key campaign.id}
			<ScreenFrame
				bind:this={frame}
				title={campaign.name}
				backTo={m.one_campaign_back()}
				onback={onbacktolist}
				isCovered={false}
			>
				<OneCampaign {campaign} members={roster?.members?.data} {user} />
				{#if !isRead}<div class="unread">{@render lines()}</div>{/if}
			</ScreenFrame>
		{/key}
	{:else}
		<ScreenFrame bind:this={frame} title={m.all_campaigns()} {onback} isCovered={false}>
			{#if every.campaigns}
				<AllCampaigns bind:this={list} campaigns={every.campaigns.data} href={addressOf} />
			{:else}
				<div class="unread">{@render lines()}</div>
			{/if}
		</ScreenFrame>
	{/if}
	<!-- At the window's foot, under the part that scrolls, so that no row moves under a finger as it
	     comes. -->
	{#if isRead}<div class={{ foot: true, says: said !== undefined }}>{@render lines()}</div>{/if}
{/if}

<style>
	p {
		margin: 0;
	}

	.unread p {
		padding: 1rem;
	}

	/* The button alone: what is said has its own space around it. */
	.unread :global(button) {
		margin-inline: 1rem;
	}

	/* Clear of the phone's home bar. With large text on a narrow phone Try again goes under the text. */
	.foot.says {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: end;
		gap: 0.5rem;
		padding: 0.25rem 0.25rem calc(0.25rem + env(safe-area-inset-bottom)) 1rem;
		background-color: var(--m3c-surface-container);
	}

	.foot.says div {
		flex: 1 1 10rem;
	}
</style>
