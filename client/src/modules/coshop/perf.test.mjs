// CoShop performance + honesty regression guards (Sprint 4).
// Sprint 3 Playwright measured /coshop at 41.1s while other pages took
// 1-3s: three.js + PDP/cart/room/modals were statically imported into the
// hub chunk, the initial room GLB was 9.8 MB uncompressed, and the
// showroom then idle-prefetched (download + GLB-parse) every other room.
// These guards fail if any of that regresses.
// Run: node --test client/src/modules/coshop/perf.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => readFileSync(path.join(here, rel), 'utf8');

test('hub code-splits showroom/PDP/cart/room/modals (no static three.js path)', () => {
  const hub = read('CoShopHub.jsx');
  for (const mod of [
    'CoShopCircularShowroom', 'ProductDetailPage', 'FullCartPage',
    'CoShopRoom', 'ProductDetailModal', 'AIShoppingAssistantModal',
    'SharedCartDrawer', 'FilterSidebar'
  ]) {
    assert.ok(
      !new RegExp(`^import .*${mod}.*from`, 'm').test(hub),
      `${mod} must not be statically imported by CoShopHub`
    );
    assert.ok(hub.includes(`import('./components/${mod}.jsx')`), `${mod} lazy import present`);
  }
  assert.ok(!/from 'three'/.test(hub), 'hub must not import three directly');
});

test('showroom does not idle-prefetch every room', () => {
  const showroom = read('components/CoShopCircularShowroom.jsx');
  assert.ok(!showroom.includes('prefetchNext'), 'no staggered all-rooms prefetch loop');
  assert.ok(showroom.includes('prefetchRoom'), 'intent (hover/focus) prefetch only');
});

test('room GLBs stay meshopt-compressed within budget', () => {
  const roomsDir = path.join(here, '../../../public/coshop/rooms');
  const glbs = readdirSync(roomsDir).filter((f) => f.endsWith('.glb'));
  assert.ok(glbs.length >= 7, 'all showroom rooms present');
  let total = 0;
  for (const f of glbs) {
    const size = statSync(path.join(roomsDir, f)).size;
    total += size;
    assert.ok(size < 3_000_000, `${f} is ${(size / 1e6).toFixed(2)} MB, budget <3 MB`);
    const head = readFileSync(path.join(roomsDir, f)).subarray(0, 200_000).toString('latin1');
    assert.ok(head.includes('EXT_meshopt_compression'), `${f} must be meshopt-compressed`);
  }
  assert.ok(total < 8_000_000, `rooms total ${(total / 1e6).toFixed(2)} MB, budget <8 MB (was 22 MB)`);
});

test('no fabricated ratings/reviews/partner claims in CoShop UI', () => {
  const files = ['CoShopHub.jsx', ...readdirSync(path.join(here, 'components'))
    .filter((f) => f.endsWith('.jsx')).map((f) => `components/${f}`)];
  for (const rel of files) {
    const src = read(rel);
    for (const banned of ['verified reviews', 'verified deals', 'LOWEST PRICE FOUND',
      'Live Price Tracking', 'MINIMUM RATING', 'shop-rating-val', 'coshop-hero-rating']) {
      assert.ok(!src.includes(banned), `${rel} must not contain "${banned}"`);
    }
  }
});
