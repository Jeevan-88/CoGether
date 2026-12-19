const { test, expect } = require('@playwright/test');

test('Friends click keeps sidebar + top nav, back returns to shelf', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cogether_access_token', 'test-token'));
  await page.route('**/api/v1/me', (r) => r.fulfill({ json: {
    success: true, id: '12345678-1234-1234-1234-123456789abc', primaryEmail: 'jeevan@example.com',
    emailVerified: true, status: 'active', onboardingCompleted: true,
    profile: { username: 'jeevan_yadav', displayName: 'Jeevan Yadav', firstName: 'Jeevan', lastName: 'Yadav', avatarConfig: null },
    preferences: { primaryInterest: 'all', timezone: 'Asia/Calcutta' }, entitlement: { tier: 'free' }
  }}));
  await page.goto('/coplay');
  await expect(page.locator('.coplay-shelf-grid')).toBeVisible({ timeout: 15000 });

  // Open collapsible sidebar, click Friends
  await page.getByLabel('Open categories').hover();
  await page.waitForTimeout(600);
  await expect(page.locator('.coplay-sidebar.open')).toBeVisible();
  await page.locator('.coplay-sidebar .coplay-nav-link', { hasText: 'Friends' }).click();

  // Friends panel opens clean; sidebar + top nav must NOT disappear
  await expect(page.locator('.coplay-friends-page')).toBeVisible();
  await expect(page.locator('.coplay-page-title')).toHaveText('Friends');
  await expect(page.locator('.coplay-sidebar')).toHaveCount(1);
  await expect(page.locator('.coplay-top-nav')).toHaveCount(1);
  await expect(page.getByTestId('friends-back')).toBeVisible();
  await page.screenshot({ path: '../coplay-screenshots/friends-panel.png' });

  // Mouse away: sidebar hides (by design) but toggle remains to reopen
  await page.mouse.move(900, 400);
  await page.waitForTimeout(600);
  await expect(page.getByLabel('Open categories')).toBeVisible();
  await page.getByLabel('Open categories').hover();
  await page.waitForTimeout(600);
  await expect(page.locator('.coplay-sidebar.open')).toBeVisible();
  await expect(page.locator('.coplay-sidebar .coplay-nav-link', { hasText: 'All games' })).toBeVisible();

  // Back works: shelf returns, sidebar still mounted
  await page.mouse.move(900, 400);
  await page.waitForTimeout(500);
  await page.getByTestId('friends-back').click();
  await expect(page.locator('.coplay-shelf-grid')).toBeVisible();
  await expect(page.locator('.coplay-friends-page')).toHaveCount(0);
  await expect(page.locator('.coplay-sidebar')).toHaveCount(1);
  await page.screenshot({ path: '../coplay-screenshots/friends-back-shelf.png' });
});
