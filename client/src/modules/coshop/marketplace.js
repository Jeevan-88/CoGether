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

const HD = '/coshop/products/hd/';
const P = '/coshop/products/';
// [type name, indicative base price ₹, style photo, detail, size axis]
const ARCHETYPES = {
  beauty: [
    ['Vitamin C Face Serum', 899, `${P}glow-serum-propolis-niacinamide-1-front.webp`, 'brightening daily serum for glow and even tone', 'volume'],
    ['Niacinamide Moisturizer Cream', 649, `${P}dynasty-cream-1-front.webp`, 'barrier-repair cream for dry and combination skin', 'volume'],
    ['Gentle Foaming Face Wash', 399, `${P}green-plum-refreshing-cleanser-1-front-2.webp`, 'low-pH daily cleanser, sulphate-free', 'volume'],
    ['Cleansing Balm Makeup Remover', 799, `${P}radiance-cleansing-balm-1-front.webp`, 'melts sunscreen and makeup without stripping', 'volume'],
    ['Matte Lipstick', 499, `${HD}lipstick.jpg`, 'long-wear matte colour, non-drying formula', 'one'],
    ['Waterproof Kajal Eye Pencil', 299, `${HD}lipstick.jpg`, 'smudge-proof intense black kajal', 'pack'],
    ['Sunscreen SPF 50 PA++++', 549, `${P}ginseng-essence-water-1-front-2.webp`, 'no white cast gel sunscreen for Indian summers', 'volume'],
    ['Hair Repair Shampoo', 449, `${P}Peppermint_Soap_Brick_Front_80395f59-31aa-4751-9333-956ee20940fc.png`, 'keratin shampoo for frizz and breakage', 'volume'],
    ['Argan Hair Oil Serum', 599, `${P}glow-serum-propolis-niacinamide-1-front.webp`, 'leave-in shine serum for split ends', 'volume'],
    ['Clay Face Mask', 349, `${P}dynasty-cream-1-front.webp`, 'weekly detox mask for oily T-zone', 'weight'],
    ['Liquid Foundation', 749, `${HD}lipstick.jpg`, 'buildable medium coverage, dewy finish', 'one'],
    ['Makeup Brush Set 12-Piece', 999, `${HD}lipstick.jpg`, 'soft synthetic brushes with pouch', 'pack'],
    ['Perfume Eau de Parfum', 1499, `${P}012026CloudSetLooseMiniVessel.jpg`, 'long-lasting evening fragrance', 'volume'],
    ['Body Lotion Shea Butter', 429, `${P}dynasty-cream-1-front.webp`, '48-hour moisture for dry skin', 'volume'],
    ['Under-Eye Cream', 699, `${P}ginseng-essence-water-1-front-2.webp`, 'caffeine cream for dark circles and puffiness', 'volume'],
    ['Nail Polish Gel Finish', 249, `${HD}lipstick.jpg`, 'chip-resistant glossy nail colour', 'pack'],
  ],
  women: [
    ['Floral Midi Dress', 1799, `${HD}dress.jpg`, 'flowy summer midi with smocked bodice', 'fashion'],
    ['Satin Slip Evening Dress', 2499, `${HD}dress.jpg`, 'bias-cut satin dress for evenings', 'fashion'],
    ['High-Waist Skinny Jeans', 1599, `${P}packshot_men_jeans.jpg`, 'stretch denim, ankle length', 'fashion'],
    ['Oversized Cotton T-Shirt', 799, `${P}GUIZIO_APRIL15_ECOM0445_6874029a-7530-48c4-a4bd-4d492e54d8ae.jpg`, 'breathable oversized everyday tee', 'fashion'],
    ['Ribbed Knit Top', 1099, `${P}Grain_TankAir_StudioTank_Milk_PDP_1.jpg`, 'fitted ribbed top, layering essential', 'fashion'],
    ['Anarkali Kurta Set', 2199, `${HD}dress.jpg`, 'festive kurta with dupatta and palazzo', 'fashion'],
    ['Saree with Blouse Piece', 2999, `${HD}dress.jpg`, 'ready-to-drape festive saree', 'one'],
    ['Block Heel Sandals', 1499, `${HD}heels.jpg`, 'comfortable block heels for all-day wear', 'footwear'],
    ['Strappy Stiletto Heels', 1999, `${HD}heels.jpg`, 'evening stilettos with ankle strap', 'footwear'],
    ['Running Shoes', 2799, `${HD}sneakers.jpg`, 'cushioned daily trainers', 'footwear'],
    ['High-Waist Leggings', 999, `${P}20260710_ADANOLA_ECOMM_ML_LOOK_06_0050.jpg`, 'squat-proof gym and yoga leggings', 'fashion'],
    ['Denim Jacket', 1899, `${HD}jacket.jpg`, 'classic trucker denim jacket', 'fashion'],
    ['Handbag Tote', 1699, `${HD}dress.jpg`, 'structured everyday tote with zip', 'one'],
    ['Pleated Wide-Leg Trousers', 1399, `${P}FW25_RC-5587_BLACK_PANT_off_jp.jpg`, 'tailored wide-leg office trousers', 'fashion'],
    ['Cotton Night Suit Set', 1199, `${P}Grain_TankAir_StudioTank_Milk_PDP_1.jpg`, 'soft cotton pyjama set', 'fashion'],
    ['Embroidered Ethnic Gown', 3999, `${HD}dress.jpg`, 'floor-length festive gown', 'fashion'],
  ],
  men: [
    ['Slim Fit Cotton Shirt', 1299, `${P}packshot_men_shirt.jpg`, 'wrinkle-resistant formal shirt', 'fashion'],
    ['Checked Casual Shirt', 1199, `${P}packshot_men_shirt.jpg`, 'flannel check weekend shirt', 'fashion'],
    ['Crew Neck T-Shirt', 699, `${P}BM11202.549WHT_WHITE-FIELD-SPEC-90S-BOXY-HEAVY-TEE_White_47dd4ba3-cdb9-424a-b3bb-dd210a3adbbc.jpg`, 'heavyweight cotton crew tee', 'fashion'],
    ['Polo T-Shirt', 999, `${P}Unbound-Merino-Men-Merino-Crew-Neck-TShirt-Black-1.jpg`, 'pique polo with ribbed collar', 'fashion'],
    ['Slim Fit Jeans', 1699, `${P}packshot_men_jeans.jpg`, 'stretch slim denim', 'fashion'],
    ['Chino Trousers', 1499, `${P}FW25_RC-5587_BLACK_PANT_off_jp.jpg`, 'tapered cotton chinos', 'fashion'],
    ['Wool Blend Jacket', 3499, `${HD}jacket.jpg`, 'structured winter jacket', 'fashion'],
    ['Hooded Sweatshirt', 1399, `${HD}jacket.jpg`, 'fleece-lined pullover hoodie', 'fashion'],
    ['Running Shoes', 2999, `${HD}sneakers.jpg`, 'responsive foam daily trainers', 'footwear'],
    ['Trail Sneakers', 4499, `${HD}sneakers.jpg`, 'grippy trail running shoes', 'footwear'],
    ['Formal Leather Shoes', 2499, `${HD}sneakers.jpg`, 'polished derby formal shoes', 'footwear'],
    ['Kurta Pyjama Set', 1799, `${P}packshot_men_shirt.jpg`, 'festive cotton kurta set', 'fashion'],
    ['Cargo Shorts', 999, `${P}FW25_RC-5587_BLACK_PANT_off_jp.jpg`, 'six-pocket cotton cargo shorts', 'fashion'],
    ['Track Pants', 1099, `${P}FW25_RC-5587_BLACK_PANT_off_jp.jpg`, 'dry-fit training track pants', 'fashion'],
    ['Merino Crew Sweater', 2299, `${P}20260326_WP_00231_SignatureCrewNeckTee_NaturalWhite-LR.jpg`, 'fine-knit merino sweater', 'fashion'],
    ['Analog Wrist Watch', 1999, `${HD}gadgets.webp`, 'minimal dial leather-strap watch', 'one'],
  ],
  electronics: [
    ['Wireless Earbuds with Case', 1999, `${HD}gadgets.webp`, 'ENC calls, fast-charge case', 'one'],
    ['Smartwatch AMOLED', 3499, `${HD}gadgets.webp`, 'Bluetooth calling, SpO2 and sleep tracking', 'one'],
    ['Noise Cancelling Headphones', 5999, `${HD}headphones.jpg`, 'ANC over-ear with 60-hour battery', 'one'],
    ['Bluetooth Party Speaker', 2999, `${HD}headphones.jpg`, 'deep-bass portable speaker, IPX7', 'one'],
    ['Smartphone 5G', 18999, `${P}packshot_iphone_titanium.jpg`, '120Hz display, 5G, fast charging', 'storage'],
    ['Tablet Wi-Fi', 15999, `${P}packshot_creator_laptop.jpg`, '11-inch tablet for study and streaming', 'storage'],
    ['Laptop Thin and Light', 52990, `${P}packshot_creator_laptop.jpg`, '16GB RAM, SSD, backlit keyboard', 'storage'],
    ['Mechanical Gaming Keyboard', 3499, `${P}packshot_creator_laptop.jpg`, 'hot-swap switches, RGB', 'one'],
    ['Wireless Mouse', 1299, `${HD}gadgets.webp`, 'silent-click ergonomic mouse', 'one'],
    ['Power Bank 20000mAh', 1599, `${HD}gadgets.webp`, '22.5W fast charging, Type-C', 'one'],
    ['Fast Charger 65W GaN', 1499, `${HD}gadgets.webp`, 'dual-port GaN fast charger', 'pack'],
    ['Smart TV 4K', 32999, `${P}packshot_creator_laptop.jpg`, 'Dolby Vision, hands-free voice', 'one'],
    ['Air Purifier HEPA', 8999, `${HD}homeware.webp`, 'HEPA-13 purifier for bedrooms', 'one'],
    ['Robot Vacuum Cleaner', 18999, `${HD}homeware.webp`, 'mapping vacuum with mop', 'one'],
    ['DSLR-Style Mirrorless Camera', 58990, `${P}packshot_iphone_camera.jpg`, '24MP, 4K video, kit lens', 'one'],
    ['USB-C Hub 7-in-1', 1999, `${HD}gadgets.webp`, 'HDMI, SD card and USB 3.0 hub', 'pack'],
  ],
  fitness: [
    ['Whey Protein Isolate', 2899, `${P}packshot_gym_protein.jpg`, '27g protein per scoop, low sugar', 'weight'],
    ['Creatine Monohydrate', 999, `${P}packshot_gym_protein.jpg`, 'micronised creatine for strength', 'weight'],
    ['Adjustable Dumbbell Set', 3999, `${HD}fitness.webp`, 'space-saving adjustable dumbbells', 'weight'],
    ['Anti-Skid Yoga Mat 6mm', 899, `${HD}fitness.webp`, 'extra-thick cushioned yoga mat', 'one'],
    ['Resistance Bands Set', 699, `${HD}fitness.webp`, 'five-level loop bands with bag', 'pack'],
    ['Gym Duffel Bag', 1299, `${HD}fitness.webp`, 'shoe compartment training duffel', 'one'],
    ['Protein Bars', 899, `${P}packshot_gym_protein.jpg`, '20g protein snack bars', 'pack'],
    ['Mass Gainer', 2199, `${P}packshot_gym_protein.jpg`, 'high-calorie gainer with enzymes', 'weight'],
    ['Foam Roller', 799, `${HD}fitness.webp`, 'deep-tissue recovery roller', 'one'],
    ['Kettlebell Cast Iron', 1499, `${HD}fitness.webp`, 'powder-coated single-piece kettlebell', 'weight'],
    ['Pull-Up Bar Doorway', 1199, `${HD}fitness.webp`, 'no-screw doorway pull-up bar', 'one'],
    ['Smart Body Scale', 1499, `${HD}gadgets.webp`, 'BMI and body-fat smart scale', 'one'],
    ['Shaker Bottle 700ml', 399, `${P}packshot_gym_protein.jpg`, 'leak-proof gym shaker with mixer ball', 'pack'],
    ['Weight Lifting Belt', 999, `${HD}fitness.webp`, 'leather powerlifting support belt', 'fashion'],
    ['Multivitamin Tablets', 599, `${P}packshot_gym_protein.jpg`, 'daily multivitamin for active adults', 'pack'],
    ['Treadmill Foldable', 34999, `${HD}fitness.webp`, 'foldable home treadmill with incline', 'one'],
  ],
  sporting: [
    ['Cricket Bat English Willow', 4999, `${HD}sneakers.jpg`, 'mid-blade willow bat with cover', 'one'],
    ['Football Size 5', 999, `${HD}sneakers.jpg`, 'machine-stitched training football', 'pack'],
    ['Badminton Racket', 1499, `${HD}fitness.webp`, 'graphite lightweight racket', 'pack'],
    ['Tennis Racket', 3999, `${HD}fitness.webp`, 'balanced head-light tennis racket', 'one'],
    ['Cycle Helmet', 1299, `${HD}fitness.webp`, 'ventilated MTB helmet', 'fashion'],
    ['Trekking Backpack 50L', 2499, `${HD}fitness.webp`, 'rain-cover hiking rucksack', 'one'],
    ['Camping Tent 3-Person', 3999, `${HD}fitness.webp`, 'quick-pitch waterproof tent', 'one'],
    ['Skipping Rope Speed', 399, `${HD}fitness.webp`, 'ball-bearing speed rope', 'pack'],
    ['Swimming Goggles', 599, `${HD}gadgets.webp`, 'anti-fog UV swim goggles', 'pack'],
    ['Table Tennis Bat Set', 899, `${HD}fitness.webp`, 'two bats and balls combo', 'pack'],
    ['Basketball Indoor-Outdoor', 1199, `${HD}sneakers.jpg`, 'deep-channel grip basketball', 'pack'],
    ['Fishing Rod Telescopic', 1699, `${HD}fitness.webp`, 'carbon telescopic fishing rod', 'one'],
    ['Skateboard Complete', 2799, `${HD}sneakers.jpg`, 'maple deck complete skateboard', 'one'],
    ['Dart Board Set', 999, `${HD}puzzle.jpg`, 'bristle dartboard with six darts', 'pack'],
    ['Carrom Board Full Size', 1899, `${HD}puzzle.jpg`, 'plywood carrom with coins and striker', 'one'],
    ['Chess Set Wooden', 1299, `${HD}puzzle.jpg`, 'folding wooden chess board', 'one'],
  ],
  'food-drinks': [
    ['Air Fryer Digital', 5999, `${HD}kitchen.webp`, 'oil-free crisping with preset menus', 'one'],
    ['Electric Kettle Steel', 1299, `${P}Web_PDP_Stagg_Stovetop_MB.png`, 'rapid-boil stainless kettle', 'volume'],
    ['Coffee Mug Ceramic', 499, `${P}Web_PDP_CarterMoveMug-16oz_Sienna_2.png`, 'stoneware everyday mug', 'pack'],
    ['Chef Knife Damascus', 2499, `${P}Misen2-Web-PDP-Misenware-Small-6-Gallery-1.png`, 'balanced chef knife, razor edge', 'one'],
    ['Cast Iron Dutch Oven', 3999, `${P}Misen2-Web-PDP-Misenware-Medium-6-Gallery-1.png`, 'enamelled slow-cook pot', 'one'],
    ['Non-Stick Cookware Set', 2999, `${HD}kitchen.webp`, 'granite-coated pots and pans set', 'pack'],
    ['Mixer Grinder 750W', 3499, `${HD}kitchen.webp`, 'three-jar mixer for chutney and batter', 'one'],
    ['Cold Press Juicer', 4999, `${HD}kitchen.webp`, 'slow juicer, high yield', 'one'],
    ['Basmati Rice Premium', 899, `${P}Whisps_2.12oz_Cheddar_088231413202_FRONT_2365x2365_92962833-788d-4f8d-88c7-0839012e92ad.png`, 'long-grain aged basmati', 'weight'],
    ['Roasted Almonds', 699, `${P}Whisps_2.12oz_Cheddar_088231413202_FRONT_2365x2365_92962833-788d-4f8d-88c7-0839012e92ad.png`, 'crunchy roasted snack almonds', 'weight'],
    ['Filter Coffee Powder', 449, `${HD}kitchen.webp`, '80:20 chicory blend filter coffee', 'weight'],
    ['Green Tea Bags', 349, `${P}Web_PDP_CarterMoveMug-16oz_Sienna_2.png`, 'antioxidant green tea', 'pack'],
    ['Olive Oil Extra Virgin', 799, `${P}Atmos-Vacuum-Canister-01-clear-glass-bundle-01.png`, 'cold-pressed cooking olive oil', 'volume'],
    ['Dinner Set Ceramic 18-Piece', 2499, `${HD}homeware.webp`, 'glazed ceramic dinner service', 'pack'],
    ['Water Bottle Steel 1L', 699, `${P}Web_PDP_CarterMoveMug-16oz_Sienna_2.png`, 'vacuum-insulated steel bottle', 'pack'],
    ['Induction Cooktop', 2799, `${P}packshot_kitchen_stove.jpg`, 'feather-touch induction with presets', 'one'],
  ],
  home: [
    ['Cotton Bedsheet King', 1499, `${P}CZ_Linen_Bedding_French_Blue_01_Sheet_Set_e872ba82-953b-4ecd-a0e7-93e2dfee5509.jpg`, 'breathable cotton bedsheet with pillow covers', 'one'],
    ['Scented Candle Jar', 599, `${P}Tomato_Candle_Front_8oz_35c207ac-da46-47bc-91c4-c545072c0e88.png`, 'hand-poured soy candle', 'pack'],
    ['Table Lamp Warm Light', 1699, `${HD}homeware.webp`, 'fabric-shade bedside lamp', 'one'],
    ['Ceramic Vase Set', 999, `${HD}homeware.webp`, 'matte ceramic vases for pampas and flowers', 'pack'],
    ['Wall Clock Silent', 899, `${HD}homeware.webp`, 'no-tick minimalist wall clock', 'one'],
    ['Bath Towel Cotton', 649, `${P}Imabari_Waffle_Towel_Indigo_2.jpg`, 'quick-dry waffle bath towel', 'pack'],
    ['Cushion Covers Set', 799, `${HD}homeware.webp`, 'printed cushion covers with zips', 'pack'],
    ['Area Rug Vintage', 3499, `${P}1-RP3X5-1ove-premium-rug-pad_f9ba76d5-8b46-46a3-be3d-15577e37153e.jpg`, 'low-pile vintage living-room rug', 'one'],
    ['Accent Chair Boucle', 8999, `${P}packshot_home_swing.jpg`, 'curved boucle accent chair', 'one'],
    ['Sofa 3-Seater Fabric', 24999, `${P}packshot_home_couch.jpg`, 'deep-seat family sofa', 'one'],
    ['Storage Organizer Boxes', 899, `${HD}homeware.webp`, 'foldable wardrobe storage boxes', 'pack'],
    ['Blackout Curtains Pair', 1299, `${HD}homeware.webp`, 'thermal blackout curtains with eyelets', 'pack'],
    ['LED Strip Lights RGB', 999, `${HD}gadgets.webp`, 'app-control ambient strip lights', 'one'],
    ['Humidifier Ultrasonic', 1799, `${HD}homeware.webp`, 'cool-mist bedroom humidifier', 'volume'],
    ['Dinnerware Bowl Set', 1199, `${HD}homeware.webp`, 'stackable ceramic bowls', 'pack'],
    ['Laundry Basket Foldable', 699, `${HD}homeware.webp`, 'breathable foldable laundry hamper', 'pack'],
  ],
  'pet-supplies': [
    ['Dog Food Dry Adult', 1899, `${HD}pet.jpg`, 'protein-rich complete dog food', 'weight'],
    ['Cat Food Dry Indoor', 1299, `${HD}pet.jpg`, 'hairball-control indoor cat food', 'weight'],
    ['Pet Bed Orthopedic', 1699, `${HD}pet.jpg`, 'memory-foam washable pet bed', 'one'],
    ['Dog Collar Leather', 599, `${HD}pet.jpg`, 'adjustable padded dog collar', 'fashion'],
    ['Dog Leash Reflective', 499, `${HD}pet.jpg`, 'reflective night-walk leash', 'one'],
    ['Cat Scratcher Post', 999, `${HD}pet.jpg`, 'sisal scratching post with toy', 'one'],
    ['Pet Shampoo Oatmeal', 449, `${HD}pet.jpg`, 'gentle oatmeal pet shampoo', 'volume'],
    ['Pet Carrier Travel Bag', 1499, `${P}DOG-DG-MF-sweet-treats_fold.webp`, 'airline-style ventilated carrier', 'one'],
    ['Dog Treats Training', 399, `${P}DOG-DG-MF-sweet-treats_fold.webp`, 'bite-size training rewards', 'weight'],
    ['Cat Litter Clumping', 699, `${HD}pet.jpg`, 'odour-lock clumping litter', 'weight'],
    ['Aquarium Filter Pump', 899, `${HD}pet.jpg`, 'quiet internal aquarium filter', 'one'],
    ['Bird Seed Mix', 349, `${HD}pet.jpg`, 'fortified seed mix for small birds', 'weight'],
    ['Pet Water Fountain', 1799, `${HD}pet.jpg`, 'filtered recirculating water fountain', 'volume'],
    ['Dog Toy Rope Chew', 299, `${HD}pet.jpg`, 'dental rope chew toy', 'pack'],
    ['Pet Nail Clipper', 349, `${HD}pet.jpg`, 'safety-guard nail clipper', 'pack'],
    ['Fish Tank LED Light', 799, `${HD}gadgets.webp`, 'full-spectrum aquarium light', 'one'],
  ],
  'baby-toddler': [
    ['Baby Onesie Cotton Set', 899, `${HD}baby.jpg`, 'soft organic cotton onesies', 'age'],
    ['Baby Romper Printed', 699, `${HD}baby.jpg`, 'snap-button everyday romper', 'age'],
    ['Kids T-Shirt Cotton', 549, `${HD}baby.jpg`, 'breathable kids graphic tee', 'age'],
    ['Baby Blanket Muslin', 799, `${HD}baby.jpg`, 'double-layer muslin swaddle blanket', 'pack'],
    ['Feeding Bottle Anti-Colic', 449, `${HD}baby.jpg`, 'BPA-free anti-colic bottle', 'volume'],
    ['Baby Diapers Pant Style', 999, `${HD}baby.jpg`, '12-hour absorbency diaper pants', 'pack'],
    ['Baby Wipes Gentle', 299, `${HD}baby.jpg`, 'alcohol-free gentle wipes', 'pack'],
    ['Stroller Foldable', 6999, `${HD}baby.jpg`, 'one-hand fold travel stroller', 'one'],
    ['Baby Carrier Ergonomic', 1999, `${HD}baby.jpg`, 'hip-seat ergonomic carrier', 'one'],
    ['Kids Shoes Velcro', 999, `${HD}sneakers.jpg`, 'lightweight velcro school shoes', 'footwear'],
    ['Baby Bath Tub', 899, `${HD}baby.jpg`, 'anti-slip folding bath tub', 'one'],
    ['Soft Plush Toy', 599, `${HD}baby.jpg`, 'cuddly washable plush friend', 'one'],
    ['Kids Water Bottle Sipper', 399, `${HD}baby.jpg`, 'leak-proof school sipper', 'volume'],
    ['Baby Lotion Gentle', 349, `${HD}baby.jpg`, 'pediatrician-approved baby lotion', 'volume'],
    ['Learning Blocks Set', 799, `${HD}puzzle.jpg`, 'colourful stacking learning blocks', 'pack'],
    ['Kids Backpack Cartoon', 899, `${HD}baby.jpg`, 'lightweight padded school backpack', 'one'],
  ],
  'toys-games': [
    ['Jigsaw Puzzle 1000 Pieces', 799, `${HD}puzzle.jpg`, 'detailed art jigsaw with poster', 'one'],
    ['Wooden Brain Teaser Puzzle', 499, `${HD}puzzle.jpg`, 'interlocking wooden logic puzzle', 'pack'],
    ['Remote Control Car', 1499, `${HD}puzzle.jpg`, 'rechargeable stunt RC car', 'one'],
    ['Building Blocks Set', 1299, `${HD}puzzle.jpg`, 'creative construction blocks', 'pack'],
    ['Board Game Family', 999, `${HD}puzzle.jpg`, 'fast family strategy board game', 'one'],
    ['Plush Teddy Bear', 699, `${HD}baby.jpg`, 'super-soft huggable teddy', 'one'],
    ['Water Gun Blaster', 599, `${HD}puzzle.jpg`, 'long-range summer water blaster', 'pack'],
    ['Drone with Camera Foldable', 4999, `${HD}gadgets.webp`, 'foldable camera drone for beginners', 'one'],
    ['Art Craft Kit Kids', 899, `${HD}puzzle.jpg`, 'colours, clay and craft supplies kit', 'pack'],
    ['Toy Kitchen Set', 1799, `${HD}kitchen.webp`, 'pretend-play kitchen with accessories', 'one'],
    ['Magic Cube Speed', 399, `${HD}puzzle.jpg`, 'smooth-turning speed cube', 'pack'],
    ['Card Game Party', 349, `${HD}puzzle.jpg`, 'quick party card game', 'pack'],
    ['Toy Train Set Electric', 1999, `${HD}puzzle.jpg`, 'battery train with tracks', 'one'],
    ['Doll House Furniture Set', 1499, `${HD}homeware.webp`, 'miniature dollhouse rooms set', 'pack'],
    ['Outdoor Swing Seat', 1299, `${P}packshot_home_swing.jpg`, 'sturdy garden swing seat', 'one'],
    ['STEM Robot Kit', 2499, `${HD}gadgets.webp`, 'build-and-code robot kit', 'one'],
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
    types.forEach(([name, base, image, detail, axis], typeIdx) => {
      const sizes = SIZES[axis] || SIZES.one;
      for (const colour of VARIANT_COLOURS) {
        for (const size of sizes) {
          const title = `${name} — ${colour}, ${size}`;
          const id = `var-${catId}-${slugify(name)}-${slugify(colour)}-${slugify(size)}`;
          const priceValue = Math.max(99, Math.round((base * (0.82 + hash(id) * 0.45)) / 10) * 10 - 1);
          const query = `${name} ${colour} ${size}`.replace(/,|—/g, ' ');
          byType[typeIdx].push({
            id, title, brand: `${merchant} Picks`, price: priceValue, priceValue,
            image, thumbnail: image, category: catId,
            // Product-specific framing of the HD style photo per variant.
            imagePosition: `${Math.round(hash(id + 'x') * 100)}% ${Math.round(hash(id + 'y') * 100)}%`,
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
        }
      }
    });
    // Interleave types so a catalogue page looks like a marketplace
    // (dress, heels, jeans, tee…) not 72 copies of one product.
    for (let i = 0; i < VARIANTS_PER_TYPE; i++) {
      for (const list of byType) if (list[i]) out.push(list[i]);
    }
  }
  return out;
}
