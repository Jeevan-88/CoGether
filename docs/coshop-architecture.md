# CoShop architecture — multi-agent build map

Baseline inspected: `2c7219c` (`feat(coshop): master luxury pass — living exact hero, filters, persistent wishlist`).
This document is the shared map for the CoShop build. It describes what the code
actually does at that commit, where it breaks the owner's rules, and the
interfaces other agents must keep stable so parallel work merges cleanly.

> Coordination note: while this was written, other agents already had
> uncommitted edits across CoShop CSS/JSX (`CoShopPremium.css`, `affiliate.js`,
> `components/{FullCartPage,ProductCard,ProductDetailPage,
> AIShoppingAssistantModal}.{jsx,css}`), `server/routes/coshop.js` and
> `test/coshop_go_redirect.test.js`. Everything below is verified against
> `HEAD` (`2c7219c`), not against those in-flight edits. Re-check `git diff`
> before touching any of those files; do not overwrite another agent's work.

## 0. Non-negotiables (owner rules)

1. The name is **CoShop** (never "CoShol" — that string does not exist in the
   repo; keep it that way). Hero wordmark is the glossy green 3D letters in the
   exact reference image on a round wooden podium.
2. Luxury exact-reference identity: glossy green hero / wooden podium,
   marble + gold category cards, wooden-shelf catalogue, marble/gold cart + PDP.
   Static, calm, real letters only — no dripping liquid-gold, no per-letter
   wobble, no excess AI animation.
3. Affiliate: Amazon Associates tag `jeevan0f23-21` direct on Amazon.in links;
   Cuelinks publisher `291237` (`linksredirect.com`) for non-Amazon merchants.
   Never double-wrap Amazon through Cuelinks.
4. **No fake prices, ratings, reviews, discounts, delivery or return claims.**
   Until an approved merchant feed exists, every price is *indicative* and must
   be labelled as such; ratings/reviews stay absent (`null`), not invented.
5. **No Bedrock / no paid AI spend.** There is currently no Bedrock (or any LLM
   API) anywhere in `client/src`, `server`, `packages`, `scripts`, `test`,
   `e2e` or `.env.example` — keep it that way. "AI" features are local
   rule-based code (see §7).
6. **Homepage untouched.** Do not edit `client/src/modules/landing/*`,
   `client/src/components/common/Navbar.*` / `AppNavShell.*`, or the homepage
   scroll stage. CoShop work lives in `client/src/modules/coshop/**`,
   `server/{routes,services,coshop}/**` (CoShop parts), `client/public/coshop/**`
   and CoShop tests. `client/src/App.jsx` is shared routing — touch only the
   CoShop branch if unavoidable, and say so.

## 1. System map

```
Browser (Vercel, SPA, no router lib)
  client/src/App.jsx ── lazy ──> modules/coshop/CoShopHub.jsx   (1,402 lines, owns almost all state)
                                    │  ├─ discovery: hero image + marble categories + shelf catalogue
                                    │  ├─ product:   components/ProductDetailPage.jsx (lazy)
                                    │  ├─ cart:      components/FullCartPage.jsx (lazy)
                                    │  ├─ smart-cart:components/SmartShopPanel.jsx (lazy)
                                    │  └─ room:      components/CoShopRoom.jsx (lazy, WebRTC + sockets)
                                    ├─ data (client, content-as-code):
                                    │    storefront.js ─┬─ coshopRoomCatalog.js (71 curated, via compartments)
                                    │                   └─ marketplace.js      (12,672 generated variants)
                                    │    catalog.js     (40 honest generic entries, /go slugs)
                                    │    affiliate.js   (tag 291237 / jeevan0f23-21, link builders)
                                    │    smartCart.js   (split/coupon/duo maths, indicative only)
                                    └─ fetch API_URL (config/api.js; prod https://api.cogether.tech)
                                         ├─ GET  /api/coshop/products   (server SearchIndex — see P0 gap)
                                         ├─ POST /api/coshop/ai-assistant (rule-based, see §7)
                                         ├─ POST /api/coshop/click      (log only)
                                         └─ GET  /go/<slug>?format=json (affiliate redirect status)
Server (Express, server/server.js — CoShop handlers inline ~L833–1117, sockets ~L3210)
  routes/coshop.js ──> services/coshop/goRedirect.js + catalog.json (40-slug snapshot)
  coshop/engine/searchIndex.js (hard-coded feed) ─> normalization.js ─> deduplication.js
  coshop/engine/aiShoppingAssistant.js (regex parse + search, no LLM)
  coshop/adapters/{Amazon,Myntra,Flipkart,Ajio,Retailer}Adapter.js (instantiated, never called for data)
  packages/database/migrations/005_coshop_schema.sql (schema exists; no runtime code uses it)
```

There are **four different catalogues** and they do not agree. This is the
single biggest source of bugs (fake data reaches the UI through the server one):

| Catalogue | Where | Size at HEAD | Used by | Honesty |
|---|---|---|---|---|
| Storefront | `storefront.js` = curated + variants | 12,743 (71 curated + 12,672 variants) | Shelf grid, PDP, cart, wishlist, Smart Cart | Ratings `null`; prices indicative in comments but **not labelled in UI** (gap G3) |
| Honest generic | `catalog.js` (+ `curatedData.js` view) | 40 entries, 10 categories | Typeahead matches, `/go/<slug>` panel | Correct model: indicative ranges, `isLive:false`, no rating fields, validator bans them |
| Showroom rooms | `coshopRoomCatalog.js` compartments | 11 categories, 33 compartments | Source of the 71 curated (flattened by `storefront.js`); 3D showroom (currently unrendered) | Original brand/title/price strings are luxury-brand fiction; `storefront.js` `EXACT_FIX`/`DROP_CURATED`/`PRICE_FIX` rename/drop/reprice them to match photos |
| Server feed | `server/coshop/engine/searchIndex.js` `feedItems` | 14 hard-coded products + optional `server/data/custom_products.json` (absent at HEAD) | `/api/coshop/products`, AI assistant, CoShopRoom, hub "Continue" row | **Fabricated**: ratings, review counts, discounts, delivery estimates, mostly invented PDP URLs (gap G1, P0) |

## 2. Routes and views

No React Router. `App.jsx` switches on `window.location.pathname` +
`activeTab` (see `core/navigationHistory.js` for parsing/aliases).

| URL / state | Renders | Notes |
|---|---|---|
| `/coshop`, `/shop` | `CoShopHub` (lazy chunk) | Canonical `/coshop` (`seo/routeMeta.js`, alias `/shop`). Props: `onBackToHome`, `onSelectService`, `onOpenProfile`, `onOpenAuth`, `initialUser`. |
| `/coshop?view=product\|cart\|smart-cart\|room` | Same hub, `activeView` seeded from `?view=` | View changes after mount do **not** write back to the URL (except room start). PDP/cart/smart-cart are not deep-linkable or back-button safe — gap G6. |
| `/coshop?room=SHOP-####&mode=shop` | Hub → `CoShopRoom` | Also reached via invite/active-room state in `App.jsx` (`activeRoom.mode` `shop`/`coshop`, passes `initialRoomId`, `initialUsername`). Room code is client-generated `SHOP-` + 4 digits (`handleStartSharedRoom`). |
| `/coshop?go=<slug>` or path `/go/<slug>` on the SPA origin | Hub + `/go` resolution dialog | Hub reads `?go=` or `/go/…` pathname, resolves locally via `catalog.js:resolveGoLink`, then checks server `GET {API_URL}/go/<slug>?format=json`. |
| `{API_URL}/go/<slug>[?p=placement]` | 302 to tagged Amazon.in search, or JSON status | Server-only route (`server/routes/coshop.js`, mounted `app.use('/go', …)`). Only the 40 `catalog.js` slugs resolve; storefront ids/variant ids 404. `goRedirectReady:false` in `affiliate.js` keeps shelf links direct. |
| `/admin`, `/admin/coshop` | `pages/AdminPublisherPage.jsx` | Admin publish/scrape UI; server side is allowlist-gated (see §8). Not part of the shopper surface. |

Hub internal views (`activeView`): `discovery` (default), `product`, `cart`,
`smart-cart`, `room`. Overlays on top: bag drawer, wishlist drawer,
`ProductDetailModal` (only opened from the AI assistant), `SharedCartDrawer`,
`AIShoppingAssistantModal`, `FilterSidebar` (legacy filter set — see §3).

Discovery layout order at HEAD: reference hero (discovery only; the normal
header renders on other views) → "Continue" row (only if the server products
fetch returned rows — gap G1) → marble/gold Categories grid (10 cards) →
shelf catalogue (`#coshop-curated-products`: huge category title, category
switch for all 11 showroom categories, subcategory chips, store/price/sort
filters, 48-card pages, pagination) → footer with affiliate disclosure.
Left icon rail + bottom search pill are also hub-owned.

## 3. Component inventory

Live (rendered by the hub at HEAD):

| Component | Role / interface |
|---|---|
| `CoShopHub.jsx` + `CoShopHub.css` (3,242 lines) + `CoShopPremium.css` (682) | Owns cart, wishlist, search, filters, pagination, hero menu/search, drawers, `/go` panel. Premium CSS is loaded after Hub CSS and overrides it — identity work belongs in `CoShopPremium.css`, not by rewriting Hub CSS. |
| `components/ProductDetailPage.jsx` | PDP. Props: `product`, `onAddToCart`, `onToggleWishlist`, `isWishlisted`, `onBack`, `onSelectProduct`. Marble stage/gold frame/wood shelf via Premium CSS. Marketplace offers + recommendations from `storefront.js`. |
| `components/FullCartPage.jsx` | Cart grouped by store. Props: `cartGroups`, `recommendations`, `onUpdateQuantity(storeId,itemId,delta)`, `onCheckoutGroup(group)`, `onAddRecommendation`. |
| `components/SmartShopPanel.jsx` | Smart Cart page body. Props: `cartItems`, `onRemoveItem`, `onStartRoom`, `onBrowse`. Maths in `smartCart.js`. |
| `components/CoShopRoom.jsx` | Duo room: `useWebRTC(roomId, username, SIGNALING_URL)`, chat, camera overlay, shared product/wishlist/cart via sockets. Props: `roomId`, `username`, `onLeave`. |
| `components/ProductCard.jsx`, `ProductDetailModal.jsx`, `SharedCartDrawer.jsx` | Room cards / modal PDP / shared-cart drawer. Modal logs `POST /api/coshop/click` then opens the offer URL. |
| `components/AIShoppingAssistantModal.jsx` | "Ask" chat; `POST /api/coshop/ai-assistant`; product click → `onSelectProduct` → hub opens `ProductDetailModal`. |
| `components/FilterSidebar.jsx` | Legacy retailer/brand/price/rating filters driving the **server** products fetch. The shelf catalogue has its own store/price/sort controls; the sidebar's rating filter is meaningless without real ratings (gap G7). |

Dead / orphaned at HEAD (do not build on these without re-wiring deliberately):

- `components/CoShopCircularShowroom.jsx` (996 lines, three.js room GLBs) —
  **not imported anywhere**. `perf.test.mjs` still asserts the hub lazy-imports
  it, which is the one failing test at HEAD (19/20 pass, see §10).
- `components/CategoryModels3D.jsx` — lazy-imported by the hub but **never
  rendered**; its `data-testid="coshop-3d-strip"` strip is expected by
  `e2e/coshop-smart.spec.js`, so that e2e is stale/failing at HEAD. It also
  contains a `liquid-gold.glb` hero variant — owner rejected liquid gold; do
  not resurrect that variant.
- `components/CategoryArt3D.jsx`, `components/HologramModelCanvas.jsx` — no
  live importers.
- `curatedData.js` — imported by the hub, never used. `GoldWord` in the hub —
  defined, unused. Several hub states (`facets`, `totalCount`, `loading`,
  `activeNav` partially) only feed legacy surfaces.

Assets: `client/public/coshop/` (~115 MB total; products 50 MB incl. 2,304
files in `products/unique/`, models 21 MB, room-models 15 MB, videos 11 MB,
rooms 6.2 MB). Hero: `hero-coshop-green.webp` (288 KB, 1952×1088 reference
scene). Category cards: `reference/cat-<id>.webp` for the 10 grid categories —
**there is no `cat-electronics.webp`** and Electronics is missing from the
marble grid (it exists in the catalogue switch and hero menu). Room GLBs are
meshopt-compressed, each <3 MB, total <8 MB (guarded by `perf.test.mjs`).

## 4. Data model and canonical product interface

Storefront product (the shape shelf/PDP/cart actually consume, built in
`storefront.js` / `marketplace.js`):

```js
{
  id,                 // curated id, or var-<cat>-<type>-<colour>-<size>
  title, brand,       // brand may be "<Merchant> Picks" for generic picks
  description, category, categoryLabel, subcategory, compartment,
  image, thumbnail,   // /coshop/products/… local file, must exist on disk
  imagePosition, imageFilter,   // variants only (framing/grade per size)
  price,              // curated: original string "₹1,350.00"; variant: number
  priceValue,         // number, INR, INDICATIVE (see G3)
  rating: null,       // always null at HEAD; UI hides stars when null
  listingType: 'curated' | 'variant',
  exactMatch: true,   // curated only
  variant,            // variants only, "<Colour> · <Size>"
  retailerName, merchant,       // primary merchant: Amazon|Myntra|Nykaa|Flipkart
  affiliateUrl,       // primary outbound link (see §5)
  offers: [{ merchant, priceValue /* number for primary, null otherwise */, affiliateUrl }],
  searchText
}
```

Counts verified by importing the module at HEAD: total 12,743 = 71 curated
(all with distinct images) + 12,672 variants (176 archetypes × 12 colours × 6
sizes); every category ≥1,155 listings. `filterProducts({query, category,
store, priceBand, sort, subcategory})`, `paginate(items, page, 48)`,
`subcategoriesFor(category)`, `recommendationsFor(product, 8)`,
`parseMoney`, `fmtMoney` (₹, en-IN, 2 decimals) are the public API — keep
signatures stable. Search semantics: non-empty query searches **across**
categories (all tokens must match `searchText`); empty query = active
category. Relevance order puts curated first and avoids repeating an image
inside a 48-card page.

Variant honesty: variants are programmatic colour/size expansions of 176
product types with style-reference photos and hash-derived indicative prices
(`marketplace.js` header explains why: no approved feed, no scraping). They
are labelled `listingType:'variant'` in data and "Variant pick — style photo
shown" in the description, but the shelf card itself shows no variant label
(e2e even asserts cards do *not* contain "Variant pick"). Owner rule "exact
photo/title match" is only truly met by the 71 curated; variants are the
scale filler until a real feed lands. Do not present variant prices/photos as
exact merchant listings.

Honest generic catalogue (`catalog.js`): 40 entries, schema
`{slug,title,description,category,keywords,price:{currency:'INR',
indicativeMin,indicativeMax,isLive:false,note},merchant:{name:'Amazon India',
searchQuery},affiliate:{network,tag,status},media:{icon,image:null},
disclosureRequired:true}`. `validateCatalog()` bans `rating/reviews/
reviewCount/discount/originalPrice` fields and mismatched tags. This is the
model any future feed ingestion must converge to — extend it, don't fork it.

**Interface freeze for parallel agents:** keep the storefront product shape
above; any new field must be optional and null-safe in PDP/cart; `priceValue`
stays the single numeric price; `rating` stays `null` unless sourced from an
approved feed with provenance; `offers[].priceValue` stays `null` for
non-primary merchants (never invent comparison prices).

## 5. Affiliate wiring

Single source: `client/src/modules/coshop/affiliate.js`.

- `AFFILIATE_CONFIG`: `amazonAssociateTag:'jeevan0f23-21'`,
  `cuelinksPublisherId:291237`, `earnkaroId:5871621`,
  `admitadPublisherId:'PID2628886'`, `goRedirectReady:false`.
- `merchantAffiliateLink(merchant, query, subid)`: Amazon →
  `https://www.amazon.in/s?k=<query>&tag=jeevan0f23-21&linkCode=ll1`;
  Myntra/Nykaa/Flipkart/AJIO → merchant **search** URL wrapped in
  `https://linksredirect.com/?pub_id=291237&source=linkkit&url=…&subid=…`.
  These are search links, not product-detail links — exact PDP links need
  approved feeds (Amazon Creators API needs qualifying sales; Admitad/Cuelinks
  campaign approvals). Never scrape merchant PDPs/images to fake exactness.
- Merchant routing (`storefront.js`): beauty→Nykaa, women/men/sporting→Myntra,
  electronics→Flipkart, everything else→Amazon. Offers list per category adds
  1–2 extra marketplaces, each with its own correctly-tagged/wrapped link and
  `priceValue:null` ("Check live price").
- `outboundHref(product, placement)` / `goLink()` / `withAmazonTag()` /
  `cuelinksLink()` / `amazonLink(query, asin)` / `slugify()` are the helpers;
  `AFFILIATE_LINK_REL='sponsored nofollow noopener noreferrer'` must be on
  every outbound anchor; `AFFILIATE_DISCLOSURE` renders in the hub footer and
  PDP modal. Server copy of the disclosure in `goRedirect.js` must stay
  byte-identical (test-asserted).
- Server `/go`: default tag `jeevan0f23-21`, overridable by
  `AMAZON_ASSOCIATE_TAG` env (empty/invalid/placeholder → honest
  `503 AFFILIATE_NOT_ACTIVE` with untagged plain link, never a fake tag).
  Per-IP rate limit `COSHOP_GO_RATE_LIMIT_PER_MIN` (default 60, fails open).
  `catalog.json` is a hand-maintained snapshot of `catalog.js` (40 slugs);
  parity is test-asserted — edit both together. Note the stale comment in
  `goRedirect.js` claiming 36 entries.
- Tag duplication to be aware of (change all or none): `affiliate.js`,
  `server/services/coshop/goRedirect.js` (default), `server/coshop/engine/
  normalization.js` (default), `server/coshop/adapters/AmazonAdapter.js`
  (default), `.env.example` (`AMAZON_ASSOCIATE_TAG=jeevan0f23-21`).

Affiliate leaks (links that earn nothing or go nowhere) — fix list:

- **L1 Smart Cart**: `smartCart.js` `MERCHANTS[].searchUrl` builds plain
  Myntra/Nykaa/Flipkart/AJIO URLs (only Amazon is tagged). Smart Cart "Open" /
  "Buy on …" links for non-Amazon merchants bypass Cuelinks entirely. Route
  them through `merchantAffiliateLink`.
- **L2 Cart checkout**: hub maps cart items into `FullCartPage` groups
  **dropping `affiliateUrl`/`productUrl`**; `onCheckoutGroup` then finds no
  `checkoutUrl`/`items[0].productUrl` and just returns to discovery. The main
  cart's checkout buttons are effectively dead. Pass the affiliate URL through
  and open it (per store group), with `AFFILIATE_LINK_REL` semantics.
- **L3 Server offers**: `normalization.js` tags Amazon offers only; Myntra/
  Flipkart/AJIO offers from `/api/coshop/products` keep raw merchant URLs (no
  Cuelinks wrap), and the product-level `affiliateUrl` is only set when
  deduplication picks a lowest offer. Room/modal clicks on those earn nothing.
- **L4 `/go` coverage**: only 40 generic slugs; the 12,743 storefront listings
  link direct. That is intentional while `goRedirectReady:false`, but any
  agent flipping it must first make the server resolve storefront ids.

## 6. Cart, wishlist, Smart Cart, room state

All client-side; nothing persists server-side for shoppers.

- Cart: `localStorage['coshop-cart']`, wishlist `['coshop-wishlist']`.
  `sanitizeCart()` rebuilds stored items from `STOREFRONT_PRODUCTS` on load
  (fixes the legacy ₹135,000 serum bug; unknown items dropped). Wishlist is
  **not** sanitised the same way. Cart item = product spread + `slug`,
  numeric `price`, `thumbnail`, `quantity`. Add-to-cart dedupes by
  `slug||id`. PDP add has a 750 ms delayed badge animation that also manually
  increments `cartCount` (double-count risk vs the `cartItems` effect — check
  before touching).
- Smart Cart (`smartCart.js` + `SmartShopPanel.jsx`): `analyseSplitCart`
  (specialist merchant ≈ indicative low end vs single-store ≈ mid — a labelled
  scenario, not live pricing), `analyseCoupons` (only user-pasted coupons),
  duo Me/Friend/Both split, user-observed price tracking, points/rewards.
  Extra keys: `coshop-owners`, `coshop-notes`, `coshop-coupons`,
  `coshop-tracked`, `coshop-points`. Note `rangeOf()` reads
  `price.indicativeMin ?? indicativeMin ?? price`, so storefront items
  (single `priceValue`, cart `price`) collapse min=max — the "saving" is then
  ₹0 unless items carry ranges. Smart Cart maths and storefront shape need
  reconciling (gap G5).
- Room: socket events `coshop-share-product`→`coshop-product-shared`,
  `coshop-reaction`→`coshop-reaction-received`,
  `coshop-wishlist-sync`→`coshop-wishlist-updated`,
  `coshop-cart-sync`→`coshop-cart-updated`, plus server-only
  `coshop-budget-sync` (no client emitter at HEAD). Server relays within
  `socket.roomId` without validating payload shape/size — harden before
  promoting duo shopping. Room catalogue comes from the server feed (G1), not
  the storefront.

## 7. "AI" — what exists, what must not be added

- `AIShoppingAssistantModal` → `POST /api/coshop/ai-assistant` →
  `server/coshop/engine/aiShoppingAssistant.js`: regex natural-query parsing
  (`parseNaturalQuery`: budget/brand/category/colour) + `SearchIndex.search`.
  **No LLM, no Bedrock, no external API, no spend.** Keep it that way; any
  future model call needs explicit owner approval and a cost cap first.
- The assistant's copy overclaims: "verified option", "★ rating/5 from N
  reviews", "You save ₹X (Y% off)", "factualDisclaimer: based on verified
  price, rating…" — all sourced from the fabricated server feed (G1). Until
  the feed is honest, the assistant must not cite ratings/reviews/discounts.
- Smart Cart "AI splits for lowest total" is deterministic maths (§6), fine to
  keep if labelled indicative.
- Client search/typeahead is local token matching over `catalog.js` +
  storefront `searchText`. No embeddings, no network.

## 8. Server API surface

Base: `API_URL` from `client/src/config/api.js` (`VITE_API_URL` /
`VITE_API_BASE`, prod default `https://api.cogether.tech`, local
`http://localhost:3001`). CoShop handlers are inline in `server/server.js`
(not a router, except `/go`):

| Endpoint | Auth | Behaviour / caveat |
|---|---|---|
| `GET /go/:slug` | public, rate-limited | §5. JSON with `?format=json`, else 302. |
| `GET /api/coshop/products?q,category,retailer,brand,minPrice,maxPrice,minRating,sort,limit,offset` | public | `SearchIndex.search` over fabricated feed (G1). Hub fetches `limit=32` on every filter change even though the shelf renders client data; result only feeds "Continue" + legacy state. Room fetches `limit=24`. |
| `GET /api/coshop/products/:id` | public | Single server-feed product. No client caller at HEAD. |
| `GET /api/coshop/filters` | public | Facets. No client caller at HEAD. |
| `POST /api/coshop/ai-assistant {prompt,context}` | public (sensitive-path rate limit) | §7. |
| `GET /api/coshop/recommendations` | public | Trending/best-value/deals from same feed. No client caller at HEAD. |
| `POST /api/coshop/click {productId,retailerId,targetUrl}` | public (sensitive-path) | Logs to console only; echoes `targetUrl`. No DB write despite `coshop.affiliate_clicks` existing. |
| `POST /api/coshop/admin/scrape {url}` | admin allowlist | Fetches arbitrary public URL (SSRF-guarded: private IPs/localhost blocked, ≤3 redirects, 8 s timeout), extracts OG meta. Invents `originalPrice = price × 1.2` — fabricated discount source (G1). Scraping merchant pages also risks affiliate-program bans; owner direction is approved feeds only. |
| `POST /api/coshop/admin/publish` | admin allowlist | Writes `server/data/custom_products.json` (file store, not DB) + re-indexes in memory. Lost on redeploy unless the file persists. |
| `GET /api/coshop/admin/products`, `DELETE /api/coshop/admin/products/:id` | admin allowlist | Same file store. |

Admin gate: `requireCoShopAdmin` = authenticated non-guest + `ADMIN_USER_IDS`
or `ADMIN_EMAILS` allowlist, fail-closed. Adapters
(`server/coshop/adapters/*`) define retailer metadata + affiliate URL builders
(Amazon default tag; Flipkart/Myntra/AJIO ids from env, `null` until approved)
but are never used to fetch data — they are scaffolding for a future feed, not
a live integration. DB schema `005_coshop_schema.sql`
(`coshop.products/retailer_offers/affiliate_clicks`) is likewise unused at
runtime.

## 9. Visual identity implementation

- Hero: exact reference image `/coshop/hero-coshop-green.webp`, full-bleed,
  `aspect-ratio:1952/1088`, subtle pointer parallax (`--hx/--hy`, ±14/10 px,
  `prefers-reduced-motion` disables) + light sheen. Real buttons overlaid at
  reference positions: menu (left), "C" home, search / profile / bag (right,
  bag badge = cart count). Menu panel: Explore, Deals (sort price-asc),
  Smart Cart, Shop with friends, Wishlist, category list. Search panel: input
  + "Ask" (AI modal). Testids: `coshop-smart-hero`, `coshop-hero-menu`,
  `coshop-hero-search`, `coshop-hero-profile`, `coshop-header-cart`,
  `coshop-hero-menu-panel`, `coshop-hero-search-panel`, `coshop-smart-cart-link`,
  `coshop-duo-card`, `search-input` (duplicated in header + hero — only one
  mounted at a time).
- Categories: marble/gold full-bleed reference cards
  (`reference/cat-*.webp`, aspect 323/228, gold-line border, hover zoom),
  10 categories, click sets catalogue category and scrolls. Missing
  Electronics card (see §3). Cards are `<div onClick>` — no keyboard/ARIA
  button semantics (gap G7).
- Catalogue: marble storefront panel, serif huge category title, wooden shelf
  cabinet (warm back panel, plank `::after` under each card row), ivory cards
  with champagne border, dark-green Add-to-cart, cream gold-border Buy link.
  Palette tokens in Premium CSS tail: `--cs-emerald:#063B26`,
  `--cs-forest:#0B5135`, `--cs-champagne:#C6A15B`, `--cs-ivory:#F8F5EF`,
  `--cs-marble:#EEE8DC`, `--cs-walnut:#704323`, `--cs-ink:#17251C`.
- Cart/PDP: marble page, gold-gradient headings/borders, wood shelf under PDP
  gallery and cart cards (Premium CSS §"Cart"/"PDP gallery").
- CSS hazard: `CoShopHub.css` (legacy, 3,242 lines) + `CoShopPremium.css`
  (682 lines, many `!important` overrides, repeated redefinitions of the same
  selectors — e.g. `.coshop-cat-grid-card` defined ~6 times). Later rules win;
  identity fixes must go at the **end** of Premium CSS or replace the earlier
  block, and be screenshot-verified desktop + mobile. Do not add a third
  stylesheet.

## 10. Tests and verification

- `node --test client/src/modules/coshop/{catalog,storefront,perf}.test.mjs`
  → at HEAD **19 pass, 1 fail** (`perf`: hub no longer lazy-imports
  `CoShopCircularShowroom`). Decide deliberately: re-wire the showroom, or
  update the guard + e2e to the current design. Don't leave it red.
- `test/coshop_go_redirect.test.js` (slug/tag/disclosure/parity),
  `test/coshop_smart_cart.test.js`, `test/coshop_admin.test.js` — run via
  `node test/run_all_tests.js` or individually; check before/after server edits.
- `e2e/coshop-smart.spec.js` — full shopper flow + screenshots, but expects
  `coshop-3d-strip` (unrendered, §3) so it cannot pass at HEAD. It also pins
  useful contracts: hero image/alt, 48 cards/page, first card "Buy on Nykaa"
  with Cuelinks href, serum ₹1,350.00 never 135000, Smart Cart own page.
- Storefront tests pin: every product image exists on disk, Amazon links match
  `tag=jeevan0f23-21`, non-Amazon match `linksredirect.com/?pub_id=291237`,
  exactly one priced offer per product, `rating===null`, ≥12,000 listings,
  unique ids/images, no duplicate image per 48-card page, curated exact-match
  titles in link queries. Keep these green; extend, don't weaken.

## 11. Gap list (priority order)

- **G1 (P0, honesty)** Server feed fabricates commerce data:
  `searchIndex.js` hard-codes ratings/review counts/discounts/delivery/
  "In Stock" and invented merchant PDP URLs; `normalization.js` defaults
  `rating` to **4.0** when absent and derives discounts; `deduplication.js`
  claims "LOWEST PRICE FOUND / verified stores"; admin scrape invents
  `originalPrice×1.2`; AI assistant repeats it as "verified". It reaches users
  via hub "Continue" row, CoShopRoom, AI modal and `ProductDetailModal`.
  Fix direction: point server search/AI/room at the honest storefront/catalog
  data (or strip rating/review/discount/delivery fields end-to-end), default
  rating to `null`, remove invented original prices. No UI may show a rating,
  review count, discount or delivery promise without a sourced feed.
- **G2 (P0, revenue)** Affiliate leaks L1–L3 (§5): Smart Cart non-Amazon links
  unwrapped, cart checkout dead, server non-Amazon offers unwrapped.
- **G3 (P0, honesty)** Indicative prices presented as exact: shelf card and PDP
  show `₹1,350.00` with no "indicative" label (only footer disclosure + PDP
  offers note). Variant prices are hash-generated. Add a calm indicative label
  at price level (card + PDP + cart + Smart Cart already labels) without
  adding text walls. Same for PDP default product: `LSKD_LEGGINGS_PRODUCT`
  (A$59, was A$95) + `EDITORIAL_CATALOG_ITEMS` ($ prices) are leftover fiction
  — hub also seeds `viewingProduct` with it. Remove/replace so no fake PDP can
  render. `FullCartPage` claims "Delivery: Free", "Free Delivery on all
  orders", "Easy Returns within 7 days", "Secure Payments 100% protected" —
  none of these are CoGether's to promise; checkout is on the merchant.
- **G4 (P1, catalogue truth)** Search links ≠ exact PDPs; variant photos are
  style references; curated brands/titles were renamed to match photos
  (`EXACT_FIX`) so some "exact" picks are generic. Real fix is approved feeds
  (Amazon Creators API after qualifying sales, Admitad/Cuelinks product
  feeds) ingested into the `catalog.js` schema shape. Until then keep labels
  honest and curated-first ordering.
- **G5 (P1, Smart Cart maths)** Split/saving collapses to ₹0 for storefront
  items (no price range); "AI splits for lowest total" overclaims a heuristic
  (specialist-by-category, not per-item price comparison). Reconcile item
  shape or restate the claim.
- **G6 (P1, navigation)** PDP/cart/smart-cart not in URL; back button leaves
  CoShop instead of returning to discovery; category/search not shareable.
  Add query-param sync (`?view=`, `?cat=`, `?q=`, product id) inside the hub
  without touching homepage routing.
- **G7 (P2, UX/a11y)** Category cards and product cards are clickable divs/
  articles (keyboard, focus, screen-reader gaps); duplicate `search-input`
  testid; legacy `FilterSidebar` rating filter + server-fetch filters confuse
  the shelf filters; Electronics missing from marble grid; wishlist not
  sanitised on load; PDP badge double-count risk (§6).
- **G8 (P2, dead weight/perf)** Unrendered showroom/3D components + ~53 MB of
  models/room-models/rooms/videos in `public/coshop` still deploy; 12,743 listings are
  generated in the client bundle on hub load; hub fetches server products it
  barely uses. Code-split is good (hub lazy-loads PDP/cart/room/modals; no
  static three.js in hub) — keep it that way (`perf.test.mjs`).
- **G9 (P2, server hygiene)** Inline CoShop handlers in `server.js`; file-based
  custom products; click tracking not persisted; socket payloads unvalidated;
  adapters/DB schema unused. Consolidate only behind the existing endpoint
  contracts.

## 12. Suggested agent ownership (interfaces frozen in §4–§5)

| Slice | Owns | Must not break |
|---|---|---|
| Visual / hub | `CoShopHub.jsx` discovery markup, `CoShopPremium.css` (append/replace tail blocks), hero/category/shelf testids | Homepage files; product shape; affiliate hrefs; 48/page pagination |
| Catalogue / affiliate | `storefront.js`, `marketplace.js`, `catalog.js`, `affiliate.js`, `coshopRoomCatalog.js`, product images | Tag `jeevan0f23-21`, Cuelinks `291237`, storefront tests, `catalog.json` parity |
| PDP / cart / smart | `ProductDetailPage.jsx`, `FullCartPage.jsx`, `SmartShopPanel.jsx`, `smartCart.js`, hub cart mapping | Cart localStorage keys + `sanitizeCart`, indicative labelling, checkout opens affiliate URL |
| Server / AI / room | `server/server.js` CoShop block, `server/coshop/**`, `server/routes/coshop.js`, `CoShopRoom.jsx`, AI modal | Endpoint contracts §8, `/go` semantics, no Bedrock/paid AI, no fabricated fields |
| QA | `*.test.mjs`, `test/coshop_*.js`, `e2e/coshop-smart.spec.js`, screenshots | Fix stale 3D-strip/perf expectations deliberately; verify desktop + mobile hero/categories/shelf/PDP/cart |

Acceptance for any CoShop change: name reads CoShop everywhere; hero is the
exact reference scene with working menu/C/search/profile/bag; categories are
marble/gold; catalogue sits on wooden shelves; every outbound link is Amazon
tagged `jeevan0f23-21` or Cuelinks `291237` with
`rel="sponsored nofollow noopener noreferrer"`; no price without an indicative
label, no rating/review/discount/delivery claim without a sourced feed; no
Bedrock or paid AI call; homepage diff is empty; CoShop tests green (or the
one known perf failure explicitly resolved).
