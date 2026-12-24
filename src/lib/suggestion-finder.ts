import { MATCH_TOLERANCE, MIN_COMBINED_STRIP_LENGTH } from './assumptions';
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
	type HoopSpot,
	type Spot,
	type Tape
} from './specs-calculator';
import {
	buildableBumperGuardSpots,
	buildableFills,
	buildableHandleSpots,
	buildableInsideHoopSpots,
	distanceBetween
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

const MAX_SUGGESTIONS = 5;

/** A place on the hoop for a spot: a clock position inside it, or under the bumper guard. */
type HoopPosition = Hour | 'bumper-guard';

/** In the order they come around the hoop. */
const HOOP_POSITIONS: HoopPosition[] = ['bumper-guard', 12, 2, 3, 4, 6];

/** Handle tape and a fill are spots too, so three hoop positions leave no room for them. */
const MAX_SPOTS = 3;

/** One to three hoop positions to use together. Those at the tip are alternatives to each other. */
const COMBINATIONS: HoopPosition[][] = HOOP_POSITIONS.reduce<HoopPosition[][]>(
	(sets, position) => [...sets, ...sets.map((set) => [...set, position])],
	[[]]
)
	.filter(({ length }) => length >= 1 && length <= MAX_SPOTS)
	.filter((set) => !(set.includes('bumper-guard') && set.includes(12)))
	.sort((a, b) => Number(isLow(a)) - Number(isLow(b)) || a.length - b.length);

/** Whether a combination has tape at 4 and 8 or at 6 o'clock, where it is a last resort. */
function isLow(combination: HoopPosition[]): boolean {
	return combination.includes(4) || combination.includes(6);
}

/** Tried and tested by players, so these are shown even if five others that match are simpler. */
const PREFERRED: HoopPosition[][] = [
	[12, 2],
	[12, 3]
];

function isPreferred(combination: HoopPosition[]): boolean {
	return PREFERRED.some((preferred) => preferred.join() === combination.join());
}

/** The zones the player can switch off. */
export interface AllowedZones {
	buttCap: boolean;
}

/**
 * Finds the best way to use each combination of hoop positions, out of every buildable spot at each,
 * with and without every buildable handle spot and fill. Then ranks them together with the best
 * suggestion that leaves the hoop alone. Trying only what can be cut with a ruler or weighed on a
 * scale means there is no separate rounding step to lose a match.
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
		spots.map((spot) => candidateFrom(racquet, spot, tape));
	const handles = candidatesFrom(buildableHandleSpots());
	const fills = allowed.buttCap ? candidatesFrom(buildableFills()) : [];
	const handleOrNot = grouped([NOTHING, ...handles]);
	const fillOrNot = grouped([NOTHING, ...fills]);
	const oneOffHoop = grouped([NOTHING, ...fills, ...handles]);

	const hoopSpots = new Map(
		HOOP_POSITIONS.map((position) => {
			const spots: HoopSpot[] =
				position === 'bumper-guard'
					? buildableBumperGuardSpots(racquet)
					: buildableInsideHoopSpots(racquet, position);
			const candidates = candidatesFrom(spots);
			const combinable = candidates.filter((_, i) => spots[i].layers[0] >= MIN_COMBINED_STRIP_LENGTH);
			return [
				position,
				{
					sample: spots[0],
					alone: grouped(candidates),
					combined: combinable.length > 0 ? grouped(combinable) : undefined
				}
			];
		})
	);

	const partsOf = (combination: HoopPosition[]): Group[] | undefined => {
		const used = combination.map((position) => hoopSpots.get(position)!);
		if (used.length === 1) return [used[0].alone, handleOrNot, fillOrNot];
		const hoop = used.flatMap(({ combined }) => combined ?? []);
		if (hoop.length < used.length) return undefined;
		return hoop.length < MAX_SPOTS ? [...hoop, oneOffHoop] : hoop;
	};
	/** How much room there is for tape between each two neighbours inside the hoop. */
	const gapsIn = (combination: HoopPosition[]): Gap[] => {
		const inside = combination.flatMap((position, part) => {
			const { sample } = hoopSpots.get(position)!;
			return sample.zone === 'inside-hoop' ? [{ part, sample }] : [];
		});
		return inside.slice(1).map((next, i) => ({
			parts: [inside[i].part, next.part],
			room: distanceBetween(racquet, inside[i].sample, next.sample)
		}));
	};

	const withoutHoopTape = bestOf(racquet.specs, target, [handleOrNot, fillOrNot])!;
	const cards: Card[] = [];
	if (withoutHoopTape.spots.length > 0) cards.push({ ...withoutHoopTape, combination: [] });
	for (const combination of COMBINATIONS) {
		const parts = partsOf(combination);
		if (!parts) continue;
		const limit = searchLimit(combination, cards);
		if (limit === 'cannot-be-shown') continue;
		const found = bestOf(racquet.specs, target, parts, gapsIn(combination), limit.toBeat);
		// Leave out combinations where tape on the hoop only takes the racquet further from the target.
		if (!found || compareRanks(missOf(found.rank), missOf(withoutHoopTape.rank)) > 0) continue;
		cards.push({ ...found, combination });
		cards.sort(compareCards);
	}

	const suggestions = shortlist(cards).map(({ spots }) => {
		const specs = resultingSpecs(racquet, spots, tape);
		return { spots, specs, misses: missedSpecs(specs, target) };
	});

	if (suggestions.length === 0) {
		return { kind: 'tape-cannot-help', misses: currentMisses, reach: reachOf(racquet, target) };
	}
	return suggestions[0].misses.length === 0
		? { kind: 'suggestions', suggestions }
		: { kind: 'suggestions', suggestions, reach: reachOf(racquet, target) };
}

/** The best way to use a combination of hoop positions. Empty if it leaves the hoop alone. */
interface Card extends Found {
	combination: HoopPosition[];
}

const matches = ({ rank }: Found) => missOf(rank).every((miss) => miss === 0);

/** Matches first, then tape higher on the hoop before tape low on it, then by rank. */
function compareCards(a: Card, b: Card): number {
	return (
		Number(matches(b)) - Number(matches(a)) ||
		Number(isLow(a.combination)) - Number(isLow(b.combination)) ||
		compareRanks(a.rank, b.rank)
	);
}

/** Beaten by every match, and by nothing else. */
const ANY_MATCH = [0, 0, Infinity];

/**
 * What the best way to use a combination has to beat to be shown, given the sorted cards so far.
 * Only affects how long a search takes, not what it finds.
 */
function searchLimit(
	combination: HoopPosition[],
	cards: Card[]
): 'cannot-be-shown' | { toBeat?: number[] } {
	const last = cards[MAX_SUGGESTIONS - 1];
	if (!last || isPreferred(combination)) return {};
	const low = isLow(combination);
	if (low === isLow(last.combination)) return { toBeat: last.rank };
	if (!low) return { toBeat: matches(last) ? ANY_MATCH : undefined };
	if (matches(last)) return 'cannot-be-shown';
	// It could also be the closest of the low ones.
	const closestLow = cards.find((card) => isLow(card.combination));
	return { toBeat: closestLow && worseOf(ANY_MATCH, closestLow.rank) };
}

/**
 * The first few cards, with two exceptions. The preferred combinations keep a place if they are at
 * least as close to the target as what they replace. And if nothing matches, so does the closest
 * suggestion with tape low on the hoop, if it is closer than all the others.
 */
function shortlist(cards: Card[]): Card[] {
	const shown = cards.slice(0, MAX_SUGGESTIONS);
	const compareMisses = (a: Card, b: Card) => compareRanks(missOf(a.rank), missOf(b.rank));

	for (const card of cards.slice(MAX_SUGGESTIONS)) {
		if (!isPreferred(card.combination)) continue;
		const i = shown.findLastIndex(({ combination }) => !isPreferred(combination));
		if (compareMisses(card, shown[i]) <= 0) shown[i] = card;
	}
	const closestLow = cards.find(({ combination }) => isLow(combination));
	if (
		closestLow &&
		!shown.includes(closestLow) &&
		shown.every((card) => !matches(card) && compareMisses(closestLow, card) < 0)
	) {
		shown[shown.length - 1] = closestLow;
	}
	return shown.sort(compareCards);
}

interface Found {
	spots: Spot[];
	rank: number[];
}

/** How much work something is to build. */
interface Effort {
	spotCount: number;
	/** How many layers the tallest stack has. A fill has none. */
	layerCount: number;
	stripCount: number;
}

/** A spot to try, or none, and what it adds. */
interface Candidate extends Effort {
	spot?: Spot;
	addition: Addition;
	/** How far tape inside the hoop runs along it from its midpoint. */
	reach: number;
}

const NOTHING: Candidate = {
	addition: { weight: 0, moment: 0, swingweight: 0 },
	reach: 0,
	spotCount: 0,
	layerCount: 0,
	stripCount: 0
};

function candidateFrom(racquet: Racquet, spot: Spot, tape: Tape): Candidate {
	const layers = stripsToCut(spot);
	return {
		spot,
		addition: addedBySpot(racquet, spot, tape),
		reach: spot.zone === 'inside-hoop' ? spot.layers[0] / 2 : 0,
		spotCount: 1,
		layerCount: layers.length,
		stripCount: layers.reduce((total, { count }) => total + count, 0)
	};
}

/** Candidates with the range of what they add, and the least of the rest, to rule all out at once. */
interface Group extends Effort {
	least: Addition;
	most: Addition;
	reach: number;
	/** Two smaller groups, or the only candidate. */
	members: { halves: [Group, Group] } | { candidate: Candidate };
}

/** Halves candidates down to single ones. Works best with similar candidates next to each other. */
function grouped(candidates: Candidate[]): Group {
	if (candidates.length === 1) {
		const [candidate] = candidates;
		const { addition, reach, spotCount, layerCount, stripCount } = candidate;
		const members = { candidate };
		return { least: addition, most: addition, reach, spotCount, layerCount, stripCount, members };
	}
	const half = Math.ceil(candidates.length / 2);
	const a = grouped(candidates.slice(0, half));
	const b = grouped(candidates.slice(half));
	const extremes = (pick: (a: number, b: number) => number, x: Addition, y: Addition) => ({
		weight: pick(x.weight, y.weight),
		moment: pick(x.moment, y.moment),
		swingweight: pick(x.swingweight, y.swingweight)
	});
	return {
		least: extremes(Math.min, a.least, b.least),
		most: extremes(Math.max, a.most, b.most),
		reach: Math.min(a.reach, b.reach),
		spotCount: Math.min(a.spotCount, b.spotCount),
		layerCount: Math.min(a.layerCount, b.layerCount),
		stripCount: Math.min(a.stripCount, b.stripCount),
		members: { halves: [a, b] }
	};
}

/** The room along the hoop between the midpoints of two parts of a suggestion. */
interface Gap {
	parts: [number, number];
	room: number;
}

/** A rank that nothing made of one candidate from each group can beat. Exact for single ones. */
function bestPossibleRank(current: ChangeableSpecs, target: ChangeableSpecs, parts: Group[]): number[] {
	const least: Addition = { weight: 0, moment: 0, swingweight: 0 };
	const most: Addition = { weight: 0, moment: 0, swingweight: 0 };
	const effort: Effort = { spotCount: 0, layerCount: 0, stripCount: 0 };
	for (const part of parts) {
		least.weight += part.least.weight;
		least.moment += part.least.moment;
		least.swingweight += part.least.swingweight;
		most.weight += part.most.weight;
		most.moment += part.most.moment;
		most.swingweight += part.most.swingweight;
		effort.spotCount += part.spotCount;
		effort.layerCount = Math.max(effort.layerCount, part.layerCount);
		effort.stripCount += part.stripCount;
	}
	const low = addToSpecs(current, [{ ...least, weight: most.weight }]);
	const high = addToSpecs(current, [{ ...most, weight: least.weight }]);
	const nearest = (name: SpecName, from: number, to: number) =>
		Math.min(to, Math.max(from, target[name]));
	return rankOf(
		{
			weight: nearest('weight', high.weight, low.weight),
			balance: nearest('balance', low.balance, high.balance),
			swingweight: nearest('swingweight', low.swingweight, high.swingweight)
		},
		target,
		effort
	);
}

/**
 * The best way to take one candidate from each group, without tape overlapping in any of the gaps.
 * Undefined if nothing fits or beats the rank to beat.
 */
function bestOf(
	current: ChangeableSpecs,
	target: ChangeableSpecs,
	groups: Group[],
	gaps: Gap[] = [],
	toBeat?: number[]
): Found | undefined {
	let best: Found | undefined;
	let rankToBeat = toBeat;
	const fits = (parts: Group[]) =>
		gaps.every(({ parts: [a, b], room }) => parts[a].reach + parts[b].reach <= room);
	const canWin = (rank: number[]) => !rankToBeat || isBetter(rank, rankToBeat);

	const search = (parts: Group[], limit: number[]) => {
		const widest = widestOf(parts, target);
		if (widest === undefined) {
			best = {
				spots: parts.flatMap(({ members }) =>
					'candidate' in members && members.candidate.spot ? [members.candidate.spot] : []
				),
				rank: limit
			};
			rankToBeat = limit;
			return;
		}
		const { members } = parts[widest];
		if (!('halves' in members)) return;
		const options = members.halves
			.map((half) => parts.with(widest, half))
			.filter(fits)
			.map((option) => ({ option, limit: bestPossibleRank(current, target, option) }))
			.sort((a, b) => compareRanks(a.limit, b.limit));
		for (const { option, limit } of options) if (canWin(limit)) search(option, limit);
	};
	const limit = bestPossibleRank(current, target, groups);
	if (fits(groups) && canWin(limit)) search(groups, limit);
	return best;
}

/** Which group's candidates differ most in what they add, or undefined if all are single ones. */
function widestOf(parts: Group[], target: ChangeableSpecs): number | undefined {
	let widest: number | undefined;
	let widestRange = -1;
	parts.forEach(({ least, most, members }, i) => {
		if ('candidate' in members) return;
		const range =
			(most.weight - least.weight) / MATCH_TOLERANCE.weight +
			(most.moment - least.moment) / (MATCH_TOLERANCE.balance * target.weight) +
			(most.swingweight - least.swingweight) / MATCH_TOLERANCE.swingweight;
		if (range > widestRange) {
			widest = i;
			widestRange = range;
		}
	});
	return widest;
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
		withoutNoise(balanceAndSwingweightMiss(specs, target)),
		withoutNoise(beyond(weight)),
		spotCount,
		layerCount,
		stripCount,
		Math.hypot(balance, swingweight, weight)
	];
}

/** Keeps floating-point noise from deciding between misses that are really equal. */
const withoutNoise = (miss: number) => Math.round(miss * 1e9) / 1e9;

/** The part of a rank that says how far the specs miss: all zeros for a match. */
const missOf = (rank: number[]) => rank.slice(0, 2);

/** Negative if a is better, like a sort comparison. */
function compareRanks(a: number[], b: number[]): number {
	const i = a.findIndex((value, i) => value !== b[i]);
	return i < 0 ? 0 : a[i] - b[i];
}

/** The rank that is easier to beat. A missing rank is beaten by anything. */
function worseOf(a: number[] | undefined, b: number[] | undefined): number[] | undefined {
	return a && b && (compareRanks(a, b) > 0 ? a : b);
}

function isBetter(rank: number[], best: number[]): boolean {
	return compareRanks(rank, best) < 0;
}
