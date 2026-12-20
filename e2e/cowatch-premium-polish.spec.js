import { test, expect } from '@playwright/test';

test('cowatch premium polish: no overlap, row-only scroll, thin curved sidebar', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-hero')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Top 10 Today')).toBeVisible();
  // Proper sidebar categories incl. channels, thin curved outline groups.
  for (const t of ['SECTIONS', 'CHANNELS', 'TYPE', 'LANGUAGE', 'GENRE']) {
    await expect(page.locator('.cw2-side').getByText(t, { exact: true })).toBeVisible();
  }
  const group = await page.locator('.cw2-side-group').first().evaluate((el) => {
    const s = getComputedStyle(el);
    return { border: s.borderTopWidth, radius: parseFloat(s.borderTopLeftRadius) };
  });
  expect(group.border).toBe('1px');
  expect(group.radius).toBeGreaterThanOrEqual(16);
  // Top 10 starts below the hero — no overlap over hero image/buttons.
  const heroBox = await page.locator('.cw2-hero').boundingBox();
  const top10Box = await page.locator('.cw2-top10').boundingBox();
  expect(top10Box.y).toBeGreaterThanOrEqual(heroBox.y + heroBox.height - 1);
  const btnBox = await page.locator('.cw2-hero-btns').boundingBox();
  expect(btnBox.y + btnBox.height).toBeLessThanOrEqual(heroBox.y + heroBox.height);
  // Wheel over a row scrolls that row sideways, not the page.
  const row = page.locator('.cw2-top10 .cw2-rowscroll');
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => window.scrollY);
  const rowBox = await row.boundingBox();
  await page.mouse.move(rowBox.x + rowBox.width / 2, rowBox.y + rowBox.height / 2);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(400);
  expect(await row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThanOrEqual(2);
  // Hovering a card does not move the page.
  const yBeforeHover = await page.evaluate(() => window.scrollY);
  await page.locator('.cw2-top10 .cw2-card').first().hover();
  await page.waitForTimeout(500);
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - yBeforeHover)).toBeLessThanOrEqual(2);
  await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('.cw2-rowscroll').forEach((el) => { el.scrollLeft = 0; }); });
  await page.mouse.move(900, 300);
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-premium-polish.png' });
});
