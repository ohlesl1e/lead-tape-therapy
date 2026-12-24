import type { Hour } from './hoop-geometry';
import type { Spot } from './specs-calculator';
import type { SpecName } from './suggestion-finder';

/** How each hoop position is named to the player. */
const CLOCK_LABELS: Record<Hour, string> = {
	12: "Tip, 12 o'clock",
	2: "10 and 2 o'clock",
	3: "3 and 9 o'clock",
	4: "4 and 8 o'clock",
	6: "6 o'clock"
};

/** Names a suggestion after its hoop position, which is what sets it apart from the others. */
export function suggestionName(spots: Spot[]): string {
	const hoop = spots.find((spot) => spot.zone === 'inside-hoop');
	if (hoop) return CLOCK_LABELS[hoop.hour];
	if (spots.length > 1) return 'Handle and butt cap';
	return spots[0].zone === 'handle' ? 'Handle only' : 'Butt cap only';
}

export function spotName(spot: Spot): string {
	switch (spot.zone) {
		case 'inside-hoop':
			return `Inside of the hoop: ${CLOCK_LABELS[spot.hour]}`;
		case 'handle':
			return 'Handle, under the grip';
		case 'butt-cap':
			return 'Butt cap';
	}
}

export function listMisses(misses: SpecName[]): string {
	return new Intl.ListFormat('en').format(misses);
}
