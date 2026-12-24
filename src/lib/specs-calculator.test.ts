import { expect, test } from 'vitest';
import { resultingSpecs, type Racquet } from './specs-calculator';

const tape = { weightPerCm: 0.1 };
const racquet: Racquet = {
	length: 68.58,
	hoop: { length: 34, width: 26 },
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
		{ ...racquet, length: 61, hoop: { length: 22, width: 22 } },
		[{ zone: 'inside-hoop', stripCount: 1, stripLength: 15.707963 }],
		tape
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
			{ zone: 'inside-hoop', stripCount: 1, stripLength: 0.5 },
			{ zone: 'handle', stripCount: 2, stripLength: 0.5, midpoint: 12 }
		],
		tape
	);
	expect(specs.weight).toBeCloseTo(300.15, 9);
	expect(specs.balance).toBeCloseTo(9604.579 / 300.15, 4);
	expect(specs.swingweight).toBeCloseTo(300.16618, 3);
});
