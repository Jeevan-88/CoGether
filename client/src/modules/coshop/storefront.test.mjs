import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { parseMoney, fmtMoney, STOREFRONT_PRODUCTS, filterProducts } from './storefront.js';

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
    assert.match(p.affiliateUrl, /^https:\/\/(www\.)?amazon\.in\//, p.id);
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
