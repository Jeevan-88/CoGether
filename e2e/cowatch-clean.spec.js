import { test, expect } from '@playwright/test';
test('cowatch v2 black trending catalog', async ({ page }) => {
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-hero')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('in Trending Today')).toBeVisible();
  await expect(page.getByText('Top 10 Today')).toBeVisible();
  expect(await page.locator('.cw2-card').count()).toBeGreaterThan(40);
  for (const t of ['TYPE','LANGUAGE','GENRE','Anime','Series','Japanese','Telugu']) {
    await expect(page.locator('.cw2-side').getByText(t, { exact: false }).first()).toBeVisible();
  }
  await page.waitForTimeout(3000); await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-premium.png' });
  // Type filter: Anime
  await page.locator('.cw2-side button', { hasText: /^Anime/ }).first().click();
  await expect(page.locator('.cw2-hero')).toHaveCount(0);
  expect(await page.locator('.cw2-card').count()).toBeGreaterThanOrEqual(3);
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-v2-anime.png' });
  await page.locator('.cw2-card').first().click();
  await expect(page.getByRole('button', { name: 'Watch with friend' })).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-detail.png' });
});
