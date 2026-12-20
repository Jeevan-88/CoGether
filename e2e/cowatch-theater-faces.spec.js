import { test, expect } from '@playwright/test';
test.use({
  trace: 'off',
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  },
  permissions: ['camera', 'microphone'],
});

// Multiplayer theater faces: bottom-left group cutouts (10 max) (profile avatar
// when camera off, live face cutout when on), friend slot waiting for
// the invite. Peer character LED face rides the same presence flow.
test('cowatch theater group faces: avatar off, live cutout on, sit together', async ({ page }) => {
  test.setTimeout(900000);
  await page.setViewportSize({ width: 1100, height: 700 });
  await page.route(/fonts\.(googleapis|gstatic)\.com|youtube-nocookie\.com|i\.ytimg\.com/, (r) => r.abort());
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-hero')).toBeVisible({ timeout: 15000 });
  await page.locator('.cw2-hero-btns button', { hasText: 'Watch with friend' }).click();
  await page.getByTestId('cowatch-experience-theater').click();
  await expect(page.getByTestId('cowatch-theater-canvas')).toBeVisible();

  // Duo bottom-left: self profile avatar (camera off) + friend slot.
  const duo = page.getByTestId('cowatch-duo-faces');
  await expect(duo).toBeVisible();
  await expect(page.getByTestId('cowatch-duo-self')).toHaveAttribute('data-face-mode', 'avatar');
  await expect(page.getByTestId('cowatch-duo-waiting')).toContainText('Friends join here');
  await expect(page.getByTestId('cowatch-group-count')).toContainText('1/10');
  await expect(page.getByTestId('cowatch-theater-count')).toContainText('1/10 inside');
  await page.getByTestId('cowatch-sit-together').evaluate((el) => el.click());
  await expect(page.getByTestId('cowatch-theater-hud')).toContainText('preview', { timeout: 90000 });
  const box = await duo.boundingBox();
  expect(box.y + box.height).toBeGreaterThan(500); // bottom-left stack, offset while seat panel open
  await page.waitForTimeout(1500);
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-theater-duo-avatar.png' });

  // Camera on: self becomes a live face cutout.
  await page.mouse.move(550, 120);
  await page.getByTestId('cowatch-toggle-camera').evaluate((el) => el.click());
  await expect(page.getByTestId('cowatch-duo-self')).toHaveAttribute('data-face-mode', 'live', { timeout: 30000 });
  await page.waitForTimeout(2500);

  // Sit side by side seat, reserve, movie starts, duo stays bottom-left.
  await page.getByTestId('cowatch-map-seat-D6').evaluate((el) => el.click());
  await expect(page.getByTestId('cowatch-theater-hud')).toContainText('preview', { timeout: 90000 });
  await page.getByTestId('cowatch-reserve-seat').evaluate((el) => el.click());
  await expect(page.getByTestId('cowatch-theater-stand')).toBeVisible({ timeout: 30000 });
  await expect(duo).toBeVisible();
  await page.waitForTimeout(1200);
  await page.screenshot({ timeout: 45000, path: 'workspace/coplay-screenshots/cowatch-theater-duo-seated.png' });
});
