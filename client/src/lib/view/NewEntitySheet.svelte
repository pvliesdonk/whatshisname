<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	// m3-svelte's state layer, the m3-layer class its own list items take.
	import 'm3-svelte/etc/layer';
	import { Button, Select, TextField } from 'm3-svelte';
	import { tick } from 'svelte';
	import type { Entity, List } from '#lib/api/client.ts';
	import { UnsavedEntity, type Match } from '#lib/new-entity.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Sheet from './Sheet.svelte';
	import SheetEntry from './SheetEntry.svelte';
	import type { SessionView } from './types.ts';

	/**
	 * The sheet that ＋ opens to add an entity (capture flow, section 2): the
	 * entity's title and its list. It opens with the title focused, and calls
	 * onclose when it closes: by Cancel, Esc, a tap on the scrim, or its caller
	 * once what is typed is saved. While it is being saved the sheet says so and
	 * stays open; when that fails it says why, and Add becomes
	 * Retry where trying again is the same request. When the browser refuses to
	 * keep what is typed, it says so above the fields, for as long as it does.
	 *
	 * Under the title it shows the entities whose title matches it, if its caller
	 * looks for them, each with its list and its latest session, if anyone wrote
	 * about it. A tap on one turns the sheet into writing on that entity, with the
	 * first entry typed so far as the text, and a button turns it back; so it shows
	 * none without a field for a text. A match never stops Add: two entities may
	 * share a title.
	 *
	 * For a caller that takes a first entry it has a field for it too, with the
	 * session that entry goes into, or, a while after the latest session started,
	 * the question whether it is still that session: then Add waits for the
	 * answer while there is a first entry, and the answer gives it focus.
	 */
	let {
		lists,
		list,
		unsaved = new UnsavedEntity(list),
		entityNow,
		entities,
		notSaved,
		matches,
		session,
		asks,
		onanswer,
		onsave,
		oncancel,
		onclose
	}: {
		/** The lists to choose from, in the campaign's order: those the main screen is given. */
		lists: readonly List[];
		/** The id of the list a new entity starts on: the list in view. */
		list: string;
		/** What is typed, which the caller keeps when the sheet closes; without it, that goes with the sheet. */
		unsaved?: UnsavedEntity;
		/** The entity it writes on as its caller shows it elsewhere, which may have been corrected since the user chose it; none once it is gone. */
		entityNow?: Match | undefined;
		/** The campaign's entities, whose titles its texts show for a mention; without them a mention shows as it is stored. */
		entities?: readonly Entity[] | undefined;
		/** Why the last save failed, in the user's words, if it did. */
		notSaved?: string | undefined;
		/** The entities whose title matches the one typed, the best first. */
		matches?: readonly Entity[];
		/** The number of the session the text goes into, if that is known. */
		session?: number | undefined;
		/** The latest session and the next one's number, when a text asks which it goes into. */
		asks?: { latest: SessionView; next: number } | undefined;
		/** Called with the session new entries go into once the question is answered; without it there is no field for a text. */
		onanswer?: ((session: number) => void) | undefined;
		/** Called to save what is typed, after which the caller closes the sheet; without it Add closes it. */
		onsave?: () => void;
		/** Called when Cancel is chosen, before the sheet closes: what is typed is to be thrown away. */
		oncancel?: () => void;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	let sheet: { close: () => void } | undefined;

	/** Closes the sheet, as once what is typed is saved. */
	export function close(): void {
		sheet?.close();
	}

	/** The entity the sheet writes on, if it does not add one, and the text for it. */
	const writingOn = $derived(unsaved.writingOn);
	const heading = $derived(
		writingOn
			? m.sheet_heading_write_on({ title: (entityNow ?? writingOn.entity).title })
			: m.sheet_heading()
	);

	// A list that a read found gone is no choice: the field is then empty, and
	// the user chooses another.
	const complete = $derived(
		unsaved.title.trim() !== '' && lists.some((each) => each.id === unsaved.list)
	);

	function listName(entity: Match): string | undefined {
		return lists.find((each) => each.id === entity.list_id)?.name;
	}

	// Without a list to name, as when it is archived, no screen shows the entity.
	// Without a field for a text there is nothing to write on one with.
	const matching = $derived(
		onanswer ? (matches ?? []).filter((entity) => listName(entity) !== undefined) : []
	);

	const id = $props.id();
	const matchesId = `${id}-matches`;
	const headingId = `${id}-heading`;
	let titled: HTMLElement | undefined = $state();

	// A new answer can take away the match that has keyboard focus, or move it,
	// which loses its focus too.
	$effect.pre(() => {
		// Read first, so that this runs again whenever they change.
		if (matching.length === 0 && !titled) return;
		const focused = document.activeElement;
		if (!(focused instanceof HTMLButtonElement) || !titled?.contains(focused)) return;
		void tick().then(() => {
			if (document.activeElement !== document.body) return;
			(focused.isConnected ? focused : titled?.querySelector('input'))?.focus();
		});
	});

	let entry: { keepFieldInSight: () => void } | undefined = $state();
	// The matches push what stands under them down, and so does that nothing is kept.
	$effect(() => {
		if (matching.length > 0 || unsaved.kept === false) entry?.keepFieldInSight();
	});

	function cancel(): void {
		oncancel?.();
		close();
	}
</script>

{#snippet about(entity: Match)}
	<span class="about type-body-medium">
		{listName(entity)}
		{#if entity.latest_session_number !== null}
			<span class="latest">
				· {m.row_latest_session({ number: entity.latest_session_number })}
			</span>
		{/if}
	</span>
{/snippet}

<Sheet bind:this={sheet} {heading} held={unsaved.toSave.saving} {onclose}>
	<!-- Kept while it is empty, so that what it says is announced, once and not at each letter. -->
	<div class="not-kept" aria-live="polite">
		{#if unsaved.kept === false}<p class="type-body-medium">{m.text_not_kept()}</p>{/if}
	</div>
	{#if writingOn}
		{const { text } = $derived(writingOn)}
		{const entity = $derived(entityNow ?? writingOn.entity)}
		<div class="written-on">
			<!-- Nothing of one whose list is gone since. -->
			<p>
				{#if listName(entity) !== undefined}{@render about(entity)}{/if}
			</p>
			<Button
				variant="text"
				disabled={!unsaved.canAddInstead}
				onclick={() => {
					unsaved.addInstead();
				}}
			>
				{m.sheet_add_instead()}
			</Button>
		</div>
		<!-- What the field that takes focus is described by, so that a screen reader
		     says what the sheet has turned into: it reads no heading that changes. -->
		<p id={headingId} hidden>{heading}</p>
		<SheetEntry
			bind:this={entry}
			label={m.bar_label()}
			bind:text={text.text}
			{entities}
			saving={text.saving}
			{notSaved}
			{session}
			{asks}
			{onanswer}
			action={text.retries && !text.saving ? m.sheet_retry() : m.sheet_add()}
			ready={text.text.trim() !== '' && (session !== undefined || text.repeats)}
			oncancel={cancel}
			onsave={onsave ?? close}
			field={{ autofocus: true, 'aria-describedby': headingId }}
		/>
	{:else}
		<!-- What is being saved cannot be changed meanwhile: the change would be lost. -->
		<div class={{ titled: true, 'with-entry': onanswer !== undefined }} bind:this={titled}>
			<TextField
				label={m.sheet_title()}
				bind:value={unsaved.title}
				readonly={unsaved.saving}
				autofocus
			/>
			{#if matches}
				<!-- Kept while it is empty, so that it is announced when the first matches
				     come, and not again at each letter. -->
				<p id={matchesId} class="type-label-medium" aria-live="polite">
					{#if matching.length > 0}{m.sheet_matches()}{/if}
				</p>
				{#if matching.length > 0}
					<ul aria-labelledby={matchesId}>
						{#each matching as entity (entity.id)}
							<li>
								<button
									type="button"
									class="match m3-layer"
									onclick={() => {
										unsaved.writeOn(entity);
									}}
								>
									<span class="words">
										<span class="title">{entity.title}</span>
										{@render about(entity)}
									</span>
									<span class="write type-label-large">{m.sheet_write_on()}</span>
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		</div>
		<Select
			label={m.sheet_list()}
			bind:value={unsaved.list}
			disabled={unsaved.saving}
			options={lists.map((option) => ({ text: option.name, value: option.id }))}
			width="100%"
		/>
		<SheetEntry
			bind:this={entry}
			label={m.sheet_first_entry()}
			bind:text={unsaved.entry}
			{entities}
			saving={unsaved.saving}
			{notSaved}
			{session}
			{asks}
			{onanswer}
			action={unsaved.retries ? m.sheet_retry() : m.sheet_add()}
			ready={complete}
			oncancel={cancel}
			onsave={onsave ?? close}
		/>
	{/if}
</Sheet>

<style>
	/* --rest is what the sheet's other parts take of its height: the heading, the
	   title, the list, the buttons and the space between them, and with a first
	   entry that field in its least height and the session's line. */
	.titled {
		--rest: 20rem;

		display: flex;
		flex-direction: column;
	}

	.titled.with-entry {
		--rest: 28.25rem;
	}

	/* As an entity's panel says it. */
	.not-kept p {
		margin: 0;
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
	}

	/* Takes no room of the sheet's while it has nothing to say. */
	.not-kept:not(:has(p)) {
		margin-block-end: calc(-1rem + min(0.5rem, var(--sheet-tight)));
	}

	/* The entities that match, as the canvas draws them under the title. */
	.titled p {
		margin: 0;
		padding-inline: 0.25rem;
		color: var(--m3c-on-surface-variant);
	}

	.titled p:has(+ ul) {
		margin-block: calc(0.75rem - min(0.5rem, var(--sheet-tight))) 0.25rem;
	}

	/* What the rest of the sheet leaves of the height it may have, but one row and a
	   half at least and three and a half at most: half a row says that there are
	   more, which scroll in here. Where the sheet is tight the rest takes 3.5rem
	   less, and a row and a bit is the least. */
	ul {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		max-height: clamp(
			5.5rem - min(1.25rem, var(--sheet-tight)),
			var(--sheet-room) - var(--rest) + min(3.5rem, var(--sheet-tight)),
			13rem
		);
		margin: 0;
		padding: 0;
		overflow-y: auto;
		list-style: none;
	}

	/* Its words stand beside "Write on it", or above it where they would be left less
	   than 8rem, as with large text on a narrow phone. */
	.match {
		box-sizing: border-box;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		column-gap: 0.75rem;
		width: 100%;
		min-height: 3.5rem;
		padding: 0.375rem 1rem;
		border: none;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-high);
		color: var(--m3c-on-surface);
		font: inherit;
		text-align: start;
		overflow-wrap: anywhere;
		cursor: pointer;
	}

	.words {
		display: flex;
		flex: 1 1 8rem;
		flex-direction: column;
		min-width: 0;
	}

	.write {
		color: var(--m3c-primary);
	}

	/* Inside the row, whose list would clip a ring around it. */
	.match:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}

	/* Which entity is written on, and the way back to adding one. */
	.written-on {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 0.5rem;
	}

	.written-on p {
		margin: 0;
	}

	.about {
		color: var(--m3c-on-surface-variant);
	}

	/* On the list's line, or whole on the next one after a long name. */
	.latest {
		white-space: nowrap;
	}
</style>
