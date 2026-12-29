import { expect, test, vi } from 'vitest';
import { pointWeight, resultingSpecs, stripsToCut, type Racquet } from './specs-calculator';

// Widest halfway, a standard hoop that is as long as it is wide is a circle, which has exact answers.
vi.mock('./assumptions', async (original) => ({
	...(await original<typeof import('./assumptions')>()),
	WIDEST_FROM_TIP: { standard: 0.5, isometric: 0.43 }
}));

const tape = { weightPerCm: 0.1 };
/** Two rows of this weigh the same as one strip of the other. */
const halfTape = { weightPerCm: 0.05 };
const racquet: Racquet = {
	length: 68.58,
	hoop: { shape: 'standard', length: 34, width: 26 },
	specs: { weight: 300, balance: 32, swingweight: 300 }
};

test('no tape leaves the specs as they are', () => {
	expect(resultingSpecs(racquet, [], tape)).toEqual(racquet.specs);
});

test('handle strips add their weight, move the balance and count their spread in swingweight', () => {
	// 1.2 g at 15 cm: 0.0012 kg × (5² + 6²/12) = 0.0336 kg·cm²; balance (9600 + 18) / 301.2.
	const specs = resultingSpecs(
		racquet,
		[{ zone: 'handle', stripCount: 2, stripLength: 6, midpoint: 15 }],
		tape
	);
	expect(specs.weight).toBeCloseTo(301.2, 9);
	expect(specs.balance).toBeCloseTo(31.93227, 5);
	expect(specs.swingweight).toBeCloseTo(300.0336, 9);
});

test('a tip strip counts from its own centre of mass, below the tip', () => {
	// A quarter of a circle of radius 10 topping out at 60 cm: 1.5708 g, centre of mass 59.00316 cm,
	// spread 0.77404 cm². The same weight as a point at the tip would add 3.927 kg·cm².
	const specs = resultingSpecs(
		{ ...racquet, length: 61, hoop: { shape: 'standard', length: 22, width: 22 } },
		[{ zone: 'inside-hoop', hour: 12, rows: 2, layers: [15.707963] }],
		halfTape
	);
	expect(specs.weight).toBeCloseTo(301.5708, 4);
	expect(specs.balance).toBeCloseTo(32.14065, 4);
	expect(specs.swingweight).toBeCloseTo(303.7732, 3);
});

test('very short strips agree with point weights', () => {
	// 0.05 g at 67.58 cm and 0.1 g at 12 cm: 0.16578 + 0.0004 kg·cm².
	const specs = resultingSpecs(
		racquet,
		[
			{ zone: 'inside-hoop', hour: 12, rows: 2, layers: [0.5] },
			{ zone: 'handle', stripCount: 4, stripLength: 0.5, midpoint: 12 }
		],
		halfTape
	);
	expect(specs.weight).toBeCloseTo(300.15, 9);
	expect(specs.balance).toBeCloseTo(9604.579 / 300.15, 4);
	expect(specs.swingweight).toBeCloseTo(300.16618, 3);
});

test("a pair counts both sides from their centre of mass, not from their midpoints", () => {
	// Two quarters of a circle of radius 10 with its centre at 50 cm, midpoints at 55 cm:
	// 3.14159 g, centre of mass 54.50158 cm, spread 13.8203 cm².
	const spot = { zone: 'inside-hoop', hour: 2, rows: 2, layers: [15.707963], midpoint: 55 } as const;
	const round: Racquet = { ...racquet, length: 61, hoop: { shape: 'standard', length: 22, width: 22 } };
	const specs = resultingSpecs(round, [spot], halfTape);
	expect(specs.weight).toBeCloseTo(303.14159, 4);
	expect(specs.balance).toBeCloseTo((9600 + 171.2218) / 303.14159, 4);
	expect(specs.swingweight).toBeCloseTo(306.2649, 3);

	const point = pointWeight(round, spot, halfTape);
	expect(point.weight).toBeCloseTo(3.14159, 4);
	expect(point.centreOfMass).toBeCloseTo(54.50158, 4);
});

test("a strip centred on 6 o'clock balances above the bottom of the hoop", () => {
	// The quarter circle at the tip, upside down: 9.00316 cm below the centre instead of above.
	const point = pointWeight(
		{ length: 61, hoop: { shape: 'standard', length: 22, width: 22 } },
		{ zone: 'inside-hoop', hour: 6, rows: 2, layers: [15.707963] },
		tape
	);
	expect(point.centreOfMass).toBeCloseTo(40.99684, 4);
});

test('each layer of a stack counts from its own centre of mass, with its own spread', () => {
	// On a circle of radius 10 with its centre at 50 cm, a strip of length L has its centre of mass
	// 200/L × sin(L/20) above the centre. For 15, 13 and 11 cm that is at 59.08852, 59.31056 and
	// 59.50340 cm, so 59.27955 cm for both rows of the whole stack. The mean of (y − 10)² over each
	// strip, worked out by integration, gives 18.94567 kg·cm² in all.
	const spot = { zone: 'inside-hoop', hour: 12, rows: 2, layers: [15, 13, 11] } as const;
	const round: Racquet = { ...racquet, length: 61, hoop: { shape: 'standard', length: 22, width: 22 } };
	const point = pointWeight(round, spot, tape);
	expect(point.weight).toBeCloseTo(7.8, 9);
	expect(point.centreOfMass).toBeCloseTo(59.27955, 4);
	expect(resultingSpecs(round, [spot], tape).swingweight).toBeCloseTo(318.94567, 3);
});

test('a stacked pair counts both rows on both sides', () => {
	const spot = { zone: 'inside-hoop', hour: 3, rows: 2, layers: [10, 8, 6], midpoint: 51.6 } as const;
	expect(pointWeight(racquet, spot, tape).weight).toBeCloseTo(9.6, 9);
});

test('a fill counts its whole weight 3 cm above the butt', () => {
	// 10 g at 3 cm: 0.01 kg × 7² = 0.49 kg·cm²; balance (9600 + 30) / 310.
	const spot = { zone: 'butt-cap', weight: 10 } as const;
	const specs = resultingSpecs(racquet, [spot], tape);
	expect(specs.weight).toBeCloseTo(310, 9);
	expect(specs.balance).toBeCloseTo(31.06452, 5);
	expect(specs.swingweight).toBeCloseTo(300.49, 9);
	expect(pointWeight(racquet, spot, tape)).toEqual({ weight: 10, centreOfMass: 3 });
	expect(stripsToCut(spot)).toEqual([]);
});

test('tape under the bumper guard follows the outside of the hoop, in one row', () => {
	// The same circle and layers as the stack above, but now radius 10 is the outside of the hoop,
	// and one row holds half the weight.
	const spot = { zone: 'bumper-guard', hour: 12, rows: 1, layers: [15, 13, 11] } as const;
	const round: Racquet = { ...racquet, length: 60, hoop: { shape: 'standard', length: 20, width: 20 } };
	const point = pointWeight(round, spot, tape);
	expect(point.weight).toBeCloseTo(3.9, 9);
	expect(point.centreOfMass).toBeCloseTo(59.27955, 4);
	expect(resultingSpecs(round, [spot], tape).swingweight).toBeCloseTo(309.47283, 3);
	expect(stripsToCut(spot).map(({ count }) => count)).toEqual([1, 1, 1]);
});
