import { test, expect } from '@playwright/test';
test('coshop smart cart: split, coupon, tracking, rewards', async ({ page }) => { test.setTimeout(120000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/coshop');
  // Landing top must be obviously new: hero visible without scrolling,
  // above the 3D showroom, panel right under it.
  const hero = page.getByTestId('coshop-smart-hero');
  await expect(hero).toBeVisible({ timeout: 20000 });
  await expect(hero).toContainText('Pay less');
  const heroBox = await hero.boundingBox();
  expect(heroBox.y).toBeLessThan(700);
  await page.screenshot({ path: 'workspace/coplay-screenshots/coshop-landing-top.png', animations: 'disabled', timeout: 30000 });
  const panel = page.getByTestId('coshop-smart-panel');
  await expect(panel).toBeVisible({ timeout: 20000 });
  await expect(panel).toContainText('Trusted sellers only');
  await expect(panel).toContainText('Shop with friends');
  // add first catalog items
  await page.evaluate(() => { const b=[...document.querySelectorAll('[data-testid="coshop-add-cart-btn"]')]; b[0]?.click(); b[1]?.click(); });
  await page.evaluate(() => document.querySelector('[data-testid="coshop-smart-panel"]')?.scrollIntoView());
  await expect(page.getByTestId('coshop-split-summary')).toContainText('You save');
  await expect(panel).toContainText('indicative');
  await expect(page.getByTestId('coshop-duo-split')).toContainText('Friend pays');
  // paste own coupon
  await panel.locator('.smartshop-coupon-form input').nth(0).fill('MYCODE');
  await panel.locator('.smartshop-coupon-form input').nth(1).fill('10');
  await panel.getByRole('button', { name: /Analyse/ }).click();
  await expect(panel).toContainText('MYCODE');
  await page.screenshot({ path: 'workspace/coplay-screenshots/coshop-smart-cart.png', animations: 'disabled', timeout: 30000 });
});
