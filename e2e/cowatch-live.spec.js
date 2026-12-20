import { test, expect } from '@playwright/test';
test('cowatch live channels retro tv', async ({ page }) => {
  await page.goto('/?mode=cowatch');
  await page.getByRole('button', { name: /Live TV/ }).first().click();
  await expect(page.locator('.cw2-section-page[aria-label="Live TV"]')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.cw2-live-card')).toHaveCount(12);
  await page.locator('.cw2-live-card').first().getByRole('button', { name: 'Watch with friend' }).click();
  await page.getByTestId('cowatch-experience-normal').click();
  await expect(page.locator('.cw2-fullscreen')).toBeVisible(); // modern fullscreen, not retro
  await expect(page.locator('.cw2-retro')).toHaveCount(0);
  await expect(page.getByText(/CH 1 · TV9 Telugu/).first()).toBeVisible();
  await expect(page.locator('.cw2-chat')).toBeVisible(); // left chat (friends mode)
  await page.getByRole('button', { name: /Retro TV/ }).click(); // separate retro section from player
  await expect(page.locator('.cw2-retro')).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-retro-1990s.png' });
  await page.getByRole('button', { name: '2010s' }).click();
  await expect(page.locator('.era-2010s')).toBeVisible();
  await page.getByRole('button', { name: 'CH LIST', exact: true }).click();
  await expect(page.locator('.cw2-chlist')).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-chlist.png' });
  await page.locator('.cw2-chlist button', { hasText: 'Aaj Tak' }).click();
  await expect(page.getByText(/CH 4 · Aaj Tak/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Channel up' }).click();
  await expect(page.getByText(/CH 5 · News18/).first()).toBeVisible();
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
