<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { TextField } from 'm3-svelte';
	import type { UserLine } from '#lib/choose-user.svelte.ts';
	import type { UnsavedCampaign } from '#lib/new-campaign.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Sheet from './Sheet.svelte';
	import SheetEntry from './SheetEntry.svelte';
	import UserLines from './UserLines.svelte';

	/**
	 * The sheet in which an admin makes a campaign with its first member, as the canvas draws
	 * "New campaign": the campaign's name, the member's name, their user (UserLines.svelte), whom
	 * another sheet over this one chooses (UserPicker.svelte), and what the campaign starts with. It
	 * opens with the campaign's name focused, and calls onclose when it closes: by Cancel, Esc, a tap
	 * on the scrim, or its caller once the campaign is made. While that is under way the sheet says so
	 * and stays open; when it fails it says why, and Make becomes Retry where trying again is the same
	 * request. When the browser refuses to keep what is typed, it says so above the fields, for as long
	 * as it does.
	 */
	let {
		unsaved,
		user,
		ready,
		notSaved,
		onpick,
		onagain,
		onsave,
		oncancel,
		onclose
	}: {
		/** What is typed, which the caller keeps when the sheet closes. */
		unsaved: UnsavedCampaign;
		/** The user of the first member, or the username that they are to wait for. */
		user: UserLine;
		/** Whether the campaign can be made. */
		ready: boolean;
		/** Why it is not made, in the user's words, if there is a reason. */
		notSaved: string | undefined;
		/** Called when Choose or Change is chosen. */
		onpick: () => void;
		/** Called when Try again is chosen, at why the caller cannot tell who the user is. */
		onagain: () => void;
		/** Called to make the campaign, after which the caller closes the sheet. */
		onsave: () => void;
		/** Called when Cancel is chosen, before the sheet closes: what is typed is to be thrown away. */
		oncancel: () => void;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	const firstId = $props.id();
	const saidId = `${firstId}-said`;

	let sheet: { close: () => void } | undefined;
	let userLines: { takeFocus: () => void } | undefined = $state();
	let foot: { keepFieldInSight: () => void } | undefined = $state();
	/** The field for the member's name, until the sheet goes: UserLines.svelte can still ask for it just after that. */
	let memberName: HTMLElement | undefined;

	/** Closes the sheet, as once the campaign is made. */
	export function close(): void {
		sheet?.close();
	}

	/** Gives the button that chooses a user focus, or the member's name when that is not there, as once the sheet over this one has closed. */
	export function takeFocusBack(): void {
		userLines?.takeFocus();
	}

	function holdMemberName(element: HTMLElement): () => void {
		memberName = element;
		return () => {
			memberName = undefined;
		};
	}

	/** With large text a browser's own scrolling leaves part of the field that gets the focus under the foot. */
	function keepFieldInSight(): void {
		foot?.keepFieldInSight();
	}

	function scrollIntoSight(element: HTMLElement): void {
		element.scrollIntoView({ block: 'nearest' });
		keepFieldInSight();
	}

	// That nothing is kept pushes the field down that someone types in.
	$effect(() => {
		if (unsaved.kept === false) keepFieldInSight();
	});

	function cancel(): void {
		oncancel();
		close();
	}
</script>

<Sheet bind:this={sheet} heading={m.make_campaign_heading()} held={unsaved.saving} {onclose}>
	<!-- Kept while it is empty, so that what it says is announced, once and not at each letter. -->
	<div class="not-kept" aria-live="polite">
		{#if unsaved.kept === false}<p class="type-body-medium">{m.text_not_kept()}</p>{/if}
	</div>
	<!-- What is being saved cannot be changed meanwhile: what changes before it was sent has nothing
	     sent, and nothing would say so. -->
	<div class="name">
		<TextField
			label={m.make_campaign_name()}
			bind:value={unsaved.name}
			readonly={unsaved.saving}
			onfocus={keepFieldInSight}
			autofocus
		/>
	</div>
	<h3 class="type-title-small" id={firstId}>{m.make_campaign_first_member()}</h3>
	<TextField
		label={m.member_name()}
		bind:value={unsaved.firstMember.name}
		readonly={unsaved.saving}
		aria-describedby="{firstId} {saidId}"
		onfocus={keepFieldInSight}
		{@attach holdMemberName}
	/>
	<UserLines
		bind:this={userLines}
		{user}
		waits={unsaved.saving}
		{saidId}
		{onpick}
		{onagain}
		focusName={() => memberName?.focus()}
		{scrollIntoSight}
	/>
	<p class="starts type-body-medium">{m.make_campaign_starts()}</p>
	<!-- The foot alone: without onanswer it has no field. -->
	<SheetEntry
		bind:this={foot}
		label=""
		text=""
		saving={unsaved.saving}
		{notSaved}
		session={undefined}
		asks={undefined}
		onanswer={undefined}
		action={unsaved.retries ? m.sheet_retry() : m.make_campaign_make()}
		{ready}
		oncancel={cancel}
		{onsave}
	/>
</Sheet>

<style>
	h3,
	.starts {
		margin: 0;
		color: var(--m3c-on-surface-variant);
	}

	.name {
		container-type: inline-size;
		display: flex;
		flex-direction: column;
	}

	/* The label takes a second line where it does not fit on one, as in the sheet of a campaign's name
	   and number (CampaignSheet.svelte). */
	@container (max-width: 10rem) {
		.name > :global(.m3-container:has(> input)) {
			height: 4.5rem;
		}

		.name > :global(.m3-container > input) {
			padding-block-start: 2.5rem;
		}
	}

	/* They scroll into sight clear of a foot whose buttons stand on two rows, as with large text on
	   a narrow phone. The fields are m3-svelte's. */
	:global(dialog):has(.starts) :global(.m3-container > input) {
		scroll-margin-block-end: 4rem;
	}

	/* As in the sheet that adds an entity. */
	.not-kept p {
		margin: 0;
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
	}

	.not-kept:not(:has(p)) {
		margin-block-end: calc(-1rem + min(0.5rem, var(--sheet-tight)));
	}
</style>
