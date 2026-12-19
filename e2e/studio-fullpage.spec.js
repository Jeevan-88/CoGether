/**
 * Studio camera mode: cutouts live on a full-page fixed layer and can
 * be dragged anywhere on the page (not confined to a box), while the
 * page underneath stays clickable.
 *
 * Run: npx playwright test e2e/studio-fullpage.spec.js
 */
const { test, expect } = require('@playwright/test');

test.use({
  viewport: { width: 1280, height: 800 },
  permissions: ['camera', 'microphone'],
});

test('studio cutout drags across the whole page', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/room/duel-STUDIO12?mode=coplay&game=lantern-dash&play=together');

  // Turn the camera on (fake media) from the one circle below chat.
  const toggleCamera = page.getByTestId('toggle-camera');
  await expect(toggleCamera).toBeVisible({ timeout: 30_000 });
  await toggleCamera.click();

  // Switch to Studio from the small-arrow dropdown beside the camera.
  await page.getByTestId('camera-options-arrow').click();
  await page.getByTestId('camera-mode-studio').click();
  await expect(page.getByTestId('studio-sync-toggle')).toBeVisible();

  const layer = page.getByTestId('studio-fullpage-layer');
  await expect(layer).toBeVisible({ timeout: 30_000 });

  // The layer spans the whole page and does not block it.
  const box = await layer.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(1279);
  expect(box.height).toBeGreaterThanOrEqual(799);
  expect(await layer.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  expect(await layer.evaluate((el) => getComputedStyle(el).position)).toBe('fixed');

  const readPositions = async () => JSON.parse(
    await layer.getAttribute('data-studio-positions') || '{}',
  );
  await expect.poll(async () => Object.keys(await readPositions()).length,
    { timeout: 30_000 }).toBeGreaterThan(0);
  const before = Object.values(await readPositions())[0];

  // Wait until the person is actually drawn (drag hit-test needs a
  // rendered centre), then drag from their centre to the far corner.
  await page.waitForTimeout(2500);
  const startX = before.x * 1280;
  const startY = before.y * 800;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(120, 110, { steps: 24 });
  await page.mouse.up();

  await expect.poll(async () => {
    const p = Object.values(await readPositions())[0];
    return p ? Math.hypot(p.x - before.x, p.y - before.y) : 0;
  }, { timeout: 15_000 }).toBeGreaterThan(0.3);
  const after = Object.values(await readPositions())[0];
  expect(after.x).toBeLessThan(0.25);
  expect(after.y).toBeLessThan(0.3);

  await page.screenshot({ path: '../coplay-screenshots/studio-fullpage.png' });

  // Page underneath still works: chat input accepts typing.
  await page.getByTestId('chat-input').fill('studio drag works');
  await expect(page.getByTestId('chat-input')).toHaveValue('studio drag works');
});
