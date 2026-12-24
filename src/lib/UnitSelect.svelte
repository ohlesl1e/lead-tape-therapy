<script lang="ts" generics="K extends Kind">
	import { unitName, unitsOf, type Kind, type Units } from './units';

	interface Props {
		kind: K;
		label: string;
		unit: Units[K];
		error?: string;
		/** May leave the unit as it is. */
		onchoose: (unit: Units[K]) => void;
	}

	let { kind, label, unit, error, onchoose }: Props = $props();
	const id = $derived(`${kind}Unit`);

	function choose(event: Event & { currentTarget: HTMLSelectElement }) {
		const select = event.currentTarget;
		onchoose(select.value as Units[K]);
		// Go back to the unit in use if the choice was turned down.
		select.value = unit;
	}
</script>

<div class="field">
	<label for={id}>{label}</label>
	<!-- Another unit doesn't change what was entered, so the form shouldn't hear of an edit. -->
	<select
		{id}
		autocomplete="off"
		value={unit}
		aria-describedby={error ? `${id}-error` : undefined}
		oninput={(event) => event.stopPropagation()}
		onchange={choose}
	>
		{#each unitsOf(kind) as option (option)}
			<option value={option}>{unitName(option)}</option>
		{/each}
	</select>
	{#if error}<p class="error" id="{id}-error" role="alert">{error}</p>{/if}
</div>
