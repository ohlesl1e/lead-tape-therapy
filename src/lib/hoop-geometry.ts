import { INSIDE_OFFSET, LENGTH_TO_WIDTH, SQUARENESS } from './assumptions';

/** The outline family a hoop belongs to: elliptical, or squarer with a flatter tip. */
export type HoopShape = 'standard' | 'isometric';

/** Outside dimensions in cm. */
export interface Hoop {
	shape: HoopShape;
	length: number;
	width: number;
}

/**
 * The curve |x / halfWidth|ⁿ + |y / halfLength|ⁿ = 1 around the hoop's centre, with y along the
 * racquet and n for the squareness: 2 for an ellipse, more for a squarer hoop. Heights are in cm
 * above the butt.
 */
export interface Outline {
	tipHeight: number;
	halfLength: number;
	halfWidth: number;
	squareness: number;
}

/** Where a strip's weight sits along the racquet, whatever that weight is. */
export interface StripShape {
	/** Height in cm above the butt at which the strip balances. */
	centreOfMass: number;
	/** Mean squared distance in cm² of the strip's weight from its centre of mass, along the racquet. */
	spread: number;
}

/** A place on the racquet seen from the front, in cm. */
export interface Place {
	/** From the centreline, to the right. */
	across: number;
	/** Above the butt. */
	height: number;
}

/** The outline that tape under the bumper guard follows. */
export function outsideOutline(racquetLength: number, hoop: Hoop): Outline {
	return {
		tipHeight: racquetLength,
		halfLength: hoop.length / 2,
		halfWidth: hoop.width / 2,
		squareness: SQUARENESS[hoop.shape]
	};
}

/**
 * The outline that tape inside the hoop follows. Shrinking both axes by the offset keeps the same
 * kind of curve. That is exact at 12, 3, 6 and 9 o'clock and less than a millimetre off in between.
 */
export function insideOutline(racquetLength: number, hoop: Hoop): Outline {
	return {
		tipHeight: racquetLength - INSIDE_OFFSET,
		halfLength: hoop.length / 2 - INSIDE_OFFSET,
		halfWidth: hoop.width / 2 - INSIDE_OFFSET,
		squareness: SQUARENESS[hoop.shape]
	};
}

/**
 * The outside dimensions of a hoop with this head size, which is the area in cm² inside it, if it
 * is as long for its width as most are.
 */
export function estimateHoop(headSize: number, shape: HoopShape): Hoop {
	// With r for the ratio of length to width, (r × width / 2 − offset) × (width / 2 − offset) has
	// to come to the product of the half axes that gives this area.
	const product = headSize / areaOfUnitOutline(SQUARENESS[shape]);
	const a = LENGTH_TO_WIDTH / 4;
	const b = ((LENGTH_TO_WIDTH + 1) / 2) * INSIDE_OFFSET;
	const c = INSIDE_OFFSET ** 2 - product;
	const width = (b + Math.sqrt(b ** 2 - 4 * a * c)) / (2 * a);
	return { shape, length: LENGTH_TO_WIDTH * width, width };
}

/** A strip lying straight along the racquet. */
export function straightStrip(midpoint: number, length: number): StripShape {
	return { centreOfMass: midpoint, spread: length ** 2 / 12 };
}

/**
 * A clock position on the hoop, seen face on, by its hour on the right-hand side. 2, 3 and 4 stand
 * for mirrored pairs, with 10, 9 and 8 on the left.
 */
export type Hour = 12 | 2 | 3 | 4 | 6;

/** The height at which the outline lies in the direction of an hour, or part of one, from its centre. */
export function clockHeight(outline: Outline, hour: number): number {
	const { tipHeight, halfLength, halfWidth, squareness } = outline;
	const direction = (hour / 12) * 2 * Math.PI;
	const up = Math.cos(direction);
	const across = Math.sin(direction);
	return tipHeight - halfLength + up * reach(up / halfLength, across / halfWidth, squareness);
}

/** How many times (up, across) has to be taken to land on |across|ⁿ + |up|ⁿ = 1. */
function reach(up: number, across: number, squareness: number): number {
	return (Math.abs(up) ** squareness + Math.abs(across) ** squareness) ** (-1 / squareness);
}

// Below, an angle is the direction from the centre once the outline is scaled so that both half axes
// are 1: zero at the tip and half a turn at 6 o'clock. For an ellipse it is the usual parameter.

/** The area inside |x|ⁿ + |y|ⁿ = 1. */
function areaOfUnitOutline(squareness: number): number {
	const pieces = 1000;
	const piece = (2 * Math.PI) / pieces;
	let sum = 0;
	for (let i = 0; i < pieces; i++) {
		const angle = (i + 0.5) * piece;
		sum += (reach(Math.cos(angle), Math.sin(angle), squareness) ** 2 / 2) * piece;
	}
	return sum;
}

function angleAt({ tipHeight, halfLength, squareness }: Outline, height: number): number {
	const up = Math.min(1, Math.max(-1, (height - tipHeight + halfLength) / halfLength));
	const across = (1 - Math.abs(up) ** squareness) ** (1 / squareness);
	return Math.atan2(across, up);
}

/** How far below the tip the outline is at an angle. */
function depthAt({ halfLength, squareness }: Outline, angle: number): number {
	const up = Math.cos(angle);
	return halfLength * (1 - up * reach(up, Math.sin(angle), squareness));
}

/** Distance along the curve per unit of angle. */
function curveSpeed({ halfLength, halfWidth, squareness }: Outline, angle: number): number {
	const up = Math.abs(Math.cos(angle));
	const across = Math.abs(Math.sin(angle));
	return (
		reach(up, across, squareness) ** (squareness + 1) *
		Math.hypot(halfWidth * up ** (squareness - 1), halfLength * across ** (squareness - 1))
	);
}

/** The angle reached by moving a short distance along the curve, by the Runge-Kutta method. */
function angleAfter(outline: Outline, angle: number, distance: number): number {
	const a = distance / curveSpeed(outline, angle);
	const b = distance / curveSpeed(outline, angle + a / 2);
	const c = distance / curveSpeed(outline, angle + b / 2);
	const d = distance / curveSpeed(outline, angle + c);
	return angle + (a + 2 * b + 2 * c + d) / 6;
}

/** The place on the outline at an angle, or this far outwards from there, square to the curve. */
function placeAt(outline: Outline, angle: number, outwards: number): Place {
	const { tipHeight, halfLength, halfWidth, squareness } = outline;
	const up = Math.cos(angle);
	const across = Math.sin(angle);
	const scale = reach(up, across, squareness);
	const slopeUp = (Math.sign(up) * Math.abs(up) ** (squareness - 1)) / halfLength;
	const slopeAcross = (Math.sign(across) * Math.abs(across) ** (squareness - 1)) / halfWidth;
	const steepness = Math.hypot(slopeUp, slopeAcross);
	return {
		across: halfWidth * across * scale + (outwards * slopeAcross) / steepness,
		height: tipHeight - halfLength + halfLength * up * scale + (outwards * slopeUp) / steepness
	};
}

/**
 * Places along a strip that follows the outline, clockwise from one end to the other, given the
 * height of its midpoint on the right-hand side. To draw strips next to each other, they can be
 * moved outwards from the outline, with their ends still level with where they really are.
 */
export function stripCurve(
	outline: Outline,
	midpoint: number,
	length: number,
	outwards = 0
): Place[] {
	const steps = Math.ceil(length);
	const step = length / 2 / steps;
	const half = (direction: 1 | -1): Place[] => {
		const places = [];
		let angle = angleAt(outline, midpoint);
		for (let i = 0; i < steps; i++) {
			angle = angleAfter(outline, angle, direction * step);
			places.push(placeAt(outline, angle, outwards));
		}
		return places;
	};
	const middle = placeAt(outline, angleAt(outline, midpoint), outwards);
	return [...half(-1).reverse(), middle, ...half(1)];
}

/** Places all the way round the outline, or this far outwards from it. */
export function wholeCurve(outline: Outline, outwards = 0): Place[] {
	const pieces = 120;
	return Array.from({ length: pieces }, (_, i) =>
		placeAt(outline, (i / pieces) * 2 * Math.PI, outwards)
	);
}

/** A strip following the outline, given the height of its midpoint. */
export function hoopStrip(outline: Outline, midpoint: number, length: number): StripShape {
	// Walk from the midpoint to each end in equal steps along the curve, adding up depths by
	// Simpson's rule. Being fourth-order, this needs few steps, and a search measures many strips.
	const steps = 40;
	const step = length / 2 / steps;
	let depthSum = 0;
	let depthSquaredSum = 0;
	for (const direction of [-1, 1]) {
		let angle = angleAt(outline, midpoint);
		for (let i = 0; i <= steps; i++) {
			const share = (i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2) / (3 * steps);
			const depth = depthAt(outline, angle);
			depthSum += share * depth;
			depthSquaredSum += share * depth ** 2;
			angle = angleAfter(outline, angle, direction * step);
		}
	}
	const meanDepth = depthSum / 2;
	return {
		centreOfMass: outline.tipHeight - meanDepth,
		spread: depthSquaredSum / 2 - meanDepth ** 2
	};
}

/** The distance along the curve between two angles. */
function curveLength(outline: Outline, from: number, to: number): number {
	const pieces = 1000;
	const piece = (to - from) / pieces;
	let sum = 0;
	for (let i = 0; i < pieces; i++) sum += curveSpeed(outline, from + (i + 0.5) * piece) * piece;
	return sum;
}

/**
 * The longest strip with its midpoint at a height on one side of the hoop that doesn't cross the
 * centreline, at 12 or 6 o'clock, into the other strip of its pair.
 */
export function longestPairStrip(outline: Outline, midpoint: number): number {
	const angle = angleAt(outline, midpoint);
	return 2 * Math.min(curveLength(outline, 0, angle), curveLength(outline, angle, Math.PI));
}

/**
 * The longest strip centred on the tip that stays between 10 and 2 o'clock. An outline is the
 * same at both ends, so also the longest centred on 6 o'clock that stays between 8 and 4.
 */
export function longestCentredStrip(outline: Outline): number {
	return 2 * curveLength(outline, 0, angleAt(outline, clockHeight(outline, 2)));
}

/** The distance along the curve from the tip down to a height, on one side of the hoop. */
export function distanceFromTip(outline: Outline, height: number): number {
	return curveLength(outline, 0, angleAt(outline, height));
}
