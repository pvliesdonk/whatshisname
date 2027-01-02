<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button, TextField } from 'm3-svelte';
	import { tick } from 'svelte';
	import type { Question, UserLine } from '#lib/choose-user.svelte.ts';
	import type { UnsavedMemberCorrection } from '#lib/member-correction.svelte.ts';
	import type { UnsavedMember } from '#lib/new-member.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Sheet from './Sheet.svelte';
	import SheetEntry from './SheetEntry.svelte';
	import UserLines from './UserLines.svelte';

	/**
	 * The sheet that adds a member to the roster, or corrects one, as the canvas draws "Add a
	 * member" and "Edit member", so far without characters, and with the member's user where its
	 * caller gives that. It opens with the name focused, and calls onclose when it closes: by
	 * Cancel, Esc, a tap on the scrim, or its caller once what is typed is saved. While that is
	 * under way the sheet says so and stays open; when it fails it says why, and the button that
	 * saves becomes Retry where trying again is the same request. When the browser refuses to keep
	 * what is typed, it says so above the field, for as long as it does. With archive it has
	 * Archive too, at the left of its foot, which leaves what is typed as it is. Where it comes
	 * with a question, that takes the place of all this first, in the same sheet, as before an
	 * entry is removed (CorrectEntrySheet.svelte): Cancel leads back to the name, and so does a try
	 * that failed, of which the sheet then says why. With user it has who the member is linked to
	 * (UserLines.svelte), and Choose where someone can be, which opens another sheet over this one
	 * (UserPicker.svelte), or Unlink, which has the caller give a question that takes the same
	 * place, or Remove for a username that the member waits for, which asks nothing first. For a
	 * member who is still to be added that is who they will be linked to or wait for, with Choose
	 * and, once someone is chosen or a username to wait for, Nobody beside it, and Try again where
	 * the caller cannot tell who that is. There is one question at a time, since it hides what asks
	 * the other.
	 *
	 * The button that does it stands at the trailing end of the question's foot, where neither the first
	 * Archive nor the first Unlink stood, so that a double tap archives and unlinks nobody (#640).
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
		onpicknobody,
		onagain,
		onasktounlink,
		onunlink,
		onkeep,
		onremove,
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
					readonly question: Question | undefined;
					/** Called when Archive is chosen, and the question answered; without it there is no such button. */
					readonly onchoose: (() => void) | undefined;
			  }
			| undefined;
		/** The user of the member that the sheet is of; without it the sheet has nothing of them. */
		user?: UserLine | undefined;
		/** Called when Choose is chosen. */
		onpick?: () => void;
		/** Called when Nobody is chosen. */
		onpicknobody?: () => void;
		/** Called when Try again is chosen, at why the caller cannot tell who the user is. */
		onagain?: () => void;
		/** Called when Unlink is chosen, for the caller to give the question. */
		onasktounlink?: () => void;
		/** Called when that question is answered with Unlink. */
		onunlink?: () => void;
		/** Called when that question is answered with Cancel. */
		onkeep?: () => void;
		/** Called when Remove is chosen, with the username that stood beside it. */
		onremove?: (username: string) => void;
		/** Called to save what is typed, after which the caller closes the sheet. */
		onsave: () => void;
		/** Called when Cancel is chosen, before the sheet closes: what is typed is to be thrown away. */
		oncancel: () => void;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	const aboutId = $props.id();
	const saidId = `${aboutId}-said`;
	let sheet: { close: () => void } | undefined;

	/** Closes the sheet, as once what is typed is saved. */
	export function close(): void {
		sheet?.close();
	}

	let start: HTMLElement | undefined = $state();
	let userLines: { takeFocus: () => void } | undefined = $state();

	/** Gives the name focus, as when what lay over the sheet went by itself. */
	export function takeFocus(): void {
		start?.parentElement?.querySelector('input')?.focus();
	}

	/** Gives Choose focus, or the name when that is not there, as once the sheet over this one has closed. */
	export function takeFocusBack(): void {
		if (userLines) userLines.takeFocus();
		else takeFocus();
	}

	/** Whether anything is under way, so that the sheet stays and nothing in it changes. */
	const saving = $derived(unsaved.saving || archive?.saving === true || user?.saving === true);
	/** Whether nothing can be changed but the name now, since something is under way, for this member or another. */
	const waits = $derived(saving || archive?.waits === true || user?.waits === true);

	const hasArchive = $derived(archive?.onchoose !== undefined);
	/** How far the user is with the question. It starts over once Archive is gone, as when a read finds the campaign archived. */
	let answer = $derived<'none' | 'asked' | 'confirmed' | undefined>(
		hasArchive ? 'none' : undefined
	);
	/** The question about archiving while it shows: until it is answered, and then while what was asked is under way. */
	const archiveQuestion = $derived(
		answer === 'asked' || (answer === 'confirmed' && archive?.saving)
			? archive?.question
			: undefined
	);
	/** The question that shows, with the words of the button that does it, what that calls, and what Cancel does. */
	const question = $derived.by(() => {
		if (user?.question)
			return { ...user.question, action: m.member_unlink(), ondo: unlink, onleave: onkeep };
		const onleave = () => {
			answer = 'none';
		};
		return (
			archiveQuestion && { ...archiveQuestion, action: m.member_archive(), ondo: choose, onleave }
		);
	});

	// When Archive goes with the focus on it, as once a read finds the member archived.
	$effect(() =>
		hasArchive
			? () => {
					void tick().then(() => {
						if (document.activeElement === document.body) takeFocus();
					});
				}
			: undefined
	);

	function choose(): void {
		if (waits) return;
		if (archive?.question && answer !== 'asked') {
			answer = 'asked';
			return;
		}
		answer = 'confirmed';
		archive?.onchoose?.();
	}

	function unlink(): void {
		if (!waits) onunlink?.();
	}

	function focus(element: HTMLElement): void {
		element.focus();
	}

	function scrollIntoSight(element: HTMLElement): void {
		element.scrollIntoView({ block: 'nearest' });
		foot?.keepFieldInSight();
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
	<Button variant="text" aria-disabled={waits} onclick={choose}>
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
			<!-- Has focus, so that a key held down does nothing to anyone. What is on its way to the server
			     cannot be called back. -->
			<Button
				variant="text"
				disabled={saving}
				aria-describedby={aboutId}
				{@attach focus}
				onclick={question.onleave}
			>
				{m.sheet_cancel()}
			</Button>
			<!-- Not disabled while it saves, which would take its focus. -->
			<Button variant="filled" aria-disabled={waits} onclick={question.ondo}>
				{question.action}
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
			<UserLines
				bind:this={userLines}
				{user}
				{waits}
				{saidId}
				{onpick}
				{onpicknobody}
				{onagain}
				{onasktounlink}
				{onremove}
				focusName={takeFocus}
				{scrollIntoSight}
			/>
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
	/* A long name of a campaign breaks. */
	.about {
		margin: 0;
		overflow-wrap: anywhere;
		color: var(--m3c-on-surface-variant);
	}

	/* From the trailing side, as drawn: the first Archive stood at the leading one, and the first
	   Unlink higher up. Where the two do not fit on one line, the button that does it is the last,
	   and the first Archive stood above Save. */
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
