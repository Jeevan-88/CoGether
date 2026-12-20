import { test, expect } from '@playwright/test';
test.use({ trace: 'off' });

// Owner: experience chosen before movie (default not theater), Screen 1
// lobby OUTSIDE the theater is the spawn point, enter through a tunnel,
// stepped seats never hide the IMAX curved screen, controls auto-hide,
// lobby shop snacks + wearables (honest payment opening soon), chat is
// a small overlay that never changes stage dimension.
test('cowatch IMAX theater: outside lobby spawn, tunnel, shop, stepped seats', async ({ page }) => {
  test.setTimeout(900000);
  await page.setViewportSize({ width: 1100, height: 700 });
  await page.route(/fonts\.(googleapis|gstatic)\.com|youtube-nocookie\.com|i\.ytimg\.com/, (r) => r.abort());
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-hero')).toBeVisible({ timeout: 15000 });
  await page.locator('.cw2-hero-btns button', { hasText: 'Watch with friend' }).click();
  // Choose experience first — not dropped straight into theater.
  await expect(page.getByTestId('cowatch-experience-chooser')).toContainText('Choose your experience');
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-experience-chooser.png' });
  await page.getByTestId('cowatch-experience-normal').click();
  await expect(page.locator('.cw-player-bar')).toBeVisible();

  // Chat overlay never changes stage dimension.
  const stageBefore = await page.locator('.cw2-stage').boundingBox();
  expect(stageBefore.width).toBeGreaterThan(1080);
  await page.getByTestId('cowatch-chat-show').click();
  await expect(page.locator('.cw2-chat-overlay')).toBeVisible();
  const stageWithChat = await page.locator('.cw2-stage').boundingBox();
  expect(Math.abs(stageWithChat.width - stageBefore.width)).toBeLessThan(2);
  expect(Math.abs(stageWithChat.height - stageBefore.height)).toBeLessThan(2);
  await page.getByTestId('cowatch-chat-hide').click();

  // Switch to Theater: spawn OUTSIDE in the Screen 1 lobby, no overlay card.
  await page.mouse.move(550, 350);
  await page.getByTestId('cowatch-view-theater').click();
  const stage = page.getByTestId('cowatch-stage-theater');
  await expect(page.getByTestId('cowatch-theater-canvas')).toBeVisible();
  await expect(stage).toHaveAttribute('data-phase', 'lobby');
  await expect(page.locator('.cw2-theater-lobby')).toHaveCount(0);
  // Seat selection panel + IMAX aspect; CoWatch slate, movie not started.
  await expect(page.getByTestId('cowatch-seat-panel')).toBeVisible();
  await expect(page.getByTestId('cowatch-screen-aspect')).toHaveValue('imax70');
  await expect(page.getByTestId('cowatch-theater-slate')).toContainText('CoWatch');
  await expect(page.locator('.cw-player-bar')).toHaveCount(0);
  await expect(page.getByTestId('cowatch-theater-hud')).toContainText('Screen 1 lobby');
  await page.waitForTimeout(1200);
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-theater3d-lobby.png' });

  // Lobby shop: snacks + wearables, honest no-charge.
  await page.mouse.move(550, 340);
  await page.getByTestId('cowatch-theater-counter').evaluate((el) => el.click());
  await expect(page.getByTestId('cowatch-snack-counter')).toContainText('Kachori');
  await expect(page.getByTestId('cowatch-snack-counter')).toContainText('3D Glasses');
  await expect(page.getByTestId('cowatch-snack-counter')).toContainText('CoWatch Hoodie');
  await page.getByTestId('cowatch-snack-popcorn').click();
  await page.getByTestId('cowatch-snack-cookie').click();
  await page.getByTestId('cowatch-snack-glasses').click();
  await page.getByTestId('cowatch-snack-cap').click();
  await expect(page.getByTestId('cowatch-snack-counter')).toContainText('Tray total ₹706');
  await expect(page.getByTestId('cowatch-snack-counter')).toContainText('no charge yet');
  await expect(page.getByTestId('cowatch-wear-glasses')).toBeVisible();
  await expect(page.getByTestId('cowatch-wear-cap')).toBeVisible();
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-theater3d-shop.png' });
  await page.getByLabel('Close shop').click();

  // Pick a seat on the map: smooth dolly through tunnel to eye-level
  // preview (movie still not started), then reserve to sit + start.
  await page.getByTestId('cowatch-map-seat-D6').evaluate((el) => el.click());
  await expect(page.getByTestId('cowatch-selected-seat')).toContainText('Row D · Seat 6');
  await expect(page.getByTestId('cowatch-theater-hud')).toContainText('preview', { timeout: 90000 });
  await expect(stage).toHaveAttribute('data-phase', 'hall');
  await expect(page.getByTestId('cowatch-theater-slate')).toContainText('CoWatch');
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-theater3d-preview.png' });
  await page.getByTestId('cowatch-reserve-seat').evaluate((el) => el.click());
  await expect(page.getByTestId('cowatch-theater-stand')).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('cowatch-theater-slate')).toHaveCount(0);
  await expect(page.locator('.cw-player-bar')).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-theater3d-seated.png' });

  // Controls auto-hide when idle, wake on mouse move.
  await expect(stage).toHaveClass(/controls-hidden/, { timeout: 15000 });
  await page.mouse.move(560, 360);
  await expect(stage).toHaveClass(/controls-on/);

  // Lights toggle + stand + walk.
  await page.mouse.move(200, 50);
  await page.getByTestId('cowatch-theater-lights').evaluate((el) => el.click());
  await expect(page.getByTestId('cowatch-theater-lights')).toContainText('Lights bright');
  await page.mouse.move(550, 350);
  await page.getByTestId('cowatch-theater-stand').evaluate((el) => el.click());
  await expect(page.getByTestId('cowatch-seat-panel')).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('cowatch-theater-hud')).toContainText(/click any seat to sit/, { timeout: 30000 });
  await page.keyboard.down('w');
  await page.waitForTimeout(1100);
  await page.keyboard.up('w');
  await page.waitForTimeout(500);
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-theater3d-walk.png' });
});
