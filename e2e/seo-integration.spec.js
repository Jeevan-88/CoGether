/**
 * SEO + integration e2e (Sprint 4, worker 5). Complements e2e/smoke.spec.js
 * (which only checks routes render): this spec checks that every route
 * carries its own title/description/canonical/robots, that robots.txt and
 * sitemap.xml are actually served, that JSON-LD is present and honest, and
 * that no internal link on the public pages points at a dead route.
 *
 * Run: npm run test:e2e:smoke   (smoke only)
 *      npx playwright test e2e/seo-integration.spec.js
 * In parallel with other workers, set a unique E2E_PORT — the config reuses
 * an existing server on the default port, and a concurrent rebuild of
 * client/dist under it produces empty-title flakes (observed 2026-12-19).
 * No backend required: pages must render and carry correct meta even when
 * API calls fail (same contract as the smoke suite).
 */
const { test, expect } = require('@playwright/test');

const ORIGIN = 'https://www.cogether.tech';

// [path, expected title, canonical path, robots]
const ROUTES = [
  ['/', /CoGether — Watch, Play, Shop & Study Together Online/, '/', 'index, follow'],
  ['/coplay', /CoPlay — Play Games Online With Friends/, '/coplay', 'index, follow'],
  ['/cowatch', /CoWatch — Watch Movies Together Online/, '/cowatch', 'index, follow'],
  ['/coshop', /CoShop — Shop Together Online/, '/coshop', 'index, follow'],
  ['/costudy', /CoStudy — Learn Together/, '/costudy', 'index, follow'],
  ['/privacy', /Privacy Policy \| CoGether/, '/privacy', 'index, follow'],
  ['/terms', /Terms of Service \| CoGether/, '/terms', 'index, follow'],
  ['/login', /Log In \| CoGether/, '/login', 'noindex, follow'],
  ['/signup', /Create a Free Account \| CoGether/, '/signup', 'noindex, follow'],
  ['/forgot-password', /Forgot Password \| CoGether/, '/forgot-password', 'noindex, follow'],
  // Alias canonicalises to the division; pricing modal canonicalises home.
  ['/shop', /CoShop — Shop Together Online/, '/coshop', 'index, follow'],
  ['/?pricing=true', /Master Keypass/, '/', 'noindex, follow'],
  ['/this-route-does-not-exist', /Page Not Found \| CoGether/, '/404', 'noindex, follow']
];

async function headMeta(page) {
  return page.evaluate(() => {
    const get = (selector) => document.head.querySelector(selector)?.getAttribute('content') || null;
    return {
      title: document.title,
      description: get('meta[name="description"]'),
      robots: get('meta[name="robots"]'),
      canonical: document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') || null,
      ogTitle: get('meta[property="og:title"]'),
      ogUrl: get('meta[property="og:url"]'),
      ogImage: get('meta[property="og:image"]'),
      twitterCard: get('meta[name="twitter:card"]'),
      jsonLdCount: document.querySelectorAll('script[type="application/ld+json"]').length,
      jsonLd: document.getElementById('cogether-jsonld')?.textContent || null
    };
  });
}

for (const [route, titlePattern, canonicalPath, robots] of ROUTES) {
  test(`SEO meta for ${route}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(String(err)));
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle(titlePattern);

    const meta = await headMeta(page);
    expect(meta.description, 'meta description').toBeTruthy();
    expect(meta.description.length).toBeGreaterThan(40);
    expect(meta.robots).toBe(robots);
    expect(meta.canonical).toBe(`${ORIGIN}${canonicalPath}`);
    expect(meta.ogTitle).toBe(meta.title);
    expect(meta.ogUrl).toBe(meta.canonical);
    expect(meta.ogImage).toMatch(new RegExp(`^${ORIGIN.replace(/\./g, '\\.')}/.+\\.png$`));
    expect(meta.twitterCard).toBe('summary_large_image');

    // Exactly one JSON-LD node, parseable, honest (no invented ratings).
    expect(meta.jsonLdCount).toBe(1);
    const ld = JSON.parse(meta.jsonLd);
    const types = ld['@graph'].map((node) => node['@type']);
    expect(types).toContain('Organization');
    expect(types).toContain('WebSite');
    expect(meta.jsonLd).not.toMatch(/aggregateRating|ratingValue|reviewCount/);
    expect(errors).toEqual([]);
  });
}

test('route titles and descriptions are unique across public pages', async ({ page }) => {
  test.setTimeout(180_000);
  const seen = new Map();
  for (const [route, titlePattern] of ROUTES.slice(0, 10)) {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle(titlePattern);
    const meta = await headMeta(page);
    expect(seen.has(meta.title), `duplicate title ${meta.title} on ${route}`).toBe(false);
    expect(seen.has(meta.description), `duplicate description on ${route}`).toBe(false);
    seen.set(meta.title, route);
    seen.set(meta.description, route);
  }
});

test('in-app pushState navigation updates the title (SeoManager wiring)', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle(/Watch, Play, Shop & Study/);
  await page.evaluate(() => window.history.pushState({}, '', '/costudy'));
  await expect(page).toHaveTitle(/CoStudy — Learn Together/);
  await page.evaluate(() => window.history.pushState({}, '', '/login'));
  await expect(page).toHaveTitle(/Log In \| CoGether/);
});

test('robots.txt and sitemap.xml are served with real routes only', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(robots.ok()).toBe(true);
  const robotsText = await robots.text();
  expect(robotsText).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
  expect(robotsText).toContain('Disallow: /admin');

  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.ok()).toBe(true);
  const sitemapText = await sitemap.text();
  const locs = [...sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  expect(locs).toEqual([
    `${ORIGIN}/`,
    `${ORIGIN}/coplay`,
    `${ORIGIN}/cowatch`,
    `${ORIGIN}/coshop`,
    `${ORIGIN}/costudy`,
    `${ORIGIN}/privacy`,
    `${ORIGIN}/terms`
  ]);
});

// Every pathname App.jsx knows how to render (knownPaths + invite/room
// prefixes), plus static files served from client/public.
const KNOWN_PATHS = new Set([
  '/', '/coshop', '/shop', '/coplay', '/games', '/play', '/cowatch', '/watch',
  '/cinema', '/costudy', '/study', '/login', '/signup', '/verify-email',
  '/dashboard', '/forgot-password', '/reset-password', '/privacy', '/terms',
  '/admin', '/admin/coshop', '/404', '/invite'
]);

test('no dead internal links on public pages', async ({ page, request }) => {
  test.setTimeout(240_000);
  const crawlPages = ['/', '/coplay', '/cowatch', '/coshop', '/costudy', '/privacy', '/terms', '/login', '/signup'];
  const internalPaths = new Set();
  const staticPaths = new Set();
  let externalCount = 0;

  for (const route of crawlPages) {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    // Let the lazy division chunk mount so its links are in the DOM.
    await expect
      .poll(async () => (await page.locator('body').innerText()).trim().length, { timeout: 30_000 })
      .toBeGreaterThan(100);
    const hrefs = await page.evaluate(() =>
      [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'))
    );
    for (const href of hrefs) {
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) continue;
      let url;
      try {
        url = new URL(href, page.url());
      } catch {
        continue;
      }
      if (url.origin !== new URL(page.url()).origin) {
        externalCount += 1; // not fetched: external availability is not ours to gate on
        continue;
      }
      if (/\.[a-z0-9]{2,5}$/i.test(url.pathname)) staticPaths.add(url.pathname);
      else internalPaths.add(url.pathname.replace(/\/$/, '') || '/');
    }
  }

  const dead = [...internalPaths].filter(
    (p) => !KNOWN_PATHS.has(p) && !p.startsWith('/invite/') && !p.startsWith('/room/')
  );
  expect(dead, `dead internal link targets (external links seen: ${externalCount})`).toEqual([]);

  for (const staticPath of staticPaths) {
    const response = await request.get(staticPath);
    expect(response.ok(), `static link ${staticPath} should be served`).toBe(true);
  }
});
