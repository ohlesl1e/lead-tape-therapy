import { MATCH_TOLERANCE } from './assumptions';
import type { Hour } from './hoop-geometry';
import {
	addedBySpot,
	addToSpecs,
	resultingSpecs,
	stripsToCut,
	swingweightLimits,
	type Addition,
	type Racquet,
	type ChangeableSpecs,
	type Spot,
	type Tape
} from './specs-calculator';
import {
	buildableBumperGuardSpots,
	buildableFills,
	buildableHandleSpots,
	buildableInsideHoopSpots
} from './tape-layout';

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
	/** What the racquet will really be with these strips and fill. */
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

/** The zones the player can switch off. */
export interface AllowedZones {
	buttCap: boolean;
}

/**
 * Finds the best way to use each hoop position, inside the hoop and under the bumper guard, by
 * trying every buildable spot there, with and without every buildable handle spot and fill. Then
 * ranks them together with the best suggestion that leaves the hoop alone. Trying only what can be
 * cut with a ruler or weighed on a scale means there is no separate rounding step to lose a match.
 */
export function findSuggestions(
	racquet: Racquet,
	target: ChangeableSpecs,
	tape: Tape,
	allowed: AllowedZones = { buttCap: true }
): Outcome {
	if (target.weight < racquet.specs.weight) return { kind: 'target-lighter' };
	const currentMisses = missedSpecs(racquet.specs, target);
	if (currentMisses.length === 0) return { kind: 'already-matches' };

	const candidatesFrom = (spots: Spot[]): Candidate[] =>
		spots.map((spot) => {
			const layers = stripsToCut(spot);
			return {
				spots: [spot],
				addition: addedBySpot(racquet, spot, tape),
				spotCount: 1,
				layerCount: layers.length,
				stripCount: layers.reduce((total, { count }) => total + count, 0)
			};
		});
	const handles = grouped([NOTHING, ...candidatesFrom(buildableHandleSpots())]);
	const fills = [NOTHING, ...(allowed.buttCap ? candidatesFrom(buildableFills()) : [])];
	const bestWith = (hoops: Candidate[]): Found => {
		const starts = hoops.flatMap((hoop) => fills.map((fill) => together(hoop, fill)));
		const { spots, rank } = bestOf(racquet.specs, target, starts, handles);
		return { spots, rank, specs: resultingSpecs(racquet, spots, tape) };
	};

	const withoutHoopTape = bestWith([NOTHING]);
	// Leave out positions where tape on the hoop only takes the racquet further from the target.
	const withHoopTape = [
		...HOOP_POSITIONS.map((hour) => buildableInsideHoopSpots(racquet, hour)),
		buildableBumperGuardSpots(racquet)
	]
		.map((spots) => bestWith(candidatesFrom(spots)))
		.filter(({ rank }) => compareRanks(missOf(rank), missOf(withoutHoopTape.rank)) <= 0);

	const ranked = [...withHoopTape, withoutHoopTape]
		.filter(({ spots }) => spots.length > 0)
		.sort((a, b) => compareRanks(a.rank, b.rank));
	const suggestions = shortlist(ranked).map(({ spots, specs }) => ({
		spots,
		specs,
		misses: missedSpecs(specs, target)
	}));

	if (suggestions.length === 0) {
		return { kind: 'tape-cannot-help', misses: currentMisses, reach: reachOf(racquet, target) };
	}
	return suggestions[0].misses.length === 0
		? { kind: 'suggestions', suggestions }
		: { kind: 'suggestions', suggestions, reach: reachOf(racquet, target) };
}

/**
 * The first few, but always with the one under the bumper guard if there is one, so the player can
 * save it for a restring. If it ranks too low to be among them, it takes the last place.
 */
function shortlist(ranked: Found[]): Found[] {
	const first = ranked.slice(0, MAX_SUGGESTIONS);
	const missedOut = ranked.slice(MAX_SUGGESTIONS).find(usesBumperGuard);
	return missedOut ? [...first.slice(0, -1), missedOut] : first;
}

const usesBumperGuard = ({ spots }: Found) => spots.some(({ zone }) => zone === 'bumper-guard');

interface Found {
	spots: Spot[];
	specs: ChangeableSpecs;
	rank: number[];
}

/** How much work something is to build. */
interface Effort {
	spotCount: number;
	/** How many layers the tallest stack has. A fill has none. */
	layerCount: number;
	stripCount: number;
}

/** Some spots to try, and what they add together. */
interface Candidate extends Effort {
	spots: Spot[];
	addition: Addition;
}

const NOTHING: Candidate = {
	spots: [],
	addition: { weight: 0, moment: 0, swingweight: 0 },
	spotCount: 0,
	layerCount: 0,
	stripCount: 0
};

function combinedEffort(a: Effort, b: Effort): Effort {
	return {
		spotCount: a.spotCount + b.spotCount,
		layerCount: Math.max(a.layerCount, b.layerCount),
		stripCount: a.stripCount + b.stripCount
	};
}

function together(a: Candidate, b: Candidate): Candidate {
	return {
		...combinedEffort(a, b),
		spots: [...a.spots, ...b.spots],
		addition: {
			weight: a.addition.weight + b.addition.weight,
			moment: a.addition.moment + b.addition.moment,
			swingweight: a.addition.swingweight + b.addition.swingweight
		}
	};
}

/** Candidates with the range of what they add, and the least effort, so all can be ruled out at once. */
interface Group extends Effort {
	least: Addition;
	most: Addition;
	/** Smaller groups or, once small enough, the candidates themselves. */
	members: { groups: Group[] } | { candidates: Candidate[] };
}

/** Only affects how long a search takes, not what it finds. */
const MAX_UNSPLIT = 8;

/** Splits candidates into halves of halves. Works best with similar candidates next to each other. */
function grouped(candidates: Candidate[]): Group {
	const extremes = (pick: (...values: number[]) => number): Addition => ({
		weight: pick(...candidates.map(({ addition }) => addition.weight)),
		moment: pick(...candidates.map(({ addition }) => addition.moment)),
		swingweight: pick(...candidates.map(({ addition }) => addition.swingweight))
	});
	const half = Math.ceil(candidates.length / 2);
	return {
		least: extremes(Math.min),
		most: extremes(Math.max),
		spotCount: Math.min(...candidates.map(({ spotCount }) => spotCount)),
		layerCount: Math.min(...candidates.map(({ layerCount }) => layerCount)),
		stripCount: Math.min(...candidates.map(({ stripCount }) => stripCount)),
		members:
			candidates.length <= MAX_UNSPLIT
				? { candidates }
				: { groups: [grouped(candidates.slice(0, half)), grouped(candidates.slice(half))] }
	};
}

/** A rank that nothing in the group can beat when it is added to the start. */
function bestPossibleRank(
	current: ChangeableSpecs,
	target: ChangeableSpecs,
	start: Candidate,
	group: Group
): number[] {
	const { least, most } = group;
	const low = addToSpecs(current, [start.addition, { ...least, weight: most.weight }]);
	const high = addToSpecs(current, [start.addition, { ...most, weight: least.weight }]);
	const nearest = (name: SpecName, from: number, to: number) =>
		Math.min(to, Math.max(from, target[name]));
	return rankOf(
		{
			weight: nearest('weight', high.weight, low.weight),
			balance: nearest('balance', low.balance, high.balance),
			swingweight: nearest('swingweight', low.swingweight, high.swingweight)
		},
		target,
		combinedEffort(start, group)
	);
}

/** The best way to combine one of the starts with one of the group. */
function bestOf(
	current: ChangeableSpecs,
	target: ChangeableSpecs,
	starts: Candidate[],
	group: Group
): Pick<Found, 'spots' | 'rank'> {
	let best: Pick<Found, 'spots' | 'rank'> | undefined;
	const search = (start: Candidate, { members }: Group) => {
		if ('groups' in members) {
			for (const { part, limit } of mostPromisingFirst(start, members.groups)) {
				if (!best || isBetter(limit, best.rank)) search(start, part);
			}
			return;
		}
		for (const member of members.candidates) {
			const specs = addToSpecs(current, [start.addition, member.addition]);
			const rank = rankOf(specs, target, combinedEffort(start, member));
			if (!best || isBetter(rank, best.rank)) {
				best = { spots: [...start.spots, ...member.spots], rank };
			}
		}
	};
	const mostPromisingFirst = (start: Candidate, parts: Group[]) =>
		parts
			.map((part) => ({ part, limit: bestPossibleRank(current, target, start, part) }))
			.sort((a, b) => compareRanks(a.limit, b.limit));

	const promising = starts
		.map((start) => ({ start, limit: bestPossibleRank(current, target, start, group) }))
		.sort((a, b) => compareRanks(a.limit, b.limit));
	for (const { start, limit } of promising) {
		if (best && !isBetter(limit, best.rank)) break;
		search(start, group);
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
	{ spotCount, layerCount, stripCount }: Effort
): number[] {
	const weight = distance(specs, target, 'weight');
	const balance = distance(specs, target, 'balance');
	const swingweight = distance(specs, target, 'swingweight');
	return [
		balanceAndSwingweightMiss(specs, target),
		beyond(weight),
		spotCount,
		layerCount,
		stripCount,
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
