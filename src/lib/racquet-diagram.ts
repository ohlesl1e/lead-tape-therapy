import { FILL, HANDLE, STRIP_WIDTH } from './assumptions';
import {
	clockHeight,
	insideOutline,
	longestCentredStrip,
	outsideOutline,
	stripCurve,
	wholeCurve,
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
	fill?: { bottom: number; height: number };
}

export function drawRacquet(frame: Frame, spots: Spot[]): Drawing {
	const outside = outsideOutline(frame.length, frame.hoop);
	const inside = insideOutline(frame.length, frame.hoop);
	const joint = stripCurve(outside, clockHeight(outside, 5), 0.5)[0];
	const fill = spots.find((spot) => spot.zone === 'butt-cap');
	const fillHeight = (fill?.weight ?? 0) * FILL_HEIGHT_PER_GRAM;
	return {
		halfWidth: frame.hoop.width / 2 + STRIP_WIDTH + 3 * GAP,
		height: frame.length + STRIP_WIDTH + 3 * GAP,
		hoop: { outside: wholeCurve(outside), strings: wholeCurve(inside) },
		throat: {
			from: joint,
			bend: { across: HANDLE_HALF_WIDTH, height: HANDLE_END + 6 },
			to: { across: HANDLE_HALF_WIDTH - 0.4, height: HANDLE_END }
		},
		handle: {
			halfWidth: HANDLE_HALF_WIDTH,
			end: HANDLE_END,
			buttCapHalfWidth: BUTT_CAP_HALF_WIDTH
		},
		bumperGuard: spots.some(({ zone }) => zone === 'bumper-guard')
			? stripCurve(outside, outside.tipHeight, longestCentredStrip(outside), BUMPER_GUARD_OFFSET)
			: undefined,
		strips: spots.flatMap((spot) => stripsOfSpot(frame, spot)),
		fill: fill && { bottom: FILL.height - fillHeight / 2, height: fillHeight }
	};
}
