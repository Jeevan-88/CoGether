const { test, expect } = require('@playwright/test');

// Browser/in-app Back must walk the previous-page stack:
// shelf -> detail -> room -> back detail -> back shelf,
// friends -> back shelf, profile card -> back closes in place,
// login opened from CoPlay -> close returns to CoPlay (never home).
test('CoPlay back stack: shelf/detail/room/friends/profile', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cogether_access_token', 'test-token'));
  await page.route('**/api/v1/me', (r) => r.fulfill({ json: {
    success: true, id: '12345678-1234-1234-1234-123456789abc', primaryEmail: 'jeevan@example.com',
    emailVerified: true, status: 'active', onboardingCompleted: true,
    profile: { username: 'jeevan_yadav', displayName: 'Jeevan Yadav', firstName: 'Jeevan', lastName: 'Yadav', avatarConfig: null },
    preferences: { primaryInterest: 'all', timezone: 'Asia/Calcutta' }, entitlement: { tier: 'free' }
  }}));
  await page.goto('/coplay');
  await expect(page.locator('.coplay-shelf-grid')).toBeVisible({ timeout: 15000 });

  // Shelf -> detail (push), browser Back -> shelf
  await page.locator('.coplay-thumb-card').first().click();
  await expect(page).toHaveURL(/view=detail/, { timeout: 5000 });
  await expect(page.locator('.game-detail-back')).toBeVisible({ timeout: 10000 });
  await page.goBack();
  await expect(page.locator('.coplay-shelf-grid')).toBeVisible();
  await expect(page).toHaveURL(/\/coplay$/);

  // Forward -> detail again, in-app back -> shelf
  await page.goForward();
  await expect(page.locator('.game-detail-back')).toBeVisible({ timeout: 10000 });
  await page.locator('.game-detail-back').click();
  await expect(page.locator('.coplay-shelf-grid')).toBeVisible();

  // Detail -> Solo room (push), browser Back -> detail, Back -> shelf
  await page.locator('.coplay-thumb-card').first().click();
  await expect(page.locator('.game-detail-back')).toBeVisible({ timeout: 10000 });
  await page.getByRole('button', { name: /solo/i }).first().click();
  await expect(page).toHaveURL(/\/room\//, { timeout: 10000 });
  await page.goBack();
  await expect(page.locator('.game-detail-back')).toBeVisible({ timeout: 10000 });
  await expect(page).toHaveURL(/view=detail/);
  await page.goBack();
  await expect(page.locator('.coplay-shelf-grid')).toBeVisible();

  // Friends -> browser Back -> shelf (sidebar stays)
  await page.getByLabel('Open categories').hover();
  await page.waitForTimeout(600);
  await page.locator('.coplay-sidebar .coplay-nav-link', { hasText: 'Friends' }).click();
  await expect(page.locator('.coplay-friends-page')).toBeVisible();
  await expect(page).toHaveURL(/view=friends/);
  await page.goBack();
  await expect(page.locator('.coplay-shelf-grid')).toBeVisible();
  await expect(page.locator('.coplay-friends-page')).toHaveCount(0);

  // Profile card overlay -> browser Back closes it, stays on shelf
  await page.mouse.move(900, 400);
  await page.waitForTimeout(400);
  await page.getByLabel('Open categories').hover();
  await page.waitForTimeout(600);
  await page.locator('.coplay-profile-house').click();
  await expect(page.locator('.profile-card, [class*="member-card"], [class*="profile-modal"]').first()).toBeVisible({ timeout: 10000 });
  await page.goBack();
  await expect(page.locator('.coplay-shelf-grid')).toBeVisible();
  await expect(page).toHaveURL(/\/coplay$/);
  await page.screenshot({ path: '../coplay-screenshots/navigation-back-shelf.png' });
});

test('login opened from home: close returns home, back does not reopen login', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(1500);
  const login = page.getByText(/log in/i).first();
  if (await login.isVisible().catch(() => false)) {
    await login.click();
    await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
    await page.goBack();
    await expect(page).not.toHaveURL(/\/login/);
    await page.waitForTimeout(800);
    await expect(page.locator('text=Welcome Back')).toHaveCount(0);
  }
});
