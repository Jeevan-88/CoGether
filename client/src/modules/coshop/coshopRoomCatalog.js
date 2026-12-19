/**
 * CoShop Modular 3D Architectural Villa & Compartment Catalog
 *
 * DROP-IN GUIDE FOR FUTURE 3D MODELS:
 * 1. Add your 3D mesh (.glb/.fbx/.obj) into a room inside `export_full_rooms_v2.py` with a unique
 *    prefix/name (e.g. `Elec_SmartWatch_01` or `Kitchen_AirFryer_01`) and re-export the room GLB.
 * 2. Append a new compartment object to that room's `compartments` array below with:
 *    - `match`: RegExp matching the mesh name in the GLB
 *    - `focusCamera`: `{ pos, lookAt, fov }` for smooth click-to-zoom 360° inspection
 *    - `product`: hero card with accurate image, price, retailerName & direct `affiliateUrl`
 *    - `suggestions`: strictly segregated companion items belonging ONLY to that compartment
 */

// No affiliate tag is configured yet (see affiliate.js placeholder config):
// links are plain Amazon.in links and earn no commission until Jeevan's
// approved Associates tag is added there.
import { amazonLink as amzLink } from './affiliate.js';

export const SHOWROOM_CATEGORIES = [
  {
    id: 'beauty',
    label: 'Beauty',
    fullName: 'Beauty',
    wingId: 'fashion-villa',
    roomUrl: '/coshop/rooms/room_closet.glb',
    bounds: { minX: -4.15, maxX: 1.95, minZ: -2.15, maxZ: 2.30 },
    skyColor: 0xc8c0b8,
    ambientTint: '#ec4899',
    camera: { pos: [0.35, 1.34, 1.88], lookAt: [1.82, 1.02, 1.32], fov: 44 },
    doorExit: { pos: [0.65, 1.38, 2.38], lookAt: [0.65, 1.18, 0.15] },
    doorEntry: { pos: [0.65, 1.38, 2.42], lookAt: [1.45, 1.02, 1.28] },
    compartments: [
      {
        id: 'beauty-elixirs',
        label: 'Skincare & Serums',
        match: /Beauty_Elixir/i,
        focusCamera: { pos: [0.85, 1.22, 1.56], lookAt: [1.78, 0.86, 1.13], fov: 30 },
        product: {
          id: 'boj-glow-serum',
          brand: 'Beauty of Joseon',
          title: 'Glow Serum Propolis + Niacinamide Elixir 30ml',
          price: '₹1,350.00',
          originalPrice: '₹1,700.00',
          discount: 21,
          rating: 4.9,
          reviews: '15.2K',
          image: '/coshop/products/glow-serum-propolis-niacinamide-1-front.webp',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('Beauty of Joseon Glow Serum Propolis Niacinamide'),
          description: 'Soothing propolis extract & 2% niacinamide ampoule for luminous glass-skin hydration.'
        },
        suggestions: [
          {
            id: 'boj-dynasty-cream',
            brand: 'Beauty of Joseon',
            title: 'Dynasty Cream Nourishing Rice Moisturizer',
            price: '₹1,850.00',
            image: '/coshop/products/dynasty-cream-1-front.webp',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Beauty of Joseon Dynasty Cream')
          },
          {
            id: 'boj-ginseng-water',
            brand: 'Beauty of Joseon',
            title: 'Ginseng Essence Water 80% Root Extract',
            price: '₹1,450.00',
            image: '/coshop/products/ginseng-essence-water-1-front.webp',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Beauty of Joseon Ginseng Essence Water')
          },
          {
            id: 'boj-cleansing-balm',
            brand: 'Beauty of Joseon',
            title: 'Radiance Cleansing Balm Rice Bran Water',
            price: '₹1,600.00',
            image: '/coshop/products/radiance-cleansing-balm-1-front.webp',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Beauty of Joseon Radiance Cleansing Balm')
          }
        ]
      },
      {
        id: 'beauty-brushes',
        label: 'Makeup Brushes & Tools',
        match: /Beauty_Brushes/i,
        focusCamera: { pos: [0.85, 1.18, 1.38], lookAt: [1.54, 0.88, 0.95], fov: 30 },
        product: {
          id: 'velvet-brush-vault',
          brand: 'Rare Beauty / Studio Pro',
          title: 'Artisan Soft-Touch 12-Piece Makeup Brush Vault',
          price: '₹3,250.00',
          originalPrice: '₹4,200.00',
          discount: 23,
          rating: 4.8,
          reviews: '4.1K',
          image: '/coshop/products/saie-glowy-super-gel-2022-featured-1.png',
          retailerName: 'Nykaa / Amazon',
          affiliateUrl: amzLink('luxury makeup brush set 12 piece')
        },
        suggestions: [
          {
            id: 'ud-eye-pencil',
            brand: 'Urban Decay',
            title: '24/7 Glide-On Waterproof Eye Pencil Bourbon',
            price: '₹1,950.00',
            image: '/coshop/products/urban-decay-247-glide-on-waterproof-eye-pencil-bourbon_1.png',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Urban Decay 24/7 Glide-On Eye Pencil')
          },
          {
            id: 'saie-super-gel',
            brand: 'Saie Beauty',
            title: 'Glowy Super Gel Lightweight Illuminator',
            price: '₹2,600.00',
            image: '/coshop/products/saie-glowy-super-gel-2022-featured-1.png',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Saie Glowy Super Gel')
          }
        ]
      },
      {
        id: 'beauty-mirror',
        label: 'Vanity Mirror & Seating',
        match: /(MakeupTable|DecorVase|Pouff)/i,
        focusCamera: { pos: [0.40, 1.34, 1.92], lookAt: [1.45, 1.14, 1.35], fov: 38 },
        product: {
          id: 'atelier-led-vanity',
          brand: 'Atelier Vanity Studio',
          title: 'Illuminated Walnut & Marble Dressing Mirror Desk',
          price: '₹34,900.00',
          originalPrice: '₹42,000.00',
          discount: 17,
          rating: 4.9,
          reviews: '680',
          image: '/coshop/products/012026CloudSetLooseMiniVessel.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('illuminated makeup vanity table mirror')
        },
        suggestions: [
          {
            id: 'boj-plum-cleanser',
            brand: 'Beauty of Joseon',
            title: 'Green Plum Refreshing Cleanser',
            price: '₹1,200.00',
            image: '/coshop/products/green-plum-refreshing-cleanser-1-front.webp',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Beauty of Joseon Green Plum Cleanser')
          },
          {
            id: 'peppermint-soap',
            brand: 'Botanical Apothecary',
            title: 'Cold-Process Botanical Vanity Bar',
            price: '₹850.00',
            image: '/coshop/products/Peppermint_Soap_Brick_Front_80395f59-31aa-4751-9333-956ee20940fc.png',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('luxury botanical facial bar soap')
          }
        ]
      }
    ]
  },
  {
    id: 'women',
    label: 'Women',
    fullName: 'Women',
    wingId: 'fashion-villa',
    roomUrl: '/coshop/rooms/room_closet.glb',
    bounds: { minX: -4.15, maxX: 1.95, minZ: -2.15, maxZ: 2.30 },
    skyColor: 0xddd6ce,
    ambientTint: '#d97706',
    camera: { pos: [0.68, 1.38, 2.22], lookAt: [0.95, 1.18, -0.45], fov: 46 },
    doorExit: { pos: [0.65, 1.38, 2.38], lookAt: [0.65, 1.18, 0.15] },
    doorEntry: { pos: [0.65, 1.38, 2.42], lookAt: [0.65, 1.12, -0.45] },
    compartments: [
      {
        id: 'women-heels',
        label: 'Heels & Footwear Plinth',
        match: /Women_Heel/i,
        focusCamera: { pos: [0.56, 1.30, 1.35], lookAt: [0.56, 0.94, 0.10], fov: 32 },
        product: {
          id: 'maison-evening-heels',
          brand: 'Studio Maison',
          title: 'Sculpted Pointed-Toe Evening Stiletto Heels',
          price: '₹12,400.00',
          originalPrice: '₹15,800.00',
          discount: 22,
          rating: 4.8,
          reviews: '1.1K',
          image: '/coshop/products/packshot_women_heels.jpg',
          retailerName: 'Amazon Fashion',
          affiliateUrl: amzLink('women designer stiletto evening heels'),
          description: 'Minimalist architectural silhouette heels displayed on our dedicated footwear plinth.'
        },
        suggestions: [
          {
            id: 'aldo-strappy-heel',
            brand: 'ALDO',
            title: 'Stessy Stiletto Pump Metallic Champagne',
            price: '₹9,999.00',
            image: '/coshop/products/packshot_women_heels.jpg',
            retailerName: 'Amazon Fashion',
            affiliateUrl: amzLink('ALDO women stiletto pumps')
          },
          {
            id: 'steve-madden-heel',
            brand: 'Steve Madden',
            title: 'Reverie Minimalist Block Heel Sandal',
            price: '₹8,499.00',
            image: '/coshop/products/packshot_women_heels.jpg',
            retailerName: 'Myntra / Amazon',
            affiliateUrl: amzLink('Steve Madden minimalist heels women')
          }
        ]
      },
      {
        id: 'women-dresses',
        label: 'Dresses & Couture Rail',
        match: /WomenDress/i,
        focusCamera: { pos: [0.18, 1.36, 1.05], lookAt: [1.38, 1.28, -0.02], fov: 35 },
        product: {
          id: 'guizio-cami-dress',
          brand: 'Danielle Guizio',
          title: 'Guizio Satin Cami Slip Dress Lavender White',
          price: '₹18,500.00',
          originalPrice: '₹22,000.00',
          discount: 16,
          rating: 4.8,
          reviews: '920',
          image: '/coshop/products/SU26-RTW-CamiSlipDress_lavenderwhite_01.jpg',
          retailerName: 'Amazon Fashion',
          affiliateUrl: amzLink('women satin bias cut slip midi dress')
        },
        suggestions: [
          {
            id: 'reformation-linen-dress',
            brand: 'Reformation',
            title: 'Tailored Silk & Linen Column Evening Gown',
            price: '₹21,000.00',
            image: '/coshop/products/catalog_womens_new_arrivals.png',
            retailerName: 'Amazon Fashion',
            affiliateUrl: amzLink('women linen column evening dress')
          },
          {
            id: 'guizio-crop-tee',
            brand: 'Danielle Guizio',
            title: 'Ribbed Long Sleeve Essential Top',
            price: '₹9,800.00',
            image: '/coshop/products/GUIZIO_APRIL15_ECOM0445_6874029a-7530-48c4-a4bd-4d492e54d8ae.jpg',
            retailerName: 'Amazon Fashion',
            affiliateUrl: amzLink('women ribbed essential fitted top')
          }
        ]
      },
      {
        id: 'women-tops',
        label: 'Tops & Knitwear Shelves',
        match: /Cloth|StandingMiror|OpenCabinet/i,
        focusCamera: { pos: [0.58, 1.32, 1.38], lookAt: [-0.45, 1.14, -0.18], fov: 36 },
        product: {
          id: 'tankair-studio-tank',
          brand: 'Tank Air',
          title: 'Studio Ribbed Milk-White Knitwear Tank',
          price: '₹6,200.00',
          originalPrice: '₹7,400.00',
          discount: 16,
          rating: 4.7,
          reviews: '1.4K',
          image: '/coshop/products/Grain_TankAir_StudioTank_Milk_PDP_1.jpg',
          retailerName: 'Amazon Fashion',
          affiliateUrl: amzLink('women ribbed studio tank top milk white')
        },
        suggestions: [
          {
            id: 'adanola-leggings',
            brand: 'Adanola',
            title: 'Ultimate High-Waisted Sculpting Set',
            price: '₹4,400.00',
            image: '/coshop/products/20260710_ADANOLA_ECOMM_ML_LOOK_06_0050.jpg',
            retailerName: 'Amazon Fashion',
            affiliateUrl: amzLink('women high waisted sculpting leggings')
          },
          {
            id: 'guizio-ribbed-longsleeve',
            brand: 'Danielle Guizio',
            title: 'Cropped Fine Knit Long-Sleeve Cardigan',
            price: '₹9,800.00',
            image: '/coshop/products/GUIZIO_APRIL15_ECOM0445_6874029a-7530-48c4-a4bd-4d492e54d8ae.jpg',
            retailerName: 'Amazon Fashion',
            affiliateUrl: amzLink('women cropped fine knit sweater')
          }
        ]
      }
    ]
  },
  {
    id: 'men',
    label: 'Men',
    fullName: 'Men',
    wingId: 'fashion-villa',
    roomUrl: '/coshop/rooms/room_closet.glb',
    bounds: { minX: -4.15, maxX: 1.95, minZ: -2.15, maxZ: 2.30 },
    skyColor: 0xd0d6de,
    ambientTint: '#2563eb',
    camera: { pos: [-2.85, 1.38, 2.02], lookAt: [-3.12, 1.08, -0.75], fov: 42 },
    doorExit: { pos: [-1.72, 1.38, 0.25], lookAt: [-2.95, 1.10, -0.65] },
    doorEntry: { pos: [-2.85, 1.38, 2.25], lookAt: [-3.12, 1.08, -0.75] },
    compartments: [
      {
        id: 'men-shirts',
        label: 'Tailored Shirts & Tops',
        match: /Men_TailoredShirt|Men_AuraTee/i,
        focusCamera: { pos: [-2.85, 1.56, 0.20], lookAt: [-2.85, 1.50, -1.52], fov: 32 },
        product: {
          id: 'unbound-merino-shirt',
          brand: 'Unbound Merino',
          title: 'Signature Tailored Merino Knit Shirt',
          price: '₹8,190.00',
          originalPrice: '₹9,600.00',
          discount: 15,
          rating: 4.9,
          reviews: '4.2K',
          image: '/coshop/products/packshot_men_shirt.jpg',
          retailerName: 'Amazon Fashion',
          affiliateUrl: amzLink('mens merino wool tailored crew shirt'),
          description: 'Temperature-regulating superfine merino knitwear showcased on brushed steel menswear rails.'
        },
        suggestions: [
          {
            id: 'unbound-merino-black',
            brand: 'Unbound Merino',
            title: "Men's Merino Crew Neck T-Shirt Black",
            price: '₹8,190.00',
            image: '/coshop/products/Unbound-Merino-Men-Merino-Crew-Neck-TShirt-Black-1.jpg',
            retailerName: 'Amazon Fashion',
            affiliateUrl: amzLink('Unbound Merino black t-shirt mens')
          },
          {
            id: 'nobull-tee',
            brand: 'NOBULL',
            title: "Men's NOBULL Heavyweight Field Tee",
            price: '₹3,600.00',
            image: '/coshop/products/BM11202.549WHT_WHITE-FIELD-SPEC-90S-BOXY-HEAVY-TEE_White_47dd4ba3-cdb9-424a-b3bb-dd210a3adbbc.jpg',
            retailerName: 'Amazon Fashion',
            affiliateUrl: amzLink('mens heavyweight boxy white tee')
          },
          {
            id: 'paul-james-knitwear',
            brand: 'Paul James Knitwear',
            title: '100% Ultra-Fine Cotton Crew Sweater',
            price: '₹10,000.00',
            image: '/coshop/products/20260326_WP_00231_SignatureCrewNeckTee_NaturalWhite-LR.jpg',
            retailerName: 'Amazon Fashion',
            affiliateUrl: amzLink('Paul James mens cotton crew sweater')
          }
        ]
      },
      {
        id: 'men-jeans',
        label: 'Denim & Selvedge Jeans',
        match: /Men_DenimJeans|Mens_CenterIsland/i,
        focusCamera: { pos: [-2.12, 1.38, 0.90], lookAt: [-3.10, 0.92, -0.35], fov: 32 },
        product: {
          id: 'selvedge-indigo-jeans',
          brand: 'Nudie / Levi’s Vintage',
          title: 'Japanese Selvedge Tapered Denim Jeans Stack',
          price: '₹7,490.00',
          originalPrice: '₹9,500.00',
          discount: 21,
          rating: 4.8,
          reviews: '2.9K',
          image: '/coshop/products/packshot_men_jeans.jpg',
          retailerName: 'Amazon Fashion',
          affiliateUrl: amzLink('mens selvedge slim straight denim jeans'),
          description: '13.5oz organic cotton selvedge denim organized by wash on our central walnut display island.'
        },
        suggestions: [
          {
            id: 'paka-trouser',
            brand: 'PAKA®',
            title: 'Tailored Black Stretch Utility Pant',
            price: '₹4,900.00',
            image: '/coshop/products/FW25_RC-5587_BLACK_PANT_off_jp.jpg',
            retailerName: 'Amazon Fashion',
            affiliateUrl: amzLink('mens tailored black taper pants')
          },
          {
            id: 'levis-511-indigo',
            brand: 'Levi’s',
            title: '511 Slim Fit Authentic Raw Indigo Jeans',
            price: '₹4,299.00',
            image: '/coshop/products/packshot_men_jeans.jpg',
            retailerName: 'Amazon Fashion',
            affiliateUrl: amzLink('Levis 511 slim indigo jeans men')
          }
        ]
      },
      {
        id: 'men-outerwear',
        label: 'Coats & Outerwear',
        match: /Men_TailoredJacket|LongJacket/i,
        focusCamera: { pos: [-3.35, 1.54, 0.35], lookAt: [-3.60, 1.42, -1.52], fov: 33 },
        product: {
          id: 'cos-wool-jacket',
          brand: 'COS Menswear',
          title: 'Structured Charcoal Wool Overshirt & Trench',
          price: '₹16,800.00',
          originalPrice: '₹21,000.00',
          discount: 20,
          rating: 4.9,
          reviews: '840',
          image: '/coshop/products/packshot_men_jacket.jpg',
          retailerName: 'Amazon Fashion',
          affiliateUrl: amzLink('mens structured wool tailored jacket coat')
        },
        suggestions: [
          {
            id: 'moab-jacket-1',
            brand: 'Outerwear Collective',
            title: 'All-Weather Matte Black Zip Overshirt',
            price: '₹9,400.00',
            image: '/coshop/products/WEB-DKMOABJACKETFRONT.webp',
            retailerName: 'Amazon Fashion',
            affiliateUrl: amzLink('mens technical matte black overshirt jacket')
          }
        ]
      },
      {
        id: 'men-sneakers',
        label: 'Sneakers & Footwear Rack',
        match: /Men_Sneakers|Mens_ShoeShelf|SuitCase/i,
        focusCamera: { pos: [-2.85, 0.96, 0.52], lookAt: [-4.20, 0.56, -0.25], fov: 32 },
        product: {
          id: 'newbalance-993-men',
          brand: 'New Balance',
          title: 'Made in USA 993 Court Leather & Suede Runners',
          price: '₹21,999.00',
          originalPrice: '₹24,500.00',
          discount: 10,
          rating: 4.9,
          reviews: '4.8K',
          image: '/coshop/products/new-balance-made-in-usa-993-in-greynew-balance-546871.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('New Balance 993 mens suede sneakers')
        },
        suggestions: [
          {
            id: 'salomon-xt6-men',
            brand: 'Salomon',
            title: 'XT-6 GTX Gore-Tex Trail Footwear',
            price: '₹17,999.00',
            image: '/coshop/products/SL47581100SalomonXT-6GTXWhiteWhiteFtwSilver_4638.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Salomon XT-6 GTX Gore-Tex men')
          }
        ]
      }
    ]
  },
  {
    id: 'electronics',
    label: 'Electronics',
    fullName: 'Electronics & Mobile',
    wingId: 'electronics-studio',
    roomUrl: '/coshop/rooms/room_electronics.glb',
    skyColor: 0xd4d9e0,
    ambientTint: '#0ea5e9',
    camera: { pos: [0.0, 1.54, 2.48], lookAt: [0.0, 0.98, -0.35], fov: 42 },
    doorExit: { pos: [0.0, 1.48, 2.48], lookAt: [0.0, 1.15, 3.0] },
    doorEntry: { pos: [0.0, 1.48, 2.52], lookAt: [0.0, 1.00, -0.25] },
    compartments: [
      {
        id: 'iphone-titanium',
        label: 'iPhone 18 Pro Max (Titanium)',
        match: /Elec_iPhone_Titanium|Elec_iPhone_Obsidian/i,
        focusCamera: { pos: [-1.62, 1.18, 1.24], lookAt: [-1.65, 0.97, 0.42], fov: 26 },
        product: {
          id: 'iphone-18-pro-max-tit',
          brand: 'Apple',
          title: 'iPhone 18 Pro Max 512GB — Natural Titanium & Obsidian',
          price: '₹1,54,900.00',
          originalPrice: '₹1,59,900.00',
          discount: 3,
          rating: 4.9,
          reviews: '9.4K',
          image: '/coshop/products/packshot_iphone_titanium.jpg',
          retailerName: 'Amazon India / Apple Store',
          affiliateUrl: amzLink('Apple iPhone 16 Pro Max Natural Titanium'),
          description: 'Aerospace-grade titanium enclosure, ProMotion LTPO OLED display & 48MP Fusion pro camera system.'
        },
        suggestions: [
          {
            id: 'iphone-18-obsidian',
            brand: 'Apple',
            title: 'iPhone 18 Pro Max 256GB — Obsidian Black',
            price: '₹1,44,900.00',
            image: '/coshop/products/packshot_iphone_obsidian.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Apple iPhone 16 Pro Max Black Titanium')
          },
          {
            id: 'iphone-18-desert',
            brand: 'Apple',
            title: 'iPhone 18 Pro Max 1TB — Desert Gold Titanium',
            price: '₹1,79,900.00',
            image: '/coshop/products/packshot_iphone_desert.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Apple iPhone 16 Pro Max Desert Titanium')
          },
          {
            id: 'iphone-magsafe-clear',
            brand: 'Apple Accessories',
            title: 'MagSafe Camera Control Clear Shield Case',
            price: '₹4,900.00',
            image: '/coshop/products/packshot_iphone_camera.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Apple MagSafe Clear Case Pro Max')
          }
        ]
      },
      {
        id: 'iphone-desert',
        label: 'iPhone 18 Camera & Desert Gold',
        match: /Elec_iPhone_Desert|Elec_iPhone_BackCam|MobileTable/i,
        focusCamera: { pos: [-0.82, 1.18, 1.24], lookAt: [-0.85, 0.97, 0.42], fov: 26 },
        product: {
          id: 'iphone-18-pro-max-desert',
          brand: 'Apple',
          title: 'iPhone 18 Pro Max — Desert Gold & Triple-Lens Array',
          price: '₹1,64,900.00',
          originalPrice: '₹1,69,900.00',
          discount: 3,
          rating: 4.9,
          reviews: '6.8K',
          image: '/coshop/products/packshot_iphone_desert.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('Apple iPhone 16 Pro Max 512GB Desert Titanium'),
          description: 'Showcased front and rear on brushed aluminum risers to inspect sapphire triple-lens optics in 360°.'
        },
        suggestions: [
          {
            id: 'iphone-silver-backcam',
            brand: 'Apple',
            title: 'iPhone 18 Pro Max — Frost Silver 256GB',
            price: '₹1,44,900.00',
            image: '/coshop/products/packshot_iphone_camera.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Apple iPhone 16 Pro Max White Titanium')
          },
          {
            id: 'iphone-nat-titanium-alt',
            brand: 'Apple',
            title: 'iPhone 18 Pro Max — Natural Titanium',
            price: '₹1,54,900.00',
            image: '/coshop/products/packshot_iphone_titanium.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Apple iPhone 16 Pro Max Natural Titanium')
          }
        ]
      },
      {
        id: 'jbl-headphones',
        label: 'JBL Audio Headphones',
        match: /Elec_JBL|HStand|AudioTable/i,
        focusCamera: { pos: [1.32, 1.24, 1.28], lookAt: [1.35, 0.99, 0.45], fov: 28 },
        product: {
          id: 'jbl-tour-one-m2',
          brand: 'JBL Audio',
          title: 'JBL Tour One True Adaptive ANC Wireless Headphones',
          price: '₹19,999.00',
          originalPrice: '₹27,999.00',
          discount: 29,
          rating: 4.8,
          reviews: '5.3K',
          image: '/coshop/products/packshot_jbl_obsidian.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('JBL Tour One M2 Wireless ANC Headphones'),
          description: 'Hi-Res Certified spatial audio, adaptive noise cancelling, plush memory-foam leather cups & 50hr battery.'
        },
        suggestions: [
          {
            id: 'jbl-cobalt-edition',
            brand: 'JBL Audio',
            title: 'JBL Live 770NC Spatial Sound — Midnight Cobalt',
            price: '₹11,999.00',
            image: '/coshop/products/packshot_jbl_cobalt.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('JBL Live 770NC Blue Headphones')
          },
          {
            id: 'jbl-obsidian-stand',
            brand: 'JBL Pro',
            title: 'Brushed Aluminum Desk Headphone Stand',
            price: '₹1,899.00',
            image: '/coshop/products/packshot_jbl_obsidian.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('aluminum desktop headphone stand')
          }
        ]
      },
      {
        id: 'creator-laptop',
        label: 'Creator Workstation 16"',
        match: /Elec_CreatorLaptop|Workstation/i,
        focusCamera: { pos: [-0.42, 1.32, -0.35], lookAt: [-1.18, 0.78, -1.48], fov: 32 },
        product: {
          id: 'creator-pro-16-laptop',
          brand: 'CoShop Tech Lab',
          title: 'Studio Pro 16" 4K OLED Creator Workstation Laptop',
          price: '₹1,89,000.00',
          originalPrice: '₹2,10,000.00',
          discount: 10,
          rating: 4.9,
          reviews: '2.1K',
          image: '/coshop/products/packshot_creator_laptop.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('Apple MacBook Pro 16 inch M4 Pro'),
          description: 'Ultra-color-accurate OLED workstation paired with our ergonomic oak & steel studio desk.'
        },
        suggestions: [
          {
            id: 'workstation-desk-chair',
            brand: 'Nordic Studio',
            title: 'Solid Oak Studio Desk & Ergonomic Upholstered Chair',
            price: '₹44,500.00',
            image: '/coshop/products/packshot_creator_laptop.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('modern wood study desk and upholstered chair')
          }
        ]
      }
    ]
  },
  {
    id: 'fitness',
    label: 'Fitness',
    fullName: 'Fitness & nutrition',
    wingId: 'fitness-wing',
    roomUrl: '/coshop/rooms/room_gym.glb',
    skyColor: 0xcfd6d2,
    ambientTint: '#65a30d',
    camera: { pos: [0.15, 1.54, 2.48], lookAt: [0.0, 1.00, -0.65], fov: 40 },
    doorExit: { pos: [0.0, 1.48, 2.48], lookAt: [0.0, 1.15, 3.0] },
    doorEntry: { pos: [0.0, 1.48, 2.52], lookAt: [0.0, 1.00, -0.55] },
    compartments: [
      {
        id: 'gym-nutrition',
        label: 'Protein Shakes & Bars Bar',
        match: /Gym_(Nutrition|Protein|Shaker)/i,
        focusCamera: { pos: [0.88, 1.32, 1.28], lookAt: [2.05, 0.96, 0.52], fov: 32 },
        product: {
          id: 'on-gold-whey-bundle',
          brand: 'Optimum Nutrition / Studio Fit',
          title: '100% Gold Whey Protein + Stainless Shaker & Protein Bars',
          price: '₹6,499.00',
          originalPrice: '₹7,999.00',
          discount: 19,
          rating: 4.9,
          reviews: '28.4K',
          image: '/coshop/products/packshot_gym_protein.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('Optimum Nutrition Gold Standard Whey Protein Shaker'),
          description: 'Dedicated marble nutrition island featuring 24g whey isolate tubs, insulated shaker bottles, and high-protein recovery bars.'
        },
        suggestions: [
          {
            id: 'whey-isolate-2kg',
            brand: 'Optimum Nutrition',
            title: 'Whey Isolate Chocolate Malt 2kg Tub',
            price: '₹5,899.00',
            image: '/coshop/products/packshot_gym_protein.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('whey protein isolate 2kg chocolate')
          },
          {
            id: 'protein-bars-box',
            brand: 'Barebells / RiteBite',
            title: '20g Protein Crisp Bars — Box of 12',
            price: '₹1,450.00',
            image: '/coshop/products/packshot_gym_protein.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('20g protein bars pack of 12')
          }
        ]
      },
      {
        id: 'gym-treadmill',
        label: 'TechnoGym Run Pro Treadmill',
        match: /Line112398/i,
        focusCamera: { pos: [0.55, 1.48, 0.88], lookAt: [-0.55, 0.96, -1.10], fov: 35 },
        product: {
          id: 'technogym-run-pro',
          brand: 'TechnoGym',
          title: 'Run Pro Commercial Smart Touchscreen Treadmill',
          price: '₹3,25,000.00',
          originalPrice: '₹3,65,000.00',
          discount: 11,
          rating: 4.9,
          reviews: '820',
          image: '/coshop/products/SL47581100SalomonXT-6GTXWhiteWhiteFtwSilver_4638.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('commercial smart treadmill home gym')
        },
        suggestions: [
          {
            id: 'salomon-xt6-fit',
            brand: 'Salomon',
            title: 'XT-6 GTX Performance Running Shoes',
            price: '₹17,999.00',
            image: '/coshop/products/SL47581100SalomonXT-6GTXWhiteWhiteFtwSilver_4638.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Salomon XT-6 running shoes')
          }
        ]
      },
      {
        id: 'gym-bike',
        label: 'Velocity Indoor Spin Bike',
        match: /(Arch27|Circle49|Circle50|Line1123999)/i,
        focusCamera: { pos: [0.25, 1.38, 0.55], lookAt: [1.38, 0.88, -1.15], fov: 34 },
        product: {
          id: 'technogym-spin-cycle',
          brand: 'TechnoGym',
          title: 'Velocity Artisan Leather Saddle Spin Cycle',
          price: '₹1,45,000.00',
          originalPrice: '₹1,65,000.00',
          discount: 12,
          rating: 4.8,
          reviews: '640',
          image: '/coshop/products/Grippy-mat-towel-grey.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('magnetic flywheel spin bike home gym')
        },
        suggestions: [
          {
            id: 'ekotex-mat-towel',
            brand: 'Ekotex Yoga',
            title: 'Sweat-Absorbent Cycling & Studio Mat Towel',
            price: '₹2,400.00',
            image: '/coshop/products/Grippy-mat-towel-grey.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('sweat absorbent gym towel yoga mat')
          }
        ]
      },
      {
        id: 'gym-weights',
        label: 'Hex Dumbbells & Rack',
        match: /prim1\.(07|08|09|10)|Bottle/i,
        focusCamera: { pos: [-0.65, 1.32, 0.75], lookAt: [-2.48, 0.90, 1.55], fov: 35 },
        product: {
          id: 'ironcore-hex-rack',
          brand: 'IronCore Athletics',
          title: 'Competition Urethane Hex Dumbbell Full Rack Set',
          price: '₹42,000.00',
          originalPrice: '₹49,000.00',
          discount: 14,
          rating: 4.9,
          reviews: '1.9K',
          image: '/coshop/products/catalog_muscle_republic.png',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('rubber hex dumbbell set with rack')
        },
        suggestions: [
          {
            id: 'hydration-bottles-rack',
            brand: 'Hydro Flask',
            title: '32oz Insulated Steel Gym Hydration Flasks',
            price: '₹3,200.00',
            image: '/coshop/products/packshot_gym_protein.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('insulated stainless steel gym water bottle')
          }
        ]
      }
    ]
  },
  {
    id: 'sporting',
    label: 'Sporting goods',
    fullName: 'Sporting goods',
    wingId: 'fitness-wing',
    roomUrl: '/coshop/rooms/room_gym.glb',
    skyColor: 0xc2c8d0,
    ambientTint: '#0284c7',
    camera: { pos: [1.45, 1.46, 2.28], lookAt: [-1.05, 0.95, -0.25], fov: 40 },
    doorExit: { pos: [0.0, 1.48, 2.48], lookAt: [0.0, 1.15, 3.0] },
    doorEntry: { pos: [0.0, 1.48, 2.52], lookAt: [-0.85, 0.95, -0.25] },
    compartments: [
      {
        id: 'sport-ball-mat',
        label: 'Stability Sphere & Yoga Mat',
        match: /(prim1\.027|prim1\.092|prim1\.098|Line001)/i,
        focusCamera: { pos: [0.05, 1.18, 2.25], lookAt: [1.45, 0.42, 1.10], fov: 36 },
        product: {
          id: 'manduka-mobility-kit',
          brand: 'Manduka Athletics',
          title: 'Pro Cork Mobility Sphere & Cushion Yoga Mat Kit',
          price: '₹8,900.00',
          originalPrice: '₹11,200.00',
          discount: 21,
          rating: 4.8,
          reviews: '2.4K',
          image: '/coshop/products/ekotex-yoga-bags-and-carry-straps-yoga-mat-bag-38596570546435.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('Manduka pro yoga mat stability exercise ball')
        },
        suggestions: [
          {
            id: 'ekotex-towel-sport',
            brand: 'Ekotex',
            title: 'Grippy Performance Yoga Mat Towel',
            price: '₹2,400.00',
            image: '/coshop/products/Grippy-mat-towel-grey.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('yoga mat towel non slip')
          }
        ]
      },
      {
        id: 'sport-hydration',
        label: 'Kettlebells & Hydration',
        match: /(Bottle|prim2|prim0)/i,
        focusCamera: { pos: [-0.45, 1.38, 1.85], lookAt: [-2.45, 1.15, -1.65], fov: 36 },
        product: {
          id: 'hydro-sport-bottles',
          brand: 'Yeti / Hydro Flask',
          title: 'Trail Insulated Flasks & Cast Iron Kettlebells',
          price: '₹4,200.00',
          originalPrice: '₹4,900.00',
          discount: 14,
          rating: 4.9,
          reviews: '5.1K',
          image: '/coshop/products/BPA-COO-MON-NAT-PREMIUM-COOLER-BAG-MONACO-NATURAL-STRIPE-WEB-1.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('cast iron kettlebell insulated bottle outdoor sport')
        },
        suggestions: [
          {
            id: 'salomon-trail',
            brand: 'Salomon',
            title: 'Speedcross 6 All-Terrain Trail Shoes',
            price: '₹14,500.00',
            image: '/coshop/products/SL47581100SalomonXT-6GTXWhiteWhiteFtwSilver_4638.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Salomon Speedcross 6 trail running shoes')
          }
        ]
      }
    ]
  },
  {
    id: 'food-drinks',
    label: 'Food & drinks',
    fullName: 'Food & drinks',
    wingId: 'kitchen-bistro',
    roomUrl: '/coshop/rooms/room_cafe.glb',
    skyColor: 0xdad2ca,
    ambientTint: '#ea580c',
    camera: { pos: [0.10, 1.52, 2.48], lookAt: [0.0, 1.04, -0.65], fov: 42 },
    doorExit: { pos: [0.0, 1.48, 2.48], lookAt: [0.0, 1.15, 3.0] },
    doorEntry: { pos: [0.0, 1.48, 2.52], lookAt: [0.0, 1.04, -0.55] },
    compartments: [
      {
        id: 'kitchen-stove',
        label: 'Induction Stove & Range Hood',
        match: /Kitchen_(Stove|Hood|Cabinet)/i,
        focusCamera: { pos: [0.0, 1.46, -0.35], lookAt: [0.0, 1.02, -2.25], fov: 35 },
        product: {
          id: 'nordic-induction-range',
          brand: 'Smeg / Bosch Culinary',
          title: '36" Commercial Brushed-Steel Induction Range & Hood',
          price: '₹1,48,000.00',
          originalPrice: '₹1,68,000.00',
          discount: 12,
          rating: 4.9,
          reviews: '540',
          image: '/coshop/products/packshot_kitchen_stove.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('built in induction cooktop oven stainless range'),
          description: 'Full-width ceramic glass induction range with cast-iron grates, oven viewing glass & stainless chimney hood.'
        },
        suggestions: [
          {
            id: 'misen-dutch-oven',
            brand: 'Misen',
            title: 'Enameled Cast-Iron Dutch Oven 7Qt',
            price: '₹12,500.00',
            image: '/coshop/products/Misen2-Web-PDP-Misenware-Medium-6-Gallery-1.png',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Misen enameled cast iron dutch oven')
          }
        ]
      },
      {
        id: 'kitchen-knives',
        label: 'Chef Knives & Cutlery',
        match: /Kitchen_Knives/i,
        focusCamera: { pos: [-1.18, 1.38, -0.95], lookAt: [-1.35, 1.10, -2.15], fov: 26 },
        product: {
          id: 'wusthof-knife-block',
          brand: 'Misen / Wüsthof Classic',
          title: '5-Piece Japanese Damascus Steel Chef Knife Block',
          price: '₹16,900.00',
          originalPrice: '₹21,000.00',
          discount: 20,
          rating: 4.9,
          reviews: '3.4K',
          image: '/coshop/products/packshot_kitchen_knives.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('japanese damascus steel chef knife block set'),
          description: 'Graduated forged stainless chef, santoku, utility, serrated bread & paring blades housed in solid Nordic oak.'
        },
        suggestions: [
          {
            id: 'misen-chefs-knife',
            brand: 'Misen',
            title: 'AUS-10 Essential Chef Knife 8-Inch',
            price: '₹6,800.00',
            image: '/coshop/products/Misen2-Web-PDP-Misenware-Small-6-Gallery-1.png',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('high carbon steel chef knife 8 inch')
          }
        ]
      },
      {
        id: 'kitchen-utensils',
        label: 'Utensils & Cookware Tools',
        match: /Kitchen_Utensils/i,
        focusCamera: { pos: [1.18, 1.38, -0.95], lookAt: [1.32, 1.10, -2.18], fov: 26 },
        product: {
          id: 'nordic-utensil-crock',
          brand: 'Material Kitchen',
          title: 'Ceramic Crock & 5-Piece Steel + Oak Utensil Set',
          price: '₹4,900.00',
          originalPrice: '₹6,200.00',
          discount: 21,
          rating: 4.8,
          reviews: '1.7K',
          image: '/coshop/products/packshot_kitchen_utensils.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('ceramic kitchen utensil crock stainless spatula whisk set')
        },
        suggestions: [
          {
            id: 'fellow-vacuum-canister',
            brand: 'Fellow Craft',
            title: 'Atmos Glass Culinary Pantry Canister',
            price: '₹3,200.00',
            image: '/coshop/products/Atmos-Vacuum-Canister-01-clear-glass-bundle-01.png',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Fellow Atmos vacuum coffee canister')
          }
        ]
      },
      {
        id: 'kitchen-espresso',
        label: 'Espresso Bar & Roast Coffee',
        match: /Kitchen_(EspressoKettle|CoffeeRoast|EspressoIsland)/i,
        focusCamera: { pos: [-0.62, 1.36, 0.85], lookAt: [-0.78, 1.02, -0.45], fov: 30 },
        product: {
          id: 'fellow-stagg-kettle',
          brand: 'Fellow Products',
          title: 'Stagg Matte Pour-Over Kettle & Verde Coffee Reserve',
          price: '₹14,200.00',
          originalPrice: '₹16,500.00',
          discount: 14,
          rating: 4.9,
          reviews: '4.6K',
          image: '/coshop/products/Web_PDP_Stagg_Stovetop_MB.png',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('Fellow Stagg pour over kettle coffee')
        },
        suggestions: [
          {
            id: 'fellow-carter-mug',
            brand: 'Fellow Products',
            title: 'Carter Move Ceramic-Lined Travel Mug 16oz',
            price: '₹3,400.00',
            image: '/coshop/products/Web_PDP_CarterMoveMug-16oz_Sienna_2.png',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Fellow Carter Move Mug 16oz')
          },
          {
            id: 'stagg-filters',
            brand: 'Fellow Craft',
            title: 'Flat-Bottom Artisan Paper Brew Filters',
            price: '₹950.00',
            image: '/coshop/products/Stagg-Paper-Filter-01-X-02.png',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Fellow Stagg X coffee filters')
          }
        ]
      },
      {
        id: 'kitchen-dining',
        label: 'Nordic Dining Table & Food',
        match: /Kitchen_(DiningTable|Plate|GlassCarafe|FoodItems|Barstool)/i,
        focusCamera: { pos: [-0.25, 1.36, 2.15], lookAt: [-1.45, 0.72, 1.25], fov: 36 },
        product: {
          id: 'nordic-dining-plates',
          brand: 'Hasami / Riedel Table',
          title: 'Nordic Wood Dining Set, Ceramic Plates & Artisan Snacks',
          price: '₹28,500.00',
          originalPrice: '₹34,000.00',
          discount: 16,
          rating: 4.8,
          reviews: '1.9K',
          image: '/coshop/products/Whisps_2.12oz_Cheddar_088231413202_FRONT_2365x2365_92962833-788d-4f8d-88c7-0839012e92ad.png',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('modern nordic wood dining table set ceramic plates')
        },
        suggestions: [
          {
            id: 'whisps-cheddar-pantry',
            brand: 'Whisps Artisan',
            title: '100% Baked Cheddar Crisps Gourmet Pack',
            price: '₹650.00',
            image: '/coshop/products/Whisps_2.12oz_Cheddar_088231413202_FRONT_2365x2365_92962833-788d-4f8d-88c7-0839012e92ad.png',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('Whisps parmesan cheddar crisps snacks')
          }
        ]
      }
    ]
  },
  {
    id: 'home',
    label: 'Home',
    fullName: 'Home',
    wingId: 'living-villa',
    roomUrl: '/coshop/rooms/room_living.glb',
    skyColor: 0xd8d5ce,
    ambientTint: '#10b981',
    camera: { pos: [0.0, 1.56, 2.48], lookAt: [0.15, 0.96, -0.45], fov: 42 },
    doorExit: { pos: [0.0, 1.48, 2.48], lookAt: [0.0, 1.15, 3.0] },
    doorEntry: { pos: [0.0, 1.48, 2.52], lookAt: [0.10, 0.96, -0.45] },
    compartments: [
      {
        id: 'home-couch',
        label: 'Couch William 302',
        match: /Home_WilliamCouch|Living_AreaRug/i,
        focusCamera: { pos: [-0.15, 1.35, 0.85], lookAt: [-0.25, 0.65, -1.55], fov: 35 },
        product: {
          id: 'william-302-couch',
          brand: 'Zanotta / Studio Italia',
          title: 'William 302 Deep Moss Weave 3-Seat Architectural Sofa',
          price: '₹1,24,000.00',
          originalPrice: '₹1,45,000.00',
          discount: 14,
          rating: 4.9,
          reviews: '740',
          image: '/coshop/products/packshot_home_couch.jpg',
          retailerName: 'Amazon Home',
          affiliateUrl: amzLink('modern deep moss fabric 3 seater sofa')
        },
        suggestions: [
          {
            id: 'cultiver-sheets',
            brand: 'Cultiver Linen',
            title: 'French Flax Washed Linen Throw & Cushions',
            price: '₹24,500.00',
            image: '/coshop/products/CZ_Linen_Bedding_French_Blue_01_Sheet_Set_e872ba82-953b-4ecd-a0e7-93e2dfee5509.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('linen sofa cushions French flax bedding')
          }
        ]
      },
      {
        id: 'home-swing',
        label: 'Suspended Swing Chair',
        match: /Home_SwingChair/i,
        focusCamera: { pos: [0.72, 1.42, 0.92], lookAt: [2.05, 1.12, -0.88], fov: 34 },
        product: {
          id: 'nordic-swing-chair',
          brand: 'Kettal / Studio Form',
          title: 'Architectural Hanging Steel & Woven Swing Chair',
          price: '₹38,500.00',
          originalPrice: '₹46,000.00',
          discount: 16,
          rating: 4.8,
          reviews: '1.2K',
          image: '/coshop/products/packshot_home_swing.jpg',
          retailerName: 'Amazon Home',
          affiliateUrl: amzLink('hanging swing chair with cushion indoor outdoor')
        },
        suggestions: [
          {
            id: 'flamingo-candle',
            brand: 'Flamingo Estate',
            title: 'Roma Heirloom Botanical Soy Candle',
            price: '₹5,800.00',
            image: '/coshop/products/Tomato_Candle_Front_8oz_35c207ac-da46-47bc-91c4-c545072c0e88.png',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('luxury soy scented botanical jar candle')
          }
        ]
      },
      {
        id: 'home-lighting',
        label: 'Coffee Table & Lighting',
        match: /Home_(CoffeeTable|TableCarafe|FloorLamp|Chandelier|LoungeArmchair|WallArtwork)/i,
        focusCamera: { pos: [0.25, 1.24, 1.22], lookAt: [-0.22, 0.55, -0.25], fov: 36 },
        product: {
          id: 'flos-coffee-suite',
          brand: 'Design Within Reach / Flos',
          title: 'Sculpted Nesting Coffee Table & Brushed Floor Lamp',
          price: '₹29,900.00',
          originalPrice: '₹36,000.00',
          discount: 17,
          rating: 4.9,
          reviews: '910',
          image: '/coshop/products/1-RP3X5-1ove-premium-rug-pad_f9ba76d5-8b46-46a3-be3d-15577e37153e.jpg',
          retailerName: 'Amazon Home',
          affiliateUrl: amzLink('modern black nesting coffee table floor lamp')
        },
        suggestions: [
          {
            id: 'waffle-towel-home',
            brand: 'Imabari Living',
            title: 'Organic Indigo Loomed Throw Blanket',
            price: '₹4,200.00',
            image: '/coshop/products/Imabari_Waffle_Towel_Indigo_2.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('organic cotton waffle throw blanket indigo')
          }
        ]
      }
    ]
  },
  {
    id: 'pet-supplies',
    label: 'Pet supplies',
    fullName: 'Pet supplies',
    wingId: 'sanctuary-wing',
    roomUrl: '/coshop/rooms/room_sanctuary.glb',
    skyColor: 0xd6d2c8,
    ambientTint: '#f59e0b',
    camera: { pos: [0.20, 1.40, 2.48], lookAt: [1.18, 0.74, -0.25], fov: 40 },
    doorExit: { pos: [0.0, 1.48, 2.48], lookAt: [0.0, 1.15, 3.0] },
    doorEntry: { pos: [0.0, 1.48, 2.52], lookAt: [1.10, 0.75, -0.25] },
    compartments: [
      {
        id: 'pet-lounger',
        label: 'Bouclé Pet Lounge Bed',
        match: /Pet_LoungerBed/i,
        focusCamera: { pos: [0.22, 1.05, 1.45], lookAt: [0.98, 0.35, 0.15], fov: 32 },
        product: {
          id: 'wildone-boucle-bed',
          brand: 'Wild One',
          title: 'Orthopedic Memory-Foam Bouclé Pet Lounge Pouf',
          price: '₹9,800.00',
          originalPrice: '₹12,000.00',
          discount: 18,
          rating: 4.9,
          reviews: '1.5K',
          image: '/coshop/products/PAWS4T.png',
          retailerName: 'Amazon Pets',
          affiliateUrl: amzLink('orthopedic boucle plush dog bed')
        },
        suggestions: [
          {
            id: 'maxbone-treats-pet',
            brand: 'Maxbone',
            title: 'Sweet Treats Organic Peanut Dog Biscuits',
            price: '₹1,200.00',
            image: '/coshop/products/DOG-DG-MF-sweet-treats_fold.webp',
            retailerName: 'Amazon Pets',
            affiliateUrl: amzLink('organic dog treats biscuits bag')
          }
        ]
      },
      {
        id: 'pet-carrier',
        label: 'Voyager Carrier & Treats',
        match: /Pet_(TravelCarrier|TreatBox|Bench|FloorLamp)/i,
        focusCamera: { pos: [1.05, 1.25, 1.48], lookAt: [1.75, 0.65, -0.55], fov: 34 },
        product: {
          id: 'away-pet-carrier',
          brand: 'Away Pet',
          title: 'Airline-Approved Hardshell Voyager Pet Carrier',
          price: '₹14,200.00',
          originalPrice: '₹16,800.00',
          discount: 15,
          rating: 4.8,
          reviews: '890',
          image: '/coshop/products/DOG-DG-MF-sweet-treats_fold.webp',
          retailerName: 'Amazon Pets',
          affiliateUrl: amzLink('airline approved hardshell pet carrier')
        },
        suggestions: [
          {
            id: 'paws-leather-collar',
            brand: 'Paws & Co.',
            title: 'Adjustable Comfort Leather Dog Collar Slate',
            price: '₹2,400.00',
            image: '/coshop/products/PAWS4T.png',
            retailerName: 'Amazon Pets',
            affiliateUrl: amzLink('comfort leather dog collar')
          }
        ]
      }
    ]
  },
  {
    id: 'baby-toddler',
    label: 'Baby & toddler',
    fullName: 'Baby & toddler',
    wingId: 'sanctuary-wing',
    roomUrl: '/coshop/rooms/room_sanctuary.glb',
    skyColor: 0xd0d6de,
    ambientTint: '#3b82f6',
    camera: { pos: [-0.22, 1.40, 2.48], lookAt: [-1.15, 0.78, -0.25], fov: 40 },
    doorExit: { pos: [0.0, 1.48, 2.48], lookAt: [0.0, 1.15, 3.0] },
    doorEntry: { pos: [0.0, 1.48, 2.52], lookAt: [-1.10, 0.78, -0.25] },
    compartments: [
      {
        id: 'nursery-chair',
        label: 'Nursery Glider Chair',
        match: /Baby_(GliderChair|SideTable|TableLamp)/i,
        focusCamera: { pos: [-0.45, 1.32, 0.95], lookAt: [-1.42, 0.72, -0.85], fov: 35 },
        product: {
          id: 'babyletto-glider',
          brand: 'Babyletto',
          title: 'Eco-Weave Cushioned Nursery Glider Chair & Globe Lamp',
          price: '₹39,500.00',
          originalPrice: '₹46,000.00',
          discount: 14,
          rating: 4.9,
          reviews: '2.2K',
          image: '/coshop/products/kyte-baby-ribbed-leggings-ribbed-leggings-in-midnight-32577907294319.jpg',
          retailerName: 'Amazon Baby',
          affiliateUrl: amzLink('modern nursery glider armchair bouclé')
        },
        suggestions: [
          {
            id: 'jamie-kay-henley',
            brand: 'Jamie Kay',
            title: 'Organic Cotton Modal Henley Baby Set',
            price: '₹2,600.00',
            image: '/coshop/products/JamieKay-March-2026-Collection-OrganicCottonModalHenleyTee-BurntCinnamon-Shadow_ad5e9adf-0eb7-48ed-b027-5c1656677ea4.png',
            retailerName: 'Amazon Baby',
            affiliateUrl: amzLink('organic cotton baby henley bodysuit')
          }
        ]
      },
      {
        id: 'nursery-story',
        label: 'Keepsake Chest & Books',
        match: /Baby_(KeepsakeChest|Storybooks)/i,
        focusCamera: { pos: [-0.25, 1.05, 1.65], lookAt: [-1.15, 0.35, 0.42], fov: 32 },
        product: {
          id: 'liewood-keepsake-chest',
          brand: 'Liewood / Mushie',
          title: 'Heirloom Wooden Keepsake Toy Chest & Storybooks',
          price: '₹5,400.00',
          originalPrice: '₹6,800.00',
          discount: 21,
          rating: 4.8,
          reviews: '950',
          image: '/coshop/products/JamieKay-March-2026-Collection-OrganicCottonModalHenleyTee-BurntCinnamon-Shadow_ad5e9adf-0eb7-48ed-b027-5c1656677ea4.png',
          retailerName: 'Amazon Baby',
          affiliateUrl: amzLink('wooden nursery toy chest baby board books')
        },
        suggestions: [
          {
            id: 'kyte-baby-leggings',
            brand: 'Kyte Baby',
            title: 'Bamboo Ultra-Soft Ribbed Infant Leggings',
            price: '₹1,950.00',
            image: '/coshop/products/kyte-baby-ribbed-leggings-ribbed-leggings-in-midnight-32577907294319.jpg',
            retailerName: 'Amazon Baby',
            affiliateUrl: amzLink('bamboo soft baby leggings')
          }
        ]
      }
    ]
  },
  {
    id: 'toys-games',
    label: 'Toys & games',
    fullName: 'Toys & games',
    wingId: 'playroom-studio',
    roomUrl: '/coshop/rooms/room_studio.glb',
    skyColor: 0xced0db,
    ambientTint: '#7c3aed',
    camera: { pos: [-0.55, 1.44, 2.48], lookAt: [0.10, 0.88, -0.45], fov: 40 },
    doorExit: { pos: [0.0, 1.48, 2.48], lookAt: [0.0, 1.15, 3.0] },
    doorEntry: { pos: [0.0, 1.48, 2.52], lookAt: [0.10, 0.88, -0.45] },
    compartments: [
      {
        id: 'toys-puzzles',
        label: 'Tabletop Puzzles & Games',
        match: /Toys_(PolyhedronPuzzle|BlockSet|ConsoleTable)/i,
        focusCamera: { pos: [-0.35, 1.32, 0.55], lookAt: [0.15, 0.88, -0.85], fov: 32 },
        product: {
          id: 'areaware-star-puzzle-v2',
          brand: 'Areaware Studio',
          title: 'Kinetic Polyhedron & Architectural Wood Block Set',
          price: '₹2,850.00',
          originalPrice: '₹3,600.00',
          discount: 21,
          rating: 4.9,
          reviews: '1.1K',
          image: '/coshop/products/24-piece-star-interlocking-wooden-puzzle.jpg',
          retailerName: 'Amazon India',
          affiliateUrl: amzLink('wooden geometric interlocking brain teaser puzzle')
        },
        suggestions: [
          {
            id: 'smartgames-brain-teaser-v2',
            brand: 'SmartGames',
            title: 'IQ Mini XXL Mechanical Logic Puzzle',
            price: '₹1,450.00',
            image: '/coshop/products/SG401XL_IQMiniXXL_PDPImagePackshot_2.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('SmartGames IQ mechanical puzzle')
          },
          {
            id: 'star-mechanical-puzzle',
            brand: 'Areaware',
            title: 'Interlocking Timber Star Table Sculpture',
            price: '₹2,200.00',
            image: '/coshop/products/Star-mechanical-puzzle-brain-teaser.jpg',
            retailerName: 'Amazon India',
            affiliateUrl: amzLink('wooden star interlocking puzzle game')
          }
        ]
      }
    ]
  }
];

export const SHOWROOM_BY_ID = Object.fromEntries(
  SHOWROOM_CATEGORIES.map((room) => [room.id, room])
);
