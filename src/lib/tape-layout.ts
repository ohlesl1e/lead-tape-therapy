import {
	CUT_LENGTH_STEP,
	FILL,
	HANDLE,
	MAX_HOOP_STRIP_LENGTH,
	MIDPOINT_STEP,
	STACK
} from './assumptions';
import { clockHeight, insideOutline, longestPairStrip, type Hour } from './hoop-geometry';
import type { ButtCapSpot, Frame, HandleSpot, HoopSpot, Stacks } from './specs-calculator';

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

/** Every way to lay tape in the rows inside the hoop. Only stacks once both rows are used. */
function buildableStacks(longest: number): Stacks[] {
	const stacks: Stacks[] = [];
	const addStacks = (rows: 1 | 2, layerCount: number) => {
		const totalStep = (layerCount - 1) * STACK.step;
		for (const length of multiples(CUT_LENGTH_STEP, totalStep + CUT_LENGTH_STEP, longest)) {
			const layers = Array.from({ length: layerCount }, (_, i) => length - i * STACK.step);
			stacks.push({ rows, layers });
		}
	};
	addStacks(1, 1);
	for (let layerCount = 1; layerCount <= STACK.maxLayers; layerCount++) addStacks(2, layerCount);
	return stacks;
}

/** Every spot at a clock position inside the hoop that can be cut and placed with a ruler. */
export function buildableHoopSpots(frame: Frame, hour: Hour): HoopSpot[] {
	if (hour === 12 || hour === 6) {
		return buildableStacks(MAX_HOOP_STRIP_LENGTH).map((stacks) => ({
			zone: 'inside-hoop',
			hour,
			...stacks
		}));
	}
	const outline = insideOutline(frame.length, frame.hoop);
	const midpoint = roundTo(MIDPOINT_STEP, clockHeight(outline, hour));
	const longest = Math.min(MAX_HOOP_STRIP_LENGTH, longestPairStrip(outline, midpoint));
	return buildableStacks(longest).map((stacks) => ({
		zone: 'inside-hoop',
		hour,
		...stacks,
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

/** Every fill that can be weighed out on a kitchen scale and is light enough for the butt cap. */
export function buildableFills(): ButtCapSpot[] {
	return multiples(FILL.weightStep, FILL.weightStep, FILL.maxWeight).map((weight) => ({
		zone: 'butt-cap',
		weight
	}));
}
