<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { onDestroy, tick, untrack } from 'svelte';
	import type { Api, UserToLink } from '#lib/api/client.ts';
	import type { CampaignReader } from '#lib/campaign.svelte.ts';
	import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
	import { login } from '#lib/login.svelte.ts';
	import { MakeCampaignState } from '#lib/make-campaign.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { stopSecondTaps } from '#lib/view/double-tap.ts';
	import MakeCampaignSheet from '#lib/view/MakeCampaignSheet.svelte';
	import UserPicker from '#lib/view/UserPicker.svelte';

	/**
	 * What makes a campaign, for an admin on the list of every campaign: the sheet with its name and
	 * its first member, and the one over it in which that member's user is chosen (docs/design/look.md,
	 * Making a campaign). It stands after the screen, which has the button that opens it, and shows its
	 * sheets there. Once the list has the campaign that was made, it opens that, unless the admin went
	 * elsewhere meanwhile; until then it can say that the campaign was made.
	 */
	let {
		api,
		kept,
		reader,
		user,
		shown,
		has,
		readShown,
		button,
		takeFocus,
		onopen
	}: {
		/** The server. The same one for as long as this is there. */
		api: Api;
		/** What each user typed and has not saved. The same one for as long as this is there. */
		kept: KeptCampaigns;
		/** Reads the admin's own campaigns, and who they are. The same one for as long as this is there. */
		reader: CampaignReader;
		/** The admin's id. The same one for as long as this is there. */
		user: string;
		/** The campaign that the address names, if any. */
		shown: string | undefined;
		/** Whether the list has the campaign with this id, as it was last read. */
		has: (campaign: string) => boolean;
		/** Reads what the screen shows, the list with it. */
		readShown: () => Promise<void>;
		/** The button that opens the sheet, while the screen has it. */
		button: () => HTMLElement | undefined;
		/** Gives focus to the screen, unless something has it or a sheet lies over it. */
		takeFocus: () => void;
		/** Called to open the campaign that was made. */
		onopen: (campaign: string) => void;
	} = $props();

	/** No state: nothing follows it. */
	let isGone = false;
	const making = new MakeCampaignState(
		untrack(() => api),
		untrack(() => kept),
		{
			user: untrack(() => user),
			read: () => {
				if (isGone || login.ended) return;
				void readShown();
				void reader.read();
			},
			close: () => sheet?.close()
		}
	);
	onDestroy(() => {
		isGone = true;
		making.user.leave();
	});
	let sheet: { close: () => void; takeFocusBack: () => void } | undefined = $state();

	/** The campaign that was made and that the list does not have yet: from which address, and whether it is to open, as long as the admin stays there. */
	let made: { id: string; name: string; from: string | undefined; opens: boolean } | undefined =
		$state.raw();

	// Another read, also one that gave the same, found the admin logged in.
	$effect(() => {
		if (reader.user?.id === user)
			untrack(() => {
				making.look();
			});
	});
	$effect(() => {
		if (making.user.isNoAdmin && !login.ended) untrack(() => void reader.read());
	});

	// Whom the browser kept with the first member, or another tab chose, the server has to name first.
	const unknownUser = $derived(making.user.unknown);
	$effect(() => {
		if (unknownUser !== undefined) untrack(() => void making.user.recognise());
	});
	/** Whether nobody can see this page, as in a tab behind another. */
	let isHidden = $state(document.visibilityState === 'hidden');
	// A username to wait for that comes from the browser or another tab has to be seen here first.
	const unseenUsername = $derived(isHidden ? undefined : making.user.unseen);
	$effect(() => (unseenUsername === undefined ? undefined : untrack(() => making.user.show())));

	// However the picker goes, the focus is back in the sheet under it.
	const isPicking = $derived(making.user.picking !== undefined);
	$effect(() => {
		if (!isPicking) return undefined;
		return () => {
			void tick().then(() => sheet?.takeFocusBack());
		};
	});

	/** Makes the campaign. When this went meanwhile, what is there by then reads what became of it. */
	async function make(): Promise<void> {
		const from = shown;
		const campaign = await making.save();
		if (isGone) {
			if (!login.ended) await reader.readUnseen(reader.open.id);
		} else if (campaign) made = { ...campaign, from, opens: true };
	}

	// Its id names nothing before the list has it, and the sheet gives back the focus before the screen goes.
	$effect(() => {
		if (!made) return;
		if (made.opens && shown !== made.from) made = { ...made, opens: false };
		else if (!making.inSheet && has(made.id)) {
			const { id, opens } = made;
			made = undefined;
			if (opens) onopen(id);
		}
	});

	/** Opens the sheet, on what was typed in it and not saved. */
	export function open(): void {
		// The admin goes on with another one, which the last one is not to take them from.
		if (made) made = { ...made, opens: false };
		making.open();
	}

	/** Gives focus to the button once the sheet has closed, also where a tap on it gave it none, or else to the screen. */
	async function leave(): Promise<void> {
		making.closed();
		await tick();
		button()?.focus();
		takeFocus();
	}

	/** Whether a sheet lies over the screen. */
	export function isCovering(): boolean {
		return making.inSheet !== undefined;
	}

	/** That a campaign was made, for as long as the list does not have it. */
	export function saysMade(): string | undefined {
		return made && m.campaign_made({ name: made.name });
	}

	const stop = stopSecondTaps();
	/** Whether the last tap was in the sheets, or opened one. */
	let wasOurs = false;
	/** Stops the second tap of a double tap that began in the sheets or opened one, wherever it lands. Two taps on the list, or on Back, are two. */
	function stopSecondTap(event: MouseEvent | KeyboardEvent): void {
		const isOurs =
			isCovering() || (event.target instanceof Node && button()?.contains(event.target) === true);
		if (isOurs || wasOurs) stop(event);
		wasOurs = isOurs;
	}
</script>

<svelte:window onclickcapture={stopSecondTap} onkeydowncapture={stopSecondTap} />
<svelte:document
	onvisibilitychange={() => {
		isHidden = document.visibilityState === 'hidden';
	}}
/>

{#if making.inSheet && making.user.line}
	<MakeCampaignSheet
		bind:this={sheet}
		unsaved={making.inSheet}
		user={making.user.line}
		ready={making.isReady}
		notSaved={making.whyNot}
		onpick={() => {
			making.user.ask();
		}}
		onagain={() => void making.user.recognise()}
		onsave={() => void make()}
		oncancel={() => {
			making.discard();
		}}
		onclose={() => void leave()}
	/>
{/if}

{#if making.user.picking}
	<UserPicker
		{...making.user.picking}
		saving={false}
		whyNot={undefined}
		onchoose={(chosen: UserToLink) => {
			making.user.choose(chosen);
		}}
		onwait={(username: string) => {
			making.user.wait(username);
		}}
		onclose={() => {
			making.user.close();
		}}
	/>
{/if}
