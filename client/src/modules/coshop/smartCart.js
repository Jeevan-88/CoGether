/**
 * CoShop Smart Cart — honest split-cart + coupon analyser.
 * No live price feed exists, so every number here is an INDICATIVE
 * scenario built from catalog ranges, labelled as such in UI.
 * Coupons are only ones the user pastes themselves — none invented.
 */
import { amazonLink } from './affiliate.js';

export const MERCHANTS = [
  { id: 'amazon', name: 'Amazon', color: '#f59e0b', strengths: ['home','fitness','baby-toddler','sporting','food-drinks','toys-games','pet-supplies','beauty','men','women'],
    searchUrl: (q) => amazonLink(q) },
  { id: 'myntra', name: 'Myntra', color: '#ec4899', strengths: ['women','men','beauty','sporting'],
    searchUrl: (q) => `https://www.myntra.com/${encodeURIComponent(q.toLowerCase().replace(/\s+/g, '-'))}` },
  { id: 'nykaa', name: 'Nykaa', color: '#be185d', strengths: ['beauty','women'],
    searchUrl: (q) => `https://www.nykaa.com/search/result/?q=${encodeURIComponent(q)}` },
  { id: 'flipkart', name: 'Flipkart', color: '#2563eb', strengths: ['home','men','women','fitness','sporting','toys-games'],
    searchUrl: (q) => `https://www.flipkart.com/search?q=${encodeURIComponent(q)}` },
  { id: 'ajio', name: 'AJIO', color: '#111827', strengths: ['women','men'],
    searchUrl: (q) => `https://www.ajio.com/search/?text=${encodeURIComponent(q)}` },
];
export const merchantById = (id) => MERCHANTS.find((m) => m.id === id) || MERCHANTS[0];

/** Specialist merchant for a category (first strength match, beauty→Nykaa, fashion→Myntra). */
export function bestMerchantFor(product) {
  const cat = product?.category || 'home';
  if (cat === 'beauty') return merchantById('nykaa');
  if (cat === 'women' || cat === 'men') return merchantById('myntra');
  return MERCHANTS.find((m) => m.strengths.includes(cat)) || MERCHANTS[0];
}
const rangeOf = (p) => ({
  min: Number(p?.price?.indicativeMin ?? p?.indicativeMin ?? p?.price ?? 0) || 0,
  max: Number(p?.price?.indicativeMax ?? p?.indicativeMax ?? p?.price ?? 0) || 0,
});

/**
 * Split cart by specialist merchant.
 * Scenario: specialist ≈ low end of indicative range, single-store ≈ mid.
 * Returns groups + indicative totals + estimated saving (labelled estimate).
 */
export function analyseSplitCart(items = []) {
  const groups = new Map();
  let singleStore = 0, splitTotal = 0;
  for (const item of items) {
    const qty = Math.max(1, item.quantity || 1);
    const { min, max } = rangeOf(item);
    const mid = max > min ? (min + max) / 2 : min;
    singleStore += mid * qty;
    splitTotal += min * qty;
    const m = bestMerchantFor(item);
    if (!groups.has(m.id)) groups.set(m.id, { merchant: m, items: [], indicativeTotal: 0 });
    const g = groups.get(m.id);
    g.items.push({ ...item, quantity: qty, indicativeUnit: min });
    g.indicativeTotal += min * qty;
  }
  return {
    groups: [...groups.values()],
    singleStoreIndicative: Math.round(singleStore),
    splitIndicative: Math.round(splitTotal),
    estimatedSaving: Math.max(0, Math.round(singleStore - splitTotal)),
    note: 'Indicative scenario from catalog ranges — live price/coupon confirmed only on merchant site.',
  };
}

/** Apply user-pasted coupons: {merchantId, code, percent?, flat?, cap?, minSpend?} */
export function analyseCoupons(groups = [], coupons = []) {
  return groups.map((g) => {
    const total = g.indicativeTotal;
    let best = null;
    for (const c of coupons.filter((x) => x.merchantId === g.merchant.id && x.code?.trim())) {
      if (c.minSpend && total < c.minSpend) continue;
      let off = c.flat ? Number(c.flat) : Math.round(total * (Number(c.percent) || 0) / 100);
      if (c.cap) off = Math.min(off, Number(c.cap));
      off = Math.min(off, total);
      if (off > 0 && (!best || off > best.off)) best = { code: c.code.trim(), off };
    }
    return { ...g, coupon: best, payableIndicative: total - (best?.off || 0) };
  });
}
export const payableTotal = (groups = []) =>
  groups.reduce((s, g) => s + (g.payableIndicative ?? g.indicativeTotal), 0);

/** Price tracking (user-observed prices only — no fake live feed). */
export function trackStatus(entry) {
  const hist = entry?.history || [];
  const latest = hist.length ? hist[hist.length - 1].price : null;
  const lowest = hist.length ? Math.min(...hist.map((h) => h.price)) : null;
  return { latest, lowest, hitTarget: latest != null && entry.target > 0 && latest <= entry.target,
    changePct: hist.length > 1 && hist[0].price ? Math.round((latest - hist[0].price) / hist[0].price * 100) : 0 };
}
export const rewardsFor = (points = 0) => ({
  points, tier: points >= 1000 ? 'Gold' : points >= 300 ? 'Silver' : 'Starter',
  nextAt: points >= 1000 ? null : points >= 300 ? 1000 : 300,
});
export const fmtINR = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
