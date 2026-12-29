import { describe, expect, test } from 'vitest';
import {
	clockHeight,
	estimateHoop,
	hoopStrip,
	insideOutline,
	longestCentredStrip,
	longestPairStrip,
	outsideOutline,
	straightStrip,
	stripCurve,
	type Outline
} from './hoop-geometry';

const racquetLength = 68.58;
const ellipse = insideOutline(racquetLength, { shape: 'standard', length: 34, width: 26 });
const isometric = insideOutline(racquetLength, { shape: 'isometric', length: 34, width: 26 });

/** A point on the outline |x / halfWidth|ⁿ + |y / halfLength|ⁿ = 1, in a direction from its centre. */
function pointAt({ halfLength, halfWidth, squareness }: Outline, direction: number) {
	const x = Math.sin(direction);
	const y = Math.cos(direction);
	const sum = Math.abs(x / halfWidth) ** squareness + Math.abs(y / halfLength) ** squareness;
	const distance = sum ** (-1 / squareness);
	return { x: distance * x, y: distance * y };
}

/** Walks a finely divided outline both ways from a height, weighing each tiny piece by its length. */
function integrateFinely(outline: Outline, midpoint: number, stripLength: number) {
	const stepAngle = 5e-6;
	const centre = outline.tipHeight - outline.halfLength;
	const up = Math.min(1, Math.max(-1, (midpoint - centre) / outline.halfLength));
	const across = (1 - Math.abs(up) ** outline.squareness) ** (1 / outline.squareness);
	const start = Math.atan2(across * outline.halfWidth, up * outline.halfLength);
	let total = 0;
	let moment = 0;
	let secondMoment = 0;
	for (const direction of [-1, 1]) {
		let walked = 0;
		let from = pointAt(outline, start);
		for (let i = 1; walked < stripLength / 2; i++) {
			const to = pointAt(outline, start + direction * i * stepAngle);
			const piece = Math.hypot(to.x - from.x, to.y - from.y);
			const middle = centre + (from.y + to.y) / 2;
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
		expect(ellipse).toEqual({ tipHeight: 67.58, halfLength: 16, halfWidth: 12, squareness: 2 });
	});
});

describe('straight strip', () => {
	test('balances at its midpoint and spreads by a twelfth of its length squared', () => {
		expect(straightStrip(10, 12)).toEqual({ centreOfMass: 10, spread: 12 });
	});
});

describe('clock positions', () => {
	const circle: Outline = { tipHeight: 60, halfLength: 10, halfWidth: 10, squareness: 2 };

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
	const circle: Outline = { tipHeight: 60, halfLength: 10, halfWidth: 10, squareness: 2 };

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

	describe.each([
		{ shape: 'a standard', outline: ellipse },
		{ shape: 'an isometric', outline: isometric }
	])('on $shape hoop', ({ outline }) => {
		test.each([
			{ place: 'the tip', midpoint: 67.58 },
			{ place: 'above the middle', midpoint: 57.9 },
			{ place: 'the middle', midpoint: 51.58 },
			{ place: 'below the middle', midpoint: 45.2 },
			{ place: "6 o'clock", midpoint: 35.58 }
		])('matches fine numerical integration at $place', ({ midpoint }) => {
			for (const length of [0.5, 10, 20]) {
				const strip = hoopStrip(outline, midpoint, length);
				const expected = integrateFinely(outline, midpoint, length);
				expect(strip.centreOfMass).toBeCloseTo(expected.centreOfMass, 3);
				expect(strip.spread).toBeCloseTo(expected.spread, 3);
			}
		});
	});

	test('balances higher across the flatter tip of an isometric hoop', () => {
		for (const length of [2, 10, 20]) {
			const onStandard = hoopStrip(ellipse, 67.58, length).centreOfMass;
			expect(hoopStrip(isometric, 67.58, length).centreOfMass).toBeGreaterThan(onStandard);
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

describe('where a strip lies', () => {
	const circle: Outline = { tipHeight: 60, halfLength: 10, halfWidth: 10, squareness: 2 };

	test("a quarter of a circular hoop centred on 3 o'clock ends 45 degrees either way", () => {
		const curve = stripCurve(circle, 50, 5 * Math.PI);
		expect(curve[0].across).toBeCloseTo(10 * Math.SQRT1_2, 4);
		expect(curve[0].height).toBeCloseTo(50 + 10 * Math.SQRT1_2, 4);
		expect(curve.at(-1)!.across).toBeCloseTo(10 * Math.SQRT1_2, 4);
		expect(curve.at(-1)!.height).toBeCloseTo(50 - 10 * Math.SQRT1_2, 4);
	});

	test('beside the outline it ends level with the same strip on it', () => {
		// On a circle 1 cm bigger, at the same angles.
		const curve = stripCurve(circle, 60, 5 * Math.PI, 1);
		expect(curve[0].across).toBeCloseTo(-11 * Math.SQRT1_2, 4);
		expect(curve[0].height).toBeCloseTo(50 + 11 * Math.SQRT1_2, 4);
		expect(curve.at(-1)!.across).toBeCloseTo(11 * Math.SQRT1_2, 4);
	});

	test.each([
		{ shape: 'standard', outline: ellipse },
		{ shape: 'isometric', outline: isometric }
	])('it is as long as it was cut, along a $shape outline', ({ outline }) => {
		for (const [midpoint, length] of [[67.58, 31], [57.9, 20], [51.58, 44], [35.58, 0.5]]) {
			const curve = stripCurve(outline, midpoint, length);
			let total = 0;
			for (let i = 1; i < curve.length; i++) {
				const [from, to] = [curve[i - 1], curve[i]];
				total += Math.hypot(to.across - from.across, to.height - from.height);
			}
			expect(total).toBeCloseTo(length, 1);
			for (const { across, height } of curve) {
				const up = Math.abs((height - 51.58) / 16) ** outline.squareness;
				expect(up + Math.abs(across / 12) ** outline.squareness).toBeCloseTo(1, 6);
			}
		}
	});
});

describe('longest strip in a pair', () => {
	const circle: Outline = { tipHeight: 60, halfLength: 10, halfWidth: 10, squareness: 2 };

	test.each([
		{ midpoint: 55, ends: "12 o'clock", longest: (20 * Math.PI) / 3 },
		{ midpoint: 50, ends: "12 and 6 o'clock", longest: 10 * Math.PI },
		{ midpoint: 45, ends: "6 o'clock", longest: (20 * Math.PI) / 3 }
	])('from $midpoint cm on a circular hoop ends at $ends', ({ midpoint, longest }) => {
		expect(longestPairStrip(circle, midpoint)).toBeCloseTo(longest, 4);
	});
});

describe('isometric outline', () => {
	test('has the same height and width as a standard one, but is squarer between', () => {
		expect(clockHeight(isometric, 12)).toBeCloseTo(67.58, 9);
		expect(clockHeight(isometric, 3)).toBeCloseTo(51.58, 9);
		expect(clockHeight(isometric, 6)).toBeCloseTo(35.58, 9);
		expect(clockHeight(isometric, 2)).toBeGreaterThan(clockHeight(ellipse, 2));
		expect(longestPairStrip(isometric, 51.58)).toBeGreaterThan(longestPairStrip(ellipse, 51.58));
	});

	test("a centred strip can run from 10 to 2 o'clock", () => {
		const { x, y } = pointAt(isometric, Math.PI / 3);
		expect(clockHeight(isometric, 2)).toBeCloseTo(51.58 + y, 9);
		let length = 0;
		for (let i = 0, from = pointAt(isometric, -Math.PI / 3); i < 20000; i++) {
			const to = pointAt(isometric, -Math.PI / 3 + ((i + 1) / 20000) * ((2 * Math.PI) / 3));
			length += Math.hypot(to.x - from.x, to.y - from.y);
			from = to;
		}
		expect(length).toBeGreaterThan(2 * x);
		expect(longestCentredStrip(isometric)).toBeCloseTo(length, 3);
	});
});

describe('estimated dimensions', () => {
	/** The area inside an outline, by adding up thin slices across the racquet. */
	function areaOf({ halfLength, halfWidth, squareness }: Outline): number {
		const slices = 200000;
		let area = 0;
		for (let i = 0; i < slices; i++) {
			const up = ((i + 0.5) / slices) * 2 - 1;
			const across = (1 - Math.abs(up) ** squareness) ** (1 / squareness);
			area += 2 * halfWidth * across * ((2 * halfLength) / slices);
		}
		return area;
	}

	test.each([
		{ shape: 'standard', headSize: 645.16 },
		{ shape: 'standard', headSize: 400 },
		{ shape: 'isometric', headSize: 645.16 },
		{ shape: 'isometric', headSize: 850 }
	] as const)('give the head size inside a $shape hoop: $headSize cm²', ({ shape, headSize }) => {
		const hoop = estimateHoop(headSize, shape);
		expect(hoop.shape).toBe(shape);
		expect(areaOf(insideOutline(racquetLength, hoop))).toBeCloseTo(headSize, 2);
		expect(areaOf(outsideOutline(racquetLength, hoop))).toBeGreaterThan(headSize * 1.1);
	});

	test('of a standard 100 square inch hoop are typical', () => {
		// (0.65 w − 1) × (0.5 w − 1) × π = 645.16, for a hoop 1.3 times as long as it is wide.
		const hoop = estimateHoop(645.16, 'standard');
		expect(hoop.width).toBeCloseTo(26.91, 2);
		expect(hoop.length).toBeCloseTo(34.98, 2);
	});

	test('are smaller for an isometric hoop, because it is squarer', () => {
		const standard = estimateHoop(645.16, 'standard');
		const squarer = estimateHoop(645.16, 'isometric');
		expect(squarer.length).toBeLessThan(standard.length);
		expect(squarer.width).toBeLessThan(standard.width);
	});
});
