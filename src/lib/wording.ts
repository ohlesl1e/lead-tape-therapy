import type { Hour } from './hoop-geometry';
import { hoopLine, stripsToCut, type Frame, type HoopPlace, type Spot } from './specs-calculator';
import type { SpecName } from './suggestion-finder';

/** How each hoop position is named to the player. */
export const CLOCK_LABELS: Record<Hour, string> = {
	12: "Tip, 12 o'clock",
	2: "10 and 2 o'clock",
	3: "3 and 9 o'clock",
	4: "4 and 8 o'clock",
	6: "6 o'clock"
};

/** Names a suggestion after its hoop positions, which are what set it apart from the others. */
export function suggestionName(spots: Spot[]): string {
	const positions = spots.flatMap((spot) => {
		if (spot.zone === 'inside-hoop') return CLOCK_LABELS[spot.hour];
		if (spot.zone === 'bumper-guard') return `${CLOCK_LABELS[spot.hour]}, under the bumper guard`;
		return [];
	});
	if (positions.length > 0) return positions.join(' + ');
	if (spots.length > 1) return 'Handle and butt cap';
	return spots[0].zone === 'handle' ? 'Handle only' : 'Butt cap only';
}

/** Where a spot inside the hoop is, precisely enough to tell nearby places apart. */
export function placeName(place: HoopPlace): string {
	const label = CLOCK_LABELS[place.hour];
	if (!('midpoint' in place)) return label;
	return `${label}, midpoint ${place.midpoint.toFixed(1)} cm above the butt`;
}

export function spotName(spot: Spot): string {
	switch (spot.zone) {
		case 'inside-hoop':
			return `Inside of the hoop: ${CLOCK_LABELS[spot.hour]}`;
		case 'bumper-guard':
			return `Under the bumper guard: ${CLOCK_LABELS[spot.hour]}`;
		case 'handle':
			return 'Handle, under the grip';
		case 'butt-cap':
			return 'Butt cap';
	}
}

const SHORT_CLOCK_LABELS: Record<Hour, string> = {
	12: 'Tip',
	2: '10 and 2',
	3: '3 and 9',
	4: '4 and 8',
	6: "6 o'clock"
};

/** What goes at a spot in a few words, such as "Tip: 2 × 19.5 cm". */
export function spotInBrief(spot: Spot): string {
	const strips = stripsToCut(spot)
		.map(({ count, length }) => `${count} × ${length} cm`)
		.join(' + ');
	switch (spot.zone) {
		case 'inside-hoop':
			return `${SHORT_CLOCK_LABELS[spot.hour]}: ${strips}`;
		case 'bumper-guard':
			return `Bumper guard: ${strips}`;
		case 'handle':
			return `Handle: ${strips}`;
		case 'butt-cap':
			return `Butt cap: ${spot.weight} g`;
	}
}

/** What the diagram shows, for players who can't see it. The instructions have the rest. */
export function diagramDescription(frame: Frame, spots: Spot[]): string {
	const shape = frame.hoop.shape === 'isometric' ? 'an isometric' : 'a standard';
	const tape = spots.map((spot) => {
		if (spot.zone === 'butt-cap') return spotInBrief(spot);
		const { midpoint } = spot.zone === 'handle' ? spot : hoopLine(frame, spot);
		return `${spotInBrief(spot)}, midpoint ${midpoint.toFixed(1)} cm above the butt`;
	});
	return `Diagram of the racquet from the front, with ${shape} hoop and the tape at each spot. ${tape.join('. ')}.`;
}

export function listMisses(misses: SpecName[]): string {
	return new Intl.ListFormat('en').format(misses);
}
