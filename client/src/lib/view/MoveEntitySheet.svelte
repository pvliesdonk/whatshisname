<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import type { List } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import Sheet from './Sheet.svelte';

	/**
	 * The sheet that "Move to another list" under More opens, as the canvas draws it: a
	 * button for each list, the one the entity is in marked, and Cancel. A tap on a list
	 * is the whole choice: its caller moves the entity and closes the sheet. While that is
	 * under way the sheet says so and is held; when it fails it says why, and a tap tries
	 * again. It calls onclose when it closes: by Cancel, Esc, a tap on the scrim, or its caller.
	 */
	let {
		lists,
		current,
		saving,
		notMoved,
		onchoose,
		onclose
	}: {
		/** The lists to choose from, in the campaign's order; none when there is nothing to move any more. */
		lists: readonly List[];
		/** The id of the list the entity is in, which may be none of these. */
		current: string;
		/** Whether a move is under way. */
		saving: boolean;
		/** Why the last try failed, in the user's words, if it did. */
		notMoved?: string | undefined;
		/** Called with the id of the list that is tapped. */
		onchoose: (list: string) => void;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
	} = $props();

	let sheet: { close: () => void } | undefined;

	/** Closes the sheet, as once the entity is moved. */
	export function close(): void {
		sheet?.close();
	}

	function focus(element: HTMLElement): void {
		element.focus();
	}

	/** Whether the entity is in one of these: not when its list is archived. */
	const hasCurrent = $derived(lists.some(({ id }) => id === current));

	/** Has the sheet open with focus here: on what moves nothing, so that a key held down does not either. */
	function startHere(button: HTMLButtonElement): void {
		button.autofocus = true;
	}
</script>

<Sheet bind:this={sheet} heading={m.move_heading()} held={saving} {onclose}>
	{#if notMoved}
		<!-- A new alert for each failure, so that each is announced. -->
		<p class="not-moved type-body-medium" role="alert">
			<strong>{m.sheet_not_saved()}</strong>
			{notMoved}
		</p>
	{/if}
	{#if lists.length > 0}
		<ul>
			{#each lists as { id, name } (id)}
				{const isCurrent = $derived(id === current)}
				<li>
					<!-- Not disabled while a move is under way, which would take its focus;
					     another tap does nothing then. -->
					<button
						type="button"
						class={['m3-layer', { current: isCurrent }]}
						aria-current={isCurrent ? 'true' : undefined}
						aria-disabled={saving}
						{@attach isCurrent ? startHere : undefined}
						onclick={() => {
							onchoose(id);
						}}
					>
						<span class="name">{name}</span>
						{#if isCurrent}<span class="type-body-medium">{m.move_in_now()}</span>{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
	<div class="actions">
		<!-- Kept while it is empty, so that what it says is announced. -->
		<p class="saving type-body-medium" role="status">
			{#if saving}{m.sheet_saving()}{/if}
		</p>
		<!-- What is on its way to the server cannot be called back. It takes the focus of the
		     lists when they go, and has it from the start when none of them is the entity's. -->
		<Button
			variant="text"
			disabled={saving}
			{@attach lists.length === 0 ? focus : undefined}
			{@attach hasCurrent ? undefined : startHere}
			onclick={close}
		>
			{m.sheet_cancel()}
		</Button>
	</div>
</Sheet>

<style>
	ul {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* The words for the list it is in stand beside its name, or under it when both do not
	   fit, as with large text on a narrow phone. */
	li button {
		box-sizing: border-box;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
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
		cursor: pointer;
	}

	li .current {
		background-color: var(--m3c-secondary-container);
		color: var(--m3c-on-secondary-container);
	}

	li button:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}

	.name {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	/* As the other sheets say that something was not saved. */
	.not-moved {
		margin: 0;
		padding: 0.75rem 1rem;
		border-radius: var(--m3-shape-medium);
		background-color: var(--m3c-surface-container-highest);
		overflow-wrap: anywhere;
	}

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
</style>
