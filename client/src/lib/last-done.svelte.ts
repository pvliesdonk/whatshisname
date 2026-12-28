// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the page says was done last, until the user goes on. When that is, the page knows. The
// lines above the lists are view/WhatWasDone.svelte's, and the panel says its own.

import type { Entity } from '#lib/api/client.ts';
import type { CampaignContent } from '#lib/campaign.svelte.ts';
import type { SavedEntity } from '#lib/new-entity.svelte.ts';
import { m } from '#lib/paraglide/messages.js';

/** Where a text went that was written in the sheet on an entity that was there. */
export interface WroteOn {
	readonly title: string;
	/** The number of the session its entry is of. */
	readonly session: number;
	/** Whether that session was to be started and had been already. */
	readonly wasThere: boolean;
}

/** A move of an entity to another list that has ended. */
export interface EndedMove {
	readonly entity: Pick<Entity, 'id' | 'title'>;
	/** The id of the list it was moved to; none when it was not moved. */
	readonly movedTo: string | undefined;
}

/** An entry that was removed: the entity whose journal it was in, and the number of its session. */
export interface RemovedEntry {
	readonly entity: string;
	readonly session: number;
}

/** Holds what the user did last, and says it until they go on. */
export class LastDone {
	readonly #campaign: () => Pick<CampaignContent, 'lists' | 'entities'> | undefined;

	#added: SavedEntity | undefined = $state.raw();
	#wroteOn: WroteOn | undefined = $state.raw();
	/** The move, that it worked or that it did not, and what gives why not. */
	#moved: { readonly move: EndedMove; readonly whyNot: () => string | undefined } | undefined =
		$state.raw();
	#removed: RemovedEntry | undefined = $state.raw();

	/** @param campaign - Gives the campaign as the page shows it; none while it shows none. */
	constructor(campaign: () => Pick<CampaignContent, 'lists' | 'entities'> | undefined) {
		this.#campaign = campaign;
	}

	/** The entity last added. */
	get added(): SavedEntity | undefined {
		return this.#added;
	}

	/** The name of the list it is in, while the page shows that list. */
	get addedTo(): string | undefined {
		return this.#added && this.#nameOfList(this.#added.entity.list_id);
	}

	/** Where the text written in the sheet on an entity that was there went, while the page shows the campaign. */
	get wroteOn(): WroteOn | undefined {
		return this.#campaign() && this.#wroteOn;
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

	/** Stop saying what became of a move. */
	forgetMove(): void {
		this.#moved = undefined;
	}

	/** Stop saying what a panel says: what became of a move, and that an entry was removed. */
	forgetInPanel(): void {
		this.#moved = undefined;
		this.#removed = undefined;
	}

	/** Stop saying anything, as the user goes on. */
	forget(): void {
		this.#added = undefined;
		this.#wroteOn = undefined;
		this.forgetInPanel();
	}

	/** What the panel of an entity says of the last move of it, or of an entry of its journal that was removed. */
	inPanelOf(entity: string): string | undefined {
		if (this.#moved?.move.entity.id === entity) return this.#whatBecame(this.#moved, true);
		const removed = this.#removed;
		return removed?.entity === entity ? m.entry_removed({ number: removed.session }) : undefined;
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
		const title = this.#titleNow(move.entity);
		if (move.movedTo === undefined) return `${m.move_failed({ title })} ${whyNot() ?? ''}`.trim();
		const list = this.#nameOfList(move.movedTo);
		if (list === undefined) return undefined;
		return inPanel ? m.move_done({ list }) : m.move_done_title({ title, list });
	}

	#nameOfList(list: string): string | undefined {
		return this.#campaign()?.lists.data.find(({ id }) => id === list)?.name;
	}

	/** An entity's title as it is now, or as it was when it was last seen once it is gone. */
	#titleNow({ id, title }: Pick<Entity, 'id' | 'title'>): string {
		return this.#campaign()?.entities.data.find((entity) => entity.id === id)?.title ?? title;
	}
}
