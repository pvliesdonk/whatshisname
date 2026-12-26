<!--
SPDX-FileCopyrightText: 2026 Peter van Liesdonk
SPDX-License-Identifier: MIT
-->
<script lang="ts">
	// The screens on the sample campaign, at #/sample, for trying them on the
	// group's phones before the API serves campaigns (docs/design/look.md, Main
	// screen). Nothing links here; it goes when Capture at the table (#3)
	// gives the screens real data.
	//
	// An entity's panel is at #/sample/<its id>, over the main screen on a
	// phone and beside its list from 840 px; a row links there. Both addresses
	// are this one page, so the main screen stays as it was left while the
	// panel covers it (docs/design/reference/sveltekit-hash-navigation.md).
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { Entity } from '#lib/api/client.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { sampleCampaign } from '#lib/sample/campaign.ts';
	import EntityPanel from '#lib/view/EntityPanel.svelte';
	import MainAndPanel from '#lib/view/MainAndPanel.svelte';
	import MainScreen from '#lib/view/MainScreen.svelte';
	import { dateOn } from '#lib/view/dates.ts';
	import NewEntitySheet from '#lib/view/NewEntitySheet.svelte';
	import SessionSheet from '#lib/view/SessionSheet.svelte';
	import TopBar from '#lib/view/TopBar.svelte';

	// The list in view when ＋ was tapped, while the sheet is open.
	let adding: string | undefined = $state();

	// The latest session, which the top bar names: the last, as the server orders them.
	const latest = sampleCampaign.sessions.at(-1);
	let sessionOpen = $state(false);
	let sessionSheet: { close: () => void } | undefined = $state();

	// This phone's answer: the session its new entries go into, chosen by the
	// question a while after the latest session started or by a start from the
	// session sheet, which both give the next session. It lasts as long as the page;
	// the front page keeps its own on the phone (src/lib/session-choice.svelte.ts).
	let answer: number | undefined = $state();
	const entryTo = $derived(answer ?? sampleCampaign.entrySession);
	const asks = $derived(
		sampleCampaign.askSession !== undefined && answer === undefined && latest
			? { latest, next: sampleCampaign.nextSession }
			: undefined
	);

	// What Edit, the choice under More and Correct do on the sample, which shows them so that the
	// quality floor measures them.
	function notYet(): void {
		// Nothing: the sample saves nothing and opens nothing.
	}

	// The main screen, for giving a row focus again.
	let mainScreen: { focusRow: (entity: string) => void } | undefined = $state();
</script>

<MainAndPanel
	lists={sampleCampaign.lists}
	entities={sampleCampaign.entities}
	opened={page.params.entity}
	home={resolve('/sample/[[entity]]', {})}
	onleft={(entity: string) => mainScreen?.focusRow(entity)}
>
	{#snippet top()}
		<TopBar
			title={sampleCampaign.name}
			session={latest && {
				number: latest.number,
				onopen: () => {
					sessionOpen = true;
				}
			}}
		/>
	{/snippet}

	{#snippet main(shown: Entity | undefined)}
		<main>
			<p class="notice type-body-medium">{m.sample_notice()}</p>
			<MainScreen
				bind:this={mainScreen}
				lists={sampleCampaign.lists}
				entities={sampleCampaign.entities}
				href={(entity: string) => resolve('/sample/[[entity]]', { entity })}
				current={shown?.id}
				onadd={(list: string) => {
					adding = list;
				}}
			/>
		</main>
	{/snippet}

	{#snippet panel(
		{ entity, listName }: { entity: Entity; listName: string },
		beside: boolean,
		onback: () => void
	)}
		<EntityPanel
			{entity}
			entries={sampleCampaign.journals[entity.id] ?? []}
			href={(mentioned: string) => resolve('/sample/[[entity]]', { entity: mentioned })}
			{listName}
			session={entryTo}
			{asks}
			onanswer={(session: number) => {
				answer = session;
			}}
			onedit={notYet}
			onmove={notYet}
			oncorrect={notYet}
			{beside}
			{onback}
		/>
	{/snippet}
</MainAndPanel>

{#if sessionOpen && latest}
	<SessionSheet
		bind:this={sessionSheet}
		session={latest}
		next={sampleCampaign.nextSession}
		today={dateOn(new Date())}
		takesEntries={entryTo === latest.number}
		onstart={() => {
			answer = sampleCampaign.nextSession;
			sessionSheet?.close();
		}}
		onclose={() => {
			sessionOpen = false;
		}}
	/>
{/if}

{#if adding !== undefined}
	<NewEntitySheet
		lists={sampleCampaign.lists}
		list={adding}
		session={entryTo}
		{asks}
		onanswer={(session: number) => {
			answer = session;
		}}
		onclose={() => {
			adding = undefined;
		}}
	/>
{/if}

<style>
	main {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}

	.notice {
		margin: 0;
		padding: 0.5rem 1rem;
		color: var(--m3c-on-surface-variant);
	}
</style>
