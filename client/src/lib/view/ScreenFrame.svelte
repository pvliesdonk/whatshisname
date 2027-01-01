<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';
	import ScreenBar from './ScreenBar.svelte';

	/**
	 * What a screen beside a campaign's page has around its content, also without a campaign: the
	 * document's title, and the bar with Back, which scrolls with the content. It takes the focus as
	 * it opens, and when its caller asks, as when a line goes with its button (as-lines-go.svelte.ts).
	 */
	let {
		title,
		campaign,
		backTo,
		onback,
		isCovered,
		children
	}: {
		/** The screen's heading, which the document's title has too. */
		title: string;
		/** The campaign's name, for the bar; without it that has the title alone. */
		campaign?: string | undefined;
		/** What Back is called, where it says where it leads. */
		backTo?: string | undefined;
		/** Called when Back is chosen. */
		onback: () => void;
		/** Whether a sheet lies over the screen, which then takes no focus. */
		isCovered: boolean;
		/** What is under the bar. */
		children: Snippet;
	} = $props();

	const titleId = $props.id();

	let main: HTMLElement | undefined = $state();

	/** Gives focus to the screen, unless something has it or a sheet lies over it. */
	export function takeFocus(): void {
		if (isCovered) return;
		if (document.activeElement === document.body) main?.focus({ preventScroll: true });
	}
	onMount(takeFocus);

	/** Whether no control has the focus: nothing has it, or the screen itself. */
	export function isFocusFree(): boolean {
		const has = document.activeElement;
		return has === document.body || has === main;
	}
</script>

<svelte:head>
	<title>{m.screen_page_title({ screen: title, app: m.app_title() })}</title>
</svelte:head>

<!-- Takes focus as it opens, so that a screen reader starts at its title and a keyboard at Back;
     it is no control, so it takes no ring. -->
<main bind:this={main} aria-labelledby={titleId} tabindex="-1">
	<ScreenBar {titleId} {title} {campaign} {backTo} {onback} />
	{@render children()}
</main>

<style>
	/* It scrolls below the status bar, where nothing passes under that, and its end is clear of
	   the phone's home bar. */
	main {
		flex: 1;
		min-height: 0;
		margin-block-start: env(safe-area-inset-top);
		overflow-y: auto;
		padding-block-end: calc(1rem + env(safe-area-inset-bottom));
	}

	main:focus {
		outline: none;
		animation: none;
	}
</style>
