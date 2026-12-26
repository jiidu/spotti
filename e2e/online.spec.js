import { expect, test } from '@playwright/test';
import { skateOnce, watchErrors } from './helpers.js';

test('two players meet on the same spot and see how it goes', async ({ browser }) => {
  const [first, second] = await Promise.all(
    [1, 2].map(async () => (await browser.newContext()).newPage()),
  );
  watchErrors(first);
  watchErrors(second);

  await first.goto('/');
  await first.getByLabel('Nimi').fill('Ykkönen');
  await first.getByRole('button', { name: 'Avaa oma spotti' }).click();
  await expect(first.locator('#room-code')).toHaveText(/^[A-Z0-9]{5}$/);
  const code = await first.locator('#room-code').textContent();

  // The invitation link fills in the code.
  await second.goto(`/?spotti=${code}`);
  await second.getByLabel('Nimi').fill('Kakkonen');
  await second.getByRole('button', { name: 'Liity' }).click();
  await expect(second.locator('#room-players')).toHaveText('Ykkönen');
  await expect(first.locator('#room-players')).toHaveText('Kakkonen');

  await second.bringToFront();
  await skateOnce(second);
  await expect(first.locator('#feed')).toContainText('Kakkonen');

  await second.keyboard.press('Escape');
  await expect(first.locator('#room-players')).toHaveText('Ei muita vielä');
});

test('a bad room code is explained', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Spotin koodi').fill('!!');
  await page.getByRole('button', { name: 'Liity' }).click();
  await expect(page.locator('#menu-message')).toContainText('3–12');
});
