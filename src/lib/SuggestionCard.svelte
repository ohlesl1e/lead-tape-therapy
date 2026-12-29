<script lang="ts">
	import { tick } from 'svelte';
	import { STACK } from './assumptions';
	import type { Hour } from './hoop-geometry';
	import PlaceSlider from './PlaceSlider.svelte';
	import RacquetDiagram from './RacquetDiagram.svelte';
	import SpecsTable from './SpecsTable.svelte';
	import {
		pointWeight,
		stripsToCut,
		type CentredHoopSpot,
		type ChangeableSpecs,
		type BumperGuardSpot,
		type CutStrips,
		type HoopPlace,
		type InsideHoopSpot,
		type Racquet,
		type Spot,
		type Tape
	} from './specs-calculator';
	import { moveHoopSpot, type AllowedZones, type Suggestion } from './suggestion-finder';
	import { heightAboveClock, hoopPlaces, spansTip } from './tape-layout';
	import { CLOCK_LABELS, listMisses, spotInBrief, spotName, suggestionName } from './wording';

	interface Props {
		suggestion: Suggestion;
		racquet: Racquet;
		target: ChangeableSpecs;
		tape: Tape;
		allowed: AllowedZones;
	}

	let { suggestion, racquet, target, tape, allowed }: Props = $props();

	/** The suggestion as it is after the player moved a hoop spot, until they go back. */
	let moved: Suggestion | undefined = $state.raw();
	const shown = $derived(moved ?? suggestion);

	const id = $props.id();
	const name = $derived(suggestionName(shown.spots));
	const needsStringsOut = $derived(shown.spots.some(({ zone }) => zone === 'bumper-guard'));

	const spotWeights = $derived(
		shown.spots.map((spot) => ({ spot: spotName(spot), ...pointWeight(racquet, spot, tape) }))
	);

	const insideHoop = (spots: Spot[]) => spots.filter((spot) => spot.zone === 'inside-hoop');
	/** The hour of each spot that can move, in the same order however far they move. */
	let hours: Hour[] = $derived(insideHoop(suggestion.spots).map(({ hour }) => hour));
	const movable = $derived(
		hours.flatMap((hour) => insideHoop(shown.spots).find((spot) => spot.hour === hour) ?? [])
	);
	let sliders: HTMLDivElement | undefined = $state();

	/** Hours that a spot can't move to, because other tape is there. */
	const takenBeside = (moving: InsideHoopSpot) =>
		shown.spots.flatMap((spot) => ('hour' in spot && spot !== moving ? spot.hour : []));

	function move(index: number, place: HoopPlace) {
		moved = moveHoopSpot(racquet, target, tape, shown, movable[index], place, allowed);
		hours = hours.with(index, place.hour);
	}

	/** Moves the focus on, because the button that had it is gone. */
	async function goBack() {
		moved = undefined;
		hours = insideHoop(suggestion.spots).map(({ hour }) => hour);
		await tick();
		sliders?.querySelector('input')?.focus();
	}

	const cutting = ({ count, length }: CutStrips) =>
		count === 1 ? `1 strip, ${length} cm long` : `${count} strips, each ${length} cm long`;

	/** Says so when a pair is far enough from its clock position to see. */
	const offClock = (spot: InsideHoopSpot) => {
		const above = heightAboveClock(racquet, spot);
		if (Math.abs(above) < 1) return '';
		return `, slightly ${above > 0 ? 'above' : 'below'} ${CLOCK_LABELS[spot.hour]}`;
	};

	const layerName = (index: number) =>
		index === 0 ? 'Layer 1, against the frame' : `Layer ${index + 1}`;
</script>

{#snippet insideHoopTape(spot: InsideHoopSpot, layers: CutStrips[])}
	{#if layers.length === 1}
		<p>
			Cut {cutting(layers[0])}.
			Use both rows, one on each side of the strings. Stick one strip in each row
			{@render position(spot)}
		</p>
	{:else}
		<p>
			Make {layers[0].count} identical stacks, so that both rows, one on each side of the strings, get
			the same. For the stacks, cut:
		</p>
		<ul class="layers">
			{#each layers as layer, i (i)}
				<li>{layerName(i)}: {cutting(layer)}, 1 for each stack</li>
			{/each}
		</ul>
		<p>
			Stick one stack in each row {@render position(spot)}
			{@render stacking()}
		</p>
	{/if}
{/snippet}

{#snippet bumperGuardTape(spot: BumperGuardSpot, layers: CutStrips[])}
	{#if layers.length === 1}
		<p>
			Cut {cutting(layers[0])}. Stick it on the outside of the hoop, {@render centred(spot)}
		</p>
	{:else}
		<p>Make 1 stack. For the stack, cut:</p>
		<ul class="layers">
			{#each layers as layer, i (i)}
				<li>{layerName(i)}: {cutting(layer)}</li>
			{/each}
		</ul>
		<p>
			Stick the stack on the outside of the hoop, {@render centred(spot)}
			{@render stacking()}
		</p>
	{/if}
{/snippet}

{#snippet stacking()}
	Start with the longest strip, and line up the midpoints of all the layers, so that each ends
	{STACK.step / 2} cm short of the one below at both ends.
{/snippet}

{#snippet position(spot: InsideHoopSpot)}
	{#if 'midpoint' in spot}
		on both the left and right of the hoop, with every midpoint {spot.midpoint.toFixed(1)} cm above the butt{offClock(spot)}.
	{:else}
		{@render centred(spot)}
	{/if}
{/snippet}

{#snippet centred(spot: CentredHoopSpot | BumperGuardSpot)}
	centred on {spot.hour} o'clock{#if spansTip(racquet, spot)}, so that it runs from 10 to 2 o'clock
		across the tip{/if}.
{/snippet}

<article aria-labelledby={id}>
	<details class="card">
		<summary>
			<div>
				<h3 {id}>{name}</h3>
				<p>
					{#if shown.misses.length === 0}
						<strong class="match">Match</strong>
					{:else}
						<strong class="miss">Near miss</strong> on {listMisses(shown.misses)}
					{/if}
					{#if needsStringsOut}· needs the strings out{/if}
					{#if moved}· moved by you{/if}
				</p>
				<ul class="brief">
					{#each shown.spots as spot (spotName(spot))}
						<li>{spotInBrief(spot)}</li>
					{/each}
				</ul>
				<p class="specs">
					{shown.specs.weight.toFixed(1)} g · {shown.specs.balance.toFixed(2)} cm ·
					{shown.specs.swingweight.toFixed(1)} kg·cm²
				</p>
			</div>
		</summary>
		<div class="body">
		<div class="columns">
		<div class="words">
		{#if needsStringsOut}
			<p>
				<strong>Needs the strings out.</strong> Save this for a restring, and tape under the bumper guard
				before stringing.
			</p>
		{/if}
		{#if shown.misses.length === 0}
			<p>This matches your target.</p>
		{:else}
			<p><strong class="miss">Near miss.</strong> This misses on {listMisses(shown.misses)}.</p>
		{/if}

		<ul>
			{#each shown.spots as spot (spotName(spot))}
				<li>
					<h4>{spotName(spot)}</h4>
					{#if spot.zone === 'handle'}
						<p>
							Cut {cutting(stripsToCut(spot)[0])}. Stick them lengthwise, {spot.stripCount / 2} on each
							side, with every midpoint {spot.midpoint.toFixed(1)} cm above the butt.
						</p>
					{:else if spot.zone === 'butt-cap'}
						<p>
							Set lead in silicone inside the butt cap. The finished fill should weigh {spot.weight} g,
							lead and silicone together.
						</p>
					{:else if spot.zone === 'bumper-guard'}
						{@render bumperGuardTape(spot, stripsToCut(spot))}
					{:else}
						{@render insideHoopTape(spot, stripsToCut(spot))}
					{/if}
				</li>
			{/each}
		</ul>

		{#if movable.length > 0}
			<div class="move" role="group" aria-labelledby="{id}-move" bind:this={sliders}>
				<h4 id="{id}-move">Move {movable.length === 1 ? 'the hoop spot' : 'a hoop spot'}</h4>
				<p>
					Everything else is worked out again around it. Both sides of a pair move together.
					{#if movable.length > 1}
						Other hoop spots stay near their clock positions, but may shift to make room.
					{/if}
				</p>
				{#each movable as spot, i (i)}
					<PlaceSlider
						label={movable.length === 1 ? 'Position' : `Position of hoop spot ${i + 1}`}
						places={hoopPlaces(racquet, takenBeside(spot))}
						place={spot}
						onmove={(place) => move(i, place)}
					/>
				{/each}
				<p role="status">
					{#if moved && moved.misses.length === 0}
						Worked out again. This matches your target with tape there.
					{:else if moved}
						<strong class="miss">Your target can't be matched with tape there.</strong> This is the
						closest result. It misses on {listMisses(moved.misses)}.
					{/if}
				</p>
				{#if moved}
					<button type="button" onclick={goBack}>Go back to the original suggestion</button>
				{/if}
			</div>
		{/if}
		{#if needsStringsOut}
			<p>
				Tape under the bumper guard has to be centred on 12 o'clock to stay under it, so it can't be
				moved.
			</p>
		{/if}

		</div>

		<div class="drawing">
			<RacquetDiagram frame={racquet} spots={shown.spots} />
		</div>

		<div class="numbers">
		<SpecsTable
			caption="Specs with this suggestion"
			{target}
			result={shown.specs}
			misses={shown.misses}
		/>

		<details class="weights">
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
		</div>
		</div>
		</div>
	</details>
</article>

<style>
	article {
		border: 1px solid var(--line);
		border-radius: 0.5rem;
		background: var(--surface);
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
	.layers {
		gap: 0.25rem;
		margin: 0.25rem 0;
		padding-left: 1.25rem;
		list-style: disc;
	}
	.layers li {
		padding: 0;
		border: 0;
	}
	.miss {
		color: var(--error);
	}
	.card > summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 1rem;
		cursor: pointer;
		list-style: none;
	}
	.card > summary::-webkit-details-marker {
		display: none;
	}
	.card > summary::after {
		content: '';
		flex: none;
		width: 0.625rem;
		height: 0.625rem;
		margin-right: 0.25rem;
		border: solid var(--muted);
		border-width: 0 2px 2px 0;
		transform: rotate(45deg);
	}
	.card[open] > summary::after {
		transform: rotate(225deg);
	}
	.body {
		padding: 0 1rem 1rem;
		container-type: inline-size;
	}
	.drawing {
		margin: 1rem 0;
	}
	/* With room for it, the drawing goes beside the rest and stays in view while a spot is moved. */
	@container (min-width: 34rem) {
		.columns {
			display: grid;
			grid-template: 'words drawing' auto 'numbers drawing' 1fr / 1fr 15rem;
			column-gap: 1.5rem;
		}
		.words {
			grid-area: words;
		}
		.numbers {
			grid-area: numbers;
			margin-top: 1rem;
		}
		.drawing {
			grid-area: drawing;
			position: sticky;
			top: 1rem;
			align-self: start;
			margin: 0;
		}
	}
	.brief {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1rem;
		margin: 0.25rem 0;
	}
	.brief li {
		padding: 0;
		border: 0;
	}
	.specs {
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.move {
		display: grid;
		gap: 0.75rem;
		margin: 1rem 0;
	}
	button {
		width: 100%;
		min-height: 2.75rem;
		border: 1px solid var(--control);
		border-radius: 0.375rem;
		background: var(--surface);
		color: var(--text);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.match {
		color: var(--accent);
	}
	.weights {
		margin-top: 0.5rem;
	}
	.weights summary {
		min-height: 2.75rem;
		padding: 0.625rem 0;
		cursor: pointer;
		font-weight: 600;
	}
	/* The narrowest phones need the full width for the tables. */
	@media (max-width: 23rem) {
		.card > summary {
			padding: 1rem 0;
		}
		.body {
			padding: 0;
		}
		article {
			border-width: 1px 0 0;
			border-radius: 0;
			background: none;
		}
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
