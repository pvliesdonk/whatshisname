<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import iconEdit from '@ktibow/iconset-material-symbols/edit-outline';
	import { Button, Icon } from 'm3-svelte';
	import { onDestroy, tick, untrack } from 'svelte';
	import CampaignScreen from '#lib/CampaignScreen.svelte';
	import { AddListState } from '#lib/add-list.svelte.ts';
	import ArchiveCampaignSheet from '#lib/view/ArchiveCampaignSheet.svelte';
	import BothTexts from '#lib/view/BothTexts.svelte';
	import CampaignSheet from '#lib/view/CampaignSheet.svelte';
	import ListSheet from '#lib/view/ListSheet.svelte';
	import Lists from '#lib/view/Lists.svelte';
	import { firstSessionOf, lineUnderNumber } from '#lib/campaign-numbers.ts';
	import type { ScreenProps } from '#lib/campaign-screens.ts';
	import { CorrectCampaignState } from '#lib/correct-campaign.svelte.ts';
	import { LastDone } from '#lib/last-done.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { ScreenReads } from '#lib/screen-reads.ts';

	/**
	 * A campaign's setup: its name and the number of its first session, as last read, with a pencil
	 * for the sheet that corrects these two, its lists in use, a button for the sheet that adds one, and
	 * a button that archives the campaign once the user was asked once more (docs/design/look.md,
	 * Campaign setup). An archived campaign's has the line that says so, and neither pencil nor buttons.
	 */
	let { reader, campaign: given, content, kept, onback }: ScreenProps = $props();

	// Always the same one. The prop gives what is open by then once the screen has gone.
	const own = untrack(() => given);
	const reads = untrack(() => new ScreenReads(reader, own));
	onDestroy(() => {
		reads.end();
	});
	const { api, read, seeThrough } = reads;
	const aboutId = $props.id();
	const listsId = `${aboutId}-lists`;
	/** Says that a list was added, or that the campaign is in use again. */
	const lastDone = new LastDone(() => content);
	/** The sheet that corrects the campaign's name and the number of its first session. */
	const correcting = new CorrectCampaignState(
		api,
		untrack(() => kept),
		lastDone,
		{
			get content() {
				return content;
			},
			read,
			close: () => sheet?.close()
		}
	);
	let sheet: { close: () => void; takeFocus: () => void } | undefined = $state();
	/** The sheet that adds a list. */
	const adding = new AddListState(
		api,
		untrack(() => kept),
		lastDone,
		{
			get content() {
				return content;
			},
			read,
			close: () => addSheet?.close()
		}
	);
	let addSheet: { close: () => void } | undefined = $state();
	/** Archives the campaign and brings it back. */
	const archiving = reads.archiving(lastDone);
	/** Whether the question whether to archive the campaign was put, and not left yet. */
	let asked = $state(false);
	const isAsking = $derived(asked && !content.campaign.archived);
	/** Whether the campaign is being archived, which waits for the others, or its name, its number or a list saved, which wait for that. */
	const saving = $derived(archiving.saving || correcting.saving || adding.saving);

	/** What the screen has in common with the campaign's other screens, which can take the focus. */
	let frame: { takeFocus: () => void } | undefined = $state();
	const takeFocus = () => frame?.takeFocus();
	/** The row with the pencil, while that is there. */
	let row: HTMLElement | undefined = $state();
	/** What the button that adds a list stands in, while it is there. */
	let add: HTMLElement | undefined = $state();
	/** What the button that archives the campaign stands in, while it is there. */
	let archive: HTMLElement | undefined = $state();

	/** After each read: a sheet with nothing corrected or typed in it goes once the campaign is archived, and so does the question. */
	function lookAgain(): void {
		const [correctingWent, addingWent] = [correcting.look(), adding.look()];
		const questionWent = asked && !isAsking;
		// It does not come back by itself once the campaign is in use again.
		if (questionWent) asked = false;
		if (correctingWent || addingWent || questionWent) void tick().then(takeFocus);
	}

	/** Opens the sheet that corrects the name and the number, unless the campaign is being archived. */
	function correct(): void {
		if (archiving.saving) return;
		archiving.forget();
		correcting.open();
	}

	/** Opens the sheet that adds a list, unless the campaign is being archived. */
	function addList(): void {
		if (archiving.saving) return;
		archiving.forget();
		adding.open();
	}

	/** Asks whether to archive the campaign, unless something of it is being saved. */
	function ask(): void {
		if (saving) return;
		archiving.forget();
		lastDone.forget();
		asked = true;
	}

	/** Gives focus to the button once the question has closed, also where a tap on it gave it none, or else to the screen. A try that is under way goes on. */
	async function leaveQuestion(): Promise<void> {
		asked = false;
		archiving.forget();
		await tick();
		archive?.querySelector('button')?.focus();
		takeFocus();
	}

	/** Gives focus to the pencil once the sheet has closed, also where a tap on it gave it none, or else to the screen. */
	async function leaveSheet(): Promise<void> {
		correcting.leave();
		await tick();
		row?.querySelector('button')?.focus();
		takeFocus();
	}

	/** Gives focus to the button once the sheet has closed, also where a tap on it gave it none, or else to the screen. */
	async function leaveAdding(): Promise<void> {
		adding.closed();
		await tick();
		add?.querySelector('button')?.focus();
		takeFocus();
	}

	// Once there is nothing to choose any more, as when another tab chose, both versions do not
	// open by themselves for a next time, and focus goes to the name if nothing has it.
	const isChoosing = $derived(correcting.versions !== undefined);
	$effect(() => {
		if (!isChoosing) return undefined;
		return () => {
			void tick().then(() => {
				correcting.stopChoosing();
				if (document.activeElement === document.body) sheet?.takeFocus();
			});
		};
	});
</script>

<CampaignScreen
	bind:this={frame}
	title={m.campaign_setup()}
	isNamedInBar={false}
	{reader}
	{content}
	{kept}
	{onback}
	{reads}
	{lastDone}
	{archiving}
	isCovered={isAsking || (correcting.inSheet ?? adding.inSheet) !== undefined}
	onread={lookAgain}
>
	<div class="row" bind:this={row}>
		<div class="words">
			<p class="type-body-large">{content.campaign.name}</p>
			<p class="type-body-medium number">{firstSessionOf(content.campaign)}</p>
		</div>
		{#if !content.campaign.archived}
			<Button
				variant="text"
				iconType="full"
				aria-label={m.campaign_edit()}
				aria-haspopup="dialog"
				aria-disabled={archiving.saving}
				onclick={correct}
			>
				<Icon icon={iconEdit} />
			</Button>
		{/if}
	</div>
	<h2 id={listsId} class="type-title-small">{m.campaign_lists()}</h2>
	<Lists lists={content.lists.data} labelledby={listsId} />
	{#if !content.campaign.archived}
		<div class="add" bind:this={add}>
			<Button
				variant="tonal"
				aria-haspopup="dialog"
				aria-disabled={archiving.saving}
				onclick={addList}
			>
				{m.list_add()}
			</Button>
		</div>
		<div class="archive" bind:this={archive}>
			<p class="type-body-medium" id={aboutId}>{m.campaign_archive_line()}</p>
			<Button
				variant="outlined"
				aria-haspopup="dialog"
				aria-describedby={aboutId}
				aria-disabled={saving}
				onclick={ask}
			>
				{m.campaign_archive()}
			</Button>
			<!-- What a sheet says while it is open: a phone's Back can close one during a save. Kept while
			     it is empty, so that what it says is announced. -->
			<div class="said type-body-medium" aria-live="polite">
				{#if !isAsking && !correcting.inSheet && !adding.inSheet}
					{#if saving}
						<p>{m.sheet_saving()}</p>
					{:else if archiving.whyNotArchived}
						<p>{archiving.whyNotArchived}</p>
					{/if}
				{/if}
			</div>
		</div>
	{/if}
</CampaignScreen>

{#if correcting.inSheet}
	<CampaignSheet
		bind:this={sheet}
		unsaved={correcting.inSheet.typed}
		numbers={lineUnderNumber(content.campaign, correcting.inSheet.typed)}
		notSaved={correcting.whyNot}
		onsave={() => void seeThrough(correcting.save())}
		oncancel={() => {
			correcting.discard();
		}}
		onclose={() => void leaveSheet()}
	/>
{/if}

{#if adding.inSheet}
	<ListSheet
		bind:this={addSheet}
		heading={m.list_add()}
		action={m.sheet_add()}
		ready={!adding.inSheet.isBlank}
		unsaved={adding.inSheet}
		nameTaken={adding.nameTaken}
		notSaved={adding.whyNot}
		onsave={() => void seeThrough(adding.save())}
		oncancel={() => {
			adding.discard();
		}}
		onclose={() => void leaveAdding()}
	/>
{/if}

{#if isAsking}
	<ArchiveCampaignSheet
		name={content.campaign.name}
		saving={archiving.saving}
		whyNot={archiving.whyNotArchived}
		onarchive={() => void seeThrough(archiving.archive())}
		onclose={() => void leaveQuestion()}
	/>
{/if}

{#if correcting.versions}
	<!-- A name and a number mention nothing. -->
	<BothTexts
		{...correcting.versions}
		entities={[]}
		onadd={() => void seeThrough(correcting.goOnWith('mine'))}
		onleave={() => void seeThrough(correcting.goOnWith('theirs'))}
		onclose={() => {
			correcting.stopChoosing();
		}}
	/>
{/if}

<style>
	.row {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		min-height: 3.75rem;
		padding: 0.25rem 1rem;
	}

	/* A button has a margin of its own around what shows of it, as Back has in the bar. */
	.row:has(:global(button)) {
		padding-inline-end: 0.25rem;
	}

	/* A long name wraps, and a word too long for the window breaks. */
	.words {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	p,
	h2 {
		margin: 0;
	}

	h2 {
		padding: 1.25rem 1rem 0.25rem;
		color: var(--m3c-on-surface-variant);
	}

	.add {
		padding: 0.75rem 1rem 0;
	}

	/* A line across, and under it what belongs to the button. */
	.archive {
		margin: 1rem 1rem 0;
		padding-block-start: 1rem;
		border-block-start: 1px solid var(--m3c-outline-variant);
		color: var(--m3c-on-surface-variant);
	}

	.archive > p {
		margin-block-end: 0.75rem;
	}

	.said > p {
		margin-block-start: 0.5rem;
	}

	.number {
		color: var(--m3c-on-surface-variant);
	}
</style>
