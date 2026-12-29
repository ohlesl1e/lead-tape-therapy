/**
 * How tape and fills change a racquet's specs. Every spec shown to the player comes from here.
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
import { FILL } from './assumptions';
import {
	clockHeight,
	hoopStrip,
	insideOutline,
	outsideOutline,
	straightStrip,
	type Hoop,
	type Outline,
	type StripShape
} from './hoop-geometry';

/** Height in cm above the butt of the axis that swingweight is measured about. */
export const SWINGWEIGHT_AXIS = 10;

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

/** Identical stacks of tape in one or more rows. */
export interface Stacks {
	rows: 1 | 2;
	/** The cut length of each layer, starting with the one against the frame. */
	layers: readonly number[];
}

/** Tape inside the hoop, centred on 12 or 6 o'clock. */
export interface CentredHoopSpot extends Stacks {
	zone: 'inside-hoop';
	hour: 12 | 6;
	rows: 2;
}

/** Tape on each side of the inside of the hoop, mirrored. The hour is the right-hand one. */
export interface PairedHoopSpot extends Stacks {
	zone: 'inside-hoop';
	hour: 2 | 3 | 4;
	rows: 2;
	/** Height in cm above the butt of every midpoint, rounded so it can be measured. */
	midpoint: number;
}

export type InsideHoopSpot = CentredHoopSpot | PairedHoopSpot;

/** Where a spot inside the hoop goes, whatever tape it has. */
export type HoopPlace = Pick<CentredHoopSpot, 'hour'> | Pick<PairedHoopSpot, 'hour' | 'midpoint'>;

/** Tape under the bumper guard, on the outside of the hoop. The strings have to be out to fit it. */
export interface BumperGuardSpot extends Stacks {
	zone: 'bumper-guard';
	hour: 12;
	rows: 1;
}

export type HoopSpot = InsideHoopSpot | BumperGuardSpot;

/** Lengthwise strips under the grip, half of them on each side. */
export interface HandleSpot {
	zone: 'handle';
	stripCount: number;
	stripLength: number;
	midpoint: number;
}

/** A fill in the butt cap. */
export interface ButtCapSpot {
	zone: 'butt-cap';
	/** Of the finished fill, lead and silicone together. */
	weight: number;
}

/** A spot made of strips of tape. */
export type TapeSpot = HoopSpot | HandleSpot;

export type Spot = TapeSpot | ButtCapSpot;

/** What a spot adds: grams, g·cm of weight × balance, and kg·cm² of swingweight. */
export interface Addition {
	weight: number;
	moment: number;
	swingweight: number;
}

/** Strips cut to the same length. */
export interface CutStrips {
	count: number;
	length: number;
}

/**
 * Every strip to cut for a spot, grouped by layer, starting with the one against the frame. None for
 * a fill.
 */
export function stripsToCut(spot: Spot): CutStrips[] {
	if (spot.zone === 'butt-cap') return [];
	if (spot.zone === 'handle') return [{ count: spot.stripCount, length: spot.stripLength }];
	const sides = 'midpoint' in spot ? 2 : 1;
	return spot.layers.map((length) => ({ count: sides * spot.rows, length }));
}

/** The outline that a spot's tape on the hoop follows, and the height of its midpoint there. */
export function hoopLine(frame: Frame, spot: HoopSpot): { outline: Outline; midpoint: number } {
	const outlineOf = spot.zone === 'bumper-guard' ? outsideOutline : insideOutline;
	const outline = outlineOf(frame.length, frame.hoop);
	const midpoint = 'midpoint' in spot ? spot.midpoint : clockHeight(outline, spot.hour);
	return { outline, midpoint };
}

function stripShape(frame: Frame, spot: TapeSpot, length: number): StripShape {
	if (spot.zone === 'handle') return straightStrip(spot.midpoint, length);
	const { outline, midpoint } = hoopLine(frame, spot);
	return hoopStrip(outline, midpoint, length);
}

/** Works layer by layer, because a shorter layer follows less of the curve. */
export function addedBySpot(frame: Frame, spot: Spot, tape: Tape): Addition {
	if (spot.zone === 'butt-cap') {
		return {
			weight: spot.weight,
			moment: spot.weight * FILL.height,
			swingweight: (spot.weight / 1000) * (FILL.height - SWINGWEIGHT_AXIS) ** 2
		};
	}
	const added: Addition = { weight: 0, moment: 0, swingweight: 0 };
	for (const { count, length } of stripsToCut(spot)) {
		const { centreOfMass, spread } = stripShape(frame, spot, length);
		const weight = count * length * tape.weightPerCm;
		added.weight += weight;
		added.moment += weight * centreOfMass;
		added.swingweight += (weight / 1000) * ((centreOfMass - SWINGWEIGHT_AXIS) ** 2 + spread);
	}
	return added;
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
