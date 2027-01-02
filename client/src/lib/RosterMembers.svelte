<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { onDestroy, onMount, tick, untrack, type Snippet } from 'svelte';
	import ChooseVersion from '#lib/ChooseVersion.svelte';
	import MemberSheet from '#lib/view/MemberSheet.svelte';
	import Roster from '#lib/view/Roster.svelte';
	import UserPicker from '#lib/view/UserPicker.svelte';
	import { AddMemberState } from '#lib/add-member.svelte.ts';
	import type { Member, UserToLink } from '#lib/api/client.ts';
	import { ArchiveMember } from '#lib/archive-member.svelte.ts';
	import type { RosterContent } from '#lib/campaign.svelte.ts';
	import { ChooseUserState, type UserLine } from '#lib/choose-user.svelte.ts';
	import { CorrectMemberState } from '#lib/correct-member.svelte.ts';
	import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
	import type { LastDone } from '#lib/last-done.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { ScreenReads } from '#lib/screen-reads.ts';

	/**
	 * A campaign's members on a screen, with what changes them: the archived ones apart, a pencil at
	 * each of the others for the sheet that corrects their name, links a user to them or unlinks
	 * theirs, has them wait for a username, and archives them, Bring back at each archived one, and a
	 * button to add one (docs/design/look.md, The roster). In an archived campaign they can only be
	 * read. It stands after the screen and shows the sheets there, since they stand beside the screen's
	 * `main` and not in it. The rows it gives to that screen, to render in its `main` (`rowsForScreen`).
	 * While something else of the campaign is under way that its changes have to wait for (`waits`),
	 * nothing here opens or is sent, then or later by itself, and what is typed stays. It tells in turn
	 * whether anything of it is being saved (`isSaving`).
	 */
	let {
		content,
		kept,
		reads,
		lastDone,
		frame,
		startLeaving,
		leaveCampaign,
		waits = false,
		archivedHeading = { text: m.roster_archived(), element: 'h2' }
	}: {
		/** The campaign as it was last read: always the same one, for the same user. */
		content: RosterContent;
		/** What each user typed and has not saved. The same one for as long as the screen is there. */
		kept: KeptCampaigns;
		/** Asks the server for the screen, and says whether that is gone. The same one for as long as the screen is there. */
		reads: Pick<ScreenReads, 'api' | 'isGone' | 'read' | 'readAgain' | 'seeThrough'>;
		/** Says what was done last. The same one for as long as the screen is there. */
		lastDone: Pick<LastDone, 'forget' | 'sayMemberAdded' | 'sayMemberArchived'>;
		/** The screen, once it is there: it takes the focus unless something has it or a sheet lies over it, and tells whether no control has it. */
		frame: { takeFocus: () => void; isFocusFree: () => boolean } | undefined;
		/** Takes note, before the server is asked, that the user asks to leave the campaign. */
		startLeaving: () => void;
		/** Lets go of the campaign, once the user is no part of it any more, and goes on elsewhere, or here with what it is given. */
		leaveCampaign: (goOn: () => Promise<void>) => Promise<void>;
		/** Whether all that changes a member waits, as for the campaign to be archived. */
		waits?: boolean;
		/** What stands above the archived members, and the element that gives it its level on the screen. */
		archivedHeading?: { text: string; element: 'h2' | 'h3' };
	} = $props();

	const { api, readAgain, read, seeThrough } = untrack(() => reads);

	/** Has a change sent that the user asked for, unless that waits: then nothing comes of it, later neither. */
	function send(change: () => Promise<void>): void {
		if (!waits) void seeThrough(change());
	}

	/** Archives a member and brings one back. */
	const archiving = new ArchiveMember(
		api,
		untrack(() => lastDone),
		{
			get content() {
				return reads.isGone ? undefined : content;
			},
			read: readAgain,
			follow: (member) => void follow(member),
			startLeaving: () => {
				startLeaving();
			},
			leave: (goOn) => leaveCampaign(goOn)
		}
	);
	/** The user of the member whose sheet is open, the sheet in which one is chosen, and the question before one is unlinked. */
	const choosing = new ChooseUserState(api, {
		get content() {
			return reads.isGone ? undefined : content;
		},
		get members() {
			return archiving.members;
		},
		read: readAgain,
		startLeaving: () => {
			startLeaving();
		},
		leave: (goOn) => leaveCampaign(goOn)
	});
	// What renders this takes note only after it that the screen is gone: neither of these asks for that.
	onDestroy(() => {
		choosing.leave();
		adding.user.leave();
	});
	const inUse = $derived(choosing.members.filter(({ archived }) => !archived));
	const archivedMembers = $derived(choosing.members.filter(({ archived }) => archived));
	/** The sheet that adds a member. */
	const adding = new AddMemberState(
		api,
		untrack(() => kept),
		untrack(() => lastDone),
		{
			get content() {
				return content;
			},
			read,
			close: () => sheet?.close()
		}
	);
	let sheet: { close: () => void; takeFocusBack: () => void } | undefined = $state();
	// As it opens, before the effects below. The screen asks for it only after later reads, since it opens first.
	onMount(lookAgain);
	// Whom the browser kept with the member to add, or another tab chose, the server has to name first.
	const unknownUser = $derived(adding.user.unknown);
	$effect(() => {
		if (unknownUser !== undefined) untrack(() => void adding.user.recognise());
	});
	/** Whether nobody can see this page, as in a tab behind another. */
	let isHidden = $state(document.visibilityState === 'hidden');
	// A username to wait for that comes from the browser or another tab has to be seen here first.
	const unseenUsername = $derived(isHidden ? undefined : adding.user.unseen);
	$effect(() => (unseenUsername === undefined ? undefined : untrack(() => adding.user.show())));
	/** The sheet that corrects a member's name. */
	const correcting = new CorrectMemberState(
		api,
		untrack(() => kept),
		untrack(() => lastDone),
		{
			get content() {
				return content;
			},
			read,
			close: () => correctSheet?.close()
		}
	);
	let correctSheet:
		{ close: () => void; takeFocus: () => void; takeFocusBack: () => void } | undefined = $state();
	/** Archiving the member that this sheet is of, unless they are archived. The user is asked once more about their own, since they then leave the campaign. */
	const archive = $derived.by(() => {
		const id = correcting.inSheet?.member;
		if (id === undefined) return undefined;
		const member = inUse.find((each) => each.id === id);
		const campaign = content.campaign.name;
		return {
			saving: archiving.saving === id,
			waits: archiving.saving !== undefined,
			whyNot: archiving.whyNot(id),
			question:
				member?.user_id === content.user.id
					? {
							heading: m.member_archive_yourself(),
							// An admin still sees that there is such a campaign, and may read who is in it.
							about: content.user.is_admin
								? m.member_archive_yourself_about_admin({ campaign })
								: m.member_archive_yourself_about({ campaign })
						}
					: undefined,
			onchoose:
				member && !content.campaign.archived
					? () => {
							send(() => {
								choosing.forget();
								return archiving.send(member, true);
							});
						}
					: undefined
		};
	});

	/** Takes note that the roster was read again: what that made untrue is no longer said, and a sheet with nothing typed in it goes once the campaign is archived. To be called after each read, from an effect and untracked. */
	export function lookAgain(): void {
		archiving.look();
		choosing.look();
		const [addingWent, correctingWent] = [adding.look(), correcting.look()];
		// Not whenever no sheet is open: the member's row may say why linking or unlinking failed.
		if (correctingWent) choosing.leave();
		if (addingWent || correctingWent) void tick().then(takeFocus);
	}

	const takeFocus = () => frame?.takeFocus();
	/** What the button to add a member stands in, while it is there. */
	let add: HTMLElement | undefined = $state();

	/** Gives focus to the button once the sheet has closed, also where a tap on it gave it none, or else to the screen. */
	async function leaveSheet(): Promise<void> {
		adding.closed();
		await tick();
		add?.querySelector('button')?.focus();
		takeFocus();
	}

	/** The rows of the members in use, and of the archived ones. */
	let rows: { focusButtonOf: (member: string) => boolean } | undefined = $state();
	let archivedRows: typeof rows = $state();

	/** Gives focus to the button in a member's row, wherever that is by now, or else to the screen. */
	function focusRowOf(member: string): void {
		if (!rows?.focusButtonOf(member) && !archivedRows?.focusButtonOf(member)) takeFocus();
	}

	/** Goes along with a member to the other list: their sheet closes, and the button there gets the focus unless the user is elsewhere by now. */
	async function follow(member: string): Promise<void> {
		if (reads.isGone) return;
		if (correcting.inSheet?.member === member) correctSheet?.close();
		await tick();
		// A tap gives a button no focus in every browser: what it is in has it then.
		if (frame?.isFocusFree()) focusRowOf(member);
	}

	/** Gives focus to the button in the member's row once their sheet has closed, also where a tap on it gave it none. */
	async function leaveCorrection(): Promise<void> {
		const member = correcting.inSheet?.member;
		correcting.leave();
		choosing.leave();
		archiving.forget();
		await tick();
		if (member === undefined) takeFocus();
		else focusRowOf(member);
	}

	/** Saves what the sheet holds, unless the member is being archived, or their user or username changed. */
	function saveCorrection(): void {
		if (archive?.saving || choosing.line?.saving) return;
		send(() => {
			archiving.forget();
			choosing.forget();
			return correcting.save();
		});
	}

	/** Why a member was not archived, brought back, linked, unlinked or had to wait, for their row: while their sheet is open that says it. */
	const whyNot = (member: string) =>
		correcting.inSheet?.member === member
			? undefined
			: (archiving.whyNot(member) ?? choosing.whyNot(member));

	/** Brings an archived member back, unless that waits or a try is under way for one, which is then left as it is. */
	function bringMemberBack(member: Member): void {
		send(() => {
			choosing.forget();
			return archiving.send(member, false);
		});
	}

	/** Opens the sheet that adds a member, unless that waits. */
	function openAdding(): void {
		if (waits) return;
		archiving.forget();
		choosing.forget();
		adding.open();
	}

	/** Opens the sheet that corrects a member, unless that waits. */
	function correct(member: Member): void {
		if (waits) return;
		archiving.forget();
		correcting.open(member);
		choosing.enter(member.id);
	}

	/** Opens the sheet over that one, to choose the member's user. */
	function pickUser(): void {
		archiving.forget();
		choosing.ask();
	}

	/** Has the sheet ask whether to unlink the member's user. */
	function askToUnlink(): void {
		archiving.forget();
		choosing.askToUnlink();
	}

	/** Takes away the username that the member waits for. */
	function removeUsername(username: string): void {
		send(() => {
			archiving.forget();
			return choosing.stopWaiting(username);
		});
	}

	/** The sheet in which a user is chosen, for the member to add or the one whose sheet is open, and what a choice does there. */
	const picking = $derived.by(() => {
		if (adding.user.picking) {
			const onchoose = (user: UserToLink) => {
				adding.user.choose(user);
			};
			const onwait = (username: string) => {
				adding.user.wait(username);
			};
			return { ...adding.user.picking, saving: false, whyNot: undefined, onchoose, onwait };
		}
		if (!choosing.picking) return undefined;
		const { member, ...rest } = choosing.picking;
		const onchoose = (user: UserToLink) => {
			send(() => choosing.choose(user));
		};
		const onwait = (username: string) => {
			send(() => choosing.wait(username));
		};
		return { ...rest, name: member.name, onchoose, onwait };
	});

	/** The user's line in a sheet. That it waits has every button there wait but those that save and close, and the one that asks again who was chosen. */
	const waiting = (line: UserLine | undefined) => line && { ...line, waits: waits || line.waits };

	/** The sheet that corrects a name, as the choice between both versions has it. */
	const versions = {
		get versions() {
			return correcting.versions;
		},
		goOnWith: (version: 'mine' | 'theirs') =>
			waits ? Promise.resolve() : correcting.goOnWith(version),
		stopChoosing: () => {
			correcting.stopChoosing();
		}
	};

	// However that sheet goes, the focus is back in the one under it. That one can go with it.
	const isPicking = $derived(picking !== undefined);
	$effect(() => {
		if (!isPicking) return undefined;
		return () => {
			void tick().then(() => (sheet ?? correctSheet)?.takeFocusBack());
		};
	});

	/** The rows, with the button that adds a member, for the screen to render in its `main`. */
	export function rowsForScreen(): Snippet {
		return members;
	}

	/** The members as the rows have them: as they were read last, but for what the server said of one since. */
	export function membersNow(): readonly Member[] {
		return choosing.members;
	}

	/** Whether anything of the members is being saved, also once its sheet has closed. Of what another screen of this page began, that is an addition and a name alone, as `SetupListsState.saving` has it. */
	export function isSaving(): boolean {
		return (
			adding.saving ||
			correcting.saving ||
			archiving.saving !== undefined ||
			choosing.saving !== undefined
		);
	}

	/** Whether a sheet lies over the screen. */
	export function isCovering(): boolean {
		return (adding.inSheet ?? correcting.inSheet) !== undefined;
	}
</script>

<svelte:document
	onvisibilitychange={() => {
		isHidden = document.visibilityState === 'hidden';
	}}
/>

{#snippet members()}
	{#if inUse.length > 0}
		<Roster
			bind:this={rows}
			members={inUse}
			user={content.user.id}
			onedit={content.campaign.archived ? undefined : correct}
			saving={correcting.inSheet ? undefined : (archiving.saving ?? choosing.saving)}
			{waits}
			{whyNot}
		/>
	{/if}
	{#if !content.campaign.archived}
		<div class="add" bind:this={add}>
			<Button variant="tonal" aria-haspopup="dialog" aria-disabled={waits} onclick={openAdding}>
				{m.member_add()}
			</Button>
		</div>
	{/if}
	{#if archivedMembers.length > 0}
		<svelte:element this={archivedHeading.element} class="heading type-title-small">
			{archivedHeading.text}
		</svelte:element>
		<Roster
			bind:this={archivedRows}
			members={archivedMembers}
			user={content.user.id}
			onbringback={content.campaign.archived ? undefined : bringMemberBack}
			saving={archiving.saving}
			{waits}
			{whyNot}
		/>
	{/if}
{/snippet}

{#if adding.inSheet}
	<MemberSheet
		bind:this={sheet}
		heading={m.member_add()}
		action={m.sheet_add()}
		ready={adding.isReady}
		unsaved={adding.inSheet}
		notSaved={adding.whyNot}
		user={waiting(adding.user.line)}
		onpick={() => {
			adding.user.ask();
		}}
		onpicknobody={() => {
			adding.user.chooseNobody();
		}}
		onagain={() => void adding.user.recognise()}
		onsave={() => {
			send(() => adding.save());
		}}
		oncancel={() => {
			adding.discard();
		}}
		onclose={() => void leaveSheet()}
	/>
{/if}

{#if correcting.inSheet}
	{const unsaved = $derived(correcting.inSheet.typed)}
	<MemberSheet
		bind:this={correctSheet}
		heading={m.member_edit_heading()}
		action={m.correct_save()}
		ready={unsaved.isComplete}
		{unsaved}
		notSaved={correcting.whyNot}
		{archive}
		user={waiting(choosing.line)}
		onpick={pickUser}
		onasktounlink={askToUnlink}
		onunlink={() => {
			send(() => choosing.unlink());
		}}
		onkeep={() => {
			choosing.keep();
		}}
		onremove={removeUsername}
		onsave={saveCorrection}
		oncancel={() => {
			correcting.discard();
		}}
		onclose={() => void leaveCorrection()}
	/>
{/if}

{#if picking}
	<UserPicker
		{...picking}
		onclose={() => {
			adding.user.close();
			choosing.close();
		}}
	/>
{/if}

<ChooseVersion correcting={versions} {seeThrough} takeFocus={() => correctSheet?.takeFocus()} />

<style>
	.heading {
		margin: 0;
		padding: 1.25rem 1rem 0.25rem;
		color: var(--m3c-on-surface-variant);
	}

	.add {
		padding: 0.75rem 1rem 0;
	}
</style>
