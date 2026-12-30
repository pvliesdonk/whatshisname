<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';

	/**
	 * The line that says that the campaign is archived, as the canvas draws it: under the top bar,
	 * and at the foot of a panel that covers that. Its caller has it in a live region.
	 */
</script>

<p class="type-body-medium">{m.campaign_archived()}</p>

<style>
	/* As high as a button in it with the canvas's padding, 8 px above and below. */
	p {
		display: flex;
		align-items: center;
		box-sizing: border-box;
		min-height: 3.75rem;
		margin: 0;
		padding: 0.5rem 1rem;
		background-color: var(--m3c-surface-container);
		color: var(--m3c-on-surface);
	}
</style>
