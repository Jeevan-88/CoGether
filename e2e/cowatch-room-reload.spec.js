import { test, expect } from '@playwright/test';
test('cowatch room reload shows movie, not StreamPulse waiting overlay', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/?mode=cowatch&room=7stvzz&movie=yt-1DIrsAOkx1c');
  await expect(page.locator('body')).not.toContainText('StreamPulse', { timeout: 15000 });
  await expect(page.locator('body')).not.toContainText('Waiting for others to join');
  await page.getByTestId('cowatch-experience-normal').click();
  await expect(page.locator('.cw2-full-stage iframe, .cw2-stage iframe, iframe').first()).toBeVisible({ timeout: 15000 });
  await page.reload();
  await page.getByTestId('cowatch-experience-normal').click();
  await expect(page.locator('body')).not.toContainText('StreamPulse');
  await expect(page.locator('body')).not.toContainText('Waiting for others to join');
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-room-reload.png' });
});
