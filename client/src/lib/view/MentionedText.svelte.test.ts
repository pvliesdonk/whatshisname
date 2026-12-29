// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { render } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { m } from '#lib/paraglide/messages.js';
import MentionedText from './MentionedText.svelte';
import type { EntryPart } from './types.ts';

describe('a text with its mentions', { tags: ['medium'] }, () => {
	const newMention = { token: '@[new:places](The%20Dam)', title: 'The Dam' };
	const mention = { id: 'dam', title: 'The Dam' };

	/** The text a screen reader has of "At The Dam.", with this mention in it. */
	const read = (part: EntryPart, href?: (entity: string) => string) =>
		render(MentionedText, { parts: [{ text: 'At ' }, part, { text: '.' }], href }).container
			.textContent;

	it('says of an entity that is still to be made that it is, behind its title', () => {
		expect(read({ newMention: { ...newMention, isMade: false } })).toBe(
			`At The Dam${m.mention_not_made()}.`
		);
	});

	it.each<[string, EntryPart, ((entity: string) => string)?]>([
		['one that an earlier try made', { newMention: { ...newMention, isMade: true } }],
		['one that is there', { mention }],
		['one that is there, as a link', { mention }, (id) => `#/${id}`]
	])('says nothing more than the title of %s', (_, part, href) => {
		expect(read(part, href)).toBe('At The Dam.');
	});
});
