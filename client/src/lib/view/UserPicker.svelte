<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	// m3-svelte's state layer, the m3-layer class its own list items take.
	import 'm3-svelte/etc/layer';
	import { Button, TextField } from 'm3-svelte';
	import { tick } from 'svelte';
	import type { UserToLink } from '#lib/api/client.ts';
	import { wordsForTaken } from '#lib/link-member.svelte.ts';
	import { whyRefused } from '#lib/not-saved.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { shownNameOf, type UsersToLink } from '#lib/users-to-link.svelte.ts';
	import Sheet from './Sheet.svelte';

	/**
	 * The sheet in which someone chooses the user of a member, as the canvas draws "Which user is
	 * Sanne?", or for a member who has no name yet: a field that finds a user by a part of their name
	 * or username or by their exact username, the users, and Cancel. It opens with the field focused, over the sheet of the
	 * member. A tap on a user is the whole choice: its caller links them, or keeps them for a member
	 * who is still to be added, and takes this sheet away. While a link is under way it says so and is held; when it fails it says why, and a tap tries
	 * again. A user who has a member in the campaign is there with that member, and is no button.
	 * With onwait the member can wait for a username that no user has yet: once the server said that
	 * of what is typed, the sheet says who is linked first and has a button for it, after the users
	 * who are found. A place is kept for both from the first letter on, so that neither the field nor
	 * a user moves from under a finger as they come; and they are not in the foot, where the canvas draws the button, since
	 * a long username or large text would have that cover what is typed.
	 * It calls onclose when it closes: by Cancel, Esc or a tap on the scrim.
	 */
	let {
		name,
		users,
		saving,
		whyNot,
		onchoose,
		onwait,
		onclose
	}: {
		/** The name of the member whose user is looked for; blank while they have none. */
		name: string;
		/** Whom to choose from, with what is typed to find one. */
		users: UsersToLink;
		/** Whether a link or a wait is under way. */
		saving: boolean;
		/** Why the last try failed, in the user's words, if it did. */
		whyNot: string | undefined;
		/** Called with the user who is tapped. */
		onchoose: (user: UserToLink) => void;
		/** Called with the username to wait for, as it stood on the button; without it there is no such button, and nothing says who is linked first. */
		onwait?: ((username: string) => void) | undefined;
		/** Called once the sheet has closed by the user. */
		onclose: () => void;
	} = $props();

	const aboutId = $props.id();
	const waitId = `${aboutId}-wait`;
	let sheet: { close: () => void } | undefined;
	let body: HTMLElement | undefined = $state();
	/** What the button to wait stands in, while there is a place for it. */
	let waiting: HTMLElement | undefined = $state();

	const heading = $derived(
		name.trim() === '' ? m.users_heading_unnamed() : m.users_heading({ name })
	);
	const { found, unknown } = $derived(users);
	const isBlank = $derived(users.typed.trim() === '');
	const notRead = $derived(users.failure && whyRefused(users.failure));
	/** Whether the button to wait has a place, there or not: the sheet grows upwards, so that its coming would put it where the field was. */
	const hasRoom = $derived(onwait !== undefined && !isBlank);
	const nobodyWaits = $derived(m.users_nobody_waits({ name }));
	/** That nobody is found, which everyone sees, where nobody can be waited for. */
	const nobody = $derived(
		!onwait && found.length === 0 && unknown !== undefined ? m.users_nobody() : undefined
	);
	/** What a search came to, for a screen reader alone: once the server answered after a pause in typing, not at each letter. */
	const outcome = $derived.by(() => {
		if (isBlank || !users.answered || found.length === 0) return undefined;
		const [first] = found;
		if (found.length === 1 && first?.member) return wordsForTaken(first, first.member);
		return m.users_found({ count: found.length });
	});

	/** What stands under a user's name: their username, and which member they have here. */
	function aboutUser({ name: named, preferred_username, member }: UserToLink): string {
		const username = named === null ? undefined : preferred_username;
		const taken =
			member &&
			(member.archived
				? m.users_taken_archived({ name: member.name })
				: m.users_taken({ name: member.name }));
		return [username, taken].filter(Boolean).join(' · ');
	}

	function choose(user: UserToLink): void {
		if (!saving) onchoose(user);
	}

	function wait(): void {
		if (!saving && unknown !== undefined) onwait?.(unknown);
	}

	function scrollIntoSight(element: HTMLElement): void {
		element.scrollIntoView({ block: 'nearest' });
	}

	// A new answer can take away the user who has keyboard focus, or make them one who cannot be
	// chosen, and take away the button to wait, which keeps its place, and in some browsers its focus.
	$effect.pre(() => {
		// Read first, so that this runs again whenever they change.
		const isUnknown = unknown !== undefined;
		if (found.length === 0 && !body) return;
		const focused = document.activeElement;
		if (!(focused instanceof HTMLButtonElement)) return;
		if (waiting?.contains(focused)) {
			if (!isUnknown) void tick().then(() => body?.querySelector('input')?.focus());
			return;
		}
		if (!body?.contains(focused)) return;
		void tick().then(() => {
			if (document.activeElement !== document.body) return;
			(focused.isConnected ? focused : body?.querySelector('input'))?.focus();
		});
	});
</script>

{#snippet words(user: UserToLink)}
	{const about = $derived(aboutUser(user))}
	<span>{shownNameOf(user)}</span>
	{#if about}<span class="about type-body-medium">{about}</span>{/if}
{/snippet}

<Sheet bind:this={sheet} {heading} held={saving} {onclose}>
	<div class="body" bind:this={body}>
		<!-- What a link does, before anyone is chosen. -->
		<p class="about type-body-medium" id={aboutId}>{m.roster_about()}</p>
		<TextField
			label={m.users_typed()}
			bind:value={users.typed}
			readonly={saving}
			autofocus
			autocomplete="off"
			autocapitalize="none"
			spellcheck="false"
			aria-describedby={aboutId}
		/>
		<!-- Kept while it is empty, so that what it says is announced. -->
		<div class="outcome" aria-live="polite">
			{#if nobody}<p class="about type-body-medium">{nobody}</p>{/if}
			{#if outcome}<p class="unseen">{outcome}</p>{/if}
		</div>
		{#if whyNot}
			<!-- A new alert for each failure, so that each is announced. -->
			<p class="why type-body-medium" role="alert" {@attach scrollIntoSight}>{whyNot}</p>
		{/if}
		{#if notRead}
			<div class="why not-read">
				<p class="type-body-medium" role="alert">{notRead}</p>
				<Button variant="text" onclick={() => void users.read()}>{m.campaign_try_again()}</Button>
			</div>
		{:else if !users.listed}
			<p class="about type-body-medium">{m.users_reading()}</p>
		{/if}
		{#if found.length > 0}
			<ul>
				{#each found as user (user.id)}
					<li>
						{#if user.member}
							<div class="user taken">{@render words(user)}</div>
						{:else}
							<!-- Not disabled while a link is under way, which would take its focus; another tap
							     does nothing then. -->
							<button
								type="button"
								class="user m3-layer"
								aria-disabled={saving}
								onclick={() => {
									choose(user);
								}}
							>
								{@render words(user)}
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
		{#if isBlank && users.listed}
			<p class="missing about type-body-medium">{m.users_missing()}</p>
		{/if}
		{#if onwait}
			<div class={{ wait: true, room: hasRoom }} bind:this={waiting}>
				<!-- Kept while it is empty, so that what it says is announced. -->
				<div
					class="about words type-body-medium"
					id={waitId}
					aria-live="polite"
					data-words={hasRoom ? nobodyWaits : undefined}
				>
					{#if unknown !== undefined}<p>{nobodyWaits}</p>{/if}
				</div>
				{#if hasRoom}
					<div class="button" aria-hidden={unknown === undefined}>
						<!-- Not disabled while it saves, which would take its focus. -->
						<Button
							variant="filled"
							aria-describedby="{aboutId} {waitId}"
							aria-disabled={saving}
							onclick={wait}
						>
							{m.users_wait({ username: unknown ?? users.typed.trim() })}
						</Button>
					</div>
				{/if}
			</div>
		{/if}
	</div>
	<div class="foot">
		<!-- Kept while it is empty, so that what it says is announced. -->
		<p class="saving type-body-medium" role="status">
			{#if saving}{m.sheet_saving()}{/if}
		</p>
		<!-- What is on its way to the server cannot be called back. -->
		<Button variant="text" disabled={saving} onclick={() => sheet?.close()}>
			{m.sheet_cancel()}
		</Button>
	</div>
</Sheet>

<style>
	.body {
		display: flex;
		flex-direction: column;
		gap: calc(1rem - min(0.5rem, var(--sheet-tight)));
		overflow-wrap: anywhere;
	}

	/* A field is as wide as the sheet, and no wider with large text on a narrow phone. */
	.body > :global(.m3-container) {
		min-width: 0;
	}

	p {
		margin: 0;
	}

	.about,
	.saving {
		color: var(--m3c-on-surface-variant);
	}

	/* Under the field, as the canvas draws it. */
	.outcome {
		margin-block-start: calc(-0.625rem + min(0.25rem, var(--sheet-tight)));
		padding-inline: 1rem;
	}

	.outcome:not(:has(.about)) {
		margin-block: 0 calc(-1rem + min(0.5rem, var(--sheet-tight)));
	}

	/* On the page for a screen reader, without a place in the sheet. */
	.unseen {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	/* As the other sheets say that something was not saved. */
	.why {
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
	}

	.not-read {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 0.5rem;
	}

	ul {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.user {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		justify-content: center;
		width: 100%;
		min-height: 3.5rem;
		padding: 0.25rem 1rem;
		border: none;
		border-radius: var(--m3-shape-medium);
		background: none;
		color: var(--m3c-on-surface);
		font: inherit;
		text-align: start;
		overflow-wrap: anywhere;
	}

	button {
		cursor: pointer;
	}

	.taken {
		color: var(--m3c-on-surface-variant);
	}

	button:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}

	.missing {
		padding-inline: 1rem;
	}

	.wait {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.5rem;
	}

	.wait:not(.room) {
		margin-block-start: calc(-1rem + min(0.5rem, var(--sheet-tight)));
	}

	/* Under the field, where nobody is found. */
	.outcome + .room {
		margin-block-start: calc(-0.625rem + min(0.25rem, var(--sheet-tight)));
	}

	/* As high as what it will say, before it says it. */
	.words {
		box-sizing: border-box;
		display: grid;
		width: 100%;
		padding-inline: 1rem;
	}

	.words::before {
		content: attr(data-words);
		visibility: hidden;
	}

	.words::before,
	.words > p {
		grid-area: 1 / 1;
	}

	/* A username is spelled as it was typed, also with more spaces than one in it, and a long one
	   makes the button higher. */
	.button {
		max-width: 100%;
		white-space: pre-wrap;
	}

	/* A place for the button before it is there, and after it went. */
	.button[aria-hidden='true'] {
		visibility: hidden;
	}

	.wait > .button > :global(.m3-container) {
		height: auto;
		min-height: 2.75rem;
		padding-block: 0.5rem;
	}

	/* Cancel stays in reach at the foot of the sheet while the users scroll, and where the sheet
	   is higher than what it holds, as in SheetEntry.svelte. */
	.foot {
		--head: calc(0.75rem - min(0.25rem, var(--sheet-tight)));
		--foot: max(0.75rem, env(safe-area-inset-bottom) - var(--visible-bottom, 0px));

		position: sticky;
		bottom: 0;
		display: flex;
		flex-grow: 1;
		flex-wrap: wrap;
		align-content: end;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-block: calc(-1 * var(--head)) calc(-1 * var(--foot) - min(0.75rem, var(--sheet-tight)));
		padding-block: var(--head) var(--foot);
		background-color: var(--m3c-surface-container-low);
	}

	/* A long name of a member breaks in the heading, and what is scrolled to stops above the foot. */
	:global(dialog):has(.foot) {
		overflow-wrap: anywhere;
		scroll-padding-bottom: 5rem;
	}

	.saving {
		flex: 1;
	}
</style>
