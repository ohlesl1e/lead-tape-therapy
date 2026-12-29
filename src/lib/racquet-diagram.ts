import { FILL, HANDLE, STRIP_WIDTH } from './assumptions';
import {
	insideOutline,
	longestCentredStrip,
	outsideOutline,
	stripCurve,
	wholeCurve,
	type Outline,
	type Place
} from './hoop-geometry';
import { hoopLine, stripsToCut, type Frame, type Spot, type TapeSpot } from './specs-calculator';

/**
 * Where everything goes in a drawing of the racquet from the front, in cm across from the centreline
 * and above the butt. Tape sits on surfaces that face sideways, so those are opened out flat: strips
 * keep their real place along the frame, but the ones next to each other are spread apart.
 */

/** One strip to draw. */
export interface DrawnStrip {
	zone: TapeSpot['zone'];
	/** Counts from 0, against the frame. */
	layer: number;
	places: Place[];
}

/** A clear space between tape and what is drawn next to it. */
const GAP = 0.1;

/** How far the middle of each row inside the hoop is drawn from the strings between them. */
const ROW_OFFSET = STRIP_WIDTH / 2 + GAP;

/** The frame's inside surface, opened out: this far on either side of the strings. */
export const INSIDE_HALF_DEPTH = STRIP_WIDTH + 2 * GAP;

/** How far outside the hoop tape under the bumper guard is drawn, to keep clear of the inside. */
const BUMPER_GUARD_OFFSET = STRIP_WIDTH / 2 + GAP;

/** Half the width of the handle's front, and of the butt cap at its widest. Only for show. */
const HANDLE_HALF_WIDTH = 1.5;
const BUTT_CAP_HALF_WIDTH = 1.9;

/** Where the throat meets the handle. Only for show. */
const HANDLE_END = HANDLE.top + 2;

/** How far down the hoop its sides run on into the throat, as a share of its length. Only for show. */
const THROAT_START = 0.88;

/** How wide each side of the throat is drawn, with its edges. */
export const THROAT_WIDTH = 1.2;

/** The height drawn for each gram of a fill. Only for show, because its density isn't known. */
const FILL_HEIGHT_PER_GRAM = 0.2;

const mirrored = (places: Place[]): Place[] =>
	places.map(({ across, height }) => ({ across: -across, height }));

function stripsOfSpot(frame: Frame, spot: Spot): DrawnStrip[] {
	if (spot.zone === 'butt-cap') return [];
	const { zone } = spot;
	if (zone === 'handle') {
		const reach = spot.stripLength / 2;
		return Array.from({ length: spot.stripCount / 2 }, (_, i) => {
			const across = HANDLE_HALF_WIDTH + GAP + STRIP_WIDTH / 2 + i * (STRIP_WIDTH + GAP);
			const places = [spot.midpoint + reach, spot.midpoint - reach].map((height) => ({
				across,
				height
			}));
			return [places, mirrored(places)].map((side) => ({ zone, layer: 0, places: side }));
		}).flat();
	}
	const { outline, midpoint } = hoopLine(frame, spot);
	const offsets = zone === 'bumper-guard' ? [BUMPER_GUARD_OFFSET] : [ROW_OFFSET, -ROW_OFFSET];
	return stripsToCut(spot).flatMap(({ length }, layer) =>
		offsets.flatMap((offset) => {
			const places = stripCurve(outline, midpoint, length, offset);
			const sides = 'midpoint' in spot ? [places, mirrored(places)] : [places];
			return sides.map((side) => ({ zone, layer, places: side }));
		})
	);
}

/** A level line through the midpoint of the strips at a spot. */
export interface MidpointLine {
	/** Above the butt. */
	height: number;
	/** Where its label goes, which is moved up or down if the next one would be in the way. */
	labelHeight: number;
}

/** The least distance between the middles of two labels. */
export const LABEL_SPACING = 2.1;

function midpointLines(frame: Frame, spots: Spot[]): MidpointLine[] {
	const heights = spots
		.flatMap((spot) => {
			if (spot.zone === 'butt-cap') return [];
			return spot.zone === 'handle' ? spot.midpoint : hoopLine(frame, spot).midpoint;
		})
		.sort((a, b) => b - a);
	const lines: MidpointLine[] = [];
	for (const height of heights) {
		const highest = (lines.at(-1)?.labelHeight ?? Infinity) - LABEL_SPACING;
		lines.push({ height, labelHeight: Math.min(height, highest) });
	}
	return lines;
}

/** The right-hand side of the throat, which carries straight on from the hoop and bends to the handle. */
function throatSide(frame: Frame, outside: Outline): Drawing['throat'] {
	const start = frame.length - THROAT_START * frame.hoop.length;
	const [before, from, after] = stripCurve(outside, start, 0.1, -THROAT_WIDTH / 2);
	const to = { across: HANDLE_HALF_WIDTH - THROAT_WIDTH / 2, height: HANDLE_END };
	const drop = (before.height - after.height) / (before.across - after.across);
	const bend = from.height - drop * (from.across - to.across);
	return { from, bend: { across: to.across, height: Math.max(bend, HANDLE_END) }, to };
}

export interface Drawing {
	/** How far it reaches from the centreline, and how high. */
	halfWidth: number;
	height: number;
	/** The outside edge of the hoop, and the strings, halfway across its inside surface. */
	hoop: { outside: Place[]; strings: Place[] };
	/** The right-hand side of the throat, from the hoop to the handle. */
	throat: { from: Place; bend: Place; to: Place };
	handle: { halfWidth: number; end: number; buttCapHalfWidth: number };
	/** The zone under the bumper guard, if there is tape there. */
	bumperGuard?: Place[];
	/** Each layer after the one it goes on top of. */
	strips: DrawnStrip[];
	/** From the tip down. A fill has no midpoint, so it has no line. */
	midpoints: MidpointLine[];
	fill?: { bottom: number; height: number };
}

export function drawRacquet(frame: Frame, spots: Spot[]): Drawing {
	const outside = outsideOutline(frame.length, frame.hoop);
	const inside = insideOutline(frame.length, frame.hoop);
	const fill = spots.find((spot) => spot.zone === 'butt-cap');
	const fillHeight = (fill?.weight ?? 0) * FILL_HEIGHT_PER_GRAM;
	return {
		halfWidth: frame.hoop.width / 2 + STRIP_WIDTH + 3 * GAP,
		height: frame.length + STRIP_WIDTH + 3 * GAP,
		hoop: { outside: wholeCurve(outside), strings: wholeCurve(inside) },
		throat: throatSide(frame, outside),
		handle: {
			halfWidth: HANDLE_HALF_WIDTH,
			end: HANDLE_END,
			buttCapHalfWidth: BUTT_CAP_HALF_WIDTH
		},
		bumperGuard: spots.some(({ zone }) => zone === 'bumper-guard')
			? stripCurve(outside, outside.tipHeight, longestCentredStrip(outside, 12), BUMPER_GUARD_OFFSET)
			: undefined,
		strips: spots.flatMap((spot) => stripsOfSpot(frame, spot)),
		midpoints: midpointLines(frame, spots),
		fill: fill && { bottom: FILL.height - fillHeight / 2, height: fillHeight }
	};
}
