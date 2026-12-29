import {
	COMBINED_PAIRS_STEP,
	CUT_LENGTH_STEP,
	MATCH_TOLERANCE,
	MIN_COMBINED_STRIP_LENGTH
} from './assumptions';
import type { Hour } from './hoop-geometry';
import {
	addedBySpot,
	addToSpecs,
	resultingSpecs,
	stripsToCut,
	SWINGWEIGHT_AXIS,
	swingweightLimits,
	type Addition,
	type Racquet,
	type ChangeableSpecs,
	type HoopPlace,
	type HoopSpot,
	type InsideHoopSpot,
	type Spot,
	type Tape
} from './specs-calculator';
import {
	buildableBumperGuardSpots,
	buildableFills,
	buildableHandleSpots,
	buildableInsideHoopSpots,
	buildableSpotsAt,
	heightAboveClock,
	midpointFromTip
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

const MAX_SUGGESTIONS = 10;

/** How many to show first. The rest are for players who ask for more. */
export const FIRST_SUGGESTIONS = 5;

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

	const candidatesFrom = candidateMaker(racquet, target, tape);
	const offHoop = groupOffHoop(candidatesFrom, allowed);
	const hoopSpots = new Map(
		HOOP_POSITIONS.map((position) => [
			position,
			groupOnHoop(candidatesFrom, buildableAround(racquet, position))
		])
	);
	const partsOf = (combination: HoopPosition[]) =>
		partsToSearch(combination, (position) => hoopSpots.get(position)!, offHoop);

	const withoutHoopTape = bestOf(racquet.specs, target, [offHoop.handleOrNot, offHoop.fillOrNot])!;
	const cards: Card[] = [];
	if (withoutHoopTape.spots.length > 0) cards.push({ ...withoutHoopTape, combination: [] });
	for (const combination of COMBINATIONS) {
		const parts = partsOf(combination);
		if (!parts) continue;
		const limit = searchLimit(combination, cards);
		if (limit === 'cannot-be-shown') continue;
		const found = bestOf(racquet.specs, target, parts, limit.toBeat);
		// Leave out near misses where tape on the hoop brings the racquet no closer to the target.
		if (!found) continue;
		const gain = compareRanks(missOf(withoutHoopTape.rank), missOf(found.rank));
		if (gain < 0 || (gain === 0 && !matches(found))) continue;
		cards.push({ ...found, combination });
		cards.sort(compareCards);
	}

	const suggestions = shortlist(cards).map(({ spots }) => suggestionOf(racquet, target, tape, spots));

	if (suggestions.length === 0) {
		return { kind: 'tape-cannot-help', misses: currentMisses, reach: reachOf(racquet, target) };
	}
	return suggestions[0].misses.length === 0
		? { kind: 'suggestions', suggestions }
		: { kind: 'suggestions', suggestions, reach: reachOf(racquet, target) };
}

/** With the specs always worked out from the rounded strips. */
function suggestionOf(
	racquet: Racquet,
	target: ChangeableSpecs,
	tape: Tape,
	spots: Spot[]
): Suggestion {
	const specs = resultingSpecs(racquet, spots, tape);
	return { spots, specs, misses: missedSpecs(specs, target) };
}

/**
 * The closest suggestion with one of its spots inside the hoop moved to another place. Everything
 * else is worked out again around it, except that the other hoop positions stay in use. So the spot
 * can't move to one of those.
 */
export function moveHoopSpot(
	racquet: Racquet,
	target: ChangeableSpecs,
	tape: Tape,
	{ spots }: Suggestion,
	moving: InsideHoopSpot,
	place: HoopPlace,
	allowed: AllowedZones = { buttCap: true }
): Suggestion {
	const others = spots
		.filter((spot) => spot !== moving)
		.flatMap((spot): HoopPosition[] => {
			if (spot.zone === 'bumper-guard') return ['bumper-guard'];
			return spot.zone === 'inside-hoop' ? [spot.hour] : [];
		});
	const combination = HOOP_POSITIONS.filter(
		(position) => position === place.hour || others.includes(position)
	);
	const candidatesFrom = candidateMaker(racquet, target, tape);
	const offHoop = groupOffHoop(candidatesFrom, allowed);
	const search = (minCombinedLength: number) => {
		const groupsAt = (position: HoopPosition) =>
			groupOnHoop(
				candidatesFrom,
				position === place.hour
					? buildableSpotsAt(racquet, place)
					: buildableAround(racquet, position),
				minCombinedLength
			);
		const parts = partsToSearch(combination, groupsAt, offHoop);
		return parts && bestOf(racquet.specs, target, parts);
	};
	// Next to another spot there may only be room for shorter strips than would be worth suggesting.
	const found = search(MIN_COMBINED_STRIP_LENGTH) ?? search(CUT_LENGTH_STEP);
	if (!found) throw new Error('The other hoop positions leave no room for this place');
	return suggestionOf(racquet, target, tape, found.spots);
}

/** The ways to use a hoop position, grouped for searching. */
interface HoopGroups {
	/** With no other hoop position. */
	alone: Group;
	/** With others, and with others where more than one is a pair. Undefined if there are none. */
	combined?: Group;
	withPairs?: Group;
}

function buildableAround(racquet: Racquet, position: HoopPosition): HoopSpot[] {
	return position === 'bumper-guard'
		? buildableBumperGuardSpots(racquet)
		: buildableInsideHoopSpots(racquet, position);
}

function groupOnHoop(
	candidatesFrom: CandidateMaker,
	spots: HoopSpot[],
	minCombinedLength = MIN_COMBINED_STRIP_LENGTH
): HoopGroups {
	const candidates = candidatesFrom(spots);
	const combinable = candidates.filter((_, i) => spots[i].layers[0] >= minCombinedLength);
	const isOnStep = (value: number) => value % COMBINED_PAIRS_STEP === 0;
	// When there is only one place to try, it doesn't have to be on the step.
	const isOnePlace = new Set(spots.map((spot) => ('midpoint' in spot ? spot.midpoint : 0))).size === 1;
	const withPairs = combinable.filter(({ spot, shift }) => {
		if (!spot || !('layers' in spot)) return false;
		const isPlaceTried =
			isOnePlace || shift === 0 || ('midpoint' in spot && isOnStep(spot.midpoint));
		return isPlaceTried && isOnStep(spot.layers[0]);
	});
	return {
		alone: grouped(candidates),
		combined: combinable.length > 0 ? grouped(combinable) : undefined,
		withPairs: withPairs.length > 0 ? grouped(withPairs) : undefined
	};
}

/** Handle strips and a fill, both optional. */
interface OffHoopGroups {
	handleOrNot: Group;
	fillOrNot: Group;
	/** For when there is only one spot left. */
	oneOrNot: Group;
}

function groupOffHoop(candidatesFrom: CandidateMaker, allowed: AllowedZones): OffHoopGroups {
	const handles = candidatesFrom(buildableHandleSpots());
	const fills = allowed.buttCap ? candidatesFrom(buildableFills()) : [];
	return {
		handleOrNot: grouped([NOTHING, ...handles]),
		fillOrNot: grouped([NOTHING, ...fills]),
		oneOrNot: grouped([NOTHING, ...fills, ...handles])
	};
}

/** What to choose from for each spot. Undefined if the hoop has no room for the combination. */
function partsToSearch(
	combination: HoopPosition[],
	groupsAt: (position: HoopPosition) => HoopGroups,
	{ handleOrNot, fillOrNot, oneOrNot }: OffHoopGroups
): Group[] | undefined {
	const used = combination.map(groupsAt);
	if (used.length === 1) return [used[0].alone, handleOrNot, fillOrNot];
	const pairs = combination.filter((position) => position === 2 || position === 3 || position === 4);
	const hoop = used.flatMap(
		({ combined, withPairs }) => (pairs.length > 1 ? withPairs : combined) ?? []
	);
	if (hoop.length < used.length) return undefined;
	return hoop.length < MAX_SPOTS ? [...hoop, oneOrNot] : hoop;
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
 * The first few cards and then the rest, with two exceptions to their order. The preferred
 * combinations are among the first if they are at least as close to the target as what they replace.
 * And if nothing matches, so is the closest suggestion with tape low on the hoop, if it is closer
 * than all the others.
 */
function shortlist(cards: Card[]): Card[] {
	const first = cards.slice(0, FIRST_SUGGESTIONS);
	const compareMisses = (a: Card, b: Card) => compareRanks(missOf(a.rank), missOf(b.rank));

	for (const card of cards.slice(FIRST_SUGGESTIONS)) {
		if (!isPreferred(card.combination)) continue;
		const i = first.findLastIndex(({ combination }) => !isPreferred(combination));
		if (compareMisses(card, first[i]) <= 0) first[i] = card;
	}
	const closestLow = cards.find(({ combination }) => isLow(combination));
	if (
		closestLow &&
		!first.includes(closestLow) &&
		first.every((card) => !matches(card) && compareMisses(closestLow, card) < 0)
	) {
		first[first.length - 1] = closestLow;
	}
	const rest = cards.filter((card) => !first.includes(card));
	return [...first.sort(compareCards), ...rest].slice(0, MAX_SUGGESTIONS);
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
	/** How far spots are from their exact clock positions, added up, in cm. */
	shift: number;
}

/** A spot to try, or none, and what it adds. */
interface Candidate extends Effort {
	spot?: Spot;
	addition: Addition;
	/** How scattered it is around each of the heights that are checked. */
	scatter: number[];
	/** The stretch it covers inside the hoop, if any, to keep tape from overlapping. */
	stretch?: Stretch;
}

/** Where tape starts and ends on one side of the hoop, in cm along the curve from the tip. */
interface Stretch {
	start: number;
	end: number;
}

const NOTHING: Candidate = {
	addition: { weight: 0, moment: 0, swingweight: 0 },
	scatter: [],
	spotCount: 0,
	layerCount: 0,
	stripCount: 0,
	shift: 0
};

type CandidateMaker = (spots: Spot[]) => Candidate[];

/** Makes candidates, measuring each length at each place on the hoop only once. */
function candidateMaker(
	racquet: Racquet,
	target: ChangeableSpecs,
	tape: Tape
): CandidateMaker {
	const measured = new Map<string, Addition>();
	const additionOfLayer = (spot: HoopSpot, length: number): Addition => {
		const height = 'midpoint' in spot ? spot.midpoint : spot.hour;
		const key = `${spot.zone} ${spot.hour} ${height} ${length}`;
		const known = measured.get(key);
		if (known) return known;
		const addition = addedBySpot(racquet, { ...spot, layers: [length] }, tape);
		measured.set(key, addition);
		return addition;
	};
	const additionOf = (spot: Spot): Addition => {
		if (!('layers' in spot)) return addedBySpot(racquet, spot, tape);
		const total: Addition = { weight: 0, moment: 0, swingweight: 0 };
		for (const length of spot.layers) {
			const layer = additionOfLayer(spot, length);
			total.weight += layer.weight;
			total.moment += layer.moment;
			total.swingweight += layer.swingweight;
		}
		return total;
	};
	const heights = scatterHeights(racquet.specs, target);
	const midpoints = new Map<string, number>();
	const stretchOf = (spot: Spot): Stretch | undefined => {
		if (spot.zone !== 'inside-hoop') return undefined;
		const key = 'midpoint' in spot ? `${spot.midpoint} cm` : `${spot.hour} o'clock`;
		const midpoint = midpoints.get(key) ?? midpointFromTip(racquet, spot);
		midpoints.set(key, midpoint);
		return { start: midpoint - spot.layers[0] / 2, end: midpoint + spot.layers[0] / 2 };
	};
	return (spots) =>
		spots.map((spot) => {
			const layers = stripsToCut(spot);
			const addition = additionOf(spot);
			return {
				spot,
				addition,
				scatter: heights.map((height) => scatterOf(addition, height)),
				stretch: stretchOf(spot),
				spotCount: 1,
				layerCount: layers.length,
				stripCount: layers.reduce((total, { count }) => total + count, 0),
				shift: 'layers' in spot ? Math.abs(heightAboveClock(racquet, spot)) : 0
			};
		});
}

/** Candidates with the range of what they add, and the least of the rest, to rule all out at once. */
interface Group extends Effort {
	least: Addition;
	most: Addition;
	/** The least around each height. Empty for nothing at all. */
	scatter: number[];
	/** The latest start and earliest end of any, so those that leave the most room. */
	stretch?: Stretch;
	/** Two smaller groups, or the only candidate. */
	members: { halves: [Group, Group] } | { candidate: Candidate };
}

/** Halves candidates down to single ones. Works best with similar candidates next to each other. */
function grouped(candidates: Candidate[]): Group {
	if (candidates.length === 1) {
		const [candidate] = candidates;
		const { addition, scatter, stretch, spotCount, layerCount, stripCount, shift } = candidate;
		const members = { candidate };
		const effort = { spotCount, layerCount, stripCount, shift };
		return { least: addition, most: addition, scatter, stretch, ...effort, members };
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
		// Without tape or a fill there is no scatter.
		scatter:
			a.scatter.length && b.scatter.length
				? a.scatter.map((value, i) => Math.min(value, b.scatter[i]))
				: [],
		stretch: a.stretch &&
			b.stretch && {
				start: Math.max(a.stretch.start, b.stretch.start),
				end: Math.min(a.stretch.end, b.stretch.end)
			},
		spotCount: Math.min(a.spotCount, b.spotCount),
		layerCount: Math.min(a.layerCount, b.layerCount),
		stripCount: Math.min(a.stripCount, b.stripCount),
		shift: Math.min(a.shift, b.shift),
		members: { halves: [a, b] }
	};
}

/**
 * The heights to check scatter around: the average that the added weight needs to reach the target,
 * and a spread of others in case nothing does. More heights rule out more, but take longer to check.
 */
function scatterHeights(current: ChangeableSpecs, target: ChangeableSpecs): number[] {
	const weight = Math.max(target.weight - current.weight, MATCH_TOLERANCE.weight);
	const needed = (target.weight * target.balance - current.weight * current.balance) / weight;
	return [Math.min(70, Math.max(SWINGWEIGHT_AXIS, needed)), 25, 35, 45, 50, 55, 60, 65];
}

/**
 * How widely an addition is scattered around a height: its weight times the mean squared distance
 * from there, in g·cm². It adds up over spots, and never cancels out.
 */
function scatterOf({ weight, moment, swingweight }: Addition, height: number): number {
	const above = height - SWINGWEIGHT_AXIS;
	return swingweight * 1000 - 2 * above * (moment - SWINGWEIGHT_AXIS * weight) + above ** 2 * weight;
}

/** How much scatter around a height still leaves balance and swingweight within tolerance. */
interface ScatterLimit {
	/** For no added weight, and the change for each gram. */
	base: number;
	perGram: number;
	/** How much more is allowed for each tolerance the balance misses by, for each gram in total. */
	perBalanceMiss: number;
}

function scatterLimits(current: ChangeableSpecs, target: ChangeableSpecs): ScatterLimit[] {
	const balance = target.balance - MATCH_TOLERANCE.balance;
	const swingweight = target.swingweight + MATCH_TOLERANCE.swingweight - current.swingweight;
	const allowed = (weight: number, height: number) => {
		const moment = (current.weight + weight) * balance - current.weight * current.balance;
		return scatterOf({ weight, moment, swingweight }, height);
	};
	return scatterHeights(current, target).map((height) => ({
		// The extra is for floating-point noise.
		base: allowed(0, height) + 1e-3,
		perGram: allowed(1, height) - allowed(0, height),
		perBalanceMiss: 2 * MATCH_TOLERANCE.balance * (height - SWINGWEIGHT_AXIS)
	}));
}

/**
 * The least that balance and swingweight together can miss by, given how scattered tape is. For the
 * balance to be high enough and the swingweight low enough, tape has to be bunched together. This
 * rules out the right totals in the wrong places long before the range of each spec does.
 */
function missFromScatter(
	current: ChangeableSpecs,
	limits: ScatterLimit[],
	parts: Group[],
	leastWeight: number,
	mostWeight: number
): number {
	let miss = 0;
	for (let i = 0; i < limits.length; i++) {
		const { base, perGram, perBalanceMiss } = limits[i];
		let scatter = 0;
		for (const part of parts) if (part.scatter.length > 0) scatter += part.scatter[i];
		const allowed = base + perGram * (perGram > 0 ? mostWeight : leastWeight);
		if (scatter <= allowed) continue;
		const forBalance = (current.weight + mostWeight) * perBalanceMiss;
		const forSwingweight = 1000 * MATCH_TOLERANCE.swingweight;
		// The least total miss splits it between the two in proportion to what each allows.
		miss = Math.max(miss, (scatter - allowed) / Math.hypot(forBalance, forSwingweight));
	}
	return miss;
}

/** Whether tape inside the hoop can go on without overlapping. Parts are in order from the tip. */
function canFit(parts: Group[]): boolean {
	let covered = -Infinity;
	for (const { stretch } of parts) {
		if (!stretch) continue;
		if (stretch.start < covered) return false;
		covered = stretch.end;
	}
	return true;
}

/** A rank that nothing made of one candidate from each group can beat. Exact for single ones. */
function bestPossibleRank(
	current: ChangeableSpecs,
	target: ChangeableSpecs,
	limits: ScatterLimit[],
	parts: Group[],
	toBeat?: number[]
): number[] {
	const least: Addition = { weight: 0, moment: 0, swingweight: 0 };
	const most: Addition = { weight: 0, moment: 0, swingweight: 0 };
	const effort: Effort = { spotCount: 0, layerCount: 0, stripCount: 0, shift: 0 };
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
		effort.shift += part.shift;
	}
	const low = addToSpecs(current, [{ ...least, weight: most.weight }]);
	const high = addToSpecs(current, [{ ...most, weight: least.weight }]);
	const nearest = (name: SpecName, from: number, to: number) =>
		Math.min(to, Math.max(from, target[name]));
	const rank = rankOf(
		{
			weight: nearest('weight', high.weight, low.weight),
			balance: nearest('balance', low.balance, high.balance),
			swingweight: nearest('swingweight', low.swingweight, high.swingweight)
		},
		target,
		effort
	);
	// The next check takes longer, so skip it if this is enough to rule them out.
	if (toBeat && !isBetter(rank, toBeat)) return rank;
	const miss = missFromScatter(current, limits, parts, least.weight, most.weight);
	if (miss > rank[0]) rank[0] = inSteps(miss);
	return rank;
}

/**
 * The best way to take one candidate from each group, without tape overlapping.
 * Undefined if nothing fits or beats the rank to beat.
 */
function bestOf(
	current: ChangeableSpecs,
	target: ChangeableSpecs,
	groups: Group[],
	toBeat?: number[]
): Found | undefined {
	let best: Found | undefined;
	let rankToBeat = toBeat;
	const limits = scatterLimits(current, target);
	const canWin = (rank: number[]) => !rankToBeat || isBetter(rank, rankToBeat);
	/** Whether tape is too scattered to match balance and swingweight at a weight that would win. */
	const isTooScattered = (parts: Group[]) => {
		if (!rankToBeat || rankToBeat[0] > 0) return false;
		const reach = (1 + rankToBeat[1]) * MATCH_TOLERANCE.weight;
		const added = target.weight - current.weight;
		const least = parts.reduce((total, part) => total + part.least.weight, 0);
		const most = parts.reduce((total, part) => total + part.most.weight, 0);
		return missFromScatter(current, limits, parts, Math.max(least, added - reach), Math.min(most, added + reach)) > 0;
	};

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
			.filter(canFit)
			.map((option) => ({ option, limit: bestPossibleRank(current, target, limits, option, rankToBeat) }))
			.filter(({ option, limit }) => canWin(limit) && !isTooScattered(option))
			.sort((a, b) => compareRanks(a.limit, b.limit));
		for (const { option, limit } of options) if (canWin(limit) && !isTooScattered(option)) search(option, limit);
	};
	const limit = bestPossibleRank(current, target, limits, groups);
	if (canFit(groups) && canWin(limit)) search(groups, limit);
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
 * far weight misses, then fewer spots, then fewer layers, then fewer strips to cut, then nearer
 * the exact clock positions, then closeness within tolerance.
 */
function rankOf(
	specs: ChangeableSpecs,
	target: ChangeableSpecs,
	{ spotCount, layerCount, stripCount, shift }: Effort
): number[] {
	const weight = distance(specs, target, 'weight');
	const balance = distance(specs, target, 'balance');
	const swingweight = distance(specs, target, 'swingweight');
	return [
		inSteps(balanceAndSwingweightMiss(specs, target)),
		inSteps(beyond(weight)),
		spotCount,
		layerCount,
		stripCount,
		withoutNoise(shift),
		Math.hypot(balance, swingweight, weight)
	];
}

/** Keeps floating-point noise from deciding between values that are really equal. */
const withoutNoise = (value: number) => Math.round(value * 1e9) / 1e9;

/**
 * Misses are compared in steps of a tenth of a tolerance, such as 0.1 g, or of about a tenth of the
 * miss once that is more, up to a whole tolerance. So the simpler of two near misses wins unless the
 * other is noticeably closer. Only a match counts as no miss at all.
 */
function inSteps(miss: number): number {
	if (miss <= 1) return Math.ceil(withoutNoise(miss * 10)) / 10;
	if (miss > 10) return Math.ceil(withoutNoise(miss));
	return 1.1 ** Math.ceil(withoutNoise(Math.log(miss) / Math.log(1.1)));
}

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
