<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import { TextFieldMultiline } from 'm3-svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { HTMLTextareaAttributes } from 'svelte/elements';
	import type { Entity } from '#lib/api/client.ts';
	import MentionLayer from './MentionLayer.svelte';
	import type { MentionOffer } from './mention-offer.svelte.ts';
	import type { FieldInLayer } from './typed-mentions.ts';

	/**
	 * A field for a text that can mention entities: m3-svelte's own, which shows each mention
	 * as MentionLayer.svelte says, and grows with its text.
	 */
	let {
		label,
		value = $bindable(),
		entities,
		onoffer,
		...more
	}: {
		/** What the field is for. */
		label: string;
		/** The text as it is stored. */
		value: string;
		/** The entities whose titles are known. */
		entities: readonly Pick<Entity, 'id' | 'title'>[];
		/** Called as the field comes in with what it offers for an @, as MentionLayer.svelte says. */
		onoffer?: (offer: MentionOffer) => void;
		/** An attachment for the field, as for any element. */
		[attachment: symbol]: Attachment<HTMLTextAreaElement> | false | null | undefined;
	} & Pick<HTMLTextareaAttributes, 'readonly' | 'autofocus' | 'aria-describedby'> = $props();
</script>

<MentionLayer bind:value {entities} {onoffer}>
	{#snippet field(shown: FieldInLayer)}
		<TextFieldMultiline
			{label}
			bind:value={shown.value}
			{...shown.offer?.attributes}
			{...more}
			{@attach shown.attach}
		/>
	{/snippet}
</MentionLayer>

<style>
	/* As wide as its place, and as high as the layer, in place of the height m3-svelte's script
	   gives it: in WebKit that kept the height of a long text once a short one took its place.
	   This reaches into the library's markup and can break when that changes. */
	:global(.mentions > .m3-container:has(> textarea)) {
		min-width: 0;
		height: auto !important;
	}
</style>
