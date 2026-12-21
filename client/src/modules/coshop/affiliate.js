/**
 * CoShop affiliate plumbing (client side).
 *
 * Cuelinks joined + channel verified (publisher 291237) for non-Amazon
 * merchants: linksredirect deep links. Amazon links go direct to
 * Amazon.in with Jeevan's Associates StoreID/tracking tag attached
 * (never double-wrapped through Cuelinks, so Amazon attribution is clean).
 * Server GET /go/<slug> uses AMAZON_ASSOCIATE_TAG (same tag in
 * .env.example) and 302-redirects tagged. `goRedirectReady` stays false
 * because showroom products are not all catalog slugs.
 */
export const AFFILIATE_CONFIG = {
  amazonAssociateTag: 'jeevan0f23-21', // Amazon Associates StoreID (public tracking tag)
  cuelinksPublisherId: 291237, // verified channel cogether.tech
  earnkaroId: 5871621,
  admitadPublisherId: 'PID2628886',
  // Server /go/<slug> exists; showroom direct links stay off it (above).
  goRedirectReady: false
};

/**
 * Affiliate programs to join (owner completes PAN/bank/KYC himself —
 * never submit those for him). Fill id only after approval.
 */
export const AFFILIATE_PROGRAMS = [
  { id: 'cuelinks', name: 'Cuelinks', signupUrl: 'https://www.cuelinks.com/', status: 'joined', configKey: 'cuelinksPublisherId', note: 'Non-Amazon merchants (Myntra/Nykaa/Flipkart/AJIO) — Amazon stays direct, never wrapped' },
  { id: 'earnkaro', name: 'EarnKaro', signupUrl: 'https://earnkaro.com/', status: 'joined', configKey: 'earnkaroId', note: 'Fashion/beauty deals — join first' },
  { id: 'admitad', name: 'Admitad', signupUrl: 'https://www.admitad.com/in/', status: 'joined', configKey: 'admitadPublisherId', note: 'AJIO/Myntra programs' },
  { id: 'amazon', name: 'Amazon Associates India', signupUrl: 'https://affiliate-program.amazon.in/', status: 'joined', configKey: 'amazonAssociateTag', note: 'Direct tagged Amazon.in links' },
];

export const AFFILIATE_DISCLOSURE =
  'Affiliate disclosure: As an Amazon Associate, CoGether earns from qualifying purchases. Other affiliate links may also earn a commission at no extra cost to you. Prices shown are indicative — the retailer sets the live price and availability. Checkout happens on the retailer site.';

export const AFFILIATE_LINK_REL = 'sponsored nofollow noopener noreferrer';

export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '') || 'item';
}

/** Placement/subid are analytics-only: keep them short and charset-safe. */
function sanitizeToken(value, fallback) {
  return typeof value === 'string' && /^[a-z0-9_-]{1,64}$/i.test(value)
    ? value.toLowerCase()
    : fallback;
}

/** Stable public tracking path for an offer, per research design §4.3. */
export function goLink(productOrSlug, placement = 'catalog') {
  const base = typeof productOrSlug === 'string'
    ? productOrSlug
    : productOrSlug?.slug || productOrSlug?.id || productOrSlug?.title || productOrSlug?.name;
  return `/go/${slugify(base)}?p=${encodeURIComponent(sanitizeToken(placement, 'catalog'))}`;
}

/**
 * Merchant hosts we may send shoppers to. Exact merchant feeds are
 * pending approvals, so until a provider adapter lands here, any other
 * host (or non-https / credentialed URL) is refused rather than wrapped
 * in our affiliate redirector — that would be an open redirect /
 * phishing launderer and could earn on traffic we never vetted.
 */
const MERCHANT_HOSTS = ['amazon.in', 'myntra.com', 'nykaa.com', 'flipkart.com', 'ajio.com'];

function parseUrl(url) {
  try { return new URL(String(url)); } catch { return null; }
}

function hostMatches(hostname, domain) {
  const host = String(hostname || '').toLowerCase();
  return host === domain || host.endsWith(`.${domain}`);
}

/** True only for https, credential-free URLs on an allowlisted merchant. */
export function isAllowedMerchantUrl(url) {
  const u = parseUrl(url);
  return Boolean(u) && u.protocol === 'https:' && !u.username && !u.password
    && MERCHANT_HOSTS.some((d) => hostMatches(u.hostname, d));
}

function isAmazonUrl(u) {
  return Boolean(u) && hostMatches(u.hostname, 'amazon.in');
}

/**
 * A Cuelinks link is only trusted as-is when it is https on the exact
 * linksredirect.com host AND carries our publisher id. A foreign
 * pub_id (affiliate hijack) or a lookalike host is never passed through;
 * its inner merchant URL is re-wrapped under our id if allowlisted.
 */
function cuelinksInnerUrl(u) {
  if (!u || u.protocol !== 'https:' || u.hostname.toLowerCase() !== 'linksredirect.com') return null;
  return u.searchParams.get('url');
}
function isOwnCuelinksUrl(u) {
  return Boolean(cuelinksInnerUrl(u))
    && u.searchParams.get('pub_id') === String(AFFILIATE_CONFIG.cuelinksPublisherId);
}

/**
 * Outbound href for a product: /go/<slug> once the server redirect exists,
 * otherwise the direct merchant URL (Amazon direct+tagged, other
 * allowlisted merchants Cuelinks-wrapped). An untrusted direct URL is
 * dropped and replaced with an honest merchant search link.
 */
export function outboundHref(product, placement = 'catalog') {
  if (AFFILIATE_CONFIG.goRedirectReady) return goLink(product, placement);
  const direct = product?.affiliateUrl || product?.productUrl || product?.url;
  const parsed = direct ? parseUrl(direct) : null;
  if (parsed && isOwnCuelinksUrl(parsed)) return direct;
  if (parsed && isAmazonUrl(parsed) && isAllowedMerchantUrl(direct)) return withAmazonTag(direct);
  if (parsed && isAllowedMerchantUrl(direct)) return cuelinksLink(direct, placement);
  const inner = cuelinksInnerUrl(parsed); // foreign Cuelinks: re-wrap, never pass through
  if (inner && isAllowedMerchantUrl(inner)) {
    return isAmazonUrl(parseUrl(inner)) ? withAmazonTag(inner) : cuelinksLink(inner, placement);
  }
  const merchant = typeof product?.merchant === 'string' ? product.merchant : product?.merchant?.name;
  const query = product?.title || product?.name || product?.brand || 'shopping';
  return merchantAffiliateLink(merchant || 'Amazon', query, sanitizeToken(placement, 'catalog'))
    || amazonLink(query);
}

export function withAmazonTag(url) {
  const tag = AFFILIATE_CONFIG.amazonAssociateTag;
  if (!tag) return url;
  const u = parseUrl(url);
  if (!u || !/^(www\.)?amazon\.in$/i.test(u.hostname)) return url;
  u.protocol = 'https:'; // never send shoppers over plain http
  u.username = '';
  u.password = '';
  u.searchParams.set('tag', tag); // replaces any foreign tag
  u.searchParams.set('linkCode', 'll1');
  return u.toString();
}

const ASIN_RE = /^[A-Z0-9]{10}$/i;

/** Amazon search/product link, direct with Associates tag. */
export function amazonLink(query, asin = null) {
  const q = String(query ?? '').trim() || 'shopping';
  // ASIN is path-embedded, so only a real ASIN shape may reach the URL;
  // anything else falls back to search instead of injecting path/params.
  const base = asin && ASIN_RE.test(String(asin))
    ? `https://www.amazon.in/dp/${String(asin).toUpperCase()}`
    : `https://www.amazon.in/s?k=${encodeURIComponent(q)}`;
  return withAmazonTag(base);
}

/**
 * Cuelinks deep link wrapping an allowlisted non-Amazon merchant URL
 * (publisher 291237). Returns null for anything else — callers must not
 * fall back to the raw untrusted URL. Amazon is never wrapped.
 */
export function cuelinksLink(merchantUrl, subid = 'coshop') {
  const parsed = parseUrl(merchantUrl);
  if (parsed && isOwnCuelinksUrl(parsed)) return merchantUrl;
  const inner = cuelinksInnerUrl(parsed);
  const target = inner || merchantUrl;
  if (!isAllowedMerchantUrl(target) || isAmazonUrl(parseUrl(target))) return null;
  const pub = AFFILIATE_CONFIG.cuelinksPublisherId;
  return `https://linksredirect.com/?pub_id=${pub}&source=linkkit&url=${encodeURIComponent(target)}&subid=${encodeURIComponent(sanitizeToken(subid, 'coshop'))}`;
}

const qstr = (q) => String(q ?? '').trim() || 'shopping';

export const MERCHANTS = {
  Amazon: { name: 'Amazon', searchUrl: (q) => amazonLink(q) },
  Myntra: { name: 'Myntra', searchUrl: (q) => `https://www.myntra.com/${slugify(qstr(q))}` },
  Nykaa: { name: 'Nykaa', searchUrl: (q) => `https://www.nykaa.com/search/result/?q=${encodeURIComponent(qstr(q))}` },
  Flipkart: { name: 'Flipkart', searchUrl: (q) => `https://www.flipkart.com/search?q=${encodeURIComponent(qstr(q))}` },
  AJIO: { name: 'AJIO', searchUrl: (q) => `https://www.ajio.com/search/?text=${encodeURIComponent(qstr(q))}` },
};

const MERCHANT_ALIASES = {
  amazon: 'Amazon', 'amazon india': 'Amazon', 'amazon.in': 'Amazon',
  myntra: 'Myntra', nykaa: 'Nykaa', flipkart: 'Flipkart', ajio: 'AJIO',
};

/**
 * Merchant affiliate link: Amazon direct+tagged, others Cuelinks.
 * Unknown merchant returns null (no adapter/feed approved yet) instead
 * of silently linking to Amazon under another merchant's name.
 */
export function merchantAffiliateLink(merchant, query, subid = 'coshop') {
  const key = MERCHANT_ALIASES[String(merchant ?? '').trim().toLowerCase()];
  if (!key) return null;
  if (key === 'Amazon') return amazonLink(query);
  return cuelinksLink(MERCHANTS[key].searchUrl(query), subid);
}
