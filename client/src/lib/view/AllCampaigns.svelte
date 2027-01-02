<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	// m3-svelte's state layer, the m3-layer class its own list items take.
	import 'm3-svelte/etc/layer';
	import iconOpen from '@ktibow/iconset-material-symbols/chevron-right';
	import { Button, Icon } from 'm3-svelte';
	import type { CampaignForAdmin } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { howManyMembers } from './how-many-members.ts';

	/**
	 * The campaigns of the notebook, for an admin: each a link with how many members it has, the
	 * archived ones apart, and a button to make another. Without any it says what the first one needs,
	 * with that button under it. On a tablet one of them can be open beside them (ListAndPane.svelte),
	 * and its row says so.
	 */
	let {
		campaigns,
		href,
		current,
		onmake
	}: {
		/** Every campaign, in the server's order: as they were made. */
		campaigns: readonly CampaignForAdmin[];
		/** The address at which an admin sees a campaign, given its id. */
		href: (campaign: string) => string;
		/** The id of the campaign that is open beside them, if one is. */
		current?: string | undefined;
		/** Called when Make a campaign is chosen. */
		onmake: () => void;
	} = $props();

	let column: HTMLElement | undefined = $state();

	/** Gives focus to a campaign's row, and brings it into view, if it is there. */
	export function focusRowOf(campaign: string): void {
		const rows = [...(column?.querySelectorAll('a') ?? [])];
		rows.find(({ dataset }) => dataset['campaign'] === campaign)?.focus();
	}

	/** What the button to make a campaign stands in. */
	let make: HTMLElement | undefined = $state();

	/** The button to make a campaign. */
	export function makeButton(): HTMLElement | undefined {
		return make?.querySelector('button') ?? undefined;
	}

	const archivedId = $props.id();
	const inUse = $derived(campaigns.filter(({ archived }) => !archived));
	const archived = $derived(campaigns.filter((each) => each.archived));
</script>

{#snippet rows(shown: readonly CampaignForAdmin[])}
	{#each shown as campaign (campaign.id)}
		<li>
			<!-- eslint-disable svelte/no-navigation-without-resolve -- href is the caller's, which passes an address from resolve() -->
			<a
				class="m3-layer"
				href={href(campaign.id)}
				data-campaign={campaign.id}
				aria-current={campaign.id === current ? 'page' : undefined}
			>
				<div class="row">
					<div class="type-body-large">{campaign.name}</div>
					<div class="members type-body-medium">{howManyMembers(campaign)}</div>
				</div>
				<Icon icon={iconOpen} />
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		</li>
	{/each}
{/snippet}

{#snippet makeOne(variant: 'filled' | 'tonal')}
	<div class="make" bind:this={make}>
		<Button {variant} aria-haspopup="dialog" onclick={onmake}>{m.campaign_make()}</Button>
	</div>
{/snippet}

{#if campaigns.length === 0}
	<section>
		<h2 class="type-title-large">{m.all_campaigns_none()}</h2>
		<p class="type-body-large">{m.all_campaigns_none_about()}</p>
		{@render makeOne('filled')}
	</section>
{:else}
	<!-- The lists have their role written out, since VoiceOver is given no list for one without markers
	     (docs/design/reference/lists-without-markers.md). -->
	<div class="column" bind:this={column}>
		<p class="about type-body-medium">{m.all_campaigns_about()}</p>
		{#if inUse.length > 0}
			<ul role="list" aria-label={m.all_campaigns()}>{@render rows(inUse)}</ul>
		{/if}
		{@render makeOne('tonal')}
		{#if archived.length > 0}
			<h2 id={archivedId} class="archived type-title-small">{m.campaigns_archived()}</h2>
			<ul role="list" aria-labelledby={archivedId}>{@render rows(archived)}</ul>
		{/if}
	</div>
{/if}

<style>
	h2,
	p {
		margin: 0;
	}

	p,
	.archived,
	.members {
		color: var(--m3c-on-surface-variant);
	}

	section {
		padding: 1.5rem 1rem 0;
	}

	section p {
		padding-block-start: 0.5rem;
	}

	.about {
		padding: 0.5rem 1rem;
	}

	section .make {
		padding-block-start: 1.25rem;
	}

	.column .make {
		padding: 0.75rem 1rem 0;
	}

	.archived {
		padding: 1.25rem 1rem 0.25rem;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-height: 4rem;
		padding: 0.5rem 1rem;
		color: inherit;
		text-decoration: none;
	}

	/* Keyboard focus as a ring inside the row, as on a list's. */
	a:focus-visible {
		outline: 3px solid var(--m3c-secondary);
		outline-offset: -3px;
	}

	.row {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	a :global(svg) {
		flex: none;
		width: 1.25rem;
		height: 1.25rem;
		color: var(--m3c-on-surface-variant);
	}

	/* The one that is open, as in a list of entities. */
	a[aria-current='page'] {
		background-color: var(--m3c-secondary-container);
	}

	a[aria-current='page'] :is(.row, .members, :global(svg)) {
		color: var(--m3c-on-secondary-container);
	}

	/* On a tablet, as on the canvas: the rows 12px in, and without the line about them. */
	@media (min-width: 840px) {
		.column {
			padding-block-start: 0.5rem;
		}

		.about {
			display: none;
		}

		.archived,
		.column .make {
			padding-inline: 1.75rem;
		}

		li {
			margin-inline: 0.75rem;
		}

		a {
			border-radius: 1rem;
		}
	}
</style>
