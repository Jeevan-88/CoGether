/**
 * CoShop /go/<slug> resolution (server side).
 *
 * Single activation switch: the AMAZON_ASSOCIATE_TAG environment variable
 * (already declared in .env.example). No affiliate program is joined yet,
 * so the variable must stay unset/empty — NEVER invent a tag. When Jeevan
 * is approved (Amazon Associates India signup needs his PAN + bank
 * details), setting that one value on the server activates every /go link;
 * no code or catalog change is needed.
 *
 * catalog.json is a snapshot of the client catalog
 * (client/src/modules/coshop/catalog.js: slug/title/category/merchant/
 * searchQuery for all 36 entries). test/coshop_go_redirect.test.js asserts
 * parity with the client catalog so the two cannot drift silently. To
 * regenerate after a catalog edit, re-extract those fields from
 * CATALOG_PRODUCTS into this file.
 */

const CATALOG = require('./catalog.json');

// Must stay identical to AFFILIATE_DISCLOSURE in
// client/src/modules/coshop/affiliate.js (parity asserted in tests).
const AFFILIATE_DISCLOSURE =
  'Affiliate disclosure: CoGether has not joined an affiliate program yet, so CoShop links currently earn no commission. Once a program is active, links marked as affiliate links may earn CoGether a commission at no extra cost to you. Prices shown are indicative — the retailer sets the live price and availability, so check them on the retailer site. Checkout happens on the retailer, not on CoShop.';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Amazon associate tags look like "storename-21". Accept the general
// tag charset, reject whitespace/URL breakers and obvious placeholders so
// a half-finished config can never produce a fake-tagged redirect.
const TAG_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$/;
const PLACEHOLDER_TAG_RE = /^(todo|placeholder|your[-_]?tag|example|change[-_]?me|xxx+|test[-_]?tag)/i;

const bySlug = new Map(CATALOG.map((p) => [p.slug, p]));

function getAffiliateTag(env = process.env) {
  const raw = typeof env?.AMAZON_ASSOCIATE_TAG === 'string'
    ? env.AMAZON_ASSOCIATE_TAG.trim()
    : '';
  if (!raw || !TAG_RE.test(raw) || PLACEHOLDER_TAG_RE.test(raw)) return null;
  return raw;
}

function plainMerchantUrl(product) {
  return `https://www.amazon.in/s?k=${encodeURIComponent(product.searchQuery)}`;
}

/**
 * Resolve a /go slug. Returns one of:
 *  { status: 'invalid-slug' | 'not-found' | 'not-active' | 'ready', ... }
 * 'ready' carries affiliateUrl (the only place a tag is ever attached);
 * 'not-active' carries plainMerchantUrl (untagged, earns nothing) and no
 * affiliateUrl, so callers cannot accidentally redirect with a fake tag.
 */
function resolveGoLink(slug, env = process.env) {
  const clean = typeof slug === 'string' ? slug : '';
  if (clean.length > 80 || !SLUG_RE.test(clean)) {
    return {
      status: 'invalid-slug', product: null, plainMerchantUrl: null,
      affiliateUrl: null, disclosure: AFFILIATE_DISCLOSURE,
      message: 'This CoShop link is malformed.'
    };
  }
  const product = bySlug.get(clean) || null;
  if (!product) {
    return {
      status: 'not-found', product: null, plainMerchantUrl: null,
      affiliateUrl: null, disclosure: AFFILIATE_DISCLOSURE,
      message: 'This CoShop link does not match any catalog product.'
    };
  }
  const plain = plainMerchantUrl(product);
  const tag = getAffiliateTag(env);
  if (!tag) {
    return {
      status: 'not-active', product, plainMerchantUrl: plain,
      affiliateUrl: null, disclosure: AFFILIATE_DISCLOSURE,
      message:
        'This affiliate link is not yet active — CoGether has not joined ' +
        'the merchant’s affiliate program yet, so no commission is earned. ' +
        'You can still search for this product on the merchant site using ' +
        'the plain (untagged) link.'
    };
  }
  return {
    status: 'ready', product, plainMerchantUrl: plain,
    affiliateUrl: `${plain}&tag=${encodeURIComponent(tag)}&linkCode=ll1`,
    disclosure: AFFILIATE_DISCLOSURE,
    message: `Opening ${product.merchant}. Checkout happens on the merchant site.`
  };
}

/** Placement tag (?p=) is analytics-only; never reflected into the URL. */
function sanitizePlacement(value) {
  return typeof value === 'string' && /^[a-z0-9_-]{1,32}$/i.test(value)
    ? value.toLowerCase()
    : 'direct';
}

module.exports = {
  CATALOG,
  AFFILIATE_DISCLOSURE,
  getAffiliateTag,
  resolveGoLink,
  sanitizePlacement
};
