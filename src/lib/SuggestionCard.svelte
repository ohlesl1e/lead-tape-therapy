<script lang="ts">
	import SpecsTable from './SpecsTable.svelte';
	import {
		pointWeight,
		type ChangeableSpecs,
		type Racquet,
		type Spot,
		type Tape
	} from './specs-calculator';
	import type { Suggestion } from './suggestion-finder';
	import { listMisses, spotName, suggestionName } from './wording';

	interface Props {
		suggestion: Suggestion;
		racquet: Racquet;
		target: ChangeableSpecs;
		tape: Tape;
	}

	let { suggestion, racquet, target, tape }: Props = $props();

	const id = $props.id();
	const name = $derived(suggestionName(suggestion.spots));

	const spotWeights = $derived(
		suggestion.spots.map((spot) => ({ spot: spotName(spot), ...pointWeight(racquet, spot, tape) }))
	);

	function cutting({ stripCount, stripLength }: Spot): string {
		return stripCount === 1
			? `Cut 1 strip, ${stripLength} cm long.`
			: `Cut ${stripCount} strips, each ${stripLength} cm long.`;
	}
</script>

<article aria-labelledby={id}>
	<h3 {id}>{name}</h3>
	{#if suggestion.misses.length === 0}
		<p>This matches your target.</p>
	{:else}
		<p><strong class="miss">Near miss.</strong> This misses on {listMisses(suggestion.misses)}.</p>
	{/if}

	<ul>
		{#each suggestion.spots as spot (spot.zone)}
			<li>
				<h4>{spotName(spot)}</h4>
				<p>
					{cutting(spot)}
					{#if spot.zone === 'handle'}
						Stick them lengthwise, {spot.stripCount / 2} on each side, with every midpoint
						{spot.midpoint.toFixed(1)} cm above the butt.
					{:else if 'midpoint' in spot}
						Stick one on each side of the hoop, with each midpoint {spot.midpoint.toFixed(1)} cm above
						the butt.
					{:else}
						Stick it centred on {spot.hour} o'clock.
					{/if}
				</p>
			</li>
		{/each}
	</ul>

	<SpecsTable
		caption="Specs with this tape"
		{target}
		result={suggestion.specs}
		misses={suggestion.misses}
	/>

	<details>
		<summary>Details<span class="visually-hidden"> for {name}</span></summary>
		<table>
			<caption>Each spot as a point weight</caption>
			<thead>
				<tr>
					<th scope="col">Spot</th>
					<th scope="col">Total weight (g)</th>
					<th scope="col">Centre of mass (cm above the butt)</th>
				</tr>
			</thead>
			<tbody>
				{#each spotWeights as { spot, weight, centreOfMass } (spot)}
					<tr>
						<th scope="row">{spot}</th>
						<td>{weight.toFixed(1)}</td>
						<td>{centreOfMass.toFixed(1)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</details>
</article>

<style>
	article {
		padding: 1rem;
		border: 1px solid var(--line);
		border-radius: 0.5rem;
		background: var(--surface);
	}
	/* The narrowest phones need the full width for the tables. */
	@media (max-width: 23rem) {
		article {
			padding: 1rem 0 0;
			border-width: 1px 0 0;
			border-radius: 0;
			background: none;
		}
	}
	h3,
	h4,
	p {
		margin: 0;
	}
	h3 {
		font-size: 1.125rem;
	}
	h4 {
		font-size: 1rem;
	}
	ul {
		display: grid;
		gap: 1rem;
		margin: 1rem 0;
		padding: 0;
		list-style: none;
	}
	li {
		padding-left: 0.875rem;
		border-left: 0.25rem solid var(--accent);
	}
	.miss {
		color: var(--error);
	}
	details {
		margin-top: 0.5rem;
	}
	summary {
		min-height: 2.75rem;
		padding: 0.625rem 0;
		cursor: pointer;
		font-weight: 600;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
