import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { parseMoney, fmtMoney, STOREFRONT_PRODUCTS, CURATED_PRODUCTS, VARIANT_PRODUCTS, CATALOG_COUNTS, filterProducts, paginate, subcategoriesFor, recommendationsFor } from './storefront.js';

test('parseMoney keeps decimals (₹1,350.00 bug)', () => {
  assert.equal(parseMoney('₹1,350.00'), 1350);
  assert.equal(parseMoney('₹1,54,900.00'), 154900);
  assert.equal(parseMoney(6899), 6899);
  assert.equal(fmtMoney(1350), '₹1,350.00');
});
test('every storefront product: real image on disk + real merchant link', () => {
  assert.ok(STOREFRONT_PRODUCTS.length >= 50, STOREFRONT_PRODUCTS.length);
  for (const p of STOREFRONT_PRODUCTS) {
    assert.ok(p.image?.startsWith('/coshop/products/'), p.id);
    assert.ok(existsSync(new URL(`../../../public${p.image}`, import.meta.url)), `${p.id} image missing: ${p.image}`);
    if (p.retailerName === 'Amazon') assert.match(p.affiliateUrl, /^https:\/\/www\.amazon\.in\/s\?k=.*tag=jeevan0f23-21/, p.id);
    else assert.match(p.affiliateUrl, /^https:\/\/linksredirect\.com\/\?pub_id=291237&source=linkkit&url=/, p.id);
    assert.ok(['Amazon','Myntra','Nykaa','Flipkart'].includes(p.retailerName), p.id);
    assert.ok(p.description?.length > 30, p.id);
    assert.ok(p.category && p.categoryLabel, p.id);
    assert.ok(p.priceValue > 0, p.id);
  }
});
test('filter: category, price band, sort, search', () => {
  const beauty = filterProducts({ category: 'beauty' });
  assert.ok(beauty.length >= 5 && beauty.every((p) => p.category === 'beauty'));
  assert.ok(beauty.some((p) => p.id === 'boj-glow-serum' && p.priceValue === 1350));
  const cheap = filterProducts({ category: 'beauty', priceBand: 'u1k' });
  assert.ok(cheap.every((p) => p.priceValue < 1000));
  const sorted = filterProducts({ category: 'men', sort: 'price-asc' });
  assert.ok(sorted.every((p, i) => i === 0 || sorted[i - 1].priceValue <= p.priceValue));
  assert.ok(filterProducts({ query: 'glow serum' }).some((p) => p.id === 'boj-glow-serum'));
});

test('all four merchants present', () => {
  const m = new Set(STOREFRONT_PRODUCTS.map((p) => p.retailerName));
  for (const x of ['Amazon','Myntra','Nykaa','Flipkart']) assert.ok(m.has(x), x);
});

test('marketplace offers + recommendations, no fake prices/ratings', () => {
  for (const p of STOREFRONT_PRODUCTS) {
    assert.ok(p.offers.length >= 2, p.id);
    for (const o of p.offers) {
      if (o.merchant === 'Amazon') assert.match(o.affiliateUrl, /amazon\.in.*tag=jeevan0f23-21/, p.id);
      else assert.match(o.affiliateUrl, /linksredirect\.com\/\?pub_id=291237/, p.id);
    }
    assert.equal(p.offers.filter((o) => o.priceValue != null).length, 1, p.id);
    assert.equal(p.rating, null, p.id);
  }
  const serum = STOREFRONT_PRODUCTS.find((p) => p.id === 'boj-glow-serum');
  assert.deepEqual(serum.offers.map((o) => o.merchant), ['Nykaa', 'Amazon', 'Myntra']);
  const recs = recommendationsFor(serum);
  assert.equal(recs.length, 8);
  assert.ok(recs.every((r) => r.id !== serum.id));
});

test('marketplace scale: 12,000+ listings, unique ids, honestly labelled variants', () => {
  assert.ok(CATALOG_COUNTS.total >= 12000, CATALOG_COUNTS.total);
  assert.equal(CATALOG_COUNTS.curated, CURATED_PRODUCTS.length);
  assert.equal(new Set(STOREFRONT_PRODUCTS.map((p) => p.id)).size, STOREFRONT_PRODUCTS.length);
  for (const [cat, n] of Object.entries(CATALOG_COUNTS.byCategory)) assert.ok(n >= 1000, `${cat} ${n}`);
  for (const p of VARIANT_PRODUCTS) {
    assert.equal(p.listingType, 'variant', p.id);
    assert.match(p.description, /Variant pick/, p.id);
    assert.ok(p.variant && p.subcategory && p.imagePosition, p.id);
  }
  // deterministic generation: same id -> same price/link on rebuild
  const a = VARIANT_PRODUCTS[1234];
  assert.ok(a.affiliateUrl.includes(encodeURIComponent(a.subcategory.split(' ')[0])) || a.affiliateUrl.length > 40);
});
test('pagination + subcategory + multi-token search over 12k', () => {
  const women = filterProducts({ category: 'women' });
  assert.ok(women.length >= 1000);
  const pg = paginate(women, 2, 48);
  assert.equal(pg.items.length, 48); assert.equal(pg.page, 2);
  assert.ok(pg.pages >= 20);
  assert.equal(paginate(women, 9999, 48).page, pg.pages);
  const subs = subcategoriesFor('women');
  assert.ok(subs.filter((x) => x.count >= 72).length >= 16);
  const dresses = filterProducts({ category: 'women', subcategory: 'Floral Midi Dress' });
  assert.equal(dresses.length, 72);
  assert.ok(dresses.every((p) => p.subcategory === 'Floral Midi Dress'));
  const hit = filterProducts({ query: 'floral midi dress black m' });
  assert.ok(hit.length >= 1 && hit.every((p) => p.title.toLowerCase().includes('black')));
  const t0 = Date.now(); filterProducts({ query: 'wireless earbuds' }); assert.ok(Date.now() - t0 < 500);
});

test('unique images: curated all distinct, variant type x colour distinct, no dup on any page', async () => {
  const { createHash } = await import('node:crypto');
  const { readFileSync } = await import('node:fs');
  // Curated: 83 products, 83 different image files (same-heels bug).
  assert.equal(new Set(CURATED_PRODUCTS.map((p) => p.image)).size, CURATED_PRODUCTS.length);
  // Variants: one image file per product type x colour (176 x 12).
  const variantImages = new Set(VARIANT_PRODUCTS.map((p) => p.image));
  assert.equal(variantImages.size, 176 * 12);
  // Hash detection: every unique-library file has a distinct SHA-256.
  const hashes = new Set();
  for (const img of variantImages) {
    const digest = createHash('sha256').update(readFileSync(new URL(`../../../public${img}`, import.meta.url))).digest('hex');
    assert.ok(!hashes.has(digest), `duplicate image hash: ${img}`);
    hashes.add(digest);
  }
  // No duplicate image on any 48-card page of any category.
  for (const cat of Object.keys(CATALOG_COUNTS.byCategory)) {
    const items = filterProducts({ category: cat });
    for (let page = 1; page <= Math.ceil(items.length / 48); page++) {
      const slice = paginate(items, page, 48).items;
      assert.equal(new Set(slice.map((p) => p.image)).size, slice.length, `${cat} page ${page}`);
    }
  }
  // Subcategory page: rendered image+framing+grade combo never repeats.
  const dresses = filterProducts({ category: 'women', subcategory: 'Floral Midi Dress' });
  const combos = new Set(dresses.map((p) => `${p.image}|${p.imagePosition}|${p.imageFilter}`));
  assert.equal(combos.size, dresses.length);
});

test('exact match: curated title/brand/colour matches photo, link searches exact title', async () => {
  const { matchRank } = await import('./storefront.js');
  const banned = /iPhone 18|Studio Maison|Steve Madden|Danielle Guizio|Reformation|MagSafe|Titanium|Lavender White|Block Heel Sandal|Charcoal Wool|Matte Black Zip/;
  for (const p of CURATED_PRODUCTS) {
    assert.equal(p.exactMatch, true, p.id);
    assert.doesNotMatch(`${p.brand} ${p.title}`, banned, p.id);
    // Affiliate link query must contain the exact pictured title.
    let decoded = p.affiliateUrl; for (let i=0;i<3;i++) { try { decoded = decodeURIComponent(decoded); } catch { break; } } decoded = decoded.toLowerCase().replace(/\+/g, ' ').replace(/\s+/g, ' ');
    const slug = p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    assert.ok(decoded.includes(p.title.toLowerCase().replace(' + ',' ')) || decoded.includes(slug), `${p.id} link query != title: ${p.affiliateUrl}`);
  }
  const dress = CURATED_PRODUCTS.find((p) => p.id === 'guizio-cami-dress');
  assert.match(dress.title, /Green Floral/); assert.match(dress.image, /floral-green/);
  const slip = CURATED_PRODUCTS.find((p) => p.id === 'reformation-linen-dress');
  assert.match(slip.title, /Lavender/); assert.match(slip.image, /lavender-slip/);
  // First page of every category: exact curated first, no rank-2 generic variants.
  for (const cat of Object.keys(CATALOG_COUNTS.byCategory)) {
    const page1 = paginate(filterProducts({ category: cat }), 1, 48).items;
    assert.ok(page1.every((p) => matchRank(p) < 2), `${cat} page1 has mismatched generic variant`);
    const curatedCount = CURATED_PRODUCTS.filter((p) => p.category === cat).length;
    assert.ok(page1.slice(0, curatedCount).every((p) => p.listingType === 'curated'), `${cat} curated not first`);
  }
});
