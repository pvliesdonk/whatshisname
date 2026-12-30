<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { followVisualViewport } from './visible.ts';

	/**
	 * A sheet: a modal dialog at the bottom of the window, named by its heading,
	 * holding what the caller gives it. It opens once it is in the page and calls
	 * onclose when it closes: by a control in it, Esc or a tap on the scrim.
	 *
	 * The project's own dialog, not m3-svelte's BottomSheet, which cuts off what
	 * does not fit in 480 px and shrinks under a drag that starts on a field. It
	 * can be held open while something is under way, and keeps to the visual
	 * viewport, so a phone's on-screen keyboard does not cover it
	 * (docs/design/reference/on-screen-keyboard.md).
	 */
	let {
		heading,
		held = false,
		onclose,
		children
	}: {
		/** The sheet's heading, which names the dialog. */
		heading: string;
		/**
		 * Whether the user cannot close it: not with Esc, nor with a tap on the
		 * scrim. A phone's own Back is held once; a second in a row closes any
		 * dialog (docs/design/reference/closing-a-dialog.md).
		 */
		held?: boolean;
		/** Called once the sheet has closed, whichever way. */
		onclose: () => void;
		/** What the sheet holds below its heading, given a function that closes it. */
		children: Snippet<[close: () => void]>;
	} = $props();

	const headingId = $props.id();
	let dialog: HTMLDialogElement | undefined;

	// Opens the dialog as modal, so the page behind it is inert and Esc closes it,
	// and closes it on a tap on the scrim: a press outside the dialog's box and a
	// click, both with the dialog itself as their target. A press that starts in a
	// field and ends on the scrim, as when text is selected, leaves it open, and so
	// does a press on the dialog's own scrollbar, which is inside its box.
	function show(element: HTMLDialogElement): () => void {
		dialog = element;
		element.showModal();
		let pressedOnScrim = false;
		const pressed = (event: PointerEvent) => {
			const box = element.getBoundingClientRect();
			const outside =
				event.clientX < box.left ||
				event.clientX > box.right ||
				event.clientY < box.top ||
				event.clientY > box.bottom;
			pressedOnScrim = event.target === element && outside;
		};
		const tapped = (event: MouseEvent) => {
			if (pressedOnScrim && event.target === element && !held) element.close();
		};
		element.addEventListener('pointerdown', pressed);
		element.addEventListener('click', tapped);
		const stopFollowing = followVisualViewport(element, window);
		return () => {
			element.removeEventListener('pointerdown', pressed);
			element.removeEventListener('click', tapped);
			stopFollowing();
			// A sheet can go while it is open, as with the page it is on. In WebKit what came in the
			// place of that page takes no focus until the styles are worked out without the sheet,
			// which this has it do now (docs/design/reference/closing-a-dialog.md, Focus).
			document.body.getBoundingClientRect();
		};
	}

	/** Closes the sheet, also while it is held. */
	export function close(): void {
		dialog?.close();
	}

	function keepOpen(event: Event): void {
		if (held) event.preventDefault();
	}
</script>

<!-- Esc is stopped as a key, on the window since the focus may be on nothing: a
     browser lets the cancel event be stopped once or twice in a row, and then
     closes the dialog. -->
<svelte:window
	onkeydown={(event: KeyboardEvent) => {
		if (event.key === 'Escape') keepOpen(event);
	}}
/>

<dialog class="sheet" aria-labelledby={headingId} {@attach show} oncancel={keepOpen} {onclose}>
	<div class="content">
		<h2 id={headingId} class="type-title-large">{heading}</h2>
		{@render children(close)}
	</div>
</dialog>

<style>
	/* At the bottom of the part of the window on screen, the visual viewport (set
	   by followVisualViewport; the whole window without it), so the on-screen
	   keyboard does not cover it. As wide as the window up to Material's 640 px,
	   below a margin at the top that keeps the page behind in sight; what does not
	   fit scrolls inside it.
	   --sheet-room is how high it may be, and --sheet-tight a length that is 0
	   while it stands as described: min(x, var(--sheet-tight)) is what a part of
	   the sheet gives up where there is little height, below. */
	.sheet {
		--on-screen: var(--visible-height, 100dvh);
		--sheet-tight: 0px;
		--sheet-room: calc(var(--on-screen) - 4.5rem + min(4.5rem, var(--sheet-tight)));

		box-sizing: border-box;
		width: 100%;
		max-width: 40rem;
		max-height: var(--sheet-room);
		margin: auto auto var(--visible-bottom, 0);
		padding: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		border: none;
		border-radius: var(--m3-shape-extra-large) var(--m3-shape-extra-large) 0 0;
		background-color: var(--m3c-surface-container-low);
		color: var(--m3c-on-surface);
		animation: rise var(--m3-easing-spatial);
	}

	/* With little height left, as above a keyboard, a sheet someone types in fills
	   all of it: under 30rem the margin, the title, 1.5 matches, the list and the
	   buttons no longer fit together. The factor makes --sheet-tight, 0 from 30rem
	   on, larger than any length it is compared with as soon as it is less: a media
	   query cannot see the visual viewport. */
	.sheet:has(:global(:is(input, textarea))) {
		--sheet-tight: max(0px, (30rem - var(--on-screen)) * 999);
	}

	/* Clear of the phone's home bar, and taking no room for it on the on-screen
	   keyboard, which covers it (#296); clear of its status bar too where the sheet
	   reaches the top of the screen. */
	.content {
		box-sizing: border-box;
		min-height: min(var(--on-screen), var(--sheet-tight));
		display: flex;
		flex-direction: column;
		gap: calc(1rem - min(0.5rem, var(--sheet-tight)));
		padding: calc(
				1.5rem - min(0.75rem, var(--sheet-tight)) +
					min(env(safe-area-inset-top), var(--sheet-tight))
			)
			1.5rem calc(1.5rem + max(0px, env(safe-area-inset-bottom) - var(--visible-bottom, 0px)));
	}

	h2 {
		margin: 0;
	}

	/* The sheet rises from the bottom edge; the theme stills it under reduced motion. */
	@keyframes rise {
		from {
			transform: translateY(100%);
		}
	}
</style>
