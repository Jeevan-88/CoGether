import { test, expect } from '@playwright/test';
test('cowatch separate Live TV / Retro TV sections + series names', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-hero')).toBeVisible({ timeout: 15000 });
  // Live TV own section
  await page.locator('.cw2-sections button', { hasText: 'Live TV' }).click();
  await expect(page.locator('.cw2-section-page[aria-label="Live TV"] h1')).toContainText('Live TV');
  await expect(page.locator('.cw2-live-card')).toHaveCount(12);
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-live-section.png' });
  await page.locator('.cw2-live-card', { hasText: 'Aaj Tak' }).getByRole('button', { name: 'Solo' }).click();
  await expect(page.locator('.cw2-full-stage iframe')).toBeVisible();
  const box = await page.locator('.cw2-full-stage').boundingBox();
  expect(box.width).toBeGreaterThan(1350); expect(box.height).toBeGreaterThan(700); // solo bar above, player fills rest
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-live-fullscreen.png' });
  await page.getByRole('button', { name: '← Live TV' }).click();
  // Retro TV separate section
  await page.locator('.cw2-sections button', { hasText: 'Retro TV' }).click();
  await expect(page.locator('.cw2-retro-page h1')).toContainText('Retro TV');
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-retro-section.png' });
  // Proper series name in detail (not raw "S1 Ep 1" title)
  await page.locator('.cw2-sections button', { hasText: 'Movies' }).click();
  await page.locator('.cw2-side button', { hasText: /^Cartoon/ }).first().click();
  await page.locator('.cw2-card', { hasText: 'Pink Panther' }).first().click();
  await expect(page.locator('.cw2-detail h1')).toHaveText('Pink Panther');
  await expect(page.locator('.cw2-detail')).toContainText('Season 1 · Episode 1');
});
