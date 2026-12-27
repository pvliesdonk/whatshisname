<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { SessionStart } from '#lib/session-start.svelte.ts';
	import { shownDate } from './dates.ts';
	import Sheet from './Sheet.svelte';
	import type { SessionView } from './types.ts';

	/**
	 * The sheet that the top bar's session button opens (capture flow, section
	 * 3): the latest session's number, its title if it has one, and its date,
	 * with "today" beside the phone's today, whether new entries go into it, and,
	 * if the caller can start one, one action, "Start session N+1". Start asks
	 * once, in the same sheet, since a session started by mistake cannot be
	 * removed. The question keeps to the session it was asked about, whatever the
	 * caller reads meanwhile.
	 *
	 * Confirming calls onstart: the caller saves the start, and closes the sheet
	 * once a session was started. While that is under way the sheet says so and is
	 * held. It says why when that fails, with Retry, and goes back to the latest
	 * session when the start turned out to mean one that was there or none. It
	 * calls onclose when it closes: by Close, its caller, Esc or a tap on the scrim.
	 */
	let {
		session,
		next,
		follows,
		start = $bindable(),
		today,
		takesEntries,
		notStarted,
		onstart,
		oncancel,
		onclose
	}: {
		/** The campaign's latest session, if it has one. */
		session?: SessionView | undefined;
		/** The number a session started now takes, as the server says; while it is not known there is no Start. */
		next?: number | undefined;
		/** The id of the latest session, which a start follows; null when there is none. */
		follows: string | null;
		/** The start that is asked about or tried, which the caller keeps and may begin with. */
		start: SessionStart | undefined;
		/** The phone's date, as YYYY-MM-DD. */
		today: string;
		/** Whether a new entry goes into this session, as the server says. */
		takesEntries: boolean;
		/** Why the last try failed, in the user's words, if it did. */
		notStarted?: string | undefined;
		/** Called when the start is confirmed or tried again; without it there is no Start. */
		onstart?: ((start: SessionStart) => void) | undefined;
		/** Called when the question is cancelled, before the sheet goes back to the session. */
		oncancel: () => void;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	const date = $derived(session && shownDate(session.date));
	const offered = $derived(onstart ? next : undefined);

	// The start the sheet asks about. One that can no longer be made, because its
	// caller may start none any more, stays only while there is something to say of it.
	const asked = $derived(
		start && !start.settled && (onstart || start.saving || start.problem) ? start : undefined
	);
	// Whether the question was cancelled, so Start takes focus again in place of
	// the button that went.
	let cancelled = $state(false);

	const heading = $derived.by(() => {
		if (asked) return m.session_start_question({ number: asked.number });
		return session ? m.session_name({ number: session.number }) : m.session_none();
	});

	/** What became of a start that is settled without a session of its own. */
	const outcome = $derived.by(() => {
		if (!start?.settled) return undefined;
		if (start.found) return m.session_was_there({ number: start.found.number });
		return session ? m.session_moved_on() : m.session_moved_on_none();
	});

	let sheet: { close: () => void } | undefined;

	/** Closes the sheet, as once a session was started. */
	export function close(): void {
		sheet?.close();
	}

	function focus(element: HTMLElement): void {
		element.focus();
	}

	function cancel(): void {
		oncancel();
		start = undefined;
		cancelled = true;
		// With no session there is nothing to go back to.
		if (!session) close();
	}
</script>

<Sheet bind:this={sheet} {heading} held={asked?.saving ?? false} {onclose}>
	{#if asked}
		<p class="type-body-large">{m.session_start_warning({ number: asked.number })}</p>
		{#if notStarted}
			<!-- A new alert for each failure, so that each is announced. -->
			<p class="told type-body-medium" role="alert">
				<strong>{m.sheet_not_saved()}</strong>
				{notStarted}
			</p>
		{/if}
		<div class="actions">
			<!-- Kept while it is empty, so that what it says is announced. -->
			<p class="saving type-body-medium" role="status">
				{#if asked.saving}{m.sheet_saving()}{/if}
			</p>
			<!-- What is on its way to the server cannot be called back. -->
			<Button variant="text" disabled={asked.saving} {@attach focus} onclick={cancel}>
				{m.session_start_cancel()}
			</Button>
			<!-- Not disabled while it saves, which would take its focus; confirming again
			     does nothing then. -->
			<Button
				variant="filled"
				aria-disabled={asked.saving}
				onclick={() => {
					onstart?.(asked);
				}}
			>
				{asked.problem ? m.sheet_retry() : m.session_start({ number: asked.number })}
			</Button>
		</div>
	{:else}
		{#if outcome}
			<p class="told type-body-medium" role="alert">{outcome}</p>
		{/if}
		{#if session}
			{#if session.title}
				<p class="title type-body-large">{session.title}</p>
			{/if}
			<p class="type-body-large">
				{session.date === today ? m.session_date_today({ date: date ?? '' }) : date}
			</p>
			{#if takesEntries}
				<p class="type-body-medium">{m.session_takes_entries()}</p>
			{/if}
		{/if}
		<div class="actions">
			<!-- Takes focus when the question went by itself, or Start did. -->
			<Button
				variant="text"
				{@attach start || (cancelled && offered === undefined) ? focus : undefined}
				onclick={close}
			>
				{m.session_close()}
			</Button>
			{#if offered !== undefined}
				<Button
					variant="tonal"
					{@attach cancelled ? focus : undefined}
					onclick={() => {
						cancelled = false;
						start = new SessionStart(follows, offered);
					}}
				>
					{m.session_start({ number: offered })}
				</Button>
			{/if}
		</div>
	{/if}
</Sheet>

<style>
	p {
		margin: 0;
		color: var(--m3c-on-surface-variant);
	}

	.title {
		color: var(--m3c-on-surface);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 0.5rem;
	}

	/* What became of a start, as the sheet that adds an entity says it was not saved. */
	.told {
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
		color: var(--m3c-on-surface);
	}

	.saving {
		flex: 1;
	}
</style>
