<script lang="ts">
	import type { ChangeableSpecs, Racquet, Tape } from './specs-calculator';
	import SpecsTable from './SpecsTable.svelte';
	import SuggestionCard from './SuggestionCard.svelte';
	import { listMisses } from './wording';
	import { tick } from 'svelte';
	import { FIRST_SUGGESTIONS, type AllowedZones, type Outcome } from './suggestion-finder';

	interface Props {
		outcome: Outcome;
		racquet: Racquet;
		target: ChangeableSpecs;
		tape: Tape;
		allowed: AllowedZones;
	}

	let { outcome, racquet, target, tape, allowed }: Props = $props();

	const suggestions = $derived(outcome.kind === 'suggestions' ? outcome.suggestions : []);
	let showAll = $state(false);
	const shown = $derived(showAll ? suggestions : suggestions.slice(0, FIRST_SUGGESTIONS));
	let list: HTMLOListElement | undefined = $state();

	/** Moves on to the first new card, because the button that had the focus is gone. */
	async function showMore() {
		showAll = true;
		await tick();
		list?.children[FIRST_SUGGESTIONS]?.querySelector('summary')?.focus();
	}

	const reach = $derived('reach' in outcome ? outcome.reach : undefined);
	const needsStrips = $derived(
		outcome.kind === 'suggestions' &&
			outcome.suggestions.some(({ spots }) => spots.some(({ zone }) => zone !== 'butt-cap'))
	);
</script>

{#snippet reason()}
	{#if reach}
		<p>
			{#if reach.kind === 'beyond-this-layout'}
				<strong>This version can't build it.</strong> Up to three spots, on the hoop{allowed.buttCap
					? ', on the handle and in the butt cap'
					: ' and on the handle'}, don't add enough weight for this target, or can't put it in the
				right places.
				{#if !allowed.buttCap}
					The butt cap is switched off. Switching it on may help.
				{/if}
			{:else}
				<strong>No tape can reach this target.</strong>
				{#if reach.kind === 'too-little-swingweight'}
					At {target.weight.toFixed(1)} g and {target.balance.toFixed(2)} cm, swingweight would be at least
					{reach.least.toFixed(1)}, wherever the tape went.
				{:else if reach.kind === 'too-much-swingweight'}
					At {target.weight.toFixed(1)} g and {target.balance.toFixed(2)} cm, swingweight would be at most
					{reach.most.toFixed(1)}, wherever the tape went.
				{:else}
					The weight you want to add can't move the balance that far, wherever the tape went.
				{/if}
				Check that all the current and target specs were measured the same way, such as with both
				racquets strung or both unstrung.
			{/if}
		</p>
	{/if}
{/snippet}

{#if outcome.kind === 'target-lighter'}
	<p>
		Your target weight is lighter than the racquet is now. Tape can only add weight, so there is
		nothing to suggest.
	</p>
{:else if outcome.kind === 'suggestions'}
	{#if reach}
		<p>
			None of these match your target. They are the closest for different combinations of hoop positions. Those with tape at 4 and 8 or 6 o'clock come last.
		</p>
		{@render reason()}
	{:else}
		<p>
			These are the best for different combinations of hoop positions. Matches come first,
			then those without tape at 4 and 8 or 6 o'clock, then the simplest.
		</p>
	{/if}
	<p>
		Open one for instructions.
		{#if needsStrips}
			Use 1/4 inch wide lead tape, and fold each strip in half to find its midpoint.
		{/if}
	</p>
	<ol bind:this={list}>
		{#each shown as suggestion, i (i)}
			<li><SuggestionCard {suggestion} {racquet} {target} {tape} {allowed} /></li>
		{/each}
	</ol>
	{#if shown.length < suggestions.length}
		<button type="button" onclick={showMore}>Show {suggestions.length - shown.length} more</button>
	{/if}
{:else}
	{#if outcome.kind === 'already-matches'}
		<p>Your racquet already matches your target closely enough. No tape is needed.</p>
	{:else}
		<p>
			None of the places this version uses can bring this racquet any closer to your target. As it is now, it misses on {listMisses(outcome.misses)}.
		</p>
		{@render reason()}
	{/if}
	<SpecsTable
		caption="Specs without tape"
		{target}
		result={racquet.specs}
		misses={outcome.kind === 'tape-cannot-help' ? outcome.misses : []}
	/>
{/if}

<style>
	ol {
		display: grid;
		gap: 0.75rem;
		margin: 1rem 0 0;
		padding: 0;
		list-style: none;
	}
	button {
		width: 100%;
		min-height: 3rem;
		margin-top: 0.75rem;
		border: 1px solid var(--control);
		border-radius: 0.375rem;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
</style>
