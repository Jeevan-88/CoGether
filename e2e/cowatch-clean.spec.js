import { test, expect } from '@playwright/test';
test('cowatch clean shelf', async ({ page }) => {
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-card').first()).toBeVisible({ timeout: 15000 });
  const count = await page.locator('.cw2-card').count();
  expect(count).toBeGreaterThan(40);
  await expect(page.getByText('Licensed · No Free Source Yet')).toHaveCount(0);
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-clean.png', fullPage: false });
  await page.locator('.cw2-card').first().click();
  await expect(page.getByRole('button', { name: 'Watch with friend' })).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-detail.png' });
});
