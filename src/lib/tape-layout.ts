import { CUT_LENGTH_STEP, HANDLE, MAX_HOOP_STRIP_LENGTH, MIDPOINT_STEP } from './assumptions';
import { clockHeight, insideOutline, longestPairStrip, type Hour } from './hoop-geometry';
import type { Frame, HandleSpot, HoopSpot } from './specs-calculator';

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

/** Every spot at a clock position inside the hoop that can be cut and placed with a ruler. */
export function buildableHoopSpots(frame: Frame, hour: Hour): HoopSpot[] {
	const lengthsUpTo = (longest: number) => multiples(CUT_LENGTH_STEP, CUT_LENGTH_STEP, longest);
	if (hour === 12 || hour === 6) {
		return lengthsUpTo(MAX_HOOP_STRIP_LENGTH).map((stripLength) => ({
			zone: 'inside-hoop',
			hour,
			stripCount: 1,
			stripLength
		}));
	}
	const outline = insideOutline(frame.length, frame.hoop);
	const midpoint = roundTo(MIDPOINT_STEP, clockHeight(outline, hour));
	const longest = Math.min(MAX_HOOP_STRIP_LENGTH, longestPairStrip(outline, midpoint));
	return lengthsUpTo(longest).map((stripLength) => ({
		zone: 'inside-hoop',
		hour,
		stripCount: 2,
		stripLength,
		midpoint
	}));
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
