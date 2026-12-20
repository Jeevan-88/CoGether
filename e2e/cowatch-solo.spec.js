import { test, expect } from '@playwright/test';
test('cowatch solo: fullscreen player, compact top-left overlay auto-hides', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-hero')).toBeVisible({ timeout: 15000 });
  await page.locator('.cw2-hero-btns button', { hasText: 'Solo' }).click();
  await expect(page.getByTestId('cowatch-experience-chooser')).toContainText('Choose your experience');
  await page.getByTestId('cowatch-experience-normal').click();
  const player = page.locator('.cw-player');
  await expect(player).toBeVisible();
  const box = await player.boundingBox();
  expect(box.x).toBeLessThan(2); expect(box.y).toBeLessThan(2);
  expect(box.width).toBeGreaterThan(1910); expect(box.height).toBeGreaterThan(990);
  const bar = page.getByTestId('cowatch-solo-bar');
  await expect(bar).toHaveClass(/show/);
  const bb = await bar.boundingBox();
  expect(bb.x).toBeLessThan(30); expect(bb.y).toBeLessThan(30);
  expect(bb.height).toBeLessThan(140); // compact pill, not full top space
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-solo-fullscreen.png' });
  // idle -> hides; cursor move -> back
  await page.mouse.move(960, 500);
  await expect(bar).toHaveClass(/hide/, { timeout: 6000 });
  await page.mouse.move(970, 510);
  await expect(bar).toHaveClass(/show/);
});
