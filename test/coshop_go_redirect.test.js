/**
 * CoShop GET /go/<slug> affiliate redirect (simulation: no DB/Redis).
 *
 * Covers: unknown slug 404, malformed slug 400, honest not-active 503
 * with disclosure + plain untagged merchant URL (no redirect, no fake
 * tag) while AMAZON_ASSOCIATE_TAG is unset/placeholder, active 302 with
 * exactly the configured tag, ?format=json status for the UI panel,
 * rate limiting, adapter fake-tag removal, and server/client catalog +
 * disclosure parity.
 *
 * Run: node test/coshop_go_redirect.test.js
 */
process.env.NODE_ENV = process.env.NODE_ENV || 'development';

const assert = require('assert');
const { createCoshopGoRouter } = require('../server/routes/coshop');
const {
  CATALOG, AFFILIATE_DISCLOSURE, getAffiliateTag, resolveGoLink
} = require('../server/services/coshop/goRedirect');

let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log(`  PASS ${name}`); }
  catch (err) { failed++; console.log(`  FAIL ${name}: ${err.message}`); }
}

// Direct router invocation (express lives in server/node_modules; this
// mirrors test/cowatch_extension_sync.test.js). Returns a fetch-like
// { status, headers.get, json() }.
function makeGet(deps) {
  const router = createCoshopGoRouter(deps);
  return (url) => new Promise((resolve) => {
    const u = new URL(url, 'http://test');
    const req = {
      method: 'GET', url: u.pathname.replace(/^\/go/, '') || '/',
      path: u.pathname, query: Object.fromEntries(u.searchParams),
      headers: {}, cookies: {}, ip: '127.0.0.1', get: () => undefined
    };
    let status = 200; const headers = {};
    const res = {
      status(code) { status = code; return res; },
      setHeader(k, v) { headers[k.toLowerCase()] = v; return res; },
      redirect(code, loc) {
        headers.location = loc;
        resolve({ status: code, headers: { get: (k) => headers[k.toLowerCase()] ?? null },
                  json: async () => ({}) });
      },
      json(data) {
        resolve({ status, headers: { get: (k) => headers[k.toLowerCase()] ?? null },
                  json: async () => data });
      }
    };
    router(req, res, () => resolve({ status: 404,
      headers: { get: () => null }, json: async () => ({ error: 'NO_ROUTE' }) }));
  });
}
const allowAll = async () => ({ allowed: true });

(async () => {
  console.log('CoShop /go redirect suite');

  await check('server catalog snapshot parity with client catalog', async () => {
    const client = await import('../client/src/modules/coshop/catalog.js');
    const affiliate = await import('../client/src/modules/coshop/affiliate.js');
    assert.strictEqual(CATALOG.length, client.CATALOG_PRODUCTS.length);
    const serverBySlug = new Map(CATALOG.map((p) => [p.slug, p]));
    for (const p of client.CATALOG_PRODUCTS) {
      const s = serverBySlug.get(p.slug);
      assert.ok(s, `${p.slug} missing server-side`);
      assert.strictEqual(s.title, p.title, p.slug);
      assert.strictEqual(s.searchQuery, p.merchant.searchQuery, p.slug);
      assert.strictEqual(s.merchant, p.merchant.name, p.slug);
      assert.strictEqual(p.affiliate.tag, 'jeevan0f23-21', `${p.slug} tag`);
    }
    assert.strictEqual(AFFILIATE_DISCLOSURE, affiliate.AFFILIATE_DISCLOSURE);
    assert.strictEqual(affiliate.AFFILIATE_CONFIG.amazonAssociateTag, 'jeevan0f23-21');
  });

  await check('tag config: default approved, empty/placeholder/invalid disables', () => {
    assert.strictEqual(getAffiliateTag({}), 'jeevan0f23-21');
    assert.strictEqual(getAffiliateTag({ AMAZON_ASSOCIATE_TAG: '' }), null);
    assert.strictEqual(getAffiliateTag({ AMAZON_ASSOCIATE_TAG: 'TODO' }), null);
    assert.strictEqual(getAffiliateTag({ AMAZON_ASSOCIATE_TAG: 'yourtag-21' }), null);
    assert.strictEqual(getAffiliateTag({ AMAZON_ASSOCIATE_TAG: 'bad tag&x=1' }), null);
    assert.strictEqual(getAffiliateTag({ AMAZON_ASSOCIATE_TAG: ' approved-21 ' }), 'approved-21');
  });

  await check('resolveGoLink unit states', () => {
    assert.strictEqual(resolveGoLink('yoga-mat-6mm', {}).status, 'ready');
    assert.match(resolveGoLink('yoga-mat-6mm', {}).affiliateUrl, /tag=jeevan0f23-21/);
    assert.strictEqual(resolveGoLink('yoga-mat-6mm', { AMAZON_ASSOCIATE_TAG: '' }).status, 'not-active');
    assert.strictEqual(resolveGoLink('nope-not-real', {}).status, 'not-found');
    assert.strictEqual(resolveGoLink('../etc', {}).status, 'invalid-slug');
    assert.strictEqual(resolveGoLink('UPPER', {}).status, 'invalid-slug');
    const ready = resolveGoLink('yoga-mat-6mm', { AMAZON_ASSOCIATE_TAG: 'approved-21' });
    assert.strictEqual(ready.status, 'ready');
    assert.match(ready.affiliateUrl, /^https:\/\/www\.amazon\.in\/s\?k=yoga%20mat%206mm%20anti%20skid&tag=approved-21&linkCode=ll1$/);
  });

  await (async () => { const get = makeGet({ env: { AMAZON_ASSOCIATE_TAG: '' }, consumeRateLimit: allowAll }); const base = '';
    await check('not-active: 503 JSON, disclosure, plain untagged URL, no redirect', async () => {
      const res = await get(`${base}/go/yoga-mat-6mm?p=catalog`);
      assert.strictEqual(res.status, 503);
      assert.strictEqual(res.headers.get('location'), null);
      const body = await res.json();
      assert.strictEqual(body.error, 'AFFILIATE_NOT_ACTIVE');
      assert.strictEqual(body.status, 'not-active');
      assert.match(body.disclosure, /Affiliate disclosure/);
      assert.match(body.message, /not active/i);
      assert.match(body.plainMerchantUrl, /^https:\/\/www\.amazon\.in\/s\?k=/);
      assert.ok(!body.plainMerchantUrl.includes('tag='), 'plain link must be untagged');
      assert.ok(!JSON.stringify(body).includes('cogether-21'));
    });
    await check('unknown slug: 404 with disclosure', async () => {
      const res = await get(`${base}/go/does-not-exist`);
      assert.strictEqual(res.status, 404);
      const body = await res.json();
      assert.strictEqual(body.error, 'PRODUCT_NOT_FOUND');
      assert.match(body.disclosure, /disclosure/i);
    });
    await check('malformed slug: 400', async () => {
      const res = await get(`${base}/go/Bad_Slug!`);
      assert.strictEqual(res.status, 400);
      assert.strictEqual((await res.json()).error, 'INVALID_SLUG');
      const empty = await get(`${base}/go/`);
      assert.strictEqual(empty.status, 400);
    });
    await check('format=json reports not-active without redirect', async () => {
      const res = await get(`${base}/go/yoga-mat-6mm?format=json`);
      assert.strictEqual(res.status, 503);
      assert.strictEqual((await res.json()).status, 'not-active');
    });
  })();

  await (async () => { const get = makeGet(
    { env: { AMAZON_ASSOCIATE_TAG: 'approved-21' }, consumeRateLimit: allowAll }); const base = '';
      await check('active: 302 to merchant with exactly the configured tag', async () => {
        const res = await get(`${base}/go/yoga-mat-6mm?p=catalog`);
        assert.strictEqual(res.status, 302);
        const loc = res.headers.get('location');
        assert.match(loc, /^https:\/\/www\.amazon\.in\/s\?k=yoga%20mat%206mm%20anti%20skid&tag=approved-21&linkCode=ll1$/);
        assert.strictEqual(res.headers.get('cache-control'), 'no-store');
        assert.match(res.headers.get('x-robots-tag'), /noindex/);
      });
      await check('active format=json: ready, tag never echoed', async () => {
        const res = await get(`${base}/go/yoga-mat-6mm?format=json`);
        assert.strictEqual(res.status, 200);
        const body = await res.json();
        assert.strictEqual(body.status, 'ready');
        assert.strictEqual(body.goPath, '/go/yoga-mat-6mm');
        assert.ok(!JSON.stringify(body).includes('approved-21'));
        assert.match(body.disclosure, /disclosure/i);
      });
      await check('active but unknown slug still 404 (no open redirect)', async () => {
        const res = await get(`${base}/go/https-evil-example`);
        assert.strictEqual(res.status, 404);
        assert.strictEqual(res.headers.get('location'), null);
      });
  })();

  await (async () => { const get = makeGet(
    { env: {}, consumeRateLimit: async () => ({ allowed: false }) }); const base = '';
      await check('rate limited: 429', async () => {
        const res = await get(`${base}/go/yoga-mat-6mm`);
        assert.strictEqual(res.status, 429);
        assert.strictEqual((await res.json()).error, 'RATE_LIMITED');
      });
  })();

  await check('retailer adapters: Amazon approved tag, others unset', () => {
    const saved = { ...process.env };
    delete process.env.AMAZON_ASSOCIATE_TAG; // default approved tag applies
    delete process.env.FLIPKART_AFFILIATE_ID;
    delete process.env.MYNTRA_AFFILIATE_CODE;
    delete process.env.AJIO_AFFILIATE_TAG;
    try {
      const Amazon = require('../server/coshop/adapters/AmazonAdapter');
      const Flipkart = require('../server/coshop/adapters/FlipkartAdapter');
      const Myntra = require('../server/coshop/adapters/MyntraAdapter');
      const Ajio = require('../server/coshop/adapters/AjioAdapter');
      assert.strictEqual(new Amazon().associateTag, 'jeevan0f23-21');
      assert.strictEqual(new Flipkart().affiliateId, null);
      assert.strictEqual(new Myntra().affiliateCode, null);
      assert.strictEqual(new Ajio().affiliateTag, null);
      const url = new Amazon().generateAffiliateUrl({ retailerProductId: 'B000000000' });
      assert.ok(url.includes('tag=jeevan0f23-21'), `tagged: ${url}`);
    } finally {
      process.env = saved;
    }
  });


  await check('rate limited: 429 still carries disclosure + no-store', async () => {
    const get = makeGet({ env: {}, consumeRateLimit: async () => ({ allowed: false }) });
    const res = await get('/go/yoga-mat-6mm');
    assert.strictEqual(res.status, 429);
    assert.match((await res.json()).disclosure, /Affiliate disclosure/);
    assert.strictEqual(res.headers.get('cache-control'), 'no-store');
    assert.strictEqual(res.headers.get('location'), null);
  });

  await check('client affiliate: only allowlisted https merchants are wrapped/tagged', async () => {
    const a = await import('../client/src/modules/coshop/affiliate.js');
    // Legit paths unchanged: Amazon direct+tagged, others Cuelinks 291237.
    assert.match(a.merchantAffiliateLink('Amazon', 'yoga mat'), /^https:\/\/www\.amazon\.in\/s\?k=yoga\+mat&tag=jeevan0f23-21&linkCode=ll1$/);
    assert.match(a.merchantAffiliateLink('myntra', 'dress'), /^https:\/\/linksredirect\.com\/\?pub_id=291237&/);
    assert.match(a.outboundHref({ title: 'Serum', merchant: 'Nykaa' }), /linksredirect\.com.*nykaa\.com/);
    // Open-redirect / scheme abuse is refused, never wrapped or passed raw.
    for (const evil of ['javascript:alert(1)', 'data:text/html,x', 'http://www.myntra.com/x',
        'https://evil.example/phish', 'https://www.myntra.com.evil.example/x',
        'https://user:pass@www.myntra.com/x', '//evil.example/x']) {
      assert.strictEqual(a.cuelinksLink(evil), null, evil);
      assert.ok(!a.outboundHref({ title: 'Shoes', url: evil }).includes('evil'), evil);
      assert.ok(!a.outboundHref({ title: 'Shoes', url: evil }).startsWith('javascript:'), evil);
    }
    // Foreign Cuelinks pub_id (hijack) is re-wrapped under 291237, not passed through.
    const hijack = 'https://linksredirect.com/?pub_id=999999&url=' + encodeURIComponent('https://www.myntra.com/dress');
    const fixed = a.outboundHref({ title: 'Dress', affiliateUrl: hijack });
    assert.match(fixed, /pub_id=291237/);
    assert.ok(!fixed.includes('999999'));
    const lookalike = 'https://linksredirect.com.evil.example/?pub_id=291237&url=https://www.myntra.com/dress';
    assert.ok(!a.outboundHref({ title: 'Dress', affiliateUrl: lookalike }).includes('evil'));
    // Amazon: http upgraded, credentials stripped, foreign tag replaced.
    const amz = a.withAmazonTag('http://user:pass@www.amazon.in/dp/B012345678?tag=someoneelse-21');
    assert.match(amz, /^https:\/\/www\.amazon\.in\/dp\/B012345678\?tag=jeevan0f23-21&linkCode=ll1$/);
    // ASIN injection falls back to search; real ASIN still works.
    assert.match(a.amazonLink('shoes', 'B012345678'), /\/dp\/B012345678\?tag=/);
    assert.ok(!a.amazonLink('shoes', '../../evil?tag=x-21').includes('evil'));
    // Unknown merchant: no silent Amazon link under another name.
    assert.strictEqual(a.merchantAffiliateLink('Meesho', 'kurti'), null);
    assert.strictEqual(a.merchantAffiliateLink('', 'kurti'), null);
    // Placement/subid sanitised; slug never ends in a hyphen.
    assert.strictEqual(a.goLink('yoga-mat', 'x'.repeat(200)), '/go/yoga-mat?p=catalog');
    assert.ok(!a.slugify('a'.repeat(79) + ' b').endsWith('-'));
  });

  console.log(`\nCoShop /go: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
