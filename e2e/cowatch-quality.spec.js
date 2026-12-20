import { test, expect } from '@playwright/test';
test('cowatch quality: maxres, cartoon episodes, retro photo, room layout', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-hero')).toBeVisible({ timeout: 15000 });
  const src = await page.locator('.cw2-card img').first().getAttribute('src');
  expect(src).toMatch(/(maxres|sd|hq)default/);
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-quality.png' });
  // Cartoon filter + Pink Panther episodes with circular numbers
  await page.locator('.cw2-side button', { hasText: /^Cartoon/ }).first().click();
  expect(await page.locator('.cw2-card').count()).toBeGreaterThanOrEqual(12);
  await page.locator('.cw2-card', { hasText: 'Pink Panther' }).first().click();
  await expect(page.locator('.cw2-epnum').first()).toHaveText('1');
  expect(await page.locator('.cw2-ep').count()).toBeGreaterThanOrEqual(5);
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-cartoon-episodes.png' });
  // Watch with friend: left chat, player ~3/4, HD embed
  await page.getByRole('button', { name: 'Watch with friend' }).click();
  await page.getByTestId('cowatch-experience-normal').click();
  const iframe = page.locator('.cw2-stage iframe');
  await expect(iframe).toBeVisible();
  const srcAttr = await iframe.getAttribute('src');
  expect(srcAttr).toMatch(/controls=0|controls%3D0/); // YouTube chrome hidden, own player controls
  await expect(page.locator('.cw-player-bar')).toBeVisible();
  await expect(page.getByLabel('Seek')).toBeVisible();
  await expect(page.getByLabel('Captions')).toBeVisible();
  const chatBox = await page.locator('.cw2-room .cw2-chat').boundingBox();
  const stageBox = await page.locator('.cw2-stage').boundingBox();
  expect(chatBox.x).toBeLessThan(stageBox.x);
  expect(stageBox.width / (chatBox.width + stageBox.width)).toBeGreaterThan(0.68);
  await expect(page.locator('.cw2-fullscreen')).toBeVisible();
  expect(stageBox.height).toBeGreaterThan(850); // edge-to-edge fullscreen height
  await expect(page.locator('.cw2-chat-top')).toContainText('Pink Panther'); // proper series name, in chat top
  await expect(page.locator('.cw2-chat-top')).toContainText('Episode 1');
  await expect(page.locator('.cw2-chat-top')).toContainText('Invite friend');
  await expect(page.locator('.cw2-chat-top')).toContainText('Fullscreen');
  await expect(page.locator('.cw2-stage')).not.toContainText('Invite friend'); // nothing over video
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-room-quality.png' });
  // Retro TV is its own section with photo overlay
  await page.goto('/?mode=cowatch');
  await page.locator('.cw2-sections button', { hasText: 'Retro TV' }).click();
  await expect(page.locator('.cw2-retro-page')).toBeVisible();
  await page.getByRole('button', { name: 'Enter with friend' }).click();
  await expect(page.locator('.cw2-room-img')).toBeVisible();
  await expect(page.locator('.cw2-tv-screen-overlay iframe')).toBeVisible();
  await page.getByRole('button', { name: 'Channel up' }).click();
  await expect(page.locator('.cw2-osd')).toContainText('CH 2');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-retro-photo.png' });
});
