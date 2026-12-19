import { useEffect } from 'react';
import { resolveRouteMeta, buildJsonLd, SITE_NAME } from './routeMeta.js';

/**
 * SeoManager — central, route-level SEO for the SPA.
 *
 * The app has no router library: navigation is pathname + query state pushed
 * via history.pushState from several places (App.jsx handleNavigate,
 * core/navigationHistory.js pushRoute). Rather than editing every division,
 * this component is mounted once from main.jsx and:
 *   1. applies metadata for the current location on mount,
 *   2. re-applies on popstate (back/forward), and
 *   3. wraps history.pushState/replaceState once so in-app navigations
 *      (which fire no event) also update the head.
 * It renders nothing and changes no visuals.
 *
 * Static copies of the home metadata live in client/index.html so crawlers
 * and no-JS clients see correct tags before/without hydration.
 */

const JSON_LD_ID = 'cogether-jsonld';

function upsertMeta(selector, attributes) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    document.head.appendChild(el);
  }
  for (const [key, value] of Object.entries(attributes)) {
    el.setAttribute(key, value);
  }
  return el;
}

function applyMeta(meta) {
  document.title = meta.title;

  upsertMeta('meta[name="description"]', { name: 'description', content: meta.description });
  upsertMeta('meta[name="robots"]', { name: 'robots', content: meta.robots });

  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', meta.canonicalUrl);

  // OpenGraph
  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: 'website' });
  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name', content: SITE_NAME });
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: meta.title });
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: meta.description });
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: meta.canonicalUrl });
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: meta.ogImageUrl });

  // Twitter card
  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' });
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: meta.title });
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: meta.description });
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: meta.ogImageUrl });

  // Structured data (single node, replaced per route — never duplicated)
  let script = document.getElementById(JSON_LD_ID);
  if (!script) {
    script = document.createElement('script');
    script.id = JSON_LD_ID;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(buildJsonLd(meta));
}

function applyCurrentLocation() {
  applyMeta(resolveRouteMeta(window.location.pathname, window.location.search));
}

let historyPatched = false;

function patchHistoryOnce() {
  if (historyPatched || typeof window === 'undefined') return;
  historyPatched = true;
  for (const method of ['pushState', 'replaceState']) {
    const original = window.history[method];
    window.history[method] = function patchedHistoryMethod(...args) {
      const result = original.apply(this, args);
      // Defer so the URL is final and React has a chance to render first.
      queueMicrotask(applyCurrentLocation);
      return result;
    };
  }
}

export default function SeoManager() {
  useEffect(() => {
    patchHistoryOnce();
    applyCurrentLocation();
    window.addEventListener('popstate', applyCurrentLocation);
    return () => window.removeEventListener('popstate', applyCurrentLocation);
  }, []);

  return null;
}
