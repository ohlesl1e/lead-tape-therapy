import { describe, expect, test } from 'vitest';
import { buildableHandleSpots, buildableTipSpots } from './tape-layout';

const isMultipleOfHalf = (length: number) => Number.isInteger(length * 2);

describe('buildable tip spots', () => {
	const spots = buildableTipSpots();

	test('are single strips cut to the half centimetre, up to 20 cm', () => {
		expect(spots.every((s) => s.stripCount === 1 && isMultipleOfHalf(s.stripLength))).toBe(true);
		expect(Math.min(...spots.map((s) => s.stripLength))).toBe(0.5);
		expect(Math.max(...spots.map((s) => s.stripLength))).toBe(20);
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
