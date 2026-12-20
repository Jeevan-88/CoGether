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
import { buildVariantListings } from './marketplace.js';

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

// Unique-photo overrides: curated picks that used to share one stock
// photo (same heels x3, same dress x2...) now each get their own
// generated HD photo from the unique library. Every curated product
// ends up with a different image file — asserted in storefront.test.
const U = '/coshop/products/unique/';
const HD_IMAGE = {
  'velvet-brush-vault': `${U}beauty-makeup-brush-set-12-piece.webp`,
  'ud-eye-pencil': `${U}beauty-waterproof-kajal-eye-pencil.webp`,
  'saie-super-gel': `${U}beauty-liquid-foundation.webp`,
  'maison-evening-heels': `${U}extra-beige-stiletto-heels.webp`,
  'aldo-strappy-heel': `${U}extra-metallic-champagne-heels.webp`,
  'steve-madden-heel': `${U}extra-block-heel-sandals.webp`,
  'guizio-cami-dress': `${U}extra-floral-green-dress.webp`,
  'reformation-linen-dress': `${U}extra-lavender-slip-dress.webp`,
  'guizio-crop-tee': `${U}women-oversized-cotton-t-shirt.webp`,
  'guizio-ribbed-longsleeve': `${U}women-ribbed-knit-top.webp`,
  'selvedge-indigo-jeans': `${U}men-slim-fit-jeans.webp`,
  'levis-511-indigo': `${U}women-high-waist-skinny-jeans.webp`,
  'cos-wool-jacket': `${U}men-wool-blend-jacket.webp`,
  'moab-jacket-1': `${U}extra-denim-jacket.webp`,
  'newbalance-993-men': `${U}men-running-shoes.webp`,
  'salomon-xt6-men': `${U}men-trail-sneakers.webp`,
  'salomon-xt6-fit': `${U}women-running-shoes.webp`,
  'salomon-trail': '/coshop/products/hd/sneakers.jpg',
  'iphone-18-pro-max-tit': `${U}electronics-smartphone-5g.webp`,
  'iphone-18-pro-max-desert': `${U}electronics-tablet-wi-fi.webp`,
  'iphone-magsafe-clear': `${U}electronics-wireless-earbuds-with-case.webp`,
  'iphone-silver-backcam': `${U}electronics-dslr-style-mirrorless-camera.webp`,
  'jbl-tour-one-m2': `${U}electronics-noise-cancelling-headphones.webp`,
  'jbl-cobalt-edition': '/coshop/products/hd/headphones.jpg',
  'creator-pro-16-laptop': `${U}electronics-laptop-thin-and-light.webp`,
  'workstation-desk-chair': `${U}home-accent-chair-boucle.webp`,
  'on-gold-whey-bundle': `${U}fitness-whey-protein-isolate.webp`,
  'whey-isolate-2kg': `${U}fitness-creatine-monohydrate.webp`,
  'protein-bars-box': `${U}fitness-protein-bars.webp`,
  'hydration-bottles-rack': `${U}fitness-shaker-bottle-700ml.webp`,
  'technogym-spin-cycle': `${U}fitness-treadmill-foldable.webp`,
  'ekotex-mat-towel': `${U}fitness-anti-skid-yoga-mat-6mm.webp`,
  'ekotex-towel-sport': `${U}home-bath-towel-cotton.webp`,
  'nordic-dining-plates': `${U}home-dinnerware-bowl-set.webp`,
  'whisps-cheddar-pantry': `${U}food-drinks-roasted-almonds.webp`,
  'wildone-boucle-bed': `${U}pet-supplies-pet-bed-orthopedic.webp`,
  'maxbone-treats-pet': `${U}pet-supplies-dog-treats-training.webp`,
  'paws-leather-collar': `${U}pet-supplies-dog-collar-leather.webp`,
  'babyletto-glider': `${U}baby-toddler-stroller-foldable.webp`,
  'jamie-kay-henley': `${U}baby-toddler-baby-onesie-cotton-set.webp`,
  'kyte-baby-leggings': `${U}baby-toddler-baby-romper-printed.webp`,
  'areaware-star-puzzle-v2': `${U}toys-games-jigsaw-puzzle-1000-pieces.webp`,
  'smartgames-brain-teaser-v2': `${U}toys-games-wooden-brain-teaser-puzzle.webp`,
  'star-mechanical-puzzle': `${U}toys-games-magic-cube-speed.webp`,
  'boj-ginseng-water': '/coshop/products/ginseng-essence-water-1-front-2.webp',
  'boj-plum-cleanser': '/coshop/products/green-plum-refreshing-cleanser-1-front-2.webp',
};

// ── Exact-match audit (owner screenshot 2026-12-21) ──────────────────
// Curated cards must show what the title says: same product type, same
// colour, brand only when the photo/filename proves it. The previous
// unique-photo overrides broke this (lavender slip dress -> floral
// green dress, block-heel sandal -> stiletto, MagSafe case -> earbuds,
// iPhone "18 Pro Max Titanium" -> generic glowing phone). Fixes below
// rename/rebrand each card to what its photo actually depicts and the
// affiliate link query is rebuilt from that exact title, so clicking
// lands on merchant search for the pictured product. Cards with no
// honest match are dropped from curated (variant index still covers
// the type). Exact merchant PDP photo/link needs an approved product
// feed (Amazon Creators API / Admitad feed) — never scraped.
const DROP_CURATED = new Set([
  'iphone-18-pro-max-tit','iphone-18-obsidian','iphone-18-desert',
  'iphone-18-pro-max-desert','iphone-silver-backcam','iphone-nat-titanium-alt',
  'workstation-desk-chair','ironcore-hex-rack','nordic-induction-range',
  'misen-chefs-knife','nordic-utensil-crock','unbound-merino-shirt',
]);
// id -> [brand, exact title]  (brand = merchant pick unless photo proves it)
const EXACT_FIX = {
  'velvet-brush-vault': ['Nykaa Picks','Makeup Brush Set 12-Piece with Pouch'],
  'ud-eye-pencil': ['Nykaa Picks','Waterproof Kajal Eye Pencil — Black'],
  'saie-super-gel': ['Nykaa Picks','Liquid Foundation — Beige'],
  'atelier-led-vanity': ['Kosas','Pink Loose Powder'],
  'peppermint-soap': ['Flamingo Estate','Botanical Soap Bar'],
  'maison-evening-heels': ['Myntra Picks','Beige Pointed-Toe Stiletto Heels'],
  'aldo-strappy-heel': ['Myntra Picks','Metallic Gold Stiletto Pumps'],
  'steve-madden-heel': ['Myntra Picks','Tan Block Heel Ankle-Strap Sandals'],
  'guizio-cami-dress': ['Myntra Picks','Green Floral Wrap Midi Dress'],
  'reformation-linen-dress': ['Myntra Picks','Lavender Satin Cami Slip Dress'],
  'guizio-crop-tee': ['Myntra Picks','White Oversized Cotton T-Shirt'],
  'adanola-leggings': ['Adanola','Grey Hoodie and Jogger Set'],
  'guizio-ribbed-longsleeve': ['Myntra Picks','Beige Ribbed Short-Sleeve Top'],
  'nobull-tee': ['Myntra Picks','White Heavyweight Crew Neck T-Shirt'],
  'paul-james-knitwear': ['Myntra Picks','Natural White Crew Neck T-Shirt'],
  'selvedge-indigo-jeans': ['Myntra Picks','Dark Indigo Slim Fit Jeans'],
  'paka-trouser': ['Myntra Picks','Black Stretch Utility Pant'],
  'levis-511-indigo': ['Myntra Picks','Navy Slim Fit Jeans'],
  'cos-wool-jacket': ['Myntra Picks','Camel Wool Blend Coat'],
  'moab-jacket-1': ['Myntra Picks','Blue Denim Trucker Jacket'],
  'newbalance-993-men': ['Myntra Picks','White and Black Running Shoes'],
  'salomon-xt6-men': ['Myntra Picks','Brown Trail Running Shoes'],
  'iphone-magsafe-clear': ['Flipkart Picks','White Wireless Earbuds with Charging Case'],
  'jbl-tour-one-m2': ['Flipkart Picks','Black Noise Cancelling Wireless Headphones'],
  'jbl-cobalt-edition': ['Flipkart Picks','Black Over-Ear Wireless Headphones'],
  'jbl-obsidian-stand': ['Flipkart Picks','Lavender Over-Ear Wireless Headphones'],
  'creator-pro-16-laptop': ['Flipkart Picks','Silver Thin and Light Laptop'],
  'on-gold-whey-bundle': ['Amazon Picks','Whey Protein Isolate — Black Tub'],
  'whey-isolate-2kg': ['Amazon Picks','Creatine Monohydrate Jar'],
  'protein-bars-box': ['Amazon Picks','Protein Bars — Assorted Box'],
  'technogym-run-pro': ['Salomon','XT-6 GTX White Silver Trail Shoes'],
  'salomon-xt6-fit': ['Amazon Picks','Pink and White Running Shoes'],
  'technogym-spin-cycle': ['Amazon Picks','Foldable Home Treadmill'],
  'ekotex-mat-towel': ['Amazon Picks','Teal Anti-Skid Yoga Mat 6mm'],
  'hydration-bottles-rack': ['Amazon Picks','Clear Gym Shaker Bottle with Black Lid'],
  'manduka-mobility-kit': ['Myntra Picks','Yoga Mat Carry Bags'],
  'ekotex-towel-sport': ['Myntra Picks','Blue Waffle Cotton Towels — Set of 3'],
  'hydro-sport-bottles': ['Myntra Picks','Striped Insulated Cooler Bag'],
  'salomon-trail': ['Myntra Picks','Black Running Shoes'],
  'misen-dutch-oven': ['Amazon Picks','Stainless Steel Food Storage Containers with Blue Lids'],
  'wusthof-knife-block': ['Amazon Picks','Chef Knife Set with Wooden Block'],
  'nordic-dining-plates': ['Amazon Picks','Ceramic Dinnerware Bowl Set'],
  'whisps-cheddar-pantry': ['Amazon Picks','Roasted Almonds'],
  'william-302-couch': ['Amazon Picks','Green Fabric 3-Seater Sofa'],
  'cultiver-sheets': ['Amazon Picks','French Blue Linen Bedding Set'],
  'nordic-swing-chair': ['Amazon Picks','Hanging Egg Swing Chair with Cushions'],
  'flos-coffee-suite': ['Amazon Picks','Beige Area Rug with Rug Pad'],
  'waffle-towel-home': ['Amazon Picks','Indigo Waffle Cotton Towel'],
  'wildone-boucle-bed': ['Amazon Picks','Grey Orthopedic Round Pet Bed'],
  'maxbone-treats-pet': ['Amazon Picks','Dog Training Treats'],
  'away-pet-carrier': ['Amazon Picks','Dog Bandana'],
  'paws-leather-collar': ['Amazon Picks','Brown Leather Dog Collar'],
  'babyletto-glider': ['Amazon Picks','Grey Foldable Baby Stroller'],
  'jamie-kay-henley': ['Amazon Picks','Mint Cotton Baby Onesie Set'],
  'liewood-keepsake-chest': ['Amazon Picks','Brown Baby Henley T-Shirt'],
  'kyte-baby-leggings': ['Amazon Picks','Yellow Printed Baby Romper'],
  'areaware-star-puzzle-v2': ['Amazon Picks','Mountain Lake Jigsaw Puzzle 1000 Pieces'],
  'smartgames-brain-teaser-v2': ['Amazon Picks','Wooden Brain Teaser Puzzle'],
  'star-mechanical-puzzle': ['Amazon Picks','Magic Speed Cube'],
};
const EXACT_IMAGE = { 'levis-511-indigo': `${U}men-slim-fit-jeans-navy.webp` };
// Plausible indicative prices for renamed generic picks (was luxury-brand pricing).
const PRICE_FIX = { 'maison-evening-heels':1999,'aldo-strappy-heel':2499,'steve-madden-heel':1499,
 'guizio-cami-dress':1799,'reformation-linen-dress':1499,'guizio-crop-tee':799,'guizio-ribbed-longsleeve':899,
 'cos-wool-jacket':3499,'moab-jacket-1':1899,'jbl-tour-one-m2':5999,'jbl-cobalt-edition':3999,
 'jbl-obsidian-stand':3999,'creator-pro-16-laptop':52990,'iphone-magsafe-clear':1999 };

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
export const CURATED_PRODUCTS = [...new Map(
  SHOWROOM_CATEGORIES.flatMap((cat) =>
    cat.compartments.flatMap((comp) =>
      [comp.product, ...(comp.suggestions || [])].filter((p) => !DROP_CURATED.has(p.id)).map((p) => {
        const merchant = MERCHANT_BY_CATEGORY[cat.id] || 'Amazon';
        const fix = EXACT_FIX[p.id];
        const brand = fix ? fix[0] : p.brand;
        const title = fix ? fix[1] : p.title;
        // Link query = exact pictured product (verified brand + title);
        // generic "Picks" brands are not searched, title alone is exact.
        const query = (brand && !/Picks$/.test(brand) ? `${brand} ${title}` : title).trim();
        const image = EXACT_IMAGE[p.id] || HD_IMAGE[p.id] || p.image;
        return [p.id, {
          ...p,
          brand, title,
          exactMatch: true,
          image,
          category: cat.id,
          categoryLabel: cat.label,
          compartment: comp.label,
          description: fix ? `${title}. ${DESC[cat.id] || DESC.home}` : (p.description || `${title} by ${brand}. ${DESC[cat.id] || DESC.home}`),
          priceValue: PRICE_FIX[p.id] ?? parseMoney(p.price),
          thumbnail: image,
          rating: p.rating ?? null,
          listingType: 'curated', subcategory: comp.label,
          searchText: `${title} ${brand || ''} ${cat.label} ${comp.label}`.toLowerCase(),
          retailerName: merchant,
          merchant,
          affiliateUrl: merchantAffiliateLink(merchant, query, `coshop-${cat.id}`),
          offers: (MARKETPLACES_BY_CATEGORY[cat.id] || ['Amazon']).map((m) => ({
            merchant: m,
            priceValue: m === merchant ? (PRICE_FIX[p.id] ?? parseMoney(p.price)) : null,
            affiliateUrl: merchantAffiliateLink(m, query, `coshop-${cat.id}-${m.toLowerCase()}`),
          })),
        }];
      })
    )
  )
).values()];

const LABELS = Object.fromEntries(SHOWROOM_CATEGORIES.map((c) => [c.id, c.label]));
export const VARIANT_PRODUCTS = buildVariantListings({
  merchantByCategory: MERCHANT_BY_CATEGORY,
  marketplacesByCategory: MARKETPLACES_BY_CATEGORY,
  categoryLabel: (id) => LABELS[id] || id,
});
/** Full marketplace catalogue: curated picks first, then variant index. */
export const STOREFRONT_PRODUCTS = [...CURATED_PRODUCTS, ...VARIANT_PRODUCTS];
export const CATALOG_COUNTS = {
  total: STOREFRONT_PRODUCTS.length,
  curated: CURATED_PRODUCTS.length,
  variants: VARIANT_PRODUCTS.length,
  byCategory: Object.fromEntries(SHOWROOM_CATEGORIES.map((c) => [
    c.id, STOREFRONT_PRODUCTS.filter((p) => p.category === c.id).length,
  ])),
};
export function subcategoriesFor(category) {
  const seen = new Map();
  for (const p of STOREFRONT_PRODUCTS) {
    if (p.category === category && p.subcategory) seen.set(p.subcategory, (seen.get(p.subcategory) || 0) + 1);
  }
  return [...seen.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

const COLOUR_OK_CATEGORIES = new Set(['women','men','sporting','home','pet-supplies','baby-toddler','toys-games']);
const COLOUR_OK_TYPES = /lipstick|nail polish|foundation|kajal|perfume|brush/i;
/** 0 = exact curated, 1 = coherent variant, 2 = generic colour variant. */
export function matchRank(p) {
  if (p.listingType === 'curated') return 0;
  if (COLOUR_OK_CATEGORIES.has(p.category)) return 1;
  // Beauty colour grading is unreliable (beige nail polish rendered
  // orange, pink kajal stayed black) — neutrals only on first pages.
  if (p.category === 'beauty') {
    const c = (p.variant || '').split(' ·')[0];
    const shadeOk = {
      'Waterproof Kajal Eye Pencil': ['Black'],
      'Matte Lipstick': ['Pink','Maroon','Rust','Beige'],
      'Nail Polish Gel Finish': ['Pink','Maroon','Rust','Black','White'],
      'Liquid Foundation': ['Beige','White','Grey'],
      'Makeup Brush Set 12-Piece': ['Black','White','Grey','Beige','Pink'],
      'Perfume Eau de Parfum': ['Black','White','Grey','Beige','Pink'],
    }[p.subcategory];
    return (shadeOk ? shadeOk.includes(c) : ['Black','White'].includes(c)) ? 1 : 2;
  }
  // Devices/supplements/kitchen: only neutral colours are plausible
  // product colours; maroon sunscreen / mustard earbuds go last.
  const colour = (p.variant || '').split(' ·')[0];
  if (['Black','White','Grey'].includes(colour)) return 1;
  return 2;
}
function relevanceOrder(items) {
  const ranked = [...items].sort((a, b) => matchRank(a) - matchRank(b));
  // Greedy page-safe pass: never repeat an image inside a 48-card page.
  const out = []; const pool = [...ranked];
  while (pool.length) {
    const pageImages = new Set();
    for (let i = 0; i < pool.length && pageImages.size < 48;) {
      if (pageImages.has(pool[i].image)) { i++; continue; }
      pageImages.add(pool[i].image);
      out.push(pool.splice(i, 1)[0]);
    }
    if (pageImages.size === 0) { out.push(...pool); break; }
  }
  return out;
}
export function filterProducts({ query = '', category = 'beauty', store = 'all', priceBand = 'all', sort = 'relevance', subcategory = 'all' } = {}) {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let items = STOREFRONT_PRODUCTS.filter((p) =>
    tokens.length ? tokens.every((t) => (p.searchText || `${p.title} ${p.brand} ${p.categoryLabel} ${p.description}`.toLowerCase()).includes(t))
      : p.category === category);
  if (sort === 'relevance' && subcategory === 'all') items = relevanceOrder(items);
  if (subcategory !== 'all') items = items.filter((p) => p.subcategory === subcategory);
  if (store !== 'all') items = items.filter((p) => p.retailerName === store);
  if (priceBand === 'u1k') items = items.filter((p) => p.priceValue < 1000);
  if (priceBand === '1-5k') items = items.filter((p) => p.priceValue >= 1000 && p.priceValue <= 5000);
  if (priceBand === '5k+') items = items.filter((p) => p.priceValue > 5000);
  if (sort === 'price-asc') items = [...items].sort((a, b) => a.priceValue - b.priceValue);
  if (sort === 'price-desc') items = [...items].sort((a, b) => b.priceValue - a.priceValue);
  return items;
}

/** Page slice + metadata; page is clamped into range. */
export function paginate(items, page = 1, perPage = 48) {
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const current = Math.min(Math.max(1, page), pages);
  return { page: current, pages, perPage, total: items.length,
    items: items.slice((current - 1) * perPage, current * perPage) };
}

/** Same-category recommendations (real catalog, excludes itself). */
export function recommendationsFor(product, limit = 8) {
  if (!product) return [];
  const out = [];
  for (const p of STOREFRONT_PRODUCTS) {
    if (p.id !== product.id && p.category === product.category) out.push(p);
    if (out.length >= limit) return out;
  }
  for (const p of STOREFRONT_PRODUCTS) {
    if (p.id !== product.id && p.category !== product.category) out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}
