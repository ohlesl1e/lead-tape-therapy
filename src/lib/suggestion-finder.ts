import { MATCH_TOLERANCE } from './assumptions';
import type { Hour } from './hoop-geometry';
import {
	addedBySpot,
	addToSpecs,
	stripsToCut,
	swingweightLimits,
	type Addition,
	type Racquet,
	type ChangeableSpecs,
	type Spot,
	type Tape
} from './specs-calculator';
import { buildableHandleSpots, buildableHoopSpots } from './tape-layout';

export type SpecName = keyof ChangeableSpecs;

/** Why a target can't be matched. All but the last are out of reach of any tape, anywhere. */
export type Reach =
	/** The target weight and balance bring at least this much swingweight with them. */
	| { kind: 'too-little-swingweight'; least: number }
	/** The target weight and balance allow at most this much swingweight. */
	| { kind: 'too-much-swingweight'; most: number }
	/** The weight to add couldn't move the balance that far from anywhere on the racquet. */
	| { kind: 'balance-too-far' }
	| { kind: 'beyond-this-layout' };

export interface Suggestion {
	spots: Spot[];
	/** What the racquet will really be with these strips. */
	specs: ChangeableSpecs;
	/** The specs outside tolerance. Empty for a match, otherwise this is a near miss. */
	misses: SpecName[];
}

export type Outcome =
	| {
			kind: 'suggestions';
			/** Best first, and never empty. */
			suggestions: Suggestion[];
			/** Only when all of them are near misses. */
			reach?: Reach;
	  }
	| { kind: 'target-lighter' }
	| { kind: 'already-matches' }
	| { kind: 'tape-cannot-help'; misses: SpecName[]; reach: Reach };

const HOOP_POSITIONS: Hour[] = [12, 2, 3, 4, 6];
const MAX_SUGGESTIONS = 5;

/**
 * Finds the best set of strips for each hoop position by trying every buildable spot there, alone
 * and with every buildable handle spot, then ranks them together with the best handle strips alone.
 * Trying only what can be cut with a ruler means there is no separate rounding step to lose a match.
 */
export function findSuggestions(racquet: Racquet, target: ChangeableSpecs, tape: Tape): Outcome {
	if (target.weight < racquet.specs.weight) return { kind: 'target-lighter' };
	const currentMisses = missedSpecs(racquet.specs, target);
	if (currentMisses.length === 0) return { kind: 'already-matches' };

	const nothing: Candidate = {
		spots: [],
		addition: { weight: 0, moment: 0, swingweight: 0 },
		layerCount: 0,
		stripCount: 0
	};
	const candidatesFrom = (spots: Spot[]): Candidate[] =>
		spots.map((spot) => {
			const layers = stripsToCut(spot);
			return {
				spots: [spot],
				addition: addedBySpot(racquet, spot, tape),
				layerCount: layers.length,
				stripCount: layers.reduce((total, { count }) => total + count, 0)
			};
		});
	const handles = inBatches([nothing, ...candidatesFrom(buildableHandleSpots())]);

	const withoutHoopTape = bestOf(racquet, target, [nothing], handles);
	// Leave out positions where tape on the hoop only takes the racquet further from the target.
	const withHoopTape = HOOP_POSITIONS.map((hour) =>
		bestOf(racquet, target, candidatesFrom(buildableHoopSpots(racquet, hour)), handles)
	).filter(({ rank }) => compareRanks(missOf(rank), missOf(withoutHoopTape.rank)) <= 0);

	const suggestions = [...withHoopTape, withoutHoopTape]
		.filter(({ spots }) => spots.length > 0)
		.sort((a, b) => compareRanks(a.rank, b.rank))
		.slice(0, MAX_SUGGESTIONS)
		.map(({ spots, specs }) => ({ spots, specs, misses: missedSpecs(specs, target) }));

	if (suggestions.length === 0) {
		return { kind: 'tape-cannot-help', misses: currentMisses, reach: reachOf(racquet, target) };
	}
	return suggestions[0].misses.length === 0
		? { kind: 'suggestions', suggestions }
		: { kind: 'suggestions', suggestions, reach: reachOf(racquet, target) };
}

interface Found {
	spots: Spot[];
	specs: ChangeableSpecs;
	rank: number[];
}

/** Neighbouring candidates, with the range of what they add so that they can be ruled out together. */
interface Batch {
	candidates: Candidate[];
	least: Addition;
	most: Addition;
}

/** Only affects how long a search takes, not what it finds. */
const BATCH_SIZE = 50;

function inBatches(candidates: Candidate[]): Batch[] {
	const batches: Batch[] = [];
	for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
		const batch = candidates.slice(i, i + BATCH_SIZE);
		const extremes = (pick: (...values: number[]) => number): Addition => ({
			weight: pick(...batch.map(({ addition }) => addition.weight)),
			moment: pick(...batch.map(({ addition }) => addition.moment)),
			swingweight: pick(...batch.map(({ addition }) => addition.swingweight))
		});
		batches.push({ candidates: batch, least: extremes(Math.min), most: extremes(Math.max) });
	}
	return batches;
}

/** The least that any of a batch could miss swingweight and balance by, together with a hoop spot. */
function leastMiss(
	racquet: Racquet,
	target: ChangeableSpecs,
	{ addition }: Candidate,
	{ least, most }: Batch
): number {
	const low = addToSpecs(racquet.specs, [addition, { ...least, weight: most.weight }]);
	const high = addToSpecs(racquet.specs, [addition, { ...most, weight: least.weight }]);
	const nearest = (name: SpecName) => Math.min(high[name], Math.max(low[name], target[name]));
	return balanceAndSwingweightMiss(
		{ ...target, balance: nearest('balance'), swingweight: nearest('swingweight') },
		target
	);
}

/** The best way to combine a hoop candidate with a handle candidate. */
function bestOf(
	racquet: Racquet,
	target: ChangeableSpecs,
	hoops: Candidate[],
	handles: Batch[]
): Found {
	let best: Found | undefined;
	for (const hoop of hoops) {
		for (const batch of handles) {
			if (best && leastMiss(racquet, target, hoop, batch) > best.rank[0]) continue;
			for (const handle of batch.candidates) {
				const specs = addToSpecs(racquet.specs, [hoop.addition, handle.addition]);
				// This alone rules out most combinations, and skipping the rest of their ranking saves time.
				if (best && balanceAndSwingweightMiss(specs, target) > best.rank[0]) continue;
				const rank = rankOf(specs, target, hoop, handle);
				if (!best || isBetter(rank, best.rank)) {
					best = { spots: [...hoop.spots, ...handle.spots], specs, rank };
				}
			}
		}
	}
	return best!;
}

function reachOf(racquet: Racquet, target: ChangeableSpecs): Reach {
	const { specs, length } = racquet;
	const limitsAt = (weight: number, balance: number) => {
		const limits = swingweightLimits(length, {
			weight: weight - specs.weight,
			moment: weight * balance - specs.weight * specs.balance
		});
		return (
			limits && {
				least: specs.swingweight + limits.least,
				most: specs.swingweight + limits.most
			}
		);
	};

	// The target only has to be met within tolerance, so look across everything that would count.
	const steps = 40;
	for (let i = -steps; i <= steps; i++) {
		for (let j = -steps; j <= steps; j++) {
			const limits = limitsAt(
				target.weight + (i / steps) * MATCH_TOLERANCE.weight,
				target.balance + (j / steps) * MATCH_TOLERANCE.balance
			);
			if (
				limits &&
				limits.least <= target.swingweight + MATCH_TOLERANCE.swingweight &&
				limits.most >= target.swingweight - MATCH_TOLERANCE.swingweight
			) {
				return { kind: 'beyond-this-layout' };
			}
		}
	}

	const limits = limitsAt(target.weight, target.balance);
	if (!limits) return { kind: 'balance-too-far' };
	return target.swingweight < limits.least
		? { kind: 'too-little-swingweight', least: limits.least }
		: { kind: 'too-much-swingweight', most: limits.most };
}

interface Candidate {
	spots: Spot[];
	addition: Addition;
	/** How many layers the tallest stack has. */
	layerCount: number;
	stripCount: number;
}

/** Distance from the target, in tolerances: over 1 is a miss. */
function distance(specs: ChangeableSpecs, target: ChangeableSpecs, name: SpecName): number {
	// The small allowance keeps floating-point noise from turning an exact 1 into a miss.
	return Math.max(0, Math.abs(specs[name] - target[name]) / MATCH_TOLERANCE[name] - 1e-9);
}

function missedSpecs(specs: ChangeableSpecs, target: ChangeableSpecs): SpecName[] {
	return (['weight', 'balance', 'swingweight'] as const).filter(
		(name) => distance(specs, target, name) > 1
	);
}

/** How far a distance goes past tolerance. Zero for anything within it. */
const beyond = (distance: number) => Math.max(0, distance - 1);

function balanceAndSwingweightMiss(specs: ChangeableSpecs, target: ChangeableSpecs): number {
	const balance = beyond(distance(specs, target, 'balance'));
	const swingweight = beyond(distance(specs, target, 'swingweight'));
	return Math.sqrt(balance * balance + swingweight * swingweight);
}

/**
 * Lower is better, earlier entries first: how far swingweight and balance miss, then how
 * far weight misses, then fewer spots, then fewer layers, then fewer strips to cut, then closeness
 * within tolerance.
 */
function rankOf(
	specs: ChangeableSpecs,
	target: ChangeableSpecs,
	hoop: Candidate,
	handle: Candidate
): number[] {
	const weight = distance(specs, target, 'weight');
	const balance = distance(specs, target, 'balance');
	const swingweight = distance(specs, target, 'swingweight');
	return [
		balanceAndSwingweightMiss(specs, target),
		beyond(weight),
		hoop.spots.length + handle.spots.length,
		Math.max(hoop.layerCount, handle.layerCount),
		hoop.stripCount + handle.stripCount,
		Math.hypot(balance, swingweight, weight)
	];
}

/** The part of a rank that says how far the specs miss: all zeros for a match. */
const missOf = (rank: number[]) => rank.slice(0, 2);

/** Negative if a is better, like a sort comparison. */
function compareRanks(a: number[], b: number[]): number {
	const i = a.findIndex((value, i) => value !== b[i]);
	return i < 0 ? 0 : a[i] - b[i];
}

function isBetter(rank: number[], best: number[]): boolean {
	return compareRanks(rank, best) < 0;
}
