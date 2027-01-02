<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import RosterMembers from '#lib/RosterMembers.svelte';
	import { createApi, type Member } from '#lib/api/client.ts';
	import type { CampaignReader, RosterContent } from '#lib/campaign.svelte.ts';
	import { apiBaseUrl } from '#lib/config.ts';
	import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
	import { LastDone } from '#lib/last-done.svelte.ts';
	import { endLogin, login } from '#lib/login.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { stopSecondTaps } from '#lib/view/double-tap.ts';

	/**
	 * The members of a campaign that an admin opened from the list of every campaign, with what
	 * changes them (RosterMembers.svelte), whether the admin is part of it or not. Each change has the
	 * admin's own campaigns read again too, since it can be about themselves. An admin who leaves the
	 * campaign stays here: they still see it.
	 */
	let {
		content,
		kept,
		reader,
		readShown,
		frame,
		isBeside
	}: {
		/** The campaign as it was last read: always the same one, for the same admin. */
		content: RosterContent;
		/** What each user typed and has not saved. The same one for as long as this is there. */
		kept: KeptCampaigns;
		/** Reads the admin's own campaigns. The same one for as long as this is there. */
		reader: CampaignReader;
		/** Reads what the screen shows, and settles once that ended. The same one for as long as this is there. */
		readShown: () => Promise<void>;
		/** The screen, which takes the focus unless something has it or a sheet lies over it. */
		frame: { takeFocus: () => void; isFocusFree: () => boolean };
		/** Whether the rows stand in the pane beside the list, under headings one level deeper. */
		isBeside: boolean;
	} = $props();

	// The prop gives what is open by then once this has gone.
	const { id } = untrack(() => content.campaign);
	/** No state: nothing follows it. */
	let isGone = false;
	onDestroy(() => {
		isGone = true;
	});

	/** Read the screen and the admin's own campaigns again, and wait for both: not once the login has ended, when that could only fail. */
	async function readAgain(): Promise<void> {
		if (!login.ended && !isGone) await Promise.all([readShown(), reader.read()]);
	}
	const read = () => void readAgain();
	const reads = {
		api: createApi({
			baseUrl: apiBaseUrl(),
			onLoginEnded: endLogin,
			onCampaignGone: read,
			onCampaignArchived: read
		}),
		get isGone() {
			return isGone;
		},
		read,
		readAgain,
		/** Wait for a change that the admin asked for. When this went meanwhile, what is there by then reads what became of it. */
		seeThrough: async (change: Promise<void>) => {
			await change;
			if (isGone && !login.ended) await reader.readUnseen(reader.open.id);
		}
	};

	/** Says that a member was added, archived or brought back. */
	const lastDone = new LastDone(() => undefined);

	/** Takes note that the admin asks to leave the campaign, before the server is asked. */
	function startLeaving(): void {
		reader.startLeaving(id);
	}

	/** Lets go of the campaign among the admin's own, of which they are no part any more, and goes on here. */
	async function leaveCampaign(goOn: () => Promise<void>): Promise<void> {
		reader.leave(id);
		await goOn();
	}

	const stopSecondTap = stopSecondTaps();

	let members:
		| {
				rowsForScreen: () => Snippet;
				membersNow: () => readonly Member[];
				isCovering: () => boolean;
				lookAgain: () => void;
		  }
		| undefined = $state();

	// After each read: why something failed goes once that is over, and an empty sheet once the campaign is archived.
	$effect(() => {
		const [opened] = [members, content];
		untrack(() => opened?.lookAgain());
	});

	/** The rows, with the button that adds a member, for the screen to render in its `main`. */
	export function rowsForScreen(): Snippet | undefined {
		return members?.rowsForScreen();
	}

	/** The members as the rows have them, once these are there. */
	export function membersNow(): readonly Member[] | undefined {
		return members?.membersNow();
	}

	/** Whether a sheet lies over the screen. */
	export function isCovering(): boolean {
		return members?.isCovering() ?? false;
	}

	/** What to say was done last, until the admin goes on. */
	export function done(): string | undefined {
		return lastDone.ofMember;
	}
</script>

<!-- A tap here can bring what changes something or throws it away under the finger. -->
<svelte:window onclickcapture={stopSecondTap} onkeydowncapture={stopSecondTap} />

<RosterMembers
	bind:this={members}
	{content}
	{kept}
	{reads}
	{lastDone}
	{frame}
	{startLeaving}
	{leaveCampaign}
	archivedHeading={{ text: m.one_campaign_archived_members(), element: isBeside ? 'h3' : 'h2' }}
/>
