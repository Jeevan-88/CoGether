/**
 * CoShop marketplace variant index (programmatic, honestly labelled).
 *
 * Why this exists: the owner wants a marketplace-scale catalog (12,000+
 * listings). Scraping Amazon/Myntra/Nykaa catalogs or hotlinking their
 * images is against those merchants' terms, and official catalog APIs
 * (Amazon Creators API, Flipkart feed, Admitad product feeds) need
 * approvals/sales we do not have yet. So instead of faking a scraped
 * catalog, this module expands real product *types* into colour/size
 * variant listings — the same way marketplaces list one product in many
 * variants. Every variant is labelled `listingType: 'variant'` in data
 * and "Variant pick" in the UI, uses a style-reference photo (not the
 * exact merchant photo), an indicative price, and a real affiliate
 * search link (Amazon Associates tag / Cuelinks) for that exact variant
 * query, so the shopper lands on live merchant results and CoGether
 * earns on purchase. When a real product feed is approved, swap
 * `buildVariantListings` for feed rows — the shape already matches.
 */
import { merchantAffiliateLink, slugify } from './affiliate.js';

export const VARIANT_COLOURS = [
  'Black', 'White', 'Navy', 'Maroon', 'Olive', 'Beige',
  'Pink', 'Grey', 'Teal', 'Mustard', 'Lavender', 'Rust',
];
const SIZES = {
  fashion: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  footwear: ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'],
  pack: ['Pack of 1', 'Pack of 2', 'Pack of 3', 'Pack of 4', 'Pack of 6', 'Combo'],
  volume: ['100 ml', '200 ml', '250 ml', '500 ml', '750 ml', '1 L'],
  weight: ['250 g', '500 g', '1 kg', '2 kg', '5 kg', '10 kg'],
  storage: ['64 GB', '128 GB', '256 GB', '512 GB', '1 TB', '2 TB'],
  age: ['0–6 mo', '6–12 mo', '1–2 yr', '2–4 yr', '4–6 yr', '6–10 yr'],
  one: ['Standard', 'Premium', 'Pro', 'Lite', 'Max', 'Plus'],
};

// [type name, indicative base price ₹, detail, size axis]
// Photo per type x colour: /coshop/products/unique/<cat>-<type>-<colour>.webp
// (176 generated base photos, colour-graded by scripts/generate-coshop-colour-variants.py)
const ARCHETYPES = {
  beauty: [
    ['Vitamin C Face Serum', 899, 'brightening daily serum for glow and even tone', 'volume'],
    ['Niacinamide Moisturizer Cream', 649, 'barrier-repair cream for dry and combination skin', 'volume'],
    ['Gentle Foaming Face Wash', 399, 'low-pH daily cleanser, sulphate-free', 'volume'],
    ['Cleansing Balm Makeup Remover', 799, 'melts sunscreen and makeup without stripping', 'volume'],
    ['Matte Lipstick', 499, 'long-wear matte colour, non-drying formula', 'one'],
    ['Waterproof Kajal Eye Pencil', 299, 'smudge-proof intense black kajal', 'pack'],
    ['Sunscreen SPF 50 PA++++', 549, 'no white cast gel sunscreen for Indian summers', 'volume'],
    ['Hair Repair Shampoo', 449, 'keratin shampoo for frizz and breakage', 'volume'],
    ['Argan Hair Oil Serum', 599, 'leave-in shine serum for split ends', 'volume'],
    ['Clay Face Mask', 349, 'weekly detox mask for oily T-zone', 'weight'],
    ['Liquid Foundation', 749, 'buildable medium coverage, dewy finish', 'one'],
    ['Makeup Brush Set 12-Piece', 999, 'soft synthetic brushes with pouch', 'pack'],
    ['Perfume Eau de Parfum', 1499, 'long-lasting evening fragrance', 'volume'],
    ['Body Lotion Shea Butter', 429, '48-hour moisture for dry skin', 'volume'],
    ['Under-Eye Cream', 699, 'caffeine cream for dark circles and puffiness', 'volume'],
    ['Nail Polish Gel Finish', 249, 'chip-resistant glossy nail colour', 'pack'],
  ],
  women: [
    ['Floral Midi Dress', 1799, 'flowy summer midi with smocked bodice', 'fashion'],
    ['Satin Slip Evening Dress', 2499, 'bias-cut satin dress for evenings', 'fashion'],
    ['High-Waist Skinny Jeans', 1599, 'stretch denim, ankle length', 'fashion'],
    ['Oversized Cotton T-Shirt', 799, 'breathable oversized everyday tee', 'fashion'],
    ['Ribbed Knit Top', 1099, 'fitted ribbed top, layering essential', 'fashion'],
    ['Anarkali Kurta Set', 2199, 'festive kurta with dupatta and palazzo', 'fashion'],
    ['Saree with Blouse Piece', 2999, 'ready-to-drape festive saree', 'one'],
    ['Block Heel Sandals', 1499, 'comfortable block heels for all-day wear', 'footwear'],
    ['Strappy Stiletto Heels', 1999, 'evening stilettos with ankle strap', 'footwear'],
    ['Running Shoes', 2799, 'cushioned daily trainers', 'footwear'],
    ['High-Waist Leggings', 999, 'squat-proof gym and yoga leggings', 'fashion'],
    ['Denim Jacket', 1899, 'classic trucker denim jacket', 'fashion'],
    ['Handbag Tote', 1699, 'structured everyday tote with zip', 'one'],
    ['Pleated Wide-Leg Trousers', 1399, 'tailored wide-leg office trousers', 'fashion'],
    ['Cotton Night Suit Set', 1199, 'soft cotton pyjama set', 'fashion'],
    ['Embroidered Ethnic Gown', 3999, 'floor-length festive gown', 'fashion'],
  ],
  men: [
    ['Slim Fit Cotton Shirt', 1299, 'wrinkle-resistant formal shirt', 'fashion'],
    ['Checked Casual Shirt', 1199, 'flannel check weekend shirt', 'fashion'],
    ['Crew Neck T-Shirt', 699, 'heavyweight cotton crew tee', 'fashion'],
    ['Polo T-Shirt', 999, 'pique polo with ribbed collar', 'fashion'],
    ['Slim Fit Jeans', 1699, 'stretch slim denim', 'fashion'],
    ['Chino Trousers', 1499, 'tapered cotton chinos', 'fashion'],
    ['Wool Blend Jacket', 3499, 'structured winter jacket', 'fashion'],
    ['Hooded Sweatshirt', 1399, 'fleece-lined pullover hoodie', 'fashion'],
    ['Running Shoes', 2999, 'responsive foam daily trainers', 'footwear'],
    ['Trail Sneakers', 4499, 'grippy trail running shoes', 'footwear'],
    ['Formal Leather Shoes', 2499, 'polished derby formal shoes', 'footwear'],
    ['Kurta Pyjama Set', 1799, 'festive cotton kurta set', 'fashion'],
    ['Cargo Shorts', 999, 'six-pocket cotton cargo shorts', 'fashion'],
    ['Track Pants', 1099, 'dry-fit training track pants', 'fashion'],
    ['Merino Crew Sweater', 2299, 'fine-knit merino sweater', 'fashion'],
    ['Analog Wrist Watch', 1999, 'minimal dial leather-strap watch', 'one'],
  ],
  electronics: [
    ['Wireless Earbuds with Case', 1999, 'ENC calls, fast-charge case', 'one'],
    ['Smartwatch AMOLED', 3499, 'Bluetooth calling, SpO2 and sleep tracking', 'one'],
    ['Noise Cancelling Headphones', 5999, 'ANC over-ear with 60-hour battery', 'one'],
    ['Bluetooth Party Speaker', 2999, 'deep-bass portable speaker, IPX7', 'one'],
    ['Smartphone 5G', 18999, '120Hz display, 5G, fast charging', 'storage'],
    ['Tablet Wi-Fi', 15999, '11-inch tablet for study and streaming', 'storage'],
    ['Laptop Thin and Light', 52990, '16GB RAM, SSD, backlit keyboard', 'storage'],
    ['Mechanical Gaming Keyboard', 3499, 'hot-swap switches, RGB', 'one'],
    ['Wireless Mouse', 1299, 'silent-click ergonomic mouse', 'one'],
    ['Power Bank 20000mAh', 1599, '22.5W fast charging, Type-C', 'one'],
    ['Fast Charger 65W GaN', 1499, 'dual-port GaN fast charger', 'pack'],
    ['Smart TV 4K', 32999, 'Dolby Vision, hands-free voice', 'one'],
    ['Air Purifier HEPA', 8999, 'HEPA-13 purifier for bedrooms', 'one'],
    ['Robot Vacuum Cleaner', 18999, 'mapping vacuum with mop', 'one'],
    ['DSLR-Style Mirrorless Camera', 58990, '24MP, 4K video, kit lens', 'one'],
    ['USB-C Hub 7-in-1', 1999, 'HDMI, SD card and USB 3.0 hub', 'pack'],
  ],
  fitness: [
    ['Whey Protein Isolate', 2899, '27g protein per scoop, low sugar', 'weight'],
    ['Creatine Monohydrate', 999, 'micronised creatine for strength', 'weight'],
    ['Adjustable Dumbbell Set', 3999, 'space-saving adjustable dumbbells', 'weight'],
    ['Anti-Skid Yoga Mat 6mm', 899, 'extra-thick cushioned yoga mat', 'one'],
    ['Resistance Bands Set', 699, 'five-level loop bands with bag', 'pack'],
    ['Gym Duffel Bag', 1299, 'shoe compartment training duffel', 'one'],
    ['Protein Bars', 899, '20g protein snack bars', 'pack'],
    ['Mass Gainer', 2199, 'high-calorie gainer with enzymes', 'weight'],
    ['Foam Roller', 799, 'deep-tissue recovery roller', 'one'],
    ['Kettlebell Cast Iron', 1499, 'powder-coated single-piece kettlebell', 'weight'],
    ['Pull-Up Bar Doorway', 1199, 'no-screw doorway pull-up bar', 'one'],
    ['Smart Body Scale', 1499, 'BMI and body-fat smart scale', 'one'],
    ['Shaker Bottle 700ml', 399, 'leak-proof gym shaker with mixer ball', 'pack'],
    ['Weight Lifting Belt', 999, 'leather powerlifting support belt', 'fashion'],
    ['Multivitamin Tablets', 599, 'daily multivitamin for active adults', 'pack'],
    ['Treadmill Foldable', 34999, 'foldable home treadmill with incline', 'one'],
  ],
  sporting: [
    ['Cricket Bat English Willow', 4999, 'mid-blade willow bat with cover', 'one'],
    ['Football Size 5', 999, 'machine-stitched training football', 'pack'],
    ['Badminton Racket', 1499, 'graphite lightweight racket', 'pack'],
    ['Tennis Racket', 3999, 'balanced head-light tennis racket', 'one'],
    ['Cycle Helmet', 1299, 'ventilated MTB helmet', 'fashion'],
    ['Trekking Backpack 50L', 2499, 'rain-cover hiking rucksack', 'one'],
    ['Camping Tent 3-Person', 3999, 'quick-pitch waterproof tent', 'one'],
    ['Skipping Rope Speed', 399, 'ball-bearing speed rope', 'pack'],
    ['Swimming Goggles', 599, 'anti-fog UV swim goggles', 'pack'],
    ['Table Tennis Bat Set', 899, 'two bats and balls combo', 'pack'],
    ['Basketball Indoor-Outdoor', 1199, 'deep-channel grip basketball', 'pack'],
    ['Fishing Rod Telescopic', 1699, 'carbon telescopic fishing rod', 'one'],
    ['Skateboard Complete', 2799, 'maple deck complete skateboard', 'one'],
    ['Dart Board Set', 999, 'bristle dartboard with six darts', 'pack'],
    ['Carrom Board Full Size', 1899, 'plywood carrom with coins and striker', 'one'],
    ['Chess Set Wooden', 1299, 'folding wooden chess board', 'one'],
  ],
  'food-drinks': [
    ['Air Fryer Digital', 5999, 'oil-free crisping with preset menus', 'one'],
    ['Electric Kettle Steel', 1299, 'rapid-boil stainless kettle', 'volume'],
    ['Coffee Mug Ceramic', 499, 'stoneware everyday mug', 'pack'],
    ['Chef Knife Damascus', 2499, 'balanced chef knife, razor edge', 'one'],
    ['Cast Iron Dutch Oven', 3999, 'enamelled slow-cook pot', 'one'],
    ['Non-Stick Cookware Set', 2999, 'granite-coated pots and pans set', 'pack'],
    ['Mixer Grinder 750W', 3499, 'three-jar mixer for chutney and batter', 'one'],
    ['Cold Press Juicer', 4999, 'slow juicer, high yield', 'one'],
    ['Basmati Rice Premium', 899, 'long-grain aged basmati', 'weight'],
    ['Roasted Almonds', 699, 'crunchy roasted snack almonds', 'weight'],
    ['Filter Coffee Powder', 449, '80:20 chicory blend filter coffee', 'weight'],
    ['Green Tea Bags', 349, 'antioxidant green tea', 'pack'],
    ['Olive Oil Extra Virgin', 799, 'cold-pressed cooking olive oil', 'volume'],
    ['Dinner Set Ceramic 18-Piece', 2499, 'glazed ceramic dinner service', 'pack'],
    ['Water Bottle Steel 1L', 699, 'vacuum-insulated steel bottle', 'pack'],
    ['Induction Cooktop', 2799, 'feather-touch induction with presets', 'one'],
  ],
  home: [
    ['Cotton Bedsheet King', 1499, 'breathable cotton bedsheet with pillow covers', 'one'],
    ['Scented Candle Jar', 599, 'hand-poured soy candle', 'pack'],
    ['Table Lamp Warm Light', 1699, 'fabric-shade bedside lamp', 'one'],
    ['Ceramic Vase Set', 999, 'matte ceramic vases for pampas and flowers', 'pack'],
    ['Wall Clock Silent', 899, 'no-tick minimalist wall clock', 'one'],
    ['Bath Towel Cotton', 649, 'quick-dry waffle bath towel', 'pack'],
    ['Cushion Covers Set', 799, 'printed cushion covers with zips', 'pack'],
    ['Area Rug Vintage', 3499, 'low-pile vintage living-room rug', 'one'],
    ['Accent Chair Boucle', 8999, 'curved boucle accent chair', 'one'],
    ['Sofa 3-Seater Fabric', 24999, 'deep-seat family sofa', 'one'],
    ['Storage Organizer Boxes', 899, 'foldable wardrobe storage boxes', 'pack'],
    ['Blackout Curtains Pair', 1299, 'thermal blackout curtains with eyelets', 'pack'],
    ['LED Strip Lights RGB', 999, 'app-control ambient strip lights', 'one'],
    ['Humidifier Ultrasonic', 1799, 'cool-mist bedroom humidifier', 'volume'],
    ['Dinnerware Bowl Set', 1199, 'stackable ceramic bowls', 'pack'],
    ['Laundry Basket Foldable', 699, 'breathable foldable laundry hamper', 'pack'],
  ],
  'pet-supplies': [
    ['Dog Food Dry Adult', 1899, 'protein-rich complete dog food', 'weight'],
    ['Cat Food Dry Indoor', 1299, 'hairball-control indoor cat food', 'weight'],
    ['Pet Bed Orthopedic', 1699, 'memory-foam washable pet bed', 'one'],
    ['Dog Collar Leather', 599, 'adjustable padded dog collar', 'fashion'],
    ['Dog Leash Reflective', 499, 'reflective night-walk leash', 'one'],
    ['Cat Scratcher Post', 999, 'sisal scratching post with toy', 'one'],
    ['Pet Shampoo Oatmeal', 449, 'gentle oatmeal pet shampoo', 'volume'],
    ['Pet Carrier Travel Bag', 1499, 'airline-style ventilated carrier', 'one'],
    ['Dog Treats Training', 399, 'bite-size training rewards', 'weight'],
    ['Cat Litter Clumping', 699, 'odour-lock clumping litter', 'weight'],
    ['Aquarium Filter Pump', 899, 'quiet internal aquarium filter', 'one'],
    ['Bird Seed Mix', 349, 'fortified seed mix for small birds', 'weight'],
    ['Pet Water Fountain', 1799, 'filtered recirculating water fountain', 'volume'],
    ['Dog Toy Rope Chew', 299, 'dental rope chew toy', 'pack'],
    ['Pet Nail Clipper', 349, 'safety-guard nail clipper', 'pack'],
    ['Fish Tank LED Light', 799, 'full-spectrum aquarium light', 'one'],
  ],
  'baby-toddler': [
    ['Baby Onesie Cotton Set', 899, 'soft organic cotton onesies', 'age'],
    ['Baby Romper Printed', 699, 'snap-button everyday romper', 'age'],
    ['Kids T-Shirt Cotton', 549, 'breathable kids graphic tee', 'age'],
    ['Baby Blanket Muslin', 799, 'double-layer muslin swaddle blanket', 'pack'],
    ['Feeding Bottle Anti-Colic', 449, 'BPA-free anti-colic bottle', 'volume'],
    ['Baby Diapers Pant Style', 999, '12-hour absorbency diaper pants', 'pack'],
    ['Baby Wipes Gentle', 299, 'alcohol-free gentle wipes', 'pack'],
    ['Stroller Foldable', 6999, 'one-hand fold travel stroller', 'one'],
    ['Baby Carrier Ergonomic', 1999, 'hip-seat ergonomic carrier', 'one'],
    ['Kids Shoes Velcro', 999, 'lightweight velcro school shoes', 'footwear'],
    ['Baby Bath Tub', 899, 'anti-slip folding bath tub', 'one'],
    ['Soft Plush Toy', 599, 'cuddly washable plush friend', 'one'],
    ['Kids Water Bottle Sipper', 399, 'leak-proof school sipper', 'volume'],
    ['Baby Lotion Gentle', 349, 'pediatrician-approved baby lotion', 'volume'],
    ['Learning Blocks Set', 799, 'colourful stacking learning blocks', 'pack'],
    ['Kids Backpack Cartoon', 899, 'lightweight padded school backpack', 'one'],
  ],
  'toys-games': [
    ['Jigsaw Puzzle 1000 Pieces', 799, 'detailed art jigsaw with poster', 'one'],
    ['Wooden Brain Teaser Puzzle', 499, 'interlocking wooden logic puzzle', 'pack'],
    ['Remote Control Car', 1499, 'rechargeable stunt RC car', 'one'],
    ['Building Blocks Set', 1299, 'creative construction blocks', 'pack'],
    ['Board Game Family', 999, 'fast family strategy board game', 'one'],
    ['Plush Teddy Bear', 699, 'super-soft huggable teddy', 'one'],
    ['Water Gun Blaster', 599, 'long-range summer water blaster', 'pack'],
    ['Drone with Camera Foldable', 4999, 'foldable camera drone for beginners', 'one'],
    ['Art Craft Kit Kids', 899, 'colours, clay and craft supplies kit', 'pack'],
    ['Toy Kitchen Set', 1799, 'pretend-play kitchen with accessories', 'one'],
    ['Magic Cube Speed', 399, 'smooth-turning speed cube', 'pack'],
    ['Card Game Party', 349, 'quick party card game', 'pack'],
    ['Toy Train Set Electric', 1999, 'battery train with tracks', 'one'],
    ['Doll House Furniture Set', 1499, 'miniature dollhouse rooms set', 'pack'],
    ['Outdoor Swing Seat', 1299, 'sturdy garden swing seat', 'one'],
    ['STEM Robot Kit', 2499, 'build-and-code robot kit', 'one'],
  ],
};

export const MARKETPLACE_CATEGORIES = Object.keys(ARCHETYPES);
export const ARCHETYPE_COUNT = Object.values(ARCHETYPES).reduce((n, a) => n + a.length, 0);
export const VARIANTS_PER_TYPE = VARIANT_COLOURS.length * 6; // 72

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; };

/**
 * Build variant listings for one category (or all). Deterministic:
 * same input, same listings, prices and ids — stable for cart/wishlist.
 * `ctx` supplies merchant routing from storefront.js to avoid a cycle.
 */
export function buildVariantListings(ctx, categoryId = null) {
  const out = [];
  for (const [catId, types] of Object.entries(ARCHETYPES)) {
    if (categoryId && catId !== categoryId) continue;
    const merchant = ctx.merchantByCategory[catId] || 'Amazon';
    const marketplaces = ctx.marketplacesByCategory[catId] || ['Amazon'];
    const byType = types.map(() => []);
    types.forEach(([name, base, detail, axis], typeIdx) => {
      const sizes = SIZES[axis] || SIZES.one;
      for (const colour of VARIANT_COLOURS) {
        const image = `/coshop/products/unique/${catId}-${slugify(name)}-${slugify(colour)}.webp`;
        sizes.forEach((size, sizeIdx) => {
          const title = `${name} — ${colour}, ${size}`;
          const id = `var-${catId}-${slugify(name)}-${slugify(colour)}-${slugify(size)}`;
          const priceValue = Math.max(99, Math.round((base * (0.82 + hash(id) * 0.45)) / 10) * 10 - 1);
          const query = `${name} ${colour} ${size}`.replace(/,|—/g, ' ');
          byType[typeIdx].push({
            id, title, brand: `${merchant} Picks`, price: priceValue, priceValue,
            image, thumbnail: image, category: catId,
            // Product-specific framing of the HD style photo per variant.
            imagePosition: `${20 + sizeIdx * 12}% ${30 + (sizeIdx % 3) * 20}%`,
            imageFilter: `brightness(${0.96 + sizeIdx * 0.02}) saturate(${0.94 + sizeIdx * 0.03})`,
            categoryLabel: ctx.categoryLabel(catId), compartment: name,
            subcategory: name, variant: `${colour} · ${size}`,
            listingType: 'variant', rating: null,
            description: `${detail[0].toUpperCase()}${detail.slice(1)} in ${colour} (${size}). Variant pick — style photo shown; check the exact listing, live price and delivery on ${merchant}.`,
            retailerName: merchant, merchant,
            affiliateUrl: merchantAffiliateLink(merchant, query, `coshop-${catId}`),
            offers: marketplaces.map((m) => ({
              merchant: m,
              priceValue: m === merchant ? priceValue : null,
              affiliateUrl: merchantAffiliateLink(m, query, `coshop-${catId}-${m.toLowerCase()}`),
            })),
            searchText: `${title} ${name} ${colour} ${size} ${catId} ${merchant}`.toLowerCase(),
          });
        });
      }
    });
    // Order by size round, then colour, then type: the first 192 listings
    // (16 types x 12 colours) all carry different image files, so every
    // 48-card catalogue page shows 48 different photos — never the same
    // image repeated like the old shared style-photo shelf.
    for (let sizeIdx = 0; sizeIdx < 6; sizeIdx++) {
      for (let colourIdx = 0; colourIdx < VARIANT_COLOURS.length; colourIdx++) {
        for (const list of byType) {
          const item = list[colourIdx * 6 + sizeIdx];
          if (item) out.push(item);
        }
      }
    }
  }
  return out;
}
