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
	type Outline,
	type Place
} from './hoop-geometry';

const racquetLength = 68.58;
/** Exactly symmetric, unlike either hoop shape. */
const ellipse: Outline = {
	tipHeight: 67.58,
	above: 16,
	below: 16,
	halfWidth: 12,
	squareness: { across: 2, along: 2 }
};
const standard = insideOutline(racquetLength, { shape: 'standard', length: 34, width: 26 });
const isometric = insideOutline(racquetLength, { shape: 'isometric', length: 34, width: 26 });

/** Whether a point is on the outline: 1 if it is, less inside it and more outside. */
function outlineValue({ tipHeight, above, below, halfWidth, squareness }: Outline, p: Place) {
	const y = p.height - (tipHeight - above);
	return (
		Math.abs(p.across / halfWidth) ** squareness.across +
		Math.abs(y / (y > 0 ? above : below)) ** squareness.along
	);
}

/** A point on the outline, in a direction from the middle of its widest line. */
function pointAt(outline: Outline, direction: number): Place {
	const { tipHeight, above, below, halfWidth, squareness } = outline;
	const up = Math.cos(direction);
	const height = tipHeight - above + (up > 0 ? above : below) * up;
	const share = (1 - Math.abs(up) ** squareness.along) ** (1 / squareness.across);
	return { across: Math.sign(Math.sin(direction)) * halfWidth * share, height };
}

const distanceBetween = (a: Place, b: Place) => Math.hypot(a.across - b.across, a.height - b.height);

/** The direction from the middle of the widest line to a height on the right-hand side. */
function directionTo(outline: Outline, height: number) {
	let [high, low] = [0, Math.PI];
	for (let i = 0; i < 60; i++) {
		const middle = (high + low) / 2;
		if (pointAt(outline, middle).height > height) high = middle;
		else low = middle;
	}
	return low;
}

/** Walks a finely divided outline both ways from a height, weighing each tiny piece by its length. */
function integrateFinely(outline: Outline, midpoint: number, stripLength: number) {
	const stepAngle = 5e-6;
	const start = directionTo(outline, midpoint);
	let total = 0;
	let moment = 0;
	let secondMoment = 0;
	for (const direction of [-1, 1]) {
		let walked = 0;
		let from = pointAt(outline, start);
		for (let i = 1; walked < stripLength / 2; i++) {
			const to = pointAt(outline, start + direction * i * stepAngle);
			const piece = distanceBetween(from, to);
			const middle = (from.height + to.height) / 2;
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
		const outside = outsideOutline(racquetLength, { shape: 'standard', length: 34, width: 26 });
		for (const side of ['tipHeight', 'above', 'below', 'halfWidth'] as const) {
			expect(standard[side]).toBeCloseTo(outside[side] - 1, 9);
		}
		expect(standard.above + standard.below).toBeCloseTo(32, 9);
		expect(standard.squareness).toEqual(outside.squareness);
	});
});

describe('straight strip', () => {
	test('balances at its midpoint and spreads by a twelfth of its length squared', () => {
		expect(straightStrip(10, 12)).toEqual({ centreOfMass: 10, spread: 12 });
	});
});

describe('clock positions', () => {
	const circle: Outline = { tipHeight: 60, above: 10, below: 10, halfWidth: 10, squareness: { across: 2, along: 2 } };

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
	const circle: Outline = { tipHeight: 60, above: 10, below: 10, halfWidth: 10, squareness: { across: 2, along: 2 } };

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
		{ shape: 'an elliptical', outline: ellipse },
		{ shape: 'a standard', outline: standard },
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
			const onStandard = hoopStrip(standard, 67.58, length).centreOfMass;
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
	const circle: Outline = { tipHeight: 60, above: 10, below: 10, halfWidth: 10, squareness: { across: 2, along: 2 } };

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
		{ shape: 'elliptical', outline: ellipse },
		{ shape: 'standard', outline: standard },
		{ shape: 'isometric', outline: isometric }
	])('it is as long as it was cut, along a $shape outline', ({ outline }) => {
		for (const [midpoint, length] of [[67.58, 31], [57.9, 20], [51.58, 44], [35.58, 0.5]]) {
			const curve = stripCurve(outline, midpoint, length);
			let total = 0;
			for (let i = 1; i < curve.length; i++) total += distanceBetween(curve[i - 1], curve[i]);
			expect(total).toBeCloseTo(length, 1);
			for (const place of curve) expect(outlineValue(outline, place)).toBeCloseTo(1, 6);
		}
	});
});

describe('longest strip in a pair', () => {
	const circle: Outline = { tipHeight: 60, above: 10, below: 10, halfWidth: 10, squareness: { across: 2, along: 2 } };

	test.each([
		{ midpoint: 55, ends: "12 o'clock", longest: (20 * Math.PI) / 3 },
		{ midpoint: 50, ends: "12 and 6 o'clock", longest: 10 * Math.PI },
		{ midpoint: 45, ends: "6 o'clock", longest: (20 * Math.PI) / 3 }
	])('from $midpoint cm on a circular hoop ends at $ends', ({ midpoint, longest }) => {
		expect(longestPairStrip(circle, midpoint)).toBeCloseTo(longest, 4);
	});
});

/** The width at a share of the way down from the tip, compared with the widest. */
function widthAt(outline: Outline, share: number) {
	const height = outline.tipHeight - share * (outline.above + outline.below);
	return pointAt(outline, directionTo(outline, height)).across / outline.halfWidth;
}

describe('standard outline', () => {
	test.each([
		// The widths inside the hoop in a photo of the Babolat Pure Aero VS.
		{ share: 0.05, width: 0.44 },
		{ share: 0.1, width: 0.614 },
		{ share: 0.2, width: 0.82 },
		{ share: 0.3, width: 0.934 },
		{ share: 0.5, width: 0.998 },
		{ share: 0.7, width: 0.897 },
		{ share: 0.8, width: 0.778 },
		{ share: 0.9, width: 0.589 },
		{ share: 0.95, width: 0.424 }
	])('is as wide as on a real racquet $share of the way down', ({ share, width }) => {
		expect(Math.abs(widthAt(standard, share) - width)).toBeLessThan(0.02);
	});
});

describe('isometric outline', () => {
	test('has the same height and width as a standard one, but a broader tip', () => {
		expect(clockHeight(isometric, 12)).toBeCloseTo(67.58, 9);
		expect(clockHeight(isometric, 3)).toBeCloseTo(51.58, 9);
		expect(clockHeight(isometric, 6)).toBeCloseTo(35.58, 9);
		expect(isometric.halfWidth).toBe(standard.halfWidth);
		expect(clockHeight(isometric, 2)).toBeGreaterThan(clockHeight(standard, 2));
	});

	test.each([
		// The mean widths inside the hoop in photos of four Yonex racquets.
		{ share: 0.02, width: 0.39 },
		{ share: 0.05, width: 0.55 },
		{ share: 0.1, width: 0.698 },
		{ share: 0.2, width: 0.864 },
		{ share: 0.3, width: 0.956 },
		{ share: 0.5, width: 0.998 },
		{ share: 0.7, width: 0.903 },
		{ share: 0.8, width: 0.798 },
		{ share: 0.9, width: 0.618 },
		{ share: 0.95, width: 0.497 },
		{ share: 0.98, width: 0.373 }
	])('is as wide as on real racquets $share of the way down', ({ share, width }) => {
		expect(Math.abs(widthAt(isometric, share) - width)).toBeLessThan(0.03);
	});

	test.each([
		{ hour: 12, side: 2, ends: '10 to 2' },
		{ hour: 6, side: 4, ends: '8 to 4' }
	] as const)("a strip centred on $hour o'clock can run from $ends o'clock", ({ hour, side }) => {
		const end = directionTo(isometric, clockHeight(isometric, side));
		const start = hour === 12 ? 0 : Math.PI;
		let half = 0;
		for (let i = 0; i < 20000; i++) {
			const at = (step: number) => pointAt(isometric, start + (step / 20000) * (end - start));
			half += distanceBetween(at(i), at(i + 1));
		}
		expect(longestCentredStrip(isometric, hour)).toBeCloseTo(2 * half, 3);
	});

	test("clock positions are in the direction of the hour from halfway along the hoop", () => {
		for (const hour of [2, 4]) {
			const height = clockHeight(isometric, hour);
			const across = Math.abs(height - 51.58) * Math.tan(Math.PI / 3);
			expect(outlineValue(isometric, { across, height })).toBeCloseTo(1, 9);
		}
	});
});

describe('estimated dimensions', () => {
	/** The area inside an outline, by adding up thin slices across the racquet. */
	function areaOf({ above, below, halfWidth, squareness }: Outline): number {
		const slices = 200000;
		let area = 0;
		for (let i = 0; i < slices; i++) {
			const y = ((i + 0.5) / slices) * (above + below) - below;
			const across = (1 - Math.abs(y / (y > 0 ? above : below)) ** squareness.along) ** (1 / squareness.across);
			area += 2 * halfWidth * across * ((above + below) / slices);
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
