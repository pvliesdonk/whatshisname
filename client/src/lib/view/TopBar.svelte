<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	// m3-svelte's state layer, the m3-layer class its own controls take.
	import 'm3-svelte/etc/layer';
	import iconExpand from '@ktibow/iconset-material-symbols/expand-more';
	import iconMore from '@ktibow/iconset-material-symbols/more-vert';
	import { Button, Icon, Menu } from 'm3-svelte';
	import type { Snippet } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * The app's top bar: a title, which is a button too when the caller says what
	 * choosing it does, then the session button, "Session N", when the
	 * caller gives a session, or "Start session N" for one that is not started yet,
	 * and at its trailing edge a button that opens a menu the caller fills. The
	 * menu is a popover (docs/design/reference/popover-menu.md): the browser
	 * closes it on Escape and on a tap outside, with no script.
	 */
	let {
		title,
		onchoose,
		session,
		menuLabel,
		menu
	}: {
		/** The bar's heading. */
		title: string;
		/** Opens the choice of another campaign than the one the title names; none while there is no other. */
		onchoose?: (() => void) | undefined;
		/**
		 * The session the button names, whether it is one that is still to be
		 * started, and what choosing the button does: open the session sheet.
		 */
		session?: { number: number; toStart?: boolean; onopen: () => void } | undefined;
		/** What the menu's button is called to assistive technology. */
		menuLabel: string;
		/** The menu's content, given the menu's id, so a control in it can close it. */
		menu: Snippet<[menuId: string]>;
	} = $props();

	const barId = $props.id();
	const menuId = `${barId}-menu`;
	const titleId = `${barId}-title`;
</script>

<header>
	{#if onchoose}
		<!-- Named by the title alone: what the button does is the button's name, not the heading's. -->
		<h1 class="type-title-large" aria-labelledby={titleId}>
			<button
				type="button"
				class="m3-layer"
				aria-haspopup="dialog"
				aria-label={m.campaign_choose({ name: title })}
				onclick={onchoose}
			>
				<span id={titleId} class="name">{title}</span>
				<Icon icon={iconExpand} />
			</button>
		</h1>
	{:else}
		<h1 class="name type-title-large">{title}</h1>
	{/if}
	{#if session}
		<!-- One button for both, so that focus comes back to it from a sheet that
		     started the session. -->
		<Button variant="tonal" aria-haspopup="dialog" onclick={session.onopen}>
			{#if session.toStart}
				{m.session_start({ number: session.number })}
			{:else}
				{m.session_name({ number: session.number })}
				<Icon icon={iconExpand} />
			{/if}
		</Button>
	{/if}
	<!-- type="button": without an onclick, m3-svelte's Button is a submit
	     button, and a submit button in a form opens no popover. -->
	<Button
		variant="text"
		iconType="full"
		type="button"
		popovertarget={menuId}
		aria-label={menuLabel}
	>
		<Icon icon={iconMore} />
	</Button>
	<div id={menuId} popover="auto" class="menu">
		<Menu>{@render menu(menuId)}</Menu>
	</div>
</header>

<style>
	header {
		/* The bar's height, which the menu opens below, under the status bar of
		   a phone that draws the page beneath it. */
		--bar-height: 4rem;
		display: flex;
		align-items: center;
		gap: 0.25rem;
		min-height: var(--bar-height);
		padding-block-start: env(safe-area-inset-top);
		/* The menu's button has a padding of its own, which sets the trailing edge. */
		padding-inline: 1rem 0.25rem;
		background-color: var(--m3c-surface);
		color: var(--m3c-on-surface);
	}

	h1 {
		flex: 1;
		min-width: 0;
		margin: 0;
	}

	/* The title stands where it does without a button: its padding goes into the bar's. */
	h1 button {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.25rem;
		max-width: calc(100% + 0.5rem);
		min-height: 3rem;
		margin-inline-start: -0.5rem;
		padding: 0 0.5rem;
		border: none;
		border-radius: var(--m3-shape-medium);
		background: none;
		color: inherit;
		font: inherit;
		letter-spacing: inherit;
		text-align: start;
		cursor: pointer;
	}

	/* A long name keeps to one line, so that nothing in the bar moves as it arrives or changes.
	   The text alone is cut off: on what is around it, that would cut the button's focus ring.
	   Padding that takes no room keeps tails, accents and overhanging letters whole. */
	.name {
		min-width: 0;
		margin: -0.25rem -0.125rem;
		padding: 0.25rem 0.125rem;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	h1 :global(svg) {
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
	}

	/* A popover is centred in the viewport by default; the menu opens under
	   the bar, at its trailing edge, clear of a notch at the side. */
	.menu {
		inset: auto;
		inset-block-start: calc(var(--bar-height) + env(safe-area-inset-top));
		inset-inline-end: calc(0.5rem + env(safe-area-inset-right));
		margin: 0;
		padding: 0;
		border: none;
		background: transparent;
		color: inherit;
		overflow: visible;
	}

	/* In a low window, or with large text, the menu ends above the window's foot and scrolls. */
	.menu > :global(.m3-container) {
		box-sizing: border-box;
		max-height: calc(
			100dvh - var(--bar-height) - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 0.5rem
		);
		overflow-y: auto;
	}
</style>
