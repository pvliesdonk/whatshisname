<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { onDestroy, onMount, tick, untrack, type Snippet } from 'svelte';
	import { goto, onNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { placeAt, type Address, type Place } from '#lib/address.ts';
	import ArchivedLine from '#lib/view/ArchivedLine.svelte';
	import BehindLine from '#lib/view/BehindLine.svelte';
	import BothTexts from '#lib/view/BothTexts.svelte';
	import CampaignsSheet from '#lib/view/CampaignsSheet.svelte';
	import CorrectEntrySheet from '#lib/view/CorrectEntrySheet.svelte';
	import EditEntitySheet from '#lib/view/EditEntitySheet.svelte';
	import EntityPanel from '#lib/view/EntityPanel.svelte';
	import MainAndPanel from '#lib/view/MainAndPanel.svelte';
	import MainScreen from '#lib/view/MainScreen.svelte';
	import MoveEntitySheet from '#lib/view/MoveEntitySheet.svelte';
	import NewEntitySheet from '#lib/view/NewEntitySheet.svelte';
	import NoneInUse from '#lib/view/NoneInUse.svelte';
	import SessionSheet from '#lib/view/SessionSheet.svelte';
	import TopBar from '#lib/view/TopBar.svelte';
	import WhatWaits from '#lib/view/WhatWaits.svelte';
	import WhatWasDone from '#lib/view/WhatWasDone.svelte';
	import { dateOn } from '#lib/view/dates.ts';
	import { entryView } from '#lib/view/entry.ts';
	import { setMentionSource } from '#lib/view/mention-offer.svelte.ts';
	import {
		createApi,
		type Entity,
		type EntityWithJournal,
		type List,
		type User
	} from '#lib/api/client.ts';
	import { AddSheetState } from '#lib/add-sheet.svelte.ts';
	import { AfterAdding } from '#lib/after-adding.ts';
	import { versionsOfCorrection, versionsOfEntity, versionsOfText } from '#lib/both-versions.ts';
	import type {
		CampaignContent,
		CampaignReader,
		NumberedSession,
		OpenCampaign
	} from '#lib/campaign.svelte.ts';
	import { CampaignSessions } from '#lib/campaign-sessions.svelte.ts';
	import { ArchiveCampaign } from '#lib/archive-campaign.svelte.ts';
	import { ChoiceState } from '#lib/choice.svelte.ts';
	import { apiBaseUrl } from '#lib/config.ts';
	import { CorrectSheetState } from '#lib/correct-sheet.svelte.ts';
	import { UnsavedEntryCorrection } from '#lib/entry-correction.svelte.ts';
	import { versionsOfEntry } from '#lib/entry-versions.ts';
	import { endLogin, login, onShownAgain } from '#lib/login.svelte.ts';
	import type { UnsavedEntity } from '#lib/new-entity.svelte.ts';
	import { JournalReader } from '#lib/journal.svelte.ts';
	import type { KeptCampaigns } from '#lib/kept-campaigns.svelte.ts';
	import { sessionOf } from '#lib/kept-texts.svelte.ts';
	import { LastDone } from '#lib/last-done.svelte.ts';
	import { MoveSheetState } from '#lib/move-sheet.svelte.ts';
	import type { EntityMove } from '#lib/move.svelte.ts';
	import { whyNotCorrected, type TypedCorrection } from '#lib/not-corrected.ts';
	import { whyFailed } from '#lib/not-saved.ts';
	import { whyNotSavedInSheet } from '#lib/not-saved-in-sheet.ts';
	import { Opening } from '#lib/opening.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { SessionSheetState } from '#lib/session-sheet.svelte.ts';
	import type { SessionStart } from '#lib/session-start.svelte.ts';
	import { hasPanel, ShownCampaign, titleNow } from '#lib/shown-campaign.svelte.ts';
	import { StaysOpen, whyInArchived, type TypedNow } from '#lib/stays-open.svelte.ts';
	import { TitleMatches } from '#lib/title-matches.svelte.ts';
	import { Waiting, type LeftOver } from '#lib/waiting.svelte.ts';
	import { whyNotSent, Writing } from '#lib/writing.ts';

	/**
	 * A campaign's page: its lists at #/<its id>, and at #/<its id>/<an entity's id> that
	 * entity's panel too: one page at both addresses, which MainAndPanel lays out. It stays
	 * while the user is part of none, so that what they typed is there to read. Another campaign
	 * gets a page of its own, so nothing that is open or said here is about two of them. So does the
	 * list of the user's campaigns, in place of the lists while all are archived.
	 */
	let {
		params,
		reader,
		campaign: given,
		comesBack,
		kept: keptTyped,
		menu,
		logOutProblem,
		outside
	}: {
		/** What the address names. */
		params: Address;
		/** Reads the campaign that is open, which can turn out to be another one. The same one for as long as the page is there. */
		reader: CampaignReader;
		/** What it read of this page's campaign. The same one for as long as this component is there. */
		campaign: OpenCampaign;
		/** Whether the user comes back to it from another screen. The same for as long as this component is there. */
		comesBack: boolean;
		/** What each user typed and has not saved, in each campaign, also in an earlier page. The same one for as long as the page is there. */
		kept: KeptCampaigns;
		/** The content of the top bar's menu, given the menu's id. */
		menu: Snippet<[menuId: string]>;
		/** What went wrong with logging out, said above the lists. */
		logOutProblem: string | undefined;
		/** What a user reads who is part of no campaign, in place of the lists. */
		outside: Snippet<[user: User]>;
	} = $props();

	const api = createApi({
		baseUrl: apiBaseUrl(),
		onLoginEnded: endLogin,
		onCampaignGone: readCampaign,
		onCampaignArchived: readCampaign
	});
	// Always the same ones, so nothing that is made with them below has to follow them. What goes
	// on once this component has gone, as a save does, goes on with its own campaign.
	const own = untrack(() => given);
	const keptOfAll = untrack(() => keptTyped);
	/** What is typed in this campaign and not saved. */
	const kept = keptOfAll.at(own);
	/**
	 * Whether this component has gone, as when another campaign took this one's place. A save can
	 * still end then. It has nothing to show here any more, and `seeThrough` has the screen that is
	 * there by then read what became of it. No state, so that nothing that went with it is worked
	 * out again.
	 */
	let isGone = false;
	onDestroy(() => {
		isGone = true;
	});
	/** Whether another screen had this one's place until now. */
	const isBack = untrack(() => comesBack);
	/** Where the address leads, by the user's campaigns as they were last read. */
	const place = $derived(placeAt(params, own.content?.campaigns ?? []));
	/** The id the address gives for an entity, which this campaign may not have. */
	const named = $derived(place.entity);
	/** Where the page opens, and from when it is there. */
	const opening: Opening = new Opening(
		kept,
		{
			get entity() {
				return named;
			},
			get user() {
				return content?.user.id;
			},
			get loggedOut() {
				return login.loggedOut;
			},
			// At the address of another campaign, which the user is not part of, this one is in its place.
			get isFirst() {
				return own.isFirst && !isBack && !place.isElsewhere;
			}
		},
		{
			goTo: (entity) => goto(addressOf(entity)),
			shown: tick,
			openSheet,
			correctEntry: (typed) => {
				correctSheet.openEntry(typed);
			},
			correctEntity: openCorrection,
			focusField: () => openPanel?.focusField(),
			choose: () => {
				choosing.openIfAny(inFront);
			}
		}
	);

	/** Whether to read: not once the login has ended, when that could only fail. */
	const canRead = () => !login.ended && !isGone;

	/** Read the campaign and the open journal. */
	function read(): void {
		sessions.lookAtClock();
		readCampaign();
		if (canRead()) void journal?.read();
	}

	/**
	 * Read the campaign and not the journal. Enough once the server has answered that the
	 * campaign is not there or is archived: which campaigns the user is part of, and whether each
	 * is in use, is for the list of campaigns to say.
	 */
	function readCampaign(): void {
		if (canRead()) void reader.read();
	}

	/**
	 * Waits for a change that the user asked for. When this component went meanwhile, the screen that
	 * is there by then reads what became of it.
	 */
	async function seeThrough(change: Promise<void>): Promise<void> {
		await change;
		if (isGone && !login.ended) await reader.readUnseen(own.id);
	}

	// What others wrote shows when the notebook opens, which reads it for the first time, when
	// the user returns to it and when they open an entity, until Live between devices.
	onMount(() =>
		onShownAgain(document, () => {
			if (user !== undefined) keptOfAll.showAgain(user);
			read();
		})
	);
	// A panel or a sheet can stay open past the moment from which a new entry asks.
	onMount(() => {
		const clock = setInterval(() => {
			sessions.lookAtClock();
		}, 60_000);
		return () => {
			clearInterval(clock);
		};
	});
	// Before the page is at the entity's address, so that it knows by then that an
	// entity it does not have may still come.
	onNavigate(({ to, type }) => {
		// The page's own address in the place of one that did not name it: nobody goes anywhere.
		if (naming && type === 'goto') return undefined;
		const address = to?.params ?? {};
		// Another campaign's page takes the place of this one and reads that campaign. This one
		// goes, with what is open on it, and has nothing left to read.
		if (reader.leadsElsewhere(address)) return undefined;
		return leaveForPlace(placeAt(address, reader.campaigns));
	});

	/**
	 * Whether the page is still on its way to where the user goes on, so that nothing is open on
	 * it to leave: the first read, under way, opens it wherever it is by then, as after logging in
	 * again, when it goes back to where it was; and on what that read gave it goes on by itself.
	 */
	const isOpening = () => (own.content ? !opening.hasOpened : reader.reading);

	/** Gets ready for another address of this campaign, or one that names nothing here, and gives what is left to do once the page is there. */
	function leaveForPlace(next: Place): (() => void) | undefined {
		const isLists = next.entity === undefined && !next.isElsewhere;
		dropSheets(isLists);
		if (isLists) return undefined;
		if (isOpening()) return undefined;
		lastDone.forget();
		choosing.drop();
		// With the sheet open, only the browser's own Back and Forward lead there. What
		// is typed stays, for ＋.
		if (!inSheet?.toSave.saving) sheet?.close();
		read();
		// A panel takes focus as it opens. One that is open already is given it, once
		// SvelteKit has taken it from what was followed.
		const isOpen = next.entity !== undefined && next.entity === named;
		return isOpen ? () => openPanel?.takeFocus() : undefined;
	}

	// Someone who logs out leaves nothing of the campaign on the screen. A login
	// that ends on its own does: what was being read stays, under the layout's notice.
	// Nor does any of it show before the page is where the user goes on, so that the
	// lists do not flash past.
	const readNow = () => (login.loggedOut || !opening.hasOpened ? undefined : own.content);
	const asRead = $derived(readNow());
	/** The same with what was corrected and not read again yet. */
	const shownCampaign = new ShownCampaign(() => (isGone ? undefined : asRead));
	const content = $derived(shownCampaign.content);
	/**
	 * Whether it is archived, so that the page offers nothing that changes it. All that asks this
	 * follows what is known of it, so a campaign that was brought back has all of it again.
	 */
	const isArchived = $derived(content?.campaign.archived ?? false);
	/** The user, while they are part of no campaign, so that there is none to show. */
	const outsider = $derived(login.loggedOut ? undefined : own.outsider);
	/** The user and their campaigns, while none is open because all are archived. */
	const noneInUse = $derived(login.loggedOut ? undefined : own.noneInUse);

	/** What the page says was done last, until the user goes on. */
	const lastDone = new LastDone(
		() => content,
		(session) => sessions.numberNow(session)
	);

	/** Brings the campaign back from being archived, from any of the lines that say that it is. Nothing here archives it. */
	const archiving = new ArchiveCampaign(api, lastDone, {
		get content() {
			return own.content;
		},
		show: (campaign, said) => {
			reader.showArchived(campaign, said);
		},
		read: async () => {
			sessions.lookAtClock();
			if (!canRead()) return;
			void journal?.read();
			await reader.read();
		}
	});

	const campaignId = $derived(content?.campaign.id);
	/** The entity the address names, once the campaign as it was read has it. */
	const openEntity = $derived(content?.entities.data.find(({ id }) => id === named)?.id);
	/** The journal of the open entity, one of its own for each. */
	const journal = $derived(
		campaignId === undefined || openEntity === undefined
			? undefined
			: new JournalReader(api, campaignId, openEntity)
	);
	const entries = $derived(journal?.entries?.map(entryView));

	// A journal is read as its entity opens, and by read() from then on. Also once a change ended
	// that an earlier one of these pages sent, which may be in it.
	$effect(() => {
		const [opened] = [journal, reader.endedUnseen];
		if (opened && !untrack(() => login.ended)) void opened.read();
	});

	/** Where the campaign is with its sessions, and which one a text goes into. */
	const sessions = new CampaignSessions(
		{
			get content() {
				return own.content;
			},
			read: () => reader.read()
		},
		// Not by `asRead`, which stands still once this component has gone: a save under way asks this too.
		() => ({ shows: readNow() !== undefined, isGone, loginEnded: login.ended }),
		() => localStorage
	);
	// Followed here, so that what shows them changes with them and not each time the clock is looked at.
	const latestSession = $derived(sessions.latest);
	const nextSession = $derived(sessions.next);
	const entrySession = $derived(sessions.forEntry);
	const renumbered = $derived(sessions.renumbered);
	const asks = $derived(sessions.asks);
	/** What the bar's session button leads to. */
	const sessionSheet = new SessionSheetState(sessions, api, {
		get isArchived() {
			return isArchived;
		},
		read,
		close: () => openSessionSheet?.close()
	});
	let openSessionSheet: { close: () => void } | undefined = $state();

	// Only when the campaign was read, not as the clock goes on: by what an old read
	// says, an answer that another user gave since, in another tab, would be removed.
	$effect(() => {
		if (asRead)
			untrack(() => {
				sessions.refresh();
			});
	});
	$effect(() => {
		const read = own.content;
		if (read)
			untrack(() => {
				void keptOfAll.refresh(read);
				void goOn(read);
			});
	});
	$effect(() => {
		const read = own.noneInUse;
		if (read) untrack(() => void keptOfAll.refresh(read));
	});
	$effect(() => {
		const inNone = own.outsider;
		if (inNone)
			untrack(() => {
				keptOfAll.refreshAll(inNone.id);
				leaveCampaign();
			});
	});

	/** Opens the page, first at its own address: of two steps at once the second would end the first. */
	async function goOn(read: CampaignContent): Promise<void> {
		await nameCampaign(read);
		if (!isGone) await opening.goOn(read);
	}

	/** The page's own address, while it is on its way to the place of the one that is there. */
	let naming: Promise<void> | undefined;

	/**
	 * Puts the page's own address in the place of one that leads here without naming the campaign,
	 * with no step in the history. An address that names nothing here stays, under the line that
	 * says so. If it fails, the page is as it is, at the address it had.
	 */
	async function nameCampaign(read: CampaignContent): Promise<void> {
		const { isNamed, isElsewhere, entity } = place;
		if (isNamed || isElsewhere || (entity !== undefined && !hasPanel(read, entity))) return;
		naming ??= goto(addressOf(entity), { replace: true, reset: false })
			.catch(() => undefined)
			.finally(() => {
				naming = undefined;
			});
		await naming;
	}

	/** Closes what was open in the campaign and says no more of it, so that none of it is back with the campaign. */
	function leaveCampaign(): void {
		dropSheets(false);
		addSheet.closed();
		choosing.drop();
		lastDone.forget();
	}

	/** Keeps the answer to the question, for whatever is written next, and ends what waited for it. */
	function answerSession(number: number): void {
		sessions.answer(number);
		for (const typed of [text, unsaved?.toSave]) typed?.settleSession();
	}

	const user = $derived(content?.user.id ?? noneInUse?.user.id ?? outsider?.id);
	/** What this user typed in it, also while the sheet is closed: ＋ brings it back. */
	const unsaved = $derived(user === undefined ? undefined : kept.sheets.waitingFor(user));
	/** Shows and reads again what an answer to something that was to be added tells. */
	const afterAdding = new AfterAdding(sessions, { showJournal, read });
	/**
	 * Where the user is to choose between what the notebook has and what they typed: the
	 * sheet for that opens as soon as there is something to choose there, also when a save
	 * ends so. It never lies over what they type in another sheet.
	 */
	const choosing = new ChoiceState();
	/** The sheet of ＋. */
	const addSheet: AddSheetState = new AddSheetState(
		shownCampaign,
		kept,
		{ sessions, after: afterAdding, lastDone },
		api,
		{
			read,
			close: () => sheet?.close(),
			choice: choosing
		}
	);
	/** What it holds, while it is open. */
	const inSheet = $derived(addSheet.inSheet);

	/** What this user typed about the open entity, also where its panel does not show it. */
	const textHere = $derived.by(() => {
		const entity = openEntity;
		if (entity === undefined || user === undefined) return undefined;
		const place = { user, entity };
		return untrack(() => kept.texts.of({ ...place, title: titleOf(entity) }));
	});
	const staysOpen = new StaysOpen();
	/** What is typed in the open panel, while that has its bar. */
	const text = $derived(staysOpen.shown(textHere, isArchived));
	// After each read, and as the open panel changes: what is open with nothing typed in it goes
	// from an archived campaign, and what has something typed stays until the user leaves it.
	$effect(() => {
		const typed = textHere;
		const archives = asRead?.campaign.archived ?? false;
		untrack(() => {
			staysOpen.look(typed, archives);
			if (archives) {
				closeUntyped();
				lastDone.forgetBroughtBack();
			}
			archiving.look();
		});
	});

	/** Takes the sheets that change something off the page, but for one with something typed in it. */
	function closeUntyped(): void {
		if (inSheet?.isBlank) addSheet.closed();
		if (correction?.typed.isBlank) correctSheet.closed();
		moveSheet.closed();
	}

	/** Why something typed is not saved: also that the campaign is archived, which no try has to find first. */
	const whyNow = (typed: TypedNow, why: string | undefined) =>
		isArchived ? whyInArchived(typed, why) : why;
	/** What to say in the bar of a text that is not saved. While both texts show, that says enough. */
	const notSaved = $derived.by(() =>
		text && !versions ? whyNow(text, whyNotSent(text, entrySession)) : undefined
	);
	/** Saves what is typed in the open panel. */
	const writing: Writing = new Writing(sessions, afterAdding, lastDone, api, {
		read,
		choice: choosing
	});

	/** The sheet that corrects an entity or an entry. */
	const correctSheet: CorrectSheetState = new CorrectSheetState(
		shownCampaign,
		kept,
		lastDone,
		api,
		{
			takeJournal: ({ position, data }) => {
				if (!isGone && data.id === openEntity) journal?.take(data.journal, position);
			},
			read,
			close: () => openCorrectSheet?.close(),
			confirmRemoval: () => openCorrectSheet?.confirmRemoval?.(),
			choice: choosing
		}
	);
	/** The correction in it. */
	const correction = $derived(correctSheet.inSheet);

	/** What is typed to be added where the user is: in the sheet, or else in the open panel. */
	const toAdd = $derived(inSheet?.toSave ?? text);
	/** What is typed where the user is: in the sheet that corrects an entity or an entry, or else to be added. */
	const inFront = $derived(correction ? correction.typed : toAdd);
	/** The two versions to choose from, while the sheet for that is open. */
	const versions = $derived.by(() => {
		if (inFront !== choosing.about) return undefined;
		if (inFront instanceof UnsavedEntryCorrection)
			return inFront.choice && versionsOfEntry(inFront.choice);
		const choice = inFront?.choice;
		if (!choice) return undefined;
		if ('theirs' in choice) return versionsOfCorrection(choice);
		return 'title' in choice
			? versionsOfEntity(choice, inSheet, content)
			: versionsOfText(choice, titleOfText());
	});

	/** The title of the entity that the text to choose about was typed for. */
	function titleOfText(): string {
		return inSheet?.writingOn
			? titleNow(content, inSheet.writingOn.entity)
			: titleOf(openEntity ?? '');
	}

	// Once there is nothing to choose any more, as when another tab chose, the sheet does not
	// open by itself for a next time, and focus goes to the field if nothing has it.
	const isChoosing = $derived(versions !== undefined);
	$effect(() => {
		if (!isChoosing) return undefined;
		const corrects = untrack(() => correction !== undefined);
		return () => {
			void tick().then(() => {
				choosing.stop();
				if (document.activeElement !== document.body) return;
				if (corrects) openCorrectSheet?.takeFocus();
				else openPanel?.focusField();
			});
		};
	});

	function titleOf(entity: string): string {
		return titleNow(content, { id: entity, title: '' });
	}

	/** What is typed and not saved, where it does not show by itself. */
	const waiting: Waiting = new Waiting(
		{ shown: shownCampaign, numberNow: (session) => sessions.numberNow(session) },
		kept,
		{ add: addSheet, correct: correctSheet },
		{
			get entity() {
				return openEntity;
			},
			get journal() {
				return journal;
			},
			get correctsEntries() {
				return canCorrectEntries;
			}
		},
		{
			get user() {
				return noneInUse?.user.id ?? outsider?.id;
			},
			get entities() {
				return own.lostEntities;
			}
		}
	);

	/** Throws away something typed that has no place to come back in. */
	async function throwAway({ empty }: LeftOver): Promise<void> {
		empty();
		await tick();
		mainElement?.focus({ preventScroll: true });
	}

	/** Shows the journal a write answered with, at its end, when its entity's panel is open. */
	async function showJournal(
		{ id, journal: written }: EntityWithJournal,
		position?: string
	): Promise<void> {
		if (isGone || id !== openEntity) return;
		journal?.take(written, position);
		await tick();
		openPanel?.showEnd();
	}

	/** What the open panel gets for its bar, if it has one. */
	const bar = $derived.by(() => {
		const campaign = campaignId;
		const entity = openEntity;
		const typed = text;
		if (campaign === undefined || entity === undefined || !typed) return {};
		return {
			text: typed,
			notSaved,
			session: entrySession,
			renumbered,
			asks: typed.repeats ? undefined : asks,
			numberNow: (session: NumberedSession) => sessions.numberNow(session),
			onanswer: answerSession,
			onsave: () => void seeThrough(writing.send(typed, entity, campaign))
		};
	});

	/** The open one. */
	let openCorrectSheet:
		{ close: () => void; takeFocus: () => void; confirmRemoval?: () => void } | undefined =
		$state();

	/** Opens the sheet on the open entity's title and summary, or on what was typed there and not saved. */
	function openCorrection(): void {
		if (openEntity !== undefined) correctSheet.openEntity(openEntity);
	}

	/** Whether its entries can be corrected: once it is known up to which change the entries are true. */
	const canCorrectEntries = $derived(journal?.position !== undefined);

	/** Opens the sheet on the whole text of the open journal's entry for a session, as the server has it. */
	function correctEntryOf(session: number): void {
		const entry = journal?.entries?.find((each) => each.session_number === session);
		if (!entry || journal?.position === undefined) return;
		if (openEntity === undefined || user === undefined) return;
		const place = { user, entity: openEntity, entry: entry.id, title: titleOf(openEntity) };
		correctSheet.openEntry(
			{ ...place, session, session_id: entry.session_id },
			{ position: journal.position, text: entry.text }
		);
	}

	/** The names of those who wrote an entry of the open journal, once that is known. */
	function writersOf(entry: string): readonly string[] {
		const found = journal?.entries?.find(({ id }) => id === entry);
		return found ? entryView(found).writtenBy : [];
	}

	/**
	 * Takes the sheets that correct an entity or an entry, move an entity, or have the campaigns
	 * to choose from, off the page, as the browser leads elsewhere. They do not close by
	 * themselves then, so on the way to the lists, where nothing else reads the campaign, it is
	 * read here after a try that seemed to fail.
	 */
	function dropSheets(toLists: boolean): void {
		const isBehind = correctSheet.isOpen ? correctSheet.mayBeBehind : moveSheet.mayBeBehind;
		correctSheet.closed();
		// A move that is under way goes on, and the page says what becomes of it.
		moveSheet.closed();
		leaveCampaigns();
		lastDone.forgetMove();
		lastDone.forgetBroughtBack();
		archiving.forget();
		if (toLists && isBehind) read();
	}

	/**
	 * Gives focus to what shows once the sheet has closed, if what opened it did not take it
	 * back. A try that seemed to fail may have arrived: a read shows it.
	 */
	async function leaveCorrection(): Promise<void> {
		correctSheet.leave();
		await tick();
		if (document.activeElement === document.body) focusWhatShows();
	}

	/** Why the correction in the open sheet is not saved, while the sheet with both versions is not there to say it. */
	function notCorrected(typed: TypedCorrection): string | undefined {
		if (versions) return undefined;
		const { isBlank, saving, kept } = typed;
		// Of an entry that is to be removed there is no text.
		const saysKept = kept && !('removes' in typed && typed.removes);
		return whyNow({ isBlank, saving, saysKept }, whyNotCorrected(typed));
	}

	/** The sheet that moves an entity to another list. */
	const moveSheet = new MoveSheetState(shownCampaign, lastDone, api, {
		read,
		close: () => openMoveSheet?.close()
	});
	const moveInSheet = $derived(moveSheet.inSheet);
	let openMoveSheet: { close: () => void } | undefined = $state();

	/** Opens the sheet to move the open entity to another list, or again on a move of it that is under way. */
	function openMove(): void {
		const entity = content?.entities.data.find(({ id }) => id === openEntity);
		if (!entity || user === undefined) return;
		lastDone.forget();
		moveSheet.open(user, entity);
	}

	/** Gives focus back to More once the sheet has closed. */
	async function leaveMove(moving: EntityMove): Promise<void> {
		moveSheet.leave(moving);
		await tick();
		if (openPanel) openPanel.focusMore();
		else focusWhatShows();
	}

	/** The address of an entity's panel in this campaign, or of its lists. */
	const addressOf = (entity?: string) =>
		resolve('/[[campaign]]/[[entity]]', { campaign: own.id, entity });
	const addressOfCampaign = (campaign: string) => resolve('/[[campaign]]/[[entity]]', { campaign });

	/** Whether the user is part of another campaign too, archived or not, so that the name in the bar opens the choice. */
	const hasOthers = $derived((content?.campaigns.length ?? 0) > 1);
	/**
	 * The sheet to choose between them. There only while the bar has its button, so that it does
	 * not open by itself once the button is back.
	 */
	const campaignsSheet = $derived.by(() => {
		const sheet = $state({ isOpen: false });
		return hasOthers ? sheet : undefined;
	});
	let openCampaignsSheet: { takeFocus: () => void } | undefined = $state();

	/** Takes note that the sheet to choose a campaign has closed, or takes it off the page. */
	function leaveCampaigns(): void {
		if (campaignsSheet) campaignsSheet.isOpen = false;
	}

	let mainElement: HTMLElement | undefined = $state();
	/** The main screen, for giving a row focus again. */
	let mainScreen: { focusRow: (entity: string) => void } | undefined = $state();
	/** The open panel, if any, for giving it focus again and scrolling it. */
	let openPanel:
		| {
				takeFocus: () => void;
				focusField: () => void;
				focusMore: () => void;
				showEnd: () => void;
		  }
		| undefined = $state();

	// On the page of a campaign that the address led to in the place of another, or that the user
	// comes back to from another screen, which took the focus with it. An entity's panel takes it
	// from here once it is there.
	onMount(() => {
		const wasLedTo = !own.isFirst && !own.content;
		if ((isBack || wasLedTo) && document.activeElement === document.body) focusWhatShows();
	});

	// New content can take away what has keyboard focus (a row, the panel, Try
	// again), or move it, which loses its focus too. So can a journal, and a
	// failure of the campaign's read, which takes the journal's Try again away.
	const shownNow = $derived({
		content,
		entries,
		behind: reader.failed,
		read: own.content ?? own.noneInUse ?? own.outsider
	});
	$effect.pre(() => {
		if (!shownNow.read || login.loggedOut) return;
		const focused = document.activeElement;
		if (!focused || focused === document.body) return;
		void tick().then(() => {
			if (document.activeElement === document.body) giveFocusBack(focused);
		});
	});

	/** Focus what had it if it is still in reach, and otherwise the open panel or the lists. */
	function giveFocusBack(focused: Element): void {
		if (focused instanceof HTMLElement && focused.isConnected && !focused.closest('[inert]'))
			focused.focus({ preventScroll: true });
		else focusWhatShows();
	}

	function focusWhatShows(): void {
		// Behind that sheet nothing can take it.
		if (openCampaignsSheet) openCampaignsSheet.takeFocus();
		else if (openPanel) openPanel.takeFocus();
		else mainElement?.focus({ preventScroll: true });
	}

	/** Gives focus to the row of the entity whose panel was left, or to the lists when it has none in view, as in an archived list. */
	function leavePanel(entity: string): void {
		mainScreen?.focusRow(entity);
		if (document.activeElement === document.body) focusWhatShows();
	}

	let sheet: { close: () => void } | undefined = $state();

	// Another user does not see what this one did.
	$effect(() =>
		user === undefined
			? undefined
			: () => {
					lastDone.forget();
					archiving.forget();
				}
	);

	/** Opens the sheet over the lists or the open panel, for the list in view. */
	function openSheet(list: string): void {
		addSheet.open(list, named);
	}

	/** Gives focus to what shows after a sheet that opened by itself: ＋ takes it back otherwise. */
	async function leaveSheet(): Promise<void> {
		addSheet.closed();
		await tick();
		if (document.activeElement === document.body) focusWhatShows();
	}

	/** Adds what is typed where the user is too, beside what an earlier try saved. */
	function addToo(campaign: string, by: string): void {
		const sheetOpen = inSheet;
		if (!toAdd?.addToo()) return;
		if (sheetOpen) void seeThrough(addSheet.saveFromSheet(sheetOpen, campaign, by));
		else if (text && openEntity !== undefined)
			void seeThrough(writing.save(text, openEntity, campaign));
	}

	/** Leaves it at what an earlier try saved: what is typed where the user is goes. */
	function leaveIt(by: string): void {
		if (inSheet) addSheet.leaveIt(inSheet, by);
		else text?.leave();
	}

	/**
	 * What the sheet gets for its text, a first entry or one for an entity that is
	 * there. One that was sent before has its session, so nothing is asked.
	 */
	const sheetText = $derived.by(() => {
		if (!inSheet) return {};
		const { sentFor } = inSheet.toSave;
		return {
			session: sentFor ? sessions.numberOf(sentFor) : entrySession,
			renumbered,
			asks: sentFor ? undefined : asks,
			onanswer: answerSession
		};
	});

	// For the field of any text that can mention an entity. Read at each use, since the
	// campaign is read again and the login can end while a field is open.
	setMentionSource({
		api,
		known: () =>
			content && !login.ended
				? {
						campaign: content.campaign.id,
						lists: content.lists.data,
						entities: content.entities.data
					}
				: undefined
	});

	const matches = new TitleMatches(api);

	// The server is asked as the title in the open sheet changes, also when ＋ brings
	// it back. Not while it is saved or after that failed, when what to do about
	// that comes first, nor once the login has ended, when it could only refuse.
	$effect(() => {
		const typed = inSheet;
		if (campaignId !== undefined && typed?.canWriteOn && !login.ended)
			matches.ask(campaignId, typed.title);
		else matches.stop();
	});
	$effect(() => () => {
		matches.stop();
	});

	/** Why what the sheet holds is not saved, while the sheet with both versions is not there to say it. */
	function notSavedInSheet(entity: UnsavedEntity): string | undefined {
		if (versions) return undefined;
		const { isBlank, toSave, kept } = entity;
		return whyNow(
			{ isBlank, saving: toSave.saving, saysKept: kept },
			whyNotSavedInSheet(entity, (match) => titleNow(content, match), entrySession)
		);
	}

	/** Whether the page has nothing to show, or a read that failed to make good, until the read under way ends. */
	const saysReading = $derived(
		!content && !reader.failure && (!(noneInUse ?? outsider) || reader.failed)
	);
</script>

{#snippet tryAgain()}
	<!-- Not disabled while it reads: that would take its focus, and choosing it
	     again starts over when the answer does not come. -->
	<Button variant={content ? 'text' : 'filled'} onclick={read}>{m.campaign_try_again()}</Button>
{/snippet}

{#snippet archivedLine()}
	<ArchivedLine
		saving={archiving.saving}
		whyNot={archiving.whyNotBroughtBack}
		onbringback={() => void seeThrough(archiving.bringBack())}
	/>
{/snippet}

{#snippet aboutJournal(isChoosing: boolean)}
	{#if login.ended}
		<!-- The layout says why, over the journal as it was read, if it was. -->
		{#if !entries}<p class="about-journal">{m.journal_not_read()}</p>{/if}
	{:else if !entries || (journal?.failed && !reader.failed)}
		<!-- When the campaign could not be read again either, the line above everything
		     says so of both. -->
		<p class="about-journal">
			{#if journal?.failure}
				{entries ? m.campaign_behind() : m.journal_not_read()} {whyFailed(journal.failure)}
			{:else}
				{m.journal_reading()}
			{/if}
		</p>
		{#if journal?.failed}
			<div class="journal-again">{@render tryAgain()}</div>
		{/if}
	{/if}
	{#each waiting.outOfReach as waits (waits.entry)}
		<p class="about-journal">{m.entry_correction_waits({ number: waits.session })}</p>
		{#if !isChoosing}
			<div class="journal-again">
				<Button
					variant="text"
					aria-label={m.entry_correction_go_on_session({ number: waits.session })}
					onclick={() => {
						correctSheet.openEntry(waits);
					}}
				>
					{m.entry_correction_go_on()}
				</Button>
			</div>
		{/if}
	{/each}
{/snippet}

<!-- Above the main screen and the panel, which covers it on a phone. -->
<BehindLine
	isBehind={content !== undefined && reader.failed && !login.ended}
	failure={reader.failure}
	onagain={read}
/>

<MainAndPanel
	lists={content?.lists.data ?? []}
	archivedLists={content?.archivedLists ?? []}
	entities={content?.entities.data ?? []}
	opened={named}
	home={addressOf()}
	onleft={leavePanel}
>
	{#snippet top()}
		<TopBar
			title={content?.campaign.name ?? m.app_title()}
			onchoose={campaignsSheet &&
				(() => {
					campaignsSheet.isOpen = true;
				})}
			session={sessionSheet.inBar && {
				...sessionSheet.inBar,
				onopen: () => {
					sessionSheet.open();
				}
			}}
			menuLabel={m.menu()}
			{menu}
		/>
		<!-- Kept while it is empty, so that what it says is announced. -->
		<div class={{ archived: isArchived }} aria-live="polite">
			{#if isArchived}{@render archivedLine()}{/if}
		</div>
	{/snippet}

	{#snippet main(shown: Entity | undefined)}
		<!-- Takes focus when a read took away what had it, so a keyboard and a
		     screen reader go on from there; it is no control, so it takes no ring. -->
		<main bind:this={mainElement} class={{ scrolls: noneInUse ?? outsider }} tabindex="-1">
			{#if logOutProblem}
				<p class="notice" role="alert">{logOutProblem}</p>
			{/if}
			<!-- Kept while it is empty, so that a read is announced when Try again starts one. -->
			<div aria-live="polite">
				{#if saysReading && !login.ended}
					<p class="notice">{m.campaign_reading()}</p>
				{:else if (content ?? noneInUse) && (named !== undefined || place.isElsewhere) && !shown && !reader.failed}
					<!-- Another user can have added it a moment ago, so not before a read has
					     looked. After one that failed, the line above everything says what may
					     be missing. Of a campaign the user is not part of the words are the same
					     whether there is one or not. -->
					<p class="notice">
						{#if reader.reading}{m.campaign_reading()}
						{:else if place.isNamed}{m.entity_not_there()}
						{:else}{m.address_not_there()}{/if}
					</p>
				{/if}
			</div>
			<WhatWasDone done={lastDone} openPanel={shown?.id} leftInSheet={waiting.leftInSheet} />
			<!-- Only when the sheet went while the start was on its way, as Android's Back
			     can close it. The bar's button opens it again on what went wrong. Nothing of a
			     start that settled otherwise: the bar has the latest session, and the sheet says why. -->
			<div aria-live="polite">
				{#if sessionSheet.failedUnseen !== undefined}
					<p class="notice">{m.session_start_failed({ number: sessionSheet.failedUnseen })}</p>
				{/if}
			</div>
			<WhatWaits
				notSaved={waiting.notSaved}
				leftOver={waiting.leftOver}
				onthrowaway={(left: LeftOver) => void throwAway(left)}
			/>
			{#if content}
				<!-- ＋ stays when the login ends by itself, since it brings back what was
				     typed; the sheet then says that nothing can be saved. -->
				<MainScreen
					bind:this={mainScreen}
					lists={content.lists.data}
					entities={content.entities.data}
					href={addressOf}
					current={shown?.id}
					added={lastDone.added?.entity.id}
					{...!isArchived && { onadd: openSheet }}
				/>
			{:else if !login.ended && reader.failed}
				<!-- A new alert for each failure, so that each is announced. -->
				{#if reader.failure}
					<p class="notice" role="alert">{m.campaign_not_read()} {whyFailed(reader.failure)}</p>
				{/if}
				<div class="again">{@render tryAgain()}</div>
			{/if}
			{#if noneInUse}
				<NoneInUse campaigns={noneInUse.campaigns} href={addressOfCampaign} />
			{/if}
			{#if outsider && !login.ended}
				{@render outside(outsider)}
			{/if}
		</main>
	{/snippet}

	{#snippet panel(
		{ entity, list }: { entity: Entity; list: List },
		beside: boolean,
		onback: () => void
	)}
		<EntityPanel
			bind:this={openPanel}
			{entity}
			{entries}
			{aboutJournal}
			href={addressOf}
			listName={list.name}
			isListArchived={list.archived}
			entities={content?.entities.data ?? []}
			{...bar}
			{...!isArchived && {
				onedit: openCorrection,
				onchoosing: () => {
					lastDone.forget();
				},
				onmove: openMove
			}}
			{...canCorrectEntries && !isArchived && { oncorrect: correctEntryOf }}
			foot={isArchived ? archivedLine : undefined}
			done={lastDone.inPanelOf(entity.id) ?? (beside ? undefined : lastDone.broughtBack)}
			{beside}
			{onback}
		/>
	{/snippet}
</MainAndPanel>

{#if campaignsSheet?.isOpen && content}
	<CampaignsSheet
		bind:this={openCampaignsSheet}
		campaigns={content.campaigns}
		current={content.campaign.id}
		href={addressOfCampaign}
		onclose={leaveCampaigns}
	/>
{/if}

{#if sessionSheet.isOpen && content}
	{const campaign = $derived(content.campaign.id)}
	<SessionSheet
		bind:this={openSessionSheet}
		session={latestSession}
		next={nextSession}
		follows={latestSession?.id ?? null}
		bind:start={sessionSheet.start}
		today={dateOn(sessions.now)}
		takesEntries={latestSession !== undefined && entrySession === latestSession.number}
		notStarted={sessionSheet.notStarted}
		onstart={(start: SessionStart) => {
			void seeThrough(sessionSheet.send(start, campaign));
		}}
		oncancel={() => {
			sessionSheet.leaveStart();
		}}
		onclose={() => {
			sessionSheet.closed();
		}}
	/>
{/if}

{#if inSheet && content && user !== undefined}
	{const entity = $derived(inSheet)}
	{const campaign = $derived(content.campaign.id)}
	{const by = $derived(user)}
	{const writesOn = $derived(entity.writingOn?.entity.id)}
	<NewEntitySheet
		bind:this={sheet}
		lists={content.lists.data}
		unsaved={entity}
		entityNow={content.entities.data.find(({ id }) => id === writesOn)}
		entities={content.entities.data}
		notSaved={notSavedInSheet(entity)}
		{...sheetText}
		matches={matches.entities}
		onsave={() => {
			void seeThrough(addSheet.saveFromSheet(entity, campaign, by));
		}}
		oncancel={() => {
			addSheet.discard(entity, by);
		}}
		onclose={() => void leaveSheet()}
	/>
{/if}

{#if correction && content}
	{const open = $derived(correction)}
	{const campaign = $derived(content.campaign.id)}
	{const actions = {
		onsave: () => {
			void seeThrough(correctSheet.saveFromSheet(open, campaign));
		},
		oncancel: () => {
			correctSheet.discard(open.typed);
		},
		onclose: () => void leaveCorrection()
	}}
	{#if 'entry' in open}
		<CorrectEntrySheet
			bind:this={openCorrectSheet}
			unsaved={open.typed}
			session={sessions.numberNow(sessionOf(open))}
			writtenBy={writersOf(open.entry)}
			entities={content.entities.data}
			notSaved={notCorrected(open.typed)}
			{...actions}
		/>
	{:else}
		<EditEntitySheet
			bind:this={openCorrectSheet}
			unsaved={open.typed}
			notSaved={notCorrected(open.typed)}
			{...actions}
		/>
	{/if}
{/if}

{#if moveInSheet && content}
	{const moving = $derived(moveInSheet)}
	{const campaign = $derived(content.campaign.id)}
	<MoveEntitySheet
		bind:this={openMoveSheet}
		lists={moving.problem?.reason === 'no-such-entity' ? [] : content.lists.data}
		current={moving.place.list}
		saving={moving.saving}
		notMoved={moveSheet.notMoved}
		onchoose={(list: string) => void seeThrough(moveSheet.moveTo(list, moving, campaign))}
		onclose={() => void leaveMove(moving)}
	/>
{/if}

{#if versions && inFront && content && user !== undefined}
	{const typed = $derived(inFront)}
	{const campaign = $derived(content.campaign.id)}
	{const by = $derived(user)}
	<BothTexts
		{...versions}
		entities={content.entities.data}
		bind:text={
			() => ('text' in typed ? typed.text : undefined),
			(changed) => {
				if ('text' in typed) typed.text = changed ?? '';
			}
		}
		onadd={() => {
			if (correction) void seeThrough(correctSheet.goOnWith('mine', correction, campaign));
			else addToo(campaign, by);
		}}
		onleave={() => {
			if (correction) void seeThrough(correctSheet.goOnWith('theirs', correction, campaign));
			else leaveIt(by);
		}}
		onclose={() => {
			choosing.stop();
		}}
	/>
{/if}

<style>
	main {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}

	/* Without lists, which scroll on their own, all that it says scrolls as one. */
	.scrolls {
		overflow-y: auto;
	}

	main:focus {
		outline: none;
		animation: none;
	}

	/* On a tablet the list and the pane start below it, as on the canvas. */
	@media (min-width: 840px) {
		.archived {
			margin-block-end: 1rem;
		}
	}

	/* What the page says in place of the lists, or above them. */
	.notice {
		overflow-wrap: anywhere;
		margin: 0;
		padding: 1rem;
	}

	.again {
		padding: 0 1rem 1rem;
	}

	/* In the panel, whose inset this takes: as its own line on a journal without entries. */
	.about-journal {
		overflow-wrap: anywhere;
		margin: 0;
		padding: 0.75rem var(--panel-inset, 1rem);
		color: var(--m3c-on-surface-variant);
	}

	/* Try again about under that line's text, with room for its focus ring at a phone's edge. */
	.journal-again {
		padding-inline: calc(var(--panel-inset, 1rem) - 0.75rem);
	}
</style>
