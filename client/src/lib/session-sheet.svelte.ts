// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// What the bar's session button leads to: whether its sheet is open, and the start of the next
// session that is asked about or tried there. How the sheet looks is view/SessionSheet.svelte's;
// one start, which goes on when the sheet has gone, is session-start.svelte.ts's.

import type { Api, Session, StartSessionFailure } from '#lib/api/client.ts';
import type { CampaignSessions } from '#lib/campaign-sessions.svelte.ts';
import { whyFailed } from '#lib/not-saved.ts';
import { m } from '#lib/paraglide/messages.js';
import { SessionStart } from '#lib/session-start.svelte.ts';

/** What to say in the sheet of a start that failed. */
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

/** What the page does when the sheet asks for it. */
export interface SheetPage {
	/** Reads the campaign again. */
	readonly read: () => void;
	/** Closes the sheet on the screen, if it is there, as once a session was started. */
	readonly close: () => void;
}

/** Holds what the bar's session button names, whether its sheet is open, and the start that is made there. */
export class SessionSheetState {
	readonly #sessions: CampaignSessions;
	readonly #api: Api;
	readonly #page: SheetPage;

	readonly #inBar = $derived.by(() => {
		const { latest, next } = this.#sessions;
		if (latest) return { number: latest.number };
		return next === undefined ? undefined : { number: next, toStart: true };
	});
	readonly #hasButton = $derived(this.#inBar !== undefined);
	/**
	 * Whether the sheet is open, and the start it asks about or tries. Both are
	 * there only while the bar has its button. A button that comes back starts
	 * closed and with no start, so nothing opens or is sent by itself later.
	 */
	readonly #sheet = $derived.by(() => {
		const sheet: { open: boolean; start: SessionStart | undefined } = $state({
			open: false,
			start: undefined
		});
		return this.#hasButton ? sheet : undefined;
	});

	/**
	 * @param sessions - Where the campaign is with its sessions.
	 * @param api - The server that a start is sent to.
	 * @param page - What the page does for the sheet.
	 */
	constructor(sessions: CampaignSessions, api: Api, page: SheetPage) {
		this.#sessions = sessions;
		this.#api = api;
		this.#page = page;
	}

	/** What the bar's button names: the latest session or, to who can start it, the first one. */
	get inBar(): { number: number; toStart?: boolean } | undefined {
		return this.#inBar;
	}

	/** Whether the sheet is open. */
	get isOpen(): boolean {
		return this.#sheet?.open ?? false;
	}

	/** The start the sheet asks about or tries, also while it is closed. */
	get start(): SessionStart | undefined {
		return this.#sheet?.start;
	}

	set start(start: SessionStart | undefined) {
		if (this.#sheet) this.#sheet.start = start;
	}

	/** What to say in the sheet of a start that failed. */
	get notStarted(): string | undefined {
		return this.start?.problem && whyNotStarted(this.start.problem);
	}

	/** The number of the session whose start failed after the sheet had gone, which the page then says. */
	get failedUnseen(): number | undefined {
		const { start } = this;
		return !this.isOpen && start?.problem && !start.settled ? start.number : undefined;
	}

	/** Open the sheet, by the clock as it is now. */
	open(): void {
		this.#sessions.lookAtClock();
		if (!this.#sheet) return;
		// With no session yet there is only the question to show.
		const { latest, next } = this.#sessions;
		if (!latest && next !== undefined) this.#sheet.start ??= new SessionStart(null, next);
		this.#sheet.open = true;
	}

	/** Leave the start, unless it is on its way. One that seemed to fail may have arrived: a read shows it. */
	leaveStart(): void {
		const left = this.start;
		if (!left || left.saving) return;
		this.start = undefined;
		if (left.problem) this.#page.read();
	}

	/** Take note that the sheet has closed, whichever way. */
	closed(): void {
		if (this.#sheet) this.#sheet.open = false;
		this.leaveStart();
	}

	/** Send the start. The campaign is read again when the user turns out to have no member. */
	async send(start: SessionStart, campaign: string): Promise<void> {
		const told = await start.send(this.#api, campaign);
		if (told) this.#takeLatest(start, told.latest);
		else if (start.problem?.reason === 'not-a-member') this.#page.read();
	}

	/**
	 * Shows the latest session as a start's answer has it, and reads the campaign
	 * again, for the number of the next one. The sheet closes once a session was
	 * started; of a start that settled otherwise it says what became of it.
	 */
	#takeLatest(start: SessionStart, latest: Session | undefined): void {
		this.#sessions.showLatest(latest);
		if (!start.settled && this.start === start) {
			this.start = undefined;
			this.#page.close();
		}
		this.#page.read();
	}
}
