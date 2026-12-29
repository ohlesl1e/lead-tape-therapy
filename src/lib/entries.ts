import { estimateHoop, type HoopShape } from './hoop-geometry';
import { swingweightLimits, type ChangeableSpecs, type Racquet } from './specs-calculator';
import {
	formatIn,
	fromMetric,
	toMetric,
	unitName,
	unitsOf,
	type Kind,
	type Unit,
	type Units
} from './units';

interface Field {
	kind: Kind;
	/** How messages name the field. */
	name: string;
	/** The range in cm, cm², grams or kg·cm² that makes sense for a racquet. */
	min: number;
	max: number;
}

export const FIELDS = {
	length: { kind: 'length', name: 'racquet length', min: 48, max: 74 },
	/** From 60 to 140 square inches. */
	headSize: { kind: 'headSize', name: 'head size', min: 387, max: 903.3 },
	hoopLength: { kind: 'hoop', name: 'hoop length', min: 25, max: 42 },
	hoopWidth: { kind: 'hoop', name: 'hoop width', min: 18, max: 35 },
	currentWeight: { kind: 'weight', name: 'weight', min: 100, max: 500 },
	currentBalance: { kind: 'balance', name: 'balance', min: 16, max: 45 },
	currentSwingweight: { kind: 'swingweight', name: 'swingweight', min: 50, max: 500 },
	targetWeight: { kind: 'weight', name: 'weight', min: 100, max: 500 },
	targetBalance: { kind: 'balance', name: 'balance', min: 16, max: 45 },
	targetSwingweight: { kind: 'swingweight', name: 'swingweight', min: 50, max: 500 }
} satisfies Record<string, Field>;

/** How many points a balance can be from the middle of the racquet, either way. */
const MAX_POINTS = 25;

export type FieldName = keyof typeof FIELDS;
export type FieldErrors = Partial<Record<FieldName, string>>;

const FIELD_NAMES = Object.keys(FIELDS) as FieldName[];

/** Converting units back and forth can push a value past a limit by a rounding error. */
const ROUNDING_ERROR = 1e-6;

/** What a field holds, in the unit chosen for its kind. */
export interface Entry {
	text: string;
	/** Which way a balance in points goes. Other units ignore it. */
	direction: 'light' | 'heavy';
	/** The unrounded number behind a text that came from changing units, so that nothing drifts. */
	converted?: { text: string; value: number };
}

export type Entries = Record<FieldName, Entry>;

/** How the player describes the hoop, besides the numbers. */
export interface HoopChoices {
	shape: HoopShape;
	/** Whether to use dimensions estimated from the head size, or the ones the player entered. */
	source: 'estimates' | 'measurements';
}

export type HoopDimensions = Pick<Entries, 'hoopLength' | 'hoopWidth'>;

export function blankEntries(): Entries {
	return Object.fromEntries(
		FIELD_NAMES.map((name) => [name, { text: '', direction: 'light' }])
	) as Entries;
}

/** The number typed, or undefined if there isn't one. */
function numberIn({ text, converted }: Entry): number | undefined {
	if (converted?.text === text) return converted.value;
	const value = text.trim() === '' ? NaN : Number(text);
	return Number.isFinite(value) ? value : undefined;
}

/** The entry in cm, cm², grams or kg·cm², as if it had been typed in the given unit. */
function metricIn(entry: Entry, unit: Unit, racquetLength?: number): number | undefined {
	const value = numberIn(entry);
	if (value === undefined) return undefined;
	// The direction says which side, so a minus sign is a typing mistake.
	if (unit === 'points' && value < 0) return undefined;
	const signed = unit === 'points' && entry.direction === 'light' ? -value : value;
	return toMetric(signed, unit, racquetLength);
}

const inRange = ({ min, max }: Field, metric: number | undefined): metric is number =>
	metric !== undefined && metric >= min - ROUNDING_ERROR && metric <= max + ROUNDING_ERROR;

/** The racquet's length in cm, unless it is missing or makes no sense. */
function racquetLengthIn(entries: Entries, units: Units): number | undefined {
	const length = metricIn(entries.length, units.length);
	return inRange(FIELDS.length, length) ? length : undefined;
}

/** A number as an entry that shows it rounded but keeps the rest. */
function convertedEntry(unit: Unit, value: number, direction: Entry['direction'] = 'light'): Entry {
	const text = formatIn(unit, value);
	return { text, direction, converted: { text, value } };
}

function convertEntry(entry: Entry, from: Unit, to: Unit, racquetLength?: number): Entry {
	const metric = metricIn(entry, from, racquetLength);
	const value = metric === undefined ? undefined : fromMetric(metric, to, racquetLength);
	// Leave a typing mistake as it is.
	if (value === undefined) return entry;
	if (to !== 'points') return convertedEntry(to, value, entry.direction);
	return convertedEntry(to, Math.abs(value), value > 0 ? 'heavy' : 'light');
}

/** The hoop's dimensions estimated from the head size. Undefined without a head size that makes sense. */
export function estimateDimensions(
	entries: Entries,
	units: Units,
	shape: HoopShape
): HoopDimensions | undefined {
	const headSize = metricIn(entries.headSize, units.headSize);
	if (!inRange(FIELDS.headSize, headSize)) return undefined;
	const { length, width } = estimateHoop(headSize, shape);
	const entryOf = (metric: number) => convertedEntry(units.hoop, fromMetric(metric, units.hoop)!);
	return { hoopLength: entryOf(length), hoopWidth: entryOf(width) };
}

/**
 * The entries after choosing another unit for one kind of measurement. Undefined if they can't be
 * converted, because balance in points needs a racquet length.
 */
export function changeUnit<K extends Kind>(
	entries: Entries,
	units: Units,
	kind: K,
	to: Units[K]
): Entries | undefined {
	const names = FIELD_NAMES.filter((name) => FIELDS[name].kind === kind);
	const from = units[kind];
	const racquetLength = racquetLengthIn(entries, units);
	const needsLength =
		(from === 'points' || to === 'points') &&
		names.some((name) => numberIn(entries[name]) !== undefined);
	if (needsLength && racquetLength === undefined) return undefined;
	const changed = { ...entries };
	for (const name of names) changed[name] = convertEntry(entries[name], from, to, racquetLength);
	return changed;
}

/** The field's range in the chosen unit, rounded inwards so that both ends are allowed. */
function describeRange({ min, max }: Field, unit: Unit, racquetLength?: number): string {
	const least = fromMetric(min, unit, racquetLength)!;
	const most = fromMetric(max, unit, racquetLength)!;
	if (unit === 'points') {
		return `${Math.floor(-least + ROUNDING_ERROR)} points head light to ${Math.floor(most + ROUNDING_ERROR)} points head heavy`;
	}
	const up = Math.ceil(least * 10 - ROUNDING_ERROR) / 10;
	const down = Math.floor(most * 10 + ROUNDING_ERROR) / 10;
	return `${up} to ${down}`;
}

/** Narrows a balance's range to what makes sense for the racquet's length, if that is known. */
function narrowToLength(field: Field, racquetLength?: number): Field {
	const min = toMetric(-MAX_POINTS, 'points', racquetLength);
	const max = toMetric(MAX_POINTS, 'points', racquetLength);
	if (field.kind !== 'balance' || min === undefined || max === undefined) return field;
	return { ...field, min, max };
}

/** What to type instead, for each other unit that the number would make sense in. */
function suggestOtherUnits(field: Field, entry: Entry, unit: Unit, racquetLength?: number): string {
	return unitsOf(field.kind)
		.filter((other) => other !== unit)
		.map((other) => {
			if (!inRange(field, metricIn(entry, other, racquetLength))) return '';
			const { text, direction } = convertEntry(entry, other, unit, racquetLength);
			const measured = other === 'points' ? `points head ${entry.direction}` : unitName(other);
			const instead = unit === 'points' ? `${text} points head ${direction}` : text;
			return ` If you measured in ${measured}, enter ${instead} instead.`;
		})
		.join('');
}

function findError(
	anyLength: Field,
	entry: Entry,
	units: Units,
	racquetLength?: number
): string | undefined {
	const field = narrowToLength(anyLength, racquetLength);
	const { kind, name } = field;
	const unit = units[kind];
	if (entry.text.trim() === '') return `Enter the ${name}.`;
	const value = numberIn(entry);
	if (value === undefined) return "This isn't a number. Use only digits and a decimal point.";
	if (unit === 'points') {
		if (value < 0) return 'Enter points without a minus sign, and choose head light or head heavy.';
		// Points can't be checked until the length is right, and that has its own error.
		if (racquetLength === undefined) return undefined;
	}
	if (inRange(field, metricIn(entry, unit, racquetLength))) return undefined;

	const range = describeRange(field, unit, racquetLength);
	const suffix = unit === 'points' ? '' : ` ${unitName(unit)}`;
	return `Enter a ${name} from ${range}${suffix}.${suggestOtherUnits(field, entry, unit, racquetLength)}`;
}

/** Says so if no racquet could have these specs, wherever along it the weight was. */
function findSwingweightError(length: number, specs: ChangeableSpecs): string | undefined {
	const { weight, balance, swingweight } = specs;
	const limits = swingweightLimits(length, { weight, moment: weight * balance });
	if (!limits) return undefined;
	const { min, max } = FIELDS.currentSwingweight;
	const least = Math.ceil(limits.least);
	if (least > max) {
		return `This weight and balance would give a swingweight of at least ${least}, which is too much for a racquet. Check both.`;
	}
	// Outside the range for any racquet, the field already has an error.
	if (!(swingweight >= min && swingweight <= max)) return undefined;
	if (swingweight >= limits.least && swingweight <= limits.most) return undefined;
	return `No racquet with this length, weight and balance can have this swingweight. It has to be from ${Math.max(least, min)} to ${Math.min(Math.floor(limits.most), max)}. Check all four.`;
}

/**
 * Reads the entries into cm, grams and kg·cm², or says what is wrong with each field. Only looks at
 * the part of the hoop's description that is in use: the head size or the measurements.
 */
export function readEntries(
	typed: Entries,
	units: Units,
	{ shape, source }: HoopChoices
): { racquet: Racquet; target: ChangeableSpecs } | { errors: FieldErrors } {
	const estimating = source === 'estimates';
	const entries = { ...typed, ...(estimating && estimateDimensions(typed, units, shape)) };
	const unused: FieldName[] = estimating ? ['hoopLength', 'hoopWidth'] : ['headSize'];
	const racquetLength = racquetLengthIn(entries, units);
	const values = {} as Record<FieldName, number>;
	const errors: FieldErrors = {};
	for (const name of FIELD_NAMES) {
		const error = findError(FIELDS[name], entries[name], units, racquetLength);
		if (error && !unused.includes(name)) errors[name] = error;
		values[name] = metricIn(entries[name], units[FIELDS[name].kind], racquetLength) ?? NaN;
	}
	if (!estimating && !errors.hoopLength && !errors.hoopWidth && values.hoopWidth > values.hoopLength + ROUNDING_ERROR) {
		errors.hoopWidth =
			'This makes the hoop wider than it is long. Check that the length and width are the right way round.';
	}

	const specsOf = (which: 'current' | 'target'): ChangeableSpecs => {
		const names = [`${which}Weight`, `${which}Balance`, `${which}Swingweight`] as const;
		const [weight, balance, swingweight] = names.map((name) => values[name]);
		const specs = { weight, balance, swingweight };
		if (!errors.length && !errors[names[0]] && !errors[names[1]]) {
			const error = findSwingweightError(values.length, specs);
			if (error) errors[names[2]] = error;
		}
		return specs;
	};
	const current = specsOf('current');
	const target = specsOf('target');

	if (Object.keys(errors).length > 0) return { errors };
	return {
		racquet: {
			length: values.length,
			hoop: { shape, length: values.hoopLength, width: values.hoopWidth },
			specs: current
		},
		target
	};
}
