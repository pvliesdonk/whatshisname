<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import ArchivedLine from '#lib/view/ArchivedLine.svelte';
	import BehindLine from '#lib/view/BehindLine.svelte';
	import Roster from '#lib/view/Roster.svelte';
	import ScreenBar from '#lib/view/ScreenBar.svelte';
	import { createApi } from '#lib/api/client.ts';
	import { BringBack } from '#lib/bring-back.svelte.ts';
	import type { CampaignContent, CampaignReader, OpenCampaign } from '#lib/campaign.svelte.ts';
	import { apiBaseUrl } from '#lib/config.ts';
	import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
	import { LastDone } from '#lib/last-done.svelte.ts';
	import { endLogin, login, onShownAgain } from '#lib/login.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * A campaign's roster: its members, the archived ones apart (docs/design/look.md, The roster).
	 * The same for an archived campaign, under the line that says so. All of it scrolls as one.
	 */
	let {
		reader,
		campaign: given,
		content,
		kept,
		onback
	}: {
		/** Reads the campaign. The same one for as long as this screen is there. */
		reader: CampaignReader;
		/** What it read of this campaign. The same one for as long as this screen is there. */
		campaign: OpenCampaign;
		/** The campaign as it was last read. */
		content: CampaignContent;
		/** What each user typed and has not saved, which waits here for the campaign's page. */
		kept: KeptCampaigns;
		/** Called when Back is chosen. */
		onback: () => void;
	} = $props();

	const api = createApi({
		baseUrl: apiBaseUrl(),
		onLoginEnded: endLogin,
		onCampaignGone: read,
		onCampaignArchived: read
	});
	// Always the same one, so nothing that is made with it has to follow it.
	const own = untrack(() => given);
	const titleId = $props.id();

	/** Whether another screen took this one's place, which then reads what became of what this one began. No state: nothing follows it. */
	let isGone = false;
	onDestroy(() => {
		isGone = true;
	});

	/** Read the campaign again: not once the login has ended, when that could only fail. */
	function read(): void {
		if (!login.ended && !isGone) void reader.read();
	}

	onMount(() =>
		onShownAgain(document, () => {
			kept.showAgain(content.user.id);
			read();
		})
	);

	const inUse = $derived(content.members.data.filter(({ archived }) => !archived));
	const archivedMembers = $derived(content.members.data.filter(({ archived }) => archived));

	/** Says that the campaign is in use again. */
	const lastDone = new LastDone(() => content);
	const bringBack = new BringBack(api, lastDone, {
		get content() {
			return own.content;
		},
		showInUse: (campaign) => {
			reader.broughtBack(campaign);
		},
		read: async () => {
			if (!login.ended && !isGone) await reader.read();
		}
	});
	// After each read: what was said of the campaign goes once the opposite is true.
	$effect(() => {
		const { archived } = content.campaign;
		untrack(() => {
			if (archived) lastDone.forgetBroughtBack();
			else bringBack.forget();
		});
	});

	/** Brings the campaign back. When this screen went meanwhile, the one that is there by then reads what became of it. */
	async function sendBringBack(): Promise<void> {
		await bringBack.send();
		if (isGone && !login.ended) await reader.readUnseen(own.id);
	}

	let main: HTMLElement | undefined = $state();

	/** Gives focus to the screen, unless something has it. */
	function takeFocus(): void {
		if (document.activeElement === document.body) main?.focus({ preventScroll: true });
	}
	onMount(takeFocus);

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
	<title>{m.screen_page_title({ screen: m.roster(), app: m.app_title() })}</title>
</svelte:head>

<BehindLine {isBehind} failure={reader.failure} onagain={read} />

<!-- Takes focus as it opens, so that a screen reader starts at its title and a keyboard at Back;
     it is no control, so it takes no ring. -->
<main bind:this={main} aria-labelledby={titleId} tabindex="-1">
	<ScreenBar {titleId} title={m.roster()} campaign={content.campaign.name} {onback} />
	<!-- Both are kept while they are empty, so that what they say is announced. -->
	<div aria-live="polite">
		{#if content.campaign.archived}
			<ArchivedLine
				saving={bringBack.saving}
				whyNot={bringBack.whyNot}
				onbringback={() => void sendBringBack()}
			/>
		{/if}
	</div>
	<div class="column">
		<div aria-live="polite">
			{#if lastDone.broughtBack}<p class="done">{lastDone.broughtBack}</p>{/if}
		</div>
		<p class="about type-body-medium">{m.roster_about()}</p>
		<Roster members={inUse} user={content.user.id} />
		{#if archivedMembers.length > 0}
			<h2 class="type-title-small">{m.roster_archived()}</h2>
			<Roster members={archivedMembers} user={content.user.id} />
		{/if}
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

	p,
	h2 {
		margin: 0;
	}

	.done {
		padding: 1rem;
	}

	.about {
		padding: 0.5rem 1rem;
		color: var(--m3c-on-surface-variant);
	}

	h2 {
		padding: 1.25rem 1rem 0.25rem;
		color: var(--m3c-on-surface-variant);
	}
</style>
