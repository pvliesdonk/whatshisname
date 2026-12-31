<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import iconEdit from '@ktibow/iconset-material-symbols/edit-outline';
	import { Button, Icon } from 'm3-svelte';
	import { onDestroy, tick, untrack } from 'svelte';
	import CampaignScreen from '#lib/CampaignScreen.svelte';
	import BothTexts from '#lib/view/BothTexts.svelte';
	import CampaignSheet from '#lib/view/CampaignSheet.svelte';
	import type { ScreenProps } from '#lib/campaign-screens.ts';
	import { CorrectCampaignState } from '#lib/correct-campaign.svelte.ts';
	import { LastDone } from '#lib/last-done.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { ScreenReads } from '#lib/screen-reads.ts';

	/**
	 * A campaign's setup: its name, with a pencil for the sheet that corrects it, and the number of
	 * its first session, which it does not change yet, as last read (docs/design/look.md, Campaign
	 * setup). An archived campaign's has the line that says so, and no pencil.
	 */
	let { reader, campaign: given, content, kept, onback }: ScreenProps = $props();

	// Always the same one. The prop gives what is open by then once the screen has gone.
	const own = untrack(() => given);
	const reads = untrack(() => new ScreenReads(reader, own));
	onDestroy(() => {
		reads.end();
	});
	const { api, read, seeThrough } = reads;
	/** Says that the campaign is in use again. */
	const lastDone = new LastDone(() => content);
	/** The sheet that corrects the campaign's name. */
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

	/** What the screen has in common with the campaign's other screens, which can take the focus. */
	let frame: { takeFocus: () => void } | undefined = $state();
	const takeFocus = () => frame?.takeFocus();
	/** The row with the pencil, while that is there. */
	let row: HTMLElement | undefined = $state();

	/** After each read: a sheet with nothing corrected in it goes once the campaign is archived. */
	function lookAgain(): void {
		if (correcting.look()) void tick().then(takeFocus);
	}

	/** Gives focus to the pencil once the sheet has closed, also where a tap on it gave it none, or else to the screen. */
	async function leaveSheet(): Promise<void> {
		correcting.leave();
		await tick();
		row?.querySelector('button')?.focus();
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

	/** What to say of the first session: which number it has, or will have while there is none. */
	const firstSession = $derived.by(() => {
		const number = content.campaign.first_session_number;
		return content.latestSession
			? m.campaign_first_session({ number })
			: m.campaign_first_session_to_come({ number });
	});
</script>

<CampaignScreen
	bind:this={frame}
	title={m.campaign_setup()}
	isNamedInBar={false}
	{reader}
	campaign={own}
	{content}
	{kept}
	{onback}
	{reads}
	{lastDone}
	isCovered={correcting.inSheet !== undefined}
	onread={lookAgain}
>
	<div class="row" bind:this={row}>
		<div class="words">
			<p class="type-body-large">{content.campaign.name}</p>
			<p class="type-body-medium number">{firstSession}</p>
		</div>
		{#if !content.campaign.archived}
			<Button
				variant="text"
				iconType="full"
				aria-label={m.campaign_edit()}
				aria-haspopup="dialog"
				onclick={() => {
					correcting.open();
				}}
			>
				<Icon icon={iconEdit} />
			</Button>
		{/if}
	</div>
</CampaignScreen>

{#if correcting.inSheet}
	<CampaignSheet
		bind:this={sheet}
		unsaved={correcting.inSheet.typed}
		notSaved={correcting.whyNot}
		onsave={() => void seeThrough(correcting.save())}
		oncancel={() => {
			correcting.discard();
		}}
		onclose={() => void leaveSheet()}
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

	p {
		margin: 0;
	}

	.number {
		color: var(--m3c-on-surface-variant);
	}
</style>
