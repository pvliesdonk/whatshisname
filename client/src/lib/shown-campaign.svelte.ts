// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The campaign as the page shows it: as it was read, with what was corrected and not read again
// yet. Whoever corrects or moves an entity gives the answer to it here, and goes by it.

import type { Entity, EntityWithJournal, Read } from '#lib/api/client.ts';
import type { CampaignContent } from '#lib/campaign.svelte.ts';
import {
	alsoCorrected,
	startOf,
	withCorrected,
	type CorrectedSince,
	type CorrectionStart
} from '#lib/correction.svelte.ts';

/** What a list or an entity is looked up in. */
export type ListsAndEntities = Pick<CampaignContent, 'lists' | 'entities'>;

/** A list's name, while the page shows that list. */
export function nameOfList(shown: ListsAndEntities | undefined, list: string): string | undefined {
	return shown?.lists.data.find(({ id }) => id === list)?.name;
}

/** An entity's title as it is now, or as it was when it was last seen once it is gone. */
export function titleNow(
	shown: ListsAndEntities | undefined,
	{ id, title }: Pick<Entity, 'id' | 'title'>
): string {
	return shown?.entities.data.find((entity) => entity.id === id)?.title ?? title;
}

/** Whether an entity has a panel: it is there, in a list of the campaign's, archived or not. */
export function hasPanel(
	shown: Pick<CampaignContent, 'lists' | 'archivedLists' | 'entities'> | undefined,
	entity: string
): boolean {
	if (!shown) return false;
	const found = shown.entities.data.find(({ id }) => id === entity);
	return [...shown.lists.data, ...shown.archivedLists].some(({ id }) => id === found?.list_id);
}

/** Why a correction or a move is refused that says that what the page shows is out of date. */
const BEHIND: ReadonlySet<string> = new Set([
	'no-such-entity',
	'no-such-entry',
	'no-such-list',
	'no-such-mention'
]);

/** Whether a correction or a move was refused in a way that says that what the page shows is out of date. */
export function saysOutOfDate(problem: { readonly reason: string } | undefined): boolean {
	return problem !== undefined && BEHIND.has(problem.reason);
}

/** Holds what the answers to corrections gave since the campaign was read, and shows it with that. */
export class ShownCampaign {
	readonly #asRead: () => CampaignContent | undefined;
	/** What the answers to corrections gave, until the campaign is read again. */
	#corrected: CorrectedSince | undefined = $state.raw();

	/** @param asRead - Gives the campaign as it was read, while the page shows it. */
	constructor(asRead: () => CampaignContent | undefined) {
		this.#asRead = asRead;
	}

	/** The campaign as it was read, while the page shows it: the same one until it is read again. */
	get asRead(): CampaignContent | undefined {
		return this.#asRead();
	}

	/** The same with what was corrected since. It is put together each time it is asked for. */
	get content(): CampaignContent | undefined {
		const asRead = this.#asRead();
		return asRead && withCorrected(asRead, this.#corrected);
	}

	/** What a user starts from who corrects or moves an entity as it shows; none while the page shows no campaign. */
	startOf(entity: Entity): CorrectionStart | undefined {
		const asRead = this.#asRead();
		return asRead && startOf(entity, asRead, this.#corrected);
	}

	/** Show an entity as the answer to a correction or a move has it, until the campaign is read again. */
	take(saved: Read<EntityWithJournal>): void {
		const asRead = this.#asRead();
		if (asRead) this.#corrected = alsoCorrected(asRead, this.#corrected, saved);
	}
}
