import { test, expect } from '@playwright/test';
test('CoGether Originals Sticku & Milo season 1 playable 3D', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-hero')).toBeVisible({ timeout: 15000 });
  await page.locator('button', { hasText: 'Shorts' }).first().click();
  await expect(page.locator('.cws-orig-card')).toContainText('Sticku & Milo');
  await page.locator('.cws-orig-card').click();
  await expect(page.locator('.cws-card')).toHaveCount(10);
  await expect(page.locator('.cws-head')).toContainText('The Big Stone');
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-originals-season.png' });
  await page.locator('.cws-card').first().click();
  await expect(page.locator('[data-testid="originals-stage"] canvas')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.cws-orig-caption')).toContainText('mango tree');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-originals-ep1.png' });
  // Telugu captions switch
  await page.locator('.cws-lang select').selectOption('te');
  await expect(page.locator('.cws-orig-caption')).toContainText('స్టిక్కు');
  // seek to cliffhanger end card
  await page.locator('.cws-orig-controls input').fill('49.9');
  await expect(page.locator('.cws-orig-end')).toContainText('opened one eye', { timeout: 8000 });
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-originals-cliffhanger.png' });
  await page.getByRole('button', { name: /Next episode/ }).click();
  await expect(page.locator('.cws-orig-top')).toContainText('EP 2/10');
});
