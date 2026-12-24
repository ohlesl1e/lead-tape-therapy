<script lang="ts">
	import type { ChangeableSpecs } from './specs-calculator';
	import type { SpecName } from './suggestion-finder';

	interface Props {
		caption: string;
		target: ChangeableSpecs;
		result: ChangeableSpecs;
		misses: SpecName[];
	}

	let { caption, target, result, misses }: Props = $props();

	const rows: { name: SpecName; label: string; decimals: number }[] = [
		{ name: 'weight', label: 'Weight (g)', decimals: 1 },
		{ name: 'balance', label: 'Balance (cm)', decimals: 2 },
		{ name: 'swingweight', label: 'Swingweight (kg·cm²)', decimals: 1 }
	];

	function difference(name: SpecName, decimals: number): string {
		const text = (result[name] - target[name]).toFixed(decimals);
		if (Number(text) === 0) return (0).toFixed(decimals);
		return text.startsWith('-') ? text.replace('-', '−') : `+${text}`;
	}
</script>

<table>
	<caption>{caption}</caption>
	<thead>
		<tr>
			<th scope="col">Spec</th>
			<th scope="col">Target</th>
			<th scope="col">Result</th>
			<th scope="col">Difference</th>
		</tr>
	</thead>
	<tbody>
		{#each rows as { name, label, decimals } (name)}
			<tr>
				<th scope="row">{label}</th>
				<td>{target[name].toFixed(decimals)}</td>
				<td>{result[name].toFixed(decimals)}</td>
				<td>
					{difference(name, decimals)}
					{#if misses.includes(name)}<strong class="miss">miss</strong>{/if}
				</td>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	.miss {
		color: var(--error);
	}
</style>
