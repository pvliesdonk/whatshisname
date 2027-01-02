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
	 * them (docs/design/look.md, The roster). At its end is a pencil when it is given onedit, or Bring
	 * back when it is given onbringback, and under the name why a member was not archived, brought
	 * back, linked to a user or unlinked from theirs, or why the username they wait for was not given
	 * or taken away. It gets no more than these, since an admin can see them who cannot read the
	 * campaign.
	 * The username that a member waits for is not shown.
	 */
	let {
		members,
		user,
		onedit,
		onbringback,
		saving,
		waits = false,
		whyNot
	}: {
		/** The members to show, in their order. */
		members: readonly Member[];
		/** The id of the user who looks at them. */
		user: string;
		/** Called with a member whose pencil is chosen, also while it waits; without it there are no pencils. */
		onedit?: ((member: Member) => void) | undefined;
		/** Called with a member whose Bring back is chosen, also while it waits or a try is under way; without it there is none. */
		onbringback?: ((member: Member) => void) | undefined;
		/**
		 * The id of the member who is being archived, brought back, linked to a user or unlinked from
		 * theirs, or whose username to wait for is given or taken away, if one is: until then no other
		 * is.
		 */
		saving?: string | undefined;
		/** Whether the buttons wait for something else of the campaign, and are dimmed until then. */
		waits?: boolean;
		/**
		 * Gives why the last try to archive a member, to bring them back, to link a user to them or
		 * unlink theirs, or to have them wait for a username or no longer failed, by their id, if it
		 * did.
		 */
		whyNot?: ((member: string) => string | undefined) | undefined;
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

<ul bind:this={list} class={{ waits }}>
	{#each members as member (member.id)}
		{const label = $derived(labelOf(member))}
		{const why = $derived(whyNot?.(member.id))}
		<li class={{ 'type-body-large': true, archived: member.archived }}>
			<div class="who">
				<!-- One text, so that a long name wraps with its label. -->
				<span>
					{member.name}
					{#if label}<span class="label type-body-medium">· {label}</span>{/if}
				</span>
				{#if onedit ?? onbringback}
					<!-- Kept while it is empty, so that what it says is announced. -->
					<p class="type-body-medium" role="status">
						{#if saving === member.id}{m.sheet_saving()}{/if}
					</p>
				{/if}
				{#if why}<p class="type-body-medium" role="alert">{why}</p>{/if}
			</div>
			{#if onedit}
				<Button
					variant="text"
					iconType="full"
					aria-label={m.member_edit({ name: member.name })}
					aria-haspopup="dialog"
					aria-disabled={waits}
					onclick={() => {
						onedit(member);
					}}
				>
					<Icon icon={iconEdit} />
				</Button>
			{:else if onbringback}
				<!-- Not disabled while it saves, which would take its focus; choosing it does nothing then. -->
				<Button
					variant="text"
					aria-label={m.member_bring_back_name({ name: member.name })}
					aria-disabled={waits || saving !== undefined}
					onclick={() => {
						onbringback(member);
					}}
				>
					<span>{m.member_bring_back()}</span>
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
		/* The words of a button stay on one line; the text beside it wraps. */
		white-space: nowrap;
	}

	/* A button has a margin of its own around what shows of it, as Back has in the bar. */
	li:has(:global(button)) {
		padding-inline-end: 0.25rem;
	}

	/* On the icon or the words alone, so that the ring around a button with the focus stays whole. */
	.waits :global(button :is(svg, span)) {
		opacity: 0.38;
	}

	.who {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
		white-space: normal;
	}

	p {
		margin: 0;
		color: var(--m3c-on-surface);
	}

	.label,
	.archived {
		color: var(--m3c-on-surface-variant);
	}
</style>
