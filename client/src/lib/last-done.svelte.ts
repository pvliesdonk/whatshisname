// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the page says was done last, until the user goes on. When that is, the page knows. The
// lines above the lists are view/WhatWasDone.svelte's, and the panel says its own.

import type { Entity } from '#lib/api/client.ts';
import type { NumberedSession } from '#lib/campaign.svelte.ts';
import { sessionOf, type EntryPlace } from '#lib/kept-texts.svelte.ts';
import type { SavedEntity } from '#lib/new-entity.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { nameOfList, titleNow, type ListsAndEntities } from '#lib/shown-campaign.svelte.ts';

/** Where a text went that was written in the sheet on an entity that was there. */
export interface WroteOn {
	readonly title: string;
	/** The session its entry is of. */
	readonly session: NumberedSession;
	/** Whether that session was to be started and had been already. */
	readonly wasThere: boolean;
}

/** A move of an entity to another list that has ended. */
export interface EndedMove {
	readonly entity: Pick<Entity, 'id' | 'title'>;
	/** The id of the list it was moved to; none when it was not moved. */
	readonly movedTo: string | undefined;
}

/** An entry that was removed: the entity whose journal it was in, and its session. */
export type RemovedEntry = Pick<EntryPlace, 'entity' | 'session' | 'session_id'>;

/** What is said of the move of a list, by the list itself or where it was. */
export interface SaidOfList {
	/** The id of the list. */
	readonly list: string;
	/** What became of it, in words with its name, or why it was not moved. */
	readonly words: string;
	/** Where it stands, in short, when that is all there is to say. */
	readonly place?: string;
}

/** What is said of a list that was to be archived or brought back: what became of it, or why it was not done. */
export interface SaidOfArchivedList extends Pick<SaidOfList, 'list' | 'words'> {
	/** Whether it is as the user asked. */
	readonly isDone: boolean;
}

/** Holds what the user did last, and says it until they go on. */
export class LastDone {
	readonly #campaign: () => ListsAndEntities | undefined;
	readonly #numberNow: (session: NumberedSession) => number;

	#added: SavedEntity | undefined = $state.raw();
	#wroteOn: WroteOn | undefined = $state.raw();
	/** The move, that it worked or that it did not, and what gives why not. */
	#moved: { readonly move: EndedMove; readonly whyNot: () => string | undefined } | undefined =
		$state.raw();
	#removed: RemovedEntry | undefined = $state.raw();
	/** What was done to a member, in words with their name, and what gives the words of whom they wait for. */
	#member:
		{ readonly done: string; readonly link?: (() => string | undefined) | undefined } | undefined =
		$state.raw();
	/** The name of the list that was added. */
	#list: string | undefined = $state();
	#ofMovedList: SaidOfList | undefined = $state.raw();
	#ofArchivedList: (() => SaidOfArchivedList | undefined) | undefined = $state.raw();
	#isBroughtBack = $state(false);

	/**
	 * @param campaign - Gives the campaign as the page shows it; none while it shows none.
	 * @param numberNow - Gives the number that a session has now, on a page that says of one.
	 */
	constructor(
		campaign: () => ListsAndEntities | undefined,
		numberNow: (session: NumberedSession) => number = ({ number }) => number
	) {
		this.#campaign = campaign;
		this.#numberNow = numberNow;
	}

	/** The entity last added. */
	get added(): SavedEntity | undefined {
		return this.#added;
	}

	/** The name of the list it is in, while the page shows that list. */
	get addedTo(): string | undefined {
		return this.#added && nameOfList(this.#campaign(), this.#added.entity.list_id);
	}

	/** The number that the session of its first entry has now; none when it went into none. */
	get addedIn(): number | undefined {
		const session = this.#added?.session;
		return session ? this.#numberNow(session) : undefined;
	}

	/** Where the text written in the sheet on an entity that was there went, with the number that its session has now, while the page shows the campaign. */
	get wroteOn(): WroteOn | undefined {
		const wroteOn = this.#campaign() && this.#wroteOn;
		if (!wroteOn) return undefined;
		const { session } = wroteOn;
		return { ...wroteOn, session: { ...session, number: this.#numberNow(session) } };
	}

	/** Say that an entity was added. */
	sayAdded(saved: SavedEntity): void {
		this.#added = saved;
	}

	/** Say where a text went that was written on an entity that was there, or no longer when that is not known. */
	sayWroteOn(text: WroteOn | undefined): void {
		this.#wroteOn = text;
	}

	/**
	 * Say what became of a move, without its sheet.
	 *
	 * @param move - The move that ended.
	 * @param whyNot - Gives why it did not move the entity, if it did not.
	 */
	sayMoved(move: EndedMove, whyNot: () => string | undefined): void {
		this.#moved = { move, whyNot };
	}

	/** Say that an entry was removed, in place of what became of a move. */
	sayRemoved(entry: RemovedEntry): void {
		this.#moved = undefined;
		this.#removed = entry;
	}

	/**
	 * Say that a member was added.
	 *
	 * @param name - The name that the server has.
	 * @param link - Gives what became of the username that they were to wait for, in words, for as
	 *   long as that is so, if there was one.
	 */
	sayMemberAdded(name: string, link?: () => string | undefined): void {
		this.#member = { done: m.member_added({ name }), link };
	}

	/** Say that a member was archived, or is in use again, by the name that the server has. */
	sayMemberArchived(name: string, archived: boolean): void {
		this.#member = { done: archived ? m.member_archived({ name }) : m.member_in_use({ name }) };
	}

	/** Say that a list was added, by the name that it was added with. */
	sayListAdded(name: string): void {
		this.#list = name;
	}

	/** Say what became of the move of a list, or no longer. */
	sayOfMovedList(said: SaidOfList | undefined): void {
		this.#ofMovedList = said;
	}

	/**
	 * Say what became of archiving a list or of bringing one back.
	 *
	 * @param said - Gives what is true of it now, or nothing once there is nothing to say.
	 */
	sayOfArchivedList(said: () => SaidOfArchivedList | undefined): void {
		this.#ofArchivedList = said;
	}

	/** Stop saying what became of a move. */
	forgetMove(): void {
		this.#moved = undefined;
	}

	/** Say that the campaign is in use again, in place of all else: nothing was done while it was archived. */
	sayBroughtBack(): void {
		this.forget();
		this.#isBroughtBack = true;
	}

	/** Stop saying that the campaign is in use again. */
	forgetBroughtBack(): void {
		this.#isBroughtBack = false;
	}

	/** Stop saying what a panel says: what became of a move, that an entry was removed, and that the campaign is in use again. */
	forgetInPanel(): void {
		this.#moved = undefined;
		this.#removed = undefined;
		this.forgetBroughtBack();
	}

	/** Stop saying anything, as the user goes on. */
	forget(): void {
		this.#added = undefined;
		this.#wroteOn = undefined;
		this.#member = undefined;
		this.#list = undefined;
		this.#ofMovedList = undefined;
		this.#ofArchivedList = undefined;
		this.forgetInPanel();
	}

	/** What to say above the members once one was added, archived or brought back. */
	get ofMember(): string | undefined {
		if (!this.#member) return undefined;
		const { done, link } = this.#member;
		const words = link?.();
		return words === undefined ? done : `${done} ${words}`;
	}

	/** What to say on the campaign's setup once a list was added. */
	get ofList(): string | undefined {
		return this.#list === undefined ? undefined : m.list_added({ name: this.#list });
	}

	/** What to say of the list that was moved last, or was to be. */
	get ofMovedList(): SaidOfList | undefined {
		return this.#ofMovedList;
	}

	/** What to say of the list that was archived or brought back last, or was to be. */
	get ofArchivedList(): SaidOfArchivedList | undefined {
		return this.#ofArchivedList?.();
	}

	/** What to say, above the lists or in a panel over them, once the user brought the campaign back. */
	get broughtBack(): string | undefined {
		return this.#campaign() && this.broughtAnyBack;
	}

	/** The same on a screen that shows a campaign without its lists and entities, which an admin need not be able to read. */
	get broughtAnyBack(): string | undefined {
		return this.#isBroughtBack ? m.campaign_brought_back() : undefined;
	}

	/** What the panel of an entity says of the last move of it, or of an entry of its journal that was removed. */
	inPanelOf(entity: string): string | undefined {
		if (this.#moved?.move.entity.id === entity) return this.#whatBecame(this.#moved, true);
		const removed = this.#removed;
		if (removed?.entity !== entity) return undefined;
		return m.entry_removed({ number: this.#numberNow(sessionOf(removed)) });
	}

	/** Whether what became of a move is said above the lists: not of the entity whose panel is open, which says it. */
	saysMoveBeside(openPanel: string | undefined): boolean {
		return (
			this.#campaign() !== undefined &&
			this.#moved !== undefined &&
			this.#moved.move.entity.id !== openPanel
		);
	}

	/** What to say above the lists of the move that ended last; none when it went to a list that the page does not show. */
	get moved(): string | undefined {
		return this.#moved && this.#whatBecame(this.#moved, false);
	}

	/** What to say of a move, with the entity's title where its panel does not show. */
	#whatBecame(
		{ move, whyNot }: { move: EndedMove; whyNot: () => string | undefined },
		inPanel: boolean
	): string | undefined {
		const title = titleNow(this.#campaign(), move.entity);
		if (move.movedTo === undefined) return `${m.move_failed({ title })} ${whyNot() ?? ''}`.trim();
		const list = nameOfList(this.#campaign(), move.movedTo);
		if (list === undefined) return undefined;
		return inPanel ? m.move_done({ list }) : m.move_done_title({ title, list });
	}
}
