// CoShop catalog schema + honesty tests.
// Run: node --test client/src/modules/coshop/catalog.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOG_CATEGORIES,
  CATALOG_PRODUCTS,
  getCatalogProduct,
  searchCatalogProducts,
  resolveGoLink,
  validateCatalog,
  formatIndicativePrice
} from './catalog.js';
import { AFFILIATE_CONFIG } from './affiliate.js';
import { curatedCategoryData } from './curatedData.js';

test('catalog schema is valid and covers every category', () => {
  assert.deepEqual(validateCatalog(), []);
  assert.ok(CATALOG_PRODUCTS.length >= 30, 'curated starter set');
  for (const cat of CATALOG_CATEGORIES) {
    assert.ok(
      CATALOG_PRODUCTS.some((p) => p.category === cat.id),
      `${cat.id} has entries`
    );
  }
  const slugs = CATALOG_PRODUCTS.map((p) => p.slug);
  assert.equal(new Set(slugs).size, slugs.length, 'slugs unique');
});

test('no invented affiliate tags: config and entries are unset', () => {
  assert.equal(AFFILIATE_CONFIG.amazonAssociateTag, null);
  assert.equal(AFFILIATE_CONFIG.cuelinksPublisherId, 291237);
  assert.equal(AFFILIATE_CONFIG.earnkaroId, 5871621);
  assert.equal(AFFILIATE_CONFIG.admitadPublisherId, 'PID2628886');
  assert.equal(AFFILIATE_CONFIG.goRedirectReady, false);
  for (const p of CATALOG_PRODUCTS) {
    assert.equal(p.affiliate.tag, null, `${p.slug} tag must stay null until approved`);
    assert.equal(p.affiliate.status, 'TODO-config');
    assert.equal(p.disclosureRequired, true);
    assert.equal(p.price.isLive, false, `${p.slug} price must not claim to be live`);
    for (const banned of ['rating', 'reviews', 'reviewCount', 'discount', 'originalPrice']) {
      assert.ok(!(banned in p), `${p.slug} must not carry fabricated ${banned}`);
    }
  }
});

test('validator rejects invented tags and fabricated fields', () => {
  const fake = [{
    ...CATALOG_PRODUCTS[0],
    affiliate: { network: 'amazon-associates-india', tag: 'invented-21', status: 'active' },
    rating: 4.9
  }];
  const errors = validateCatalog(fake);
  assert.ok(errors.some((e) => /affiliate\.tag/.test(e)), errors.join('; '));
  assert.ok(errors.some((e) => /rating/.test(e)), errors.join('; '));
});

test('/go/<slug> fails honestly while no tag is configured', () => {
  const resolved = resolveGoLink('yoga-mat-6mm');
  assert.equal(resolved.status, 'not-active');
  assert.equal(resolved.href, null);
  assert.match(resolved.message, /Continue to Amazon India/);
  assert.match(resolved.disclosure, /commission/i);
  // Plain merchant link is untagged.
  assert.match(resolved.plainMerchantUrl, /^https:\/\/www\.amazon\.in\/s\?k=/);
  assert.ok(!resolved.plainMerchantUrl.includes('tag='));
});

test('/go/<slug> unknown slug and future approved-tag behaviour', () => {
  assert.equal(resolveGoLink('does-not-exist').status, 'not-found');
  assert.equal(resolveGoLink('does-not-exist').href, null);
  const ready = resolveGoLink('yoga-mat-6mm', { amazonAssociateTag: 'approved-21' });
  assert.equal(ready.status, 'ready');
  assert.match(ready.href, /tag=approved-21/);
});

test('search/filter by typing over the catalog', () => {
  assert.ok(searchCatalogProducts('yoga').some((p) => p.slug === 'yoga-mat-6mm'));
  assert.ok(searchCatalogProducts('yoga mat').every((p) => p.slug === 'yoga-mat-6mm'));
  assert.ok(searchCatalogProducts('sunscreen').some((p) => p.category === 'beauty'));
  assert.deepEqual(searchCatalogProducts('zzzz-nothing'), []);
  const fitness = searchCatalogProducts('', { category: 'fitness' });
  assert.ok(fitness.length >= 3 && fitness.every((p) => p.category === 'fitness'));
  const filtered = searchCatalogProducts('protein', { category: 'beauty' });
  assert.deepEqual(filtered, []);
});

test('curated view derives from catalog with no fake ratings/prices', () => {
  for (const cat of Object.values(curatedCategoryData)) {
    for (const prod of cat.products) {
      assert.ok(getCatalogProduct(prod.slug), `${prod.slug} resolves in catalog`);
      assert.ok(!('rating' in prod) && !('reviews' in prod));
      assert.match(prod.price, /indicative/);
    }
  }
  assert.match(formatIndicativePrice(getCatalogProduct('yoga-mat-6mm')), /₹499–₹1,499 indicative/);
});
