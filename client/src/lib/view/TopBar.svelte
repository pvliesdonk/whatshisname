<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import iconExpand from '@ktibow/iconset-material-symbols/expand-more';
	import iconMore from '@ktibow/iconset-material-symbols/more-vert';
	import { Button, Icon, Menu } from 'm3-svelte';
	import type { Snippet } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * The app's top bar: a title, then the session button, "Session N", when the
	 * caller gives a session, or "Start session N" for one that is not started yet,
	 * and at its trailing edge a button that opens a menu the caller fills. The
	 * menu is a popover (docs/design/reference/popover-menu.md): the browser
	 * closes it on Escape and on a tap outside, with no script.
	 */
	let {
		title,
		session,
		menuLabel,
		menu
	}: {
		/** The bar's heading. */
		title: string;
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
</script>

<header>
	<h1 class="type-title-large">{title}</h1>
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
		overflow-wrap: anywhere;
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
</style>
