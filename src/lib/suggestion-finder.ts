import { MATCH_TOLERANCE } from './assumptions';
import {
	addedBySpot,
	addToSpecs,
	type Addition,
	type Racquet,
	type Specs,
	type Spot,
	type Tape
} from './specs-calculator';
import { buildableHandleSpots, buildableTipSpots } from './tape-layout';

export type SpecName = keyof Specs;

export type Outcome =
	| {
			kind: 'suggestion';
			spots: Spot[];
			/** What the racquet will really be with these strips. */
			specs: Specs;
			/** The specs outside tolerance. Empty for a match. */
			misses: SpecName[];
	  }
	| { kind: 'target-lighter' }
	| { kind: 'already-matches' }
	| { kind: 'tape-cannot-help'; misses: SpecName[] };

/** How much more a swingweight or balance shortfall counts than a weight one, in tolerances. */
const FEEL_PRIORITY = 5;

/**
 * Finds the best set of strips by trying every buildable tip and handle spot, alone and together.
 * Trying only what can be cut with a ruler means there is no separate rounding step to lose a match.
 */
export function findSuggestion(racquet: Racquet, target: Specs, tape: Tape): Outcome {
	if (target.weight < racquet.specs.weight) return { kind: 'target-lighter' };

	const withAdditions = (spots: Spot[]) => [
		{ spots: [], additions: [] },
		...spots.map((spot) => ({ spots: [spot], additions: [addedBySpot(racquet, spot, tape)] }))
	];
	const tips: Candidate[] = withAdditions(buildableTipSpots());
	const handles: Candidate[] = withAdditions(buildableHandleSpots());

	let best: { tip: Candidate; handle: Candidate; specs: Specs; rank: number[] } | undefined;
	for (const tip of tips) {
		for (const handle of handles) {
			const specs = addToSpecs(racquet.specs, [...tip.additions, ...handle.additions]);
			const rank = rankOf(specs, target, [...tip.spots, ...handle.spots]);
			if (!best || isBetter(rank, best.rank)) best = { tip, handle, specs, rank };
		}
	}

	const { tip, handle, specs } = best!;
	const spots = [...tip.spots, ...handle.spots];
	const misses = missedSpecs(specs, target);
	if (spots.length > 0) return { kind: 'suggestion', spots, specs, misses };
	return misses.length === 0 ? { kind: 'already-matches' } : { kind: 'tape-cannot-help', misses };
}

interface Candidate {
	spots: Spot[];
	additions: Addition[];
}

/** Distance from the target, in tolerances: over 1 is a miss. */
function distance(specs: Specs, target: Specs, name: SpecName): number {
	// The small allowance keeps floating-point noise from turning an exact 1 into a miss.
	return Math.max(0, Math.abs(specs[name] - target[name]) / MATCH_TOLERANCE[name] - 1e-9);
}

function missedSpecs(specs: Specs, target: Specs): SpecName[] {
	return (['weight', 'balance', 'swingweight'] as const).filter(
		(name) => distance(specs, target, name) > 1
	);
}

/**
 * Lower is better, earlier entries first: swingweight and balance both match, then the shortfall
 * beyond tolerance, then fewer spots, then fewer strips to cut, then closeness.
 */
function rankOf(specs: Specs, target: Specs, spots: Spot[]): number[] {
	const weight = distance(specs, target, 'weight');
	const balance = distance(specs, target, 'balance');
	const swingweight = distance(specs, target, 'swingweight');
	const beyond = (d: number) => Math.max(0, d - 1);
	return [
		balance <= 1 && swingweight <= 1 ? 0 : 1,
		Math.hypot(
			FEEL_PRIORITY * beyond(balance),
			FEEL_PRIORITY * beyond(swingweight),
			beyond(weight)
		),
		spots.length,
		spots.reduce((count, spot) => count + spot.stripCount, 0),
		Math.hypot(balance, swingweight, weight)
	];
}

function isBetter(rank: number[], best: number[]): boolean {
	const i = rank.findIndex((value, i) => value !== best[i]);
	return i >= 0 && rank[i] < best[i];
}
