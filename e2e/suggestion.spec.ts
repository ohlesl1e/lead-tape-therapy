import { expect, test, type Locator, type Page } from '@playwright/test';

const sidewaysOverflow = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Cards start collapsed. */
const open = (card: Locator) => card.locator('summary').first().click();

test('a player enters specs and compares suggestions', async ({ page }) => {
	await page.goto('/');

	await page.getByLabel('Racquet length').fill('27');
	await page.getByLabel('Length unit').selectOption('cm');
	await expect(page.getByLabel('Racquet length')).toHaveValue('68.58');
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
	const summary = pair.locator('summary').first();
	await expect(summary).toContainText('Match');
	await expect(summary).toContainText(/3 and 9: 4 × \d+(\.5)? cm/);
	await expect(summary).toContainText(/Handle: [2468] × \d+(\.5)? cm/);
	await expect(summary).toContainText(/31[123]\.\d g · 31\.\d\d cm ·\s+30[234]\.\d kg·cm²/);
	await expect(pair.getByText('This matches your target')).toBeHidden();
	await summary.focus();
	await page.keyboard.press('Enter');
	await expect(pair.getByText('This matches your target')).toBeVisible();
	const hoop = pair.getByRole('listitem').filter({ hasText: 'Inside of the hoop' });
	await expect(hoop).toContainText(/Cut 4 strips, each \d+(\.5)? cm long/);
	await expect(hoop).toContainText(
		/both rows, one on each side of the strings\. Stick one strip in each row\s+on both the left and right/
	);
	await expect(hoop).toContainText('midpoint 51.6 cm above the butt');

	const handle = pair.getByRole('listitem').filter({ hasText: 'Handle, under the grip' });
	await expect(handle).toContainText(/Cut [2468] strips, each \d+(\.5)? cm long/);
	await expect(handle).toContainText(/[1234] on each\s+side/);
	await expect(handle).toContainText(/midpoint\s+\d+\.\d cm above the butt/);

	const weight = pair.getByRole('row', { name: /^Weight/ });
	await expect(weight.getByRole('cell').first()).toHaveText('312.0');
	await expect(weight.getByRole('cell').nth(1)).toHaveText(/^31[123]\.\d$/);

	// Tape at 6 o'clock comes after the rest.
	const bottom = report.getByRole('article', { name: "6 o'clock", exact: true });
	await expect(bottom).toContainText(/Cut 2 strips, each \d+(\.5)? cm long/);
	await expect(bottom).toContainText("centred on 6 o'clock");
	await expect(cards.last()).toContainText("centred on 6 o'clock");

	const spotWeights = pair.getByRole('table', { name: 'Each spot as a point weight' });
	await expect(spotWeights).toBeHidden();
	await pair.locator('summary', { hasText: 'Details' }).press('Enter');
	await expect(spotWeights.getByRole('row')).toHaveCount(3);
	await expect(spotWeights.getByRole('row', { name: /hoop/ })).toContainText('51.6');

	// Nothing scrolls sideways on the narrowest phones, even with details open.
	await page.setViewportSize({ width: 320, height: 640 });
	expect(await sidewaysOverflow(page)).toBe(0);

	// The rest are one click away, and the focus moves on to them.
	const more = report.getByRole('button', { name: /^Show \d more$/ });
	const extra = Number((await more.innerText()).match(/\d/)![0]);
	await more.click();
	await expect(cards).toHaveCount(5 + extra);
	await expect(more).toHaveCount(0);
	await expect(cards.nth(5).locator('summary').first()).toBeFocused();

	// The report stays while the entries change, and says that it is out of date.
	const notice = report.getByText("You've changed your entries.");
	await expect(notice).toHaveCount(0);
	await target.getByLabel('Weight (g)').fill('306');
	await expect(cards).toHaveCount(5 + extra);
	await expect(notice).toBeVisible();

	// A strip can run right across the tip, inside the hoop or under the bumper guard.
	await target.getByLabel('Weight (g)').fill('306');
	await target.getByLabel('Balance').fill('32.6');
	await target.getByLabel('Swingweight').fill('319');
	await target.getByLabel('Swingweight').press('Enter');

	await expect(notice).toHaveCount(0);
	await expect(cards).toHaveCount(5);

	const tip = report.getByRole('article', { name: "Tip, 12 o'clock", exact: true });
	await expect(tip).toContainText('Cut 2 strips, each 31 cm long');
	await expect(tip).toContainText(
		/centred on 12 o'clock, so that it runs from 10 to 2 o'clock\s+across the tip\./
	);

	// The tip with 10 and 2, and with 3 and 9, get cards too, with instructions for each position.
	for (const name of ["Tip, 12 o'clock + 10 and 2 o'clock", "Tip, 12 o'clock + 3 and 9 o'clock"]) {
		const combined = report.getByRole('article', { name, exact: true });
		await open(combined);
		await expect(combined).toContainText('This matches your target');
		await expect(
			combined.getByRole('heading', { level: 4, name: /^Inside of the hoop/ })
		).toHaveCount(2);
	}

	const bumperGuard = report.getByRole('article', {
		name: "Tip, 12 o'clock, under the bumper guard",
		exact: true
	});
	await expect(bumperGuard).toContainText(
		'Needs the strings out. Save this for a restring, and tape under the bumper guard before stringing.'
	);
	await expect(bumperGuard.locator('summary').first()).toContainText('needs the strings out');
	await open(bumperGuard);
	const singleStack = bumperGuard.getByRole('listitem').filter({ hasText: 'Make 1 stack' });
	await expect(singleStack.getByRole('list').getByRole('listitem')).toHaveText([
		/^Layer 1, against the frame: 1 strip, \d+(\.5)? cm long$/,
		/^Layer 2: 1 strip, \d+(\.5)? cm long$/
	]);
	await expect(singleStack).toContainText("on the outside of the hoop, centred on 12 o'clock");
	await expect(singleStack).not.toContainText(/rows?\b|inside/i);

	// A heavier target takes stacks.
	await target.getByLabel('Weight (g)').fill('330');
	await target.getByLabel('Balance').fill('33');
	await target.getByLabel('Swingweight').fill('345');
	await page.getByRole('button', { name: 'Suggest tape' }).press('Enter');

	await open(pair);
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

	await buttCap.press('Space');
	await expect(notice).toBeVisible();
	await target.getByLabel('Swingweight').press('Enter');
	await expect(notice).toHaveCount(0);
	await open(pair);

	const fill = pair.getByRole('listitem').filter({ hasText: 'finished fill' });
	await expect(fill).toContainText(/finished fill should weigh \d+(\.5)? g,\s+lead and silicone together/);
	await expect(fill).not.toContainText(/\bcm\b|midpoint|cut/i);
	await pair.locator('summary', { hasText: 'Details' }).press('Enter');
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

test('a player chooses units and gets help with entries', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto('/');
	const lengthUnit = page.getByLabel('Length unit');
	const hoopUnit = page.getByLabel('Hoop unit');
	const weightUnit = page.getByLabel('Weight unit');
	const balanceUnit = page.getByLabel('Balance unit');
	const suggest = page.getByRole('button', { name: 'Suggest tape' });
	await expect(suggest).toBeEnabled();
	await expect(lengthUnit).toHaveValue('in');
	await expect(hoopUnit).toHaveValue('cm');
	await expect(weightUnit).toHaveValue('g');
	await expect(balanceUnit).toHaveValue('cm');
	const current = page.getByRole('group', { name: 'Current specs' });
	const target = page.getByRole('group', { name: 'Target specs' });
	for (const group of [current, target]) {
		await expect(group).toHaveAccessibleDescription(
			/^Measure both racquets the same way, ideally unstrung and without an overgrip\..*wrong answers\.$/
		);
	}
	const field = (group: Locator, name: string) => group.getByRole('textbox', { name: new RegExp(`^${name}`) });
	const length = page.getByLabel('Racquet length');

	// Points can't be worked out without the length, so the values stay in cm.
	await field(current, 'Balance').fill('31.75');
	await field(target, 'Balance').fill('35.56');
	await balanceUnit.selectOption('points');
	await expect(balanceUnit).toHaveValue('cm');
	await expect(balanceUnit).toHaveAccessibleDescription(/enter a valid racquet length first/);
	await expect(field(current, 'Balance')).toHaveValue('31.75');

	await length.fill('27');
	await balanceUnit.selectOption('points');
	await expect(field(current, 'Balance')).toHaveValue('8');
	await expect(current.getByLabel('Balance direction')).toHaveValue('light');
	await expect(field(target, 'Balance')).toHaveValue('4');
	await expect(target.getByLabel('Balance direction')).toHaveValue('heavy');

	// One choice changes both current and target, and nothing drifts on the way back.
	await field(current, 'Weight').fill('301');
	await field(target, 'Weight').fill('16');
	await weightUnit.selectOption('oz');
	await expect(field(current, 'Weight')).toHaveValue('10.62');
	await weightUnit.selectOption('g');
	await expect(field(current, 'Weight')).toHaveValue('301');
	await balanceUnit.selectOption('in');
	await expect(field(current, 'Balance')).toHaveValue('12.5');
	await balanceUnit.selectOption('cm');
	await expect(field(target, 'Balance')).toHaveValue('35.56');

	// The hoop has its own unit, apart from the racquet's length.
	const hoopLength = page.getByLabel('Hoop length');
	const hoopWidth = page.getByLabel('Hoop width');
	await hoopLength.fill('34.29');
	await hoopWidth.fill('25.4');
	await lengthUnit.selectOption('cm');
	await expect(length).toHaveValue('68.58');
	await expect(hoopLength).toHaveValue('34.29');
	await lengthUnit.selectOption('in');
	await hoopUnit.selectOption('in');
	await expect(hoopLength).toHaveValue('13.5');
	await expect(hoopWidth).toHaveValue('10');
	await expect(length).toHaveValue('27');

	// Each problem is explained beside its field, in the chosen units.
	await length.fill('68.58');
	await page.getByLabel('Hoop length').fill('10.2');
	await page.getByLabel('Hoop width').fill('13.4');
	await field(current, 'Balance').fill('heavy');
	await field(target, 'Balance').fill('32');
	await field(current, 'Swingweight').fill('300');
	await suggest.press('Enter');
	await expect(length).toBeFocused();
	await expect(length).toHaveAccessibleDescription(
		'Enter a racquet length from 18.9 to 29.1 inches. If you measured in cm, enter 27 instead.'
	);
	await expect(page.getByLabel('Hoop width')).toHaveAccessibleDescription(/wider than it is long/);
	await expect(field(current, 'Balance')).toHaveAccessibleDescription(/isn't a number/);
	await expect(field(target, 'Weight')).toHaveAccessibleDescription(
		'Enter a weight from 100 to 500 grams. If you measured in ounces, enter 453.6 instead.'
	);
	await expect(field(target, 'Swingweight')).toHaveAccessibleDescription('Enter the swingweight.');

	// Explanations follow the units.
	await weightUnit.selectOption('oz');
	await expect(field(target, 'Weight')).toHaveAccessibleDescription(
		/^Enter a weight from 3.6 to 17.6 ounces\./
	);
	await weightUnit.selectOption('g');

	// 300 g balancing at 32 cm has a swingweight of at least 0.3 × 22² = 145.2.
	await length.fill('27');
	await page.getByLabel('Hoop length').fill('13.4');
	await page.getByLabel('Hoop width').fill('10.2');
	await field(current, 'Weight').fill('300');
	await field(current, 'Balance').fill('32');
	await field(current, 'Swingweight').fill('100');
	await field(target, 'Weight').fill('312');
	await field(target, 'Balance').fill('31.5');
	await field(target, 'Swingweight').fill('303');
	await suggest.press('Enter');
	await expect(field(current, 'Swingweight')).toBeFocused();
	await expect(field(current, 'Swingweight')).toHaveAccessibleDescription(
		/^No racquet with this length, weight and balance .* from 146 to \d+\./
	);

	await field(current, 'Swingweight').fill('300');
	await balanceUnit.selectOption('points');
	await field(target, 'Balance').fill('-8');
	await suggest.press('Enter');
	await expect(field(target, 'Balance')).toHaveAccessibleDescription(/head light or head heavy/);
	// It isn't converted to 8 points head heavy either.
	await balanceUnit.selectOption('cm');
	await expect(field(target, 'Balance')).toHaveValue('-8');
	await balanceUnit.selectOption('points');
	// Probably cm, so not 32 points.
	await field(target, 'Balance').fill('32');
	await suggest.press('Enter');
	await expect(field(target, 'Balance')).toHaveAccessibleDescription(
		'Enter a balance from 25 points head light to 25 points head heavy. If you measured in cm, enter 7.2 points head light instead.'
	);

	// The number stays readable beside its direction, however many columns there are.
	for (const width of [320, 412, 700, 1000]) {
		await page.setViewportSize({ width, height: 640 });
		expect((await field(target, 'Balance').boundingBox())!.width).toBeGreaterThan(90);
		expect(await sidewaysOverflow(page)).toBe(0);
	}
	await page.setViewportSize({ width: 320, height: 640 });

	// 500 g at 42 cm has a swingweight of at least 0.5 × 32² = 512.
	await balanceUnit.selectOption('cm');
	await field(target, 'Weight').fill('500');
	await field(target, 'Balance').fill('42');
	for (const swingweight of ['400', '520']) {
		await field(target, 'Swingweight').fill(swingweight);
		await suggest.press('Enter');
		await expect(field(target, 'Swingweight')).toHaveAccessibleDescription(
			/^This weight and balance would give a swingweight of at least 512/
		);
	}
	await field(target, 'Weight').fill('312');
	await field(target, 'Swingweight').fill('303');
	await balanceUnit.selectOption('points');
	await target.getByLabel('Balance direction').selectOption('light');

	// The results stay in grams and cm, and changing a unit doesn't make them outdated.
	await field(target, 'Balance').fill('8');
	await weightUnit.selectOption('oz');
	await suggest.press('Enter');
	const report = page.getByRole('region', { name: 'Suggestions' });
	await expect(report.getByRole('heading', { name: 'Suggestions' })).toBeFocused();
	const card = report.getByRole('article').first();
	await open(card);
	await expect(card.getByRole('row', { name: /^Weight \(g\)/ })).toContainText('312.0');
	await expect(card.getByRole('row', { name: /^Balance \(cm\)/ })).toContainText('31.75');
	await balanceUnit.selectOption('in');
	await expect(report.getByText("You've changed your entries.")).toHaveCount(0);
	await balanceUnit.selectOption('points');
	expect(await sidewaysOverflow(page)).toBe(0);
	await target.getByLabel('Balance direction').selectOption('heavy');
	await expect(report.getByText("You've changed your entries.")).toBeVisible();
});

test('a player describes the hoop by head size or measurements', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto('/');
	const suggest = page.getByRole('button', { name: 'Suggest tape' });
	await expect(suggest).toBeEnabled();
	const headSize = page.getByRole('textbox', { name: /^Head size/ });
	const hoopLength = page.getByLabel('Hoop length');
	const hoopWidth = page.getByLabel('Hoop width');
	const dimensions = page.getByRole('group', { name: 'Hoop dimensions' });
	const estimate = page.getByRole('radio', { name: 'Estimate from the head size' });
	const measurements = page.getByRole('radio', { name: 'Use my measurements' });

	// Estimates are the default, and need a head size.
	await expect(estimate).toBeChecked();
	await suggest.press('Enter');
	await expect(headSize).toHaveAccessibleDescription('Enter the head size.');
	await expect(hoopLength).toHaveAccessibleDescription('');
	await headSize.fill('645');
	await suggest.press('Enter');
	await expect(headSize).toHaveAccessibleDescription(
		'Enter a head size from 60 to 140 square inches. If you measured in cm², enter 100 instead.'
	);

	await headSize.fill('100');
	await expect(hoopLength).toHaveValue('34.98');
	await expect(hoopWidth).toHaveValue('26.91');
	await expect(dimensions).toHaveAccessibleDescription(/These are estimates/);
	await page.getByLabel('Head size unit').selectOption('cm²');
	await expect(headSize).toHaveValue('645');
	await expect(hoopLength).toHaveValue('34.98');

	// The shape is chosen by keyboard, and the estimates follow it.
	await page.getByRole('radio', { name: /^Standard/ }).focus();
	await page.keyboard.press('ArrowDown');
	await expect(page.getByRole('radio', { name: /^Isometric/ })).toBeChecked();
	await expect(hoopLength).not.toHaveValue('34.98');
	const estimatedWidth = await hoopWidth.inputValue();

	// Changing one dimension puts the player's own in use, and neither follows the head size then.
	await hoopLength.fill('33.5');
	await expect(hoopLength).toBeFocused();
	await expect(measurements).toBeChecked();
	await expect(dimensions).toHaveAccessibleDescription(/Using these as your measurements/);
	await hoopWidth.fill('26');
	await headSize.fill('700');
	await expect(hoopLength).toHaveValue('33.5');
	await expect(hoopWidth).toHaveValue('26');

	// Going back to the estimates by keyboard doesn't lose the measurements.
	await headSize.fill('645.16');
	await measurements.focus();
	await page.keyboard.press('ArrowUp');
	await expect(estimate).toBeChecked();
	await expect(hoopWidth).toHaveValue(estimatedWidth);
	await page.keyboard.press('ArrowDown');
	await expect(hoopLength).toHaveValue('33.5');
	await expect(hoopWidth).toHaveValue('26');
	await page.keyboard.press('ArrowUp');

	await page.getByLabel('Racquet length').fill('27');
	const specs = { Current: ['300', '32', '300'], Target: ['306', '32.6', '319'] };
	for (const [name, [weight, balance, swingweight]] of Object.entries(specs)) {
		const group = page.getByRole('group', { name: `${name} specs` });
		await group.getByLabel('Weight (g)').fill(weight);
		await group.getByLabel('Balance').fill(balance);
		await group.getByLabel('Swingweight').fill(swingweight);
	}
	await suggest.press('Enter');
	const report = page.getByRole('region', { name: 'Suggestions' });
	await expect(report.getByRole('heading', { name: 'Suggestions' })).toBeFocused();
	await expect(report.getByRole('article').first()).toContainText('Match');
	expect(await sidewaysOverflow(page)).toBe(0);
});

test('each suggestion has a diagram with its tape to scale', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto('/');
	await page.getByLabel('Racquet length').fill('27');
	await page.getByLabel('Hoop length').fill('34');
	await page.getByLabel('Hoop width').fill('26');
	await page.getByRole('radio', { name: /^Isometric/ }).check();
	const current = page.getByRole('group', { name: 'Current specs' });
	const target = page.getByRole('group', { name: 'Target specs' });
	const report = page.getByRole('region', { name: 'Suggestions' });
	const fill = async (group: Locator, weight: string, balance: string, swingweight: string) => {
		await group.getByLabel('Weight (g)').fill(weight);
		await group.getByLabel('Balance').fill(balance);
		await group.getByLabel('Swingweight').fill(swingweight);
	};
	/** Compares the drawing in a card with its instructions, in cm. */
	const checkDrawing = async (card: Locator) => {
		const diagram = card.getByRole('img', { name: /^Diagram of the racquet .* an isometric hoop/ });
		await expect(diagram).toBeVisible();
		await expect(card.locator('figcaption')).not.toContainText(/\d\s*cm/);
		// Every spot with strips has a line at its midpoint, and the instructions agree on the height.
		const spotsWithStrips = await card.locator('.brief li', { hasNotText: 'Butt cap' }).count();
		const labels = (await diagram.locator('text').allTextContents()).map((label) => label.trim());
		expect(labels).toHaveLength(spotsWithStrips);
		const instructions = await card.innerText();
		for (const [, height] of instructions.matchAll(/every midpoint ([\d.]+) cm above the butt/g)) {
			expect(labels).toContain(`${height} cm`);
		}
		const drawn = await diagram.locator('path[data-zone]').evaluateAll((paths) =>
			paths.map((path) => ({
				zone: path.getAttribute('data-zone'),
				length: (path as SVGPathElement).getTotalLength()
			}))
		);
		const zones = { Handle: 'handle', 'Bumper guard': 'bumper-guard' } as Record<string, string>;
		let strips = 0;
		for (const text of await card.locator('.brief li').allInnerTexts()) {
			const [place, cuts] = text.split(': ');
			const zone = zones[place] ?? 'inside-hoop';
			for (const [, count, length] of cuts.matchAll(/(\d+) × ([\d.]+) cm/g)) {
				strips += Number(count);
				// Rows are drawn next to each other, so on a curve one is a little longer than the other.
				const similar = drawn.filter(
					(strip) => strip.zone === zone && Math.abs(strip.length / Number(length) - 1) < 0.06
				);
				expect(similar.length).toBeGreaterThanOrEqual(Number(count));
			}
		}
		expect(drawn).toHaveLength(strips);
		const fills = await card.locator('.brief li', { hasText: 'Butt cap' }).count();
		await expect(diagram.locator('rect[data-zone="butt-cap"]')).toHaveCount(fills);
		expect(await sidewaysOverflow(page)).toBe(0);
	};

	await fill(current, '300', '32', '300');
	const zones = new Set<string | null>();
	for (const [weight, balance, swingweight] of [
		['312', '31.5', '303'],
		['330', '33', '345'],
		['306', '32.6', '319']
	]) {
		await fill(target, weight, balance, swingweight);
		await target.getByLabel('Swingweight').press('Enter');
		await expect(report.getByRole('heading', { name: 'Suggestions' })).toBeFocused();
		for (const card of await report.getByRole('article').all()) {
			await open(card);
			await checkDrawing(card);
			for (const shape of await card.locator('svg [data-zone]').all()) {
				zones.add(await shape.getAttribute('data-zone'));
			}
		}
	}
	expect([...zones].sort()).toEqual(['bumper-guard', 'butt-cap', 'handle', 'inside-hoop']);
});

test('a player moves a hoop spot and goes back', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto('/');
	await page.getByLabel('Racquet length').fill('27');
	await page.getByLabel('Hoop length').fill('34');
	await page.getByLabel('Hoop width').fill('26');
	const specs = { Current: ['300', '32', '300'], Target: ['306', '32.6', '319'] };
	for (const [name, [weight, balance, swingweight]] of Object.entries(specs)) {
		const group = page.getByRole('group', { name: `${name} specs` });
		await group.getByLabel('Weight (g)').fill(weight);
		await group.getByLabel('Balance').fill(balance);
		await group.getByLabel('Swingweight').fill(swingweight);
	}
	await page.getByRole('button', { name: 'Suggest tape' }).click();
	const report = page.getByRole('region', { name: 'Suggestions' });
	await expect(report.getByRole('heading', { name: 'Suggestions' })).toBeFocused();

	// Cards change their names when a spot moves, so go by their places.
	const cards = report.getByRole('article');
	const names = await cards.getByRole('heading', { level: 3 }).allInnerTexts();
	const others = async () =>
		(await cards.allInnerTexts()).filter((_, i) => i !== names.indexOf("Tip, 12 o'clock"));
	const card = cards.nth(names.indexOf("Tip, 12 o'clock"));
	await open(card);
	const before = await card.innerText();
	const othersBefore = await others();

	const slider = card.getByRole('slider', { name: 'Position' });
	const goBack = card.getByRole('button', { name: 'Go back to the original suggestion' });
	await expect(slider).toHaveAttribute('aria-valuetext', "Tip, 12 o'clock");
	await expect(goBack).toHaveCount(0);

	// One step down it is a pair, and the instructions, specs and diagram follow.
	await slider.press('ArrowLeft');
	await expect(slider).toBeFocused();
	await expect(slider).toHaveAttribute(
		'aria-valuetext',
		/^10 and 2 o'clock, midpoint \d+\.\d cm above the butt$/
	);
	await expect(card.getByRole('heading', { level: 3 })).toHaveText("10 and 2 o'clock");
	await expect(card).toContainText('moved by you');
	await expect(card).toContainText(/Stick one strip in each row\s+on both the left and right/);
	await expect(card.getByRole('img', { name: /10 and 2: 4 ×/ })).toBeVisible();
	await expect(goBack).toBeVisible();

	// It stops at 6 o'clock, where this target is out of reach.
	await slider.press('Home');
	await expect(slider).toHaveAttribute('aria-valuetext', "6 o'clock");
	await expect(card.getByRole('status')).toContainText(
		/Your target can't be matched with tape there\. This is the\s+closest result\. It misses on/
	);
	await expect(card.locator('summary').first()).toContainText('Near miss');
	await slider.press('ArrowLeft');
	await expect(slider).toHaveAttribute('aria-valuetext', "6 o'clock");
	expect(await others()).toEqual(othersBefore);
	expect(await sidewaysOverflow(page)).toBe(0);

	await goBack.press('Enter');
	await expect(slider).toBeFocused();
	await expect(slider).toHaveAttribute('aria-valuetext', "Tip, 12 o'clock");
	expect(await card.innerText()).toBe(before);

	// With two hoop spots, each has its own slider, and they stay in the same order.
	const both = cards.nth(names.indexOf("Tip, 12 o'clock + 3 and 9 o'clock"));
	await open(both);
	const tip = both.getByRole('slider', { name: 'Position of hoop spot 1' });
	const sides = both.getByRole('slider', { name: 'Position of hoop spot 2' });
	await tip.press('Home');
	await expect(both.getByRole('heading', { level: 3 })).toHaveText("3 and 9 o'clock + 6 o'clock");
	await expect(tip).toBeFocused();
	await expect(tip).toHaveAttribute('aria-valuetext', "6 o'clock");
	await expect(sides).toHaveAttribute('aria-valuetext', /^3 and 9 o'clock/);
	await sides.press('End');
	await expect(sides).toHaveAttribute('aria-valuetext', "Tip, 12 o'clock");
	await expect(tip).toHaveAttribute('aria-valuetext', "6 o'clock");
	expect(await sidewaysOverflow(page)).toBe(0);
});
