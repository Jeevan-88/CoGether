import { test, expect } from '@playwright/test';
test('cowatch live channels retro tv', async ({ page }) => {
  await page.goto('/?mode=cowatch');
  await expect(page.getByRole('button', { name: /LIVE TV/ })).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: /LIVE TV/ }).click();
  await expect(page.locator('.cw2-retro')).toBeVisible();
  await expect(page.getByText(/CH 1 · TV9 Telugu/)).toBeVisible();
  await expect(page.locator('.cw2-chat')).toBeVisible(); // left chat (friends mode)
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-retro-1990s.png' });
  await page.getByRole('button', { name: '2010s' }).click();
  await expect(page.locator('.era-2010s')).toBeVisible();
  await page.getByRole('button', { name: 'CH LIST', exact: true }).click();
  await expect(page.locator('.cw2-chlist')).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-chlist.png' });
  await page.locator('.cw2-chlist button', { hasText: 'Aaj Tak' }).click();
  await expect(page.getByText(/CH 4 · Aaj Tak/)).toBeVisible();
  await page.getByRole('button', { name: 'Channel up' }).click();
  await expect(page.getByText(/CH 5 · News18/)).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-retro-2010s.png' });
});
test('cowatch anime seasons episodes', async ({ page }) => {
  await page.goto('/?mode=cowatch');
  await page.locator('.cw2-side button', { hasText: /^Anime/ }).first().click();
  await page.locator('.cw2-card').first().click();
  await expect(page.getByText('Seasons & Episodes')).toBeVisible();
  await expect(page.locator('.cw2-ep').first()).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-episodes.png' });
});
