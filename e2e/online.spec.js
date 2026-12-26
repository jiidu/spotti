import { expect, test } from '@playwright/test';
import { skateOnce, watchErrors } from './helpers.js';

test('two players meet on the same spot and see how it goes', async ({ browser }) => {
  const [first, second] = await Promise.all(
    [1, 2].map(async () => (await browser.newContext()).newPage()),
  );
  watchErrors(first);
  watchErrors(second);

  await first.goto('/');
  await first.getByLabel('Name').fill('Ykkönen');
  await first.getByRole('button', { name: 'Open your own spot' }).click();
  await expect(first.locator('#room-code')).toHaveText(/^[A-Z0-9]{5}$/);
  const code = await first.locator('#room-code').textContent();

  // The invitation link fills in the code.
  await second.goto(`/?spotti=${code}`);
  await second.getByLabel('Name').fill('Kakkonen');
  await second.getByRole('button', { name: 'Join' }).click();
  await expect(second.locator('#room-players')).toHaveText('Ykkönen');
  await expect(first.locator('#room-players')).toHaveText('Kakkonen');

  await second.bringToFront();
  await skateOnce(second);
  await expect(first.locator('#feed')).toContainText('Kakkonen');

  await second.keyboard.press('Escape');
  await expect(first.locator('#room-players')).toHaveText('Nobody else yet');
});

test('a bad room code is explained', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Spot code').fill('!!');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.locator('#menu-message')).toContainText('3–12');
});

test('bots skate on the spot like other players, without a server', async ({ page }) => {
  watchErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Skate with bots' }).click();
  await expect(page.locator('#room-code')).toHaveText('with bots');
  await expect(page.locator('#room-players')).toHaveText(/^[^,]+, [^,]+, [^,]+/);
  await expect(page.locator('#room-copy')).toBeHidden();
  await expect(page.locator('#feed li').first()).toBeVisible({ timeout: 40_000 });

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Skate alone' }).click();
  await expect(page.locator('#room')).toBeHidden();
});
