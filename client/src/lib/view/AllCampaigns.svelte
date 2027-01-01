<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { CampaignForAdmin } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { howManyMembers } from './how-many-members.ts';

	/**
	 * The campaigns of the notebook, for an admin: each with how many members it has, and the
	 * archived ones apart. Without any it says what the first one needs. On a tablet they stand at
	 * the start of the window, as wide as on a phone.
	 */
	let {
		campaigns
	}: {
		/** Every campaign, in the server's order: as they were made. */
		campaigns: readonly CampaignForAdmin[];
	} = $props();

	const archivedId = $props.id();
	const inUse = $derived(campaigns.filter(({ archived }) => !archived));
	const archived = $derived(campaigns.filter((each) => each.archived));
</script>

{#snippet rows(shown: readonly CampaignForAdmin[])}
	{#each shown as campaign (campaign.id)}
		<li>
			<div class="type-body-large">{campaign.name}</div>
			<div class="members type-body-medium">{howManyMembers(campaign)}</div>
		</li>
	{/each}
{/snippet}

{#if campaigns.length === 0}
	<section>
		<h2 class="type-title-large">{m.all_campaigns_none()}</h2>
		<p class="type-body-large">{m.all_campaigns_none_about()}</p>
	</section>
{:else}
	<!-- The lists have their role written out, since VoiceOver is given no list for one without markers
	     (docs/design/reference/lists-without-markers.md). -->
	<div class="column">
		<p class="about type-body-medium">{m.all_campaigns_about()}</p>
		{#if inUse.length > 0}
			<ul role="list" aria-label={m.all_campaigns()}>{@render rows(inUse)}</ul>
		{/if}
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

	.archived {
		padding: 1.25rem 1rem 0.25rem;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		justify-content: center;
		min-height: 4rem;
		padding: 0.5rem 1rem;
		overflow-wrap: anywhere;
	}

	/* On a tablet, as on the canvas: as wide as on a phone, so that one campaign has room beside
	   them, with the rows 12px in, and without the line about them. */
	@media (min-width: 840px) {
		.column {
			width: 25.75rem;
			padding-block-start: 0.5rem;
		}

		.about {
			display: none;
		}

		.archived {
			padding-inline: 1.75rem;
		}

		li {
			margin-inline: 0.75rem;
		}
	}
</style>
