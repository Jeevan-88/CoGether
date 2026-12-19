/**
 * Camera pipeline e2e with Chromium fake media devices.
 * Regression guard for the P0 "camera doesn't turn on in game":
 * solo room -> overlay visible -> Turn on camera -> live video track ->
 * non-blank composite canvas (raw tile fallback; fake pattern has no
 * person, so segmentation must not blank the participant).
 *
 * Run: npm run test:e2e:camera   (builds + previews via playwright.config)
 */
const { test, expect } = require('@playwright/test');

test.use({
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  },
  permissions: ['camera', 'microphone'],
});

test('solo game room: turn on camera shows live local preview', async ({ page }) => {
  await page.goto('/coplay');
  const openRoom = page.getByRole('button', { name: /open room/i }).first();
  await expect(openRoom).toBeVisible({ timeout: 30_000 });
  await openRoom.click();

  // Overlay mounted in solo with an explicit turn-on affordance.
  const turnOn = page.getByRole('button', { name: /turn on camera/i }).first();
  await expect(turnOn).toBeVisible({ timeout: 30_000 });
  await turnOn.click();

  // A live, enabled video track reaches a <video> element.
  await expect
    .poll(
      async () =>
        page.evaluate(() =>
          [...document.querySelectorAll('video')].some(
            (v) =>
              v.videoWidth > 0 &&
              v.readyState >= 2 &&
              v.srcObject?.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
          )
        ),
      { message: 'live local video track should appear', timeout: 30_000 }
    )
    .toBe(true);

  // Composite canvas paints the participant (not a blank stage).
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const canvas = document.querySelector('.merged-composite-canvas');
          if (!canvas) return 0;
          const c = document.createElement('canvas');
          c.width = 32; c.height = 18;
          const x = c.getContext('2d');
          x.drawImage(canvas, 0, 0, 32, 18);
          const d = x.getImageData(0, 0, 32, 18).data;
          let sum = 0;
          for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
          return sum;
        }),
      { message: 'merged canvas should be non-blank', timeout: 30_000 }
    )
    .toBeGreaterThan(35_000);

  // No permission error surfaced on the happy path.
  await expect(page.getByText(/permission was blocked/i)).toHaveCount(0);
});
