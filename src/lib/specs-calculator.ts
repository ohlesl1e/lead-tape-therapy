/**
 * How tape changes a racquet's specs. Every spec shown to the player comes from here.
 *
 * Heights y are in cm above the butt and swingweight is measured about an axis 10 cm above the
 * butt, lying across the racquet in the string plane. A small piece of tape of mass m adds
 *
 *   m                to weight (g)
 *   m × y            to weight × balance (g·cm)
 *   m × (y − 10)²    to swingweight (kg·cm², with m in kg)
 *
 * Summed over a whole strip, the last becomes m × ((centre of mass − 10)² + spread), where spread
 * is the mean squared distance of the strip's weight from its centre of mass. For a straight strip
 * of length L along the racquet, that is m × ((midpoint − 10)² + L²/12).
 *
 * Reference: Howard Brody, Rod Cross and Crawford Lindsey, "The Physics and Technology of Tennis".
 * The formulas were written from general mechanics and have not yet been checked against the book.
 */
import {
	clockHeight,
	hoopStrip,
	insideOutline,
	straightStrip,
	type Hoop,
	type StripShape
} from './hoop-geometry';

const SWINGWEIGHT_AXIS = 10;

/**
 * The specs tape can change, so not length.
 * Weight in g, balance in cm from the butt, swingweight in kg·cm².
 */
export interface ChangeableSpecs {
	weight: number;
	balance: number;
	swingweight: number;
}

/** A racquet as it is now, before any tape. Length in cm. */
export interface Racquet {
	length: number;
	hoop: Hoop;
	specs: ChangeableSpecs;
}

export interface Tape {
	/** Grams per cm of a 1/4 inch wide strip. */
	weightPerCm: number;
}

/** Where tape can go, whatever the racquet's specs. */
export type Frame = Pick<Racquet, 'length' | 'hoop'>;

/** A strip inside the hoop, centred on 12 or 6 o'clock. */
export interface CentredHoopSpot {
	zone: 'inside-hoop';
	hour: 12 | 6;
	stripCount: 1;
	stripLength: number;
}

/** A strip on each side of the inside of the hoop, mirrored. The hour is the right-hand one. */
export interface PairedHoopSpot {
	zone: 'inside-hoop';
	hour: 2 | 3 | 4;
	stripCount: 2;
	stripLength: number;
	/** Height in cm above the butt of both midpoints, rounded so it can be measured. */
	midpoint: number;
}

export type HoopSpot = CentredHoopSpot | PairedHoopSpot;

/** Lengthwise strips under the grip, half of them on each side. */
export interface HandleSpot {
	zone: 'handle';
	stripCount: number;
	stripLength: number;
	midpoint: number;
}

export type Spot = HoopSpot | HandleSpot;

/** What a spot adds: grams, g·cm of weight × balance, and kg·cm² of swingweight. */
export interface Addition {
	weight: number;
	moment: number;
	swingweight: number;
}

function shapeOf(frame: Frame, spot: Spot): StripShape {
	if (spot.zone === 'handle') return straightStrip(spot.midpoint, spot.stripLength);
	const outline = insideOutline(frame.length, frame.hoop);
	const midpoint = 'midpoint' in spot ? spot.midpoint : clockHeight(outline, spot.hour);
	return hoopStrip(outline, midpoint, spot.stripLength);
}

export function addedBySpot(frame: Frame, spot: Spot, tape: Tape): Addition {
	const { centreOfMass, spread } = shapeOf(frame, spot);
	const weight = spot.stripCount * spot.stripLength * tape.weightPerCm;
	return {
		weight,
		moment: weight * centreOfMass,
		swingweight: (weight / 1000) * ((centreOfMass - SWINGWEIGHT_AXIS) ** 2 + spread)
	};
}

/** A spot as calculators that work in point weights would give it. */
export function pointWeight(
	frame: Frame,
	spot: Spot,
	tape: Tape
): { weight: number; centreOfMass: number } {
	const { weight, moment } = addedBySpot(frame, spot, tape);
	return { weight, centreOfMass: moment / weight };
}

export function addToSpecs(specs: ChangeableSpecs, additions: Addition[]): ChangeableSpecs {
	let { weight, swingweight } = specs;
	let moment = specs.weight * specs.balance;
	for (const addition of additions) {
		weight += addition.weight;
		moment += addition.moment;
		swingweight += addition.swingweight;
	}
	return { weight, balance: moment / weight, swingweight };
}

export function resultingSpecs(racquet: Racquet, spots: Spot[], tape: Tape): ChangeableSpecs {
	return addToSpecs(
		racquet.specs,
		spots.map((spot) => addedBySpot(racquet, spot, tape))
	);
}

/**
 * The least and most swingweight that a weight (g) and moment (g·cm) of tape could add, wherever it
 * went between the butt and the end of the racquet. Undefined if nowhere gives that moment.
 *
 * Swingweight grows with the square of the distance from the axis, so for a given average height it
 * is least with all the tape at that height, and most with it split between the two ends.
 */
export function swingweightLimits(
	length: number,
	{ weight, moment }: Pick<Addition, 'weight' | 'moment'>
): { least: number; most: number } | undefined {
	if (weight === 0 && moment === 0) return { least: 0, most: 0 };
	const height = moment / weight;
	if (!(weight > 0 && height >= 0 && height <= length)) return undefined;
	const atButt = SWINGWEIGHT_AXIS ** 2;
	const atEnd = (length - SWINGWEIGHT_AXIS) ** 2;
	return {
		least: (weight / 1000) * (height - SWINGWEIGHT_AXIS) ** 2,
		most: (weight / 1000) * (atButt + (height / length) * (atEnd - atButt))
	};
}
