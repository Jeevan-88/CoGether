/**
 * CoShop storefront data layer (pure, testable).
 * Source of truth: coshopRoomCatalog compartments — every product has a
 * real local HD image (verified on disk) and a real merchant link.
 * No invented ratings: `rating` stays null unless source data provides it.
 */
import { SHOWROOM_CATEGORIES } from './coshopRoomCatalog.js';

/** "₹1,350.00" -> 1350. Keeps the decimal point (regression: was 135000). */
export const parseMoney = (v) => {
  if (typeof v === 'number') return v;
  const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

export const fmtMoney = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const STOREFRONT_PRODUCTS = [...new Map(
  SHOWROOM_CATEGORIES.flatMap((cat) =>
    cat.compartments.flatMap((comp) =>
      [comp.product, ...(comp.suggestions || [])].map((p) => [p.id, {
        ...p,
        category: cat.id,
        categoryLabel: cat.label,
        compartment: comp.label,
        priceValue: parseMoney(p.price),
        thumbnail: p.image,
        rating: p.rating ?? null,
        retailerName: (p.retailerName || 'Amazon India').split(' / ')[0],
      }])
    )
  )
).values()];

export function filterProducts({ query = '', category = 'beauty', store = 'all', priceBand = 'all', sort = 'relevance' } = {}) {
  const q = query.trim().toLowerCase();
  let items = STOREFRONT_PRODUCTS.filter((p) =>
    q ? `${p.title} ${p.brand} ${p.categoryLabel}`.toLowerCase().includes(q)
      : p.category === category);
  if (store !== 'all') items = items.filter((p) => p.retailerName === store);
  if (priceBand === 'u1k') items = items.filter((p) => p.priceValue < 1000);
  if (priceBand === '1-5k') items = items.filter((p) => p.priceValue >= 1000 && p.priceValue <= 5000);
  if (priceBand === '5k+') items = items.filter((p) => p.priceValue > 5000);
  if (sort === 'price-asc') items = [...items].sort((a, b) => a.priceValue - b.priceValue);
  if (sort === 'price-desc') items = [...items].sort((a, b) => b.priceValue - a.priceValue);
  return items;
}
