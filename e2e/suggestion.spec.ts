import { expect, test, type Page } from '@playwright/test';

const sidewaysOverflow = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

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

	// Without the butt cap, until it is switched on below.
	const buttCap = page.getByRole('checkbox', { name: 'Use the butt cap' });
	await expect(buttCap).toBeChecked();
	await buttCap.focus();
	await page.keyboard.press('Space');
	await expect(buttCap).not.toBeChecked();
	await target.getByLabel('Swingweight').press('Enter');

	const report = page.getByRole('region', { name: 'Suggestions' });
	await expect(report.getByRole('heading', { name: 'Suggestions' })).toBeFocused();
	const cards = report.getByRole('article');
	await expect(cards).toHaveCount(5);
	await expect(report).not.toContainText('Butt cap');

	const pair = report.getByRole('article', { name: "3 and 9 o'clock", exact: true });
	await expect(pair).toContainText('This matches your target');
	const hoop = pair.getByRole('listitem').filter({ hasText: 'Inside of the hoop' });
	await expect(hoop).toContainText(/Cut 2 strips, each \d+(\.5)? cm long/);
	await expect(hoop).toContainText('Stick one strip on both the left and right of the hoop');
	await expect(hoop).toContainText('midpoint 51.6 cm above the butt');

	const handle = pair.getByRole('listitem').filter({ hasText: 'Handle' });
	await expect(handle).toContainText(/Cut [2468] strips, each \d+(\.5)? cm long/);
	await expect(handle).toContainText(/[1234] on each\s+side/);
	await expect(handle).toContainText(/midpoint\s+\d+\.\d cm above the butt/);

	const weight = pair.getByRole('row', { name: /^Weight/ });
	await expect(weight.getByRole('cell').first()).toHaveText('312.0');
	await expect(weight.getByRole('cell').nth(1)).toHaveText(/^31[123]\.\d$/);

	const bottom = report.getByRole('article', { name: "6 o'clock", exact: true });
	await expect(bottom).toContainText(/Cut 1 strip, \d+(\.5)? cm long/);
	await expect(bottom).toContainText("centred on 6 o'clock");

	// Several hoop positions together get a card too, with instructions for each.
	const combined = report.getByRole('article', { name: / \+ / });
	await expect(combined).toHaveCount(1);
	await expect(combined).toContainText('This matches your target');
	await expect(combined.getByRole('heading', { level: 4, name: /^Inside of the hoop/ })).toHaveCount(2);

	const spotWeights = pair.getByRole('table', { name: 'Each spot as a point weight' });
	await expect(spotWeights).toBeHidden();
	await pair.locator('summary').focus();
	await page.keyboard.press('Enter');
	await expect(spotWeights.getByRole('row')).toHaveCount(3);
	await expect(spotWeights.getByRole('row', { name: /hoop/ })).toContainText('51.6');

	// Nothing scrolls sideways on the narrowest phones, even with details open.
	await page.setViewportSize({ width: 320, height: 640 });
	expect(await sidewaysOverflow(page)).toBe(0);

	// A strip can run right across the tip, inside the hoop or under the bumper guard.
	await target.getByLabel('Weight (g)').fill('303');
	await target.getByLabel('Balance').fill('32.3');
	await target.getByLabel('Swingweight').fill('310');
	await target.getByLabel('Swingweight').press('Enter');

	const tip = report.getByRole('article', { name: "Tip, 12 o'clock", exact: true });
	await expect(tip).toContainText('Cut 1 strip, 31 cm long');
	await expect(tip).toContainText(
		/centred on 12 o'clock, so that it runs from 10 to 2 o'clock\s+across the tip\./
	);

	const bumperGuard = report.getByRole('article', {
		name: "Tip, 12 o'clock, under the bumper guard",
		exact: true
	});
	await expect(bumperGuard).toContainText(
		'Needs the strings out. Save this for a restring, and tape under the bumper guard before stringing.'
	);
	const outside = bumperGuard.getByRole('listitem').filter({ hasText: 'Under the bumper guard' });
	await expect(outside).toContainText(/Cut 1 strip, \d+(\.5)? cm long/);
	await expect(outside).toContainText("on the outside of the hoop, centred on 12 o'clock.");
	await expect(outside).not.toContainText(/rows?\b|inside/i);

	await target.getByLabel('Weight (g)').fill('304');
	await target.getByLabel('Balance').fill('32.4');
	await target.getByLabel('Swingweight').fill('312');
	await target.getByLabel('Swingweight').press('Enter');
	const singleStack = bumperGuard.getByRole('listitem').filter({ hasText: 'Make 1 stack' });
	await expect(singleStack.getByRole('list').getByRole('listitem')).toHaveText([
		/^Layer 1, against the frame: 1 strip, \d+(\.5)? cm long$/,
		/^Layer 2: 1 strip, \d+(\.5)? cm long$/
	]);
	await expect(singleStack).toContainText("on the outside of the hoop, centred on 12 o'clock");

	// A heavier target takes stacks.
	await target.getByLabel('Weight (g)').fill('330');
	await target.getByLabel('Balance').fill('33');
	await target.getByLabel('Swingweight').fill('345');
	await page.getByRole('button', { name: 'Suggest tape' }).press('Enter');

	await expect(pair).toContainText('This matches your target');
	const stack = pair.getByRole('listitem').filter({ hasText: 'Inside of the hoop' });
	await expect(stack).toContainText('Make 4 identical stacks');
	const layers = stack.getByRole('list').getByRole('listitem');
	await expect(layers).toHaveCount(2);
	await expect(layers.first()).toHaveText(
		/^Layer 1, against the frame: 4 strips, each \d+(\.5)? cm long, 1 for each stack$/
	);
	await expect(layers.last()).toHaveText(/^Layer 2: 4 strips, each \d+(\.5)? cm long, 1 for each stack$/);
	expect((await stack.innerText()).match(/51\.6 cm above the butt/g)).toHaveLength(1);
	expect(await sidewaysOverflow(page)).toBe(0);

	// This one needs the butt cap, so the report points to the switch.
	await target.getByLabel('Weight (g)').fill('330');
	await target.getByLabel('Balance').fill('30');
	await target.getByLabel('Swingweight').fill('306');
	await target.getByLabel('Swingweight').press('Enter');
	await expect(cards.first()).toContainText('Near miss. This misses on');
	await expect(report).toContainText('The butt cap is switched off. Switching it on may help.');

	// Switching the butt cap back on clears the report, so it never disagrees with the form.
	await buttCap.press('Space');
	await expect(report).toBeHidden();
	await target.getByLabel('Swingweight').press('Enter');

	const fill = pair.getByRole('listitem').filter({ hasText: 'Butt cap' });
	await expect(fill).toContainText(/finished fill should weigh \d+(\.5)? g,\s+lead and silicone together/);
	await expect(fill).not.toContainText(/\bcm\b|midpoint|cut/i);
	await pair.locator('summary').press('Enter');
	await expect(spotWeights.getByRole('row')).toHaveCount(4);
	await expect(spotWeights.getByRole('row', { name: /Butt cap/ })).toContainText('3.0');
	expect(await sidewaysOverflow(page)).toBe(0);

	await target.getByLabel('Weight (g)').fill('315');
	await target.getByLabel('Balance').fill('30.6');
	await target.getByLabel('Swingweight').fill('301');
	await target.getByLabel('Swingweight').press('Enter');
	await expect(report.getByRole('article', { name: 'Butt cap only' })).toContainText(
		'This matches your target'
	);

});
