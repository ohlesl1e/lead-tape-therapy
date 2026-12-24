<script lang="ts">
	import type { FieldErrors, FieldName } from './entries';

	interface Props {
		name: FieldName;
		label: string;
		unit: string;
		errors: FieldErrors;
	}

	let { name, label, unit, errors }: Props = $props();
	const error = $derived(errors[name]);
</script>

<div class="field">
	<label for={name}>{label} <span class="unit">({unit})</span></label>
	<input
		id={name}
		{name}
		type="text"
		inputmode="decimal"
		autocomplete="off"
		aria-required="true"
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={error ? `${name}-error` : undefined}
	/>
	{#if error}<p class="error" id="{name}-error">{error}</p>{/if}
</div>

<style>
	.field {
		display: grid;
		gap: 0.25rem;
		align-content: start;
	}
	.unit {
		color: var(--muted);
	}
	input {
		width: 100%;
		min-height: 2.75rem;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--control);
		border-radius: 0.375rem;
		background: var(--surface);
		color: inherit;
		font: inherit;
	}
	input[aria-invalid] {
		border-color: var(--error);
	}
	.error {
		margin: 0;
		color: var(--error);
	}
</style>
