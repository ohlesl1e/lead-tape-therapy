<script lang="ts">
	import type { HoopPlace } from './specs-calculator';
	import { placeName } from './wording';

	interface Props {
		label: string;
		/** Every place to choose from, from the tip down. */
		places: HoopPlace[];
		place: HoopPlace;
		onmove: (place: HoopPlace) => void;
	}

	let { label, places, place, onmove }: Props = $props();
	const id = $props.id();

	const heightOf = (place: HoopPlace) => ('midpoint' in place ? place.midpoint : place.hour);
	// The slider goes up towards the tip.
	const upwards = $derived(places.toReversed());
	const current = $derived(upwards.findIndex((other) => heightOf(other) === heightOf(place)));
	/** Where the slider is while it is being dragged, before anything is worked out for it. */
	let dragged: number | undefined = $state();
	const shown = $derived(placeName(upwards[dragged ?? current] ?? place));

	function move() {
		const chosen = dragged;
		dragged = undefined;
		if (chosen !== undefined && chosen !== current) onmove(upwards[chosen]);
	}
</script>

<div>
	<label for={id}>{label}</label>
	<!-- Not an output element, because screen readers already read the slider's value out. -->
	<p>{shown}</p>
	<input
		{id}
		type="range"
		autocomplete="off"
		min="0"
		max={upwards.length - 1}
		value={dragged ?? current}
		aria-valuetext={shown}
		oninput={(event) => (dragged = event.currentTarget.valueAsNumber)}
		onchange={move}
	/>
	<div class="ends" aria-hidden="true"><span>Lower</span><span>Higher</span></div>
</div>

<style>
	label {
		font-weight: 600;
	}
	p {
		margin: 0;
	}
	input {
		display: block;
		width: 100%;
		height: 2.75rem;
		margin: 0;
		accent-color: var(--accent);
		cursor: pointer;
	}
	.ends {
		display: flex;
		justify-content: space-between;
		color: var(--muted);
	}
</style>
