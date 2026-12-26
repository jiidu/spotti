import { expect } from '@playwright/test';

/** Fails the test on any error in the page. */
export function watchErrors(page) {
  page.on('pageerror', (error) => {
    throw error;
  });
}

export const result = (page) => page.locator('#result');

/** Skates one attempt: an ollie on the flat and then off the stairs. */
export async function skateOnce(page) {
  await page.keyboard.down('w');
  await page.waitForTimeout(1000);
  await page.keyboard.down('Space');
  await page.waitForTimeout(400);
  await page.keyboard.up('Space');
  await expect(result(page)).toBeVisible({ timeout: 30_000 });
  await page.keyboard.up('w');
}
