import { expect, test } from 'vitest';
import { fromMetric, toMetric } from './units';

/** 27 inches, so the middle is 34.29 cm above the butt. */
const length = 68.58;

test('inches convert to cm and ounces to grams', () => {
	expect(toMetric(27, 'in')).toBeCloseTo(68.58, 9);
	expect(toMetric(12.5, 'in')).toBeCloseTo(31.75, 9);
	expect(toMetric(16, 'oz')).toBeCloseTo(453.59237, 9);
});

test('square inches convert to cm²', () => {
	expect(toMetric(100, 'in²')).toBeCloseTo(645.16, 9);
	expect(toMetric(645, 'cm²')).toBe(645);
	expect(fromMetric(645.16, 'in²')).toBeCloseTo(100, 9);
});

test('cm, grams and swingweight stay as they are', () => {
	expect(toMetric(68.5, 'cm')).toBe(68.5);
	expect(toMetric(32, 'cm')).toBe(32);
	expect(toMetric(300, 'g')).toBe(300);
	expect(toMetric(320, 'kg·cm²')).toBe(320);
});

test('a point is 1/8 inch from the middle, below 0 for head light', () => {
	expect(toMetric(0, 'points', length)).toBeCloseTo(34.29, 9);
	expect(toMetric(-8, 'points', length)).toBeCloseTo(31.75, 9);
	expect(toMetric(4, 'points', length)).toBeCloseTo(35.56, 9);
	// The middle of a 28 inch racquet is half an inch higher.
	expect(toMetric(-8, 'points', 71.12)).toBeCloseTo(33.02, 9);
});

test('points mean nothing without a racquet length', () => {
	expect(toMetric(-8, 'points')).toBeUndefined();
	expect(fromMetric(31.75, 'points')).toBeUndefined();
});

test('cm and grams convert to the other units', () => {
	expect(fromMetric(68.58, 'in')).toBeCloseTo(27, 9);
	expect(fromMetric(283.49523125, 'oz')).toBeCloseTo(10, 9);
	expect(fromMetric(31.75, 'points', length)).toBeCloseTo(-8, 9);
	expect(fromMetric(35.56, 'points', length)).toBeCloseTo(4, 9);
});

test.each([
	['length', 26.75, 'in'],
	['head size', 97.5, 'in²'],
	['weight', 11.3, 'oz'],
	['balance', 12.9, 'in'],
	['balance', -7.5, 'points'],
	['balance', 3.25, 'points']
] as const)('%s of %d %s survives a round trip', (_kind, value, unit) => {
	const metric = toMetric(value, unit, length)!;
	expect(fromMetric(metric, unit, length)).toBeCloseTo(value, 9);
});
