/**
 * CoGether route-level SEO metadata — single source of truth.
 *
 * Consumed by:
 *  - client/src/seo/SeoManager.jsx  (applies title/meta/canonical/JSON-LD
 *    on every SPA navigation; the app has no router library, routes are
 *    pathname + query state — see client/src/core/navigationHistory.js)
 *  - client/src/seo/generateSitemap.mjs   (builds client/public/sitemap.xml)
 *  - test/seo_meta.test.js          (validates uniqueness/honesty rules)
 *
 * Rules kept here:
 *  - Canonical origin is https://www.cogether.tech (the live domain in
 *    README.md / vercel.json). Alias paths (/shop, /games, ...) canonicalise
 *    to their division path so search engines index one URL per page.
 *  - Only real, public, indexable routes are marked `indexable` and land in
 *    the sitemap. Auth, account, admin, invite/room and token pages are
 *    `noindex, follow`: crawlable (so the noindex is seen) but never listed.
 *  - No invented claims: no ratings, review counts, user counts or prices
 *    in structured data. The ₹49/month Keypass figure in the pricing
 *    description mirrors the pricing modal UI itself.
 */

export const SITE_ORIGIN = 'https://www.cogether.tech';
export const SITE_NAME = 'CoGether';
export const OG_IMAGE_PATH = '/cogether-exact-hero.png'; // existing 1024x512 asset in client/public
export const LOGO_PATH = '/cogether-logo.png'; // existing asset in client/public

const INDEX = 'index, follow';
const NOINDEX = 'noindex, follow';

/**
 * Canonical public pages. `path` is the canonical path; `aliases` are extra
 * pathnames the SPA also renders for the same page (App.jsx knownPaths).
 */
export const ROUTE_META = [
  {
    id: 'home',
    path: '/',
    aliases: [],
    title: 'CoGether — Watch, Play, Shop & Study Together Online',
    description:
      'CoGether puts friends in shared online rooms to watch movies, play games, shop and study together — CoWatch, CoPlay, CoShop and CoStudy in one place.',
    robots: INDEX,
    indexable: true,
    priority: '1.0',
    changefreq: 'weekly',
    appName: 'CoGether',
    appCategory: 'EntertainmentApplication'
  },
  {
    id: 'coplay',
    path: '/coplay',
    aliases: ['/games', '/play'],
    title: 'CoPlay — Play Games Online With Friends | CoGether',
    description:
      'Play browser games solo or with friends in shared CoPlay rooms on CoGether, with shared scores and screens in real time.',
    robots: INDEX,
    indexable: true,
    priority: '0.9',
    changefreq: 'weekly',
    appName: 'CoPlay by CoGether',
    appCategory: 'GameApplication'
  },
  {
    id: 'cowatch',
    path: '/cowatch',
    aliases: ['/watch', '/cinema'],
    title: 'CoWatch — Watch Movies Together Online | CoGether',
    description:
      'Watch movies together in synced CoWatch rooms on CoGether, so everyone in the room sees the same moment at the same time.',
    robots: INDEX,
    indexable: true,
    priority: '0.9',
    changefreq: 'weekly',
    appName: 'CoWatch by CoGether',
    appCategory: 'EntertainmentApplication'
  },
  {
    id: 'coshop',
    path: '/coshop',
    aliases: ['/shop'],
    title: 'CoShop — Shop Together Online With Friends | CoGether',
    description:
      'Browse and compare products together in shared CoShop rooms on CoGether before you buy from the retailer.',
    robots: INDEX,
    indexable: true,
    priority: '0.8',
    changefreq: 'weekly',
    appName: 'CoShop by CoGether',
    appCategory: 'ShoppingApplication'
  },
  {
    id: 'costudy',
    path: '/costudy',
    aliases: ['/study'],
    title: 'CoStudy — Learn Together With Online Courses | CoGether',
    description:
      'Learn together in CoStudy on CoGether: structured courses and lessons you can work through with friends in shared rooms.',
    robots: INDEX,
    indexable: true,
    priority: '0.8',
    changefreq: 'weekly',
    appName: 'CoStudy by CoGether',
    appCategory: 'EducationalApplication'
  },
  {
    id: 'privacy',
    path: '/privacy',
    aliases: [],
    title: 'Privacy Policy | CoGether',
    description: 'How CoGether collects, uses and protects your data across CoWatch, CoPlay, CoShop and CoStudy.',
    robots: INDEX,
    indexable: true,
    priority: '0.3',
    changefreq: 'monthly'
  },
  {
    id: 'terms',
    path: '/terms',
    aliases: [],
    title: 'Terms of Service | CoGether',
    description: 'The terms that apply when you use CoGether and its CoWatch, CoPlay, CoShop and CoStudy rooms.',
    robots: INDEX,
    indexable: true,
    priority: '0.3',
    changefreq: 'monthly'
  },
  // ── Real pages that must never be indexed or listed in the sitemap ──
  {
    id: 'login',
    path: '/login',
    aliases: [],
    title: 'Log In | CoGether',
    description: 'Log in to your CoGether account to watch, play, shop and study together with friends.',
    robots: NOINDEX,
    indexable: false
  },
  {
    id: 'signup',
    path: '/signup',
    aliases: [],
    title: 'Create a Free Account | CoGether',
    description: 'Create a free CoGether account to join shared CoWatch, CoPlay, CoShop and CoStudy rooms with friends.',
    robots: NOINDEX,
    indexable: false
  },
  {
    id: 'forgot-password',
    path: '/forgot-password',
    aliases: [],
    title: 'Forgot Password | CoGether',
    description: 'Request a password reset link for your CoGether account and get back into your rooms.',
    robots: NOINDEX,
    indexable: false
  },
  {
    id: 'reset-password',
    path: '/reset-password',
    aliases: [],
    title: 'Reset Password | CoGether',
    description: 'Choose a new password for your CoGether account using the reset link we emailed you.',
    robots: NOINDEX,
    indexable: false
  },
  {
    id: 'verify-email',
    path: '/verify-email',
    aliases: [],
    title: 'Verify Your Email | CoGether',
    description: 'Verify the email address for your CoGether account to finish setting up your profile.',
    robots: NOINDEX,
    indexable: false
  },
  {
    id: 'dashboard',
    path: '/dashboard',
    aliases: [],
    title: 'Your Dashboard | CoGether',
    description: 'Your CoGether dashboard: your rooms, friends and activity across all four divisions.',
    robots: NOINDEX,
    indexable: false
  },
  {
    id: 'admin',
    path: '/admin',
    aliases: ['/admin/coshop'],
    title: 'Admin | CoGether',
    description: 'CoGether administration area for authorised team members only.',
    robots: NOINDEX,
    indexable: false
  }
];

/**
 * Premium/Keypass is a modal over the current page (?pricing=true, see
 * App.jsx), not a standalone route. It gets its own title/description for
 * users and shares, but canonicalises to the home page and stays out of the
 * sitemap so the query variant never duplicates the home page in search.
 */
export const PRICING_META = {
  id: 'pricing',
  path: '/',
  title: 'CoGether Master Keypass — ₹49/month Premium | CoGether',
  description:
    'CoGether Master Keypass is the ₹49/month premium plan for CoWatch, CoPlay, CoShop and CoStudy rooms.',
  robots: NOINDEX,
  indexable: false
};

export const NOT_FOUND_META = {
  id: 'not-found',
  path: '/404',
  title: 'Page Not Found | CoGether',
  description: 'That CoGether page does not exist. Head back home to watch, play, shop and study together.',
  robots: NOINDEX,
  indexable: false
};

/** Private, per-user URL spaces (invite tokens, live rooms). */
const PRIVATE_PREFIXES = ['/invite', '/room/'];

function normalizePathname(pathname) {
  let p = String(pathname || '/').toLowerCase();
  if (!p.startsWith('/')) p = `/${p}`;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p;
}

/**
 * Resolve the SEO metadata for a location. `search` may be a query string
 * ('?pricing=true'), a URLSearchParams, or omitted.
 * Returns the meta entry plus `canonicalUrl` and `ogImageUrl`.
 */
export function resolveRouteMeta(pathname, search = '') {
  const path = normalizePathname(pathname);
  const params =
    search instanceof URLSearchParams
      ? search
      : new URLSearchParams(String(search || '').replace(/^\?/, ''));

  let meta = null;

  if (params.get('pricing') === 'true') {
    meta = PRICING_META;
  } else if (PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix))) {
    // Invite/room URLs carry per-user state: generic title, never indexed,
    // canonical points home so a shared token URL is not the indexed copy.
    meta = {
      id: 'private-room',
      path: '/',
      title: 'Join a Room | CoGether',
      description: 'Join a shared CoGether room to watch, play, shop or study together.',
      robots: NOINDEX,
      indexable: false
    };
  } else {
    meta =
      ROUTE_META.find((entry) => entry.path === path || entry.aliases.includes(path)) ||
      NOT_FOUND_META;
  }

  return {
    ...meta,
    canonicalUrl: `${SITE_ORIGIN}${meta.path}`,
    ogImageUrl: `${SITE_ORIGIN}${OG_IMAGE_PATH}`
  };
}

/**
 * Honest structured data for a resolved route: Organization + WebSite on
 * every page, plus a WebApplication node on the home/division pages.
 * Deliberately no aggregateRating, review, offers or user counts — none of
 * those are verifiable public facts about CoGether today.
 */
export function buildJsonLd(meta) {
  const graph = [
    {
      '@type': 'Organization',
      '@id': `${SITE_ORIGIN}/#organization`,
      name: SITE_NAME,
      url: `${SITE_ORIGIN}/`,
      logo: `${SITE_ORIGIN}${LOGO_PATH}`
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_ORIGIN}/#website`,
      name: SITE_NAME,
      url: `${SITE_ORIGIN}/`,
      publisher: { '@id': `${SITE_ORIGIN}/#organization` }
    }
  ];

  if (meta.appName) {
    graph.push({
      '@type': 'WebApplication',
      '@id': `${meta.canonicalUrl}#app`,
      name: meta.appName,
      url: meta.canonicalUrl,
      description: meta.description,
      applicationCategory: meta.appCategory,
      operatingSystem: 'Web browser',
      isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
      publisher: { '@id': `${SITE_ORIGIN}/#organization` }
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}
