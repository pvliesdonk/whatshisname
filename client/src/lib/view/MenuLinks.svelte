<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	// m3-svelte's state layer, the m3-layer class its own list items take.
	import 'm3-svelte/etc/layer';

	/** Links to other screens in the top bar's menu, above its other lines, with a line across under them. */
	let {
		links
	}: {
		/** What each says and the address it leads to, from resolve(), in their order. */
		links: readonly { readonly name: string; readonly address: string }[];
	} = $props();
</script>

{#each links as { name, address } (address)}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller's, which passes addresses from resolve() -->
	<a class="m3-layer type-body-large" href={address}>{name}</a>
{/each}
<hr />

<style>
	a {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		min-height: 3rem;
		padding-inline: 1rem;
		color: var(--m3c-on-surface);
		text-decoration: none;
	}

	/* Keyboard focus as a ring inside the row, as on a list's. */
	a:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}

	hr {
		width: 100%;
		margin: 0.5rem 0;
		border: none;
		border-block-start: 1px solid var(--m3c-outline-variant);
	}
</style>
