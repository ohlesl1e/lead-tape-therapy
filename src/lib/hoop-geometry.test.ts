import { describe, expect, test } from 'vitest';
import {
	clockHeight,
	hoopStrip,
	insideOutline,
	longestPairStrip,
	straightStrip,
	type Outline
} from './hoop-geometry';

const racquetLength = 68.58;
const ellipse = insideOutline(racquetLength, { length: 34, width: 26 });

/** Walks a finely divided outline both ways from a height, weighing each tiny piece by its length. */
function integrateFinely(outline: Outline, midpoint: number, stripLength: number) {
	const stepAngle = 2e-6;
	const centre = outline.tipHeight - outline.halfLength;
	const pointAt = (angle: number) => ({
		x: outline.halfWidth * Math.sin(angle),
		y: centre + outline.halfLength * Math.cos(angle)
	});
	const start = Math.acos(Math.min(1, Math.max(-1, (midpoint - centre) / outline.halfLength)));
	let total = 0;
	let moment = 0;
	let secondMoment = 0;
	for (const direction of [-1, 1]) {
		let walked = 0;
		let from = pointAt(start);
		for (let i = 1; walked < stripLength / 2; i++) {
			const to = pointAt(start + direction * i * stepAngle);
			const piece = Math.hypot(to.x - from.x, to.y - from.y);
			const middle = (from.y + to.y) / 2;
			walked += piece;
			moment += piece * middle;
			secondMoment += piece * middle ** 2;
			from = to;
		}
		total += walked;
	}
	const centreOfMass = moment / total;
	return { centreOfMass, spread: secondMoment / total - centreOfMass ** 2 };
}

describe('inside outline', () => {
	test('sits 1 cm in from the outside of the hoop', () => {
		expect(ellipse).toEqual({ tipHeight: 67.58, halfLength: 16, halfWidth: 12 });
	});
});

describe('straight strip', () => {
	test('balances at its midpoint and spreads by a twelfth of its length squared', () => {
		expect(straightStrip(10, 12)).toEqual({ centreOfMass: 10, spread: 12 });
	});
});

describe('clock positions', () => {
	const circle: Outline = { tipHeight: 60, halfLength: 10, halfWidth: 10 };

	test.each([
		{ hour: 12, height: 60 },
		{ hour: 2, height: 55 },
		{ hour: 3, height: 50 },
		{ hour: 4, height: 45 },
		{ hour: 6, height: 40 }
	] as const)('$hour o\'clock on a circular hoop is $height cm up', ({ hour, height }) => {
		expect(clockHeight(circle, hour)).toBeCloseTo(height, 9);
	});

	test('point in the direction of the hour from the centre of an elliptical hoop', () => {
		// A line at 60 degrees from upright, x = y × tan 60°, meets x²/12² + y²/16² = 1 at y = 6.35776.
		expect(clockHeight(ellipse, 2)).toBeCloseTo(51.58 + 6.35776, 4);
	});
});

describe('hoop strip', () => {
	const circle: Outline = { tipHeight: 60, halfLength: 10, halfWidth: 10 };

	test('matches the exact answer for a quarter of a circular hoop centred on the tip', () => {
		const strip = hoopStrip(circle, 60, 5 * Math.PI);
		expect(strip.centreOfMass).toBeCloseTo(50 + 40 / (Math.PI * Math.SQRT2), 6);
		expect(strip.spread).toBeCloseTo(50 + 100 / Math.PI - 800 / Math.PI ** 2, 4);
	});

	test("matches the exact answer for a quarter of a circular hoop centred on 2 o'clock", () => {
		// It runs from 15 to 105 degrees from the tip.
		const strip = hoopStrip(circle, 55, 5 * Math.PI);
		expect(strip.centreOfMass).toBeCloseTo(50 + 20 / (Math.PI * Math.SQRT2), 6);
		expect(strip.spread).toBeCloseTo(50 - 50 / Math.PI - 200 / Math.PI ** 2, 4);
	});

	test.each([
		{ place: 'the tip', midpoint: 67.58 },
		{ place: 'above the middle', midpoint: 57.9 },
		{ place: 'the middle', midpoint: 51.58 },
		{ place: 'below the middle', midpoint: 45.2 },
		{ place: "6 o'clock", midpoint: 35.58 }
	])('matches fine numerical integration on an ellipse at $place', ({ midpoint }) => {
		for (const length of [0.5, 10, 20]) {
			const strip = hoopStrip(ellipse, midpoint, length);
			const expected = integrateFinely(ellipse, midpoint, length);
			expect(strip.centreOfMass).toBeCloseTo(expected.centreOfMass, 3);
			expect(strip.spread).toBeCloseTo(expected.spread, 3);
		}
	});

	test('balances below the tip, and lower still as it gets longer', () => {
		const heights = [1, 5, 10, 15, 20].map(
			(length) => hoopStrip(ellipse, ellipse.tipHeight, length).centreOfMass
		);
		expect(heights[0]).toBeLessThan(ellipse.tipHeight);
		expect(heights).toEqual([...heights].sort((a, b) => b - a));
		expect(new Set(heights).size).toBe(heights.length);
	});
});

describe('longest strip in a pair', () => {
	const circle: Outline = { tipHeight: 60, halfLength: 10, halfWidth: 10 };

	test.each([
		{ midpoint: 55, ends: "12 o'clock", longest: (20 * Math.PI) / 3 },
		{ midpoint: 50, ends: "12 and 6 o'clock", longest: 10 * Math.PI },
		{ midpoint: 45, ends: "6 o'clock", longest: (20 * Math.PI) / 3 }
	])('from $midpoint cm on a circular hoop ends at $ends', ({ midpoint, longest }) => {
		expect(longestPairStrip(circle, midpoint)).toBeCloseTo(longest, 4);
	});
});
