<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button, TextField } from 'm3-svelte';
	import { tick } from 'svelte';
	import type { UserLine } from '#lib/choose-user.svelte.ts';
	import type { UnsavedMemberCorrection } from '#lib/member-correction.svelte.ts';
	import type { UnsavedMember } from '#lib/new-member.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Sheet from './Sheet.svelte';
	import SheetEntry from './SheetEntry.svelte';

	/**
	 * The sheet that adds a member to the roster, or corrects one, as the canvas draws "Add a
	 * member" and "Edit member", so far without characters, and with the member's user only where
	 * its caller gives that. It opens with the name focused, and
	 * calls onclose when it closes: by Cancel, Esc, a tap on the scrim, or its caller once what is
	 * typed is saved. While that is under way the sheet says so and stays open; when it fails it
	 * says why, and the button that saves becomes Retry where trying again is the same request.
	 * When the browser refuses to keep what is typed, it says so above the field, for as long as it
	 * does. With archive it has Archive too, at the left of its foot, which leaves what is typed as
	 * it is. Where it comes with a question, that takes the place of all this first, in the same
	 * sheet, as before an entry is removed (CorrectEntrySheet.svelte): Cancel leads back to the
	 * name, and so does a try that failed, of which the sheet then says why. With user it has who
	 * the member is linked to, and Choose where someone can be, which opens another sheet over this
	 * one (UserPicker.svelte).
	 *
	 * The question's Archive stands at the other end of the foot than the first one, so that a
	 * double tap archives nobody (#640).
	 */
	let {
		heading,
		action,
		ready,
		unsaved,
		notSaved,
		archive,
		user,
		onpick,
		onsave,
		oncancel,
		onclose
	}: {
		/** The sheet's heading. */
		heading: string;
		/** The words of the button that saves. */
		action: string;
		/** Whether that can be chosen. */
		ready: boolean;
		/** What is typed, which the caller keeps when the sheet closes. */
		unsaved: UnsavedMember | UnsavedMemberCorrection;
		/** Why it is not saved, in the user's words, if there is a reason. */
		notSaved: string | undefined;
		/** Archiving the member that the sheet is of; without it the sheet has nothing of it. */
		archive?:
			| {
					/** Whether that is under way. */
					readonly saving: boolean;
					/** Whether it cannot be chosen, since that or another try is under way. */
					readonly waits: boolean;
					/** Why it was not done, in the user's words, if there is a reason. */
					readonly whyNot: string | undefined;
					/** What is asked once more before it is done, if anything is. */
					readonly question: { readonly heading: string; readonly about: string } | undefined;
					/** Called when Archive is chosen, and the question answered; without it there is no such button. */
					readonly onchoose: (() => void) | undefined;
			  }
			| undefined;
		/** The user of the member that the sheet is of; without it the sheet has nothing of them. */
		user?: UserLine | undefined;
		/** Called when Choose is chosen. */
		onpick?: () => void;
		/** Called to save what is typed, after which the caller closes the sheet. */
		onsave: () => void;
		/** Called when Cancel is chosen, before the sheet closes: what is typed is to be thrown away. */
		oncancel: () => void;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	const aboutId = $props.id();
	const userId = `${aboutId}-user`;
	const saidId = `${aboutId}-said`;
	let sheet: { close: () => void } | undefined;

	/** Closes the sheet, as once what is typed is saved. */
	export function close(): void {
		sheet?.close();
	}

	let start: HTMLElement | undefined = $state();
	let picks: HTMLElement | undefined = $state();

	/** Gives the name focus, as when what lay over the sheet went by itself. */
	export function takeFocus(): void {
		start?.parentElement?.querySelector('input')?.focus();
	}

	/** Gives Choose focus, or the name when that is not there, as once the sheet over this one has closed. */
	export function takeFocusBack(): void {
		const button = picks?.querySelector('button');
		if (button) button.focus();
		else takeFocus();
	}

	/** Whether anything is under way, so that the sheet stays and nothing in it changes. */
	const saving = $derived(unsaved.saving || archive?.saving === true || user?.saving === true);

	const hasArchive = $derived(archive?.onchoose !== undefined);
	/** How far the user is with the question. It starts over once Archive is gone, as when a read finds the campaign archived. */
	let answer = $derived<'none' | 'asked' | 'confirmed' | undefined>(
		hasArchive ? 'none' : undefined
	);
	/** The question while it shows: until it is answered, and then while what was asked is under way. */
	const question = $derived(
		answer === 'asked' || (answer === 'confirmed' && archive?.saving)
			? archive?.question
			: undefined
	);

	const canPick = $derived(user?.canChoose === true);

	/** Gives the name focus when a button went with it. */
	function saveFocus(): void {
		void tick().then(() => {
			if (document.activeElement === document.body) takeFocus();
		});
	}
	// When Archive or Choose goes with the focus on it, as once a read finds the member archived.
	$effect(() => (hasArchive ? saveFocus : undefined));
	$effect(() => (canPick ? saveFocus : undefined));

	function choose(): void {
		if (saving || archive?.waits) return;
		if (archive?.question && answer !== 'asked') {
			answer = 'asked';
			return;
		}
		answer = 'confirmed';
		archive?.onchoose?.();
	}

	function pick(): void {
		if (!saving && !user?.waits) onpick?.();
	}

	function focus(element: HTMLElement): void {
		element.focus();
	}

	function scrollIntoSight(element: HTMLElement): void {
		element.scrollIntoView({ block: 'nearest' });
	}

	let foot: { keepFieldInSight: () => void } | undefined = $state();
	// That nothing is kept pushes the field down that someone types in.
	$effect(() => {
		if (unsaved.kept === false) foot?.keepFieldInSight();
	});

	function cancel(): void {
		oncancel();
		close();
	}
</script>

{#snippet archiveButton()}
	<!-- Not disabled while it saves, which would take its focus. -->
	<Button variant="text" aria-disabled={saving || archive?.waits} onclick={choose}>
		{m.member_archive()}
	</Button>
{/snippet}

<Sheet bind:this={sheet} heading={question?.heading ?? heading} held={saving} {onclose}>
	{#if question}
		<p class="about type-body-large" id={aboutId}>{question.about}</p>
		<div class="actions">
			<!-- Kept while it is empty, so that what it says is announced. -->
			<p class="saving type-body-medium" role="status">
				{#if saving}{m.sheet_saving()}{/if}
			</p>
			<!-- Has focus, so that a key held down archives nobody. What is on its way to the server
			     cannot be called back. -->
			<Button
				variant="text"
				disabled={saving}
				aria-describedby={aboutId}
				{@attach focus}
				onclick={() => {
					answer = 'none';
				}}
			>
				{m.sheet_cancel()}
			</Button>
			<!-- Not disabled while it saves, which would take its focus. -->
			<Button variant="filled" aria-disabled={saving || archive?.waits} onclick={choose}>
				{m.member_archive()}
			</Button>
		</div>
	{:else}
		<!-- Kept while it is empty, so that what it says is announced, once and not at each letter. -->
		<div class="not-kept" aria-live="polite" bind:this={start}>
			{#if unsaved.kept === false}<p class="type-body-medium">{m.text_not_kept()}</p>{/if}
		</div>
		<!-- What is being saved cannot be changed meanwhile: a name that changes before it was sent
		     has nothing sent, and nothing would say so. -->
		<TextField
			label={m.member_name()}
			bind:value={unsaved.name}
			readonly={saving}
			autofocus
			aria-describedby={user ? saidId : undefined}
		/>
		{#if user}
			<section aria-labelledby={userId}>
				<h3 id={userId} class="type-title-small">{m.member_user()}</h3>
				<div class="user">
					<div class="words">
						<p class="type-body-large">{user.heading}</p>
						{#if user.about}<p class="type-body-medium">{user.about}</p>{/if}
					</div>
					{#if user.canChoose}
						<div bind:this={picks}>
							<!-- Not disabled while something is under way, which would take its focus. -->
							<Button
								variant="text"
								aria-label={m.member_choose_user_name()}
								aria-haspopup="dialog"
								aria-disabled={saving || user.waits}
								onclick={pick}
							>
								{m.member_choose_user()}
							</Button>
						</div>
					{/if}
				</div>
			</section>
			<!-- Kept while it is empty, so that what it says is announced. It describes the name too, which
			     has the focus by then: the sheet for choosing lay over this one as it was said. -->
			<div class="said" id={saidId} aria-live="polite">
				{#if user.said}<p class="type-body-medium">{user.said}</p>{/if}
				{#if user.whyNot}
					<p class="why type-body-medium" role="alert" {@attach scrollIntoSight}>{user.whyNot}</p>
				{/if}
			</div>
		{/if}
		{#if archive?.whyNot}
			<p class="why type-body-medium" role="alert" {@attach scrollIntoSight}>{archive.whyNot}</p>
		{/if}
		<!-- The foot alone: without onanswer it has no field. -->
		<SheetEntry
			bind:this={foot}
			label=""
			text=""
			{saving}
			{notSaved}
			session={undefined}
			asks={undefined}
			onanswer={undefined}
			action={unsaved.retries ? m.sheet_retry() : action}
			{ready}
			oncancel={cancel}
			start={hasArchive ? archiveButton : undefined}
			{onsave}
		/>
	{/if}
</Sheet>

<style>
	h3,
	section p,
	.said p {
		margin: 0;
	}

	h3,
	.words p + p {
		color: var(--m3c-on-surface-variant);
	}

	h3,
	.user {
		padding-inline-start: 1rem;
	}

	/* The words wrap, and those of the button stay on one line, under them where both do not fit. */
	.user {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 0 0.5rem;
		min-height: 3rem;
	}

	.words {
		flex: 1 1 8rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.said p:not(.why) {
		padding-inline: 1rem;
	}

	.said:not(:has(p)) {
		margin-block-start: calc(-1rem + min(0.5rem, var(--sheet-tight)));
	}

	/* A long name of a campaign breaks. */
	.about {
		margin: 0;
		overflow-wrap: anywhere;
		color: var(--m3c-on-surface-variant);
	}

	/* From the trailing side, as drawn: the first Archive stood at the leading one. Where the two do
	   not fit on one line, Archive is the last, and the first one stood above Save. */
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
	}

	.saving {
		flex: 1;
		margin: 0;
		color: var(--m3c-on-surface-variant);
	}

	/* As in the sheet that adds an entity. */
	.not-kept p,
	.why {
		margin: 0;
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
	}

	.not-kept:not(:has(p)) {
		margin-block-end: calc(-1rem + min(0.5rem, var(--sheet-tight)));
	}
</style>
