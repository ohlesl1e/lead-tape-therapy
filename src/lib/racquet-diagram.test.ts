import { describe, expect, test } from 'vitest';
import { drawRacquet, LABEL_SPACING } from './racquet-diagram';
import type { Frame, Spot } from './specs-calculator';

const frame: Frame = { length: 68.58, hoop: { shape: 'isometric', length: 34, width: 26 } };
const tip: Spot = { zone: 'inside-hoop', hour: 12, rows: 2, layers: [10] };
const pair: Spot = { zone: 'inside-hoop', hour: 3, midpoint: 52.5, rows: 2, layers: [10, 8] };
const bumperGuard: Spot = { zone: 'bumper-guard', hour: 12, rows: 1, layers: [10] };
const handle: Spot = { zone: 'handle', stripCount: 4, stripLength: 10, midpoint: 9.3 };
const fill: Spot = { zone: 'butt-cap', weight: 5 };

describe('midpoint lines', () => {
	test('are at the height of each spot with strips, from the tip down', () => {
		const { midpoints } = drawRacquet(frame, [fill, handle, pair, tip]);
		expect(midpoints).toHaveLength(3);
		[67.58, 52.5, 9.3].forEach((height, i) => {
			expect(midpoints[i].height).toBeCloseTo(height, 6);
			expect(midpoints[i].labelHeight).toBe(midpoints[i].height);
		});
	});

	test('keep their places when their labels have to make room for each other', () => {
		const { midpoints } = drawRacquet(frame, [tip, bumperGuard]);
		expect(midpoints[0].height).toBeCloseTo(68.58, 6);
		expect(midpoints[1].height).toBeCloseTo(67.58, 6);
		expect(midpoints[0].labelHeight - midpoints[1].labelHeight).toBeCloseTo(LABEL_SPACING, 9);
	});
});
