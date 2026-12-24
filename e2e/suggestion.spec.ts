import { expect, test } from '@playwright/test';

test('a player enters specs and reads a suggestion', async ({ page }) => {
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

	const suggestion = page.getByRole('region', { name: 'Suggestion' });
	await expect(suggestion.getByRole('heading', { name: 'Suggestion' })).toBeFocused();
	await expect(suggestion).toContainText('This matches your target');

	const tip = suggestion.getByRole('listitem').filter({ hasText: 'Inside of the hoop' });
	await expect(tip).toContainText(/Cut 1 strip, \d+(\.5)? cm long/);
	await expect(tip).toContainText("centred on 12 o'clock");

	const handle = suggestion.getByRole('listitem').filter({ hasText: 'Handle' });
	await expect(handle).toContainText(/Cut 8 strips, each \d+(\.5)? cm long/);
	await expect(handle).toContainText('4 on each side');
	await expect(handle).toContainText(/midpoint \d+\.\d cm above the butt/);

	const weight = suggestion.getByRole('row', { name: /Weight/ });
	await expect(weight.getByRole('cell').first()).toHaveText('312.0');
	await expect(weight.getByRole('cell').nth(1)).toHaveText(/^31[123]\.\d$/);
});
