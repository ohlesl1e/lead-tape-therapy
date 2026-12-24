import { describe, expect, test } from 'vitest';
import { findSuggestions, type Suggestion } from './suggestion-finder';
import {
	resultingSpecs,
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

function suggest(target: ChangeableSpecs): Suggestion[] {
	const outcome = findSuggestions(racquet, target, tape);
	if (outcome.kind !== 'suggestions') throw new Error(`No suggestions: ${outcome.kind}`);
	return outcome.suggestions;
}

/** The hoop position a suggestion uses, or undefined for handle strips alone. */
function hourOf({ spots }: Suggestion) {
	return spots.find((spot): spot is HoopSpot => spot.zone === 'inside-hoop')?.hour;
}

describe('a target reachable with known spots', () => {
	const tip = (stripLength: number): Spot => ({
		zone: 'inside-hoop',
		hour: 12,
		stripCount: 1,
		stripLength
	});
	const pair = (hour: 2 | 3 | 4, stripLength: number, midpoint: number): Spot => ({
		zone: 'inside-hoop',
		hour,
		stripCount: 2,
		stripLength,
		midpoint
	});
	const handle = (stripCount: number, stripLength: number, midpoint: number): Spot => ({
		zone: 'handle',
		stripCount,
		stripLength,
		midpoint
	});

	test.each<{ name: string; spots: Spot[] }>([
		{ name: 'tip and handle', spots: [tip(15), handle(4, 12, 9)] },
		{ name: 'the most tape that fits', spots: [tip(20), handle(8, 16, 10)] },
		{ name: 'tip only', spots: [tip(18)] },
		{ name: '10 and 2, and handle', spots: [pair(2, 15, 57.9), handle(4, 12, 9)] },
		{ name: '3 and 9 only', spots: [pair(3, 20, 51.6)] },
		{ name: '4 and 8, and handle', spots: [pair(4, 18, 45.2), handle(2, 16, 10)] },
		{
			name: "6 o'clock and handle",
			spots: [
				{ zone: 'inside-hoop', hour: 6, stripCount: 1, stripLength: 20 },
				handle(2, 8, 12)
			]
		},
		{ name: 'handle only', spots: [handle(6, 10, 7.5)] }
	])('is matched: $name', ({ spots }) => {
		const target = resultingSpecs(racquet, spots, tape);
		const [suggestion] = suggest(target);
		expect(suggestion.misses).toEqual([]);
		expect(Math.abs(suggestion.specs.weight - target.weight)).toBeLessThanOrEqual(1);
		expect(Math.abs(suggestion.specs.balance - target.balance)).toBeLessThanOrEqual(0.1);
		expect(Math.abs(suggestion.specs.swingweight - target.swingweight)).toBeLessThanOrEqual(1);
		expect(suggestion.spots.length).toBeLessThanOrEqual(spots.length);
	});

	test('is matched with no more handle strips than it needs', () => {
		// About 0.8 to 3 g on the handle will do, and one pair holds up to 3.2 g.
		const [{ spots, misses }] = suggest({ weight: 302, balance: 32, swingweight: 306 });
		expect(misses).toEqual([]);
		expect(spots.map((spot) => spot.stripCount)).toEqual([1, 2]);
	});

	test('reports the specs its rounded strips really give', () => {
		for (const { specs, spots } of suggest({ weight: 306.3, balance: 32.07, swingweight: 305.2 })) {
			expect(specs).toEqual(resultingSpecs(racquet, spots, tape));
		}
	});
});

describe('comparing hoop positions', () => {
	test('gives the best for each, matches before near misses', () => {
		// Tip, 10 and 2, and 3 and 9 can all add 6 kg·cm² with this weight and balance. Lower down it
		// takes more than 20 cm strips.
		const suggestions = suggest({ weight: 306, balance: 32, swingweight: 306 });
		expect(suggestions.map(hourOf).sort()).toEqual([12, 2, 3, 4, 6].sort());
		const missCounts = suggestions.map(({ misses }) => misses.length);
		expect(missCounts[0]).toBe(0);
		expect(missCounts.at(-1)).toBeGreaterThan(0);
		expect(missCounts.lastIndexOf(0)).toBeLessThan(missCounts.findIndex((count) => count > 0));
	});

	test('puts fewer spots first among equal matches', () => {
		// 4 g at 3 and 9 is enough by itself; other positions need handle strips too.
		const target = resultingSpecs(
			racquet,
			[{ zone: 'inside-hoop', hour: 3, stripCount: 2, stripLength: 20, midpoint: 51.6 }],
			tape
		);
		const matches = suggest(target).filter(({ misses }) => misses.length === 0);
		const spotCounts = matches.map(({ spots }) => spots.length);
		expect(new Set(spotCounts)).toEqual(new Set([1, 2]));
		expect(spotCounts).toEqual([...spotCounts].sort());
	});

	test('still offers hoop positions when handle strips alone match', () => {
		// All five hoop positions can match this too, but there are never more than five suggestions.
		const suggestions = suggest({ weight: 303, balance: 31.8, swingweight: 301 });
		expect(suggestions).toHaveLength(5);
		expect(suggestions.every(({ misses }) => misses.length === 0)).toBe(true);
		const hours = suggestions.map(hourOf);
		expect(hours[0]).toBeUndefined();
		expect(new Set(hours).size).toBe(5);
	});

	test('leaves out hoop positions where tape only does harm', () => {
		// The swingweight is already too high, and hoop tape raises it far more than handle strips do.
		const suggestions = suggest({ weight: 306, balance: 31.55, swingweight: 298 });
		expect(suggestions.map(hourOf)).toEqual([undefined]);
	});

	test('keeps every pair off the centreline on a small hoop', () => {
		// Inside a round hoop of radius 9 cm, a pair at 10 and 2 can be 18.85 cm at most.
		const small: Racquet = { ...racquet, hoop: { length: 20, width: 20 } };
		const outcome = findSuggestions(small, { weight: 340, balance: 34, swingweight: 340 }, tape);
		const pairs = 'suggestions' in outcome ? outcome.suggestions.flatMap(({ spots }) => spots) : [];
		expect(pairs.filter((spot) => spot.zone === 'inside-hoop' && spot.hour === 2)).toMatchObject([
			{ stripLength: 18.5 }
		]);
	});
});

describe('a target out of reach', () => {
	test('names the specs that fall short', () => {
		// 40 g is far more than fits, but tape can leave the balance and swingweight alone.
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
		// The longest strips still leave the balance too low. Handle strips would add some of the
		// missing weight, but pull the balance lower still.
		for (const { spots, misses } of suggest({ weight: 340, balance: 32.8, swingweight: 325 })) {
			expect(spots).toMatchObject([{ zone: 'inside-hoop', stripLength: 20 }]);
			expect(misses).toEqual(['weight', 'balance', 'swingweight']);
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
		{ weight: 320, balance: 32.5, swingweight: 331 },
		// Exactly, this needs 317.4, but tape around 46 cm comes within tolerance of all three.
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
