import { INSIDE_OFFSET } from './assumptions';

/** Outside dimensions of a standard (elliptical) hoop, in cm. */
export interface Hoop {
	length: number;
	width: number;
}

/** An ellipse with its long axis along the racquet. Heights are in cm above the butt. */
export interface Outline {
	tipHeight: number;
	halfLength: number;
	halfWidth: number;
}

/** Where a strip's weight sits along the racquet, whatever that weight is. */
export interface StripShape {
	/** Height in cm above the butt at which the strip balances. */
	centreOfMass: number;
	/** Mean squared distance in cm² of the strip's weight from its centre of mass, along the racquet. */
	spread: number;
}

/** The outline that tape under the bumper guard follows. */
export function outsideOutline(racquetLength: number, hoop: Hoop): Outline {
	return { tipHeight: racquetLength, halfLength: hoop.length / 2, halfWidth: hoop.width / 2 };
}

/**
 * The outline that tape inside the hoop follows. Shrinking both axes by the offset keeps it an
 * ellipse; that is exact at 12, 3, 6 and 9 o'clock and very slightly off in between.
 */
export function insideOutline(racquetLength: number, hoop: Hoop): Outline {
	return {
		tipHeight: racquetLength - INSIDE_OFFSET,
		halfLength: hoop.length / 2 - INSIDE_OFFSET,
		halfWidth: hoop.width / 2 - INSIDE_OFFSET
	};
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

/** The height at which the outline lies in the direction of an hour from the hoop's centre. */
export function clockHeight(outline: Outline, hour: Hour): number {
	const { tipHeight, halfLength, halfWidth } = outline;
	const direction = (hour / 12) * 2 * Math.PI;
	const up = Math.cos(direction);
	const across = Math.sin(direction);
	return tipHeight - halfLength + up / Math.hypot(up / halfLength, across / halfWidth);
}

// Below, an angle is the ellipse's parameter: zero at the tip and half a turn at 6 o'clock.

function angleAt({ tipHeight, halfLength }: Outline, height: number): number {
	const up = (height - tipHeight + halfLength) / halfLength;
	return Math.acos(Math.min(1, Math.max(-1, up)));
}

/** Distance along the curve per unit of angle. */
function curveSpeed({ halfLength, halfWidth }: Outline, angle: number): number {
	return Math.hypot(halfWidth * Math.cos(angle), halfLength * Math.sin(angle));
}

/** The angle reached by moving a short distance along the curve, by the Runge-Kutta method. */
function angleAfter(outline: Outline, angle: number, distance: number): number {
	const a = distance / curveSpeed(outline, angle);
	const b = distance / curveSpeed(outline, angle + a / 2);
	const c = distance / curveSpeed(outline, angle + b / 2);
	const d = distance / curveSpeed(outline, angle + c);
	return angle + (a + 2 * b + 2 * c + d) / 6;
}

/** A strip following the outline, given the height of its midpoint. */
export function hoopStrip(outline: Outline, midpoint: number, length: number): StripShape {
	const { tipHeight, halfLength } = outline;
	const depth = (angle: number) => halfLength * (1 - Math.cos(angle));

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
			depthSum += share * depth(angle);
			depthSquaredSum += share * depth(angle) ** 2;
			angle = angleAfter(outline, angle, direction * step);
		}
	}
	const meanDepth = depthSum / 2;
	return {
		centreOfMass: tipHeight - meanDepth,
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
 * The longest strip centred on the tip that stays between 10 and 2 o'clock. An ellipse is the same
 * at both ends, so also the longest centred on 6 o'clock that stays between 8 and 4.
 */
export function longestCentredStrip(outline: Outline): number {
	return 2 * curveLength(outline, 0, angleAt(outline, clockHeight(outline, 2)));
}

/** The distance along the curve between two heights on the same side of the hoop. */
export function distanceAlong(outline: Outline, higher: number, lower: number): number {
	return curveLength(outline, angleAt(outline, higher), angleAt(outline, lower));
}
