import { INSIDE_OFFSET, LENGTH_TO_WIDTH, SQUARENESS, WIDEST_FROM_TIP } from './assumptions';

/** The outline family a hoop belongs to: an oval, or with a broad tip and a tapered bottom. */
export type HoopShape = 'standard' | 'isometric';

/** Outside dimensions in cm. */
export interface Hoop {
	shape: HoopShape;
	length: number;
	width: number;
}

/** The exponents p and q in |x|ᵖ + |y|ᑫ = 1, with y along the racquet. An ellipse has 2 for both. */
export interface Squareness {
	across: number;
	along: number;
}

/**
 * The curve |x / halfWidth|ᵖ + |y / reach|ᑫ = 1 around the middle of the hoop's widest line, with y
 * along the racquet and p and q for the squareness across and along it. The reach is
 * `above` towards the tip and `below` towards the butt, so a hoop that is widest nearer the tip
 * tapers towards the throat. Heights are in cm above the butt.
 */
export interface Outline {
	tipHeight: number;
	/** From the widest line up to the tip. */
	above: number;
	/** From the widest line down to 6 o'clock. */
	below: number;
	halfWidth: number;
	squareness: Squareness;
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
	const above = WIDEST_FROM_TIP[hoop.shape] * hoop.length;
	return {
		tipHeight: racquetLength,
		above,
		below: hoop.length - above,
		halfWidth: hoop.width / 2,
		squareness: SQUARENESS[hoop.shape]
	};
}

/**
 * The outline that tape inside the hoop follows. Shrinking it by the offset in every direction keeps
 * the same kind of curve. That is exact at the tip, 6 o'clock and the widest line, and close to it in
 * between.
 */
export function insideOutline(racquetLength: number, hoop: Hoop): Outline {
	const outside = outsideOutline(racquetLength, hoop);
	return {
		tipHeight: outside.tipHeight - INSIDE_OFFSET,
		above: outside.above - INSIDE_OFFSET,
		below: outside.below - INSIDE_OFFSET,
		halfWidth: outside.halfWidth - INSIDE_OFFSET,
		squareness: outside.squareness
	};
}

/**
 * The outside dimensions of a hoop with this head size, which is the area in cm² inside it, if it
 * is as long for its width as most are.
 */
export function estimateHoop(headSize: number, shape: HoopShape): Hoop {
	// With r for the ratio of length to width, (r × width / 2 − offset) × (width / 2 − offset) has
	// to come to the product of the half axes that gives this area. Where the hoop is widest doesn't
	// matter: what the part above that line loses, the part below it gains.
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

/**
 * The height at which the outline lies in the direction of an hour, or part of one, from halfway along
 * the hoop. So 3 o'clock is always halfway, even if the hoop is widest above that.
 */
export function clockHeight(outline: Outline, hour: number): number {
	const { tipHeight, above, below, halfWidth, squareness } = outline;
	if (hour === 12) return tipHeight;
	if (hour === 6) return tipHeight - above - below;
	const direction = (hour / 12) * 2 * Math.PI;
	const up = Math.cos(direction);
	const across = Math.sin(direction);
	const halfway = tipHeight - (above + below) / 2;
	const isInside = (distance: number) => {
		const y = halfway + up * distance - (tipHeight - above);
		return reach(y / (y > 0 ? above : below), (across * distance) / halfWidth, squareness) > 1;
	};
	// Close in on the outline by halving the range it must be in.
	let inside = 0;
	let outside = above + below + halfWidth;
	for (let i = 0; i < 60; i++) {
		const middle = (inside + outside) / 2;
		if (isInside(middle)) inside = middle;
		else outside = middle;
	}
	return halfway + up * inside;
}

/** How many times (up, across) has to be taken to land on |across|ᵖ + |up|ᑫ = 1. */
function reach(up: number, across: number, { across: p, along: q }: Squareness): number {
	const u = Math.abs(up);
	const a = Math.abs(across);
	if (p === q) return (u ** p + a ** p) ** (-1 / p);
	// No formula gives this when the exponents differ, so use Newton's method. The sum curves upwards,
	// so after the first step it closes in from one side, and only takes a few.
	const n = (p + q) / 2;
	let times = (u ** n + a ** n) ** (-1 / n);
	for (let i = 0; i < 20; i++) {
		const partUp = (times * u) ** q;
		const partAcross = (times * a) ** p;
		const change = (times * (partUp + partAcross - 1)) / (q * partUp + p * partAcross);
		times -= change;
		if (Math.abs(change) < 1e-9 * times) break;
	}
	return times;
}

// Below, an angle is the direction from the middle of the widest line once the outline is scaled to
// reach 1 every way: zero at the tip and half a turn at 6 o'clock. For an ellipse it is the usual
// parameter.

/** How far the outline reaches along the racquet on the side of the widest line that `up` is on. */
const reachAlong = ({ above, below }: Outline, up: number) => (up > 0 ? above : below);

/** The area inside |x|ᵖ + |y|ᑫ = 1. */
function areaOfUnitOutline(squareness: Squareness): number {
	const pieces = 1000;
	const piece = (2 * Math.PI) / pieces;
	let sum = 0;
	for (let i = 0; i < pieces; i++) {
		const angle = (i + 0.5) * piece;
		sum += (reach(Math.cos(angle), Math.sin(angle), squareness) ** 2 / 2) * piece;
	}
	return sum;
}

function angleAt(outline: Outline, height: number): number {
	const { tipHeight, above, squareness } = outline;
	const aboveWidest = height - tipHeight + above;
	const up = Math.min(1, Math.max(-1, aboveWidest / reachAlong(outline, aboveWidest)));
	const across = (1 - Math.abs(up) ** squareness.along) ** (1 / squareness.across);
	return Math.atan2(across, up);
}

/** How far below the tip the outline is at an angle. */
function depthAt(outline: Outline, angle: number): number {
	const up = Math.cos(angle);
	const scale = reach(up, Math.sin(angle), outline.squareness);
	return outline.above - reachAlong(outline, up) * up * scale;
}

/** How fast |x|ᵖ grows with x. */
const slope = (x: number, exponent: number) =>
	Math.sign(x) * exponent * Math.abs(x) ** (exponent - 1);

/**
 * Distance along the curve per unit of angle. It jumps at the widest line, where the reach along the
 * racquet changes, unless that reach is given.
 */
function curveSpeed(
	outline: Outline,
	angle: number,
	along = reachAlong(outline, Math.cos(angle))
): number {
	const { halfWidth, squareness } = outline;
	const up = Math.abs(Math.cos(angle));
	const across = Math.abs(Math.sin(angle));
	const scale = reach(up, across, squareness);
	const slopeUp = slope(scale * up, squareness.along);
	const slopeAcross = slope(scale * across, squareness.across);
	return (
		(scale * Math.hypot(halfWidth * slopeUp, along * slopeAcross)) /
		(up * slopeUp + across * slopeAcross)
	);
}

/** The angle reached by moving a short distance along the curve, by the Runge-Kutta method. */
function angleAfter(outline: Outline, angle: number, distance: number): number {
	// Keep to one side's reach for the whole step, so that nothing jumps partway through it.
	const along = reachAlong(outline, Math.cos(angle));
	const a = distance / curveSpeed(outline, angle, along);
	const b = distance / curveSpeed(outline, angle + a / 2, along);
	const c = distance / curveSpeed(outline, angle + b / 2, along);
	const d = distance / curveSpeed(outline, angle + c, along);
	const next = angle + (a + 2 * b + 2 * c + d) / 6;
	const nextAlong = reachAlong(outline, Math.cos(next));
	if (nextAlong === along) return next;
	// The step crossed the widest line. The curve runs straight along the racquet there, so going the
	// same distance past it on the other side's reach takes a different angle.
	const widest = (Math.floor(next / Math.PI) + 0.5) * Math.PI;
	return widest + Math.atan((Math.tan(next - widest) * along) / nextAlong);
}

/** The place on the outline at an angle, or this far outwards from there, square to the curve. */
function placeAt(outline: Outline, angle: number, outwards: number): Place {
	const { tipHeight, above, halfWidth, squareness } = outline;
	const up = Math.cos(angle);
	const across = Math.sin(angle);
	const along = reachAlong(outline, up);
	const scale = reach(up, across, squareness);
	const slopeUp = slope(scale * up, squareness.along) / along;
	const slopeAcross = slope(scale * across, squareness.across) / halfWidth;
	const steepness = Math.hypot(slopeUp, slopeAcross);
	return {
		across: halfWidth * across * scale + (outwards * slopeAcross) / steepness,
		height: tipHeight - above + along * up * scale + (outwards * slopeUp) / steepness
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

/** The distance along the curve between two angles on the right-hand side, the first nearer the tip. */
function curveLength(outline: Outline, from: number, to: number): number {
	const widest = Math.PI / 2;
	if (from < widest && to > widest) {
		return curveLength(outline, from, widest) + curveLength(outline, widest, to);
	}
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
 * The longest strip centred on the tip that stays between 10 and 2 o'clock, or centred on 6 o'clock
 * that stays between 8 and 4.
 */
export function longestCentredStrip(outline: Outline, hour: 12 | 6): number {
	const [from, to] =
		hour === 12
			? [0, angleAt(outline, clockHeight(outline, 2))]
			: [angleAt(outline, clockHeight(outline, 4)), Math.PI];
	return 2 * curveLength(outline, from, to);
}

/** The distance along the curve from the tip down to a height, on one side of the hoop. */
export function distanceFromTip(outline: Outline, height: number): number {
	return curveLength(outline, 0, angleAt(outline, height));
}
