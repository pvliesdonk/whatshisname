// SPDX-FileCopyrightText: 2027 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

// The sheet in which a campaign is made: its fields, its buttons and where the focus goes. What it says
// of a try that failed, and when a campaign can be made: make-campaign.test.ts; of the user:
// user-to-add.test.ts.

import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/client.ts';
import type { UserLine } from '#lib/choose-user.svelte.ts';
import { UnsavedCampaign, type CampaignAsTyped } from '#lib/new-campaign.svelte.ts';
import { m } from '#lib/paraglide/messages.js';
import { standInForDialogs } from '../../../tests/support/dialog.ts';
import MakeCampaignSheet from './MakeCampaignSheet.svelte';

let takeAway: () => void;

const NOBODY: UserLine = {
	heading: m.member_no_user(),
	about: m.first_member_no_user_about(),
	saving: false,
	waits: false,
	said: undefined,
	whyNot: undefined,
	canChoose: true,
	canChange: false,
	canUnlink: false,
	question: undefined
};
const SANNE: UserLine = {
	...NOBODY,
	heading: 'Sanne Vos',
	about: 'sanne',
	said: m.first_member_user_on_make({ user: 'Sanne Vos' }),
	canChange: true
};

/** The sheet, open on what was typed before, with a user's line. */
function open(user: UserLine = NOBODY, typed: Partial<CampaignAsTyped> = {}) {
	const unsaved = new UnsavedCampaign(undefined, {
		name: '',
		firstMember: { name: '' },
		requestId: 'a-request',
		...typed
	});
	const calls = {
		onpick: vi.fn(),
		onagain: vi.fn(),
		onsave: vi.fn(),
		oncancel: vi.fn(),
		onclose: vi.fn()
	};
	const { component, rerender, unmount } = render(MakeCampaignSheet, {
		props: { unsaved, user, ready: true, notSaved: undefined, ...calls }
	});
	const sheet = component as { close: () => void; takeFocusBack: () => void };
	return { sheet, rerender, unmount, unsaved, ...calls };
}

const button = (name: string) => screen.getByRole('button', { name });
const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
/** What describes something, in words. */
const about = (element: HTMLElement) =>
	(element.getAttribute('aria-describedby') ?? '')
		.split(' ')
		.map((id) => document.getElementById(id)?.textContent.trim())
		.filter(Boolean);

describe('the sheet that makes a campaign', { tags: ['medium'] }, () => {
	beforeEach(() => {
		takeAway = standInForDialogs();
	});
	afterEach(() => {
		vi.restoreAllMocks();
		cleanup();
		takeAway();
	});

	it('holds the name of the campaign and that of its first member, each in a field of its own', async () => {
		const { unsaved } = open();
		expect(screen.getByRole('dialog', { name: m.make_campaign_heading() })).toBeTruthy();

		await fireEvent.input(field(m.make_campaign_name()), { target: { value: 'The Salt Sea' } });
		await fireEvent.input(field(m.member_name()), { target: { value: 'Bram' } });

		expect([unsaved.name, unsaved.firstMember.name]).toEqual(['The Salt Sea', 'Bram']);
	});

	it("says at the member's name whose name that is, and what was said last of their user", async () => {
		const { rerender } = open();
		expect(about(field(m.member_name()))).toEqual([m.make_campaign_first_member()]);

		await rerender({ user: SANNE });

		expect(about(field(m.member_name()))).toEqual([m.make_campaign_first_member(), SANNE.said]);
	});

	it('has Choose while nobody is chosen, and then Change with its focus kept', async () => {
		const { rerender, onpick } = open();
		const choose = button(m.member_choose_user_name());
		expect(choose.textContent.trim()).toBe(m.member_choose_user());
		choose.focus();

		await rerender({ user: SANNE });

		const change = button(m.member_change_user_name());
		expect(change.textContent.trim()).toBe(m.member_change_user());
		expect(document.activeElement).toBe(change);
		await fireEvent.click(change);
		expect(onpick).toHaveBeenCalledOnce();
	});

	it('gives the focus back to the button that chose a user', () => {
		const { sheet } = open(SANNE);

		sheet.takeFocusBack();

		expect(document.activeElement).toBe(button(m.member_change_user_name()));
	});

	it("gives the focus to the member's name, not the campaign's, once the button that had it is gone", async () => {
		const { rerender } = open();
		button(m.member_choose_user_name()).focus();

		await rerender({ user: { ...NOBODY, canChoose: false } });
		await tick();

		expect(document.activeElement).toBe(field(m.member_name()));
	});

	it('gives the focus to nothing any more once it has gone', async () => {
		const { unmount } = open();
		button(m.member_choose_user_name()).focus();
		const focused = vi.spyOn(HTMLElement.prototype, 'focus');

		unmount();
		await tick();
		await tick();

		expect(focused).not.toHaveBeenCalled();
	});

	it('scrolls the field that gets the focus into sight, which a browser does only in part with large text', () => {
		open();
		const name = field(m.member_name());
		const scrolled = vi.spyOn(name, 'scrollIntoView');

		name.focus();

		expect(scrolled).toHaveBeenCalledWith({ block: 'nearest' });
	});

	it('asks again who the user is by Try again', async () => {
		const { onagain } = open({ ...SANNE, whyNot: 'It was not read.', canTryAgain: true });

		await fireEvent.click(button(m.campaign_try_again()));

		expect(onagain).toHaveBeenCalledOnce();
	});

	it('makes the campaign by Make, which waits until that is possible', async () => {
		const { rerender, onsave } = open();
		await rerender({ ready: false });
		expect((button(m.make_campaign_make()) as HTMLButtonElement).disabled).toBe(true);

		await rerender({ ready: true });
		await fireEvent.click(button(m.make_campaign_make()));

		expect(onsave).toHaveBeenCalledOnce();
	});

	it('has Retry where trying again is the same request, and says why it was not made', async () => {
		const { rerender } = open(SANNE, { tried: true });
		await rerender({ notSaved: 'It did not arrive.' });

		expect(button(m.sheet_retry())).toBeTruthy();
		expect(screen.queryByRole('button', { name: m.make_campaign_make() })).toBeNull();
		expect(screen.getByRole('alert').textContent).toContain('It did not arrive.');
	});

	it('throws away what is typed by Cancel, before it closes', async () => {
		const { oncancel, onclose } = open();

		await fireEvent.click(button(m.sheet_cancel()));

		expect(oncancel).toHaveBeenCalledOnce();
		expect(onclose).toHaveBeenCalledOnce();
		expect(oncancel.mock.invocationCallOrder[0]).toBeLessThan(
			onclose.mock.invocationCallOrder[0] ?? 0
		);
	});

	it('closes without throwing anything away when its caller has it close', () => {
		const { sheet, oncancel, onclose } = open();

		sheet.close();

		expect(onclose).toHaveBeenCalledOnce();
		expect(oncancel).not.toHaveBeenCalled();
	});

	it('changes nothing and stays open while the campaign is being made', async () => {
		const answer = Promise.withResolvers<undefined>();
		const api = createApi({
			baseUrl: 'http://api.test',
			fetch: async () => {
				await answer.promise;
				return new Response(null, { status: 503 });
			}
		});
		const { unsaved, onpick, onclose } = open(SANNE);
		unsaved.name = 'The Salt Sea';
		unsaved.firstMember.name = 'Bram';
		unsaved.firstMember.waitFor('bram');

		const saved = unsaved.save(api);
		await tick();

		expect(screen.getByText(m.sheet_saving())).toBeTruthy();
		const fields = [field(m.make_campaign_name()), field(m.member_name())];
		expect(fields.map(({ readOnly }) => readOnly)).toEqual([true, true]);
		await fireEvent.click(button(m.member_change_user_name()));
		expect(onpick).not.toHaveBeenCalled();
		const escape = new Event('cancel', { cancelable: true });
		screen.getByRole('dialog').dispatchEvent(escape);
		expect(escape.defaultPrevented).toBe(true);
		expect(onclose).not.toHaveBeenCalled();

		answer.resolve(undefined);
		await saved;
		await tick();
		expect(fields.map(({ readOnly }) => readOnly)).toEqual([false, false]);
	});

	it('says above the fields that the browser does not keep what is typed, while that is so', async () => {
		const { unsaved } = open();
		expect(screen.queryByText(m.text_not_kept())).toBeNull();

		unsaved.kept = false;
		await tick();
		expect(screen.getByText(m.text_not_kept())).toBeTruthy();
		unsaved.kept = true;
		await tick();

		expect(screen.queryByText(m.text_not_kept())).toBeNull();
	});
});
