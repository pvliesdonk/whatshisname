<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts" module>
	/** One of two versions: an entry's text, the name of a member or a list, or of an entity or a campaign what there is to choose. */
	export interface Version {
		/** The title of an entity, or the name of a member, a list or a campaign. */
		readonly title?: string | undefined;
		/** The number of a campaign's first session, in words that say what it is. */
		readonly number?: string | undefined;
		/** The name of its list. */
		readonly list?: string | undefined;
		/** Shown as it is: a summary has no mentions. */
		readonly summary?: string | undefined;
		/** The text of an entry, or of an entity its first entry, empty without one; its mentions show as titles. */
		readonly text?: string | undefined;
	}
</script>

<script lang="ts">
	import { Button } from 'm3-svelte';
	import { onMount } from 'svelte';
	import type { Entity } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { partsAmong } from './entry.ts';
	import MentionedText from './MentionedText.svelte';
	import MentionField from './MentionField.svelte';
	import MentionPopup from './MentionPopup.svelte';
	import type { MentionOffer } from './mention-offer.svelte.ts';
	import { keepClearOfFoot } from './mention-sight.svelte.ts';
	import Sheet from './Sheet.svelte';

	/**
	 * The sheet that shows two versions, for the user to choose (capture flow, sections 2
	 * and 12), as the canvas draws "Two versions of an entry": what the notebook has, and
	 * what is typed and not saved. Its caller says what happened, whether an earlier try
	 * of the user's own arrived or someone else changed what they correct, and what each
	 * choice does. Nothing is thrown away without the choice that says so: Esc and a tap
	 * on the scrim only close the sheet.
	 *
	 * It opens with focus on what it has to say, and not on a choice. A text can
	 * still be changed in it, as when it repeats words that are there already.
	 */
	let {
		heading,
		about,
		savedLabel,
		saved,
		notKnown,
		typed,
		entities,
		text = $bindable(),
		canBeEmpty = false,
		isSame = false,
		add,
		leave = m.both_leave(),
		onadd,
		onleave,
		onclose
	}: {
		/** What happened, which names the sheet. */
		heading: string;
		/** Where the saved version is, and that the typed one is not saved. */
		about: string;
		/** What to call the saved version. */
		savedLabel: string;
		/** The saved version; `undefined` when its words are not known. */
		saved: Version | undefined;
		/** What to say then. */
		notKnown?: string;
		/** What is typed, when it is more than a text; it is changed where it was typed. */
		typed?: Version | undefined;
		/** The campaign's entities, for the titles of those that a text mentions. */
		entities: readonly Entity[];
		/** The text that is typed, when it is only that. */
		text?: string | undefined;
		/** Whether a text without words can be saved, as one that removes an entry. */
		canBeEmpty?: boolean;
		/** Whether what is typed is in the saved version already, so that there is nothing to choose. */
		isSame?: boolean;
		/** The words of the choice to save what is typed. */
		add: string;
		/** The words of the choice to throw it away. */
		leave?: string;
		/** Called when that is chosen. */
		onadd: () => void;
		/** Called when what is typed is to be thrown away. */
		onleave: () => void;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	const id = $props.id();
	let sheet: { close: () => void } | undefined;
	let said: HTMLElement | undefined;
	let actions: HTMLElement | undefined;

	/** What the field offers for an @ typed in it, which stands with the choices at the foot. */
	let offer: MentionOffer | undefined = $state.raw();
	keepClearOfFoot(
		() => offer,
		() => actions
	);

	// Once the dialog is open, which itself would give focus to a choice.
	onMount(() => said?.focus());

	/** Closes the sheet first: the browser then gives focus back to where it was. */
	function choose(done: () => void): void {
		sheet?.close();
		done();
	}
</script>

{#snippet version({ title, number, list, summary, text: words }: Version)}
	{#if title !== undefined}<p class="title">{title}</p>{/if}
	{#if number !== undefined}<p>{number}</p>{/if}
	{#if list !== undefined}<p class="list type-body-medium">{list}</p>{/if}
	{#if summary}
		<p class="words">{summary}</p>
	{:else if words}
		<p class="words"><MentionedText parts={partsAmong(words, entities)} /></p>
	{/if}
{/snippet}

<Sheet bind:this={sheet} {heading} {onclose}>
	<p class="said type-body-medium" tabindex="-1" bind:this={said}>
		{isSame ? m.both_same() : about}
	</p>
	<!-- In reach of Tab, so that a keyboard can scroll a long one. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="version" role="group" aria-labelledby="{id}-saved" tabindex="0">
		<p id="{id}-saved" class="label type-label-medium">{savedLabel}</p>
		{#if saved}{@render version(saved)}{:else}<p>{notKnown}</p>{/if}
	</div>
	{#if text !== undefined}
		<MentionField
			label={m.both_yours()}
			bind:value={text}
			{entities}
			onoffer={(made: MentionOffer) => {
				offer = made;
			}}
		/>
	{:else if typed}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="version" role="group" aria-labelledby="{id}-typed" tabindex="0">
			<p id="{id}-typed" class="label type-label-medium">{m.both_yours()}</p>
			{@render version(typed)}
		</div>
	{/if}
	<div class="actions" bind:this={actions}>
		{#if offer}<MentionPopup {offer} />{/if}
		{#if isSame}
			<Button
				variant="filled"
				onclick={() => {
					choose(onleave);
				}}
			>
				{m.both_done()}
			</Button>
		{:else}
			<Button
				variant="text"
				onclick={() => {
					choose(onleave);
				}}
			>
				{leave}
			</Button>
			<Button
				variant="filled"
				disabled={!canBeEmpty && (text ?? typed?.title)?.trim() === ''}
				onclick={() => {
					choose(onadd);
				}}
			>
				{add}
			</Button>
		{/if}
	</div>
</Sheet>

<style>
	p {
		overflow-wrap: anywhere;
		margin: 0;
	}

	/* No control, so no ring: it takes focus for a screen reader to begin at. */
	.said:focus {
		outline: none;
		animation: none;
	}

	.said,
	.label,
	.list {
		color: var(--m3c-on-surface-variant);
	}

	/* A long one scrolls by itself, so that both stand in view. */
	.version {
		flex-shrink: 0;
		box-sizing: border-box;
		max-height: max(5rem, 0.25 * var(--sheet-room));
		padding: 0.75rem 1rem;
		overflow-y: auto;
		border: 1px solid var(--m3c-outline-variant);
		border-radius: var(--m3-shape-medium);
	}

	.version:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}

	.label {
		margin-block-end: 0.25rem;
	}

	.title {
		font-weight: 500;
	}

	/* A line break the writer typed stays. */
	.words {
		white-space: pre-line;
	}

	/* In reach at the foot of the sheet when what is above scrolls. */
	.actions {
		position: sticky;
		bottom: 0;
		display: flex;
		flex-grow: 1;
		flex-wrap: wrap;
		align-content: end;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-block: -0.5rem -0.75rem;
		padding-block: 0.5rem 0.75rem;
		background-color: var(--m3c-surface-container-low);
	}

	/* With little height it fills all of it, as a sheet with a field does (Sheet.svelte),
	   also when both versions are only read. */
	:global(dialog):has(.version) {
		--sheet-tight: max(0px, (30rem - var(--on-screen)) * 999);
	}

	:global(dialog):has(.actions) {
		overflow-wrap: anywhere;
		scroll-padding-bottom: 5rem;
	}
</style>
