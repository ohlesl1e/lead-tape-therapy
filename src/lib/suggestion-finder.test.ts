import { describe, expect, test } from 'vitest';
import { findSuggestion } from './suggestion-finder';
import { resultingSpecs, type Racquet, type ChangeableSpecs, type Spot } from './specs-calculator';

const tape = { weightPerCm: 0.1 };
const racquet: Racquet = {
	length: 68.58,
	hoop: { length: 34, width: 26 },
	specs: { weight: 300, balance: 32, swingweight: 300 }
};

function suggest(target: ChangeableSpecs) {
	const outcome = findSuggestion(racquet, target, tape);
	if (outcome.kind !== 'suggestion') throw new Error(`No suggestion: ${outcome.kind}`);
	return outcome;
}

describe('a target reachable with known spots', () => {
	const tip = (stripLength: number): Spot => ({ zone: 'inside-hoop', stripCount: 1, stripLength });
	const handle = (stripCount: number, stripLength: number, midpoint: number): Spot => ({
		zone: 'handle',
		stripCount,
		stripLength,
		midpoint
	});

	test.each([
		{ name: 'tip and handle', spots: [tip(15), handle(4, 12, 9)] },
		{ name: 'the most tape that fits', spots: [tip(20), handle(8, 16, 10)] },
		{ name: 'tip only', spots: [tip(18)] },
		{ name: 'handle only', spots: [handle(6, 10, 7.5)] }
	])('is matched: $name', ({ spots }) => {
		const target = resultingSpecs(racquet, spots, tape);
		const suggestion = suggest(target);
		expect(suggestion.misses).toEqual([]);
		expect(Math.abs(suggestion.specs.weight - target.weight)).toBeLessThanOrEqual(1);
		expect(Math.abs(suggestion.specs.balance - target.balance)).toBeLessThanOrEqual(0.1);
		expect(Math.abs(suggestion.specs.swingweight - target.swingweight)).toBeLessThanOrEqual(1);
		expect(suggestion.spots.length).toBeLessThanOrEqual(spots.length);
	});

	test('is matched with no more handle strips than it needs', () => {
		// About 0.8 to 3 g on the handle will do, and one pair holds up to 3.2 g.
		const { spots, misses } = suggest({ weight: 302, balance: 32, swingweight: 306 });
		expect(misses).toEqual([]);
		expect(spots.map((spot) => spot.stripCount)).toEqual([1, 2]);
	});

	test('reports the specs its rounded strips really give', () => {
		const suggestion = suggest({ weight: 306.3, balance: 32.07, swingweight: 305.2 });
		expect(suggestion.specs).toEqual(resultingSpecs(racquet, suggestion.spots, tape));
	});
});

describe('a target out of reach', () => {
	test('names the specs that fall short', () => {
		// 40 g is far more than fits, but tape can leave the balance and swingweight alone.
		const { misses } = suggest({ weight: 340, balance: 32, swingweight: 305 });
		expect(misses).toEqual(['weight']);
	});

	test('puts swingweight and balance ahead of weight', () => {
		// The swingweight needs at least 1.5 g at the tip. That alone would match the weight, but
		// holding the balance takes more tape on the handle.
		const { specs, misses } = suggest({ weight: 300.5, balance: 32, swingweight: 306 });
		expect(misses).toEqual(['weight']);
		expect(specs.weight).toBeGreaterThan(302);
	});
});

describe('a target out of reach on every spec', () => {
	test('never gives up balance to gain weight', () => {
		// The longest tip strip still leaves the balance too low. Handle strips would add some of the
		// missing weight, but pull the balance lower still.
		const { spots, misses } = suggest({ weight: 340, balance: 32.5, swingweight: 310 });
		expect(spots).toEqual([{ zone: 'inside-hoop', stripCount: 1, stripLength: 20 }]);
		expect(misses).toEqual(['weight', 'balance', 'swingweight']);
	});
});

describe('no tape to suggest', () => {
	test('a target lighter than the racquet is rejected', () => {
		const target = { weight: 299.5, balance: 32, swingweight: 300 };
		expect(findSuggestion(racquet, target, tape)).toEqual({ kind: 'target-lighter' });
	});

	test('a racquet already at the target needs none', () => {
		expect(findSuggestion(racquet, racquet.specs, tape)).toEqual({ kind: 'already-matches' });
	});

	test('a target tape could only move away from gets none', () => {
		const target = { weight: 300, balance: 32, swingweight: 280 };
		expect(findSuggestion(racquet, target, tape)).toEqual({
			kind: 'tape-cannot-help',
			misses: ['swingweight']
		});
	});
});
