<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { PRESET_TAPE_WEIGHT_PER_CM } from '#lib/assumptions.ts';
	import { readEntries, type FieldErrors } from '#lib/entries.ts';
	import NumberField from '#lib/NumberField.svelte';
	import OutcomeReport from '#lib/OutcomeReport.svelte';
	import type { ChangeableSpecs, Racquet, Tape } from '#lib/specs-calculator.ts';
	import { findSuggestions, type AllowedZones, type Outcome } from '#lib/suggestion-finder.ts';

	const tape: Tape = { weightPerCm: PRESET_TAPE_WEIGHT_PER_CM };

	let ready = $state(false);
	let searching = $state(false);
	/** Whether the entries have changed since the report. */
	let outdated = $state(false);
	let errors: FieldErrors = $state({});
	let report:
		| { outcome: Outcome; racquet: Racquet; target: ChangeableSpecs; allowed: AllowedZones }
		| undefined = $state.raw();
	let reportHeading: HTMLHeadingElement | undefined = $state();

	// Until the page's script is running, submitting would only reload the page.
	onMount(() => {
		ready = true;
	});

	async function suggest(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
		event.preventDefault();
		const form = event.currentTarget;
		const data = new FormData(form);
		const entries = readEntries((name) => String(data.get(name) ?? ''));
		if ('errors' in entries) {
			errors = entries.errors;
			report = undefined;
			await tick();
			form.querySelector<HTMLInputElement>('[aria-invalid]')?.focus();
			return;
		}
		if (searching) return;
		const { racquet, target } = entries;
		errors = {};
		// A search can block the page for a second or two, so let it show that first.
		report = undefined;
		searching = true;
		await tick();
		await new Promise((resolve) => setTimeout(resolve, 20));
		const allowed = { buttCap: data.has('buttCap') };
		report = { outcome: findSuggestions(racquet, target, tape, allowed), racquet, target, allowed };
		searching = false;
		outdated = false;
		await tick();
		reportHeading?.focus();
	}
</script>

<svelte:head>
	<title>Lead Tape Therapy</title>
	<meta
		name="description"
		content="Work out which strips of lead tape take a tennis racquet from its current specs to its target specs."
	/>
</svelte:head>

<main>
	<h1>Lead Tape Therapy</h1>
	<p>
		Enter your racquet's current specs and your target specs. You'll get up to ten ways to reach
		them with 1/4 inch lead tape: strips to cut, and where to stick them, or a fill for the butt cap. To match two racquets, use
		the second one's specs as the target specs.
	</p>

	<!-- The report stays while the player edits, but says that it is for the earlier entries. -->
	<form novalidate onsubmit={suggest} oninput={() => (outdated = true)}>
		<fieldset>
			<legend>Racquet</legend>
			<p>Measure the hoop from outside edge to outside edge.</p>
			<div class="fields">
				<NumberField name="length" label="Racquet length" unit="cm" {errors} />
				<NumberField name="hoopLength" label="Hoop length" unit="cm" {errors} />
				<NumberField name="hoopWidth" label="Hoop width" unit="cm" {errors} />
			</div>
		</fieldset>
		<fieldset>
			<legend>Current specs</legend>
			<p>Measure balance from the butt.</p>
			<div class="fields">
				<NumberField name="currentWeight" label="Weight" unit="g" {errors} />
				<NumberField name="currentBalance" label="Balance" unit="cm" {errors} />
				<NumberField name="currentSwingweight" label="Swingweight" unit="kg·cm²" {errors} />
			</div>
		</fieldset>
		<fieldset>
			<legend>Target specs</legend>
			<div class="fields">
				<NumberField name="targetWeight" label="Weight" unit="g" {errors} />
				<NumberField name="targetBalance" label="Balance" unit="cm" {errors} />
				<NumberField name="targetSwingweight" label="Swingweight" unit="kg·cm²" {errors} />
			</div>
		</fieldset>
		<fieldset>
			<legend>Butt cap</legend>
			<p id="butt-cap-hint">
				Suggestions can include lead set in silicone inside the butt cap. Switch this off if you can't
				or don't want to fill it.
			</p>
			<label class="checkbox">
				<input type="checkbox" name="buttCap" checked aria-describedby="butt-cap-hint" />
				Use the butt cap
			</label>
		</fieldset>
		<button disabled={!ready}>Suggest tape</button>
	</form>
	<p role="status">{searching ? 'Working out suggestions…' : ''}</p>

	{#if report}
		<section aria-labelledby="report-heading">
			<h2 id="report-heading" tabindex="-1" bind:this={reportHeading}>
				{report.outcome.kind === 'suggestions' ? 'Suggestions' : 'No tape to suggest'}
			</h2>
			<p role="status" class="outdated">
				{#if outdated}
					You've changed your entries. These results are for the earlier ones until you select
					"Suggest tape" again.
				{/if}
			</p>
			{#key report}
				<OutcomeReport {...report} {tape} />
			{/key}
		</section>
	{/if}
</main>

<style>
	:global(:root) {
		color-scheme: light dark;
		--background: light-dark(#f7f8f6, #151816);
		--surface: light-dark(#ffffff, #1f2421);
		--text: light-dark(#1b211d, #e8ece9);
		--muted: light-dark(#55605a, #a5b0a9);
		--line: light-dark(#d5dad6, #39413c);
		--control: light-dark(#77827b, #7f8a83);
		--accent: light-dark(#1f6b45, #7fcfa3);
		--on-accent: light-dark(#ffffff, #10271b);
		--error: light-dark(#ad2718, #ff9c8c);
	}
	:global(*) {
		box-sizing: border-box;
	}
	:global(body) {
		margin: 0;
		background: var(--background);
		color: var(--text);
		font: 1rem/1.5 system-ui, sans-serif;
	}
	:global(:focus-visible) {
		outline: 3px solid var(--accent);
		outline-offset: 2px;
	}
	/* Every table in the report looks the same, whichever component it is in. */
	:global(table) {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	:global(caption) {
		padding-bottom: 0.25rem;
		text-align: left;
		font-weight: 600;
	}
	:global(th),
	:global(td) {
		padding: 0.5rem 0.1875rem;
		border-bottom: 1px solid var(--line);
		text-align: right;
		vertical-align: top;
	}
	:global(th:first-child) {
		padding-left: 0;
		text-align: left;
	}
	:global(th:last-child),
	:global(td:last-child) {
		padding-right: 0;
	}
	:global(th) {
		font-weight: 500;
	}
	main {
		max-width: 42rem;
		margin: 0 auto;
		padding: 1.5rem 1rem 3rem;
	}
	h1,
	h2 {
		margin: 0 0 0.5rem;
		line-height: 1.2;
	}
	section {
		margin-top: 2.5rem;
	}
	.outdated {
		margin: 0;
		font-weight: 600;
	}
	form {
		display: grid;
		gap: 1.5rem;
		margin-top: 1.5rem;
	}
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		font-size: 1.125rem;
		font-weight: 600;
	}
	fieldset p {
		margin: 0;
		color: var(--muted);
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(11rem, 100%), 1fr));
		gap: 0.75rem 1rem;
		margin-top: 0.5rem;
	}
	.checkbox {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		width: fit-content;
		min-height: 2.75rem;
		cursor: pointer;
	}
	.checkbox input {
		width: 1.25rem;
		height: 1.25rem;
		margin: 0;
		accent-color: var(--accent);
	}
	button {
		min-height: 3rem;
		padding: 0.5rem 1.25rem;
		border: 0;
		border-radius: 0.375rem;
		background: var(--accent);
		color: var(--on-accent);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
</style>
