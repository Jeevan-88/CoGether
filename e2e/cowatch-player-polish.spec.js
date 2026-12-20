import { test, expect } from '@playwright/test';

// Owner screenshot polish: circle cam/mic + arrow dropdowns, sound
// options arrow, YouTube title covered, chat hide/show arrow,
// thin-line white player icons, no camera-off pill over the film.
test('cowatch player polish: circles, dropdowns, title cover, chat arrow', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-hero')).toBeVisible({ timeout: 15000 });
  await page.locator('.cw2-hero-btns button', { hasText: 'Watch with friend' }).click();
  await page.getByTestId('cowatch-experience-normal').click();
  await expect(page.locator('.cw-player-bar')).toBeVisible();
  await expect(page.locator('.cw2-stage iframe')).toBeVisible();

  // Circle camera/mic icons like CoPlay, arrows below them.
  const cam = page.getByTestId('cowatch-toggle-camera');
  const mic = page.getByTestId('cowatch-toggle-mic');
  await expect(cam).toBeVisible();
  await expect(mic).toBeVisible();
  const camBox = await cam.boundingBox();
  expect(Math.abs(camBox.width - camBox.height)).toBeLessThan(2); // circle
  await expect(cam.locator('svg')).toHaveCount(1);
  const arrowBox = await page.getByTestId('cowatch-camera-options-arrow').boundingBox();
  expect(arrowBox.y).toBeGreaterThan(camBox.y + camBox.height - 2); // arrow below icon

  // Camera dropdown: the 4 modes.
  await page.getByTestId('cowatch-camera-options-arrow').click();
  for (const m of ['dock', 'custom', 'merge', 'studio'])
    await expect(page.getByTestId(`cowatch-camera-mode-${m}`)).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-player-polish-camera.png' });
  await page.getByTestId('cowatch-camera-mode-merge').click();

  // Sound options dropdown.
  await page.getByTestId('cowatch-sound-options-arrow').click();
  await expect(page.getByLabel('Movie volume')).toBeVisible();
  await expect(page.locator('.cw2-sound-dropdown')).toContainText('Spatial audio');
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-player-polish-sound.png' });

  // YouTube title strip is covered by an opaque shield.
  const cover = page.locator('.cw-shield.top.cw-yt-cover');
  await expect(cover).toBeVisible();
  const bg = await cover.evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(bg).toContain('linear-gradient');
  expect(bg).toContain('rgb(0, 0, 0)');

  // Player buttons are thin-line SVG icons, white, no emoji text.
  const barText = await page.locator('.cw-player-bar').innerText();
  for (const e of ['▶', '⏸', '⏪', '⏩', '🔊', '🎧', '⬇', '⛶']) expect(barText).not.toContain(e);
  expect(await page.locator('.cw-player-row svg').count()).toBeGreaterThanOrEqual(7);
  const stroke = await page.locator('.cw-player-row svg').first().getAttribute('stroke-width');
  expect(Number(stroke)).toBeLessThanOrEqual(1.5);

  // No camera-off pill over the player.
  await expect(page.locator('.cw2-stage')).not.toContainText('Camera is off');
  await expect(page.locator('.cw2-stage')).not.toContainText('Turn on camera');

  // Chat is a small overlay button; opening/hiding it never resizes stage.
  const stageBefore = await page.locator('.cw2-stage').boundingBox();
  await page.getByTestId('cowatch-chat-show').click();
  await expect(page.locator('.cw2-chat-overlay')).toBeVisible();
  const stageWithChat = await page.locator('.cw2-stage').boundingBox();
  expect(Math.abs(stageWithChat.width - stageBefore.width)).toBeLessThan(2);
  await page.getByTestId('cowatch-chat-hide').click();
  await expect(page.locator('.cw2-chat-overlay')).toHaveCount(0);
  await expect(page.getByTestId('cowatch-chat-show')).toBeVisible();
  const stageAfter = await page.locator('.cw2-stage').boundingBox();
  expect(Math.abs(stageAfter.width - stageBefore.width)).toBeLessThan(2);
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-player-polish-chat-hidden.png' });
  await page.getByTestId('cowatch-chat-show').click();
  await expect(page.locator('.cw2-chat-overlay')).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-player-polish.png' });
});
