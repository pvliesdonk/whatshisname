// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// The sheet that moves an entity to another list: whether it is open, and the move that is made
// there. How the sheet looks is view/MoveEntitySheet.svelte's; one move, which goes on when the
// sheet has gone, is move.svelte.ts's.

import type { Api, Entity } from '#lib/api/client.ts';
import type { LastDone } from '#lib/last-done.svelte.ts';
import { EntityMove, type EntityPlace } from '#lib/move.svelte.ts';
import { whyRefused } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';
import { nameOfList, saysOutOfDate, type ShownCampaign } from '#lib/shown-campaign.svelte.ts';

/** What the page does when the sheet asks for it. */
export interface MovePage {
	/** Reads the campaign again. */
	readonly read: () => void;
	/** Closes the sheet on the screen, if it is there, as once the entity was moved. */
	readonly close: () => void;
}

/** Holds whether the sheet that moves an entity is open, and the last move that was made there. */
export class MoveSheetState {
	readonly #campaign: ShownCampaign;
	readonly #lastDone: Pick<LastDone, 'sayMoved'>;
	readonly #api: Api;
	readonly #page: MovePage;

	/** The last move of an entity to another list, also once the sheet has closed. */
	#move: EntityMove | undefined = $state.raw();
	#isOpen = $state(false);

	/**
	 * @param campaign - The campaign as the page shows it, which takes what a move changed.
	 * @param lastDone - Says what became of a move without its sheet.
	 * @param api - The server that a move is sent to.
	 * @param page - What the page does for the sheet.
	 */
	constructor(
		campaign: ShownCampaign,
		lastDone: Pick<LastDone, 'sayMoved'>,
		api: Api,
		page: MovePage
	) {
		this.#campaign = campaign;
		this.#lastDone = lastDone;
		this.#api = api;
		this.#page = page;
	}

	/** The move the open sheet is for, while its user is logged in. It stays when a read finds the entity gone, to say so. */
	get inSheet(): EntityMove | undefined {
		return this.#isOpen && this.#move?.user === this.#user ? this.#move : undefined;
	}

	/** What to say in the sheet of a move that failed. */
	get notMoved(): string | undefined {
		return this.inSheet && this.#whyNot(this.inSheet);
	}

	/** Whether the sheet is open on a try that seemed to fail, which may have arrived. */
	get mayBeBehind(): boolean {
		return this.#isOpen && this.#move?.problem !== undefined;
	}

	/** Open the sheet to move an entity to another list, or again on a move of it that is under way. */
	open(user: string, entity: Entity): void {
		const last = this.#move;
		if (!last?.saving || last.user !== user || last.entity.id !== entity.id)
			this.#move = new EntityMove(user, entity, () => this.#placeOf(entity));
		this.#isOpen = true;
	}

	/** Take note that the sheet is off the page. A move that is under way goes on, and is said once it has ended. */
	closed(): void {
		this.#isOpen = false;
	}

	/** Take note that the user left the sheet. A try that seemed to fail may have arrived: a read shows it. */
	leave(move: EntityMove): void {
		this.closed();
		if (move.problem) this.#page.read();
	}

	/**
	 * Move an entity to the list that is tapped, or only close the sheet when it is there.
	 * Why it is not moved the sheet says, while that is open.
	 */
	async moveTo(list: string, move: EntityMove, campaign: string): Promise<void> {
		if (move.saving) return;
		if (move.isIn(list)) {
			this.#page.close();
			return;
		}
		const answer = await move.to(this.#api, campaign, list);
		// Another user's page neither shows nor closes anything for it.
		if (move.user !== this.#user) return;
		if (answer) this.#campaign.take(answer);
		if (answer || this.inSheet !== move) this.#end(move);
		else if (move.met || saysOutOfDate(move.problem)) this.#page.read();
	}

	/** Has the page say what became of a move, without its sheet, and reads the campaign again. */
	#end(move: EntityMove): void {
		this.#lastDone.sayMoved(move, () => this.#whyNot(move));
		if (this.inSheet === move) this.#page.close();
		this.#page.read();
	}

	/** Why the last try did not move the entity, if it did not. */
	#whyNot({ met, place, problem }: EntityMove): string | undefined {
		if (!met) return problem && whyRefused(problem);
		const list = nameOfList(this.#campaign.content, place.list);
		return list === undefined ? m.move_met_elsewhere() : m.move_met({ list });
	}

	/** Where the page shows an entity, and by which read; one that is gone where it was. */
	#placeOf(entity: Entity): EntityPlace {
		const { asRead, content } = this.#campaign;
		const shown = content?.entities.data.find(({ id }) => id === entity.id) ?? entity;
		const position = this.#campaign.startOf(shown)?.position ?? '';
		return { list: shown.list_id, position, content: asRead };
	}

	get #user(): string | undefined {
		return this.#campaign.asRead?.user.id;
	}
}
