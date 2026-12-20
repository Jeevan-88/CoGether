import { test, expect } from '@playwright/test';
test('costudy: doors -> B.Tech -> CSE huge tree, unlock progress', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/?mode=costudy');
  await expect(page.getByTestId('costudy-doors')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.st-door')).toHaveCount(5);
  await page.screenshot({ path: 'workspace/coplay-screenshots/costudy-doors.png' });
  await page.locator('.st-door', { hasText: 'B.Tech' }).click();
  await page.locator('.st-door', { hasText: 'CSE' }).click();
  await expect(page.getByTestId('costudy-tree')).toBeVisible();
  expect(await page.locator('.st-node').count()).toBeGreaterThanOrEqual(24);
  await expect(page.locator('[data-node="computer"]')).toHaveAttribute('data-state', 'open');
  await expect(page.locator('[data-node="css"]')).toHaveAttribute('data-state', 'locked');
  await expect(page.locator('[data-node="jobready"]')).toHaveAttribute('data-state', 'locked');
  await page.screenshot({ path: 'workspace/coplay-screenshots/costudy-tree.png' });
  // learn roots -> HTML unlocks
  for (const id of ['computer', 'internet']) {
    await page.locator(`[data-node="${id}"]`).click();
    await page.locator('.st-go.alt').click(); await page.locator('.st-x').click();
  }
  await expect(page.locator('[data-node="html"]')).toHaveAttribute('data-state', 'open');
  await page.locator('[data-node="html"]').click();
  await expect(page.locator('.st-go', { hasText: 'start lesson' })).toBeVisible();
  await page.reload();
  await page.locator('.st-door', { hasText: 'School' }).click();
  await expect(page.locator('[data-node="computer"]')).toHaveAttribute('data-state', 'done');
});
