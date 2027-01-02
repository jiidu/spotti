import packageInfo from '../package.json' with { type: 'json' };
import { expect, test } from '@playwright/test';
import { result, skateOnce, watchErrors } from './helpers.js';

test('an attempt gets a result, and the skater returns to the top by itself', async ({ page }) => {
  watchErrors(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Skate alone' }).click();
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
  await page.getByLabel('Name').fill('  Jarppa  ');
  await page.getByRole('button', { name: 'Board', exact: true }).click();
  await page.getByRole('button', { name: '9.5" Old school' }).click();
  await page.getByRole('button', { name: 'Skater', exact: true }).click();
  await page.getByRole('button', { name: 'Shorts' }).click();
  await page.reload();

  await expect(page.getByLabel('Name')).toHaveValue('Jarppa');
  await page.getByRole('button', { name: 'Board', exact: true }).click();
  await expect(page.getByRole('button', { name: '9.5" Old school' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('the game starts in English, and the chosen language is kept', async ({ page }) => {
  watchErrors(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Skate alone' })).toBeVisible();
  await page.getByLabel('Language').selectOption('Suomi');
  await expect(page.getByRole('button', { name: 'Skeittaa yksin' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fi');
  await page.getByRole('button', { name: 'Lauta', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Renkaat' })).toBeVisible();
  await page.getByLabel('Kieli').selectOption('English');
  await expect(page.getByRole('group', { name: 'Wheels', exact: true })).toBeVisible();
});

test('the menu tells the version and the author', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('.menu-footer');
  await expect(footer).toContainText(`Spotti ${packageInfo.version}`);
  await expect(footer).toContainText('JP Hakoluoto');
});

test('the menu links to the other games', async ({ page }) => {
  await page.goto('/');
  const link = page.getByRole('link', { name: 'More games by me' });
  await expect(link).toHaveAttribute('href', 'https://jiidu.github.io/workshop/#games');
});
