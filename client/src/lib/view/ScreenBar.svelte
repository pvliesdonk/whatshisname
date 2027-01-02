<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import iconBack from '@ktibow/iconset-material-symbols/arrow-back';
	import { Button, Icon } from 'm3-svelte';
	import type { Snippet } from 'svelte';
	import { m } from '#lib/paraglide/messages.js';

	/** The bar of a screen beside a campaign's page (ScreenFrame.svelte): Back, the screen's title and, where the screen itself does not say it first, the campaign's name, with a control at its end where its caller gives one. */
	let {
		title,
		titleId,
		campaign,
		backTo = m.screen_back(),
		control,
		onback
	}: {
		/** The screen's heading. */
		title: string;
		/** The heading's id, for what it names. */
		titleId: string;
		/** The campaign's name; without it the bar has the title alone. */
		campaign?: string | undefined;
		/** What Back is called, where it says where it leads. */
		backTo?: string | undefined;
		/** What stands at the end of the bar, if anything. */
		control?: Snippet | undefined;
		/** Called when Back is chosen. */
		onback: () => void;
	} = $props();
</script>

<header>
	<Button variant="text" iconType="full" aria-label={backTo} onclick={onback}>
		<Icon icon={iconBack} />
	</Button>
	<div>
		<h1 id={titleId} class="type-title-large">{title}</h1>
		{#if campaign !== undefined}<p class="type-body-medium">{campaign}</p>{/if}
	</div>
	{@render control?.()}
</header>

<style>
	header {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		min-height: 4rem;
		padding-inline: 0.25rem;
	}

	/* A long name wraps, and a word too long for the window breaks. */
	div {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	h1,
	p {
		margin: 0;
	}

	p {
		color: var(--m3c-on-surface-variant);
	}
</style>
