<script lang="ts">
	import { STRIP_WIDTH } from './assumptions';
	import type { Place } from './hoop-geometry';
	import { drawRacquet, INSIDE_HALF_DEPTH, THROAT_WIDTH } from './racquet-diagram';
	import type { Frame, Spot } from './specs-calculator';
	import { diagramDescription } from './wording';

	interface Props {
		frame: Frame;
		spots: Spot[];
	}

	let { frame, spots }: Props = $props();
	const drawing = $derived(drawRacquet(frame, spots));
	const has = (zone: Spot['zone']) => spots.some((spot) => spot.zone === zone);
	const layerCount = $derived(Math.max(...drawing.strips.map(({ layer }) => layer + 1), 0));

	/** Each layer is drawn narrower than the one below, so that all of them show. */
	const stripWidth = (layer: number) => STRIP_WIDTH * (1 - 0.32 * layer);

	// SVG measures down from the top.
	const at = ({ across, height }: Place) =>
		`${across.toFixed(3)},${(drawing.height - height).toFixed(3)}`;
	const line = (places: Place[]) => `M${places.map(at).join('L')}`;
	const mirror = ({ across, height }: Place) => ({ across: -across, height });

	/** Room to the right of the racquet for the heights of the midpoints. */
	const LABEL_WIDTH = 8.8;
	/** Each line runs level across the racquet, then bends to its label if that had to move. */
	const midpointPath = (height: number, labelHeight: number) =>
		line([
			{ across: -drawing.halfWidth, height },
			{ across: drawing.halfWidth, height },
			{ across: drawing.halfWidth + 0.9, height: labelHeight }
		]);

	const throatSide = $derived.by(() => {
		const { from, bend, to } = drawing.throat;
		return [[from, bend, to], [from, bend, to].map(mirror)]
			.map(([a, b, c]) => `M${at(a)}Q${at(b)} ${at(c)}`)
			.join('');
	});
	const handlePath = $derived.by(() => {
		const { halfWidth, end, buttCapHalfWidth } = drawing.handle;
		const right = [
			{ across: halfWidth, height: end },
			{ across: halfWidth, height: 1.5 },
			{ across: buttCapHalfWidth, height: 0.5 },
			{ across: buttCapHalfWidth, height: 0 }
		];
		return `${line([...right, ...right.map(mirror).reverse()])}Z`;
	});
</script>

<figure>
	<svg
		role="img"
		aria-label={diagramDescription(frame, spots)}
		viewBox="{-drawing.halfWidth} 0 {2 * drawing.halfWidth + LABEL_WIDTH} {drawing.height + 0.2}"
	>
		<path class="throat edge" stroke-width={THROAT_WIDTH} d={throatSide} />
		<path class="throat" stroke-width={THROAT_WIDTH - 0.2} d={throatSide} />
		<path class="frame" d={handlePath} />
		<path class="frame" d="{line(drawing.hoop.outside)}Z" />
		<!-- The inside surface of the frame, with the strings halfway across it. -->
		<path class="inside edge" stroke-width={2 * INSIDE_HALF_DEPTH + 0.1} d="{line(drawing.hoop.strings)}Z" />
		<path class="inside" stroke-width={2 * INSIDE_HALF_DEPTH - 0.1} d="{line(drawing.hoop.strings)}Z" />
		<path class="strings" d="{line(drawing.hoop.strings)}Z" />
		{#if drawing.bumperGuard}
			<path class="bumper-guard" stroke-width={STRIP_WIDTH + 0.4} d={line(drawing.bumperGuard)} />
		{/if}
		{#if drawing.fill}
			<rect
				class="fill"
				data-zone="butt-cap"
				x={-drawing.handle.halfWidth + 0.2}
				width={2 * drawing.handle.halfWidth - 0.4}
				y={drawing.height - drawing.fill.bottom - drawing.fill.height}
				height={drawing.fill.height}
			/>
		{/if}
		{#each drawing.strips as { zone, layer, places }, i (i)}
			<path
				class="tape layer-{layer + 1}"
				data-zone={zone}
				data-layer={layer + 1}
				stroke-width={stripWidth(layer)}
				d={line(places)}
			/>
		{/each}
		{#each drawing.midpoints as { height, labelHeight }, i (i)}
			<path class="midpoint" d={midpointPath(height, labelHeight)} />
			<text x={drawing.halfWidth + 1.2} y={drawing.height - labelHeight} dy="0.35em">
				{height.toFixed(1)} cm
			</text>
		{/each}
	</svg>
	<figcaption>
		{#if layerCount > 1}
			<ul>
				{#each { length: layerCount }, layer (layer)}
					<li>
						<svg class="swatch" viewBox="0 0 2 {STRIP_WIDTH}" aria-hidden="true">
							{#each { length: layer + 1 }, below (below)}
								<path
									class="tape layer-{below + 1}"
									stroke-width={stripWidth(below)}
									d="M0,{STRIP_WIDTH / 2}H2"
								/>
							{/each}
						</svg>
						Layer {layer + 1}{layer === 0 ? ', against the frame' : ''}
					</li>
				{/each}
			</ul>
		{/if}
		<details>
			<summary>About this drawing</summary>
			<p>
				{#if layerCount > 0}The strips' lengths and places along the frame are to scale.
					Each level line marks the midpoint of the strips it crosses, with its height above the butt.{/if}
				{#if has('inside-hoop')}
					The inside of the hoop is opened out flat. The dashed line is where the strings go, with one
					row on each side.
				{/if}
				{#if has('bumper-guard')}
					The tape on the outside of the hoop goes under the bumper guard.
				{/if}
				{#if has('handle')}
					The sides of the handle are opened out flat, so that every strip shows.
				{/if}
				{#if has('butt-cap')}
					The block in the butt cap is the fill, drawn taller the more it weighs.
				{/if}
			</p>
		</details>
	</figcaption>
</figure>

<style>
	figure {
		--layer-1: light-dark(#1f6b45, #7fcfa3);
		--layer-2: light-dark(#a9e2c1, #17452e);
		--layer-3: light-dark(#0c2417, #f0fff6);
		--midpoint: light-dark(#b3261e, #ff9d94);
		--frame: light-dark(#e3e7e4, #2c332f);
		margin: 0;
	}
	svg {
		display: block;
		width: 100%;
		max-width: 15rem;
		margin: 0 auto;
	}
	path {
		fill: none;
	}
	.frame {
		fill: var(--frame);
		stroke: var(--control);
		stroke-width: 0.1;
	}
	.throat {
		stroke: var(--frame);
	}
	.inside {
		fill: var(--surface);
		stroke: var(--frame);
	}
	.edge {
		stroke: var(--control);
	}
	.strings {
		stroke: var(--control);
		stroke-width: 0.08;
		stroke-dasharray: 0.4 0.4;
	}
	.bumper-guard {
		stroke: var(--line);
	}
	.midpoint {
		stroke: var(--midpoint);
		stroke-width: 0.14;
	}
	text {
		fill: currentColor;
		font-size: 1.9px;
	}
	.fill {
		fill: var(--layer-1);
	}
	.layer-1 {
		stroke: var(--layer-1);
	}
	.layer-2 {
		stroke: var(--layer-2);
	}
	.layer-3 {
		stroke: var(--layer-3);
	}
	figcaption {
		margin-top: 0.5rem;
		color: var(--muted);
	}
	p {
		margin: 0;
	}
	summary {
		min-height: 2.75rem;
		padding: 0.625rem 0;
		cursor: pointer;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1rem;
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.swatch {
		flex: none;
		width: 2.5rem;
		margin: 0;
	}
</style>
