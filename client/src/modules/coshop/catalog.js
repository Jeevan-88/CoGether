/**
 * CoShop curated affiliate catalog (client side, content-as-code).
 *
 * HONESTY RULES — read before editing:
 * - No affiliate program is joined yet. Every entry's affiliate tag is
 *   null and marked TODO-config. NEVER invent a tag/ID: when Jeevan is
 *   approved (Amazon Associates India / Cuelinks / EarnKaro / Admitad —
 *   signup needs his PAN + bank details), put the approved ID in
 *   AFFILIATE_CONFIG (affiliate.js), not in individual entries.
 * - Prices are INDICATIVE ranges for the product type in India, not live
 *   prices. `price.isLive` is always false until a real merchant feed
 *   exists; UI must label them "indicative — verify at merchant".
 * - No ratings, review counts, discounts or "partner" claims: CoShop has
 *   no review data and no merchant partnerships to claim.
 * - Entries describe generic product types (no brand endorsement claims);
 *   `merchant.searchQuery` is what a future /go/<slug> redirect resolves
 *   to on the merchant site.
 *
 * Schema per entry:
 * {
 *   slug, title, description, category, keywords[],
 *   price: { currency:'INR', indicativeMin, indicativeMax, isLive:false,
 *            note },
 *   merchant: { name, searchQuery },
 *   affiliate: { network, tag:null, status:'TODO-config' },
 *   media: { icon, image:null },   // icon = CategoryArt3D id
 *   disclosureRequired: true
 * }
 */
import { AFFILIATE_CONFIG, AFFILIATE_DISCLOSURE, slugify } from './affiliate.js';

export const CATALOG_CATEGORIES = [
  { id: 'beauty', name: 'Beauty', color: '#FE5D75' },
  { id: 'women', name: 'Women', color: '#D61833' },
  { id: 'men', name: 'Men', color: '#2E2638' },
  { id: 'home', name: 'Home', color: '#4B4E54' },
  { id: 'fitness', name: 'Fitness & nutrition', color: '#3E4044' },
  { id: 'baby-toddler', name: 'Baby & toddler', color: '#CF7C48' },
  { id: 'sporting', name: 'Sporting goods', color: '#E64724' },
  { id: 'food-drinks', name: 'Food & drinks', color: '#0067DB' },
  { id: 'toys-games', name: 'Toys & games', color: '#DF302B' },
  { id: 'pet-supplies', name: 'Pet supplies', color: '#6C98BA' }
];

const PRICE_NOTE = 'Indicative range only — verify the live price at the merchant.';
const MERCHANT = 'Amazon India';

function entry(slug, title, description, category, indicativeMin, indicativeMax, searchQuery, keywords) {
  return {
    slug,
    title,
    description,
    category,
    keywords,
    price: { currency: 'INR', indicativeMin, indicativeMax, isLive: false, note: PRICE_NOTE },
    merchant: { name: MERCHANT, searchQuery },
    // TODO-config: tag stays null until a program approves CoGether.
    affiliate: { network: 'amazon-associates-india', tag: null, status: 'TODO-config' },
    media: { icon: category, image: null },
    disclosureRequired: true
  };
}

export const CATALOG_PRODUCTS = [
  // Beauty
  entry('gentle-foaming-cleanser', 'Gentle Foaming Face Cleanser',
    'A mild daily cleanser for removing sunscreen and city grime without stripping skin. Look for fragrance-free formulas if your skin is reactive, and patch-test any new product.',
    'beauty', 299, 899, 'gentle foaming face cleanser fragrance free', ['skincare', 'face wash', 'cleanser']),
  entry('broad-spectrum-sunscreen-spf50', 'Broad-Spectrum Sunscreen SPF 50',
    'Daily sun protection is the highest-value step in a skincare routine. Choose a broad-spectrum SPF 50 you will actually reapply, and check the expiry date on delivery.',
    'beauty', 349, 999, 'sunscreen spf 50 broad spectrum pa++++', ['spf', 'sun protection', 'skincare']),
  entry('ceramide-moisturiser', 'Ceramide Moisturiser for Dry Skin',
    'A ceramide-based cream helps support the skin barrier, especially in winter or air-conditioning. Richer textures suit dry skin; gel-creams suit oily skin.',
    'beauty', 399, 1299, 'ceramide moisturiser cream dry skin', ['moisturizer', 'cream', 'skincare']),
  entry('electric-toothbrush', 'Rechargeable Electric Toothbrush',
    'An oscillating or sonic electric toothbrush with a two-minute timer makes consistent brushing easier. Budget for replacement heads every three months.',
    'beauty', 999, 3499, 'rechargeable electric toothbrush', ['dental', 'oral care', 'grooming']),
  entry('matte-lipstick', 'Matte Lipstick — Everyday Shades',
    'A comfortable matte lipstick in everyday nude, pink and red shades. Check shade swatches on skin tones similar to yours, expiry date, and whether the seller is the brand store before ordering.',
    'beauty', 249, 899, 'matte lipstick long lasting', ['lipstick', 'makeup', 'lip colour']),
  entry('vitamin-c-serum', 'Vitamin C Face Serum',
    'A vitamin C serum for dull, uneven-looking skin. Start on alternate mornings, always follow with sunscreen, and stop if irritation persists.',
    'beauty', 399, 1299, 'vitamin c serum face', ['serum', 'skincare', 'glow']),
  entry('women-summer-dress', 'Women\u2019s Summer Dress',
    'A breathable summer dress for daily and outing wear. Compare bust, waist and length measurements with the size chart, and check return eligibility for size exchange.',
    'women', 799, 2999, 'women summer dress', ['dress', 'fashion', 'clothing']),
  entry('men-sneakers-white', 'Men\u2019s White Sneakers',
    'Clean white sneakers that pair with jeans, chinos and shorts. Check sole material, size chart in centimetres, and exchange policy before buying.',
    'men', 1199, 3999, 'men white sneakers', ['sneakers', 'shoes', 'fashion']),
  // Women
  entry('women-cotton-kurta', 'Women\u2019s Cotton Kurta',
    'A breathable cotton kurta for everyday and festive wear. Check the size chart measurements rather than the size label, and confirm the fabric composition in the listing.',
    'women', 599, 2499, 'women cotton kurta', ['kurti', 'ethnic', 'clothing']),
  entry('women-running-shoes', 'Women\u2019s Running Shoes',
    'Cushioned running shoes for daily walks and beginner runs. Prioritise fit and heel lockdown over looks, and size up half a size if you run long distances.',
    'women', 1499, 5999, 'women running shoes cushioned', ['shoes', 'sneakers', 'running']),
  entry('women-everyday-tote-bag', 'Everyday Tote Bag',
    'A roomy tote that fits a laptop, bottle and daily essentials. Check strap stitching, inner pockets and whether the base is reinforced before buying.',
    'women', 699, 2999, 'women tote bag laptop', ['bag', 'handbag', 'laptop bag']),
  // Men
  entry('men-cotton-tshirt-pack', 'Men\u2019s Cotton T-Shirts (Pack)',
    'Plain cotton tees are a wardrobe staple; multi-packs lower the per-piece cost. Look for pre-shrunk, bio-washed fabric to reduce twisting after washes.',
    'men', 499, 1499, 'men cotton tshirt pack of 3', ['tshirt', 'tee', 'clothing']),
  entry('men-slim-fit-jeans', 'Men\u2019s Slim-Fit Stretch Jeans',
    'Stretch denim jeans for everyday wear. Compare waist and inseam measurements with a pair you own, and check the return policy for size exchanges.',
    'men', 999, 2999, 'men slim fit stretch jeans', ['denim', 'jeans', 'clothing']),
  entry('men-trimmer', 'Beard & Hair Trimmer',
    'A cordless trimmer with multiple length combs covers beard shaping and quick hair clean-ups. USB charging and washable heads make maintenance easier.',
    'men', 899, 2999, 'beard trimmer men cordless', ['grooming', 'trimmer', 'beard']),
  // Home
  entry('cotton-bedsheet-set', 'Cotton Bedsheet Set',
    'A cotton bedsheet set with pillow covers. Thread count is only part of comfort — long-staple cotton and a percale or sateen weave matter more than inflated counts.',
    'home', 699, 2499, 'cotton bedsheet set king size', ['bedding', 'bedsheet', 'bedroom']),
  entry('stainless-steel-water-bottle', 'Insulated Steel Water Bottle (1L)',
    'A vacuum-insulated bottle keeps water cold through a workday or commute. Check that the cap seal is replaceable and the mouth fits ice cubes.',
    'home', 499, 1499, 'insulated stainless steel water bottle 1 litre', ['bottle', 'kitchen', 'hydration']),
  entry('led-desk-lamp', 'LED Desk Lamp with Adjustable Arm',
    'A desk lamp with adjustable brightness and colour temperature for study and work. A sturdy base and USB or adapter power are worth checking in the listing.',
    'home', 699, 2499, 'led desk lamp adjustable study', ['lamp', 'study', 'lighting']),
  entry('non-stick-cookware-set', 'Non-Stick Cookware Set',
    'A starter cookware set (tawa, kadai, fry pan) for everyday Indian cooking. Confirm induction compatibility and coating type before ordering.',
    'home', 1299, 4999, 'non stick cookware set induction', ['kitchen', 'pan', 'cooking']),
  // Fitness & nutrition
  entry('adjustable-dumbbell-set', 'Adjustable Dumbbell Set',
    'Adjustable dumbbells save space versus a full rack and suit progressive home workouts. Verify total weight per dumbbell — listings sometimes quote the pair.',
    'fitness', 1499, 6999, 'adjustable dumbbell set home workout', ['dumbbell', 'weights', 'gym', 'strength']),
  entry('yoga-mat-6mm', 'Anti-Skid Yoga Mat (6mm)',
    'A 6mm mat balances cushioning for knees and elbows with stability for standing poses. Look for a carry strap and a surface that grips when palms sweat.',
    'fitness', 499, 1499, 'yoga mat 6mm anti skid', ['yoga', 'mat', 'exercise', 'stretching']),
  entry('resistance-bands-set', 'Resistance Bands Set',
    'Loop bands in graded strengths for warm-ups, glute work and rehab-style exercises. Fabric bands roll less than plain latex on skin.',
    'fitness', 399, 1199, 'resistance bands set fabric', ['bands', 'workout', 'home gym']),
  entry('whey-protein-1kg', 'Whey Protein (1kg)',
    'Whey protein is a convenient way to top up daily protein; it is food, not magic. Check protein per scoop, added sugar, and third-party testing claims on the label.',
    'fitness', 1499, 3499, 'whey protein 1kg', ['protein', 'nutrition', 'supplement']),
  // Baby & toddler
  entry('baby-cotton-clothing-set', 'Baby Cotton Clothing Set',
    'Soft cotton clothing sets for infants. Choose snap buttons over ties, flat seams, and sizes by weight/length rather than age alone.',
    'baby-toddler', 499, 1499, 'baby cotton clothing set newborn', ['baby clothes', 'infant', 'newborn']),
  entry('baby-wipes-pack', 'Baby Wipes (Value Pack)',
    'Alcohol-free baby wipes in a value pack for nappy changes and clean-ups. Check the ingredient list if your baby has sensitive skin.',
    'baby-toddler', 299, 899, 'baby wipes alcohol free pack', ['wipes', 'diaper', 'baby care']),
  entry('toddler-sipper-cup', 'Toddler Sipper Cup',
    'A spill-resistant sipper cup helps toddlers transition from bottles. BPA-free plastic or steel, with a valve that is easy to remove and wash, is ideal.',
    'baby-toddler', 249, 799, 'toddler sipper cup spill proof', ['sipper', 'cup', 'toddler']),
  // Sporting goods
  entry('badminton-racket', 'Badminton Racket (Graphite)',
    'A graphite racket suits beginners moving beyond aluminium frames. Check weight class (4U/5U) and grip size; string tension can be set by a local sports shop.',
    'sporting', 899, 3499, 'badminton racket graphite', ['badminton', 'racket', 'sport']),
  entry('cricket-tennis-ball-pack', 'Cricket Tennis Balls (Pack)',
    'Tennis-ball cricket is the gully standard. A multi-pack keeps games going when balls end up on neighbouring roofs.',
    'sporting', 249, 699, 'cricket tennis ball pack', ['cricket', 'ball', 'sport']),
  entry('cycling-helmet', 'Cycling Helmet',
    'A certified cycling helmet with adjustable straps and ventilation. Fit matters most: it should sit level, snug, and not slide when you shake your head.',
    'sporting', 799, 2999, 'cycling helmet adjustable', ['helmet', 'cycling', 'safety']),
  entry('football-size-5', 'Football (Size 5)',
    'A size-5 football for teens and adults. Machine-stitched balls hold shape well for casual play; keep a pump and spare needle handy.',
    'sporting', 499, 1799, 'football size 5', ['football', 'soccer', 'ball']),
  // Food & drinks
  entry('assam-tea-leaves', 'Assam Tea Leaves (500g)',
    'Strong Assam tea for everyday chai. Whole-leaf grades brew clearer than dust; store airtight away from spices to keep the aroma.',
    'food-drinks', 249, 799, 'assam tea leaves 500g', ['tea', 'chai', 'beverage']),
  entry('roasted-makhana-pack', 'Roasted Makhana Snack Pack',
    'Roasted fox nuts (makhana) are a light, crunchy snack alternative to chips. Compare sodium per serving across flavours.',
    'food-drinks', 199, 599, 'roasted makhana snack pack', ['makhana', 'snack', 'healthy']),
  entry('cold-pressed-mustard-oil', 'Cold-Pressed Mustard Oil (1L)',
    'Cold-pressed mustard oil for North and East Indian cooking. Look for FSSAI licence details and a recent packing date on the listing.',
    'food-drinks', 249, 599, 'cold pressed mustard oil 1 litre', ['oil', 'cooking', 'kitchen']),
  // Toys & games
  entry('wooden-brain-teaser-puzzle', 'Wooden Brain-Teaser Puzzle',
    'An interlocking wooden puzzle that exercises patience and spatial thinking. A good screen-free gift for teens and adults; check the piece count and finish.',
    'toys-games', 299, 999, 'wooden brain teaser puzzle', ['puzzle', 'brain teaser', 'gift']),
  entry('board-game-family', 'Family Board Game',
    'A family board game for game nights with friends. Check player count, average play time and age guidance so it fits your group.',
    'toys-games', 599, 2499, 'family board game', ['board game', 'game night', 'family']),
  entry('building-blocks-set', 'Building Blocks Set',
    'Interlocking building blocks that encourage open-ended construction play. Confirm the set is compatible with blocks you already own, if that matters.',
    'toys-games', 699, 2999, 'building blocks set kids', ['blocks', 'lego compatible', 'kids', 'toy']),
  // Pet supplies
  entry('dog-food-dry-3kg', 'Dry Dog Food (3kg)',
    'Dry dog food formulated for adult dogs. Transition gradually over a week when switching brands, and match the formula to your dog\u2019s size and age.',
    'pet-supplies', 899, 2499, 'dry dog food adult 3kg', ['dog food', 'pet food', 'dog']),
  entry('cat-litter-5kg', 'Clumping Cat Litter (5kg)',
    'Clumping litter makes daily scooping easier and controls odour. Low-dust formulas are kinder to cats and humans with sensitive airways.',
    'pet-supplies', 449, 1199, 'clumping cat litter 5kg', ['cat litter', 'cat', 'pet']),
  entry('pet-grooming-brush', 'Pet Grooming Brush',
    'A slicker or deshedding brush reduces loose hair around the home. Choose pin length by coat type — long coats need longer pins.',
    'pet-supplies', 249, 799, 'pet grooming brush deshedding', ['grooming', 'brush', 'dog', 'cat']),
  // Study / tech-adjacent picks live in Home (existing category set).
  entry('wireless-earbuds', 'Wireless Earbuds with Charging Case',
    'True-wireless earbuds for calls, classes and commutes. Battery life per charge, call mic quality and a comfortable fit matter more than headline features.',
    'home', 1299, 4999, 'wireless earbuds bluetooth', ['earbuds', 'headphones', 'audio', 'tech']),
  entry('laptop-stand-aluminium', 'Aluminium Laptop Stand',
    'Raising your laptop screen to eye level improves posture during long study sessions. Pair with an external keyboard for the full ergonomic setup.',
    'home', 699, 1999, 'aluminium laptop stand adjustable', ['laptop stand', 'desk', 'ergonomic', 'study'])
];

const bySlug = new Map(CATALOG_PRODUCTS.map((p) => [p.slug, p]));

export function getCatalogProduct(slug) {
  return bySlug.get(slugify(slug)) || null;
}

export function formatIndicativePrice(product) {
  const { indicativeMin, indicativeMax } = product.price;
  const fmt = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  return indicativeMin === indicativeMax
    ? `~${fmt(indicativeMin)} indicative`
    : `~${fmt(indicativeMin)}–${fmt(indicativeMax)} indicative`;
}

/**
 * Search/filter the catalog by typing. Every whitespace-separated token
 * must match somewhere in title/description/category/keywords/merchant.
 * options: { category } — category id or 'all'.
 */
export function searchCatalogProducts(query = '', { category = 'all' } = {}) {
  const tokens = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  return CATALOG_PRODUCTS.filter((p) => {
    if (category && category !== 'all' && p.category !== category) return false;
    if (!tokens.length) return true;
    const haystack = [
      p.title, p.description, p.category,
      CATALOG_CATEGORIES.find((c) => c.id === p.category)?.name || '',
      p.merchant.name, ...(p.keywords || [])
    ].join(' ').toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  });
}

/**
 * Resolve a /go/<slug> link.
 *
 * Returns { status, product, href, plainMerchantUrl, disclosure, message }
 * - 'not-found'  : slug not in catalog; href null.
 * - 'not-active' : product exists but no affiliate tag is configured yet
 *                  (current state for everything). href is null so the UI
 *                  must show the honest "link not yet active" state;
 *                  plainMerchantUrl is an untagged merchant search link
 *                  the UI may offer, labelled as earning no commission.
 * - 'ready'      : an approved tag is configured client-side; href is
 *                  the merchant URL with that tag. In production the
 *                  server GET /go/<slug> is authoritative (single
 *                  AMAZON_ASSOCIATE_TAG env value); the UI panel checks
 *                  it via ?format=json and links through /go when ready.
 */
export function resolveGoLink(slug, config = AFFILIATE_CONFIG) {
  const product = getCatalogProduct(slug);
  if (!product) {
    return {
      status: 'not-found', product: null, href: null, plainMerchantUrl: null,
      disclosure: AFFILIATE_DISCLOSURE,
      message: 'This CoShop link does not match any catalog product.'
    };
  }
  const plainMerchantUrl =
    `https://www.amazon.in/s?k=${encodeURIComponent(product.merchant.searchQuery)}`;
  const tag = config?.amazonAssociateTag || product.affiliate.tag || null;
  if (!tag) {
    return {
      status: 'not-active', product, href: null, plainMerchantUrl,
      disclosure: AFFILIATE_DISCLOSURE,
      message:
        'This affiliate link is not yet active — CoGether has not joined ' +
        'the merchant\u2019s affiliate program yet, so no commission is earned. ' +
        'You can still search for this product on the merchant site using ' +
        'the plain (untagged) link below.'
    };
  }
  return {
    status: 'ready', product, plainMerchantUrl,
    href: `${plainMerchantUrl}&tag=${encodeURIComponent(tag)}&linkCode=ll1`,
    disclosure: AFFILIATE_DISCLOSURE,
    message: `Opening ${product.merchant.name}. Checkout happens on the merchant site.`
  };
}

/** Schema validation; returns a list of human-readable errors ([] = valid). */
export function validateCatalog(products = CATALOG_PRODUCTS, config = AFFILIATE_CONFIG) {
  const errors = [];
  const categoryIds = new Set(CATALOG_CATEGORIES.map((c) => c.id));
  const seen = new Set();
  for (const p of products) {
    const at = p?.slug || '(missing slug)';
    if (!p?.slug || slugify(p.slug) !== p.slug) errors.push(`${at}: slug must be kebab-case`);
    if (seen.has(p.slug)) errors.push(`${at}: duplicate slug`);
    seen.add(p.slug);
    if (!p.title?.trim()) errors.push(`${at}: title required`);
    if (!p.description || p.description.trim().length < 60) errors.push(`${at}: description too short`);
    if (!categoryIds.has(p.category)) errors.push(`${at}: unknown category ${p.category}`);
    if (!Array.isArray(p.keywords) || !p.keywords.length) errors.push(`${at}: keywords required`);
    if (p.price?.currency !== 'INR') errors.push(`${at}: price.currency must be INR`);
    if (!(p.price?.indicativeMin > 0) || !(p.price?.indicativeMax >= p.price?.indicativeMin)) {
      errors.push(`${at}: indicative price range invalid`);
    }
    if (p.price?.isLive !== false) errors.push(`${at}: price.isLive must be false (no live feed)`);
    if (!p.merchant?.name || !p.merchant?.searchQuery) errors.push(`${at}: merchant name/searchQuery required`);
    if (!p.affiliate?.network) errors.push(`${at}: affiliate.network required`);
    // No invented tags: an entry tag may only exist if the central config
    // carries an approved one, and then it must match it.
    if (p.affiliate?.tag != null && p.affiliate.tag !== config?.amazonAssociateTag) {
      errors.push(`${at}: affiliate.tag present without matching approved config tag`);
    }
    if (p.disclosureRequired !== true) errors.push(`${at}: disclosureRequired must be true`);
    if (!p.media?.icon) errors.push(`${at}: media.icon required`);
    for (const banned of ['rating', 'reviews', 'reviewCount', 'discount', 'originalPrice']) {
      if (banned in p) errors.push(`${at}: banned fabricated field "${banned}"`);
    }
  }
  return errors;
}
