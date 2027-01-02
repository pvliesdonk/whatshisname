<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { onMount, untrack, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import AnyCampaignChanges from '#lib/AnyCampaignChanges.svelte';
	import MakeCampaign from '#lib/MakeCampaign.svelte';
	import type { Api, Failure, Member, ReadEveryCampaignFailure } from '#lib/api/client.ts';
	import { AnyRoster } from '#lib/any-roster.svelte.ts';
	import type { CampaignReader, SaidOfArchived } from '#lib/campaign.svelte.ts';
	import type { NamedContent } from '#lib/correct-campaign.svelte.ts';
	import { EveryCampaign, type ListedCampaign } from '#lib/every-campaign.svelte.ts';
	import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
	import { login, onShownAgain } from '#lib/login.svelte.ts';
	import { whyFailed } from '#lib/not-saved.ts';
	import { m } from '#lib/paraglide/messages.js';
	import AllCampaigns from '#lib/view/AllCampaigns.svelte';
	import { takeFocusAsLinesGo } from '#lib/view/as-lines-go.svelte.ts';
	import ListAndPane from '#lib/view/ListAndPane.svelte';
	import OneCampaign from '#lib/view/OneCampaign.svelte';
	import ScreenFrame from '#lib/view/ScreenFrame.svelte';

	/** Why a read failed, of the list or of a roster. */
	type Failed = Failure | ReadEveryCampaignFailure;

	/**
	 * Every campaign of the notebook, for an admin, part of them or not, with what makes another
	 * (MakeCampaign.svelte), and the one that the address names, with its name and its roster, which
	 * they change here (AnyCampaignChanges.svelte): in the list's place on a phone, and beside it from
	 * 840 px (docs/design/look.md, All campaigns and One campaign). It reads these as it opens them,
	 * after each change and as the page is shown again, and nothing of what a group wrote. Its route
	 * shows it to an admin alone.
	 */
	let {
		api,
		reader,
		kept,
		user,
		shown,
		onback,
		onbacktolist,
		onopen,
		nothing
	}: {
		/** The server. The same one for as long as the screen is there. */
		api: Api;
		/** Reads the user's own campaigns, and who they are. The same one for as long as the screen is there. */
		reader: CampaignReader;
		/** What the user typed and has not saved, here and on the other screens. */
		kept: KeptCampaigns;
		/** The admin's id. The same one for as long as the screen is there. */
		user: string;
		/** What the address gives for the id of a campaign, if anything; the notebook may have none with it. */
		shown: string | undefined;
		/** Called when Back is chosen on the list, also with a campaign beside it. */
		onback: () => void;
		/** Called when Back is chosen on one campaign in the list's place. */
		onbacktolist: () => void;
		/** Called with the id of a campaign that was made here, to open it. */
		onopen: (campaign: string) => void;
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
	/** Shows a campaign as archived or in use, as the server said after the list was read. */
	function showArchived(id: string, said: SaidOfArchived): void {
		every.showArchived(id, said);
	}
	/** The campaign that the address names, once the list has it. */
	const campaign = $derived(every.campaigns?.data.find(({ id }) => id === shown));
	const campaignId = $derived(campaign?.id);
	/** Its roster: one of its own for each campaign, and none once the list is gone. Refused it has the list read again, whose own refusal takes the name too; a list that is given has no such campaign any more. */
	const roster = $derived(
		campaignId === undefined ? undefined : new AnyRoster(api, campaignId, readList)
	);

	/** Read what shows, and wait for it, with the same exception. */
	async function readShown(): Promise<void> {
		if (!login.ended) await Promise.all([every.read(), roster?.read()]);
	}
	const read = () => void readShown();
	onMount(readList);
	$effect(() => {
		const opened = roster;
		untrack(() => {
			if (!login.ended) void opened?.read();
		});
	});
	// Also once a change ended that was sent before the screen with it went.
	let endedUnseen = untrack(() => reader.endedUnseen);
	$effect(() => {
		if (reader.endedUnseen === endedUnseen) return;
		({ endedUnseen } = reader);
		untrack(read);
	});
	onMount(() =>
		onShownAgain(document, () => {
			kept.showAgain(user);
			readUser();
			read();
		})
	);

	/** Whether the window has room for a campaign beside the list, Material's expanded width, as for an entity's panel beside its lists. */
	const wide = new MediaQuery('min-width: 840px');

	/** Whether what the address names was read: then a read that fails leaves it. */
	const isRead = $derived((roster ? roster.members : every.campaigns) !== undefined);
	/** Why that was not read; nothing once the login ended, which the layout says. */
	const notRead = $derived(isRead || login.ended ? undefined : (roster ?? every).failure);
	/** Whether the line at the foot has something to speak of: the list too, where that stands beside a campaign whose roster is not there. */
	const hasFoot = $derived(isRead || (wide.current && every.campaigns !== undefined));
	/** Why what was read could not be read again: the list, which has a campaign's name, or the roster. */
	const notReadAgain = $derived.by(() => {
		if (login.ended || !hasFoot) return undefined;
		return (roster?.members && roster.failure) ?? every.failure;
	});

	const whyOf = (failure: Failed) =>
		failure.reason === 'not-an-admin' ? undefined : whyFailed(failure);
	/** What to say where that is not there yet. */
	const saidOfNone = $derived.by(() => {
		if (isRead) return undefined;
		if ((roster ?? every).reading)
			return roster ? m.one_campaign_reading() : m.all_campaigns_reading();
		if (!notRead) return undefined;
		const what = roster ? m.one_campaign_not_read() : m.all_campaigns_not_read();
		return [what, whyOf(notRead)].filter(Boolean).join(' ');
	});
	/** What to say at the foot: of a read that goes well nothing. */
	const saidAtFoot = $derived.by(() => {
		if (!notReadAgain) return undefined;
		const readsRoster = roster?.members !== undefined;
		if (every.reading || (readsRoster && roster.reading))
			return readsRoster ? m.one_campaign_reading() : m.all_campaigns_reading();
		return [m.all_campaigns_behind(), whyOf(notReadAgain)].filter(Boolean).join(' ');
	});

	/**
	 * What a correction of the campaign starts from: its name, the number of its first session and the
	 * position, all of one read, or a name that someone else gave it meanwhile could be overwritten
	 * unseen. If the admin is part of it, that is the read of their own campaigns, which has the number:
	 * Campaign setup goes on with what is typed here.
	 */
	const startsFrom = $derived.by(() => {
		const own = reader.open.content;
		const mine = own?.campaigns.find(({ id }) => id === campaignId);
		if (own && mine) {
			const { name, first_session_number } = mine;
			return { named: { name, first_session_number }, campaignsPosition: own.campaignsPosition };
		}
		return {
			named: { first_session_number: null },
			campaignsPosition: every.campaigns?.position ?? ''
		};
	});
	/** What the sheets and controls need of the campaign, once all of it was read. */
	const content = $derived.by((): NamedContent | undefined => {
		const [members, admin] = [roster?.members, reader.user];
		if (!campaign || !members || admin?.id !== user) return undefined;
		const { named, campaignsPosition } = startsFrom;
		return {
			campaign: { ...campaign, ...named },
			campaignsPosition,
			members,
			user: admin
		};
	});
	let changes:
		| {
				nameControl: () => Snippet | undefined;
				rowsForScreen: () => Snippet | undefined;
				membersNow: () => readonly Member[] | undefined;
				bringBack: () => { saving: boolean; whyNot: string | undefined; onbringback: () => void };
				isCovering: () => boolean;
				done: () => string | undefined;
		  }
		| undefined = $state();
	/** The same while that is of the campaign that is open: it is bound a moment longer. */
	const changing = $derived(content && changes);
	const nameControl = $derived(changing?.nameControl());
	const memberRows = $derived(changing?.rowsForScreen());
	const bringBack = $derived(changing?.bringBack());
	/** The members for what is said over the rows, which goes by the same ones. */
	const membersNow = $derived(changing?.membersNow() ?? roster?.members?.data);
	let making:
		| { open: () => void; isCovering: () => boolean; saysMade: () => string | undefined }
		| undefined = $state();
	/** Whether a sheet lies over the screen. */
	const isCovered = $derived((making?.isCovering() ?? false) || (changing?.isCovering() ?? false));
	const done = $derived(changing?.done());
	/** That a campaign was made, where the list could not be read after that. */
	const madeSaid = $derived(every.failure && making?.saysMade());

	let frame: { takeFocus: () => void; isFocusFree: () => boolean } | undefined = $state();
	// Try again goes once a read went well, and its focus with it: for good, or for the one at the foot.
	// Bring back goes with the line that it is in, and the button of the empty notebook once that has a
	// campaign.
	takeFocusAsLinesGo(
		() => [
			notRead !== undefined,
			notReadAgain !== undefined,
			campaign?.archived ?? false,
			every.campaigns?.data.length === 0
		],
		takeFocus
	);

	let beside: { takeFocus: () => void; hasFocus: () => boolean } | undefined = $state();
	/** Gives focus to the campaign that is open, or to the list without one, unless something has it or a sheet lies over it. */
	export function takeFocus(): void {
		beside?.takeFocus();
		frame?.takeFocus();
	}

	/** Whether no control has the focus. */
	const isFocusFree = () => (beside?.hasFocus() ?? false) || (frame?.isFocusFree() ?? false);

	/** Whether no campaign has an id, as far as the list was read. */
	export function isNothing(id: string): boolean {
		return every.campaigns !== undefined && !every.campaigns.data.some((each) => each.id === id);
	}

	let list:
		| { focusRowOf: (campaign: string) => void; makeButton: () => HTMLElement | undefined }
		| undefined = $state();
	/** Gives focus to the row of a campaign, as once its Back led to the list. */
	export function focusRowOf(left: string): void {
		list?.focusRowOf(left);
	}

	const addressOf = (id: string) => resolve('/[[campaign]]/campaigns/[[shown]]', { shown: id });
</script>

{#snippet lines(said: string | undefined, failure: Failed | undefined, atFoot: boolean)}
	<!-- Kept while it is empty, so that what it says is announced. -->
	<div aria-live="polite">
		{#if said}<p class={{ 'type-body-medium': atFoot }}>{said}</p>{/if}
	</div>
	{#if failure}
		<!-- Not disabled while it reads: that would take its focus, and choosing it
		     again starts over when the answer does not come. -->
		<Button variant={atFoot ? 'text' : 'filled'} onclick={read}>
			{m.campaign_try_again()}
		</Button>
	{/if}
{/snippet}

{#snippet rows()}
	{#if every.campaigns}
		<AllCampaigns
			bind:this={list}
			campaigns={every.campaigns.data}
			href={addressOf}
			current={campaignId}
			onmake={() => making?.open()}
		/>
	{/if}
{/snippet}

{#snippet one(opened: ListedCampaign, beside: boolean)}
	<OneCampaign
		campaign={opened}
		members={membersNow}
		{user}
		rows={memberRows}
		{bringBack}
		{beside}
	/>
	{#if !isRead}{@render unread()}{/if}
{/snippet}

{#snippet unread()}
	<div class="unread">{@render lines(saidOfNone, notRead, false)}</div>
{/snippet}

{#if every.campaigns && shown !== undefined && !campaign}
	{@render nothing()}
{:else}
	{#if campaign && !wide.current}
		<!-- One of its own for each, which starts at its top and takes the focus. -->
		{#key campaign.id}
			<ScreenFrame
				bind:this={frame}
				title={campaign.name}
				backTo={m.one_campaign_back()}
				control={nameControl}
				onback={onbacktolist}
				{isCovered}
			>
				{@render one(campaign, false)}
			</ScreenFrame>
		{/key}
	{:else}
		{const isBeside = $derived(wide.current && (every.campaigns?.data.length ?? 0) > 0)}
		<ScreenFrame
			bind:this={frame}
			title={m.all_campaigns()}
			opened={campaign?.name}
			{onback}
			{isCovered}
			scrollsInParts={isBeside}
		>
			{#if isBeside}
				<ListAndPane bind:this={beside} list={rows} opened={campaign} control={nameControl}>
					{#if campaign}{@render one(campaign, true)}{/if}
				</ListAndPane>
			{:else if every.campaigns}
				{@render rows()}
			{:else}
				{@render unread()}
			{/if}
		</ScreenFrame>
	{/if}
	<!-- At the window's foot, under the part that scrolls, so that no row moves under a finger as it
	     comes. -->
	{#if hasFoot}
		<div class={{ foot: true, says: (done ?? madeSaid ?? saidAtFoot) !== undefined }}>
			<!-- Kept while it is empty, so that what it says is announced. -->
			<div aria-live="polite">
				{#if done}<p class="done type-body-medium">{done}</p>{/if}
				{#if madeSaid}<p class="done type-body-medium">{madeSaid}</p>{/if}
			</div>
			<div class={{ behind: saidAtFoot !== undefined }}>
				{@render lines(saidAtFoot, notReadAgain, true)}
			</div>
		</div>
	{/if}
	<!-- After the screen, which it lays its sheets over, and apart from the choice of its width, so
	     that a sheet stays as it is when that changes. -->
	<MakeCampaign
		bind:this={making}
		{api}
		{kept}
		{reader}
		{user}
		{shown}
		has={(id) => every.campaigns?.data.some((each) => each.id === id) ?? false}
		{readShown}
		button={() => list?.makeButton()}
		{takeFocus}
		{onopen}
	/>
	{#if content && campaign && every.campaigns}
		{#key content.campaign.id}
			<AnyCampaignChanges
				bind:this={changes}
				{content}
				listPosition={campaign.archivedPosition ?? every.campaigns.position}
				{showArchived}
				{kept}
				{reader}
				{readShown}
				frame={{ takeFocus, isFocusFree }}
				isBeside={wide.current}
			/>
		{/key}
	{/if}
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

	/* Clear of the phone's home bar. */
	.foot.says {
		padding: 0.25rem 0.25rem calc(0.25rem + env(safe-area-inset-bottom)) 1rem;
		background-color: var(--m3c-surface-container);
	}

	/* With large text on a narrow phone Try again goes under the text. */
	.behind {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: end;
		gap: 0.5rem;
	}

	.behind div {
		flex: 1 1 10rem;
	}

	/* A username is spelled as it was typed, also with more spaces than one in it. */
	.done {
		padding: 0.75rem 0.75rem 0.75rem 0;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}
</style>
