import { describe, expect, test } from 'vitest';
import { buildableHandleSpots, buildableHoopSpots } from './tape-layout';

const isMultipleOfHalf = (length: number) => Number.isInteger(length * 2);

describe('buildable hoop spots', () => {
	const racquet = { length: 68.58, hoop: { length: 34, width: 26 } };

	test.each([12, 6] as const)("at %d o'clock are single strips up to 20 cm", (hour) => {
		const spots = buildableHoopSpots(racquet, hour);
		expect(spots.every((s) => s.stripCount === 1 && isMultipleOfHalf(s.stripLength))).toBe(true);
		expect(Math.min(...spots.map((s) => s.stripLength))).toBe(0.5);
		expect(Math.max(...spots.map((s) => s.stripLength))).toBe(20);
	});

	test.each([
		// The inside outline is centred 51.58 cm up, and reaches 6.35776 cm above that at 2 o'clock.
		{ hour: 2, midpoint: 57.9 },
		{ hour: 3, midpoint: 51.6 },
		{ hour: 4, midpoint: 45.2 }
	] as const)("at $hour o'clock are pairs with midpoints to the millimetre", ({ hour, midpoint }) => {
		const spots = buildableHoopSpots(racquet, hour);
		expect(spots.every((s) => s.stripCount === 2 && isMultipleOfHalf(s.stripLength))).toBe(true);
		expect(Math.max(...spots.map((s) => s.stripLength))).toBe(20);
		expect(new Set(spots.map((s) => 'midpoint' in s && s.midpoint))).toEqual(new Set([midpoint]));
	});

	test.each([2, 4] as const)("in pairs at %d o'clock never cross the centreline", (hour) => {
		// Inside a round hoop of radius 9 cm, the centreline is 9 × π/3 = 9.42 cm along the curve, so
		// strips can be at most 18.85 cm.
		const spots = buildableHoopSpots({ length: 68, hoop: { length: 20, width: 20 } }, hour);
		expect(Math.max(...spots.map((s) => s.stripLength))).toBe(18.5);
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
