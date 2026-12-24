<script lang="ts">
	import type { ChangeableSpecs, Spot } from './specs-calculator';
	import type { Outcome, SpecName } from './suggestion-finder';

	interface Props {
		outcome: Outcome;
		current: ChangeableSpecs;
		target: ChangeableSpecs;
	}

	let { outcome, current, target }: Props = $props();

	const rows: { name: SpecName; label: string; decimals: number }[] = [
		{ name: 'weight', label: 'Weight (g)', decimals: 1 },
		{ name: 'balance', label: 'Balance (cm)', decimals: 2 },
		{ name: 'swingweight', label: 'Swingweight (kg·cm²)', decimals: 1 }
	];
	const resulting = $derived(outcome.kind === 'suggestion' ? outcome.specs : current);
	const misses = $derived('misses' in outcome ? outcome.misses : []);
	const missList = $derived(new Intl.ListFormat('en').format(misses));

	function difference(name: SpecName, decimals: number): string {
		const text = (resulting[name] - target[name]).toFixed(decimals);
		if (Number(text) === 0) return (0).toFixed(decimals);
		return text.startsWith('-') ? text.replace('-', '−') : `+${text}`;
	}

	function cutting({ stripCount, stripLength }: Spot): string {
		return stripCount === 1
			? `Cut 1 strip, ${stripLength} cm long.`
			: `Cut ${stripCount} strips, each ${stripLength} cm long.`;
	}
</script>

{#if outcome.kind === 'target-lighter'}
	<p>
		Your target weight is lighter than the racquet is now. Tape can only add weight, so there is
		nothing to suggest.
	</p>
{:else}
	{#if outcome.kind === 'already-matches'}
		<p>Your racquet already matches your target closely enough. No tape is needed.</p>
	{:else if outcome.kind === 'tape-cannot-help'}
		<p>
			A tip strip and handle strips can't bring this racquet any closer to your target. Without
			tape, it misses on {missList}.
		</p>
	{:else}
		{#if misses.length === 0}
			<p>This matches your target.</p>
		{:else}
			<p>
				<strong>Near miss.</strong> A tip strip and handle strips can't match this target. This is the
				closest they get, and it misses on {missList}.
			</p>
		{/if}
		<p>Use 1/4 inch wide lead tape. Fold each strip in half to find its midpoint.</p>
		<ul>
			{#each outcome.spots as spot (spot.zone)}
				<li>
					{#if spot.zone === 'inside-hoop'}
						<h3>Inside of the hoop, at the tip</h3>
						<p>{cutting(spot)} Stick it centred on 12 o'clock.</p>
					{:else if spot.zone === 'handle'}
						<h3>Handle, under the grip</h3>
						<p>
							{cutting(spot)} Stick them lengthwise, {spot.stripCount / 2} on each side, with every
							midpoint {spot.midpoint.toFixed(1)} cm above the butt.
						</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}

	<table>
		<caption>
			{outcome.kind === 'suggestion' ? 'Specs with this tape' : 'Specs without tape'}
		</caption>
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
					<td>{resulting[name].toFixed(decimals)}</td>
					<td>
						{difference(name, decimals)}
						{#if misses.includes(name)}<strong class="miss">miss</strong>{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/if}

<style>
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
	h3,
	li p {
		margin: 0;
	}
	h3 {
		font-size: 1rem;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	caption {
		padding-bottom: 0.25rem;
		text-align: left;
		font-weight: 600;
	}
	th,
	td {
		padding: 0.5rem 0.1875rem;
		border-bottom: 1px solid var(--line);
		text-align: right;
		vertical-align: top;
	}
	th:first-child {
		padding-left: 0;
		text-align: left;
	}
	th:last-child,
	td:last-child {
		padding-right: 0;
	}
	th {
		font-weight: 500;
	}
	.miss {
		color: var(--error);
	}
</style>
