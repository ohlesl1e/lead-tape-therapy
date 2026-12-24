import { describe, expect, test } from 'vitest';
import type { Hour } from './hoop-geometry';
import { findSuggestions, type AllowedZones, type Suggestion } from './suggestion-finder';
import {
	resultingSpecs,
	stripsToCut,
	type ChangeableSpecs,
	type HoopSpot,
	type Racquet,
	type Spot
} from './specs-calculator';

const tape = { weightPerCm: 0.1 };
const racquet: Racquet = {
	length: 68.58,
	hoop: { length: 34, width: 26 },
	specs: { weight: 300, balance: 32, swingweight: 300 }
};

function suggest(target: ChangeableSpecs, allowed?: AllowedZones): Suggestion[] {
	const outcome = findSuggestions(racquet, target, tape, allowed);
	if (outcome.kind !== 'suggestions') throw new Error(`No suggestions: ${outcome.kind}`);
	return outcome.suggestions;
}

const usesBumperGuard = ({ spots }: Suggestion) =>
	spots.some(({ zone }) => zone === 'bumper-guard');

/** The hoop position a suggestion uses, or undefined if it leaves the hoop alone. */
function positionOf({ spots }: Suggestion): Hour | 'bumper guard' | undefined {
	const hoop = spots.find(
		(spot): spot is HoopSpot => spot.zone === 'inside-hoop' || spot.zone === 'bumper-guard'
	);
	return hoop?.zone === 'bumper-guard' ? 'bumper guard' : hoop?.hour;
}

describe('a target reachable with known spots', () => {
	const centred = (hour: 12 | 6, rows: 1 | 2, ...layers: number[]): Spot => ({
		zone: 'inside-hoop',
		hour,
		rows,
		layers
	});
	const pair = (
		hour: 2 | 3 | 4,
		midpoint: number,
		rows: 1 | 2,
		...layers: number[]
	): Spot => ({ zone: 'inside-hoop', hour, rows, layers, midpoint });
	const handle = (stripCount: number, stripLength: number, midpoint: number): Spot => ({
		zone: 'handle',
		stripCount,
		stripLength,
		midpoint
	});

	const fill = (weight: number): Spot => ({ zone: 'butt-cap', weight });

	test.each<{ name: string; spots: Spot[] }>([
		{ name: 'tip and handle', spots: [centred(12, 1, 15), handle(4, 12, 9)] },
		{ name: 'the most tape that fits', spots: [centred(12, 2, 20, 18, 16), handle(8, 16, 10)] },
		{ name: 'tip only', spots: [centred(12, 1, 18)] },
		{ name: '10 and 2, and handle', spots: [pair(2, 57.9, 1, 15), handle(4, 12, 9)] },
		{ name: '3 and 9 only', spots: [pair(3, 51.6, 1, 20)] },
		{ name: '4 and 8, and handle', spots: [pair(4, 45.2, 1, 18), handle(2, 16, 10)] },
		{ name: "6 o'clock and handle", spots: [centred(6, 1, 20), handle(2, 8, 12)] },
		{ name: 'two rows, and handle', spots: [pair(3, 51.6, 2, 16), handle(4, 12, 9)] },
		{ name: 'stacks only', spots: [pair(4, 45.2, 2, 19, 17, 15)] },
		{ name: 'handle only', spots: [handle(6, 10, 7.5)] },
		{ name: 'butt cap only', spots: [fill(20)] },
		{ name: 'tip and butt cap', spots: [centred(12, 1, 15), fill(9.5)] },
		{ name: 'handle and butt cap', spots: [handle(8, 16, 10), fill(20)] },
		{ name: 'all three', spots: [pair(3, 51.6, 2, 20, 18, 16), handle(8, 16, 10), fill(20)] }
	])('is matched: $name', ({ spots }) => {
		const target = resultingSpecs(racquet, spots, tape);
		const [suggestion] = suggest(target);
		expect(suggestion.misses).toEqual([]);
		expect(Math.abs(suggestion.specs.weight - target.weight)).toBeLessThanOrEqual(1);
		expect(Math.abs(suggestion.specs.balance - target.balance)).toBeLessThanOrEqual(0.1);
		expect(Math.abs(suggestion.specs.swingweight - target.swingweight)).toBeLessThanOrEqual(1);
		expect(suggestion.spots.length).toBeLessThanOrEqual(spots.length);
	});

	test('is matched by stacks when it needs far more tape than single strips hold', () => {
		const heavier: Racquet = { ...racquet, specs: { weight: 300, balance: 31, swingweight: 290 } };
		const target = { weight: 320, balance: 32.5, swingweight: 331 };
		const outcome = findSuggestions(heavier, target, tape);
		const [best] = 'suggestions' in outcome ? outcome.suggestions : [];
		expect(best.misses).toEqual([]);
		expect(best.spots[0]).toMatchObject({ rows: 2, layers: { length: 3 } });
	});

	test('is matched with no more handle strips than it needs', () => {
		// About 0.8 to 3 g on the handle will do, and one pair holds up to 3.2 g.
		const [{ spots, misses }] = suggest(
			{ weight: 302, balance: 32, swingweight: 306 },
			{ buttCap: false }
		);
		expect(misses).toEqual([]);
		expect(spots.map((spot) => stripsToCut(spot).map(({ count }) => count))).toEqual([[1], [2]]);
	});

	test('reports the specs its rounded strips really give', () => {
		for (const { specs, spots } of suggest({ weight: 306.3, balance: 32.07, swingweight: 305.2 })) {
			expect(specs).toEqual(resultingSpecs(racquet, spots, tape));
		}
	});
});

describe('switching off the butt cap', () => {
	const usesFill = ({ spots }: Suggestion) => spots.some(({ zone }) => zone === 'butt-cap');

	test.each([
		{ weight: 312, balance: 31.5, swingweight: 303 },
		{ weight: 330, balance: 30, swingweight: 306 },
		{ weight: 320, balance: 30.3, swingweight: 301 }
	])('removes it from every suggestion: %o', (target) => {
		expect(suggest(target).some(usesFill)).toBe(true);
		expect(suggest(target, { buttCap: false }).some(usesFill)).toBe(false);
	});
});

describe('comparing hoop positions', () => {
	test('gives the best for each, matches before near misses', () => {
		// 10 kg·cm² takes 3 to 4 g near the top of the hoop, inside it or under the bumper guard. From 3
		// and 9 o'clock down it takes over 4 g, which is too heavy.
		const suggestions = suggest({ weight: 303, balance: 32.3, swingweight: 310 });
		expect(suggestions.map(positionOf).slice(0, 3).sort()).toEqual([12, 2, 'bumper guard'].sort());
		expect(suggestions.map(positionOf).slice(3).sort()).toEqual([3, 4]);
		const missCounts = suggestions.map(({ misses }) => misses.length);
		expect(missCounts[0]).toBe(0);
		expect(missCounts.at(-1)).toBeGreaterThan(0);
		expect(missCounts.lastIndexOf(0)).toBeLessThan(missCounts.findIndex((count) => count > 0));
	});

	test('puts fewer spots first among equal matches', () => {
		// 4 g at 3 and 9 is enough by itself; other positions need a second spot too.
		const target = resultingSpecs(
			racquet,
			[{ zone: 'inside-hoop', hour: 3, rows: 1, layers: [20], midpoint: 51.6 }],
			tape
		);
		const matches = suggest(target).filter(({ misses }) => misses.length === 0);
		const spotCounts = matches.map(({ spots }) => spots.length);
		expect(new Set(spotCounts)).toEqual(new Set([1, 2]));
		expect(spotCounts).toEqual([...spotCounts].sort());
	});

	test('puts fewer layers first among equal matches with the same number of spots', () => {
		// The tip needs a second layer, but its single strips in each row still make fewer strips in
		// all than the pairs at 10 and 2. Under the bumper guard there is only one row, so it needs a
		// third.
		const matches = suggest({ weight: 307, balance: 32.2, swingweight: 314 }).filter(
			({ misses }) => misses.length === 0
		);
		const layerCounts = matches.map(({ spots }) => Math.max(...spots.map((s) => stripsToCut(s).length)));
		expect(matches.map(positionOf)).toEqual([2, 12, 'bumper guard']);
		expect(matches.map(({ spots }) => spots.length)).toEqual([2, 2, 2]);
		expect(layerCounts).toEqual([1, 2, 3]);
	});

	test('still offers hoop positions when the hoop can be left alone', () => {
		// All five hoop positions can match this too, but there are never more than five suggestions.
		const suggestions = suggest({ weight: 303, balance: 31.8, swingweight: 301 });
		expect(suggestions).toHaveLength(5);
		expect(suggestions.every(({ misses }) => misses.length === 0)).toBe(true);
		const hours = suggestions.map(positionOf);
		expect(hours[0]).toBeUndefined();
		expect(new Set(hours).size).toBe(5);
	});

	test('leaves out hoop positions where tape only does harm', () => {
		// The swingweight is already too high, and hoop tape raises it far more than handle strips do.
		const suggestions = suggest({ weight: 306, balance: 31.55, swingweight: 298 });
		expect(suggestions.map(positionOf)).toEqual([undefined]);
	});

	test('keeps every pair off the centreline on a small hoop', () => {
		// Inside a round hoop of radius 9 cm, a pair at 10 and 2 can be 18.85 cm at most.
		const small: Racquet = { ...racquet, hoop: { length: 20, width: 20 } };
		const outcome = findSuggestions(small, { weight: 360, balance: 37, swingweight: 400 }, tape);
		const pairs = 'suggestions' in outcome ? outcome.suggestions.flatMap(({ spots }) => spots) : [];
		expect(pairs.filter((spot) => spot.zone === 'inside-hoop' && spot.hour === 2)).toMatchObject([
			{ rows: 2, layers: [18.5, 16.5, 14.5] }
		]);
	});
});

describe('under the bumper guard', () => {
	const bumperGuard = (...layers: number[]): Spot => ({
		zone: 'bumper-guard',
		hour: 12,
		rows: 1,
		layers
	});

	test.each<{ name: string; spots: Spot[] }>([
		{ name: 'a single strip', spots: [bumperGuard(14)] },
		{ name: 'the tallest stack', spots: [bumperGuard(20, 18, 16)] },
		{
			name: 'with handle strips and a fill',
			spots: [
				bumperGuard(18, 16, 14),
				{ zone: 'handle', stripCount: 4, stripLength: 12, midpoint: 9 },
				{ zone: 'butt-cap', weight: 10 }
			]
		}
	])('finds a match when there is one: $name', ({ spots }) => {
		const found = suggest(resultingSpecs(racquet, spots, tape)).filter(usesBumperGuard);
		expect(found).toHaveLength(1);
		expect(found[0].misses).toEqual([]);
		expect(found[0].spots.length).toBeLessThanOrEqual(spots.length);
	});

	test('always has a place, even when five others rank higher', () => {
		// Every position inside the hoop can match this with two spots, and so would the tip have.
		const suggestions = suggest({ weight: 306, balance: 31.9, swingweight: 303 });
		expect(suggestions.map(positionOf)).toEqual([6, 4, 3, 2, 'bumper guard']);
		expect(suggestions.every(({ misses }) => misses.length === 0)).toBe(true);
	});
});

describe('a target out of reach', () => {
	test('names the specs that fall short', () => {
		// 40 g is far more than balances, but tape can leave the balance and swingweight alone.
		const [{ misses }] = suggest({ weight: 340, balance: 32, swingweight: 305 });
		expect(misses).toEqual(['weight']);
	});

	test('puts swingweight and balance ahead of weight', () => {
		// The swingweight needs at least 1.5 g on the hoop. That alone would match the weight, but
		// holding the balance takes more tape on the handle.
		const [{ specs, misses }] = suggest({ weight: 300.5, balance: 32, swingweight: 306 });
		expect(misses).toEqual(['weight']);
		expect(specs.weight).toBeGreaterThan(302);
	});

	test('never gives up balance to gain weight', () => {
		// The fullest stacks still leave the balance too low. Handle strips would add some of the
		// missing weight, but pull the balance lower still.
		for (const suggestion of suggest({ weight: 370, balance: 36, swingweight: 420 })) {
			const rows = usesBumperGuard(suggestion) ? 1 : 2;
			expect(positionOf(suggestion)).toBeDefined();
			expect(suggestion.spots).toMatchObject([{ rows, layers: [20, 18, 16] }]);
			expect(suggestion.misses).toEqual(['weight', 'balance', 'swingweight']);
		}
	});
});

describe('why a target is out of reach', () => {
	const lighter: Racquet = {
		length: 68.58,
		hoop: { length: 34.5, width: 27 },
		specs: { weight: 300, balance: 31, swingweight: 290 }
	};
	const reachOf = (target: ChangeableSpecs) => {
		const outcome = findSuggestions(lighter, target, tape);
		return 'reach' in outcome ? outcome.reach : undefined;
	};

	test('no tape anywhere gives so little swingweight for that weight and balance', () => {
		// 20 g has to average 55 cm above the butt. All of it at 55 cm adds 0.02 × 45² = 40.5, and any
		// other arrangement adds more.
		const reach = reachOf({ weight: 320, balance: 32.5, swingweight: 314 });
		expect(reach).toEqual({ kind: 'too-little-swingweight', least: expect.closeTo(330.5, 6) });
	});

	test('no tape anywhere gives so much swingweight for that weight and balance', () => {
		// The most comes from splitting the 20 g between the butt and the very end of the racquet:
		// 16.0397 g at 68.58 cm and 3.9603 g at 0 cm add 55.0425 + 0.3960.
		const reach = reachOf({ weight: 320, balance: 32.5, swingweight: 360 });
		expect(reach).toEqual({ kind: 'too-much-swingweight', most: expect.closeTo(345.439, 2) });
	});

	test('the added weight could not move the balance that far from anywhere', () => {
		// 5 g would have to sit 153.5 cm above the butt.
		const reach = reachOf({ weight: 305, balance: 33, swingweight: 300 });
		expect(reach).toEqual({ kind: 'balance-too-far' });
	});

	test('is not given when a suggestion matches', () => {
		expect(reachOf({ weight: 302, balance: 31.1, swingweight: 294 })).toBeUndefined();
	});

	test.each([
		// 40 g around 55 cm, but the fullest stacks at one position hold 21.6 g.
		{ weight: 340, balance: 33.8, swingweight: 371 },
		// Exactly, this needs 317.4, but 19 g around 46 cm comes within tolerance of all three. It
		// would have to be bunched closer together than strips of 20 cm at most allow.
		{ weight: 320, balance: 32, swingweight: 314 }
	])('tape somewhere could do it, but not in this layout: %o', (target) => {
		expect(reachOf(target)).toEqual({ kind: 'beyond-this-layout' });
	});
});

describe('no tape to suggest', () => {
	test('a target lighter than the racquet is rejected', () => {
		const target = { weight: 299.5, balance: 32, swingweight: 300 };
		expect(findSuggestions(racquet, target, tape)).toEqual({ kind: 'target-lighter' });
	});

	test('a racquet already at the target needs none', () => {
		expect(findSuggestions(racquet, racquet.specs, tape)).toEqual({ kind: 'already-matches' });
	});

	test('a target tape could only move away from gets none', () => {
		const target = { weight: 300, balance: 32, swingweight: 280 };
		expect(findSuggestions(racquet, target, tape)).toEqual({
			kind: 'tape-cannot-help',
			misses: ['swingweight'],
			reach: { kind: 'too-little-swingweight', least: 300 }
		});
	});
});
