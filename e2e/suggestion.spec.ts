import { expect, test } from '@playwright/test';

test('a player enters specs and compares suggestions', async ({ page }) => {
	await page.goto('/');

	await page.getByLabel('Racquet length').fill('68.58');
	await page.getByLabel('Hoop length').fill('34');
	await page.getByLabel('Hoop width').fill('26');

	const current = page.getByRole('group', { name: 'Current specs' });
	await current.getByLabel('Weight (g)').fill('300');
	await current.getByLabel('Balance').fill('32');
	await current.getByLabel('Swingweight').fill('300');

	const target = page.getByRole('group', { name: 'Target specs' });
	await target.getByLabel('Weight (g)').fill('312');
	await target.getByLabel('Balance').fill('31.5');
	await target.getByLabel('Swingweight').fill('303');
	await target.getByLabel('Swingweight').press('Enter');

	const report = page.getByRole('region', { name: 'Suggestions' });
	await expect(report.getByRole('heading', { name: 'Suggestions' })).toBeFocused();
	const cards = report.getByRole('article');
	await expect(cards).toHaveCount(5);

	const pair = report.getByRole('article', { name: "3 and 9 o'clock" });
	await expect(pair).toContainText('This matches your target');
	const hoop = pair.getByRole('listitem').filter({ hasText: 'Inside of the hoop' });
	await expect(hoop).toContainText(/Cut 2 strips, each \d+(\.5)? cm long/);
	await expect(hoop).toContainText('one on each side');
	await expect(hoop).toContainText('midpoint 51.6 cm above the butt');

	const handle = pair.getByRole('listitem').filter({ hasText: 'Handle' });
	await expect(handle).toContainText(/Cut [2468] strips, each \d+(\.5)? cm long/);
	await expect(handle).toContainText(/[1234] on each side/);
	await expect(handle).toContainText(/midpoint\s+\d+\.\d cm above the butt/);

	const weight = pair.getByRole('row', { name: /^Weight/ });
	await expect(weight.getByRole('cell').first()).toHaveText('312.0');
	await expect(weight.getByRole('cell').nth(1)).toHaveText(/^31[123]\.\d$/);

	const tip = report.getByRole('article', { name: "Tip, 12 o'clock" });
	await expect(tip).toContainText(/Cut 1 strip, \d+(\.5)? cm long/);
	await expect(tip).toContainText("centred on 12 o'clock");

	const nearMiss = cards.last();
	await expect(nearMiss).toHaveAccessibleName(/6 o'clock/);
	await expect(nearMiss).toContainText('Near miss. This misses on swingweight.');

	const spotWeights = pair.getByRole('table', { name: 'Each spot as a point weight' });
	await expect(spotWeights).toBeHidden();
	await pair.locator('summary').focus();
	await page.keyboard.press('Enter');
	await expect(spotWeights.getByRole('row')).toHaveCount(3);
	await expect(spotWeights.getByRole('row', { name: /hoop/ })).toContainText('51.6');

	// Nothing scrolls sideways on the narrowest phones, even with details open.
	await page.setViewportSize({ width: 320, height: 640 });
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBe(0);
});
