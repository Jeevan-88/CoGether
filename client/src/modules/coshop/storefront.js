/**
 * CoShop storefront data layer (pure, testable).
 * Real catalog: HD product photos on disk, description + category on every
 * product, merchant assigned per category (Nykaa beauty, Myntra fashion,
 * Flipkart electronics, Amazon everything else), every outbound link a
 * Cuelinks affiliate deep link (publisher 291237). No 3D dummy models.
 * No invented ratings: `rating` stays null unless source data provides it.
 * Prices are catalog/indicative until affiliate product APIs are connected.
 */
import { SHOWROOM_CATEGORIES } from './coshopRoomCatalog.js';
import { merchantAffiliateLink } from './affiliate.js';

export const parseMoney = (v) => {
  if (typeof v === 'number') return v;
  const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
export const fmtMoney = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const MERCHANT_BY_CATEGORY = {
  beauty: 'Nykaa', women: 'Myntra', men: 'Myntra', electronics: 'Flipkart',
  fitness: 'Amazon', sporting: 'Myntra', 'food-drinks': 'Amazon',
  home: 'Amazon', 'pet-supplies': 'Amazon', 'baby-toddler': 'Amazon',
  'toys-games': 'Amazon',
};
const DESC = {
  beauty: 'Skincare & beauty pick — check ingredients, shade and live price on Nykaa before you buy.',
  women: 'Women\'s fashion pick — check size chart, colour and live price on Myntra before you buy.',
  men: 'Men\'s fashion pick — check size chart, fit and live price on Myntra before you buy.',
  electronics: 'Electronics pick — check specs, warranty and live price on Flipkart before you buy.',
  fitness: 'Fitness pick — check size/weight, warranty and live price on Amazon before you buy.',
  sporting: 'Sporting pick — check size, grip and live price on Myntra before you buy.',
  'food-drinks': 'Kitchen & food pick — check quantity, expiry and live price on Amazon before you buy.',
  home: 'Home pick — check dimensions, material and live price on Amazon before you buy.',
  'pet-supplies': 'Pet pick — check size, breed fit and live price on Amazon before you buy.',
  'baby-toddler': 'Baby & toddler pick — check age, size and live price on Amazon before you buy.',
  'toys-games': 'Toys & games pick — check age group and live price on Amazon before you buy.',
};

export const STOREFRONT_PRODUCTS = [...new Map(
  SHOWROOM_CATEGORIES.flatMap((cat) =>
    cat.compartments.flatMap((comp) =>
      [comp.product, ...(comp.suggestions || [])].map((p) => {
        const merchant = MERCHANT_BY_CATEGORY[cat.id] || 'Amazon';
        const query = `${p.brand || ''} ${p.title}`.trim();
        return [p.id, {
          ...p,
          category: cat.id,
          categoryLabel: cat.label,
          compartment: comp.label,
          description: p.description || `${p.title} by ${p.brand}. ${DESC[cat.id] || DESC.home}`,
          priceValue: parseMoney(p.price),
          thumbnail: p.image,
          rating: p.rating ?? null,
          retailerName: merchant,
          merchant,
          affiliateUrl: merchantAffiliateLink(merchant, query, `coshop-${cat.id}`),
        }];
      })
    )
  )
).values()];

export function filterProducts({ query = '', category = 'beauty', store = 'all', priceBand = 'all', sort = 'relevance' } = {}) {
  const q = query.trim().toLowerCase();
  let items = STOREFRONT_PRODUCTS.filter((p) =>
    q ? `${p.title} ${p.brand} ${p.categoryLabel} ${p.description}`.toLowerCase().includes(q)
      : p.category === category);
  if (store !== 'all') items = items.filter((p) => p.retailerName === store);
  if (priceBand === 'u1k') items = items.filter((p) => p.priceValue < 1000);
  if (priceBand === '1-5k') items = items.filter((p) => p.priceValue >= 1000 && p.priceValue <= 5000);
  if (priceBand === '5k+') items = items.filter((p) => p.priceValue > 5000);
  if (sort === 'price-asc') items = [...items].sort((a, b) => a.priceValue - b.priceValue);
  if (sort === 'price-desc') items = [...items].sort((a, b) => b.priceValue - a.priceValue);
  return items;
}
