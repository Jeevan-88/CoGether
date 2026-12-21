import { test, expect } from '@playwright/test';
test('coshop storefront: sale hero, huge title, filters, cards, smart cart', async ({ page }) => { test.setTimeout(240000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  // Legacy stored cart (pre-fix Rs135000 + legging thumb) must self-heal.
  await page.addInitScript(() => localStorage.setItem('coshop-cart', JSON.stringify([
    { id: 'boj-glow-serum', slug: 'boj-glow-serum', title: 'Glow Serum Propolis + Niacinamide Elixir 30ml',
      price: 135000, thumbnail: '/coshop/products/lskd_thumb_1.png', quantity: 1 },
  ])));
  await page.goto('/coshop');
  const hero = page.getByTestId('coshop-smart-hero');
  await expect(hero).toBeVisible({ timeout: 20000 });
  // Reference hero: glossy green 3D CoShop scene, top icons, catalogue below.
  await expect(hero.locator('img')).toHaveAttribute('src', /hero-coshop-reference\.webp/);
  await expect(hero.locator('img')).toHaveAttribute('alt', /^CoShop/);
  await expect(page.getByTestId('coshop-hero-menu')).toBeVisible();
  await expect(page.getByTestId('coshop-hero-search')).toBeVisible();
  await expect(page.getByTestId('coshop-hero-profile')).toBeVisible();
  await expect(page.getByTestId('coshop-header-cart')).toBeVisible();
  const heroBox = await hero.boundingBox();
  expect(heroBox.y).toBeLessThan(300);
  // No disclosure wall up top
  await expect(page.locator('header')).toHaveCount(0);
  await page.waitForTimeout(1200); // hero scene image loads
  await hero.screenshot({ path: 'workspace/coplay-screenshots/coshop-landing-top.png', timeout: 30000 });
  await page.getByTestId('coshop-3d-strip').scrollIntoViewIfNeeded();
  await page.waitForTimeout(3000);
  await expect(page.getByTestId('coshop-3d-strip')).toContainText('Beauty');
  await expect(page.getByTestId('coshop-3d-strip')).toContainText('Sporting');
  await page.getByTestId('coshop-3d-strip').screenshot({ path: 'workspace/coplay-screenshots/coshop-3d-models.png', timeout: 30000 });
  await page.screenshot({ path: 'workspace/coplay-screenshots/coshop-header.png', timeout: 30000, clip: { x: 0, y: 0, width: 1440, height: 260 } });
  // Huge category title + filters + proper cards
  await page.getByTestId('coshop-huge-title').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('coshop-huge-title')).toContainText('Beauty');
  await page.waitForTimeout(700);
  await page.getByTestId('coshop-huge-title').screenshot({ path: 'workspace/coplay-screenshots/coshop-huge-title.png', timeout: 30000 });
  await expect(page.locator('body')).not.toContainText('Holiday Sale');
  await expect(page.getByTestId('coshop-filters')).toHaveCount(1);
  await expect(page.getByTestId('coshop-catalog-count')).toHaveCount(0);
  await expect(page.getByTestId('coshop-smart-panel')).toHaveCount(0);
  const cards = page.getByTestId('coshop-catalog-card');
  await expect(cards.first()).toBeVisible({ timeout: 20000 });
  await expect(cards.first()).toContainText('Add to cart');
  await expect(cards.first()).toContainText('Buy on Nykaa');
  await expect(page.getByTestId('coshop-affiliate-buy-link').first()).toHaveAttribute('href', /linksredirect\.com\/\?pub_id=291237/);
  // Subcategory chips, pagination (48/page), minimal card text
  await expect(page.getByTestId('coshop-subcategories')).toContainText('Vitamin C Face Serum');
  await expect(cards).toHaveCount(48);
  await expect(page.getByTestId('coshop-pagination')).toContainText('1 /');
  await page.getByTestId('coshop-pagination').getByRole('button', { name: /Next/ }).click();
  await expect(page.getByTestId('coshop-pagination')).toContainText('2 /');
  await expect(cards.first()).not.toContainText('Variant pick');
  await expect(cards.first()).not.toContainText('Curated');
  await page.getByTestId('coshop-pagination').getByRole('button', { name: /Prev/ }).click();
  await expect(page.getByTestId('coshop-pagination')).toContainText('1 /');
  await expect(page.locator('.coshop-showroom-fullbleed')).toHaveCount(0);
  const titleBox = await page.getByTestId('coshop-huge-title').boundingBox();
  await page.screenshot({ path: 'workspace/coplay-screenshots/coshop-category.png', timeout: 30000, clip: { x: 0, y: Math.max(0, titleBox.y - 10), width: 1440, height: 900 } });
  // Price bug regression: Glow Serum ₹1,350.00, never ₹135000
  await cards.filter({ hasText: 'Glow Serum' }).first().click();
  await expect(page.getByTestId('pdp-price')).toContainText('1,350.00', { timeout: 20000 });
  await expect(page.getByTestId('coshop-product-detail-page')).not.toContainText('135000');
  await expect(page.getByTestId('coshop-product-detail-page')).not.toContainText('Size');
  await expect(page.getByTestId('pdp-marketplace-offers')).toContainText('Nykaa');
  await expect(page.getByTestId('pdp-marketplace-offers')).toContainText('Amazon');
  await expect(page.getByTestId('pdp-reviews')).toContainText('Reviews');
  await expect(page.getByTestId('pdp-recommendations')).toContainText('You may also like');
  await page.getByTestId('coshop-product-detail-page').screenshot({ path: 'workspace/coplay-screenshots/coshop-pdp.png', timeout: 30000 });
  // Cart page: healed price/image, never 135000 or the legging thumb
  await page.getByTestId('coshop-header-cart').click();
  const cartPage = page.getByTestId('coshop-full-cart-page');
  await expect(cartPage).toContainText('1,350.00', { timeout: 20000 });
  await expect(cartPage).not.toContainText('135000');
  await expect(cartPage.locator('img[src*="lskd"]')).toHaveCount(0);
  await cartPage.screenshot({ path: 'workspace/coplay-screenshots/coshop-cart.png', timeout: 30000 });
  // Smart Cart is its own page
  await page.goto('/coshop');
  await page.getByTestId('coshop-hero-menu').click();
  await page.getByTestId('coshop-smart-cart-link').click();
  await expect(page.getByTestId('coshop-smart-page')).toBeVisible({ timeout: 20000 });
  const panel = page.getByTestId('coshop-smart-panel');
  await expect(panel).toBeVisible({ timeout: 20000 });
  await expect(panel).not.toContainText('135000');
  await expect(page.getByTestId('coshop-split-summary')).toContainText('You save');
  await expect(page.getByTestId('coshop-duo-split')).toContainText('Friend pays');
  await panel.locator('.smartshop-coupon-form input').nth(0).fill('MYCODE');
  await panel.locator('.smartshop-coupon-form input').nth(1).fill('10');
  await panel.getByRole('button', { name: /Analyse/ }).click();
  await expect(panel).toContainText('MYCODE');
  await panel.screenshot({ path: 'workspace/coplay-screenshots/coshop-smart-cart.png', timeout: 30000 });
});
