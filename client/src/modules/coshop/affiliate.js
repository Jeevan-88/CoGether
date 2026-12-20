/**
 * CoShop affiliate plumbing (client side).
 *
 * Cuelinks joined + channel verified (publisher 291237). Every merchant
 * link is wrapped in Cuelinks linksredirect deep-link format:
 * https://linksredirect.com/?pub_id=291237&source=linkkit&url=<encoded>
 * (documented Cuelinks linkkit format; campaign approval per merchant
 * still decides commission). Amazon Associates tag still null — not invented.
 * The server endpoint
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
  { id: 'cuelinks', name: 'Cuelinks', signupUrl: 'https://www.cuelinks.com/', status: 'joined', configKey: 'cuelinksPublisherId', note: 'Amazon/Myntra/Nykaa via one network — join first' },
  { id: 'earnkaro', name: 'EarnKaro', signupUrl: 'https://earnkaro.com/', status: 'joined', configKey: 'earnkaroId', note: 'Fashion/beauty deals — join first' },
  { id: 'admitad', name: 'Admitad', signupUrl: 'https://www.admitad.com/in/', status: 'joined', configKey: 'admitadPublisherId', note: 'AJIO/Myntra programs' },
  { id: 'amazon', name: 'Amazon Associates India', signupUrl: 'https://affiliate-program.amazon.in/', status: 'not-joined', configKey: 'amazonAssociateTag', note: 'Direct later — 3 sales in 180 days clock' },
];

export const AFFILIATE_DISCLOSURE =
  'Affiliate links may earn CoGether a commission at no extra cost to you.';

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
  if (direct) return cuelinksLink(withAmazonTag(direct), placement);
  const query = product?.title || product?.name || product?.brand || 'shopping';
  return cuelinksLink(withAmazonTag(`https://www.amazon.in/s?k=${encodeURIComponent(query)}`), placement);
}

export function withAmazonTag(url) {
  const tag = AFFILIATE_CONFIG.amazonAssociateTag;
  if (!tag || !/^https:\/\/(www\.)?amazon\.in\//.test(String(url))) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}tag=${encodeURIComponent(tag)}&linkCode=ll1`;
}

/** Amazon search/product link, Cuelinks-wrapped affiliate. */
export function amazonLink(query, asin = null) {
  const base = asin
    ? `https://www.amazon.in/dp/${asin}`
    : `https://www.amazon.in/s?k=${encodeURIComponent(query)}`;
  return cuelinksLink(withAmazonTag(base), 'coshop-amazon');
}

/** Cuelinks deep link wrapping any merchant URL (publisher 291237). */
export function cuelinksLink(merchantUrl, subid = 'coshop') {
  if (!merchantUrl || /linksredirect\.com/.test(merchantUrl)) return merchantUrl;
  const pub = AFFILIATE_CONFIG.cuelinksPublisherId;
  return `https://linksredirect.com/?pub_id=${pub}&source=linkkit&url=${encodeURIComponent(merchantUrl)}&subid=${encodeURIComponent(subid)}`;
}

export const MERCHANTS = {
  Amazon: { name: 'Amazon', searchUrl: (q) => `https://www.amazon.in/s?k=${encodeURIComponent(q)}` },
  Myntra: { name: 'Myntra', searchUrl: (q) => `https://www.myntra.com/${slugify(q)}` },
  Nykaa: { name: 'Nykaa', searchUrl: (q) => `https://www.nykaa.com/search/result/?q=${encodeURIComponent(q)}` },
  Flipkart: { name: 'Flipkart', searchUrl: (q) => `https://www.flipkart.com/search?q=${encodeURIComponent(q)}` },
  AJIO: { name: 'AJIO', searchUrl: (q) => `https://www.ajio.com/search/?text=${encodeURIComponent(q)}` },
};

/** Real merchant search link for a product, wrapped as Cuelinks affiliate. */
export function merchantAffiliateLink(merchant, query, subid = 'coshop') {
  const m = MERCHANTS[merchant] || MERCHANTS.Amazon;
  return cuelinksLink(m.searchUrl(query), subid);
}
