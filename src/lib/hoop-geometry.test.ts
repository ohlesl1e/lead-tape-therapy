import { describe, expect, test } from 'vitest';
import { insideOutline, straightStrip, tipStrip, type Outline } from './hoop-geometry';

const racquetLength = 68.58;
const ellipse = insideOutline(racquetLength, { length: 34, width: 26 });

/** Walks a finely divided outline from the tip, weighing each tiny piece by its length. */
function integrateFinely(outline: Outline, stripLength: number) {
	const stepAngle = 1e-5;
	const centre = outline.tipHeight - outline.halfLength;
	let walked = 0;
	let moment = 0;
	let secondMoment = 0;
	let x = 0;
	let y = outline.tipHeight;
	for (let i = 1; walked < stripLength / 2; i++) {
		const nextX = outline.halfWidth * Math.sin(i * stepAngle);
		const nextY = centre + outline.halfLength * Math.cos(i * stepAngle);
		const piece = Math.hypot(nextX - x, nextY - y);
		const middle = (y + nextY) / 2;
		walked += piece;
		moment += piece * middle;
		secondMoment += piece * middle ** 2;
		x = nextX;
		y = nextY;
	}
	const centreOfMass = moment / walked;
	return { centreOfMass, spread: secondMoment / walked - centreOfMass ** 2 };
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

describe('tip strip', () => {
	test('matches the exact answer for a quarter of a circular hoop', () => {
		// A quarter circle of radius 10 centred on the tip, with the hoop's centre at height 50.
		const strip = tipStrip({ tipHeight: 60, halfLength: 10, halfWidth: 10 }, 5 * Math.PI);
		expect(strip.centreOfMass).toBeCloseTo(50 + 40 / (Math.PI * Math.SQRT2), 6);
		expect(strip.spread).toBeCloseTo(50 + 100 / Math.PI - 800 / Math.PI ** 2, 4);
	});

	test.each([0.5, 10, 20])('matches fine numerical integration on an ellipse at %d cm', (length) => {
		const strip = tipStrip(ellipse, length);
		const expected = integrateFinely(ellipse, length);
		expect(strip.centreOfMass).toBeCloseTo(expected.centreOfMass, 3);
		expect(strip.spread).toBeCloseTo(expected.spread, 3);
	});

	test('balances below the tip, and lower still as it gets longer', () => {
		const heights = [1, 5, 10, 15, 20].map((length) => tipStrip(ellipse, length).centreOfMass);
		expect(heights[0]).toBeLessThan(ellipse.tipHeight);
		expect(heights).toEqual([...heights].sort((a, b) => b - a));
		expect(new Set(heights).size).toBe(heights.length);
	});
});
