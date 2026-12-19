/**
 * Smoke e2e: every public route renders its real (lazy-loaded) chunk
 * without uncaught errors, with no backend running.
 *
 * Run: npx playwright install chromium   (one-time)
 *      npm run test:e2e:smoke
 */
const { test, expect } = require('@playwright/test');

/** Fail the test on uncaught page errors (failed API fetches are fine). */
function watchPageErrors(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  return errors;
}

async function expectRendered(page, minTextLength = 40) {
  // 30s poll: first render waits on lazy chunk + session restore, and
  // with no backend the API calls fail slowly. Same assertion, just
  // not flaky on a loaded machine (observed 2026-12-19: /coshop and
  // unknown-route rendered correctly but after the old 15s poll).
  await expect
    .poll(async () => (await page.locator('body').innerText()).trim().length, {
      message: 'page should render visible text',
      timeout: 30_000
    })
    .toBeGreaterThan(minTextLength);
  // The React.lazy route fallback must not be stuck on screen.
  await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0);
}

test('home page loads', async ({ page }) => {
  const errors = watchPageErrors(page);
  await page.goto('/');
  await expect(page).toHaveTitle(/CoGether/);
  await expectRendered(page, 100);
  expect(errors).toEqual([]);
});

test('login route renders the sign-in form', async ({ page }) => {
  const errors = watchPageErrors(page);
  await page.goto('/login');
  await expect(page.locator('input[type="email"]').first()).toBeVisible();
  await expect(page.locator('input[type="password"]').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('signup route renders the sign-up form', async ({ page }) => {
  const errors = watchPageErrors(page);
  await page.goto('/signup');
  await expect(page.locator('input[type="email"]').first()).toBeVisible();
  expect(errors).toEqual([]);
});

for (const route of ['/coplay', '/cowatch', '/coshop', '/costudy']) {
  test(`division route ${route} renders`, async ({ page }) => {
    const errors = watchPageErrors(page);
    await page.goto(route);
    await expectRendered(page, 100);
    expect(errors).toEqual([]);
  });
}

for (const route of ['/privacy', '/terms', '/forgot-password']) {
  test(`standalone page ${route} renders`, async ({ page }) => {
    const errors = watchPageErrors(page);
    await page.goto(route);
    await expectRendered(page, 100);
    expect(errors).toEqual([]);
  });
}

test('unknown route renders the not-found page', async ({ page }) => {
  const errors = watchPageErrors(page);
  await page.goto('/this-route-does-not-exist');
  await expectRendered(page, 40);
  expect(errors).toEqual([]);
});
