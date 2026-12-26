// SPDX-FileCopyrightText: 2026 Peter van Liesdonk
// SPDX-License-Identifier: MIT

// @vitest-environment jsdom

import { render, screen } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';
import MentionLayer from './MentionLayer.svelte';
import type { FieldInLayer } from './typed-mentions.ts';

const MILL = { id: '019b2a00-0000-7000-8000-00000000abcd', title: 'Old Mill' };
const token = `@[e:${MILL.id}]`;

describe('a text area in a layer', { tags: ['medium'] }, () => {
	it('is told at each input which of its letters are a mention', () => {
		let shown: FieldInLayer | undefined;
		render(MentionLayer, {
			value: `At ${token}`,
			entities: [MILL],
			field: createRawSnippet((given: () => FieldInLayer) => ({
				render: () => '<textarea></textarea>',
				setup: (area) => {
					shown = given();
					return shown.attach(area as HTMLTextAreaElement) ?? undefined;
				}
			}))
		});
		const area = screen.getByRole<HTMLTextAreaElement>('textbox');
		/** What a text area's `bind:value` does at an input. */
		const type = (text: string, caret: number) => {
			area.value = text;
			area.setSelectionRange(caret, caret);
			if (shown) shown.value = text;
		};
		expect(shown?.typed.mentions).toEqual([{ token, start: 3, end: 12 }]);

		type('Look at @Old Mill', 5);
		expect(shown?.typed).toEqual({
			shown: 'Look at @Old Mill',
			mentions: [{ token, start: 8, end: 17 }]
		});

		type('Look at @Old Mil', 16);
		expect(shown?.typed).toEqual({ shown: 'Look at @Old Mil', mentions: [] });
	});
});
