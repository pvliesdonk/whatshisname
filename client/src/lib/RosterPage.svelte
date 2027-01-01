<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { onDestroy, tick, untrack } from 'svelte';
	import CampaignScreen from '#lib/CampaignScreen.svelte';
	import BothTexts from '#lib/view/BothTexts.svelte';
	import MemberSheet from '#lib/view/MemberSheet.svelte';
	import Roster from '#lib/view/Roster.svelte';
	import UserPicker from '#lib/view/UserPicker.svelte';
	import { AddMemberState } from '#lib/add-member.svelte.ts';
	import type { Member, UserToLink } from '#lib/api/client.ts';
	import { ArchiveMember } from '#lib/archive-member.svelte.ts';
	import type { ScreenProps } from '#lib/campaign-screens.ts';
	import { ChooseUserState } from '#lib/choose-user.svelte.ts';
	import { CorrectMemberState } from '#lib/correct-member.svelte.ts';
	import { LastDone } from '#lib/last-done.svelte.ts';
	import { login } from '#lib/login.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { ScreenReads } from '#lib/screen-reads.ts';

	/**
	 * A campaign's roster: its members, the archived ones apart, a pencil at each of the others for
	 * the sheet that corrects their name, links a user to them or unlinks theirs, has them wait for a
	 * username, and archives them, Bring back at each archived one, and a button to add one, with a
	 * user, a username to wait for or neither (docs/design/look.md, The roster). An archived
	 * campaign's has the line that says so, and none of these. All of it scrolls as one.
	 */
	let { reader, campaign: given, content, kept, onback }: ScreenProps = $props();

	// Always the same one. The prop gives what is open by then once the screen has gone.
	const own = untrack(() => given);
	const reads = untrack(() => new ScreenReads(reader, own));
	// First, so that whatever stops below knows that the screen is gone.
	onDestroy(() => {
		reads.end();
	});
	const { api, readAgain, read, seeThrough } = reads;

	/**
	 * Lets go of the campaign, of which the user is no part any more, and reads what is there for them
	 * instead. This screen goes with the campaign, so it does not wait for that as `readAgain` does.
	 */
	async function leaveCampaign(): Promise<void> {
		if (own.id !== undefined) reader.leave(own.id);
		if (!login.ended) await reader.read();
	}

	/** Takes note that the user asks to leave the campaign, before the server is asked. */
	function startLeaving(): void {
		reader.startLeaving(content.campaign.id);
	}

	/** Says that a member was added, archived or brought back, or that the campaign is in use again. */
	const lastDone = new LastDone(() => content);
	/** Archives a member and brings one back. */
	const archiving = new ArchiveMember(api, lastDone, {
		get content() {
			return reads.isGone ? undefined : content;
		},
		read: readAgain,
		follow: (member) => void follow(member),
		startLeaving,
		leave: leaveCampaign
	});
	/** The user of the member whose sheet is open, the sheet in which one is chosen, and the question before one is unlinked. */
	const choosing = new ChooseUserState(api, {
		get content() {
			return reads.isGone ? undefined : content;
		},
		get members() {
			return archiving.members;
		},
		read: readAgain,
		startLeaving,
		leave: leaveCampaign
	});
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
		lastDone,
		{
			get content() {
				return content;
			},
			read,
			close: () => sheet?.close()
		}
	);
	let sheet: { close: () => void; takeFocusBack: () => void } | undefined = $state();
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
		lastDone,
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
							about: m.member_archive_yourself_about({ campaign })
						}
					: undefined,
			onchoose:
				member && !content.campaign.archived
					? () => {
							choosing.forget();
							void seeThrough(archiving.send(member, true));
						}
					: undefined
		};
	});

	/** After each read: what it made untrue is no longer said, and a sheet with nothing typed in it goes once the campaign is archived. */
	function lookAgain(): void {
		archiving.look();
		choosing.look();
		const [addingWent, correctingWent] = [adding.look(), correcting.look()];
		// Not whenever no sheet is open: the member's row may say why linking or unlinking failed.
		if (correctingWent) choosing.leave();
		if (addingWent || correctingWent) void tick().then(takeFocus);
	}

	/** What the roster has in common with the campaign's other screens, which can take the focus. */
	let frame: { takeFocus: () => void; isFocusFree: () => boolean } | undefined = $state();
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
		archiving.forget();
		choosing.forget();
		void seeThrough(correcting.save());
	}

	/** Why a member was not archived, brought back, linked, unlinked or had to wait, for their row: while their sheet is open that says it. */
	const whyNot = (member: string) =>
		correcting.inSheet?.member === member
			? undefined
			: (archiving.whyNot(member) ?? choosing.whyNot(member));

	/** Brings an archived member back, unless a try is under way for one, which is then left as it is. */
	function bringMemberBack(member: Member): void {
		choosing.forget();
		void seeThrough(archiving.send(member, false));
	}

	/** Opens the sheet that corrects a member. */
	function correct(member: Member): void {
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
		archiving.forget();
		void seeThrough(choosing.stopWaiting(username));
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
		const onchoose = (user: UserToLink) => void seeThrough(choosing.choose(user));
		const onwait = (username: string) => void seeThrough(choosing.wait(username));
		return { ...rest, name: member.name, onchoose, onwait };
	});

	// However that sheet goes, the focus is back in the one under it. That one can go with it.
	const isPicking = $derived(picking !== undefined);
	$effect(() => {
		if (!isPicking) return undefined;
		return () => {
			void tick().then(() => (sheet ?? correctSheet)?.takeFocusBack());
		};
	});

	// Once there is nothing to choose any more, as when another tab chose, both versions do not
	// open by themselves for a next time, and focus goes to the name if nothing has it.
	const isChoosing = $derived(correcting.versions !== undefined);
	$effect(() => {
		if (!isChoosing) return undefined;
		return () => {
			void tick().then(() => {
				correcting.stopChoosing();
				if (document.activeElement === document.body) correctSheet?.takeFocus();
			});
		};
	});
</script>

<svelte:document
	onvisibilitychange={() => {
		isHidden = document.visibilityState === 'hidden';
	}}
/>

<CampaignScreen
	bind:this={frame}
	title={m.roster()}
	{reader}
	campaign={own}
	{content}
	{kept}
	{onback}
	{reads}
	{lastDone}
	isCovered={(adding.inSheet ?? correcting.inSheet) !== undefined}
	onread={lookAgain}
>
	<p class="about type-body-medium">{m.roster_about()}</p>
	<Roster
		bind:this={rows}
		members={inUse}
		user={content.user.id}
		onedit={content.campaign.archived ? undefined : correct}
		saving={correcting.inSheet ? undefined : (archiving.saving ?? choosing.saving)}
		{whyNot}
	/>
	{#if !content.campaign.archived}
		<div class="add" bind:this={add}>
			<Button
				variant="tonal"
				aria-haspopup="dialog"
				onclick={() => {
					archiving.forget();
					choosing.forget();
					adding.open();
				}}
			>
				{m.member_add()}
			</Button>
		</div>
	{/if}
	{#if archivedMembers.length > 0}
		<h2 class="type-title-small">{m.roster_archived()}</h2>
		<Roster
			bind:this={archivedRows}
			members={archivedMembers}
			user={content.user.id}
			onbringback={content.campaign.archived ? undefined : bringMemberBack}
			saving={archiving.saving}
			{whyNot}
		/>
	{/if}
</CampaignScreen>

{#if adding.inSheet}
	<MemberSheet
		bind:this={sheet}
		heading={m.member_add()}
		action={m.sheet_add()}
		ready={adding.isReady}
		unsaved={adding.inSheet}
		notSaved={adding.whyNot}
		user={adding.user.line}
		onpick={() => {
			adding.user.ask();
		}}
		onpicknobody={() => {
			adding.user.chooseNobody();
		}}
		onagain={() => void adding.user.recognise()}
		onsave={() => void seeThrough(adding.save())}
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
		user={choosing.line}
		onpick={pickUser}
		onasktounlink={askToUnlink}
		onunlink={() => void seeThrough(choosing.unlink())}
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

{#if correcting.versions}
	<!-- A name mentions nothing. -->
	<BothTexts
		{...correcting.versions}
		entities={[]}
		onadd={() => void seeThrough(correcting.goOnWith('mine'))}
		onleave={() => void seeThrough(correcting.goOnWith('theirs'))}
		onclose={() => {
			correcting.stopChoosing();
		}}
	/>
{/if}

<style>
	p,
	h2 {
		margin: 0;
	}

	.add {
		padding: 0.75rem 1rem 0;
	}

	.about {
		padding: 0.5rem 1rem;
		color: var(--m3c-on-surface-variant);
	}

	h2 {
		padding: 1.25rem 1rem 0.25rem;
		color: var(--m3c-on-surface-variant);
	}
</style>
