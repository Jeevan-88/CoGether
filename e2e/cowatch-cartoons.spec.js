import { test, expect } from '@playwright/test';
test('Cartoon oval list -> Pokemon seasons, Peppa seasons/episodes', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-hero')).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('cowatch-topnav-pokemon')).toHaveCount(0);
  await page.getByTestId('cowatch-topnav-cartoon').click();
  await expect(page.getByTestId('cartoon-pokemon')).toBeVisible();
  await expect(page.getByTestId('cartoon-peppa')).toBeVisible();
  await expect(page.getByTestId('cartoon-roll-no-21')).toBeVisible();
  await expect(page.getByTestId('cartoon-chhota-bheem')).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-cartoon-list.png' });
  // Pokemon oval -> seasons oval inside
  await page.getByTestId('cartoon-pokemon').click();
  await expect(page.locator('[data-testid="pokemon-season-1"]')).toContainText('Season 1 · Indigo League');
  await expect(page.getByTestId('pokemon-official-channel')).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-pokemon-seasons.png' });
  await page.locator('[data-testid="pokemon-season-1"]').click();
  await expect(page.locator('.cw2-pokemon-ep')).toHaveCount(52);
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-pokemon-episodes.png' });
  // Back to list -> Peppa -> Hindi season -> episodes
  await page.goto('/?mode=cowatch');
  await page.getByTestId('cowatch-topnav-cartoon').click();
  await page.getByTestId('cartoon-peppa').click();
  await expect(page.getByTestId('cartoon-season-hindi')).toBeVisible();
  await expect(page.getByTestId('cartoon-season-english')).toBeVisible();
  await page.getByTestId('cartoon-season-hindi').click();
  await expect(page.locator('.cw2-pokemon-ep').first()).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-peppa-hindi-episodes.png' });
  // Search finds a cartoon series
  await page.goto('/?mode=cowatch');
  await page.locator('.cw2-search').fill('roll no');
  await expect(page.getByTestId('cartoon-roll-no-21')).toBeVisible();
});
