import {
	CUT_LENGTH_STEP,
	FILL,
	HANDLE,
	MIDPOINT_STEP,
	PAIR_HEIGHT_STEP,
	STACK
} from './assumptions';
import {
	clockHeight,
	distanceFromTip,
	insideOutline,
	longestCentredStrip,
	longestPairStrip,
	outsideOutline,
	type Hour
} from './hoop-geometry';
import {
	hoopLine,
	type BumperGuardSpot,
	type ButtCapSpot,
	type Frame,
	type HandleSpot,
	type HoopPlace,
	type HoopSpot,
	type InsideHoopSpot,
	type PairedHoopSpot
} from './specs-calculator';

/** Every multiple of step from low to high, without accumulating rounding errors. */
function multiples(step: number, low: number, high: number): number[] {
	const perUnit = Math.round(1 / step);
	const values = [];
	for (let i = Math.ceil(low * perUnit); i <= Math.floor(high * perUnit); i++) {
		values.push(i / perUnit);
	}
	return values;
}

function roundTo(step: number, value: number): number {
	const perUnit = Math.round(1 / step);
	return Math.round(value * perUnit) / perUnit;
}

/** The layers of every stack this tall that can be cut, starting with the one against the frame. */
function buildableLayers(layerCount: number, longest: number): number[][] {
	const totalStep = (layerCount - 1) * STACK.step;
	return multiples(CUT_LENGTH_STEP, totalStep + CUT_LENGTH_STEP, longest).map((length) =>
		Array.from({ length: layerCount }, (_, i) => length - i * STACK.step)
	);
}

/** The layers of every stack that can be cut, from a single strip up to the most layers. */
function buildableStacks(longest: number): number[][] {
	return Array.from({ length: STACK.maxLayers }, (_, i) => buildableLayers(i + 1, longest)).flat();
}

/** Every way to lay tape inside the hoop. Both rows always get the same, so the weight is even. */
function buildableRows(longest: number): { rows: 2; layers: number[] }[] {
	return buildableStacks(longest).map((layers) => ({ rows: 2, layers }));
}

/** The midpoint of a pair exactly at its clock position, as near as it can be measured. */
function clockMidpoint(frame: Frame, hour: Hour): number {
	return roundTo(MIDPOINT_STEP, clockHeight(insideOutline(frame.length, frame.hoop), hour));
}

/** The midpoints to try for a pair: its clock position, and up to halfway to the next ones. */
function pairMidpoints(frame: Frame, hour: PairedHoopSpot['hour']): number[] {
	const outline = insideOutline(frame.length, frame.hoop);
	const lowest = clockHeight(outline, hour + 0.5);
	const highest = clockHeight(outline, hour - 0.5);
	const exact = clockMidpoint(frame, hour);
	const others = multiples(PAIR_HEIGHT_STEP, lowest, highest).filter((height) => height !== exact);
	return [...others, exact].sort((a, b) => a - b);
}

/** Every place around a clock position inside the hoop that can be measured with a ruler. */
function placesAround(frame: Frame, hour: Hour): HoopPlace[] {
	if (hour === 12 || hour === 6) return [{ hour }];
	return pairMidpoints(frame, hour).map((midpoint) => ({ hour, midpoint }));
}

/** Every place a spot inside the hoop can go, from the tip down, except at hours already taken. */
export function hoopPlaces(frame: Frame, taken: readonly Hour[] = []): HoopPlace[] {
	const seen = new Set<number>();
	return ([12, 2, 3, 4, 6] as const)
		.filter((hour) => !taken.includes(hour))
		.flatMap((hour) => placesAround(frame, hour).reverse())
		.filter((place) => {
			// Halfway between two clock positions belongs to both.
			if (!('midpoint' in place)) return true;
			const isNew = !seen.has(place.midpoint);
			seen.add(place.midpoint);
			return isNew;
		});
}

/** Every spot at one place inside the hoop that can be cut with a ruler. */
export function buildableSpotsAt(frame: Frame, place: HoopPlace): InsideHoopSpot[] {
	const outline = insideOutline(frame.length, frame.hoop);
	const longest =
		'midpoint' in place
			? longestPairStrip(outline, place.midpoint)
			: longestCentredStrip(outline, place.hour);
	return buildableRows(longest).map((stacks) => ({ zone: 'inside-hoop', ...place, ...stacks }));
}

/** Every spot around a clock position inside the hoop that can be cut and placed with a ruler. */
export function buildableInsideHoopSpots(frame: Frame, hour: Hour): InsideHoopSpot[] {
	return placesAround(frame, hour).flatMap((place) => buildableSpotsAt(frame, place));
}

/** How far a spot sits above its exact clock position, in cm. Negative if it is below. */
export function heightAboveClock(frame: Frame, spot: HoopSpot): number {
	return 'midpoint' in spot ? spot.midpoint - clockMidpoint(frame, spot.hour) : 0;
}

/**
 * Every spot under the bumper guard that can be cut with a ruler. All are centred on 12 o'clock: the
 * zone ends at 10 and 2, so tape centred on any other hoop position would stick out of it.
 */
export function buildableBumperGuardSpots(frame: Frame): BumperGuardSpot[] {
	const outline = outsideOutline(frame.length, frame.hoop);
	return buildableStacks(longestCentredStrip(outline, 12)).map((layers) => ({
		zone: 'bumper-guard',
		hour: 12,
		rows: 1,
		layers
	}));
}

/** The distance along the inside of the hoop from the tip to a spot's midpoint, on one side. */
export function midpointFromTip(frame: Frame, spot: InsideHoopSpot): number {
	const { outline, midpoint } = hoopLine(frame, spot);
	return distanceFromTip(outline, midpoint);
}

/** Whether tape centred on the tip is as long as fits between 10 and 2 o'clock. */
export function spansTip(frame: Frame, spot: HoopSpot): boolean {
	if (spot.hour !== 12) return false;
	const longest = longestCentredStrip(hoopLine(frame, spot).outline, 12);
	return spot.layers[0] + CUT_LENGTH_STEP > longest;
}

/** Every handle spot that can be cut and placed with a ruler and stays within the handle. */
export function buildableHandleSpots(): HandleSpot[] {
	const spots: HandleSpot[] = [];
	for (let stripCount = 2; stripCount <= HANDLE.maxStrips; stripCount += 2) {
		for (const stripLength of multiples(
			CUT_LENGTH_STEP,
			CUT_LENGTH_STEP,
			HANDLE.top - HANDLE.bottom
		)) {
			const reach = stripLength / 2;
			for (const midpoint of multiples(MIDPOINT_STEP, HANDLE.bottom + reach, HANDLE.top - reach)) {
				spots.push({ zone: 'handle', stripCount, stripLength, midpoint });
			}
		}
	}
	return spots;
}

/** Every fill that can be weighed out on a kitchen scale and is light enough for the butt cap. */
export function buildableFills(): ButtCapSpot[] {
	return multiples(FILL.weightStep, FILL.weightStep, FILL.maxWeight).map((weight) => ({
		zone: 'butt-cap',
		weight
	}));
}
