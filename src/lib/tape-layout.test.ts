import { describe, expect, test, vi } from 'vitest';
import type { Frame } from './specs-calculator';
import {
	buildableBumperGuardSpots,
	buildableFills,
	buildableHandleSpots,
	buildableInsideHoopSpots,
	heightAboveClock,
	hoopPlaces,
	midpointFromTip,
	spansTip
} from './tape-layout';

// Widest halfway, a standard hoop that is as long as it is wide is a circle, which has exact answers.
vi.mock('./assumptions', async (original) => ({
	...(await original<typeof import('./assumptions')>()),
	WIDEST_FROM_TIP: { standard: 0.5, isometric: 0.43 }
}));

const isMultipleOfHalf = (length: number) => Number.isInteger(length * 2);

describe('buildable hoop spots', () => {
	const racquet: Frame = { length: 68.58, hoop: { shape: 'standard', length: 34, width: 26 } };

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
		// Pairs can meet at the centreline. The nearest to 3 o'clock around 2 is at 60.5 cm, or 73.87°
		// from the tip: 2 × 9 × 1.2893 = 23.21 cm. At 3 o'clock it is 90° either way.
		{ hour: 2, longest: 23 },
		{ hour: 3, longest: 28 },
		{ hour: 4, longest: 23 }
	] as const)("at $hour o'clock are as long as the hoop allows", ({ hour, longest }) => {
		const round: Frame = { length: 68, hoop: { shape: 'standard', length: 20, width: 20 } };
		const lengths = buildableInsideHoopSpots(round, hour).flatMap((s) => s.layers);
		expect(Math.max(...lengths)).toBe(longest);
	});

	test.each(everyHour)("at %d o'clock always use both rows, with up to three layers", (hour) => {
		const spots = buildableInsideHoopSpots(racquet, hour);
		const layouts = new Set(spots.map((s) => `${s.rows} × ${s.layers.length}`));
		expect(layouts).toEqual(new Set(['2 × 1', '2 × 2', '2 × 3']));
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
		// The inside is a circle of radius 9 cm around 58 cm up, so the height at an angle from the
		// tip is 58 + 9 × cos(angle). Halfway to the next positions is 15° either side.
		{ hour: 2, exact: 62.5, lowest: 60.33, highest: 64.36 },
		{ hour: 3, exact: 58, lowest: 55.67, highest: 60.33 },
		{ hour: 4, exact: 53.5, lowest: 51.64, highest: 55.67 }
	] as const)(
		"at $hour o'clock are pairs up to halfway to the next positions",
		({ hour, exact, lowest, highest }) => {
			const round: Frame = { length: 68, hoop: { shape: 'standard', length: 20, width: 20 } };
			const spots = buildableInsideHoopSpots(round, hour);
			const midpoints = [...new Set(spots.map((s) => ('midpoint' in s ? s.midpoint : NaN)))];
			expect(midpoints).toContain(exact);
			expect(midpoints.every(isMultipleOfHalf)).toBe(true);
			expect(Math.min(...midpoints)).toBe(Math.ceil(lowest * 2) / 2);
			expect(Math.max(...midpoints)).toBe(Math.floor(highest * 2) / 2);
		}
	);

	test('include the exact clock position to the millimetre', () => {
		// The inside outline is centred 51.58 cm up, and reaches 6.35776 cm above that at 2 o'clock.
		const spots = buildableInsideHoopSpots(racquet, 2);
		expect(spots.some((s) => 'midpoint' in s && s.midpoint === 57.9)).toBe(true);
	});


	test.each([2, 4] as const)("in pairs at %d o'clock never cross the centreline", (hour) => {
		// The inside of this hoop is a circle of radius 9 cm around 58 cm up.
		for (const spot of buildableInsideHoopSpots({ length: 68, hoop: { shape: 'standard', length: 20, width: 20 } }, hour)) {
			const angle = Math.acos(((spot as { midpoint: number }).midpoint - 58) / 9);
			const toCentreline = 9 * Math.min(angle, Math.PI - angle);
			expect(spot.layers[0] / 2).toBeLessThanOrEqual(toCentreline + 1e-3);
		}
	});
});

test('places for a spot inside the hoop run down from the tip to 6 o\'clock', () => {
	// The inside is a circle of radius 9 cm around 58 cm up. Pairs reach from 4:30 to 1:30.
	const round: Frame = { length: 68, hoop: { shape: 'standard', length: 20, width: 20 } };
	const places = hoopPlaces(round);
	expect(places[0]).toEqual({ hour: 12 });
	expect(places.at(-1)).toEqual({ hour: 6 });
	const midpoints = places.flatMap((place) => ('midpoint' in place ? place.midpoint : []));
	expect(midpoints).toHaveLength(places.length - 2);
	expect(midpoints).toEqual([...new Set(midpoints)].sort((a, b) => b - a));
	expect(midpoints[0]).toBe(64);
	expect(midpoints.at(-1)).toBe(52);
	expect(places).toContainEqual({ hour: 3, midpoint: 58 });
	expect(places).toContainEqual({ hour: 2, midpoint: 62.5 });
	expect(hoopPlaces(round, [12, 3, 4]).map(({ hour }) => hour)).not.toContain(3);
	expect(hoopPlaces(round, [2, 3, 4])).toEqual([{ hour: 12 }, { hour: 6 }]);
});

describe('buildable spots under the bumper guard', () => {
	const spots = buildableBumperGuardSpots({ length: 68.58, hoop: { shape: 'standard', length: 34, width: 26 } });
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
		const small = buildableBumperGuardSpots({ length: 68, hoop: { shape: 'standard', length: 18, width: 18 } });
		expect(Math.max(...small.flatMap((s) => s.layers))).toBe(18.5);
	});
});

describe('on a round hoop with an inside radius of 9 cm', () => {
	const round: Frame = { length: 68, hoop: { shape: 'standard', length: 20, width: 20 } };
	const tip = (length: number) =>
		({ zone: 'inside-hoop', hour: 12, rows: 2, layers: [length] }) as const;
	const sides = { zone: 'inside-hoop', hour: 3, rows: 2, layers: [10], midpoint: 58 } as const;

	test('the distance from the tip follows the curve', () => {
		// A quarter turn: 9 × π/2.
		expect(midpointFromTip(round, sides)).toBeCloseTo(14.137, 3);
		expect(midpointFromTip(round, tip(10))).toBe(0);
	});

	test('the height above the clock position is negative below it', () => {
		expect(heightAboveClock(round, sides)).toBe(0);
		expect(heightAboveClock(round, { ...sides, midpoint: 59.5 })).toBeCloseTo(1.5, 9);
		expect(heightAboveClock(round, { ...sides, midpoint: 57 })).toBeCloseTo(-1, 9);
		expect(heightAboveClock(round, tip(10))).toBe(0);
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
