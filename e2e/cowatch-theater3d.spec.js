import { test, expect } from '@playwright/test';
test.use({ trace: 'off' });

// Owner: true 3D walkable theater (enter door, WASD roam, click any
// seat to sit, lights dim) + chat as small overlay button that never
// changes the stage dimension.
test('cowatch walkable 3D theater + chat overlay', async ({ page }) => {
  test.setTimeout(420000);
  await page.setViewportSize({ width: 1100, height: 700 });
  // No external net in test browser: block font/YouTube loads that hang screenshots.
  await page.route(/fonts\.(googleapis|gstatic)\.com|youtube-nocookie\.com|i\.ytimg\.com/, (r) => r.abort());
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-hero')).toBeVisible({ timeout: 15000 });
  await page.locator('.cw2-hero-btns button', { hasText: 'Watch with friend' }).click();
  await expect(page.locator('.cw-player-bar')).toBeVisible();

  // Chat is a small overlay button; stage is full-dimension either way.
  const stageBefore = await page.locator('.cw2-stage').boundingBox();
  expect(stageBefore.width).toBeGreaterThan(1080);
  await expect(page.getByTestId('cowatch-chat-show')).toBeVisible();
  await page.getByTestId('cowatch-chat-show').click();
  await expect(page.locator('.cw2-chat-overlay')).toBeVisible();
  const stageWithChat = await page.locator('.cw2-stage').boundingBox();
  expect(Math.abs(stageWithChat.width - stageBefore.width)).toBeLessThan(2);
  expect(Math.abs(stageWithChat.height - stageBefore.height)).toBeLessThan(2);
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-chat-overlay.png' });
  await page.getByTestId('cowatch-chat-hide').click();
  await expect(page.locator('.cw2-chat-overlay')).toHaveCount(0);
  const stageAfter = await page.locator('.cw2-stage').boundingBox();
  expect(Math.abs(stageAfter.width - stageBefore.width)).toBeLessThan(2);

  // Enter the 3D theater at the door.
  await page.mouse.move(550, 350);
  await page.getByTestId('cowatch-view-theater').click();
  await expect(page.getByTestId('cowatch-theater-canvas')).toBeVisible();
  // PVR lobby first: Screen 1 ticket + snack counter, then enter.
  await expect(page.getByTestId('cowatch-theater-lobby')).toContainText('SCREEN 1');
  await page.getByTestId('cowatch-theater-counter').click();
  await expect(page.getByTestId('cowatch-snack-counter')).toContainText('Kachori');
  await page.getByTestId('cowatch-snack-popcorn').click();
  await page.getByTestId('cowatch-snack-cookie').click();
  await expect(page.getByTestId('cowatch-snack-counter')).toContainText('Tray total ₹208');
  await expect(page.getByTestId('cowatch-snack-counter')).toContainText('no charge yet');
  await page.waitForTimeout(900);
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-theater3d-lobby.png' });
  await page.getByTestId('cowatch-theater-enter').click();
  await expect(page.getByTestId('cowatch-theater-lobby')).toHaveCount(0);
  await expect(page.locator('.cw2-theater-hud')).toContainText('click any seat to sit');
  // VLC-like enhance presets.
  await page.getByTestId('cowatch-enhance-cinema').click();
  await expect(page.getByTestId('cowatch-theater-player')).toHaveCSS('filter', /contrast/);
  await page.waitForTimeout(600);
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-theater3d-door.png' });

  // Click a seat in the room to sit in it.
  await page.mouse.move(408, 404);
  await expect(page.locator('.cw2-theater-hud')).toContainText(/Row [A-G] · Seat \d+ — click to sit/, { timeout: 30000 });
  await page.mouse.click(408, 404);
  await expect(page.getByTestId('cowatch-theater-stand')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.cw2-theater-hud')).toContainText(/Row [A-G] · Seat \d+/);
  await page.waitForTimeout(700);
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-theater3d-seated.png' });

  // Lights bright/dim toggle + stand up back into the aisle.
  await page.mouse.move(200, 50);
  await expect(page.getByTestId('cowatch-room-bar')).toHaveClass(/show/);
  // Headless WebGL saturates CPU; auto-hide can beat actionability checks.
  await page.getByTestId('cowatch-theater-lights').evaluate((el) => el.click());
  await expect(page.getByTestId('cowatch-theater-lights')).toContainText('Lights bright');
  await page.waitForTimeout(900);
  await page.getByTestId('cowatch-theater-stand').click();
  await expect(page.locator('.cw2-theater-hud')).toContainText(/click (any seat )?to sit/, { timeout: 30000 });
  // Walk forward with WASD physics down the aisle.
  await page.keyboard.down('w');
  await page.waitForTimeout(1100);
  await page.keyboard.up('w');
  await page.waitForTimeout(500);
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-theater3d-walk.png' });

  // Seat preset sits centre-middle.
  await page.mouse.move(200, 50);
  await expect(page.getByTestId('cowatch-room-bar')).toHaveClass(/show/);
  await page.getByTestId('cowatch-seat-middle').evaluate((el) => el.click());
  await expect(page.locator('.cw2-theater-hud')).toContainText('Row D · Seat 6', { timeout: 30000 });
  await page.waitForTimeout(600);
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-theater3d-middle.png' });
});
