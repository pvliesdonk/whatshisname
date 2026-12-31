<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { Member } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * Members of a campaign, one in each row: their name, and beside it what is not as with most of
	 * them (docs/design/look.md, The roster). It gets no more than these, since an admin can see
	 * them who cannot read the campaign. The username that a member waits for is not shown.
	 */
	let {
		members,
		user
	}: {
		/** The members to show, in their order. */
		members: readonly Member[];
		/** The id of the user who looks at them. */
		user: string;
	} = $props();

	/** What to say of a member beside their name, if anything. */
	function labelOf({ user_id, waits_for }: Member): string | undefined {
		if (user_id === user) return m.member_you();
		if (user_id !== null) return undefined;
		return waits_for === null ? m.member_no_user() : m.member_not_logged_in();
	}
</script>

<ul>
	{#each members as member (member.id)}
		{const label = $derived(labelOf(member))}
		<li class={{ 'type-body-large': true, archived: member.archived }}>
			<!-- One text, so that a long name wraps with its label. -->
			<span>
				{member.name}
				{#if label}<span class="label type-body-medium">· {label}</span>{/if}
			</span>
		</li>
	{/each}
</ul>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		box-sizing: border-box;
		display: flex;
		align-items: center;
		min-height: 3.75rem;
		padding: 0.25rem 1rem;
	}

	li > span {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.label,
	.archived {
		color: var(--m3c-on-surface-variant);
	}
</style>
