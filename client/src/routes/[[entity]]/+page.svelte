<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { Button } from 'm3-svelte';
	import { onMount, tick, untrack } from 'svelte';
	import { goto, onNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import BothTexts from '#lib/view/BothTexts.svelte';
	import CorrectEntrySheet from '#lib/view/CorrectEntrySheet.svelte';
	import EditEntitySheet from '#lib/view/EditEntitySheet.svelte';
	import EntityPanel from '#lib/view/EntityPanel.svelte';
	import MainAndPanel from '#lib/view/MainAndPanel.svelte';
	import MainScreen from '#lib/view/MainScreen.svelte';
	import MoveEntitySheet from '#lib/view/MoveEntitySheet.svelte';
	import NewEntitySheet from '#lib/view/NewEntitySheet.svelte';
	import NotInRoster from '#lib/view/NotInRoster.svelte';
	import SessionSheet from '#lib/view/SessionSheet.svelte';
	import TopBar from '#lib/view/TopBar.svelte';
	import { dateOn } from '#lib/view/dates.ts';
	import { entryView } from '#lib/view/entry.ts';
	import { setMentionSource } from '#lib/view/mention-offer.svelte.ts';
	import { typedText } from '#lib/view/typed-mentions.ts';
	import {
		createApi,
		logOut,
		type AddedText,
		type Entity,
		type EntityFields,
		type EntityWithJournal,
		type Failure,
		type Read,
		type Session,
		type SessionOfText,
		type StartSessionFailure
	} from '#lib/api/client.ts';
	import { CampaignReader, type CampaignContent } from '#lib/campaign.svelte.ts';
	import { apiBaseUrl } from '#lib/config.ts';
	import {
		alsoCorrected,
		startOf,
		withCorrected,
		UnsavedCorrection,
		type CorrectedSince,
		type CorrectionChoice
	} from '#lib/correction.svelte.ts';
	import { UnsavedEntryCorrection } from '#lib/entry-correction.svelte.ts';
	import { versionsOfEntry } from '#lib/entry-versions.ts';
	import { endLogin, endLoginByLoggingOut, login, onShownAgain } from '#lib/login.svelte.ts';
	import {
		type EntityChoice,
		type EntityContent,
		type UnsavedEntity,
		type EntityProblem,
		type SavedEntity
	} from '#lib/new-entity.svelte.ts';
	import {
		JournalReader,
		type TextChoice,
		type TextProblem,
		type UnsavedText
	} from '#lib/journal.svelte.ts';
	import {
		KeptCorrections,
		KeptEntryCorrections,
		KeptSheets,
		KeptTexts,
		lastTyped,
		type EntryPlace,
		type TypedIn
	} from '#lib/kept-texts.svelte.ts';
	import { EntityMove, type EntityPlace } from '#lib/move.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { SessionChoice } from '#lib/session-choice.svelte.ts';
	import { SessionStart, sessionsNow, type LatestFromStart } from '#lib/session-start.svelte.ts';
	import { TitleMatches } from '#lib/title-matches.svelte.ts';
	import type { PageProps } from './$types';

	// The campaign's lists at #/, and at #/<an entity's id> that entity's panel
	// too: one page at both addresses, which MainAndPanel lays out.
	let { data, params }: PageProps = $props();

	// Read here and not in the load function, so that the page can read it again
	// while it goes on showing what it has.
	const api = createApi({ baseUrl: apiBaseUrl(), onLoginEnded: endLogin });
	const reader = new CampaignReader(api);
	/** Whether the page is where it opens, which it knows once it has read the campaign. */
	let hasOpened = $state(false);
	/** Whether it has begun to go there, which it does once. */
	let opens = false;

	/**
	 * The moment what the page says of the latest session is true at: at most a
	 * minute ago, or when the user returned to it, which can be days later.
	 */
	let now = $state.raw(new Date());

	/** Read the campaign and the open journal, unless the login has ended: then a read could only fail. */
	function read(): void {
		now = new Date();
		if (login.ended) return;
		void reader.read();
		void journal?.read();
	}

	// What others wrote shows when the notebook opens, when the user returns to
	// it and when they open an entity, until Live between devices.
	onMount(() => {
		read();
		return onShownAgain(document, () => {
			if (user !== undefined) {
				keptTexts.showAgain(user);
				keptSheets.showAgain(user);
				keptCorrections.showAgain(user);
				keptEntryCorrections.showAgain(user);
			}
			read();
		});
	});
	// A panel or a sheet can stay open past the moment from which a new entry asks.
	onMount(() => {
		const clock = setInterval(() => {
			now = new Date();
		}, 60_000);
		return () => {
			clearInterval(clock);
		};
	});
	// Before the page is at the entity's address, so that it knows by then that an
	// entity it does not have may still come.
	onNavigate(({ to }) => {
		const next = to?.params?.entity;
		dropSheets(next === undefined);
		if (next === undefined) return undefined;
		// This page went there itself, on what it has just read.
		if (reader.content && !hasOpened) return undefined;
		stopSaying();
		choosing = undefined;
		// With the sheet open, only the browser's own Back and Forward lead there. What
		// is typed stays, for ＋.
		if (!inSheet?.toSave.saving) sheet?.close();
		read();
		// A panel takes focus as it opens. One that is open already is given it, once
		// SvelteKit has taken it from what was followed.
		const isOpen = next === params.entity;
		return isOpen ? () => openPanel?.takeFocus() : undefined;
	});

	// Someone who logs out leaves nothing of the campaign on the screen. A login
	// that ends on its own does: what was being read stays, under the layout's notice.
	// Nor does any of it show before the page is where the user goes on, so that the
	// lists do not flash past.
	const asRead = $derived(login.loggedOut || !hasOpened ? undefined : reader.content);
	/** What the answers to corrections gave, until the campaign is read again. */
	let corrected: CorrectedSince | undefined = $state.raw();
	const content = $derived(asRead && withCorrected(asRead, corrected));

	const campaignId = $derived(content?.campaign.id);
	/** The entity the address names, once the campaign as it was read has it. */
	const openEntity = $derived(content?.entities.data.find(({ id }) => id === params.entity)?.id);
	/** The journal of the open entity, one of its own for each. */
	const journal = $derived(
		campaignId === undefined || openEntity === undefined
			? undefined
			: new JournalReader(api, campaignId, openEntity)
	);
	const entries = $derived(journal?.entries?.map(entryView));

	// A journal is read as its entity opens, and by read() from then on.
	$effect(() => {
		const opened = journal;
		if (opened && !untrack(() => login.ended)) void opened.read();
	});

	/** What a start's answer said of the latest session, until the campaign is read again. */
	let latestFromStart: LatestFromStart | undefined = $state.raw();
	const sessions = $derived(asRead && sessionsNow(asRead, latestFromStart));
	const latestSession = $derived(sessions?.latest);
	/** The number of the session this user can start, if they can and it is known. */
	const nextSession = $derived(content?.member && sessions?.next);
	/** What the bar's session button names: the latest session or, to who can start it, the first one. */
	const inBar = $derived.by(() => {
		if (latestSession) return { number: latestSession.number };
		return nextSession === undefined ? undefined : { number: nextSession, toStart: true };
	});
	const hasSessionButton = $derived(inBar !== undefined);
	/**
	 * Whether the session sheet is open, and the start it asks about or tries. Both
	 * are there only while the bar has its button. A button that comes back starts
	 * closed and with no start, so nothing opens or is sent by itself later.
	 */
	const sessionSheet = $derived.by(() => {
		const sheet: { open: boolean; start: SessionStart | undefined } = $state({
			open: false,
			start: undefined
		});
		return hasSessionButton ? sheet : undefined;
	});
	let openSessionSheet: { close: () => void } | undefined = $state();

	/** Which session a new entry goes into, by the user's answer if it has to be asked. */
	const sessionChoice = new SessionChoice(
		() => ({ user: content?.user.id, latest: latestSession, next: nextSession, now }),
		() => localStorage
	);
	/** The number of the session a new entry goes into now; none while the user has yet to say which, or it is not known. */
	const entrySession = $derived(sessionChoice.number);
	const asks = $derived(sessionChoice.asks);
	// Only when the campaign was read, not as the clock goes on: by what an old read
	// says, an answer that another user gave since, in another tab, would be removed.
	$effect(() => {
		if (asRead)
			untrack(() => {
				sessionChoice.refresh();
			});
	});
	$effect(() => {
		const read = reader.content;
		if (read)
			untrack(() => {
				keptTexts.refresh(read.user.id);
				keptSheets.refresh(read.user.id);
				keptCorrections.refresh(read.user.id);
				keptEntryCorrections.refresh(read.user.id);
				if (!opens) void goOn(read);
			});
	});

	/** The entity whose panel shows with what was typed: its own, or the one the sheet was opened beside. */
	const panelOf = (typed: TypedIn) => ('sheet' in typed ? typed.sheet.beside : typed.entity);

	/**
	 * Where the user goes on as the page opens: where they typed last, if that can be shown.
	 * An address that names an entity stays, so that a link leads where it says; what was
	 * typed elsewhere then waits there. So does a text whose entity is gone: the lists show it.
	 */
	function whereToGoOn(read: CampaignContent): TypedIn | undefined {
		const last = login.loggedOut
			? undefined
			: lastTyped(read.user.id, keptTexts, keptSheets, keptCorrections, keptEntryCorrections);
		if (!last) return undefined;
		if (params.entity !== undefined && params.entity !== panelOf(last)) return undefined;
		return 'sheet' in last || hasPanel(last.entity, read) ? last : undefined;
	}

	/** Opens the page where the user goes on, with the text in its field, once it has read the campaign first. */
	async function goOn(read: CampaignContent): Promise<void> {
		opens = true;
		const typed = whereToGoOn(read);
		const entity = typed && panelOf(typed);
		// In the history after the lists, so that Back leads to them. If it fails, the
		// lists show, which name the text, or have the sheet over them.
		if (entity !== undefined && params.entity === undefined && hasPanel(entity, read))
			await goto(resolve('/[[entity]]', { entity })).catch(() => undefined);
		// Asked again, since the browser's Back or Forward may have led elsewhere meanwhile.
		const last = whereToGoOn(read);
		hasOpened = true;
		if (!last) return;
		if ('sheet' in last) openSheet(last.sheet.list);
		await tick();
		if ('entity' in last && params.entity === last.entity) goOnAbout(last);
		else chooseIfAny();
	}

	/** Goes on in the open panel: in its field, or in the sheet that corrects its entity or an entry. */
	function goOnAbout({ corrects, entry }: Extract<TypedIn, { entity: string }>): void {
		const kept = keptEntries.find((each) => each.entry === entry);
		if (kept) openEntryCorrection(kept);
		else if (corrects) openCorrection();
		else openPanel?.focusField();
		chooseIfAny();
	}

	/** Keeps the answer to the question, for whatever is written next. */
	function answerSession(number: number): void {
		sessionChoice.answer(number);
		for (const waiting of [text, unsaved?.toSave])
			if (waiting?.problem?.reason === 'which-session') waiting.problem = undefined;
	}

	/** How long a text or a first entry waits for the read of the campaign before it starts a session, in milliseconds. A start sent without it still finds the session another user started. */
	const READ_BEFORE_START = 5000;

	/**
	 * Which session a text or a first entry saved now goes into, if the user need not say. Before
	 * one is started, the campaign is read again: another user may have started it.
	 */
	async function sessionOfText(): Promise<SessionOfText | undefined> {
		now = new Date();
		const starts = entrySession !== undefined && entrySession !== latestSession?.number;
		if (starts && !login.ended) {
			const waited = new Promise((resolve) => setTimeout(resolve, READ_BEFORE_START));
			await Promise.race([reader.read(), waited]);
		}
		if (entrySession === undefined) return undefined;
		if (latestSession?.number === entrySession) return { session_id: latestSession.id };
		return { start: { follows: latestSession?.id ?? null, date: dateOn(new Date()) } };
	}

	/** The number of the session that text sent before goes into, unless the campaign has moved on since. */
	function numberOf(sent: SessionOfText): number | undefined {
		if ('start' in sent)
			return sent.start.follows === (latestSession?.id ?? null) ? nextSession : undefined;
		return sent.session_id === latestSession?.id ? latestSession.number : undefined;
	}

	/** What this user typed about each entity and has not saved, also in an earlier page. */
	const keptTexts = new KeptTexts(() => localStorage);
	onMount(() => keptTexts.followTabs(window));
	const user = $derived(content?.user.id);
	/** What each user typed in the sheet and has not saved, also in an earlier page. */
	const keptSheets = new KeptSheets(() => localStorage);
	onMount(() => keptSheets.followTabs(window));
	/** What each user typed to correct an entity's title or summary and has not saved, also in an earlier page. */
	const keptCorrections = new KeptCorrections(() => localStorage);
	onMount(() => keptCorrections.followTabs(window));
	/** What each user typed to correct an entry and has not saved, also in an earlier page. */
	const keptEntryCorrections = new KeptEntryCorrections(() => localStorage);
	onMount(() => keptEntryCorrections.followTabs(window));
	const keptEntries = $derived(user === undefined ? [] : keptEntryCorrections.waitingOf(user));
	/** What this user typed in it, also while the sheet is closed: ＋ brings it back. */
	const unsaved = $derived(user === undefined ? undefined : keptSheets.waitingFor(user));
	/** What the open sheet holds, and whose it is; it stays until the sheet has closed. */
	let opened: { readonly user: string; readonly typed: UnsavedEntity } | undefined = $state.raw();
	const inSheet = $derived(opened?.user === user ? opened?.typed : undefined);
	/** Whether there is ＋: for a member, and for whoever typed something in the sheet before they lost theirs. */
	const canAdd = $derived(!!content?.member || !!unsaved || !!inSheet);

	/** What is typed in the open panel, by this user. */
	const text = $derived.by(() => {
		const entity = openEntity;
		if (entity === undefined || user === undefined) return undefined;
		const place = { user, entity };
		return untrack(() => keptTexts.of({ ...place, title: titleOf(entity) }));
	});
	const notSaved = $derived.by(() => {
		if (!text || text.isBlank || text.saving || versions) return undefined;
		return withUnlinked(whyNotSent(text), text);
	});
	/** Why the text in the open panel is not saved, if a save failed or an earlier try arrived. */
	function whyNotSent(text: UnsavedText): string | undefined {
		// Also when an earlier page tried to save it.
		if (text.choice) return m.not_saved_text_before();
		if (text.problem) return whyNotAdded(text.problem);
		if (text.removed) return m.not_saved_text_removed();
		// Why it failed is not said: that may be over, as an ended login is once this page is read.
		return text.tried ? m.not_saved_unconfirmed() : undefined;
	}

	/** A correction in a sheet: whose it is, which entity or which entry it is of, and what is typed. */
	type Correcting =
		| { readonly user: string; readonly entity: string; readonly typed: UnsavedCorrection }
		| (EntryPlace & { readonly typed: UnsavedEntryCorrection });
	/** That of the open sheet that corrects an entity or an entry. */
	let correcting: Correcting | undefined = $state.raw();
	/** The same while its user is logged in. It stays when a read finds the entity gone, with what is typed. */
	const correction = $derived(correcting?.user === user ? correcting : undefined);

	/** What is typed to be added where the user is: in the sheet, or else in the open panel. */
	const toAdd = $derived(inSheet?.toSave ?? text);
	/** What is typed where the user is: in the sheet that corrects an entity or an entry, or else to be added. */
	const inFront = $derived(correction ? correction.typed : toAdd);
	/**
	 * Where the user is to choose between what the notebook has and what they typed: the
	 * sheet for that opens as soon as there is something to choose there, also when a save
	 * ends so. It never lies over what they type in another sheet.
	 */
	let choosing: typeof inFront = $state.raw();
	/** The two versions to choose from, while the sheet for that is open. */
	const versions = $derived.by(() => {
		if (inFront !== choosing) return undefined;
		if (inFront instanceof UnsavedEntryCorrection)
			return inFront.choice && versionsOfEntry(inFront.choice);
		const choice = inFront?.choice;
		if (!choice) return undefined;
		if ('theirs' in choice) return versionsOfCorrection(choice);
		return 'title' in choice ? versionsOfEntity(choice) : versionsOfText(choice);
	});

	/** What someone else changed meanwhile and what the user typed there, and what else they corrected, which either choice saves. */
	function versionsOfCorrection({ theirs, mine, besides }: CorrectionChoice) {
		const about = [
			m.versions_about(),
			besides.title !== undefined && m.versions_title_besides(),
			besides.summary !== undefined && m.versions_summary_besides()
		];
		return {
			heading: headingOfChanged(theirs),
			about: about.filter(Boolean).join(' '),
			savedLabel: m.versions_now(),
			saved: versionOfFields(theirs),
			typed: versionOfFields(mine),
			add: m.versions_save(),
			leave: m.versions_leave()
		};
	}

	function headingOfChanged({ title, summary }: EntityFields): string {
		if (title === undefined) return m.versions_summary_heading();
		return summary === undefined ? m.versions_title_heading() : m.versions_both_heading();
	}

	/** An entity's title, its summary or both as the user reads them, one without a summary too. */
	function versionOfFields({ title, summary }: EntityFields) {
		return { title, summary: summary === '' ? m.versions_no_summary() : summary };
	}

	function versionsOfText({ saved, isSame }: TextChoice) {
		const title = inSheet?.writingOn
			? titleNow(inSheet.writingOn.entity)
			: titleOf(openEntity ?? '');
		return {
			heading: m.both_heading(),
			about: m.both_about_text({ title }),
			savedLabel: m.both_in_journal(),
			saved: saved === undefined ? undefined : { text: saved },
			notKnown: m.both_text_not_known(),
			isSame,
			add: m.both_add_text()
		};
	}

	function versionsOfEntity({ title, saved, isSame }: EntityChoice) {
		return {
			heading: m.both_heading(),
			about: m.both_about_entity({ title }),
			savedLabel: m.both_in_notebook(),
			saved: saved && versionOf(saved),
			notKnown: m.both_entity_not_known(),
			typed: inSheet && versionOf(inSheet),
			isSame,
			add: m.both_add_entity()
		};
	}

	// Once there is nothing to choose any more, as when another tab chose, the sheet does not
	// open by itself for a next time, and focus goes to the field if nothing has it.
	const isChoosing = $derived(versions !== undefined);
	$effect(() => {
		if (!isChoosing) return undefined;
		const corrects = untrack(() => correction !== undefined);
		return () => {
			void tick().then(() => {
				stopChoosing();
				if (document.activeElement !== document.body) return;
				if (corrects) correctionSheet?.takeFocus();
				else openPanel?.focusField();
			});
		};
	});

	/** Opens the sheet with both versions if there is something to choose where the user is. */
	function chooseIfAny(): void {
		if (inFront?.choice) choosing = inFront;
	}

	/** Closes the sheet with both versions, unless a save is under way that may open it again. */
	function stopChoosing(): void {
		if (!choosing?.saving) choosing = undefined;
	}

	/** An entity's content as the user reads it. */
	function versionOf({ title, list, entry }: EntityContent) {
		const name = content?.lists.data.find(({ id }) => id === list)?.name;
		return { title, list: name, text: entry };
	}

	/** Has a save open the sheet with both versions when it ends in a choice, and not for anything later. */
	async function orChoose<Saved>(
		typed: NonNullable<typeof inFront>,
		save: () => Promise<Saved>
	): Promise<Saved> {
		choosing = typed;
		const saved = await save();
		// A second tap while a save is under way ends at once, and leaves that one its sheet.
		if (choosing === typed && !typed.choice) stopChoosing();
		return saved;
	}

	function titleOf(entity: string): string {
		return content?.entities.data.find(({ id }) => id === entity)?.title ?? '';
	}

	/** An entity's title as it is now, or as it was when it was last seen once it is gone. */
	function titleNow({ id, title }: Pick<Entity, 'id' | 'title'>): string {
		return titleOf(id) || title;
	}

	/** Whether an entity has a panel: it is there, in a list that is shown. */
	function hasPanel(entity: string, from = content): boolean {
		const found = from?.entities.data.find(({ id }) => id === entity);
		return from?.lists.data.some(({ id }) => id === found?.list_id) ?? false;
	}
	/** This user's texts that are not saved nor on their way, apart from the one in the open panel. */
	const waiting = $derived(
		user === undefined
			? []
			: keptTexts.waitingOf(user).filter(({ entity, text }) => {
					return !text.saving && !(entity === openEntity && hasPanel(entity));
				})
	);
	/** Those whose entity's panel has them in its field. */
	const leftUnsaved = $derived(waiting.filter(({ entity }) => hasPanel(entity)));
	/** This user's corrections that are not saved nor on their way, apart from the one in the open sheet. */
	const waitingCorrections = $derived(
		user === undefined
			? []
			: keptCorrections
					.waitingOf(user)
					.filter(({ text }) => !text.saving && text !== correction?.typed)
	);
	/** The same of the corrections of entries. */
	const waitingEntries = $derived(
		keptEntries.filter(({ text }) => !text.saving && text !== correction?.typed)
	);
	/**
	 * Those in the open journal without a Correct to go on by: their entry was removed, the
	 * journal cannot be read, or the user has no member any more. One stays while it is in
	 * the open sheet, so that focus can go back to it.
	 */
	const withoutCorrect = $derived(
		keptEntries.filter(({ entity, entry, text }) => {
			if (entity !== openEntity || (text.saving && text !== correction?.typed)) return false;
			if (!journal?.entries) return journal?.failed ?? false;
			return !canCorrectEntries || !journal.entries.some(({ id }) => id === entry);
		})
	);
	/** What was typed about each entity that is gone, which no panel can show. */
	const leftOver = $derived([
		...waiting
			.filter(({ entity }) => !hasPanel(entity))
			.map(({ entity, title, text }) => ({
				id: `text-${entity}`,
				about: m.text_left_over({ title }),
				words: withTitles(text.text),
				empty: () => {
					text.text = '';
				}
			})),
		...waitingCorrections
			.filter(({ entity }) => !hasPanel(entity))
			.map(({ entity, title, text }) => ({
				id: `correction-${entity}`,
				about: m.correction_left_over({ title }),
				words: `${text.title}\n${text.summary}`.trim(),
				empty: () => {
					text.discard();
				}
			})),
		...waitingEntries
			.filter(({ entity }) => !hasPanel(entity))
			.map(({ entry, title, session, text }) => ({
				id: `entry-${entry}`,
				about: m.entry_correction_left_over({ title, number: session }),
				words: withTitles(text.text),
				empty: () => {
					text.discard();
				}
			}))
	]);

	/** A text with the titles of the entities it mentions, in place of how a mention is stored. */
	function withTitles(stored: string): string {
		return typedText(stored, content?.entities.data ?? []).shown;
	}

	/** Throws away what was typed about an entity that is gone. */
	async function throwAway(empty: () => void): Promise<void> {
		empty();
		await tick();
		mainElement?.focus({ preventScroll: true });
	}

	/**
	 * Saves the text about an entity, and shows it in the journal when that is still
	 * open. The campaign is read again then, for the entity's row and the sessions,
	 * and when a refusal says that what this page shows is out of date.
	 */
	async function saveText(text: UnsavedText, entity: string, campaign: string): Promise<void> {
		const saved = await orChoose(text, () => text.save(api, campaign, entity, sessionOfText));
		if (saved) await showWritten(saved);
		else if (text.problem) await learnFrom(text.problem);
		else read(); // Another tab may have saved it.
	}

	/** Shows what a text added to a journal, and reads the campaign again. */
	async function showWritten({ data, session, position }: AddedText): Promise<void> {
		showWrittenIn(session);
		await showJournal(data, position);
		read();
	}

	/** Shows the session a text or a first entry went into as the latest one, when it started that session or found it started. */
	function showWrittenIn(session: Session): void {
		// One that is over has no `asks_from`.
		if (session.asks_from !== null && session.id !== latestSession?.id) showLatest(session);
	}

	/** Takes what a refusal of a text or an entity says that this page did not know. */
	async function learnFrom(problem: TextProblem | EntityProblem): Promise<void> {
		switch (problem.reason) {
			case 'saved-before':
				await showJournal(problem.saved);
				break;
			case 'session-moved-on':
				showLatest(problem.latest ?? undefined);
				break;
			case 'saved-and-removed':
			case 'not-a-member':
			case 'no-such-list':
			case 'no-such-session':
			case 'no-such-mention':
				break;
			// Nor after 'another-user': a read would put the text off the screen with the reason.
			default:
				return;
		}
		read();
	}

	/** Shows the journal a write answered with, at its end, when its entity's panel is open. */
	async function showJournal(
		{ id, journal: written }: EntityWithJournal,
		position?: string
	): Promise<void> {
		if (id !== openEntity) return;
		journal?.take(written, position);
		await tick();
		openPanel?.showEnd();
	}

	/**
	 * What the open panel gets for its bar: nothing for a user without a member,
	 * but for a text that is typed already, as before they lost their member.
	 */
	const bar = $derived.by(() => {
		const campaign = campaignId;
		const entity = openEntity;
		const unsaved = text;
		if (campaign === undefined || entity === undefined || !unsaved) return {};
		if (!content?.member && !unsaved.saving && unsaved.isBlank) return {};
		return {
			text: unsaved,
			notSaved,
			session: entrySession,
			asks: unsaved.repeats ? undefined : asks,
			onanswer: answerSession,
			onsave: () => {
				moved = undefined;
				removed = undefined;
				if (unsaved.choice) choosing = unsaved;
				else void saveText(unsaved, entity, campaign);
			}
		};
	});

	/** Whether there is Edit: for a member, and for whoever typed a correction before they lost theirs. */
	const canCorrect = $derived(
		!!content?.member ||
			(correction !== undefined && !('entry' in correction)) ||
			waitingCorrections.some(({ entity }) => entity === openEntity)
	);
	/** The open one. */
	let correctionSheet:
		{ close: () => void; takeFocus: () => void; confirmRemoval?: () => void } | undefined =
		$state();

	/** Why a correction or a move is refused that says that what this page shows is out of date. */
	const BEHIND: ReadonlySet<string> = new Set([
		'not-a-member',
		'no-such-entity',
		'no-such-entry',
		'no-such-list',
		'no-such-mention'
	]);

	/** Opens the sheet on the open entity's title and summary, or on what was typed there and not saved. */
	function openCorrection(): void {
		const entity = content?.entities.data.find(({ id }) => id === openEntity);
		if (!asRead || !entity || user === undefined) return;
		stopSaying();
		const typed = keptCorrections.of({ user, entity: entity.id, title: entity.title });
		typed.begin(startOf(entity, asRead, corrected));
		correcting = { user, entity: entity.id, typed };
	}

	/** Whether there is Correct: for a member, once it is known up to which change the entries are true. */
	const canCorrectEntries = $derived(!!content?.member && journal?.position !== undefined);

	/** Opens the sheet on the whole text of the open journal's entry for a session, as the server has it. */
	function correctEntryOf(session: number): void {
		const entry = journal?.entries?.find((each) => each.session_number === session);
		if (!entry || journal?.position === undefined) return;
		if (openEntity === undefined || user === undefined) return;
		openEntryCorrection(
			{ user, entity: openEntity, entry: entry.id, title: titleOf(openEntity), session },
			{ position: journal.position, text: entry.text }
		);
	}

	/** Opens it on what was typed there and not saved, or else on this start. */
	function openEntryCorrection(
		{ user, entity, entry, title, session }: EntryPlace,
		start?: { readonly position: string; readonly text: string }
	): void {
		stopSaying();
		const place = { user, entity, entry, title, session };
		const typed = keptEntryCorrections.of(place);
		if (start) typed.begin(start);
		correcting = { ...place, typed };
	}

	/** The names of those who wrote an entry of the open journal, once that is known. */
	function writersOf(entry: string): readonly string[] {
		const found = journal?.entries?.find(({ id }) => id === entry);
		return found ? entryView(found).writtenBy : [];
	}

	/** Whether what this page shows may be out of date by a correction that was tried: it was refused, or it may have arrived. */
	function mayBeBehind({ saving, problem, changed, mayHaveArrived }: Correcting['typed']): boolean {
		return !saving && (problem !== undefined || changed !== undefined || mayHaveArrived);
	}

	/**
	 * Takes the sheets that correct an entity or an entry, or move an entity, off the page, as
	 * the browser leads elsewhere. They do not close by themselves then, so on the way to the
	 * lists, where nothing else reads the campaign, it is read here after a try that seemed to
	 * fail.
	 */
	function dropSheets(toLists: boolean): void {
		const isBehind = correcting
			? mayBeBehind(correcting.typed)
			: choosesList && move?.problem !== undefined;
		// What is typed in it stays, for Edit or Correct.
		correcting = undefined;
		// A move that is under way goes on, and the page says what becomes of it.
		choosesList = false;
		moved = undefined;
		if (toLists && isBehind) read();
	}

	/**
	 * Gives focus to what shows once the sheet has closed, if what opened it did not take it
	 * back. A try that seemed to fail may have arrived: a read shows it.
	 */
	async function leaveCorrection(): Promise<void> {
		const isBehind = correcting && mayBeBehind(correcting.typed);
		correcting = undefined;
		if (isBehind) read();
		await tick();
		if (document.activeElement === document.body) focusWhatShows();
	}

	/**
	 * Saves a correction, shows the entity as it is then, and closes the sheet. With
	 * nothing corrected it only closes. The campaign is read again after a save, and when
	 * a refusal says that what this page shows is out of date.
	 */
	async function saveCorrection(open: Correcting, campaign: string): Promise<void> {
		const { user: by, typed } = open;
		if (typed.isBlank) {
			correctionSheet?.close();
			return;
		}
		const saved = await orChoose(typed, () =>
			'entry' in open
				? open.typed.save(api, campaign, open.entry)
				: open.typed.save(api, campaign, open.entity)
		);
		// Another user's page neither shows nor closes anything for it.
		if (by !== user) return;
		if (saved) showCorrected(saved, open);
		// Without a problem it was saved, or changed by someone else or in another tab. What is
		// typed stays on the screen when the read finds the entity gone. A sheet that Back
		// closed during the save has read nothing yet.
		if (!typed.problem || BEHIND.has(typed.problem.reason) || correction?.typed !== typed) read();
	}

	/**
	 * Saves what is typed in the sheet. To remove an entry that someone else is known to have
	 * changed, the user chooses first, which is the question whether to remove it.
	 */
	function saveFromSheet(open: Correcting, campaign: string): void {
		if ('entry' in open && open.typed.removes && open.typed.choice) choosing = open.typed;
		else void saveCorrection(open, campaign);
	}

	/** Goes on with the version of a correction that the user chose, and saves what is left of it to save. */
	function goOnWith(version: 'mine' | 'theirs', open: Correcting, campaign: string): void {
		if (!open.typed.choose(version)) return;
		if (version === 'mine') correctionSheet?.confirmRemoval?.();
		void saveCorrection(open, campaign);
	}

	/** Shows an entity and its journal as they are once one of them is corrected, says that an entry was removed, and closes the sheet, unless another tab typed on in it. */
	function showCorrected(saved: Read<EntityWithJournal>, open: Correcting): void {
		const { typed } = open;
		if (reader.content) corrected = alsoCorrected(reader.content, corrected, saved);
		if (saved.data.id === openEntity) journal?.take(saved.data.journal, saved.position);
		if ('entry' in open && !saved.data.journal.some(({ id }) => id === open.entry)) {
			moved = undefined;
			removed = open;
		}
		if (correction?.typed === typed && typed.isBlank) correctionSheet?.close();
	}

	/** Throws away what is typed. A save that seemed to fail may have arrived: a read shows it. */
	function discardCorrection(typed: Correcting['typed']): void {
		const isBehind = mayBeBehind(typed);
		typed.discard();
		if (isBehind) read();
	}

	/** What to say of fields that were changed since the user began to correct them, each as it is now. */
	function whatChanged({ title, summary, text }: EntityFields & { text?: string }): string {
		if (text !== undefined)
			return text === '' ? m.correct_entry_removed() : m.correct_entry_changed();
		const said = [
			title !== undefined && m.correct_title_changed({ title }),
			summary === '' && m.correct_summary_emptied(),
			summary && m.correct_summary_changed({ summary })
		];
		return said.filter(Boolean).join(' ');
	}

	/** What to say of a change by someone else that a correction met. */
	function whatCameBefore(typed: Correcting['typed']): string | undefined {
		const { changed, choice } = typed;
		return changed && `${whatChanged(changed.now)}${choice ? ` ${m.correct_choose()}` : ''}`;
	}

	/** Why the correction in the open sheet is not saved, if a save failed, also in an earlier page. */
	function whyNotCorrected(typed: Correcting['typed']): string | undefined {
		const { problem, tried } = typed;
		if (typed.changed) return whatCameBefore(typed);
		if (problem?.reason === 'no-such-entry') return m.not_saved_no_entry();
		if (problem) return whyNotAdded(problem);
		return tried ? m.correct_unconfirmed() : undefined;
	}

	/** The same as the sheet says it, and that the text is kept, for as long as the browser does. */
	function notCorrected(typed: Correcting['typed']): string | undefined {
		if (typed.saving || versions) return undefined;
		const refused = whyNotCorrected(typed);
		const why = 'unlinked' in typed ? withUnlinked(refused, typed) : refused;
		// Of an entry that is to be removed there is no text.
		const hasText = !('removes' in typed && typed.removes);
		return why && typed.kept && hasText ? `${why} ${m.text_kept()}` : why;
	}

	/** What to say once the session of a text is not the one it can go into: which one is now, or that the user has to say it. */
	function whichSession(movedOn: (into: { number: number }) => string): string {
		if (entrySession === undefined) return m.not_saved_which_session();
		return movedOn({ number: entrySession });
	}

	/** What to say of anything typed that is not saved, for a reason that is the same wherever it was typed. */
	function whyRefused(
		problem: Failure | { readonly reason: 'another-user' | 'not-a-member' | 'no-such-mention' }
	): string | undefined {
		switch (problem.reason) {
			case 'login-ended':
				return m.login_ended();
			case 'another-user':
				return m.not_saved_another_user();
			case 'not-a-member':
				return m.not_saved_not_in_roster();
			case 'no-such-mention':
				return m.not_saved_no_mention();
			default:
				return whyFailed(problem);
		}
	}

	/** The same, and which mentions in what is typed are plain letters since. */
	function withUnlinked(
		why: string | undefined,
		{ unlinked }: Pick<UnsavedText, 'unlinked'>
	): string | undefined {
		const said = unlinked.map((title) => m.mention_unlinked({ title }));
		return [why, ...said].filter(Boolean).join(' ') || undefined;
	}

	/** What to say of a text or a correction that is not saved, where it is typed in or from the panel. */
	function whyNotAdded(problem: TextProblem): string | undefined {
		switch (problem.reason) {
			case 'no-such-entity':
				return m.not_saved_no_entity();
			case 'saved-before':
				return m.not_saved_text_before();
			case 'saved-and-removed':
				return m.not_saved_text_removed();
			case 'no-such-list':
				return m.not_saved_no_mention_list();
			case 'session-moved-on':
			case 'no-such-session':
			case 'which-session':
				return whichSession(m.not_saved_moved_on);
			default:
				return whyRefused(problem);
		}
	}

	/** The last move of an entity to another list, also once its sheet has closed. */
	let move: EntityMove | undefined = $state.raw();
	/** Whether the sheet to choose the list in is open. */
	let choosesList = $state(false);
	/** The move that sheet is for, while its user is logged in. It stays when a read finds the entity gone, to say so. */
	const moveInSheet = $derived(choosesList && move?.user === user ? move : undefined);
	let moveSheet: { close: () => void } | undefined = $state();
	/** The move whose end the page says something of, until the user goes on: that it worked, or that it did not once its sheet had closed. */
	let moved: EntityMove | undefined = $state.raw();
	/** The entry that was removed last, which the panel of its entity says for as long. */
	let removed: Pick<EntryPlace, 'entity' | 'session'> | undefined = $state.raw();
	const nameOfList = (list: string) => content?.lists.data.find(({ id }) => id === list)?.name;

	/** Where the page shows an entity, and by which read; one that is gone where it was. */
	function placeOf(entity: Entity): EntityPlace {
		const shown = content?.entities.data.find(({ id }) => id === entity.id) ?? entity;
		const position = asRead ? startOf(shown, asRead, corrected).position : '';
		return { list: shown.list_id, position, content: asRead };
	}

	/** Opens the sheet to move the open entity to another list, or again on a move of it that is under way. */
	function openMove(): void {
		const entity = content?.entities.data.find(({ id }) => id === openEntity);
		if (!entity || user === undefined) return;
		stopSaying();
		if (!move?.saving || move.user !== user || move.entity.id !== entity.id)
			move = new EntityMove(user, entity, () => placeOf(entity));
		choosesList = true;
	}

	/**
	 * Moves an entity to the list that is tapped, or only closes the sheet when it is there.
	 * Why it is not moved the sheet says, while that is open.
	 */
	async function moveTo(list: string, moving: EntityMove, campaign: string): Promise<void> {
		if (moving.saving) return;
		if (moving.isIn(list)) {
			moveSheet?.close();
			return;
		}
		const answer = await moving.to(api, campaign, list);
		// Another user's page neither shows nor closes anything for it.
		if (moving.user !== user) return;
		if (answer && reader.content) corrected = alsoCorrected(reader.content, corrected, answer);
		if (answer || moveInSheet !== moving) endMove(moving);
		else if (showsOutOfDate(moving)) read();
	}

	/** Whether a move was refused in a way that says that what this page shows is out of date. */
	function showsOutOfDate({ met, problem }: EntityMove): boolean {
		return met || (problem !== undefined && BEHIND.has(problem.reason));
	}

	/** Has the page say what became of a move, without its sheet, and reads the campaign again. */
	function endMove(moving: EntityMove): void {
		moved = moving;
		if (moveInSheet === moving) moveSheet?.close();
		read();
	}

	/** Gives focus back to More once the sheet has closed. A try that seemed to fail may have arrived: a read shows it. */
	async function leaveMove(moving: EntityMove): Promise<void> {
		choosesList = false;
		if (moving.problem) read();
		await tick();
		if (openPanel) openPanel.focusMore();
		else focusWhatShows();
	}

	/** Why the last try did not move the entity, if it did not. */
	function whyNotMoved({ met, place, problem }: EntityMove): string | undefined {
		if (!met) return problem && whyNotAdded(problem);
		const list = nameOfList(place.list);
		return list === undefined ? m.move_met_elsewhere() : m.move_met({ list });
	}

	/** What the panel of an entity says of the last move of it, or of an entry of its journal that was removed. */
	function whatWasDone(entity: string): string | undefined {
		if (moved?.entity.id === entity) return whatBecame(moved, true);
		return removed?.entity === entity ? m.entry_removed({ number: removed.session }) : undefined;
	}

	/** What to say of the move that ended last, with the entity's title where its panel does not show. */
	function whatBecame(ended: EntityMove, inPanel: boolean): string | undefined {
		const title = titleNow(ended.entity);
		if (ended.movedTo === undefined)
			return `${m.move_failed({ title })} ${whyNotMoved(ended) ?? ''}`.trim();
		const list = nameOfList(ended.movedTo);
		if (list === undefined) return undefined;
		return inPanel ? m.move_done({ list }) : m.move_done_title({ title, list });
	}

	/** The address of an entity's panel. */
	const addressOf = (entity: string) => resolve('/[[entity]]', { entity });

	function openSession(): void {
		now = new Date();
		if (!sessionSheet) return;
		// With no session yet there is only the question to show.
		if (!latestSession && nextSession !== undefined)
			sessionSheet.start ??= new SessionStart(null, nextSession);
		sessionSheet.open = true;
	}

	/** Leaves the start, unless it is on its way. One that seemed to fail may have arrived: a read shows it. */
	function leaveStart(): void {
		const left = sessionSheet?.start;
		if (!sessionSheet || !left || left.saving) return;
		sessionSheet.start = undefined;
		if (left.problem) read();
	}

	function closeSession(): void {
		if (sessionSheet) sessionSheet.open = false;
		leaveStart();
	}

	/** Sends the start. The campaign is read again when the user turns out to have no member. */
	async function startSession(start: SessionStart, campaign: string): Promise<void> {
		const told = await start.send(api, campaign);
		if (told) takeLatest(start, told.latest);
		else if (start.problem?.reason === 'not-a-member') read();
	}

	/**
	 * Shows the latest session as a start's answer has it, and reads the campaign
	 * again, for the number of the next one. The sheet closes once a session was
	 * started; of a start that settled otherwise it says what became of it.
	 */
	function takeLatest(start: SessionStart, latest: Session | undefined): void {
		showLatest(latest);
		if (!start.settled && sessionSheet?.start === start) {
			sessionSheet.start = undefined;
			openSessionSheet?.close();
		}
		read();
	}

	/** Has the page show this as the campaign's latest session, or none, until it is read again. */
	function showLatest(latest: Session | undefined): void {
		if (reader.content) latestFromStart = { content: reader.content, latest };
	}

	/** What to say in the session sheet of a start that failed. */
	function whyNotStarted(problem: StartSessionFailure): string | undefined {
		switch (problem.reason) {
			case 'login-ended':
				return m.login_ended();
			case 'not-a-member':
				return m.not_saved_not_in_roster();
			case 'session-moved-on':
				// The sheet shows that session instead.
				return undefined;
			default:
				return whyFailed(problem);
		}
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

	// New content can take away what has keyboard focus (a row, the panel, Try
	// again), or move it, which loses its focus too. So can a journal, and a
	// failure of the campaign's read, which takes the journal's Try again away,
	// and ＋ from a user without a member once nothing waits for it.
	const shownNow = $derived({
		content,
		entries,
		behind: reader.failed,
		canAdd,
		read: reader.content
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
		if (openPanel) openPanel.takeFocus();
		else mainElement?.focus({ preventScroll: true });
	}

	/** What to say of a call that failed; nothing of an ended login, which the layout says. */
	function whyFailed(failure: Failure): string | undefined {
		switch (failure.reason) {
			case 'login-ended':
				return undefined;
			case 'status':
				return m.server_error({ status: failure.status });
			case 'unreadable':
				return m.server_unreadable();
			case 'unreachable':
				return m.server_unreachable();
		}
	}

	let sheet: { close: () => void } | undefined = $state();
	/** The entity last added, which the page says until the user goes on. */
	let added: SavedEntity | undefined = $state.raw();
	/** Where the text written in the sheet on an entity that was there went, said as long. */
	let wroteOn: { title: string; session: number; wasThere: boolean } | undefined = $state.raw();
	const addedTo = $derived(content?.lists.data.find((list) => list.id === added?.entity.list_id));

	/** Stops saying what became of the last save from the sheet, of the last move and of the last entry that was removed, as the user goes on. */
	function stopSaying(): void {
		added = undefined;
		wroteOn = undefined;
		moved = undefined;
		removed = undefined;
	}

	// Nor does another user see what this one saved.
	$effect(() => (user === undefined ? undefined : stopSaying));

	/** What the main screen says of what waits for ＋ while the sheet is closed. */
	const leftInSheet = $derived.by(() => {
		if (!unsaved || inSheet || unsaved.toSave.saving) return undefined;
		const { writingOn, title, hasText } = unsaved;
		if (writingOn)
			return hasText ? m.sheet_text_not_saved({ title: titleNow(writingOn.entity) }) : undefined;
		return title.trim() === '' ? m.first_entry_not_saved() : m.entity_not_saved({ title });
	});

	/** Opens the sheet on what was not saved, or on a new entity in the list in view. */
	function openSheet(list: string): void {
		stopSaying();
		if (user === undefined) return;
		const typed = keptSheets.ofUser(user);
		if (typed.isBlank && !typed.saving && !typed.mayHaveArrived) typed.list = list;
		typed.beside = params.entity;
		opened = { user, typed };
	}

	/** Gives focus to what shows after a sheet that opened by itself: ＋ takes it back otherwise. */
	async function leaveSheet(): Promise<void> {
		opened = undefined;
		await tick();
		if (document.activeElement === document.body) focusWhatShows();
	}

	/**
	 * Saves what the sheet holds, and closes the sheet once the server has it.
	 * The campaign is read again then, and when the refusal says that what this
	 * page shows of it is out of date.
	 */
	async function save(entity: UnsavedEntity, campaign: string, by: string): Promise<void> {
		const saved = await orChoose(entity, () => entity.save(api, campaign, sessionOfText));
		if (saved) {
			keptSheets.letGoOf(by);
			// Another user's page neither says nor closes anything for it.
			if (by !== user) return;
			added = saved;
			sheet?.close();
			if (saved.session) showWrittenIn(saved.session);
			read();
		} else if (entity.problem) await learnFrom(entity.problem);
		else read(); // Another tab may have saved it.
	}

	/**
	 * Saves the text the sheet has for an entity that is there already, and closes
	 * the sheet once the server has it. Then nothing of what was typed for a new
	 * entity is kept either.
	 */
	async function saveWritingOn(
		entity: UnsavedEntity,
		text: UnsavedText,
		campaign: string,
		by: string
	): Promise<void> {
		const saved = await orChoose(text, () => entity.saveText(api, campaign, sessionOfText));
		if (saved) {
			keptSheets.letGoOf(by);
			if (by !== user) return;
			wroteOn = text.added && { title: saved.data.title, ...text.added };
			sheet?.close();
			await showWritten(saved);
		} else if (text.problem) await learnFrom(text.problem);
		else read(); // As above.
	}

	/** Saves what the sheet holds, once there is nothing to choose about it. */
	function saveSheet(entity: UnsavedEntity, campaign: string, by: string): void {
		const { toSave, writingOn } = entity;
		if (toSave.choice) choosing = toSave;
		else
			void (writingOn
				? saveWritingOn(entity, writingOn.text, campaign, by)
				: save(entity, campaign, by));
	}

	/** Adds what is typed where the user is too, beside what an earlier try saved. */
	function addToo(campaign: string, by: string): void {
		const sheetOpen = inSheet;
		if (!toAdd?.addToo()) return;
		if (sheetOpen) saveSheet(sheetOpen, campaign, by);
		else if (text && openEntity !== undefined) void saveText(text, openEntity, campaign);
	}

	/** Leaves it at what an earlier try saved: what is typed where the user is goes. */
	function leaveIt(by: string): void {
		if (!inSheet) text?.leave();
		else if (inSheet.leave()) {
			keptSheets.letGoOf(by);
			sheet?.close();
		}
	}

	/**
	 * What the sheet gets for its text, a first entry or one for an entity that is
	 * there: nothing for a user without a member, but for one that is typed already.
	 * One that was sent before has its session, so nothing is asked.
	 */
	const sheetText = $derived.by(() => {
		if (!inSheet || (!content?.member && !inSheet.hasText)) return {};
		const { sentFor } = inSheet.toSave;
		return {
			session: sentFor ? numberOf(sentFor) : entrySession,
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

	/** Throws away what is typed. A save that seemed to fail may have arrived: a read shows it. */
	function discard(entity: UnsavedEntity, by: string): void {
		entity.discard();
		keptSheets.letGoOf(by);
		if (entity.toSave.problem || entity.toSave.mayHaveArrived) read();
	}

	/** What to say in the sheet of a save that failed. */
	function whyNotSaved(problem: EntityProblem): string | undefined {
		switch (problem.reason) {
			case 'no-such-list':
				return m.not_saved_no_list();
			case 'saved-before':
				return m.not_saved_before({ title: problem.saved.title });
			case 'session-moved-on':
			case 'no-such-session':
			case 'which-session':
				return whichSession(m.not_saved_entry_moved_on);
			default:
				return whyRefused(problem);
		}
	}

	/** What to say in the sheet of a text for an entity that is there, when it is not saved. */
	function whyNotWritten(problem: TextProblem, title: string): string | undefined {
		switch (problem.reason) {
			case 'no-such-entity':
				return m.not_saved_match_gone({ title });
			case 'saved-before':
				return m.not_saved_match_before({ title });
			case 'saved-and-removed':
				return m.not_saved_match_removed({ title });
			case 'session-moved-on':
			case 'no-such-session':
			case 'which-session':
				return whichSession(m.not_saved_match_moved_on);
			default:
				return whyNotAdded(problem);
		}
	}

	/** Why what the sheet holds is not saved, if a save failed, also in an earlier page, or an earlier try arrived. */
	function whyNotInSheet({ problem, writingOn, choice, tried }: UnsavedEntity): string | undefined {
		if (writingOn) {
			const { text, entity } = writingOn;
			const title = titleNow(entity);
			if (text.problem) return whyNotWritten(text.problem, title);
			if (text.isBlank) return undefined;
			if (text.choice) return m.not_saved_match_before({ title });
			if (text.removed) return m.not_saved_match_removed({ title });
			return text.tried ? m.not_saved_unconfirmed() : undefined;
		}
		if (problem) return whyNotSaved(problem);
		// Also of a try from an earlier page.
		if (choice) return m.not_saved_before({ title: choice.title });
		return tried ? m.not_saved_unconfirmed() : undefined;
	}

	/** The same as the sheet says it, and that the text is kept, for as long as the browser does. */
	function notSavedInSheet(entity: UnsavedEntity): string | undefined {
		const { toSave } = entity;
		const why = toSave.saving || versions ? undefined : withUnlinked(whyNotInSheet(entity), toSave);
		return why && entity.kept ? `${why} ${m.text_kept()}` : why;
	}

	/** What went wrong with logging out, said on the page once the menu has closed. */
	let logOutProblem: string | undefined = $state();

	// Under a developer's fixed name the server has no
	// logout, and answers 404; an ended login is said by the layout, as everywhere.
	async function onLogOut() {
		// A new try says nothing about the last one's failure.
		logOutProblem = undefined;
		const answer = await logOut(api);
		if (answer.ok) endLoginByLoggingOut();
		else if (answer.reason === 'status' && answer.status === 404)
			logOutProblem = m.log_out_not_possible();
		else if (answer.reason === 'status' && answer.status === 503)
			logOutProblem = m.log_out_still_logged_in();
		// Any other failure leaves open whether the login session has ended.
		else if (answer.reason !== 'login-ended') logOutProblem = m.log_out_failed();
	}
</script>

{#snippet tryAgain()}
	<!-- Not disabled while it reads: that would take its focus, and choosing it
	     again starts over when the answer does not come. -->
	<Button variant={content ? 'text' : 'filled'} onclick={read}>{m.campaign_try_again()}</Button>
{/snippet}

{#snippet aboutJournal()}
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
	{#each withoutCorrect as waits (waits.entry)}
		<p class="about-journal">{m.entry_correction_waits({ number: waits.session })}</p>
		<div class="journal-again">
			<Button
				variant="text"
				aria-label={m.entry_correction_go_on_session({ number: waits.session })}
				onclick={() => {
					openEntryCorrection(waits);
				}}
			>
				{m.entry_correction_go_on()}
			</Button>
		</div>
	{/each}
{/snippet}

<!-- Above the main screen and the panel, which covers it on a phone. Kept while
     it is empty, so that what it says is announced, without interrupting. -->
<div aria-live="polite">
	{#if content && reader.failed && !login.ended}
		<div class="behind">
			<p class="type-body-medium">
				{#if reader.failure}
					{m.campaign_behind()} {whyFailed(reader.failure)}
				{:else}
					{m.campaign_reading()}
				{/if}
			</p>
			{@render tryAgain()}
		</div>
	{/if}
</div>

<MainAndPanel
	lists={content?.lists.data ?? []}
	entities={content?.entities.data ?? []}
	opened={params.entity}
	home={resolve('/[[entity]]', {})}
	onleft={(entity: string) => mainScreen?.focusRow(entity)}
>
	{#snippet top()}
		<TopBar
			title={content?.campaign.name ?? m.app_title()}
			session={inBar && { ...inBar, onopen: openSession }}
			menuLabel={m.menu()}
		>
			{#snippet menu(menuId)}
				<!-- Announced when it fills in while the menu is open, without a second
				     status beside the version's; a closed menu is out of the
				     accessibility tree (docs/design/reference/popover-menu.md). -->
				<p class="line type-body-medium" aria-live="polite">
					{#await data.me then answer}
						<!-- The name is the load's answer: once a later call finds the login
						     ended, the page no longer claims anyone is logged in. -->
						{#if login.ended}
							<!-- The layout says the login has ended. -->
						{:else if answer.ok}
							{m.me_logged_in(answer.value)}
						{:else if answer.reason !== 'login-ended'}
							{m.me_unknown()}
						{/if}
					{/await}
				</p>
				<p class="line type-body-medium" role="status">
					{#await data.version}
						{m.server_asking()}
					{:then answer}
						{#if answer.ok}
							{m.server_version(answer.value)}
						{:else}
							{whyFailed(answer)}
						{/if}
					{/await}
				</p>
				{#await data.me then answer}
					{#if answer.ok && !login.ended}
						<!-- Closes the menu as it logs out, so what follows shows on the page;
						     the div keeps the button at the start, as a menu's items are. -->
						<div class="action">
							<Button
								variant="text"
								onclick={onLogOut}
								popovertarget={menuId}
								popovertargetaction="hide"
							>
								{m.log_out()}
							</Button>
						</div>
					{/if}
				{/await}
			{/snippet}
		</TopBar>
	{/snippet}

	{#snippet main(shown: Entity | undefined)}
		<!-- Takes focus when a read took away what had it, so a keyboard and a
		     screen reader go on from there; it is no control, so it takes no ring. -->
		<main bind:this={mainElement} tabindex="-1">
			{#if logOutProblem}
				<p class="notice" role="alert">{logOutProblem}</p>
			{/if}
			<!-- Kept while it is empty, so that a read is announced when Try again starts one. -->
			<div aria-live="polite">
				{#if !content && !reader.failure && !login.ended}
					<p class="notice">{m.campaign_reading()}</p>
				{:else if content && params.entity !== undefined && !shown && !reader.failed}
					<!-- Another user can have added it a moment ago, so not before a read has
					     looked. After one that failed, the line above everything says what may
					     be missing. Also of an entity in an archived list, which no screen shows. -->
					<p class="notice">{reader.reading ? m.campaign_reading() : m.entity_not_there()}</p>
				{/if}
			</div>
			<!-- Kept while it is empty, as above. That an entity was added stays when the
			     campaign cannot be read again after it, so nobody takes it for lost. -->
			<div aria-live="polite">
				{#if added && addedTo}
					<p class="notice">
						{m.entity_added({ title: added.entity.title, list: addedTo.name })}
						{#if added.entryRemoved}
							{m.entity_added_entry_removed()}
						{:else if added.session}
							{added.wasThere
								? m.entity_added_entry_was_there({ number: added.session.number })
								: m.entity_added_entry({ number: added.session.number })}
						{/if}
					</p>
				{:else if content && wroteOn}
					<p class="notice">
						{wroteOn.wasThere
							? m.text_added_was_there({ title: wroteOn.title, number: wroteOn.session })
							: m.text_added({ title: wroteOn.title, number: wroteOn.session })}
					</p>
				{:else if leftInSheet}
					<p class="notice">{leftInSheet}</p>
				{/if}
			</div>
			<!-- Of a move whose sheet went while it was under way, as Back closes it. Of an entity
			     whose panel is open, that says it. -->
			<div aria-live="polite">
				{#if content && moved && moved.entity.id !== shown?.id}
					<p class="notice">{whatBecame(moved, false)}</p>
				{/if}
			</div>
			<!-- Only when the sheet went while the start was on its way, as Android's Back
			     can close it. The bar's button opens it again on what went wrong. Nothing of a
			     start that settled otherwise: the bar has the latest session, and the sheet says why. -->
			<div aria-live="polite">
				{#if sessionSheet && !sessionSheet.open && sessionSheet.start?.problem && !sessionSheet.start.settled}
					<p class="notice">{m.session_start_failed({ number: sessionSheet.start.number })}</p>
				{/if}
			</div>
			<div aria-live="polite">
				{#each leftUnsaved as { entity } (entity)}
					<p class="notice">{m.text_not_saved({ title: titleOf(entity) })}</p>
				{/each}
				{#each waitingCorrections as { entity } (entity)}
					{#if hasPanel(entity)}
						<p class="notice">{m.correction_not_saved({ title: titleOf(entity) })}</p>
					{/if}
				{/each}
				{#each waitingEntries as { entity, entry, session } (entry)}
					{#if hasPanel(entity)}
						<p class="notice">
							{m.entry_correction_not_saved({ title: titleOf(entity), number: session })}
						</p>
					{/if}
				{/each}
				{#each leftOver as { id, about, words, empty } (id)}
					<div class="notice">
						<p id="left-over-{id}">{about}</p>
						<!-- A field, which a keyboard can scroll and copy from. -->
						<textarea readonly rows="3" aria-labelledby="left-over-{id}">{words}</textarea>
						<Button variant="text" onclick={() => throwAway(empty)}>{m.text_throw_away()}</Button>
					</div>
				{/each}
			</div>
			{#if content}
				<!-- ＋ stays when the login ends by itself, since it brings back what was
				     typed; the sheet then says that nothing can be saved. -->
				<MainScreen
					bind:this={mainScreen}
					lists={content.lists.data}
					entities={content.entities.data}
					href={addressOf}
					current={shown?.id}
					added={added?.entity.id}
					{...canAdd && { onadd: openSheet }}
				/>
			{:else if !login.ended && reader.failed}
				<!-- A new alert for each failure, so that each is announced. -->
				{#if reader.failure}
					<p class="notice" role="alert">{m.campaign_not_read()} {whyFailed(reader.failure)}</p>
				{/if}
				<div class="again">{@render tryAgain()}</div>
			{/if}
		</main>
	{/snippet}

	{#snippet panel(
		{ entity, listName }: { entity: Entity; listName: string },
		beside: boolean,
		onback: () => void
	)}
		<EntityPanel
			bind:this={openPanel}
			{entity}
			{entries}
			{aboutJournal}
			href={addressOf}
			{listName}
			entities={content?.entities.data}
			{...bar}
			{...canCorrect && { onedit: openCorrection }}
			{...content?.member && { onmove: openMove }}
			{...canCorrectEntries && { oncorrect: correctEntryOf }}
			done={whatWasDone(entity.id)}
			{beside}
			{onback}
		/>
	{/snippet}
</MainAndPanel>

{#if sessionSheet?.open && content}
	{const campaign = $derived(content.campaign.id)}
	<SessionSheet
		bind:this={openSessionSheet}
		session={latestSession}
		next={nextSession}
		follows={latestSession?.id ?? null}
		bind:start={sessionSheet.start}
		today={dateOn(now)}
		takesEntries={latestSession !== undefined && entrySession === latestSession.number}
		notStarted={sessionSheet.start?.problem && whyNotStarted(sessionSheet.start.problem)}
		onstart={content.member &&
			((start: SessionStart) => {
				void startSession(start, campaign);
			})}
		oncancel={leaveStart}
		onclose={closeSession}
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
		list={entity.list}
		unsaved={entity}
		entityNow={content.entities.data.find(({ id }) => id === writesOn)}
		entities={content.entities.data}
		notSaved={notSavedInSheet(entity)}
		{...sheetText}
		matches={matches.entities}
		onsave={() => {
			saveSheet(entity, campaign, by);
		}}
		oncancel={() => {
			discard(entity, by);
		}}
		onclose={() => void leaveSheet()}
	/>
{/if}

{#if correction && content}
	{const open = $derived(correction)}
	{const campaign = $derived(content.campaign.id)}
	{const actions = {
		onsave: () => {
			saveFromSheet(open, campaign);
		},
		oncancel: () => {
			discardCorrection(open.typed);
		},
		onclose: () => void leaveCorrection()
	}}
	{#if 'entry' in open}
		<CorrectEntrySheet
			bind:this={correctionSheet}
			unsaved={open.typed}
			session={open.session}
			writtenBy={writersOf(open.entry)}
			entities={content.entities.data}
			notSaved={notCorrected(open.typed)}
			{...actions}
		/>
	{:else}
		<EditEntitySheet
			bind:this={correctionSheet}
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
		bind:this={moveSheet}
		lists={moving.problem?.reason === 'no-such-entity' ? [] : content.lists.data}
		current={moving.place.list}
		saving={moving.saving}
		notMoved={moving.saving ? undefined : whyNotMoved(moving)}
		onchoose={(list: string) => void moveTo(list, moving, campaign)}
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
			if (correction) goOnWith('mine', correction, campaign);
			else addToo(campaign, by);
		}}
		onleave={() => {
			if (correction) goOnWith('theirs', correction, campaign);
			else leaveIt(by);
		}}
		onclose={stopChoosing}
	/>
{/if}

<!-- Where ＋ and the panel's field would be: under the main screen and, on a
     phone, under the panel that covers it. Whoever is logged out has no name
     here, and no identifier either. -->
{#if content && !content.member && !login.ended}
	<NotInRoster subject={content.user.subject} />
{/if}

<style>
	main {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}

	main:focus {
		outline: none;
		animation: none;
	}

	/* What the page says in place of the lists, or above them. */
	.notice {
		overflow-wrap: anywhere;
		margin: 0;
		padding: 1rem;
	}

	.notice p {
		margin: 0;
	}

	.notice textarea {
		box-sizing: border-box;
		width: 100%;
		margin-block: 0.5rem;
		padding: 0.75rem 1rem;
		border: none;
		border-radius: var(--m3-shape-medium);
		resize: none;
		background-color: var(--m3c-surface-container-highest);
		color: var(--m3c-on-surface);
		font: inherit;
	}

	/* The window's first line while it shows, so it keeps clear of the status bar itself. */
	.behind {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: calc(0.25rem + env(safe-area-inset-top)) 0.25rem 0.25rem 1rem;
		background-color: var(--m3c-surface-container);
		/* Try again stays on one line; the text beside it wraps. */
		white-space: nowrap;
	}

	.behind p {
		margin: 0;
		white-space: normal;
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

	.action {
		padding-inline: 0.25rem;
	}

	/* The menu's text lines, set in from its edge as its buttons' labels are. */
	.line {
		margin: 0;
		padding: 0.5rem 1rem;
		color: var(--m3c-on-surface-variant);
	}
</style>
