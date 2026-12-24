import { CUT_LENGTH_STEP, HANDLE, MAX_HOOP_STRIP_LENGTH, MIDPOINT_STEP } from './assumptions';
import type { HandleSpot, TipSpot } from './specs-calculator';

/** Every multiple of step from low to high, without accumulating rounding errors. */
function multiples(step: number, low: number, high: number): number[] {
	const perUnit = Math.round(1 / step);
	const values = [];
	for (let i = Math.ceil(low * perUnit); i <= Math.floor(high * perUnit); i++) {
		values.push(i / perUnit);
	}
	return values;
}

/** Every tip spot that can be cut with a ruler: one strip in one row, centred on 12 o'clock. */
export function buildableTipSpots(): TipSpot[] {
	return multiples(CUT_LENGTH_STEP, CUT_LENGTH_STEP, MAX_HOOP_STRIP_LENGTH).map((stripLength) => ({
		zone: 'inside-hoop',
		stripCount: 1,
		stripLength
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
