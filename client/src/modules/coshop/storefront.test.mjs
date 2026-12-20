import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { parseMoney, fmtMoney, STOREFRONT_PRODUCTS, filterProducts, recommendationsFor } from './storefront.js';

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
