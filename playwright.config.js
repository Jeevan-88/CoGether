/**
 * Playwright e2e config (smoke suite in e2e/).
 *
 * One-time setup (downloads the Chromium binary, ~170 MB):
 *   npx playwright install chromium
 * Run:
 *   npm run test:e2e:smoke
 *
 * The webServer below builds the client and serves the production bundle
 * with `vite preview`, so tests exercise the real code-split chunks.
 * No backend is required for the smoke suite: pages must render (and not
 * crash) even when API calls fail, which is itself a regression guard.
 * Point E2E_BASE_URL at an already-running dev/preview server to skip
 * the managed webServer.
 */
const { defineConfig, devices } = require('@playwright/test');

const PORT = process.env.E2E_PORT || '4173';
const BASE_URL = process.env.E2E_BASE_URL || `http://127.0.0.1:${PORT}`;

module.exports = defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Fake camera/mic so room media flows are testable headlessly.
    launchOptions: {
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        '--autoplay-policy=no-user-gesture-required'
      ]
    }
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    }
  ],
  ...(process.env.E2E_BASE_URL
    ? {}
    : {
        webServer: {
          command: `npm run build && npm --prefix client run preview -- --port ${PORT} --host 127.0.0.1`,
          url: BASE_URL,
          reuseExistingServer: !process.env.CI,
          timeout: 240_000
        }
      })
});
