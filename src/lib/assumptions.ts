/**
 * Starting assumptions from the PRD, not yet checked against real tape and frames.
 * Lengths and heights are in cm, weights in grams, swingweight in kg·cm².
 */

/** Weight per cm of the preset 1/4 inch wide lead tape. */
export const PRESET_TAPE_WEIGHT_PER_CM = 0.1;

/** How far the inside outline of the hoop sits in from the outside. */
export const INSIDE_OFFSET = 1;

/** How many times as long as it is wide a hoop is, from outside edge to outside edge. */
export const LENGTH_TO_WIDTH = 1.3;

/**
 * The exponents in the curve that each hoop shape follows. An ellipse has 2 for both. More across
 * makes the tip and the bottom flatter, and less along makes the sides rounder. Standard is fitted to
 * the inside edge in a photo of the Babolat Pure Aero VS, which came to 1.95 and 2.03. Isometric is
 * fitted to the same edge of the Yonex VCORE Pro 97, Percept 97, Percept 100 and EZONE 100.
 */
export const SQUARENESS = {
	standard: { across: 2, along: 2 },
	isometric: { across: 2.6, along: 1.88 }
};

/**
 * How far down from the tip each hoop shape is widest, as a share of its length, fitted to the
 * same photos.
 */
export const WIDEST_FROM_TIP = { standard: 0.47, isometric: 0.43 };

/** How wide a 1/4 inch strip is. */
export const STRIP_WIDTH = 0.635;

/** Cut lengths are rounded to this. */
export const CUT_LENGTH_STEP = 0.5;

/** Midpoint heights are rounded to this. */
export const MIDPOINT_STEP = 0.1;

/**
 * The shortest strip against the frame at each hoop position when a suggestion combines several.
 * Any shorter adds a position to the work without adding much tape.
 */
export const MIN_COMBINED_STRIP_LENGTH = 5;

/** Heights to try for a pair on the hoop, besides its exact clock position, are multiples of this. */
export const PAIR_HEIGHT_STEP = 0.5;

/**
 * Heights and cut lengths are multiples of this when a suggestion combines several pairs, because
 * trying every half centimetre at each would take too long.
 */
export const COMBINED_PAIRS_STEP = 1;

/** The most layers in a stack, and how much shorter each is than the one below. */
export const STACK = { maxLayers: 3, step: 2 };

/** The handle zone, as heights above the butt. Strips run lengthwise in mirrored pairs. */
export const HANDLE = { bottom: 2, top: 18, maxStrips: 8 };

/** Every fill counts as sitting at this height above the butt. Its weight includes the silicone. */
export const FILL = { height: 3, maxWeight: 20, weightStep: 0.5 };

/** Resulting specs this close to the target count as a match. */
export const MATCH_TOLERANCE = { weight: 1, balance: 0.1, swingweight: 1 };
