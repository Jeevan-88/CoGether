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

// HD real-photo overrides: source catalog thumbs were 128px and blurred
// when stretched. These are >=720px real product photos, shown sharp.
const HD_IMAGE = {
  'guizio-cami-dress': '/coshop/products/hd/dress.jpg',
  'reformation-linen-dress': '/coshop/products/hd/dress.jpg',
  'maison-evening-heels': '/coshop/products/hd/heels.jpg',
  'aldo-strappy-heel': '/coshop/products/hd/heels.jpg',
  'steve-madden-heel': '/coshop/products/hd/heels.jpg',
  'jbl-tour-one-m2': '/coshop/products/hd/headphones.jpg',
  'jbl-cobalt-edition': '/coshop/products/hd/headphones.jpg',
  'cos-wool-jacket': '/coshop/products/hd/jacket.jpg',
  'moab-jacket-1': '/coshop/products/hd/jacket.jpg',
  'newbalance-993-men': '/coshop/products/hd/sneakers.jpg',
  'salomon-xt6-men': '/coshop/products/hd/sneakers.jpg',
  'salomon-xt6-fit': '/coshop/products/hd/sneakers.jpg',
  'salomon-trail': '/coshop/products/hd/sneakers.jpg',
  'velvet-brush-vault': '/coshop/products/hd/lipstick.jpg',
  'ud-eye-pencil': '/coshop/products/hd/lipstick.jpg',
  'saie-super-gel': '/coshop/products/hd/lipstick.jpg',
  'babyletto-glider': '/coshop/products/hd/baby.jpg',
  'jamie-kay-henley': '/coshop/products/hd/baby.jpg',
  'kyte-baby-leggings': '/coshop/products/hd/baby.jpg',
  'wildone-boucle-bed': '/coshop/products/hd/pet.jpg',
  'maxbone-treats-pet': '/coshop/products/hd/pet.jpg',
  'paws-leather-collar': '/coshop/products/hd/pet.jpg',
  'areaware-star-puzzle-v2': '/coshop/products/hd/puzzle.jpg',
  'smartgames-brain-teaser-v2': '/coshop/products/hd/puzzle.jpg',
  'star-mechanical-puzzle': '/coshop/products/hd/puzzle.jpg',
  'boj-ginseng-water': '/coshop/products/ginseng-essence-water-1-front-2.webp',
  'boj-plum-cleanser': '/coshop/products/green-plum-refreshing-cleanser-1-front-2.webp',
};
// Marketplaces checked for every product. Primary shows catalog price;
// others link out for live price (no live feed yet — never invented).
const MARKETPLACES_BY_CATEGORY = {
  beauty: ['Nykaa', 'Amazon', 'Myntra'],
  women: ['Myntra', 'AJIO', 'Amazon'],
  men: ['Myntra', 'AJIO', 'Amazon'],
  electronics: ['Flipkart', 'Amazon'],
  fitness: ['Amazon', 'Flipkart', 'Myntra'],
  sporting: ['Myntra', 'Amazon', 'AJIO'],
  'food-drinks': ['Amazon', 'Flipkart'],
  home: ['Amazon', 'Flipkart', 'AJIO'],
  'pet-supplies': ['Amazon', 'Flipkart'],
  'baby-toddler': ['Amazon', 'Myntra', 'AJIO'],
  'toys-games': ['Amazon', 'Flipkart'],
};
export const STOREFRONT_PRODUCTS = [...new Map(
  SHOWROOM_CATEGORIES.flatMap((cat) =>
    cat.compartments.flatMap((comp) =>
      [comp.product, ...(comp.suggestions || [])].map((p) => {
        const merchant = MERCHANT_BY_CATEGORY[cat.id] || 'Amazon';
        const query = `${p.brand || ''} ${p.title}`.trim();
        const image = HD_IMAGE[p.id] || p.image;
        return [p.id, {
          ...p,
          image,
          category: cat.id,
          categoryLabel: cat.label,
          compartment: comp.label,
          description: p.description || `${p.title} by ${p.brand}. ${DESC[cat.id] || DESC.home}`,
          priceValue: parseMoney(p.price),
          thumbnail: image,
          rating: p.rating ?? null,
          retailerName: merchant,
          merchant,
          affiliateUrl: merchantAffiliateLink(merchant, query, `coshop-${cat.id}`),
          offers: (MARKETPLACES_BY_CATEGORY[cat.id] || ['Amazon']).map((m) => ({
            merchant: m,
            priceValue: m === merchant ? parseMoney(p.price) : null,
            affiliateUrl: merchantAffiliateLink(m, query, `coshop-${cat.id}-${m.toLowerCase()}`),
          })),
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

/** Same-category recommendations (real catalog, excludes itself). */
export function recommendationsFor(product, limit = 8) {
  if (!product) return [];
  const same = STOREFRONT_PRODUCTS.filter((p) => p.id !== product.id && p.category === product.category);
  const rest = STOREFRONT_PRODUCTS.filter((p) => p.id !== product.id && p.category !== product.category);
  return [...same, ...rest].slice(0, limit);
}
