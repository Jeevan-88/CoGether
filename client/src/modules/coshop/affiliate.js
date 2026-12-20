/**
 * CoShop affiliate plumbing (client side).
 *
 * PLACEHOLDER CONFIG — no affiliate program is joined yet and NO real
 * tracking ID exists. Do not invent one. The server endpoint
 * GET /go/<slug> now exists (server/routes/coshop.js): it answers an
 * honest 503 not-active until the SINGLE server config value
 * AMAZON_ASSOCIATE_TAG is set to an approved tag after Jeevan completes
 * signup (PAN + bank for Amazon Associates India / Cuelinks / EarnKaro /
 * Admitad), then 302-redirects with that tag. The CoShop panel asks the
 * server (?format=json) so no client change is needed at activation.
 * The IDs below stay null: client-side links remain plain untagged
 * merchant links (nothing earns commission, nothing claims otherwise).
 * `goRedirectReady` stays false because showroom products are not all
 * catalog slugs, so their direct links must not route through /go.
 */
export const AFFILIATE_CONFIG = {
  // TODO(Jeevan): replace placeholders after program approval.
  amazonAssociateTag: null, // e.g. 'yourtag-21' once approved
  cuelinksPublisherId: null,
  earnkaroId: null,
  admitadPublisherId: null,
  // Server /go/<slug> exists; showroom direct links stay off it (above).
  goRedirectReady: false
};

/**
 * Affiliate programs to join (owner completes PAN/bank/KYC himself —
 * never submit those for him). Fill id only after approval.
 */
export const AFFILIATE_PROGRAMS = [
  { id: 'cuelinks', name: 'Cuelinks', signupUrl: 'https://www.cuelinks.com/', status: 'not-joined', configKey: 'cuelinksPublisherId', note: 'Amazon/Myntra/Nykaa via one network — join first' },
  { id: 'earnkaro', name: 'EarnKaro', signupUrl: 'https://earnkaro.com/', status: 'not-joined', configKey: 'earnkaroId', note: 'Fashion/beauty deals — join first' },
  { id: 'admitad', name: 'Admitad', signupUrl: 'https://www.admitad.com/in/', status: 'not-joined', configKey: 'admitadPublisherId', note: 'AJIO/Myntra programs' },
  { id: 'amazon', name: 'Amazon Associates India', signupUrl: 'https://affiliate-program.amazon.in/', status: 'not-joined', configKey: 'amazonAssociateTag', note: 'Direct later — 3 sales in 180 days clock' },
];

export const AFFILIATE_DISCLOSURE =
  'Affiliate disclosure: CoGether has not joined an affiliate program yet, so CoShop links currently earn no commission. Once a program is active, links marked as affiliate links may earn CoGether a commission at no extra cost to you. Prices shown are indicative — the retailer sets the live price and availability, so check them on the retailer site. Checkout happens on the retailer, not on CoShop.';

export const AFFILIATE_LINK_REL = 'sponsored nofollow noopener noreferrer';

export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'item';
}

/** Stable public tracking path for an offer, per research design §4.3. */
export function goLink(productOrSlug, placement = 'catalog') {
  const base = typeof productOrSlug === 'string'
    ? productOrSlug
    : productOrSlug?.slug || productOrSlug?.id || productOrSlug?.title || productOrSlug?.name;
  return `/go/${slugify(base)}?p=${encodeURIComponent(placement)}`;
}

/**
 * Outbound href for a product: /go/<slug> once the server redirect exists,
 * otherwise the direct merchant URL (tag appended only if a real,
 * approved tag is configured above).
 */
export function outboundHref(product, placement = 'catalog') {
  if (AFFILIATE_CONFIG.goRedirectReady) return goLink(product, placement);
  const direct = product?.affiliateUrl || product?.productUrl || product?.url;
  if (direct) return withAmazonTag(direct);
  const query = product?.title || product?.name || product?.brand || 'shopping';
  return withAmazonTag(`https://www.amazon.in/s?k=${encodeURIComponent(query)}`);
}

export function withAmazonTag(url) {
  const tag = AFFILIATE_CONFIG.amazonAssociateTag;
  if (!tag || !/^https:\/\/(www\.)?amazon\.in\//.test(String(url))) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}tag=${encodeURIComponent(tag)}&linkCode=ll1`;
}

/** Amazon search/product link; untagged until a real tag is configured. */
export function amazonLink(query, asin = null) {
  const base = asin
    ? `https://www.amazon.in/dp/${asin}`
    : `https://www.amazon.in/s?k=${encodeURIComponent(query)}`;
  return withAmazonTag(base);
}
