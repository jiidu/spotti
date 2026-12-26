import { expect, test } from '@playwright/test';
import { result, skateOnce, watchErrors } from './helpers.js';

test('an attempt gets a result, and the skater returns to the top by itself', async ({ page }) => {
  watchErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Skeittaa yksin' }).click();
  await skateOnce(page);
  await expect(result(page)).toContainText('Ollie');
  await expect(page.locator('#best')).not.toHaveText('0 p');

  // A second attempt works without touching anything in between.
  await expect(result(page)).toBeHidden();
  await page.keyboard.down('w');
  await expect(result(page)).toBeVisible({ timeout: 30_000 });
});

test('the look is kept over a reload', async ({ page }) => {
  watchErrors(page);
  await page.goto('/');
  await page.getByLabel('Nimi').fill('  Jarppa  ');
  await page.getByRole('button', { name: 'Lauta', exact: true }).click();
  await page.getByRole('button', { name: '9.5" Old school' }).click();
  await page.getByRole('button', { name: 'Skeittari', exact: true }).click();
  await page.getByRole('button', { name: 'Shortsit' }).click();
  await page.reload();

  await expect(page.getByLabel('Nimi')).toHaveValue('Jarppa');
  await page.getByRole('button', { name: 'Lauta', exact: true }).click();
  await expect(page.getByRole('button', { name: '9.5" Old school' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
