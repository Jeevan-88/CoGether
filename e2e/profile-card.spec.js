const { test, expect } = require('@playwright/test');

test('profile is member card only, gear flips to edit, signature draws', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cogether_access_token', 'test-token'));
  await page.route('**/api/v1/me', (r) => r.fulfill({ json: {
    success: true, id: '12345678-1234-1234-1234-123456789abc', primaryEmail: 'jeevan@example.com',
    emailVerified: true, status: 'active', onboardingCompleted: true,
    profile: { username: 'jeevan_yadav', displayName: 'Jeevan Yadav', firstName: 'Jeevan', lastName: 'Yadav', bio: 'Founder', avatarConfig: null, signature: null },
    preferences: { primaryInterest: 'all', timezone: 'Asia/Calcutta' }, entitlement: { tier: 'free' }
  }}));
  await page.route('**/api/v1/me/profile', (r) => r.fulfill({ json: { success: true, profile: { username: 'jeevan_yadav', displayName: 'Jeevan Yadav' } } }));
  await page.goto('/coplay');
  // Open profile from sidebar footer if present, else dispatch via profile button text
  await page.getByLabel('Open categories').hover(); await page.waitForTimeout(600); await expect(page.locator('.coplay-profile-signboard .coplay-user-name')).toHaveText('Jeevan Yadav');
  // Categories always listed; house small (~120px), flush to sidebar bottom
  await expect(page.locator('.coplay-sidebar .coplay-nav-link', { hasText: 'All games' })).toBeVisible();
  const house = await page.locator('.coplay-profile-house').boundingBox();
  const sidebar = await page.locator('.coplay-sidebar').boundingBox();
  expect(house.height).toBeGreaterThanOrEqual(110); expect(house.height).toBeLessThanOrEqual(130);
  expect(Math.abs((house.y + house.height) - (sidebar.y + sidebar.height))).toBeLessThanOrEqual(4);
  expect(Math.abs(house.x - sidebar.x)).toBeLessThanOrEqual(4);
  await page.screenshot({ path: '../coplay-screenshots/profile-house-sidebar.png' }); await page.locator('.coplay-sidebar-user').click({ timeout: 15000 });
  await expect(page.getByTestId('cogether-member-card')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Profile Details')).toHaveCount(0);
  await page.screenshot({ path: '../coplay-screenshots/profile-card-front.png' });
  // signature
  await page.getByLabel('Sign your card').click();
  const canvas = page.locator('.titanium-signature-canvas');
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 30, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 140, box.y + 12, { steps: 12 });
  await page.mouse.move(box.x + 260, box.y + 38, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByLabel('Undo signature stroke')).toBeVisible();
  await page.screenshot({ path: '../coplay-screenshots/profile-card-signature.png' });
  // gear flip
  await page.getByTestId('profile-settings-gear').click();
  await page.waitForTimeout(800);
  await expect(page.locator('.profile-grid input').nth(3)).toBeDisabled();
  await page.screenshot({ path: '../coplay-screenshots/profile-card-back.png' });
});

test('dashboard route removed: lands CoPlay with card overlay, close stays CoPlay', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cogether_access_token', 'test-token'));
  await page.route('**/api/v1/me', (r) => r.fulfill({ json: {
    success: true, id: '12345678-1234-1234-1234-123456789abc', primaryEmail: 'jeevan@example.com',
    emailVerified: true, status: 'active', onboardingCompleted: true,
    profile: { username: 'jeevan_yadav', displayName: 'Jeevan Yadav', firstName: 'Jeevan', lastName: 'Yadav', avatarConfig: null },
    preferences: { primaryInterest: 'all', timezone: 'Asia/Calcutta' }, entitlement: { tier: 'free' }
  }}));
  await page.goto('/dashboard');
  await expect(page.getByTestId('cogether-member-card')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Account Dashboard')).toHaveCount(0);
  await page.getByLabel('Close profile').click();
  await expect(page.getByTestId('cogether-member-card')).toHaveCount(0);
  await expect(page.locator('.coplay-shelf, .coplay-gallery-root').first()).toBeVisible();
  expect(page.url()).not.toContain('/dashboard'.replace('dashboard','home'));
});
