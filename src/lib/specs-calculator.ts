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
import { insideOutline, straightStrip, tipStrip, type Hoop } from './hoop-geometry';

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

/** A strip inside the hoop, centred on 12 o'clock. */
export interface TipSpot {
	zone: 'inside-hoop';
	stripCount: 1;
	stripLength: number;
}

/** Lengthwise strips under the grip, half of them on each side. */
export interface HandleSpot {
	zone: 'handle';
	stripCount: number;
	stripLength: number;
	midpoint: number;
}

export type Spot = TipSpot | HandleSpot;

/** What a spot adds: grams, g·cm of weight × balance, and kg·cm² of swingweight. */
export interface Addition {
	weight: number;
	moment: number;
	swingweight: number;
}

export function addedBySpot(
	racquet: Pick<Racquet, 'length' | 'hoop'>,
	spot: Spot,
	tape: Tape
): Addition {
	const { centreOfMass, spread } =
		spot.zone === 'inside-hoop'
			? tipStrip(insideOutline(racquet.length, racquet.hoop), spot.stripLength)
			: straightStrip(spot.midpoint, spot.stripLength);
	const weight = spot.stripCount * spot.stripLength * tape.weightPerCm;
	return {
		weight,
		moment: weight * centreOfMass,
		swingweight: (weight / 1000) * ((centreOfMass - SWINGWEIGHT_AXIS) ** 2 + spread)
	};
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
