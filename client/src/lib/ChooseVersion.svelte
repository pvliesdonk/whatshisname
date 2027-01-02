<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { tick } from 'svelte';
	import BothTexts from '#lib/view/BothTexts.svelte';
	import type { Versions } from '#lib/screen-correction.svelte.ts';

	/**
	 * The sheet with both versions over one that corrects a name on a campaign's screen, once someone
	 * else changed meanwhile what the user corrects there. It stands on the screen for as long as that
	 * does, and shows while there is something to choose.
	 */
	let {
		correcting,
		seeThrough,
		takeFocus
	}: {
		/** What the sheet beneath holds, a `ScreenCorrection`. The same one for as long as the screen is there. */
		correcting: {
			readonly versions: Versions | undefined;
			goOnWith: (version: 'mine' | 'theirs') => Promise<void>;
			stopChoosing: () => void;
		};
		/** Waits for a save that the user asked for, also when the screen goes meanwhile. */
		seeThrough: (change: Promise<void>) => Promise<void>;
		/** Gives focus to the name in the sheet beneath, if that is there. */
		takeFocus: () => void;
	} = $props();

	// Once there is nothing to choose any more, as when another tab chose, both versions do not
	// open by themselves for a next time, and focus goes to the name if nothing has it.
	const isChoosing = $derived(correcting.versions !== undefined);
	$effect(() => {
		if (!isChoosing) return undefined;
		return () => {
			void tick().then(() => {
				correcting.stopChoosing();
				if (document.activeElement === document.body) takeFocus();
			});
		};
	});
</script>

{#if correcting.versions}
	<!-- What is corrected in such a sheet mentions nothing. -->
	<BothTexts
		{...correcting.versions}
		entities={[]}
		onadd={() => void seeThrough(correcting.goOnWith('mine'))}
		onleave={() => void seeThrough(correcting.goOnWith('theirs'))}
		onclose={() => {
			correcting.stopChoosing();
		}}
	/>
{/if}
