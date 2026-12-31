<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import ArchivedLine from '#lib/view/ArchivedLine.svelte';
	import BehindLine from '#lib/view/BehindLine.svelte';
	import ScreenBar from '#lib/view/ScreenBar.svelte';
	import { ArchiveCampaign } from '#lib/archive-campaign.svelte.ts';
	import type { ScreenProps } from '#lib/campaign-screens.ts';
	import type { LastDone } from '#lib/last-done.svelte.ts';
	import { login, onShownAgain } from '#lib/login.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { ScreenReads } from '#lib/screen-reads.ts';
	import { stopSecondTaps } from '#lib/view/double-tap.ts';

	/**
	 * What every screen of a campaign beside its page has around what is its own: the bar with Back,
	 * the line that says that the campaign is archived, with Bring back, the one that says that it
	 * could not be read again, and what was done last. All of it scrolls as one. It reads the campaign
	 * again as the page is shown again, takes the focus as it opens and when the control that had it
	 * goes, and stops the second tap of two.
	 */
	let {
		title,
		isNamedInBar = true,
		reader,
		campaign: given,
		content,
		kept,
		onback,
		reads,
		lastDone,
		isCovered,
		onread,
		children
	}: ScreenProps & {
		/** The screen's heading, which the document's title has too. */
		title: string;
		/** Whether the bar has the campaign's name under that. Not on a screen whose first row says it. */
		isNamedInBar?: boolean;
		/** Reads the campaign for this screen. The same one for as long as the screen is there. */
		reads: ScreenReads;
		/** What was done last. The same one for as long as the screen is there. */
		lastDone: LastDone;
		/** Whether a sheet lies over the screen, which then takes no focus. */
		isCovered: boolean;
		/** Called as the screen opens and after each read of the campaign. */
		onread: () => void;
		/** What is the screen's own, under the bar and the lines. */
		children: Snippet;
	} = $props();

	// Always the same one. The prop gives what is open by then once the screen has gone.
	const own = untrack(() => given);
	const titleId = $props.id();

	onMount(() =>
		onShownAgain(document, () => {
			kept.showAgain(content.user.id);
			reads.read();
		})
	);

	const done = $derived(lastDone.ofMember ?? lastDone.broughtBack);
	const archiving = untrack(
		() =>
			new ArchiveCampaign(reads.api, lastDone, {
				get content() {
					return own.content;
				},
				show: (id, said) => {
					reader.showArchived(id, said);
				},
				read: reads.readAgain
			})
	);

	// After each read: what was said of the campaign goes once the opposite is true.
	$effect(() => {
		const { archived } = content.campaign;
		untrack(() => {
			if (archived) lastDone.forgetBroughtBack();
			archiving.look();
			onread();
		});
	});

	const stopSecondTap = stopSecondTaps();

	let main: HTMLElement | undefined = $state();

	/** Gives focus to the screen, unless something has it or a sheet lies over it. */
	export function takeFocus(): void {
		if (isCovered) return;
		if (document.activeElement === document.body) main?.focus({ preventScroll: true });
	}
	onMount(takeFocus);

	/** Whether no control has the focus: nothing has it, or the screen itself. */
	export function isFocusFree(): boolean {
		const has = document.activeElement;
		return has === document.body || has === main;
	}

	/** Whether it says that the campaign could not be read again. */
	const isBehind = $derived(reader.failed && !login.ended);
	// Bring back and Try again go with the line that they are in, and their focus with them.
	$effect.pre(() => {
		const lines = [content.campaign.archived, isBehind];
		if (lines.every(Boolean) || document.activeElement === document.body) return;
		void tick().then(takeFocus);
	});
</script>

<svelte:head>
	<title>{m.screen_page_title({ screen: title, app: m.app_title() })}</title>
</svelte:head>

<!-- A tap here can bring what changes something or throws it away under the finger. -->
<svelte:window onclickcapture={stopSecondTap} onkeydowncapture={stopSecondTap} />

<BehindLine {isBehind} failure={reader.failure} onagain={reads.read} />

<!-- Takes focus as it opens, so that a screen reader starts at its title and a keyboard at Back;
     it is no control, so it takes no ring. -->
<main bind:this={main} aria-labelledby={titleId} tabindex="-1">
	<ScreenBar
		{titleId}
		{title}
		campaign={isNamedInBar ? content.campaign.name : undefined}
		{onback}
	/>
	<!-- Both are kept while they are empty, so that what they say is announced. -->
	<div aria-live="polite">
		{#if content.campaign.archived}
			<ArchivedLine
				saving={archiving.saving}
				whyNot={archiving.whyNotBroughtBack}
				onbringback={() => void reads.seeThrough(archiving.bringBack())}
			/>
		{/if}
	</div>
	<div class="column">
		<div aria-live="polite">
			{#if done}<p class="done">{done}</p>{/if}
		</div>
		{@render children()}
	</div>
</main>

<style>
	/* It scrolls below the status bar, where nothing passes under that, and its end is clear of
	   the phone's home bar. */
	main {
		flex: 1;
		min-height: 0;
		margin-block-start: env(safe-area-inset-top);
		overflow-y: auto;
		padding-block-end: calc(1rem + env(safe-area-inset-bottom));
	}

	main:focus {
		outline: none;
		animation: none;
	}

	/* As wide as the canvas has it on a tablet. */
	.column {
		max-width: 40rem;
		margin-inline: auto;
	}

	/* A username is spelled as it was typed, also with more spaces than one in it. */
	.done {
		margin: 0;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
		padding: 1rem;
	}
</style>
