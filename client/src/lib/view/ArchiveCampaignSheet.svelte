<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { m } from '#lib/paraglide/messages.js';
	import Sheet from './Sheet.svelte';

	/**
	 * The question before a campaign is archived, as the canvas draws "Archive the campaign": what
	 * that does, Cancel and Archive. Its caller takes it away once the campaign is archived. While
	 * that is under way it says so and stays open; when it failed it says why, and Archive tries
	 * again. It calls onclose when it closes: by Cancel, Esc or a tap on the scrim.
	 *
	 * Archive stands at the trailing end, clear of where the button that opened it stood (#640). The
	 * buttons scroll with the words, so that they cover nothing that has the focus.
	 */
	let {
		name,
		saving,
		whyNot,
		onarchive,
		onclose
	}: {
		/** The campaign's name. */
		name: string;
		/** Whether it is being archived. */
		saving: boolean;
		/** Why the last try failed, in the user's words, if it did. */
		whyNot: string | undefined;
		/** Called when Archive is chosen, also while a try is under way. */
		onarchive: () => void;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	const aboutId = $props.id();
	let sheet: { close: () => void } | undefined;

	/** Has the sheet open with focus here, so that a key held down archives nothing. */
	function startHere(button: HTMLButtonElement): void {
		button.autofocus = true;
	}

	function scrollIntoSight(element: HTMLElement): void {
		element.scrollIntoView({ block: 'nearest' });
	}
</script>

<Sheet bind:this={sheet} heading={m.campaign_archive_question({ name })} held={saving} {onclose}>
	<p class="about type-body-large" id={aboutId}>{m.campaign_archive_about()}</p>
	{#if whyNot}
		<p class="why type-body-medium" role="alert" {@attach scrollIntoSight}>{whyNot}</p>
	{/if}
	<div class="actions">
		<!-- Kept while it is empty, so that what it says is announced. -->
		<p class="saving type-body-medium" role="status">
			{#if saving}{m.sheet_saving()}{/if}
		</p>
		<!-- What is on its way to the server cannot be called back. Neither button is disabled while
		     it saves, which would take its focus. -->
		<Button
			variant="text"
			aria-disabled={saving}
			aria-describedby={aboutId}
			{@attach startHere}
			onclick={() => {
				if (!saving) sheet?.close();
			}}
		>
			{m.sheet_cancel()}
		</Button>
		<Button variant="filled" aria-disabled={saving} onclick={onarchive}>
			{m.campaign_archive_confirm()}
		</Button>
	</div>
</Sheet>

<style>
	p {
		margin: 0;
	}

	.about,
	.saving {
		color: var(--m3c-on-surface-variant);
	}

	/* A long name breaks. */
	:global(dialog):has(.actions) {
		overflow-wrap: anywhere;
	}

	.why {
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
	}

	/* From the trailing side, as drawn. Where the two do not fit on one line, Archive is the last. */
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
	}

	.saving {
		flex: 1;
	}
</style>
