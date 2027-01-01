<!--
SPDX-FileCopyrightText: 2027 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import iconEdit from '@ktibow/iconset-material-symbols/edit-outline';
	import { Button, Icon } from 'm3-svelte';
	import { onDestroy, tick, untrack, type Snippet } from 'svelte';
	import ChooseVersion from '#lib/ChooseVersion.svelte';
	import RosterMembers from '#lib/RosterMembers.svelte';
	import { createApi, type Member } from '#lib/api/client.ts';
	import { ArchiveCampaign } from '#lib/archive-campaign.svelte.ts';
	import type { CampaignReader, SaidOfArchived } from '#lib/campaign.svelte.ts';
	import { apiBaseUrl } from '#lib/config.ts';
	import { CorrectAnyNameState } from '#lib/correct-any-name.svelte.ts';
	import type { NamedContent } from '#lib/correct-campaign.svelte.ts';
	import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
	import { LastDone } from '#lib/last-done.svelte.ts';
	import { endLogin, login } from '#lib/login.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import ArchiveCampaignButton from '#lib/view/ArchiveCampaignButton.svelte';
	import ArchiveCampaignSheet from '#lib/view/ArchiveCampaignSheet.svelte';
	import CampaignSheet from '#lib/view/CampaignSheet.svelte';
	import { stopSecondTaps } from '#lib/view/double-tap.ts';

	/**
	 * What changes a campaign that an admin opened from the list of every campaign, whether they are
	 * part of it or not: its members, with what changes these (RosterMembers.svelte), the pencil and the
	 * sheet for its name, and what archives it, once the admin was asked once more, and brings it back.
	 * The screen renders the rows with the button that archives it, the pencil and Bring back. Saving
	 * the name, changing a member and archiving the campaign wait for each other. Each change has the
	 * admin's own campaigns read again too, since it can be about one of them. An admin who leaves the
	 * campaign stays here: they still see it.
	 */
	let {
		content,
		listPosition,
		kept,
		reader,
		showArchived,
		readShown,
		frame,
		isBeside
	}: {
		/** The campaign as it was last read: always the same one, for the same admin. */
		content: NamedContent;
		/** Up to which change it is true whether the campaign is archived: that of the list, which says so, and not of the admin's own campaigns. */
		listPosition: string;
		/** What each user typed and has not saved. The same one for as long as this is there. */
		kept: KeptCampaigns;
		/** Reads the admin's own campaigns. The same one for as long as this is there. */
		reader: CampaignReader;
		/** Shows the campaign with this id as archived or in use in the list, as the server said. The same one for as long as this is there. */
		showArchived: (campaign: string, said: SaidOfArchived) => void;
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

	/** What was done last here. Whatever the admin does next has this stop saying why the campaign was not archived too. */
	class LastDoneHere extends LastDone {
		override forget(): void {
			super.forget();
			archiving.forget();
		}
	}
	/** Says that a member was added, archived or brought back, or that the campaign is in use again. */
	const lastDone = new LastDoneHere(() => undefined);

	/** Takes note that the admin asks to leave the campaign, before the server is asked. */
	function startLeaving(): void {
		reader.startLeaving(id);
	}

	/** Lets go of the campaign among the admin's own, of which they are no part any more, and goes on here. */
	async function leaveCampaign(goOn: () => Promise<void>): Promise<void> {
		reader.leave(id);
		await goOn();
	}

	/** What archiving the campaign and bringing it back go by: whether it is archived, and up to when, are both of the list's read. */
	const archivable = $derived({
		campaign: content.campaign,
		user: content.user,
		campaignsPosition: listPosition
	});
	/** Archives the campaign and brings it back. */
	const archiving = new ArchiveCampaign(reads.api, lastDone, {
		get content() {
			return isGone ? undefined : archivable;
		},
		show: (campaign, said) => {
			showArchived(campaign, said);
			// The admin can be part of it, and then finds it so where they choose a campaign.
			reader.showArchived(campaign, said);
		},
		read: readAgain
	});

	const stopSecondTap = stopSecondTaps();

	let members:
		| {
				rowsForScreen: () => Snippet;
				membersNow: () => readonly Member[];
				isCovering: () => boolean;
				isSaving: () => boolean;
				lookAgain: () => void;
		  }
		| undefined = $state();

	/** The sheet that corrects the campaign's name. */
	const correcting = new CorrectAnyNameState(
		reads.api,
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
	let sheet: { close: () => void; takeFocus: () => void } | undefined = $state();
	/** What the pencil stands in, while the screen has it. */
	let pencil: HTMLElement | undefined = $state();

	/** Whether the question whether to archive the campaign was put, and not left yet. */
	let asked = $state(false);
	const isAsking = $derived(asked && !archivable.campaign.archived);
	/** Whether the campaign is being archived, which waits for the others, or its name or a member saved, which wait for that. */
	const saving = $derived(archiving.saving || correcting.saving || (members?.isSaving() ?? false));
	/** What archives the campaign, while the screen has it. */
	let archive: { focusButton: () => void } | undefined = $state();

	/** Opens the sheet that corrects the name, unless the campaign is being archived. */
	function correct(): void {
		if (!archiving.saving) correcting.open();
	}

	/** Asks whether to archive the campaign, unless something of it is being saved. */
	function ask(): void {
		if (saving) return;
		lastDone.forget();
		asked = true;
	}

	/** Once what was open has closed, gives focus by `give` to what opened it, wherever that is by now and also where a tap on it gave it none, or else to the screen. */
	async function giveFocusBack(give: () => void): Promise<void> {
		await tick();
		give();
		frame.takeFocus();
	}

	/** Leaves the sheet that corrects the name. */
	function leaveSheet(): void {
		correcting.leave();
		void giveFocusBack(() => pencil?.querySelector('button')?.focus());
	}

	/** Leaves the question. A try that is under way goes on. */
	function leaveQuestion(): void {
		asked = false;
		archiving.forget();
		void giveFocusBack(() => archive?.focusButton());
	}

	/** After each read: a name's sheet with nothing corrected in it goes once the campaign is archived, and so does the question. */
	function lookAtSheets(): void {
		const sheetWent = correcting.look();
		const questionWent = asked && !isAsking;
		// It does not come back by itself once the campaign is in use again.
		if (questionWent) asked = false;
		if (sheetWent || questionWent)
			void tick().then(() => {
				frame.takeFocus();
			});
	}

	// After each read: why something failed goes once that is over, and an empty sheet and the question once the campaign is archived.
	$effect(() => {
		const [opened, { campaign }] = [members, archivable];
		untrack(() => {
			if (campaign.archived) lastDone.forgetBroughtBack();
			archiving.look();
			opened?.lookAgain();
			lookAtSheets();
		});
	});

	/** The pencil for the name, for the screen to render beside that, unless the campaign is archived. */
	export function nameControl(): Snippet | undefined {
		return content.campaign.archived ? undefined : editName;
	}

	/** The rows, with the button that adds a member and under them what archives the campaign, for the screen to render in its `main`. */
	export function rowsForScreen(): Snippet | undefined {
		return members && rows;
	}

	/** The members as the rows have them, once these are there. */
	export function membersNow(): readonly Member[] | undefined {
		return members?.membersNow();
	}

	/** Whether a sheet lies over the screen. */
	export function isCovering(): boolean {
		return isAsking || correcting.inSheet !== undefined || (members?.isCovering() ?? false);
	}

	/** Bringing the campaign back, for the screen to render in the line that says that it is archived. */
	export function bringBack() {
		return {
			saving: archiving.saving,
			whyNot: archiving.whyNotBroughtBack,
			onbringback: () => void reads.seeThrough(archiving.bringBack())
		};
	}

	/** What to say was done last, until the admin goes on. */
	export function done(): string | undefined {
		return lastDone.ofMember ?? lastDone.broughtAnyBack;
	}
</script>

<!-- A tap here can bring what changes something or throws it away under the finger. -->
<svelte:window onclickcapture={stopSecondTap} onkeydowncapture={stopSecondTap} />

{#snippet editName()}
	<div class={{ waits: archiving.saving }} bind:this={pencil}>
		<Button
			variant="text"
			iconType="full"
			aria-label={m.one_campaign_edit_name()}
			aria-haspopup="dialog"
			aria-disabled={archiving.saving}
			onclick={correct}
		>
			<Icon icon={iconEdit} />
		</Button>
	</div>
{/snippet}

{#snippet rows()}
	{@render members?.rowsForScreen()()}
	{#if !content.campaign.archived}
		<ArchiveCampaignButton
			bind:this={archive}
			{saving}
			whyNot={archiving.whyNotArchived}
			isCovered={isCovering()}
			onask={ask}
		/>
	{/if}
{/snippet}

<RosterMembers
	bind:this={members}
	{content}
	{kept}
	{reads}
	{lastDone}
	{frame}
	{startLeaving}
	{leaveCampaign}
	waits={archiving.saving}
	archivedHeading={{ text: m.one_campaign_archived_members(), element: isBeside ? 'h3' : 'h2' }}
/>

{#if correcting.inSheet}
	<!-- Without the number: an admin who is not part of the campaign is not given it. -->
	<CampaignSheet
		bind:this={sheet}
		unsaved={correcting.inSheet.typed}
		numbers={undefined}
		notSaved={correcting.whyNot}
		onsave={() => void reads.seeThrough(correcting.save())}
		oncancel={() => {
			correcting.discard();
		}}
		onclose={leaveSheet}
	/>
{/if}

{#if isAsking}
	<ArchiveCampaignSheet
		name={content.campaign.name}
		saving={archiving.saving}
		whyNot={archiving.whyNotArchived}
		onarchive={() => void reads.seeThrough(archiving.archive())}
		onclose={leaveQuestion}
	/>
{/if}

<ChooseVersion {correcting} seeThrough={reads.seeThrough} takeFocus={() => sheet?.takeFocus()} />

<style>
	/* As the pencils of the members are, which wait with it (view/Roster.svelte). */
	.waits :global(svg) {
		opacity: 0.38;
	}
</style>
