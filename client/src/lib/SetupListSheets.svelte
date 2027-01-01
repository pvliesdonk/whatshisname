<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import ChooseVersion from '#lib/ChooseVersion.svelte';
	import ListSheet from '#lib/view/ListSheet.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { SetupListsState } from '#lib/setup-lists.svelte.ts';

	/**
	 * The sheets of the lists on Campaign setup: the one that adds a list, and the one that corrects
	 * one and archives it, with both versions over it once there is something to choose. They stand
	 * beside the screen and not in it, as its other sheets do, so apart from SetupLists.svelte.
	 */
	let {
		lists,
		seeThrough,
		onaddclosed,
		oncorrectclosed
	}: {
		/** What the sheets hold. The same one for as long as the screen is there. */
		lists: SetupListsState;
		/** Waits for a save that the user asked for, also when the screen goes meanwhile. */
		seeThrough: (change: Promise<void>) => Promise<void>;
		/** Called once the sheet that adds a list has closed. */
		onaddclosed: () => void;
		/** Called once the sheet that corrects a list has closed, with that list's id, unless a read took the sheet away first. */
		oncorrectclosed: (list: string | undefined) => void;
	} = $props();

	const { adding, correcting } = $derived(lists);

	/** Leaves the sheet that adds a list. */
	function leaveAdding(): void {
		adding.closed();
		onaddclosed();
	}

	/** Leaves the sheet that corrects a list. */
	function leaveCorrecting(): void {
		const list = correcting.inSheet?.list;
		lists.forgetWhyNotArchived();
		correcting.leave();
		oncorrectclosed(list);
	}

	/** Saves what the sheet that corrects a list holds. */
	function saveCorrection(): void {
		lists.forgetWhyNotArchived();
		void seeThrough(correcting.save());
	}

	// Its list is archived by now, also when a read found that only later. The campaign may not have
	// been read after it yet, and the sheet may hold something typed.
	$effect(() => {
		if (lists.saidInSheet?.isDone) lists.correctSheet?.close();
	});
</script>

{#if adding.inSheet}
	<ListSheet
		bind:this={lists.addSheet}
		heading={m.list_add()}
		action={m.sheet_add()}
		ready={!adding.inSheet.isBlank}
		unsaved={adding.inSheet}
		nameTaken={adding.nameTaken}
		notSaved={adding.whyNot}
		onsave={() => void seeThrough(adding.save())}
		oncancel={() => {
			adding.discard();
		}}
		onclose={leaveAdding}
	/>
{/if}

{#if correcting.inSheet}
	<ListSheet
		bind:this={lists.correctSheet}
		heading={m.list_edit_heading()}
		action={m.correct_save()}
		ready={correcting.isReady}
		unsaved={correcting.inSheet.typed}
		nameTaken={correcting.nameTaken}
		notSaved={correcting.whyNot}
		archive={lists.archive}
		onarchive={() => void seeThrough(lists.archiveInSheet())}
		onsave={saveCorrection}
		oncancel={() => {
			correcting.discard();
		}}
		onclose={leaveCorrecting}
	/>
{/if}

<ChooseVersion {correcting} {seeThrough} takeFocus={() => lists.correctSheet?.takeFocus()} />
