import { describe, expect, test } from 'vitest';
import {
	buildableBumperGuardSpots,
	buildableFills,
	buildableHandleSpots,
	buildableInsideHoopSpots,
	distanceBetween,
	spansTip
} from './tape-layout';

const isMultipleOfHalf = (length: number) => Number.isInteger(length * 2);

describe('buildable hoop spots', () => {
	const racquet = { length: 68.58, hoop: { length: 34, width: 26 } };

	const everyHour = [12, 2, 3, 4, 6] as const;

	test.each(everyHour)("at %d o'clock have strips cut to the half centimetre", (hour) => {
		const lengths = buildableInsideHoopSpots(racquet, hour).flatMap((s) => s.layers);
		expect(lengths.every(isMultipleOfHalf)).toBe(true);
		expect(Math.min(...lengths)).toBe(0.5);
	});

	test.each([
		// The inside of this hoop is a circle of radius 9 cm. From 10 to 2 o'clock is 9 × 2π/3 = 18.85 cm.
		{ hour: 12, longest: 18.5 },
		{ hour: 6, longest: 18.5 },
		// Pairs can meet at the centreline: 60° either side of 2 and 4 o'clock, and 90° of 3.
		{ hour: 2, longest: 18.5 },
		{ hour: 3, longest: 28 },
		{ hour: 4, longest: 18.5 }
	] as const)("at $hour o'clock are as long as the hoop allows", ({ hour, longest }) => {
		const round = { length: 68, hoop: { length: 20, width: 20 } };
		const lengths = buildableInsideHoopSpots(round, hour).flatMap((s) => s.layers);
		expect(Math.max(...lengths)).toBe(longest);
	});

	test.each(everyHour)("at %d o'clock use both rows before stacking up to three layers", (hour) => {
		const spots = buildableInsideHoopSpots(racquet, hour);
		const layouts = new Set(spots.map((s) => `${s.rows} × ${s.layers.length}`));
		expect(layouts).toEqual(new Set(['1 × 1', '2 × 1', '2 × 2', '2 × 3']));
	});

	test.each(everyHour)("at %d o'clock step each layer in by 1 cm at each end", (hour) => {
		const stacks = buildableInsideHoopSpots(racquet, hour).map((s) => s.layers);
		expect(stacks).toContainEqual([20, 18, 16]);
		expect(stacks).toContainEqual([4.5, 2.5, 0.5]);
		for (const layers of stacks) {
			for (let i = 1; i < layers.length; i++) expect(layers[i - 1] - layers[i]).toBe(2);
		}
	});

	test.each([
		// The inside outline is centred 51.58 cm up, and reaches 6.35776 cm above that at 2 o'clock.
		{ hour: 2, midpoint: 57.9 },
		{ hour: 3, midpoint: 51.6 },
		{ hour: 4, midpoint: 45.2 }
	] as const)("at $hour o'clock are pairs with midpoints to the millimetre", ({ hour, midpoint }) => {
		const spots = buildableInsideHoopSpots(racquet, hour);
		expect(new Set(spots.map((s) => 'midpoint' in s && s.midpoint))).toEqual(new Set([midpoint]));
	});

	test.each([2, 4] as const)("in pairs at %d o'clock never cross the centreline", (hour) => {
		// Inside a round hoop of radius 9 cm, the centreline is 9 × π/3 = 9.42 cm along the curve, so
		// strips can be at most 18.85 cm.
		const spots = buildableInsideHoopSpots({ length: 68, hoop: { length: 20, width: 20 } }, hour);
		expect(Math.max(...spots.flatMap((s) => s.layers))).toBe(18.5);
	});
});

describe('buildable spots under the bumper guard', () => {
	const spots = buildableBumperGuardSpots({ length: 68.58, hoop: { length: 34, width: 26 } });
	const lengths = spots.flatMap((s) => s.layers);

	test("are centred on 12 o'clock in one row, up to three layers", () => {
		expect(new Set(spots.map((s) => `${s.zone} ${s.hour}`))).toEqual(new Set(['bumper-guard 12']));
		const layouts = new Set(spots.map((s) => `${s.rows} × ${s.layers.length}`));
		expect(layouts).toEqual(new Set(['1 × 1', '1 × 2', '1 × 3']));
	});

	test('have strips cut to the half centimetre', () => {
		expect(lengths.every(isMultipleOfHalf)).toBe(true);
		expect(Math.min(...lengths)).toBe(0.5);
	});

	test('step each layer in by 1 cm at each end', () => {
		expect(spots.map((s) => s.layers)).toContainEqual([20, 18, 16]);
		for (const { layers } of spots) {
			for (let i = 1; i < layers.length; i++) expect(layers[i - 1] - layers[i]).toBe(2);
		}
	});

	test("stay between 10 and 2 o'clock", () => {
		// Around a circle of radius 9 cm, from 10 to 2 o'clock is 9 × 2π/3 = 18.85 cm.
		const small = buildableBumperGuardSpots({ length: 68, hoop: { length: 18, width: 18 } });
		expect(Math.max(...small.flatMap((s) => s.layers))).toBe(18.5);
	});
});

describe('on a round hoop with an inside radius of 9 cm', () => {
	const round = { length: 68, hoop: { length: 20, width: 20 } };
	const tip = (length: number) =>
		({ zone: 'inside-hoop', hour: 12, rows: 1, layers: [length] }) as const;
	const sides = { zone: 'inside-hoop', hour: 3, rows: 1, layers: [10], midpoint: 58 } as const;

	test('the distance between spots follows the curve, in either order', () => {
		// A quarter turn: 9 × π/2.
		expect(distanceBetween(round, tip(10), sides)).toBeCloseTo(14.137, 3);
		expect(distanceBetween(round, sides, tip(10))).toBeCloseTo(14.137, 3);
	});

	test("only the longest strip on the tip runs from 10 to 2 o'clock", () => {
		expect(spansTip(round, tip(18.5))).toBe(true);
		expect(spansTip(round, tip(18))).toBe(false);
		expect(spansTip(round, sides)).toBe(false);
	});
});

describe('buildable handle spots', () => {
	const spots = buildableHandleSpots();

	test('are mirrored pairs, eight strips at most', () => {
		expect(new Set(spots.map((s) => s.stripCount))).toEqual(new Set([2, 4, 6, 8]));
	});

	test('are cut to the half centimetre', () => {
		expect(spots.every((s) => s.stripLength > 0 && isMultipleOfHalf(s.stripLength))).toBe(true);
	});

	test('stay within 2 to 18 cm above the butt, and can fill it', () => {
		const lowest = Math.min(...spots.map((s) => s.midpoint - s.stripLength / 2));
		const highest = Math.max(...spots.map((s) => s.midpoint + s.stripLength / 2));
		expect(lowest).toBe(2);
		expect(highest).toBe(18);
		expect(spots).toContainEqual({ zone: 'handle', stripCount: 8, stripLength: 16, midpoint: 10 });
	});
});

test('buildable fills go up to 20 g, in half grams', () => {
	const weights = buildableFills().map((s) => s.weight);
	expect(weights).toHaveLength(40);
	expect(weights.slice(0, 2)).toEqual([0.5, 1]);
	expect(Math.max(...weights)).toBe(20);
});
