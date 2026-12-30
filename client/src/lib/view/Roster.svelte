<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import iconEdit from '@ktibow/iconset-material-symbols/edit-outline';
	import { Button, Icon } from 'm3-svelte';
	import type { Member } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * Members of a campaign, one in each row: their name, and beside it what is not as with most of
	 * them (docs/design/look.md, The roster), and a pencil at its end when it is given onedit. It gets
	 * no more than these, since an admin can see them who cannot read the campaign. The username
	 * that a member waits for is not shown.
	 */
	let {
		members,
		user,
		onedit
	}: {
		/** The members to show, in their order. */
		members: readonly Member[];
		/** The id of the user who looks at them. */
		user: string;
		/** Called with a member whose pencil is chosen; without it there are no pencils. */
		onedit?: ((member: Member) => void) | undefined;
	} = $props();

	let list: HTMLUListElement | undefined;

	/** Gives focus to the button in a member's row, as once the sheet that it opened has closed. Gives whether there is one. */
	export function focusButtonOf(member: string): boolean {
		const row = list?.children.item(members.findIndex(({ id }) => id === member));
		const button = row?.querySelector('button');
		button?.focus();
		return document.activeElement === button;
	}

	/** What to say of a member beside their name, if anything. */
	function labelOf({ user_id, waits_for }: Member): string | undefined {
		if (user_id === user) return m.member_you();
		if (user_id !== null) return undefined;
		return waits_for === null ? m.member_no_user() : m.member_not_logged_in();
	}
</script>

<ul bind:this={list}>
	{#each members as member (member.id)}
		{const label = $derived(labelOf(member))}
		<li class={{ 'type-body-large': true, archived: member.archived }}>
			<!-- One text, so that a long name wraps with its label. -->
			<span>
				{member.name}
				{#if label}<span class="label type-body-medium">· {label}</span>{/if}
			</span>
			{#if onedit}
				<Button
					variant="text"
					iconType="full"
					aria-label={m.member_edit({ name: member.name })}
					aria-haspopup="dialog"
					onclick={() => {
						onedit(member);
					}}
				>
					<Icon icon={iconEdit} />
				</Button>
			{/if}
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

	/* A button has a margin of its own around what shows of it, as Back has in the bar. */
	li:has(:global(button)) {
		padding-inline-end: 0.25rem;
	}

	li > span {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.label,
	.archived {
		color: var(--m3c-on-surface-variant);
	}
</style>
