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

/** A strip following the outline with its midpoint at the tip. */
export function tipStrip(outline: Outline, length: number): StripShape {
	const { tipHeight, halfLength, halfWidth } = outline;
	// Depth below the tip at an angle, where the angle is the ellipse's parameter, zero at the tip.
	const depth = (angle: number) => halfLength * (1 - Math.cos(angle));
	const anglePerCm = (angle: number) =>
		1 / Math.hypot(halfWidth * Math.cos(angle), halfLength * Math.sin(angle));

	// Both halves mirror each other, so walk one half in equal steps along the curve, each
	// carrying the same weight. The second-order (midpoint) step finds the middle of each piece.
	const pieces = 1000;
	const piece = length / 2 / pieces;
	let angle = 0;
	let depthSum = 0;
	let depthSquaredSum = 0;
	for (let i = 0; i < pieces; i++) {
		const middle = angle + anglePerCm(angle) * (piece / 2);
		depthSum += depth(middle);
		depthSquaredSum += depth(middle) ** 2;
		angle += anglePerCm(middle) * piece;
	}
	const meanDepth = depthSum / pieces;
	return {
		centreOfMass: tipHeight - meanDepth,
		spread: depthSquaredSum / pieces - meanDepth ** 2
	};
}
