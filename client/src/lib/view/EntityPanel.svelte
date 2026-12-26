<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import iconBack from '@ktibow/iconset-material-symbols/arrow-back';
	import iconEdit from '@ktibow/iconset-material-symbols/edit-outline';
	import iconMore from '@ktibow/iconset-material-symbols/more-vert';
	import { Button, Icon, Menu } from 'm3-svelte';
	import { onMount, type Snippet } from 'svelte';
	import type { Entity } from '#lib/api/client.ts';
	import type { UnsavedText } from '#lib/journal.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import EntryBar from './EntryBar.svelte';
	import { paragraphs } from './entry.ts';
	import type { EntryView, SessionView } from './types.ts';

	/**
	 * One entity full screen (capture flow, section 2), or in a pane beside the
	 * list from 840 px (the look's design page, section 9): a bar with Back, Edit
	 * and More, Back only full screen; the name of the entity's list, its title
	 * and its summary; then its journal's entries in session order, each with its
	 * session, who wrote it, its text and Correct. A mention in the text shows in
	 * the accent and links to its entity's panel. At its foot, a bar adds to
	 * tonight's entry. More opens a menu with its one choice, "Move to another
	 * list", a popover as the top bar's is (docs/design/reference/popover-menu.md).
	 *
	 * What its caller cannot do yet it does not offer: without the entries and
	 * without a word on them there is no journal, and without a control's
	 * callback no such control.
	 */
	let {
		entity,
		entries,
		aboutJournal,
		href,
		listName,
		text,
		notSaved,
		session,
		asks,
		onanswer,
		onsave,
		onedit,
		onmove,
		done,
		oncorrect,
		beside,
		onback
	}: {
		/** The entity, for its title and its summary. */
		entity: Entity;
		/** Its journal's entries, in session order; none given while they are not known. */
		entries?: readonly EntryView[] | undefined;
		/** What to say over the entries, or in their place, of reading them; it is announced when it changes. */
		aboutJournal?: Snippet;
		/** The address of an entity's panel, given the entity's id; without it no mention is a link. */
		href?: (entity: string) => string;
		/** The name of the list the entity is in. */
		listName: string;
		/** What is typed in the bar, which the caller saves and keeps; without it, it goes with the panel. */
		text?: UnsavedText | undefined;
		/** Why the last save of it failed, in the user's words, if it did. */
		notSaved?: string | undefined;
		/** The number of the session a new entry goes into, while that is known. */
		session?: number | undefined;
		/** The latest session and the next one's number, when a new entry asks which it goes into. */
		asks?: { latest: SessionView; next: number } | undefined;
		/** Called with the session new entries go into once the question is answered; without it there is no bar. */
		onanswer?: ((session: number) => void) | undefined;
		/** Called to save what is typed in the bar; without it, sending clears it. */
		onsave?: (() => void) | undefined;
		/** Called when Edit is chosen. */
		onedit?: () => void;
		/** Called when "Move to another list" is chosen under More; without it there is no More. */
		onmove?: (() => void) | undefined;
		/** What became of the last move of this entity, or that an entry of its journal was removed, if there is something to say of it. */
		done?: string | undefined;
		/** Called with the number of its session when an entry's Correct is chosen; without it there is no Correct. */
		oncorrect?: ((session: number) => void) | undefined;
		/** Whether the panel stands beside the list, which is then in view, so the panel has no Back. */
		beside: boolean;
		/** Called when Back is chosen. */
		onback: () => void;
	} = $props();

	const titleId = $props.id();
	const menuId = `${titleId}-menu`;

	let panel: HTMLElement | undefined;
	let menu: HTMLElement | undefined = $state();
	/** Whether the panel was given its focus, and nobody went to it with a keyboard. */
	let given = $state(false);

	/** Gives keyboard focus to the panel itself, as when it opens, without scrolling it. */
	export function takeFocus(): void {
		panel?.focus({ preventScroll: true });
		given = document.activeElement === panel;
	}
	onMount(takeFocus);

	/** Gives keyboard focus to More, as when what it opened has closed, or to the panel when More is gone. */
	export function focusMore(): void {
		const more = panel?.querySelector<HTMLElement>('header > [popovertarget]');
		if (more) more.focus();
		else takeFocus();
	}

	/**
	 * Where the menu under More opens: under it, at its trailing edge. A popover is placed in
	 * the window and not beside its button, and this header scrolls and can have lines of the
	 * page above it, so where that is, is known only as More is chosen.
	 */
	function placeMenu(more: EventTarget | null): void {
		if (!(more instanceof Element)) return;
		const { bottom, right } = more.getBoundingClientRect();
		menu?.style.setProperty('--menu-top', `${String(bottom)}px`);
		menu?.style.setProperty(
			'--menu-right',
			`${String(document.documentElement.clientWidth - right)}px`
		);
	}

	/** Gives keyboard focus to the field of the bar, to go on at the end of the text, where a browser has the caret. */
	export function focusField(): void {
		const field = panel?.querySelector('textarea');
		if (!field) return;
		field.focus();
		// WebKit leaves the end of a long text out of sight.
		field.scrollTop = field.scrollHeight;
	}

	/** Scrolls to the end of the journal, where the latest session's entry is, as once text was added to it. */
	export function showEnd(): void {
		panel?.scrollTo({ top: panel.scrollHeight });
	}
</script>

<!-- The panel takes focus when it opens, so a screen reader starts at its
     title and Tab at Back; it is no control, so it takes no ring then. Beside the
     list Tab reaches it too, and then it has one: it may hold no control at all,
     and a keyboard could then not scroll a long journal. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<article
	class={{ panel: true, 'with-bar': onanswer !== undefined, beside, given }}
	aria-labelledby={titleId}
	tabindex={beside ? 0 : -1}
	onblur={() => {
		given = false;
	}}
	bind:this={panel}
>
	{#if !beside || onedit !== undefined || onmove !== undefined || done !== undefined}
		<header>
			{#if !beside}
				<Button
					variant="text"
					iconType="full"
					aria-label={m.panel_back({ list: listName })}
					onclick={onback}
				>
					<Icon icon={iconBack} />
				</Button>
			{/if}
			<!-- Here and not on the main screen, which this panel covers on a phone. Kept while
			     it is empty, so that what it says is announced. -->
			<p class="done type-body-medium" aria-live="polite">{done}</p>
			{#if onedit}
				<Button variant="text" iconType="full" aria-label={m.panel_edit()} onclick={onedit}>
					<Icon icon={iconEdit} />
				</Button>
			{/if}
			{#if onmove}
				<Button
					variant="text"
					iconType="full"
					type="button"
					popovertarget={menuId}
					aria-label={m.panel_more()}
					onclick={({ currentTarget }: MouseEvent) => {
						placeMenu(currentTarget);
					}}
				>
					<Icon icon={iconMore} />
				</Button>
				<div id={menuId} popover="auto" class="menu" bind:this={menu}>
					<Menu>
						<!-- Closes the menu as it opens what it is for. -->
						<Button
							variant="text"
							onclick={onmove}
							popovertarget={menuId}
							popovertargetaction="hide"
						>
							{m.move_heading()}
						</Button>
					</Menu>
				</div>
			{/if}
		</header>
	{/if}

	<div class="about">
		<p class="list type-label-large">{listName}</p>
		<h1 id={titleId} class="type-headline-medium">{entity.title}</h1>
		{#if entity.summary}
			<p class="summary type-body-large">{entity.summary}</p>
		{/if}
	</div>

	{#if entries ?? aboutJournal}
		<section class="journal" aria-label={m.panel_journal()}>
			<h2 class="type-title-small">{m.panel_journal()}</h2>
			<!-- Kept while it is empty, so that what it says is announced. -->
			<div aria-live="polite">{@render aboutJournal?.()}</div>
			{#each entries ?? [] as entry (entry.session)}
				<div class="entry">
					<h3 class="type-title-small">
						{m.entry_session({ number: entry.session })}
						{#if entry.writtenBy.length > 0}
							<span class="writers">· {entry.writtenBy.join(', ')}</span>
						{/if}
					</h3>
					{#each paragraphs(entry.parts) as paragraph, index (index)}
						<p class="type-body-large">
							{#each paragraph as part, at (at)}
								{#if 'mention' in part}
									<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- href is the caller's, which passes an address from resolve() -->
									<a class="mention" href={href?.(part.mention.id)}>{part.mention.title}</a>
								{:else}
									{part.text}
								{/if}
							{/each}
						</p>
					{/each}
					{#if oncorrect}
						<div class="correct">
							<Button
								variant="text"
								aria-label={m.entry_correct_session({ number: entry.session })}
								onclick={() => {
									oncorrect(entry.session);
								}}
							>
								{m.entry_correct()}
							</Button>
						</div>
					{/if}
				</div>
			{/each}
			{#if entries?.length === 0}
				<p class="empty type-body-large">{m.panel_no_entries()}</p>
			{/if}
		</section>
	{/if}
	{#if onanswer}
		<EntryBar {text} {notSaved} {session} {asks} {onanswer} {onsave} />
	{/if}
</article>

<style>
	/* Over the page, scrolling on its own, below the status bar (#296), where the
	   top bar's padding shows, so what scrolls never passes under it; the body's
	   padding keeps it clear of a notch. Clear of the home bar. */
	.panel {
		position: absolute;
		inset: env(safe-area-inset-top) 0 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding-block-end: calc(1rem + env(safe-area-inset-bottom));
		background-color: var(--m3c-surface);
		color: var(--m3c-on-surface);
	}

	/* No ring: the panel takes focus as it opens, for a screen reader, and is no
	   control. m3-svelte's focus animation would ring it. */
	.panel:focus {
		outline: none;
		animation: none;
	}

	/* Beside the list, from 840 px: a pane in the rest of the window, rounded,
	   in the colour the canvas gives it, its text further in from its edges,
	   and its bar on the pane's colour. */
	.beside {
		--panel-inset: 2rem;
		--bar-background: var(--m3c-surface-container-low);
		position: static;
		min-height: 0;
		margin: 0 1.5rem 1.5rem 0;
		border-radius: 1.5rem;
		background-color: var(--m3c-surface-container-low);
	}

	/* Reached with Tab: a ring inside the pane's edge, as on the list beside it. */
	.beside:focus-visible:not(.given) {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}

	/* With the bar, the panel is a column the bar ends: at the window's foot
	   when the journal is short, and held there when it is long. The bar keeps
	   clear of the home bar itself. */
	.with-bar {
		display: flex;
		flex-direction: column;
		padding-block-end: 0;
	}

	/* Back at the leading edge, Edit and More at the trailing edge. */
	header {
		display: flex;
		align-items: center;
		min-height: 4rem;
		padding-inline: 0.25rem;
	}

	/* Between Back and Edit, or, beside the list, in line with the text below; a long list's name wraps. */
	.done {
		flex: 1;
		min-width: 0;
		margin: 0;
		padding-inline: calc(var(--panel-inset, 1rem) - 0.25rem) 0.75rem;
		overflow-wrap: anywhere;
	}

	/* A popover is centred in the window by default; placeMenu says where this one is. */
	.menu {
		inset: var(--menu-top, 0) var(--menu-right, 0) auto auto;
		margin: 0;
		padding: 0;
		border: none;
		background: transparent;
		color: inherit;
		overflow: visible;
	}

	.about {
		padding-inline: var(--panel-inset, 1rem);
	}

	/* Beside the list with no action to offer there is no bar above it. */
	.about:first-child {
		padding-block-start: 1rem;
	}

	.list,
	h1,
	.summary,
	h2,
	h3 {
		margin: 0;
	}

	.list,
	.summary,
	.writers,
	.empty {
		color: var(--m3c-on-surface-variant);
	}

	/* A long title wraps, and a word too long for the window breaks. */
	h1 {
		margin-block: 0.25rem 0.5rem;
		overflow-wrap: anywhere;
	}

	/* A divider inset from both edges, as on the canvas. */
	.journal {
		margin-block-start: 1.25rem;
	}

	.journal::before {
		content: '';
		display: block;
		height: 1px;
		margin: 0 var(--panel-inset, 1rem) 0.25rem;
		background-color: var(--m3c-outline-variant);
	}

	h2 {
		padding: 0.5rem var(--panel-inset, 1rem) 0;
		color: var(--m3c-on-surface-variant);
	}

	/* A word too long for the window breaks, in a writer's name too. */
	.entry {
		overflow-wrap: anywhere;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding: 0.75rem var(--panel-inset, 1rem) 0;
	}

	.writers {
		font-weight: normal;
	}

	/* A line break the writer typed stays. */
	.entry p {
		margin: 0;
		white-space: pre-line;
	}

	/* A mention shows in the accent: the tint behind, its text on it (design page, section 6). */
	.mention {
		padding-inline: 0.25rem;
		border-radius: var(--m3-shape-extra-small);
		background-color: var(--m3c-primary-container);
		color: var(--m3c-on-primary-container);
		font-weight: 500;
		text-decoration: none;
		box-decoration-break: clone;
	}

	/* A ring of its own: m3-svelte draws one as a shadow, which forced colours take away. */
	.mention:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: 1px;
		animation: none;
	}

	/* They take the tint away too, and an underline then tells a link from the text around it. */
	@media (forced-colors: active) {
		.mention {
			text-decoration: underline;
		}
	}

	.correct {
		display: flex;
		justify-content: flex-end;
	}

	.empty {
		margin: 0;
		padding: 0.75rem var(--panel-inset, 1rem);
	}
</style>
