import { test, expect } from '@playwright/test';
test('cowatch viewing modes + Pokemon seasons/episodes', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto('/?mode=cowatch');
  await expect(page.locator('.cw2-hero')).toBeVisible({ timeout: 15000 });
  // No separate Retro section in nav
  await expect(page.locator('.cw2-sections button', { hasText: 'Retro TV' })).toHaveCount(0);
  // Pokemon is discoverable without the sidebar: top-nav entry, first in Cartoon
  await expect(page.getByTestId('cowatch-topnav-pokemon')).toBeVisible();
  await page.getByTestId('cowatch-topnav-pokemon').click();
  await expect(page.locator('[data-testid="pokemon-season-1"]')).toContainText('Season 1 · Indigo League');
  await expect(page.locator('[data-testid="pokemon-season-1"]')).toContainText('Kanto region');
  await expect(page.locator('.cw2-pokemon-card')).toHaveCount(25); // 9 available + 16 honest unavailable
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-pokemon-seasons.png' });
  await page.locator('[data-testid="pokemon-season-1"]').click();
  await expect(page.locator('.cw2-pokemon-ep')).toHaveCount(52);
  await expect(page.locator('[data-testid="pokemon-ep-1"] .cw2-pokemon-epnum')).toHaveText('1');
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-pokemon-episodes.png' });
  await page.locator('[data-testid="pokemon-ep-1"]').click();
  // Experience chosen before watching; default is not theater
  await expect(page.getByTestId('cowatch-experience-chooser')).toContainText('Choose your experience');
  await page.getByTestId('cowatch-experience-theater').click();
  await expect(page.locator('[data-testid="cowatch-view-normal"]')).toBeVisible();
  await expect(page.locator('[data-testid="cowatch-stage-theater"]')).toBeVisible();
  await page.locator('[data-testid="cowatch-seat-front"]').click();
  await expect(page.locator('.cw2-viewstage.theater.seat-front')).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-theater.png' });
  await page.locator('[data-testid="cowatch-view-retro"]').click();
  await expect(page.locator('[data-testid="cowatch-stage-retro"]')).toBeVisible();
  await page.screenshot({ path: 'workspace/coplay-screenshots/cowatch-retro-mode.png' });
  await page.locator('[data-testid="cowatch-view-normal"]').click();
  await page.locator('[data-testid="cowatch-language"]').click();
  await expect(page.locator('.cw-menu', { hasText: 'Hindi — not available' })).toBeVisible();
  // Watched tick persists back in episode list
  await page.goto('/?mode=cowatch');
  // Search finds Pokemon too
  await page.locator('.cw2-search').fill('pokemon');
  await expect(page.locator('[data-testid="pokemon-season-1"]')).toBeVisible();
  await page.locator('[data-testid="pokemon-season-1"]').click();
  await expect(page.locator('[data-testid="pokemon-ep-1"] .cw2-pokemon-epnum')).toHaveText('✓');
});
