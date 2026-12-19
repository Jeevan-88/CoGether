/**
 * SEO metadata validity tests (Sprint 4, worker 5).
 *
 * Standalone (not wired into test/run_all_tests.js):
 *   node test/seo_meta.test.js
 *
 * Asserts: unique titles/descriptions, sane lengths, canonical origin,
 * alias/noindex/pricing/unknown resolution, sitemap.xml parses and matches
 * the indexable routes exactly, robots.txt points at the sitemap and blocks
 * private spaces, index.html static tags stay in sync with routeMeta, and
 * JSON-LD parses with no invented ratings/reviews/offers.
 */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok - ${name}`);
}

(async () => {
  const seo = await import(path.join(ROOT, 'client/src/seo/routeMeta.js'));
  const { ROUTE_META, PRICING_META, NOT_FOUND_META, SITE_ORIGIN, resolveRouteMeta, buildJsonLd } = seo;
  const all = [...ROUTE_META, PRICING_META, NOT_FOUND_META];

  console.log('SEO route metadata');
  check('canonical origin is https://www.cogether.tech', () => {
    assert.strictEqual(SITE_ORIGIN, 'https://www.cogether.tech');
  });
  check('titles are unique across all pages incl. pricing/404', () => {
    const titles = all.map((e) => e.title);
    assert.strictEqual(new Set(titles).size, titles.length, titles.join(' | '));
  });
  check('descriptions are unique across all pages', () => {
    const descriptions = all.map((e) => e.description);
    assert.strictEqual(new Set(descriptions).size, descriptions.length);
  });
  check('title/description lengths are search-sane', () => {
    for (const entry of all) {
      assert.ok(entry.title.length >= 10 && entry.title.length <= 70, `${entry.id} title ${entry.title.length}`);
      assert.ok(
        entry.description.length >= 40 && entry.description.length <= 180,
        `${entry.id} description ${entry.description.length}`
      );
    }
  });
  check('every route resolves to an https canonical on the site origin', () => {
    for (const entry of ROUTE_META) {
      const resolved = resolveRouteMeta(entry.path);
      assert.strictEqual(resolved.canonicalUrl, `${SITE_ORIGIN}${entry.path}`);
      assert.ok(resolved.ogImageUrl.startsWith(`${SITE_ORIGIN}/`));
    }
  });
  check('aliases canonicalise to their division path', () => {
    assert.strictEqual(resolveRouteMeta('/shop').canonicalUrl, `${SITE_ORIGIN}/coshop`);
    assert.strictEqual(resolveRouteMeta('/games').canonicalUrl, `${SITE_ORIGIN}/coplay`);
    assert.strictEqual(resolveRouteMeta('/play').canonicalUrl, `${SITE_ORIGIN}/coplay`);
    assert.strictEqual(resolveRouteMeta('/watch').canonicalUrl, `${SITE_ORIGIN}/cowatch`);
    assert.strictEqual(resolveRouteMeta('/cinema').canonicalUrl, `${SITE_ORIGIN}/cowatch`);
    assert.strictEqual(resolveRouteMeta('/study').canonicalUrl, `${SITE_ORIGIN}/costudy`);
    assert.strictEqual(resolveRouteMeta('/coplay/').canonicalUrl, `${SITE_ORIGIN}/coplay`);
  });
  check('auth/account/admin pages are noindex and not indexable', () => {
    for (const p of ['/login', '/signup', '/forgot-password', '/reset-password', '/verify-email', '/dashboard', '/admin', '/admin/coshop']) {
      const resolved = resolveRouteMeta(p);
      assert.match(resolved.robots, /noindex/, p);
      assert.strictEqual(resolved.indexable, false, p);
    }
  });
  check('pricing modal meta: own title, canonical home, noindex', () => {
    const resolved = resolveRouteMeta('/', '?pricing=true');
    assert.strictEqual(resolved.id, 'pricing');
    assert.match(resolved.title, /Keypass/);
    assert.strictEqual(resolved.canonicalUrl, `${SITE_ORIGIN}/`);
    assert.match(resolved.robots, /noindex/);
  });
  check('invite/room/unknown URLs are noindex with generic titles', () => {
    for (const p of ['/invite/some-token', '/room/abc123', '/this-route-does-not-exist']) {
      assert.match(resolveRouteMeta(p).robots, /noindex/, p);
    }
    assert.strictEqual(resolveRouteMeta('/this-route-does-not-exist').id, 'not-found');
  });
  check('indexable set is exactly home + 4 divisions + privacy + terms', () => {
    assert.deepStrictEqual(
      ROUTE_META.filter((e) => e.indexable).map((e) => e.path),
      ['/', '/coplay', '/cowatch', '/coshop', '/costudy', '/privacy', '/terms']
    );
  });

  console.log('Structured data');
  check('JSON-LD parses and contains Organization/WebSite/WebApplication', () => {
    for (const p of ['/', '/coplay', '/cowatch', '/coshop', '/costudy']) {
      const ld = JSON.parse(JSON.stringify(buildJsonLd(resolveRouteMeta(p))));
      const types = ld['@graph'].map((n) => n['@type']);
      assert.deepStrictEqual(types, ['Organization', 'WebSite', 'WebApplication'], p);
    }
    const legal = buildJsonLd(resolveRouteMeta('/privacy'));
    assert.deepStrictEqual(legal['@graph'].map((n) => n['@type']), ['Organization', 'WebSite']);
  });
  check('JSON-LD makes no invented claims (no ratings/reviews/offers)', () => {
    for (const entry of all) {
      const text = JSON.stringify(buildJsonLd(resolveRouteMeta(entry.path)));
      assert.ok(!/aggregateRating|"review"|"offers"|ratingValue|reviewCount/.test(text), entry.id);
    }
  });

  console.log('sitemap.xml / robots.txt');
  const sitemap = fs.readFileSync(path.join(ROOT, 'client/public/sitemap.xml'), 'utf8');
  check('sitemap is well-formed urlset with only indexable canonical URLs', () => {
    assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    assert.match(sitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
    assert.match(sitemap, /<\/urlset>\s*$/);
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    const expected = ROUTE_META.filter((e) => e.indexable).map((e) => `${SITE_ORIGIN}${e.path}`);
    assert.deepStrictEqual(locs, expected);
    // Balanced url tags and valid lastmod/priority shapes.
    assert.strictEqual((sitemap.match(/<url>/g) || []).length, locs.length);
    assert.strictEqual((sitemap.match(/<\/url>/g) || []).length, locs.length);
    for (const m of sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) {
      assert.match(m[1], /^\d{4}-\d{2}-\d{2}$/);
    }
    for (const m of sitemap.matchAll(/<priority>([^<]+)<\/priority>/g)) {
      const value = Number(m[1]);
      assert.ok(value >= 0 && value <= 1, m[1]);
    }
    assert.ok(!/login|signup|dashboard|admin|invite|pricing/.test(sitemap), 'no private URLs in sitemap');
  });
  const robots = fs.readFileSync(path.join(ROOT, 'client/public/robots.txt'), 'utf8');
  check('robots.txt allows public pages, blocks private spaces, lists sitemap', () => {
    assert.match(robots, /^User-agent: \*$/m);
    assert.match(robots, /^Allow: \/$/m);
    for (const disallowed of ['/admin', '/dashboard', '/invite/', '/room/', '/reset-password', '/verify-email']) {
      assert.ok(robots.includes(`Disallow: ${disallowed}`), disallowed);
    }
    assert.ok(robots.includes(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`));
    // Auth pages rely on noindex meta, so they must stay crawlable.
    assert.ok(!/^Disallow: \/login$/m.test(robots));
    assert.ok(!/^Disallow: \/signup$/m.test(robots));
  });

  console.log('client/index.html static tags');
  const indexHtml = fs.readFileSync(path.join(ROOT, 'client/index.html'), 'utf8');
  const home = resolveRouteMeta('/');
  check('static title/description/canonical match home routeMeta', () => {
    const title = indexHtml.match(/<title>([^<]+)<\/title>/)[1].replace(/&amp;/g, '&');
    assert.strictEqual(title, home.title);
    assert.ok(indexHtml.includes(`<meta name="description" content="${home.description}" />`));
    assert.ok(indexHtml.includes(`<link rel="canonical" href="${home.canonicalUrl}" />`));
    assert.ok(indexHtml.includes('<meta name="robots" content="index, follow" />'));
  });
  check('OpenGraph + Twitter card tags present with absolute URLs', () => {
    for (const tag of ['og:type', 'og:site_name', 'og:title', 'og:description', 'og:url', 'og:image']) {
      assert.ok(indexHtml.includes(`property="${tag}"`), tag);
    }
    for (const tag of ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) {
      assert.ok(indexHtml.includes(`name="${tag}"`), tag);
    }
    assert.ok(indexHtml.includes(`content="${home.ogImageUrl}"`));
  });
  check('static JSON-LD parses, matches buildJsonLd(home), no fake claims', () => {
    const raw = indexHtml.match(/<script type="application\/ld\+json" id="cogether-jsonld">([\s\S]*?)<\/script>/)[1];
    const parsed = JSON.parse(raw);
    assert.deepStrictEqual(parsed, buildJsonLd(home));
    assert.ok(!/aggregateRating|ratingValue|reviewCount/.test(raw));
  });
  check('OG image and logo assets exist in client/public', () => {
    assert.ok(fs.existsSync(path.join(ROOT, 'client/public', seo.OG_IMAGE_PATH)));
    assert.ok(fs.existsSync(path.join(ROOT, 'client/public', seo.LOGO_PATH)));
  });
  check('performance hints: font + API preconnect, font display=swap', () => {
    assert.ok(indexHtml.includes('rel="preconnect" href="https://fonts.googleapis.com"'));
    assert.ok(indexHtml.includes('rel="preconnect" href="https://fonts.gstatic.com" crossorigin'));
    assert.ok(indexHtml.includes('rel="preconnect" href="https://api.cogether.tech"'));
    assert.ok(indexHtml.includes('display=swap'));
  });

  console.log(`\nSEO meta tests: ${passed} passed`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
