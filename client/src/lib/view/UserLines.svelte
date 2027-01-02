<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { tick } from 'svelte';
	import type { UserLine } from '#lib/choose-user.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * A member's user in a sheet with that member's name: under the heading "User" who they are
	 * linked to or wait for, with the buttons that change that beside it, and under it what is said
	 * of it. It asks nothing: the question that Unlink leads to takes the place of everything in the
	 * sheet, this too, and is the sheet's.
	 *
	 * For someone who can only be changed for another, as the first member's user of a campaign to
	 * make, Choose says Change, and is the same button.
	 *
	 * When Nobody, Try again or Remove goes with the focus on it, the focus goes to Choose, or to the
	 * sheet's name where Choose is not there. When Choose or Unlink goes, it goes to the name.
	 */
	let {
		user,
		waits,
		saidId,
		onpick,
		onpicknobody,
		onagain,
		onasktounlink,
		onremove,
		focusName,
		scrollIntoSight
	}: {
		/** What there is to say of the user, and what can be changed. */
		user: UserLine;
		/** Whether nothing of it can be changed now, since something is under way in the sheet or for another member. */
		waits: boolean;
		/** The id of what is said under it, which describes the sheet's name too. */
		saidId: string;
		/** Called when Choose is chosen, or Change, which stands there instead. */
		onpick?: (() => void) | undefined;
		/** Called when Nobody is chosen. */
		onpicknobody?: (() => void) | undefined;
		/** Called when Try again is chosen, at why the caller cannot tell who the user is. */
		onagain?: (() => void) | undefined;
		/** Called when Unlink is chosen, for the caller to give the question. */
		onasktounlink?: (() => void) | undefined;
		/** Called when Remove is chosen, with the username that stood beside it. */
		onremove?: ((username: string) => void) | undefined;
		/** Gives the sheet's name the focus, where no button here is to have it. */
		focusName: () => void;
		/** Scrolls why a try failed into sight as it comes in, and leaves the field in sight that someone types in. */
		scrollIntoSight: (element: HTMLElement) => void;
	} = $props();

	const userId = $props.id();
	let picks: HTMLElement | undefined = $state();

	/** Gives Choose focus, or the sheet's name when that is not there, as once the sheet over this one has closed. */
	export function takeFocus(): void {
		const button = picks?.querySelector('button');
		if (button) button.focus();
		else focusName();
	}

	const canPick = $derived(user.canChoose);
	const canUnlink = $derived(user.canUnlink);
	const canRemove = $derived(user.removable !== undefined);
	const canPickNobody = $derived(user.canChooseNobody === true);
	const canTryAgain = $derived(user.canTryAgain === true);

	/** Gives something focus when a button went with it. */
	function saveFocusBy(take: () => void): void {
		void tick().then(() => {
			if (document.activeElement === document.body) take();
		});
	}
	const passToName = () => {
		saveFocusBy(focusName);
	};
	const passToChoose = () => {
		saveFocusBy(takeFocus);
	};
	// When Choose or Unlink goes with the focus on it, as once a read finds the member archived.
	$effect(() => (canPick ? passToName : undefined));
	$effect(() => (canUnlink ? passToName : undefined));
	// Nobody goes once it is chosen, and Try again once that worked: Choose is still there then. It
	// takes the place of Remove, unless a user was linked meanwhile.
	$effect(() => (canPickNobody ? passToChoose : undefined));
	$effect(() => (canTryAgain ? passToChoose : undefined));
	$effect(() => (canRemove ? passToChoose : undefined));

	function pick(): void {
		if (!waits) onpick?.();
	}

	function pickNobody(): void {
		if (!waits) onpicknobody?.();
	}

	function askToUnlink(): void {
		if (!waits) onasktounlink?.();
	}

	function remove(): void {
		if (!waits && user.removable !== undefined) onremove?.(user.removable);
	}
</script>

<section aria-labelledby={userId}>
	<h3 id={userId} class="type-title-small">{m.member_user()}</h3>
	<div class="user">
		<div class="words">
			<p class="type-body-large">{user.heading}</p>
			{#if user.about}<p class="type-body-medium">{user.about}</p>{/if}
		</div>
		{#if user.canChooseNobody}
			<Button
				variant="text"
				aria-label={m.member_choose_nobody_name()}
				aria-disabled={waits}
				onclick={pickNobody}
			>
				{m.member_choose_nobody()}
			</Button>
		{/if}
		{#if user.canChoose}
			<div bind:this={picks}>
				<!-- Not disabled while something is under way, which would take its focus. -->
				<Button
					variant="text"
					aria-label={user.canChange ? m.member_change_user_name() : m.member_choose_user_name()}
					aria-haspopup="dialog"
					aria-describedby={saidId}
					aria-disabled={waits}
					onclick={pick}
				>
					{user.canChange ? m.member_change_user() : m.member_choose_user()}
				</Button>
			</div>
		{:else if user.canUnlink}
			<Button
				variant="text"
				aria-label={m.member_unlink_name()}
				aria-disabled={waits}
				onclick={askToUnlink}
			>
				{m.member_unlink()}
			</Button>
		{:else if user.removable !== undefined}
			<!-- Not disabled while something is under way, which would take its focus. -->
			<Button
				variant="text"
				aria-label={m.member_remove_username_name()}
				aria-disabled={waits}
				onclick={remove}
			>
				{m.member_remove_username()}
			</Button>
		{/if}
	</div>
</section>
<!-- Kept while it is empty, so that what it says is announced. It describes the name too, which
     has the focus by then: the sheet for choosing lay over this one as it was said, or the question
     stood in its place. -->
<div class="said" id={saidId} aria-live="polite">
	{#if user.said}<p class="type-body-medium">{user.said}</p>{/if}
	{#if user.whyNot}
		<div class="why" {@attach scrollIntoSight}>
			<p class="type-body-medium" role="alert">{user.whyNot}</p>
			{#if user.canTryAgain}
				<Button variant="text" onclick={onagain}>{m.campaign_try_again()}</Button>
			{/if}
		</div>
	{/if}
</div>

<style>
	h3,
	p {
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

	/* A username is spelled as it was typed, also with more spaces than one in it. */
	.words p:first-child,
	.said p {
		white-space: pre-wrap;
	}

	.said > p {
		padding-inline: 1rem;
	}

	.said > p + .why {
		margin-block-start: 0.5rem;
	}

	.said:not(:has(p)) {
		margin-block-start: calc(-1rem + min(0.5rem, var(--sheet-tight)));
	}

	/* On the ground of why archiving failed (MemberSheet.svelte). Try again stands at the end of the
	   words, or under them where both do not fit. */
	.why {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 0.5rem;
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
		overflow-wrap: anywhere;
	}
</style>
