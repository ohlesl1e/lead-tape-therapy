/**
 * The units a player can type specs in. Everywhere else works in "metric" values: cm, cm²,
 * grams and kg·cm².
 */

const CM_PER_INCH = 2.54;
const GRAMS_PER_OUNCE = 28.349523125;
/** One point of balance is 1/8 inch from the middle of the racquet's length. */
const CM_PER_POINT = CM_PER_INCH / 8;

/** One unit for each kind of measurement, for both current and target specs. */
export interface Units {
	/** Of the whole racquet. */
	length: 'in' | 'cm';
	/** Of the hoop's length and width. */
	hoop: 'in' | 'cm';
	/** Of the area inside the hoop. */
	headSize: 'in²' | 'cm²';
	weight: 'g' | 'oz';
	balance: 'cm' | 'in' | 'points';
	swingweight: 'kg·cm²';
}
export type Kind = keyof Units;
export type Unit = Units[Kind];

export const DEFAULT_UNITS: Units = {
	length: 'in',
	hoop: 'cm',
	headSize: 'in²',
	weight: 'g',
	balance: 'cm',
	swingweight: 'kg·cm²'
};

interface UnitFacts {
	name: string;
	/** How many cm, cm², grams or kg·cm² one of it is. */
	size: number;
	/** How finely converted values are shown. */
	decimals: number;
}

const UNITS: Record<Unit, UnitFacts> = {
	cm: { name: 'cm', size: 1, decimals: 2 },
	in: { name: 'inches', size: CM_PER_INCH, decimals: 2 },
	'in²': { name: 'square inches', size: CM_PER_INCH ** 2, decimals: 1 },
	'cm²': { name: 'cm²', size: 1, decimals: 0 },
	points: { name: 'points', size: CM_PER_POINT, decimals: 1 },
	g: { name: 'grams', size: 1, decimals: 1 },
	oz: { name: 'ounces', size: GRAMS_PER_OUNCE, decimals: 2 },
	'kg·cm²': { name: 'kg·cm²', size: 1, decimals: 1 }
};

const CHOICES: { [K in Kind]: Units[K][] } = {
	length: ['in', 'cm'],
	hoop: ['cm', 'in'],
	headSize: ['in²', 'cm²'],
	weight: ['g', 'oz'],
	balance: ['cm', 'in', 'points'],
	swingweight: ['kg·cm²']
};

/** The units a kind of measurement can be given in. */
export const unitsOf = <K extends Kind>(kind: K): Units[K][] => CHOICES[kind];

export const unitName = (unit: Unit) => UNITS[unit].name;

/** A value rounded for showing in a field, without trailing zeros. */
export const formatIn = (unit: Unit, value: number) =>
	String(Number(value.toFixed(UNITS[unit].decimals)));

/** The metric value that 0 stands for. Undefined for points when the length (cm) is not known. */
function zeroOf(unit: Unit, racquetLength?: number): number | undefined {
	if (unit !== 'points') return 0;
	return racquetLength === undefined ? undefined : racquetLength / 2;
}

/** Points are below 0 for head light and above 0 for head heavy, and need the length in cm. */
export function toMetric(
	value: number,
	unit: Unit,
	racquetLength?: number
): number | undefined {
	const zero = zeroOf(unit, racquetLength);
	return zero === undefined ? undefined : zero + value * UNITS[unit].size;
}

/** The reverse of {@link toMetric}. */
export function fromMetric(
	metric: number,
	unit: Unit,
	racquetLength?: number
): number | undefined {
	const zero = zeroOf(unit, racquetLength);
	return zero === undefined ? undefined : (metric - zero) / UNITS[unit].size;
}
