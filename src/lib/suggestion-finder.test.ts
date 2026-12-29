import { describe, expect, test } from 'vitest';
import {
	findSuggestions,
	FIRST_SUGGESTIONS,
	moveHoopSpot,
	type AllowedZones,
	type Suggestion
} from './suggestion-finder';
import { stripCurve } from './hoop-geometry';
import {
	hoopLine,
	resultingSpecs,
	stripsToCut,
	type ChangeableSpecs,
	type HoopPlace,
	type HoopSpot,
	type InsideHoopSpot,
	type Racquet,
	type Spot
} from './specs-calculator';
import { hoopPlaces, midpointFromTip } from './tape-layout';

const tape = { weightPerCm: 0.1 };
const racquet: Racquet = {
	length: 68.58,
	hoop: { shape: 'standard', length: 34, width: 26 },
	specs: { weight: 300, balance: 32, swingweight: 300 }
};

function suggest(target: ChangeableSpecs, allowed?: AllowedZones): Suggestion[] {
	const outcome = findSuggestions(racquet, target, tape, allowed);
	if (outcome.kind !== 'suggestions') throw new Error(`No suggestions: ${outcome.kind}`);
	return outcome.suggestions;
}

const usesBumperGuard = ({ spots }: Suggestion) =>
	spots.some(({ zone }) => zone === 'bumper-guard');

/** The hoop positions a suggestion uses, such as '12 + 3'. Empty if it leaves the hoop alone. */
function combinationOf({ spots }: Suggestion): string {
	return hoopSpotsOf(spots)
		.map((spot) => (spot.zone === 'bumper-guard' ? 'bumper guard' : spot.hour))
		.join(' + ');
}

const hoopSpotsOf = (spots: Spot[]) =>
	spots.filter(
		(spot): spot is HoopSpot => spot.zone === 'inside-hoop' || spot.zone === 'bumper-guard'
	);

/** The suggestions shown before the player asks for more, and those after. */
const firstOf = (suggestions: Suggestion[]) => suggestions.slice(0, FIRST_SUGGESTIONS);
const restOf = (suggestions: Suggestion[]) => suggestions.slice(FIRST_SUGGESTIONS);

const isMatch = ({ misses }: Suggestion) => misses.length === 0;

const centred = (hour: 12 | 6, ...layers: number[]): Spot => ({
	zone: 'inside-hoop',
	hour,
	rows: 2,
	layers
});
const pair = (
	hour: 2 | 3 | 4,
	midpoint: number,
	...layers: number[]
): Spot => ({ zone: 'inside-hoop', hour, rows: 2, layers, midpoint });
const handle = (stripCount: number, stripLength: number, midpoint: number): Spot => ({
	zone: 'handle',
	stripCount,
	stripLength,
	midpoint
});

const fill = (weight: number): Spot => ({ zone: 'butt-cap', weight });

describe('a target reachable with known spots', () => {
	test.each<{ name: string; spots: Spot[] }>([
		{ name: 'tip and handle', spots: [centred(12, 15), handle(4, 12, 9)] },
		{ name: 'the most tape that fits', spots: [centred(12, 20, 18, 16), handle(8, 16, 10)] },
		{ name: 'tip only', spots: [centred(12, 18)] },
		{ name: '10 and 2, and handle', spots: [pair(2, 57.9, 15), handle(4, 12, 9)] },
		{ name: '3 and 9 only', spots: [pair(3, 51.6, 20)] },
		{ name: '4 and 8, and handle', spots: [pair(4, 45.2, 18), handle(2, 16, 10)] },
		{ name: "6 o'clock and handle", spots: [centred(6, 20), handle(2, 8, 12)] },
		{ name: 'two rows, and handle', spots: [pair(3, 51.6, 16), handle(4, 12, 9)] },
		{ name: 'stacks only', spots: [pair(3, 51.6, 19, 17, 15)] },
		{ name: 'a strip from 10 to 2 across the tip', spots: [centred(12, 31), handle(4, 12, 9)] },
		{
			name: 'tip, 10 and 2, and handle',
			spots: [centred(12, 12), pair(2, 57.9, 12), handle(8, 12, 9)]
		},
		{ name: 'tip, 3 and 9, and butt cap', spots: [centred(12, 20), pair(3, 51.6, 20), fill(12)] },
		{
			name: 'three hoop positions',
			spots: [centred(12, 14, 12), pair(3, 51.6, 12, 10), centred(6, 14, 12)]
		},
		{
			name: 'bumper guard, handle and butt cap',
			spots: [
				{ zone: 'bumper-guard', hour: 12, rows: 1, layers: [18, 16, 14] },
				handle(4, 12, 9),
				fill(10)
			]
		},
		{ name: 'handle only', spots: [handle(6, 10, 7.5)] },
		{ name: 'butt cap only', spots: [fill(20)] },
		{ name: 'tip and butt cap', spots: [centred(12, 15), fill(9.5)] },
		{ name: 'handle and butt cap', spots: [handle(8, 16, 10), fill(20)] },
		{ name: 'all three', spots: [pair(3, 51.6, 20, 18, 16), handle(8, 16, 10), fill(20)] }
	])('is matched: $name', ({ spots }) => {
		const target = resultingSpecs(racquet, spots, tape);
		const [suggestion] = suggest(target);
		expect(suggestion.misses).toEqual([]);
		expect(Math.abs(suggestion.specs.weight - target.weight)).toBeLessThanOrEqual(1);
		expect(Math.abs(suggestion.specs.balance - target.balance)).toBeLessThanOrEqual(0.1);
		expect(Math.abs(suggestion.specs.swingweight - target.swingweight)).toBeLessThanOrEqual(1);
		expect(suggestion.spots.length).toBeLessThanOrEqual(spots.length);
	});

	test('is matched on an isometric hoop', () => {
		const isometric: Racquet = { ...racquet, hoop: { ...racquet.hoop, shape: 'isometric' } };
		const spots = [centred(12, 15), handle(4, 12, 9)];
		const outcome = findSuggestions(isometric, resultingSpecs(isometric, spots, tape), tape);
		if (outcome.kind !== 'suggestions') throw new Error(`No suggestions: ${outcome.kind}`);
		const [{ spots: found, specs, misses }] = outcome.suggestions;
		expect(misses).toEqual([]);
		expect(specs).toEqual(resultingSpecs(isometric, found, tape));
	});

	test('is matched by stacks when it needs far more tape than single layers hold', () => {
		// Two rows all the way round the inside and one under the bumper guard come to about 21 g.
		const target = resultingSpecs(racquet, [pair(3, 51.6, 44, 42, 40)], tape);
		const [best] = suggest(target);
		expect(best.misses).toEqual([]);
		expect(Math.max(...best.spots.map((spot) => stripsToCut(spot).length))).toBe(3);
	});

	test('moves a pair away from its clock position only when that helps', () => {
		const at = (midpoint: number) =>
			suggest(resultingSpecs(racquet, [pair(3, midpoint, 20, 18, 16)], tape)).find(
				(suggestion) => combinationOf(suggestion) === '3'
			)!;
		expect(at(51.6)).toMatchObject({ misses: [], spots: [{ midpoint: 51.6 }] });
		const moved = at(54);
		expect(moved.misses).toEqual([]);
		expect((moved.spots[0] as { midpoint: number }).midpoint).toBeGreaterThan(52);
	});

	test('is matched with no more handle strips than it needs', () => {
		// About 0.8 to 3 g on the handle will do, and one pair holds up to 3.2 g.
		const [{ spots, misses }] = suggest(
			{ weight: 302, balance: 32, swingweight: 306 },
			{ buttCap: false }
		);
		expect(misses).toEqual([]);
		expect(spots.map((spot) => stripsToCut(spot).map(({ count }) => count))).toEqual([[1], [2]]);
	});

	test('reports the specs its rounded strips really give', () => {
		for (const { specs, spots } of suggest({ weight: 306.3, balance: 32.07, swingweight: 305.2 })) {
			expect(specs).toEqual(resultingSpecs(racquet, spots, tape));
		}
	});
});

describe('switching off the butt cap', () => {
	const usesFill = ({ spots }: Suggestion) => spots.some(({ zone }) => zone === 'butt-cap');

	test.each([
		{ weight: 312, balance: 31.5, swingweight: 303 },
		{ weight: 330, balance: 30, swingweight: 306 },
		{ weight: 320, balance: 30.3, swingweight: 301 }
	])('removes it from every suggestion: %o', (target) => {
		expect(suggest(target).some(usesFill)).toBe(true);
		expect(suggest(target, { buttCap: false }).some(usesFill)).toBe(false);
	});
});

describe('comparing combinations of hoop positions', () => {
	const targets: ChangeableSpecs[] = [
		{ weight: 303, balance: 32.3, swingweight: 310 },
		{ weight: 312, balance: 31.5, swingweight: 303 },
		{ weight: 330, balance: 33, swingweight: 345 },
		{ weight: 330, balance: 30, swingweight: 306 },
		{ weight: 340, balance: 32, swingweight: 305 },
		{ weight: 370, balance: 36, swingweight: 420 }
	];

	test.each(targets)('gives each combination one card, matches first: %o', (target) => {
		const suggestions = suggest(target);
		expect(suggestions.length).toBeLessThanOrEqual(10);
		expect(new Set(suggestions.map(combinationOf)).size).toBe(suggestions.length);
		const matches = suggestions.map(isMatch);
		expect(matches).toEqual([...matches].sort((a, b) => Number(b) - Number(a)));
	});

	test.each(targets)('never uses more than three spots, or the tip twice: %o', (target) => {
		for (const { spots } of suggest(target)) {
			expect(spots.length).toBeLessThanOrEqual(3);
			expect(hoopSpotsOf(spots).filter(({ hour }) => hour === 12).length).toBeLessThanOrEqual(1);
		}
	});

	test('never overlaps tape inside the hoop', () => {
		// Small, so that strips have to share the room.
		const small: Racquet = { ...racquet, hoop: { shape: 'standard', length: 20, width: 20 } };
		let compared = 0;
		for (const target of targets) {
			const outcome = findSuggestions(small, target, tape);
			for (const { spots } of 'suggestions' in outcome ? outcome.suggestions : []) {
				const inside = hoopSpotsOf(spots).filter(({ zone }) => zone === 'inside-hoop');
				/** The heights of the upper and lower ends of the longest strip on the right-hand side. */
				const ends = (spot: HoopSpot) => {
					const { outline, midpoint } = hoopLine(small, spot);
					const places = stripCurve(outline, midpoint, spot.layers[0]);
					return { upper: places[0].height, lower: places.at(-1)!.height };
				};
				for (let i = 1; i < inside.length; i++) {
					const [a, b] = [inside[i - 1], inside[i]];
					expect(ends(b).upper).toBeLessThanOrEqual(ends(a).lower + 1e-3);
					compared++;
				}
			}
		}
		expect(compared).toBeGreaterThan(0);
	});

	const isLow = (suggestion: Suggestion) =>
		hoopSpotsOf(suggestion.spots).some(({ hour }) => hour === 4 || hour === 6);

	test.each([true, false])(
		'keeps places for the tip with 10 and 2, and with 3 and 9, when they match (butt cap: %o)',
		(buttCap) => {
			const similar: Racquet = {
				length: 68.58,
				hoop: { shape: 'standard', length: 34.5, width: 27 },
				specs: { weight: 307.5, balance: 32.1, swingweight: 298 }
			};
			const target = { weight: 317.5, balance: 32.2, swingweight: 310 };
			const outcome = findSuggestions(similar, target, tape, { buttCap });
			const suggestions = 'suggestions' in outcome ? outcome.suggestions : [];
			const combinations = firstOf(suggestions).filter(isMatch).map(combinationOf);
			expect(combinations).toHaveLength(5);
			expect(suggestions).toHaveLength(10);
			expect(combinations).toContain('12 + 2');
			expect(combinations).toContain('12 + 3');
		}
	);

	test.each(targets)("puts tape at 4 and 8 or 6 o'clock after the rest: %o", (target) => {
		const suggestions = suggest(target);
		const groups = [firstOf(suggestions), restOf(suggestions)].flatMap((part) => [
			part.filter(isMatch),
			part.filter((suggestion) => !isMatch(suggestion))
		]);
		for (const group of groups) {
			const low = group.map(isLow);
			expect(low).toEqual([...low].sort((a, b) => Number(a) - Number(b)));
		}
	});

	test("still shows tape at 4 and 8 or 6 o'clock when nothing matches and it gets closest", () => {
		const suggestions = firstOf(suggest({ weight: 340, balance: 32, swingweight: 305 }));
		const weights = suggestions.map(({ specs }) => specs.weight);
		expect(suggestions.map(isLow)).toEqual([false, false, false, false, true]);
		expect(suggestions.every(({ misses }) => misses.join() === 'weight')).toBe(true);
		expect(Math.max(...weights)).toBe(weights[4]);
	});

	test('does not add a token strip to make a combination', () => {
		for (const { spots } of targets.flatMap((target) => suggest(target))) {
			const hoop = hoopSpotsOf(spots);
			if (hoop.length > 1) expect(Math.min(...hoop.map((s) => s.layers[0]))).toBeGreaterThanOrEqual(5);
		}
	});

	test('puts fewer spots first among equal matches', () => {
		// 4 g at 3 and 9 is enough by itself; other positions need a second spot too.
		const target = resultingSpecs(
			racquet,
			[{ zone: 'inside-hoop', hour: 3, rows: 2, layers: [10], midpoint: 51.6 }],
			tape
		);
		const matches = firstOf(suggest(target)).filter(({ misses }) => misses.length === 0);
		const spotCounts = matches.map(({ spots }) => spots.length);
		expect(new Set(spotCounts)).toEqual(new Set([1, 2]));
		expect(spotCounts).toEqual([...spotCounts].sort());
	});

	test('puts fewer layers first among equal matches with the same number of spots', () => {
		// Alone, the tip has room for this in two single rows. The one row under the bumper guard needs
		// a second layer, so it comes last even though it takes no more strips.
		const matches = suggest({ weight: 304, balance: 32.4, swingweight: 312 })
			.filter(isMatch)
			.filter(({ spots }) => spots.length === 1);
		expect(matches.map(combinationOf).sort()).toEqual(['12', '2', 'bumper guard']);
		expect(combinationOf(matches[2])).toBe('bumper guard');
		expect(matches.map(({ spots }) => stripsToCut(spots[0]).length)).toEqual([1, 1, 2]);
	});

	test('still offers hoop positions when the hoop can be left alone', () => {
		const suggestions = suggest({ weight: 303, balance: 31.8, swingweight: 301 });
		expect(suggestions.length).toBeGreaterThan(1);
		expect(suggestions.every(isMatch)).toBe(true);
		expect(suggestions.map(combinationOf).indexOf('')).toBe(0);
	});

	test('leaves out hoop positions where tape only does harm', () => {
		// The swingweight is already too high, and hoop tape raises it far more than handle strips do.
		const suggestions = suggest({ weight: 306, balance: 31.55, swingweight: 298 });
		expect(suggestions.map(combinationOf)).toEqual(['']);
	});

});

describe('moving a hoop spot', () => {
	/** The suggestion for a combination, and the same one with its spot at an hour moved. */
	const move = (
		target: ChangeableSpecs,
		combination: string,
		hour: number,
		place: HoopPlace,
		allowed?: AllowedZones
	) => {
		const original = suggest(target, allowed).find((s) => combinationOf(s) === combination)!;
		const spot = original.spots.find(
			(s): s is InsideHoopSpot => s.zone === 'inside-hoop' && s.hour === hour
		)!;
		return { original, moved: moveHoopSpot(racquet, target, tape, original, spot, place, allowed) };
	};

	test('works out the cut lengths and the other spots again', () => {
		const target = resultingSpecs(racquet, [pair(3, 48.5, 16), handle(4, 12, 9)], tape);
		const { original, moved } = move(target, '2', 2, { hour: 3, midpoint: 48.5 });
		expect(moved.misses).toEqual([]);
		expect(moved.spots[0]).toMatchObject({ zone: 'inside-hoop', hour: 3, midpoint: 48.5 });
		expect(moved.spots).not.toEqual(original.spots);
		expect(moved.specs).toEqual(resultingSpecs(racquet, moved.spots, tape));
	});

	test('can turn a strip across the tip into a pair, and a pair into one', () => {
		const target = { weight: 306, balance: 32.6, swingweight: 319 };
		const lower = move(target, '12', 12, { hour: 2, midpoint: 60 }).moved;
		expect(lower.spots[0]).toMatchObject({ hour: 2, midpoint: 60 });
		const higher = move(target, '2', 2, { hour: 12 }).moved;
		expect(higher.spots[0]).toMatchObject({ hour: 12, rows: 2 });
		expect(higher.spots[0]).not.toHaveProperty('midpoint');
	});

	test('keeps the other hoop positions, and never more than three spots', () => {
		const target = { weight: 330, balance: 33, swingweight: 345 };
		const { moved } = move(target, '12 + 3', 3, { hour: 4, midpoint: 46 });
		expect(combinationOf(moved)).toBe('12 + 4');
		expect(moved.spots.length).toBeLessThanOrEqual(3);
		const past = move(target, '12 + 3', 12, { hour: 6 }).moved;
		expect(combinationOf(past)).toBe('3 + 6');
	});

	test('makes room for it beside the other hoop positions', () => {
		// 10 and 2 has to move up or get shorter when 3 and 9 comes right up to it.
		const target = { weight: 330, balance: 33, swingweight: 345 };
		const places = hoopPlaces(racquet);
		const nearest = places.find(({ hour }) => hour === 3)!;
		const { moved } = move(target, '2 + 3', 3, nearest);
		const [upper, lower] = moved.spots as InsideHoopSpot[];
		expect(lower).toMatchObject(nearest);
		const room = midpointFromTip(racquet, lower) - midpointFromTip(racquet, upper);
		expect((upper.layers[0] + lower.layers[0]) / 2).toBeLessThanOrEqual(room + 1e-3);
	});

	test('gives the closest result and names its misses when the target cannot be matched', () => {
		const target = resultingSpecs(racquet, [centred(12, 18)], tape);
		const { moved } = move(target, '12', 12, { hour: 6 });
		expect(moved.spots[0]).toMatchObject({ hour: 6 });
		expect(moved.misses.length).toBeGreaterThan(0);
	});

	test('leaves out the butt cap when it is switched off', () => {
		const target = { weight: 330, balance: 30, swingweight: 306 };
		const usesFill = ({ spots }: Suggestion) => spots.some(({ zone }) => zone === 'butt-cap');
		const place = { hour: 3, midpoint: 50 } as const;
		expect(usesFill(move(target, '3', 3, place).moved)).toBe(true);
		expect(usesFill(move(target, '3', 3, place, { buttCap: false }).moved)).toBe(false);
	});
});

describe('under the bumper guard', () => {
	const bumperGuard = (...layers: number[]): Spot => ({
		zone: 'bumper-guard',
		hour: 12,
		rows: 1,
		layers
	});

	test.each<{ name: string; spots: Spot[] }>([
		{ name: 'a single strip', spots: [bumperGuard(14)] },
		{ name: 'the tallest stack', spots: [bumperGuard(20, 18, 16)] }
	])('finds a match when there is one: $name', ({ spots }) => {
		const found = suggest(resultingSpecs(racquet, spots, tape)).filter(usesBumperGuard);
		expect(found.length).toBeGreaterThan(0);
		expect(found[0].misses).toEqual([]);
		expect(found[0].spots.length).toBeLessThanOrEqual(spots.length);
	});

	test('gets no place ahead of better suggestions', () => {
		// It matches this too, but its one row needs a second layer where the others need one.
		const target = resultingSpecs(racquet, [centred(12, 19.5), handle(4, 14, 11)], tape);
		const suggestions = firstOf(suggest(target));
		expect(suggestions.map(combinationOf).sort()).toEqual(['12', '12 + 2', '12 + 3', '2', '3']);
		expect(suggestions.every(isMatch)).toBe(true);
	});
});

describe('a target out of reach', () => {
	test('still gets suggestions that gain a gram or more on a large miss', () => {
		const suggestions = suggest({ weight: 350, balance: 32, swingweight: 300 });
		expect(suggestions[0].specs.weight).toBeGreaterThan(301);
	});

	test('names the specs that fall short', () => {
		// 40 g is far more than balances, but tape can leave the balance and swingweight alone.
		const [{ misses }] = suggest({ weight: 340, balance: 32, swingweight: 305 });
		expect(misses).toEqual(['weight']);
	});

	test('puts swingweight and balance ahead of weight', () => {
		// The swingweight needs at least 1.5 g on the hoop. That alone would match the weight, but
		// holding the balance takes more tape on the handle.
		const [{ specs, misses }] = suggest({ weight: 300.5, balance: 32, swingweight: 306 });
		expect(misses).toEqual(['weight']);
		expect(specs.weight).toBeGreaterThan(302);
	});

	test('never gives up balance to gain weight', () => {
		// The fullest stacks still leave the balance too low. Handle strips would add some of the
		// missing weight, but pull the balance lower still.
		const [best] = suggest({ weight: 370, balance: 36, swingweight: 420 });
		expect(best.spots).toEqual(hoopSpotsOf(best.spots));
		expect(best.misses).toContain('balance');
	});
});

describe('why a target is out of reach', () => {
	const lighter: Racquet = {
		length: 68.58,
		hoop: { shape: 'standard', length: 34.5, width: 27 },
		specs: { weight: 300, balance: 31, swingweight: 290 }
	};
	const reachOf = (target: ChangeableSpecs) => {
		const outcome = findSuggestions(lighter, target, tape);
		return 'reach' in outcome ? outcome.reach : undefined;
	};

	test('no tape anywhere gives so little swingweight for that weight and balance', () => {
		// 20 g has to average 55 cm above the butt. All of it at 55 cm adds 0.02 × 45² = 40.5, and any
		// other arrangement adds more.
		const reach = reachOf({ weight: 320, balance: 32.5, swingweight: 314 });
		expect(reach).toEqual({ kind: 'too-little-swingweight', least: expect.closeTo(330.5, 6) });
	});

	test('no tape anywhere gives so much swingweight for that weight and balance', () => {
		// The most comes from splitting the 20 g between the butt and the very end of the racquet:
		// 16.0397 g at 68.58 cm and 3.9603 g at 0 cm add 55.0425 + 0.3960.
		const reach = reachOf({ weight: 320, balance: 32.5, swingweight: 360 });
		expect(reach).toEqual({ kind: 'too-much-swingweight', most: expect.closeTo(345.439, 2) });
	});

	test('the added weight could not move the balance that far from anywhere', () => {
		// 5 g would have to sit 153.5 cm above the butt.
		const reach = reachOf({ weight: 305, balance: 33, swingweight: 300 });
		expect(reach).toEqual({ kind: 'balance-too-far' });
	});

	test('is not given when a suggestion matches', () => {
		expect(reachOf({ weight: 302, balance: 31.1, swingweight: 294 })).toBeUndefined();
	});

	test.each([
		// Exactly, this needs 317.4, but 19 g around 46 cm comes within tolerance of all three. It
		// would have to be bunched closer together than stacks and handle strips allow.
		{ weight: 320, balance: 32, swingweight: 314 }
	])('tape somewhere could do it, but not in this layout: %o', (target) => {
		expect(reachOf(target)).toEqual({ kind: 'beyond-this-layout' });
	});
});

describe('no tape to suggest', () => {
	test('a target lighter than the racquet is rejected', () => {
		const target = { weight: 299.5, balance: 32, swingweight: 300 };
		expect(findSuggestions(racquet, target, tape)).toEqual({ kind: 'target-lighter' });
	});

	test('a racquet already at the target needs none', () => {
		expect(findSuggestions(racquet, racquet.specs, tape)).toEqual({ kind: 'already-matches' });
	});

	test('a target tape could only move away from gets none', () => {
		const target = { weight: 300, balance: 32, swingweight: 280 };
		expect(findSuggestions(racquet, target, tape)).toEqual({
			kind: 'tape-cannot-help',
			misses: ['swingweight'],
			reach: { kind: 'too-little-swingweight', least: 300 }
		});
	});
});
