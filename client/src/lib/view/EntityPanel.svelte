<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import iconBack from '@ktibow/iconset-material-symbols/arrow-back';
	import iconClose from '@ktibow/iconset-material-symbols/close';
	import iconEdit from '@ktibow/iconset-material-symbols/edit-outline';
	import iconMore from '@ktibow/iconset-material-symbols/more-vert';
	import { Button, Icon, Menu } from 'm3-svelte';
	import { onMount, tick, type Snippet } from 'svelte';
	import type { Entity } from '#lib/api/client.ts';
	import type { NumberedSession } from '#lib/campaign.svelte.ts';
	import type { UnsavedText } from '#lib/journal.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { Renumbered } from '#lib/session-choice.svelte.ts';
	import { onCloseRequest } from './close-request.ts';
	import EntryBar from './EntryBar.svelte';
	import { paragraphs } from './entry.ts';
	import MentionedText from './MentionedText.svelte';
	import type { EntryView, SessionView } from './types.ts';

	/**
	 * One entity full screen (capture flow, section 2), or in a pane beside the
	 * list from 840 px (the look's design page, section 9): a bar with Back, Edit
	 * and More, Back only full screen; the name of the entity's list, its title
	 * and its summary; then its journal's entries in session order, each with its
	 * session, who wrote it and its text. A mention in the text shows in
	 * the accent and links to its entity's panel. At its foot, a bar adds to
	 * tonight's entry. Edit has the user choose what to change, by a tap on the title
	 * with the summary or on an entry; with no entry there is nothing to choose, and it
	 * goes straight to the title and the summary. More opens a menu with its one choice, "Move to another
	 * list", a popover as the top bar's is (docs/design/reference/popover-menu.md). When its
	 * list is archived it says so under the summary, with Move, which does the same.
	 *
	 * What its caller cannot do it does not offer: without a control's callback
	 * there is no such control, and without what the bar needs there is no bar. In the bar's
	 * place, on a phone, stands what its caller has to say there.
	 */
	let {
		entity,
		entries,
		aboutJournal,
		href,
		listName,
		isListArchived = false,
		entities,
		onedit,
		onchoosing,
		onmove,
		done,
		oncorrect,
		beside,
		onback,
		foot,
		...bar
	}: {
		/** The entity, for its title and its summary. */
		entity: Entity;
		/** Its journal's entries, in session order; none given while they are not known. */
		entries?: readonly EntryView[] | undefined;
		/** What to say over the entries, or in their place, of reading them; it is announced when it changes. It offers nothing else to change while the user is choosing that. */
		aboutJournal: Snippet<[isChoosing: boolean]>;
		/** The address of an entity's panel, given the entity's id. */
		href: (entity: string) => string;
		/** The name of the list the entity is in. */
		listName: string;
		/** Whether that list is archived, so that the main screen does not show it. */
		isListArchived?: boolean;
		/** The campaign's entities, for the titles of those that a text in the bar mentions. */
		entities: readonly Entity[];
		/** Called when the title and the summary are chosen to change; without it there is no Edit. */
		onedit?: (() => void) | undefined;
		/** Called when Edit asks the user what to change. */
		onchoosing?: (() => void) | undefined;
		/** Called when "Move to another list" is chosen under More, or Move where the panel says that the list is archived; without it there is neither. */
		onmove?: (() => void) | undefined;
		/** What became of the last move of this entity, that an entry of its journal was removed, or that the campaign is in use again, if there is something to say of it. */
		done?: string | undefined;
		/** Called with the number of its session when an entry is chosen to change; without it only the title and the summary can be. */
		oncorrect?: ((session: number) => void) | undefined;
		/** Whether the panel stands beside the list, which is then in view, so the panel has no Back. */
		beside: boolean;
		/** Called when Back is chosen. */
		onback: () => void;
		/** What to say at its foot where there is no bar; it is announced as it comes. Not beside the list, where the page says it in sight. */
		foot?: Snippet | undefined;
	} & (
		| {
				/** What is typed in the bar, which the caller saves and keeps. */
				text: UnsavedText;
				/** Why the last save of it failed, in the user's words, if it did. */
				notSaved?: string | undefined;
				/** The number of the session a new entry goes into, while that is known. */
				session: number | undefined;
				/** The session new entries go into by the user's answer, once it has another number than they know it by. */
				renumbered?: Renumbered | undefined;
				/** The latest session and the next one's number, when a new entry asks which it goes into. */
				asks: { latest: SessionView; next: number } | undefined;
				/** Gives the number that a session has now. */
				numberNow?: (session: NumberedSession) => number;
				/** Called with the session new entries go into once the question is answered. */
				onanswer: (session: number) => void;
				/** Called to save what is typed in the bar. */
				onsave: () => void;
		  }
		/** None of these: there is no bar. */
		| {
				text?: undefined;
				notSaved?: undefined;
				session?: undefined;
				renumbered?: undefined;
				asks?: undefined;
				numberNow?: undefined;
				onanswer?: undefined;
				onsave?: undefined;
		  }
	) = $props();

	const titleId = $props.id();
	const menuId = `${titleId}-menu`;

	/** What stands at its foot in the bar's place, if anything does. */
	const atFoot = $derived(beside || bar.text ? undefined : foot);

	let panel: HTMLElement | undefined;
	let menu: HTMLElement | undefined = $state();
	/** Whether the panel was given its focus, and nobody went to it with a keyboard. */
	let given = $state(false);

	const canEdit = $derived(onedit !== undefined);
	/** Whether the user is choosing what to change. It starts as no again once Edit has been gone. */
	const choice = $derived.by(() => {
		const choice = $state({ isOpen: false });
		return canEdit ? choice : undefined;
	});
	const isChoosing = $derived(choice?.isOpen ?? false);
	/** Whether the entries are among what the user can choose. */
	const canCorrect = $derived(isChoosing && oncorrect !== undefined);
	let question: HTMLElement | undefined = $state();
	/** The bar at its foot, which is away while the user is choosing. */
	const shownBar = $derived(bar.text && !isChoosing ? bar : undefined);

	/** Has the user choose what to change, or goes to the title and the summary when there is nothing else. */
	async function edit(): Promise<void> {
		if (!choice) return;
		if (entries?.length === 0) {
			onedit?.();
			return;
		}
		choice.isOpen = true;
		onchoosing?.();
		await tick();
		question?.focus({ preventScroll: true });
	}

	/** Goes back to reading, with focus on Edit, where a sheet that opens next gives it back. */
	async function stopChoosing(): Promise<void> {
		if (!choice) return;
		choice.isOpen = false;
		await tick();
		panel?.querySelector<HTMLElement>('header > [data-edit]')?.focus({ preventScroll: true });
	}

	/**
	 * Goes back to reading and on to what was chosen, which stays where it was on the screen
	 * though what stands above it takes other room now. A panel that is at its top stays there,
	 * with the whole of its bar in sight.
	 */
	async function choose(chosen: HTMLElement, go: () => void): Promise<void> {
		const before = chosen.getBoundingClientRect().top;
		await stopChoosing();
		if (panel && panel.scrollTop > 0)
			panel.scrollTop += chosen.getBoundingClientRect().top - before;
		go();
	}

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
	class={{ panel: true, 'with-bar': shownBar !== undefined || atFoot !== undefined, beside, given }}
	aria-labelledby={titleId}
	tabindex={beside ? 0 : -1}
	onblur={() => {
		given = false;
	}}
	bind:this={panel}
	{@attach isChoosing && onCloseRequest(() => void stopChoosing())}
>
	{#if isChoosing}
		<header>
			<Button
				variant="text"
				iconType="full"
				aria-label={m.panel_edit_stop()}
				onclick={() => void stopChoosing()}
			>
				<Icon icon={iconClose} />
			</Button>
			<p class="question type-title-medium" tabindex="-1" bind:this={question}>
				{m.panel_edit_what()}
			</p>
		</header>
	{:else if !beside || onedit !== undefined || onmove !== undefined || done !== undefined}
		<header>
			{#if !beside}
				<Button
					variant="text"
					iconType="full"
					aria-label={isListArchived ? m.screen_back() : m.panel_back({ list: listName })}
					onclick={onback}
				>
					<Icon icon={iconBack} />
				</Button>
			{/if}
			<!-- Here and not on the main screen, which this panel covers on a phone. Kept while
			     it is empty, so that what it says is announced. -->
			<p class="done type-body-medium" aria-live="polite">{done}</p>
			{#if onedit}
				<Button
					variant="text"
					iconType="full"
					aria-label={m.panel_edit()}
					data-edit=""
					onclick={() => void edit()}
				>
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
		{#if !isChoosing}
			<p class="list type-label-large">{listName}</p>
		{/if}
		<div class={{ card: isChoosing }}>
			<h1 id={titleId} class={isChoosing ? 'type-headline-small' : 'type-headline-medium'}>
				{entity.title}
			</h1>
			{#if entity.summary}
				<p class="summary type-body-large">{entity.summary}</p>
			{/if}
			{#if isChoosing && onedit}
				{@render chooses(m.correct_heading(), onedit)}
			{/if}
		</div>
		<!-- Kept while it is empty, so that what it says is announced. -->
		<div aria-live="polite">
			{#if isListArchived}
				<div class="list-archived">
					<p class="type-body-medium">{m.panel_list_archived({ list: listName })}</p>
					{#if onmove && !isChoosing}
						<Button variant="text" onclick={onmove}>{m.panel_move()}</Button>
					{/if}
				</div>
			{/if}
		</div>
	</div>

	<section class={{ journal: true, apart: !isChoosing }} aria-label={m.panel_journal()}>
		<h2 class="type-title-small">{m.panel_journal()}</h2>
		<!-- Kept while it is empty, so that what it says is announced. -->
		<div aria-live="polite">{@render aboutJournal(isChoosing)}</div>
		{#each entries ?? [] as entry (entry.session)}
			<div class={{ entry: true, card: canCorrect }}>
				<h3 class="type-title-small">
					{m.entry_session({ number: entry.session })}
					{#if entry.writtenBy.length > 0}
						<span class="writers">· {entry.writtenBy.join(', ')}</span>
					{/if}
				</h3>
				{#each paragraphs(entry.parts) as paragraph, index (index)}
					<p class="type-body-large">
						<MentionedText parts={paragraph} href={canCorrect ? undefined : href} />
					</p>
				{/each}
				{#if canCorrect}
					{@render chooses(m.entry_correct_session({ number: entry.session }), () => {
						oncorrect?.(entry.session);
					})}
				{/if}
			</div>
		{/each}
		{#if entries?.length === 0}
			<p class="empty type-body-large">{m.panel_no_entries()}</p>
		{/if}
	</section>
	{#if shownBar}
		<EntryBar {...shownBar} {entities} />
	{/if}
	{#if !beside}
		<!-- Kept while it is empty, so that what it says is announced. -->
		<div class={{ foot: atFoot }} aria-live="polite">{@render atFoot?.()}</div>
	{/if}
</article>

<!-- Over the whole card it is in, whose text stays a heading and paragraphs to a screen reader. -->
{#snippet chooses(name: string, go: () => void)}
	<button
		type="button"
		class="chooses m3-layer"
		aria-label={name}
		onclick={({ currentTarget }) => void choose(currentTarget.parentElement ?? currentTarget, go)}
	></button>
{/snippet}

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

	/* With the bar, or what stands in its place, the panel is a column that ends
	   in it: at the window's foot when the journal is short, and held there when
	   it is long. Either keeps clear of the home bar itself. */
	.with-bar {
		display: flex;
		flex-direction: column;
		padding-block-end: 0;
	}

	/* Held there while the journal scrolls under it, clear of the home bar, as the bar is. */
	.foot {
		position: sticky;
		inset-block-end: 0;
		flex-shrink: 0;
		margin-block-start: auto;
		padding-block-end: env(safe-area-inset-bottom);
		background-color: var(--m3c-surface-container);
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

	/* What the screen is for while the user chooses, and where focus starts: no control, so no ring. */
	.question {
		margin: 0;
		padding-inline: 0.25rem 0.75rem;
	}

	.question:focus {
		outline: none;
		animation: none;
	}

	/* What can be chosen: the button lies over the text, so all of it can be tapped. */
	.card {
		position: relative;
		margin: 0.5rem calc(var(--panel-inset, 1rem) - 0.5rem);
		padding: 0.5rem 0.75rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-high);
	}

	.about .card {
		margin: 0 -0.5rem;
	}

	.card h1 {
		margin-block: 0 0.25rem;
	}

	.chooses {
		position: absolute;
		inset: 0;
		padding: 0;
		border: none;
		border-radius: inherit;
		background: none;
		color: inherit;
		cursor: pointer;
	}

	/* Inside the card's edge, as on the list; m3-svelte draws one as a shadow, which forced colours take away. */
	.chooses:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
		animation: none;
	}

	/* They take the card's colour away too, and a line then shows what can be chosen. */
	@media (forced-colors: active) {
		.chooses {
			border: 1px solid;
		}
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

	/* As on the canvas: the button stays on one line, and the text beside it wraps. */
	.list-archived {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		box-sizing: border-box;
		min-height: 3.75rem;
		margin-block-start: 1rem;
		padding: 0.5rem 0.25rem 0.5rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-high);
		white-space: nowrap;
	}

	.list-archived p {
		flex: 1;
		min-width: 0;
		margin: 0;
		overflow-wrap: anywhere;
		white-space: normal;
	}

	/* A divider inset from both edges, as on the canvas. */
	.apart {
		margin-block-start: 1.25rem;
	}

	.apart::before {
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
	}

	.entry:not(.card) {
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

	.empty {
		margin: 0;
		padding: 0.75rem var(--panel-inset, 1rem);
	}
</style>
