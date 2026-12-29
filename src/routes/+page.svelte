<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { PRESET_TAPE_WEIGHT_PER_CM } from '#lib/assumptions.ts';
	import {
		blankEntries,
		changeUnit,
		estimateDimensions,
		readEntries,
		type Entry,
		type FieldErrors,
		type HoopChoices,
		type HoopDimensions
	} from '#lib/entries.ts';
	import NumberField from '#lib/NumberField.svelte';
	import OutcomeReport from '#lib/OutcomeReport.svelte';
	import type { ChangeableSpecs, Racquet, Tape } from '#lib/specs-calculator.ts';
	import UnitSelect from '#lib/UnitSelect.svelte';
	import { DEFAULT_UNITS, type Kind, type Units } from '#lib/units.ts';
	import { findSuggestions, type AllowedZones, type Outcome } from '#lib/suggestion-finder.ts';

	const tape: Tape = { weightPerCm: PRESET_TAPE_WEIGHT_PER_CM };

	let ready = $state(false);
	let searching = $state(false);
	/** Whether the entries have changed since the report. */
	let outdated = $state(false);
	let units: Units = $state({ ...DEFAULT_UNITS });
	let entries = $state(blankEntries());
	let hoop: HoopChoices = $state({ shape: 'standard', source: 'estimates' });
	const estimates = $derived(estimateDimensions(entries, units, hoop.shape));
	/** The estimates or the player's measurements. Blank without a head size to estimate from. */
	const dimensions: HoopDimensions = $derived(
		hoop.source === 'measurements' ? entries : (estimates ?? blankEntries())
	);
	let errors: FieldErrors = $state({});
	let balanceUnitError = $state('');
	let report:
		| { outcome: Outcome; racquet: Racquet; target: ChangeableSpecs; allowed: AllowedZones }
		| undefined = $state.raw();
	let reportHeading: HTMLHeadingElement | undefined = $state();

	// Until the page's script is running, submitting would only reload the page.
	onMount(() => {
		ready = true;
	});

	function chooseUnit<K extends Kind>(kind: K, unit: Units[K]) {
		const changed = changeUnit(entries, units, kind, unit);
		balanceUnitError = changed
			? ''
			: 'Points are counted from the middle of the racquet, so enter a valid racquet length first.';
		if (!changed) return;
		entries = changed;
		units[kind] = unit;
		// The explanations beside the fields mention units.
		if (Object.keys(errors).length > 0) {
			const read = readEntries(entries, units, hoop);
			errors = 'errors' in read ? read.errors : {};
		}
	}

	/** Leaves the measurements alone while estimates are in use, so that the player can return to them. */
	function chooseSource(source: HoopChoices['source']) {
		const { hoopLength, hoopWidth } = entries;
		if (source === 'measurements' && !hoopLength.text && !hoopWidth.text && estimates) {
			entries = { ...entries, ...estimates };
		}
		hoop.source = source;
		// They are about the fields that were in use before.
		for (const name of ['headSize', 'hoopLength', 'hoopWidth'] as const) delete errors[name];
	}

	/** Changing an estimate makes both dimensions the player's own, starting from the estimates. */
	function measure(name: keyof HoopDimensions, entry: Entry) {
		if (hoop.source === 'estimates') {
			const { hoopLength, hoopWidth } = dimensions;
			entries = { ...entries, hoopLength, hoopWidth };
			chooseSource('measurements');
		}
		entries[name] = entry;
	}

	function noteEdit() {
		outdated = true;
		balanceUnitError = '';
	}

	async function suggest(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
		event.preventDefault();
		const form = event.currentTarget;
		const data = new FormData(form);
		const read = readEntries(entries, units, hoop);
		if ('errors' in read) {
			errors = read.errors;
			report = undefined;
			await tick();
			form.querySelector<HTMLInputElement>('[aria-invalid]')?.focus();
			return;
		}
		if (searching) return;
		const { racquet, target } = read;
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
	<form novalidate onsubmit={suggest} oninput={noteEdit}>
		<fieldset>
			<legend>Units</legend>
			<p>
				These apply to both current and target specs. Changing one converts what you've entered.
				Results are always in grams and cm.
			</p>
			<div class="fields units">
				<UnitSelect
					kind="length"
					label="Length unit"
					unit={units.length}
					onchoose={(unit) => chooseUnit('length', unit)}
				/>
				<UnitSelect
					kind="hoop"
					label="Hoop unit"
					unit={units.hoop}
					onchoose={(unit) => chooseUnit('hoop', unit)}
				/>
				<UnitSelect
					kind="headSize"
					label="Head size unit"
					unit={units.headSize}
					onchoose={(unit) => chooseUnit('headSize', unit)}
				/>
				<UnitSelect
					kind="weight"
					label="Weight unit"
					unit={units.weight}
					onchoose={(unit) => chooseUnit('weight', unit)}
				/>
				<UnitSelect
					kind="balance"
					label="Balance unit"
					unit={units.balance}
					error={balanceUnitError}
					onchoose={(unit) => chooseUnit('balance', unit)}
				/>
			</div>
		</fieldset>
		<p id="measuring-hint" class="hint">
			<strong>Measure both racquets the same way,</strong> ideally unstrung and without an overgrip.
			Mixing methods, such as one racquet strung and the other unstrung, gives wrong answers.
		</p>
		<fieldset>
			<legend>Racquet</legend>
			<div class="fields">
				<NumberField name="length" label="Racquet length" {units} bind:entry={entries.length} {errors} />
			</div>
		</fieldset>
		<fieldset>
			<legend>Hoop</legend>
			<p>
				Enter the head size to get estimates of the outside dimensions, or enter your own
				measurements.
			</p>
			<div class="fields">
				<NumberField
					name="headSize"
					label="Head size"
					{units}
					bind:entry={entries.headSize}
					{errors}
					required={hoop.source === 'estimates'}
				/>
			</div>
			<fieldset class="choice">
				<legend>Hoop shape</legend>
				<label class="option">
					<input type="radio" name="hoopShape" value="standard" bind:group={hoop.shape} />
					Standard, an oval
				</label>
				<label class="option">
					<input type="radio" name="hoopShape" value="isometric" bind:group={hoop.shape} />
					Isometric, squarer with a flatter tip, as on Yonex racquets
				</label>
			</fieldset>
			<fieldset class="choice" aria-describedby="hoop-source">
				<legend>Hoop dimensions</legend>
				<label class="option">
					<input
						type="radio"
						name="hoopSource"
						value="estimates"
						autocomplete="off"
						checked={hoop.source === 'estimates'}
						onchange={() => chooseSource('estimates')}
					/>
					Estimate from the head size
				</label>
				<label class="option">
					<input
						type="radio"
						name="hoopSource"
						value="measurements"
						autocomplete="off"
						checked={hoop.source === 'measurements'}
						onchange={() => chooseSource('measurements')}
					/>
					Use my measurements
				</label>
				<div class="fields">
					<NumberField
						name="hoopLength"
						label="Hoop length"
						{units}
						bind:entry={() => dimensions.hoopLength, (entry) => measure('hoopLength', entry)}
						{errors}
						required={hoop.source === 'measurements'}
					/>
					<NumberField
						name="hoopWidth"
						label="Hoop width"
						{units}
						bind:entry={() => dimensions.hoopWidth, (entry) => measure('hoopWidth', entry)}
						{errors}
						required={hoop.source === 'measurements'}
					/>
				</div>
				<p id="hoop-source" class="source" role="status">
					{#if hoop.source === 'measurements'}
						Using these as your measurements, not the head size. Measure both from outside edge to
						outside edge.
					{:else if estimates}
						These are estimates. Change either one to use your own measurements instead.
					{:else}
						Estimates appear here once you enter a head size.
					{/if}
				</p>
			</fieldset>
		</fieldset>
		<fieldset aria-describedby="measuring-hint">
			<legend>Current specs</legend>
			<p>
				{#if units.balance === 'points'}
					Points are 1/8 inch each, counted from the middle of the racquet.
				{:else}
					Measure balance from the butt.
				{/if}
			</p>
			<div class="fields">
				<NumberField name="currentWeight" label="Weight" {units} bind:entry={entries.currentWeight} {errors} />
				<NumberField name="currentBalance" label="Balance" {units} bind:entry={entries.currentBalance} {errors} />
				<NumberField name="currentSwingweight" label="Swingweight" {units} bind:entry={entries.currentSwingweight} {errors} />
			</div>
		</fieldset>
		<fieldset aria-describedby="measuring-hint">
			<legend>Target specs</legend>
			<div class="fields">
				<NumberField name="targetWeight" label="Weight" {units} bind:entry={entries.targetWeight} {errors} />
				<NumberField name="targetBalance" label="Balance" {units} bind:entry={entries.targetBalance} {errors} />
				<NumberField name="targetSwingweight" label="Swingweight" {units} bind:entry={entries.targetSwingweight} {errors} />
			</div>
		</fieldset>
		<fieldset>
			<legend>Butt cap</legend>
			<p id="butt-cap-hint">
				Suggestions can include lead set in silicone inside the butt cap. Switch this off if you can't
				or don't want to fill it.
			</p>
			<label class="option">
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
	/* Every field in the form looks the same, whichever component it is in. */
	:global(.field) {
		display: grid;
		gap: 0.25rem;
		align-content: start;
	}
	:global(.field input),
	:global(.field select) {
		width: 100%;
		min-height: 2.75rem;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--control);
		border-radius: 0.375rem;
		background: var(--surface);
		color: inherit;
		font: inherit;
	}
	:global(.field input[aria-invalid]) {
		border-color: var(--error);
	}
	:global(.field .error) {
		margin: 0;
		color: var(--error);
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
	.hint {
		margin: 0;
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(11rem, 100%), 1fr));
		gap: 0.75rem 1rem;
		margin-top: 0.5rem;
	}
	/* Narrow enough for several in a row, or two on most phones. */
	.units {
		grid-template-columns: repeat(auto-fit, minmax(min(9rem, 100%), 1fr));
	}
	.choice {
		margin-top: 0.75rem;
	}
	.choice legend {
		font-size: 1rem;
	}
	.choice .fields {
		margin-top: 0.25rem;
	}
	.choice .source {
		margin-top: 0.5rem;
	}
	.option {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		width: fit-content;
		min-height: 2.75rem;
		cursor: pointer;
	}
	.option input {
		flex: none;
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
