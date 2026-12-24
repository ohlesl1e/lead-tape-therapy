import { MATCH_TOLERANCE } from './assumptions';
import {
	addedBySpot,
	addToSpecs,
	swingweightLimits,
	type Addition,
	type Racquet,
	type ChangeableSpecs,
	type Spot,
	type Tape
} from './specs-calculator';
import { buildableHandleSpots, buildableTipSpots } from './tape-layout';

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

export type Outcome =
	| {
			kind: 'suggestion';
			spots: Spot[];
			/** What the racquet will really be with these strips. */
			specs: ChangeableSpecs;
			/** The specs outside tolerance. Empty for a match. */
			misses: SpecName[];
			/** Only for a near miss. */
			reach?: Reach;
	  }
	| { kind: 'target-lighter' }
	| { kind: 'already-matches' }
	| { kind: 'tape-cannot-help'; misses: SpecName[]; reach: Reach };

/**
 * Finds the best set of strips by trying every buildable tip and handle spot, alone and together.
 * Trying only what can be cut with a ruler means there is no separate rounding step to lose a match.
 */
export function findSuggestion(racquet: Racquet, target: ChangeableSpecs, tape: Tape): Outcome {
	if (target.weight < racquet.specs.weight) return { kind: 'target-lighter' };

	const withAdditions = (spots: Spot[]) => [
		{ spots: [], additions: [] },
		...spots.map((spot) => ({ spots: [spot], additions: [addedBySpot(racquet, spot, tape)] }))
	];
	const tips: Candidate[] = withAdditions(buildableTipSpots());
	const handles: Candidate[] = withAdditions(buildableHandleSpots());

	let best: { tip: Candidate; handle: Candidate; specs: ChangeableSpecs; rank: number[] } | undefined;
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
	if (misses.length === 0) {
		return spots.length > 0
			? { kind: 'suggestion', spots, specs, misses }
			: { kind: 'already-matches' };
	}
	const reach = reachOf(racquet, target);
	return spots.length > 0
		? { kind: 'suggestion', spots, specs, misses, reach }
		: { kind: 'tape-cannot-help', misses, reach };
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
	additions: Addition[];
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

/**
 * Lower is better, earlier entries first: how far swingweight and balance miss, then how
 * far weight misses, then fewer spots, then fewer strips to cut, then closeness within tolerance.
 */
function rankOf(specs: ChangeableSpecs, target: ChangeableSpecs, spots: Spot[]): number[] {
	const weight = distance(specs, target, 'weight');
	const balance = distance(specs, target, 'balance');
	const swingweight = distance(specs, target, 'swingweight');
	// Zero for anything within tolerance.
	const beyond = (d: number) => Math.max(0, d - 1);
	return [
		Math.hypot(beyond(balance), beyond(swingweight)),
		beyond(weight),
		spots.length,
		spots.reduce((count, spot) => count + spot.stripCount, 0),
		Math.hypot(balance, swingweight, weight)
	];
}

function isBetter(rank: number[], best: number[]): boolean {
	const i = rank.findIndex((value, i) => value !== best[i]);
	return i >= 0 && rank[i] < best[i];
}
