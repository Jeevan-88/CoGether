import { test, expect } from '@playwright/test';
test('costudy: age door -> stickman story -> wallet -> career -> road unlocks', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/?mode=costudy');
  await expect(page.getByTestId('costudy-age')).toBeVisible({ timeout: 20000 });
  await page.locator('.ss-door', { hasText: '17–19' }).click();
  await expect(page.getByTestId('costudy-story')).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/costudy-story.png' });
  await page.locator('.ss-chip', { hasText: 'skip' }).click();
  await expect(page.getByTestId('costudy-career')).toBeVisible();
  await expect(page.getByTestId('costudy-wallet')).toContainText('₹100');
  await page.locator('.ss-door', { hasText: 'B.Tech CSE' }).click();
  await expect(page.getByTestId('costudy-road')).toBeVisible();
  expect(await page.locator('.ss-node').count()).toBeGreaterThanOrEqual(24);
  await expect(page.locator('[data-node="computer"]')).toHaveAttribute('data-state', 'open');
  await expect(page.locator('[data-node="css"]')).toHaveAttribute('data-state', 'locked');
  await expect(page.locator('[data-node="jobready"]')).toHaveAttribute('data-state', 'locked');
  await page.screenshot({ path: 'workspace/coplay-screenshots/costudy-road.png' });
  // learn roots -> HTML unlocks, wallet grows
  for (const id of ['computer', 'internet']) {
    await page.locator(`[data-node="${id}"]`).click();
    await page.locator('.ss-go.alt').click();
  }
  await expect(page.locator('[data-node="html"]')).toHaveAttribute('data-state', 'open');
  await expect(page.getByTestId('costudy-wallet')).toContainText('₹300');
  await page.locator('[data-node="html"]').click();
  await expect(page.locator('.ss-go', { hasText: 'start lesson' })).toBeVisible();
  await page.locator('.ss-x').click();
  // tree still reachable
  await page.locator('.ss-chip', { hasText: 'tree' }).click();
  await expect(page.getByTestId('costudy-tree')).toBeVisible();
  expect(await page.locator('.st-node').count()).toBeGreaterThanOrEqual(24);
  // progress + wallet persist across reload (road resumes)
  await page.reload();
  await expect(page.getByTestId('costudy-road')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[data-node="computer"]')).toHaveAttribute('data-state', 'done');
  await expect(page.getByTestId('costudy-wallet')).toContainText('₹300');
});
