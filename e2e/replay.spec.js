import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { skateOnce, watchErrors } from './helpers.js';

const cameras = (page) => page.getByRole('group', { name: 'Camera' });
const speeds = (page) => page.getByRole('group', { name: 'Speed' });
const time = async (page) => Number(await page.locator('#timeline').inputValue());

async function openLastReplay(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skate alone' }).click();
  await skateOnce(page);
  await page.keyboard.press('v');
  await expect(page.locator('#replay-panel')).toBeVisible();
}

test('a replay can be scrubbed, edited, saved, exported and imported', async ({ page }) => {
  watchErrors(page);
  await openLastReplay(page);

  await page.getByRole('button', { name: 'Pause' }).click();
  await page.locator('#timeline').fill('1');
  const before = await time(page);
  await page.getByRole('button', { name: 'One frame forward' }).click();
  await expect.poll(() => time(page)).toBeCloseTo(before + 1 / 60, 2);

  await page.getByRole('button', { name: 'Clear the edit' }).click();
  await expect(page.locator('#markers .slow')).toHaveCount(0);
  await cameras(page).getByRole('button', { name: 'Drone' }).click();
  await page.getByRole('button', { name: 'Cut here' }).click();
  await speeds(page).getByRole('button', { name: '0.1×' }).click();
  await page.getByRole('button', { name: 'Slow from here' }).click();
  await expect(page.locator('#markers .cut')).toHaveCount(2);
  await expect(page.locator('#markers .slow')).toHaveCount(1);
  await cameras(page).getByRole('button', { name: 'Director' }).click();
  await expect(page.locator('#replay-active-camera')).toHaveText('Drone');

  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('#replay-message')).toContainText('Saved');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download file' }).click(),
  ]);
  const file = await download.path();
  expect(JSON.parse(await readFile(file, 'utf8')).format).toBe('spotti-replay');

  // The saved replay and its edit are still there after a reload.
  await page.reload();
  await page.getByRole('button', { name: 'Replays', exact: true }).click();
  await page.locator('#saved-clips .clip').click();
  await expect(page.locator('#markers .cut')).toHaveCount(2);
  await page.getByRole('button', { name: 'Close' }).click();

  await page.locator('#import-file').setInputFiles(file);
  await expect(page.locator('#markers .cut')).toHaveCount(2);
});

test('a replay can be exported as a video', async ({ page }) => {
  watchErrors(page);
  await openLastReplay(page);
  // Without slow motion the video is done sooner.
  await page.getByRole('button', { name: 'Clear the edit' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 40_000 }),
    page.getByRole('button', { name: 'Download video' }).click(),
  ]);
  const video = await readFile(await download.path());
  expect(video.length).toBeGreaterThan(20_000);
  await expect(page.locator('#replay-message')).toHaveText('Video downloaded.');
});

test('a broken replay file is refused', async ({ page }) => {
  await page.goto('/');
  await page.locator('#import-file').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"format":"spotti-replay"}'),
  });
  await expect(page.locator('#menu-message')).toContainText('not a valid replay');
});
