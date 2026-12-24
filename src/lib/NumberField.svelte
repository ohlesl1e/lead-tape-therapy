<script lang="ts">
	import { FIELDS, type Entry, type FieldErrors, type FieldName } from './entries';
	import { unitName, type Units } from './units';

	interface Props {
		name: FieldName;
		label: string;
		units: Units;
		entry: Entry;
		errors: FieldErrors;
	}

	let { name, label, units, entry = $bindable(), errors }: Props = $props();
	const error = $derived(errors[name]);
	const unit = $derived(units[FIELDS[name].kind]);
</script>

<div class="field">
	<label for={name}>
		{label} <span class="unit">({unit === 'in' ? unitName(unit) : unit})</span>
	</label>
	<div class="entry">
		<input
			id={name}
			{name}
			type="text"
			inputmode="decimal"
			autocomplete="off"
			aria-required="true"
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={error ? `${name}-error` : undefined}
			bind:value={entry.text}
		/>
		{#if unit === 'points'}
			<select aria-label="{label} direction" autocomplete="off" bind:value={entry.direction}>
				<option value="light">head light</option>
				<option value="heavy">head heavy</option>
			</select>
		{/if}
	</div>
	{#if error}<p class="error" id="{name}-error">{error}</p>{/if}
</div>

<style>
	.unit {
		color: var(--muted);
	}
	.entry {
		display: flex;
		/* The direction goes below the number where they don't both fit. */
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	input {
		flex: 1 1 6rem;
		width: 6rem;
	}
	.entry select {
		flex: 1 0 auto;
		width: auto;
	}
</style>
