/**
 * CoShop affiliate redirect: GET /go/<slug>[?p=<placement>][&format=json]
 *
 * Behaviour (honest by construction — see services/coshop/goRedirect.js):
 *  - malformed slug            -> 400 INVALID_SLUG        (JSON + disclosure)
 *  - slug not in the catalog   -> 404 PRODUCT_NOT_FOUND   (JSON + disclosure)
 *  - AMAZON_ASSOCIATE_TAG empty/invalid (tagging disabled)
 *                              -> 503 AFFILIATE_NOT_ACTIVE (JSON +
 *                                 disclosure + plain untagged merchant
 *                                 search URL; NEVER a redirect, never a
 *                                 fabricated tag)
 *  - otherwise (default approved tag / env override)
 *                              -> 302 to the merchant search URL with
 *                                 that single configured tag attached.
 *
 * ?format=json never redirects: it reports { status } so the CoShop UI
 * panel can show the disclosure and the correct link state before the
 * user clicks. The tag itself is never echoed in JSON.
 *
 * Dependencies are injectable so the router is testable without
 * PostgreSQL/Redis (see test/coshop_go_redirect.test.js), following the
 * server/routes/cowatch.js pattern. Rate limiting is per-IP here because
 * /go lives outside the global /api limiter; it fails open like the
 * global limiter (a limiter outage must not break outbound links).
 */

const express = require('express');
const { logger } = require('../../packages/observability');
const { resolveGoLink, sanitizePlacement, AFFILIATE_DISCLOSURE } = require('../services/coshop/goRedirect');

function createCoshopGoRouter(deps = {}) {
  const env = deps.env || process.env;
  const consumeRateLimit = deps.consumeRateLimit
    || ((key, limit, windowSeconds) => require('../../packages/redis').redis.consumeRateLimit(key, limit, windowSeconds));
  // Clamp operator config: NaN/0/negative/huge values must not silently
  // disable or weaponise the limiter.
  const parsedLimit = parseInt(env.COSHOP_GO_RATE_LIMIT_PER_MIN || '60', 10);
  const limitPerMin = Number.isFinite(parsedLimit)
    ? Math.min(600, Math.max(1, parsedLimit))
    : 60;

  const router = express.Router();

  router.get(['/', '/:slug'], async (req, res) => {
    // Headers first so even the 429 carries them.
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    try {
      const ip = req.ip || 'unknown';
      const rl = await consumeRateLimit(`coshop:go:${ip}`, limitPerMin, 60);
      if (rl && !rl.allowed) {
        return res.status(429).json({
          success: false, error: 'RATE_LIMITED', status: 'rate-limited',
          disclosure: AFFILIATE_DISCLOSURE,
          message: 'Too many requests, please retry later.'
        });
      }
    } catch (_e) { /* fail open, like the global /api limiter */ }

    const resolved = resolveGoLink(req.params.slug || '', env);
    const placement = sanitizePlacement(req.query.p);
    const wantsJson = req.query.format === 'json';

    if (resolved.status === 'ready' && !wantsJson) {
      // Defence in depth: the redirect target is built server-side from
      // the catalog (never from request input), but refuse to emit it if
      // it ever stops being an https Amazon.in URL — no open redirect.
      let target = null;
      try { target = new URL(resolved.affiliateUrl); } catch (_e) { /* handled below */ }
      if (!target || target.protocol !== 'https:'
          || !/^(www\.)?amazon\.in$/i.test(target.hostname)
          || target.username || target.password) {
        return res.status(503).json({
          success: false, error: 'AFFILIATE_NOT_ACTIVE', status: 'not-active',
          slug: resolved.product ? resolved.product.slug : null,
          disclosure: resolved.disclosure,
          message: 'This affiliate link is not active right now.'
        });
      }
      // Click log: slug + placement only (no IP/UA, no tag value).
      logger.info('CoShop /go redirect', { slug: resolved.product.slug, placement });
      return res.redirect(302, resolved.affiliateUrl);
    }

    const body = {
      success: resolved.status === 'ready',
      status: resolved.status,
      slug: resolved.product ? resolved.product.slug : null,
      product: resolved.product
        ? { slug: resolved.product.slug, title: resolved.product.title, merchant: resolved.product.merchant }
        : null,
      // Plain untagged merchant search link (earns no commission).
      plainMerchantUrl: resolved.plainMerchantUrl,
      goPath: resolved.product ? `/go/${resolved.product.slug}` : null,
      disclosure: resolved.disclosure,
      message: resolved.message
    };
    if (resolved.status === 'invalid-slug') {
      return res.status(400).json({ ...body, error: 'INVALID_SLUG' });
    }
    if (resolved.status === 'not-found') {
      return res.status(404).json({ ...body, error: 'PRODUCT_NOT_FOUND' });
    }
    if (resolved.status === 'not-active') {
      return res.status(503).json({ ...body, error: 'AFFILIATE_NOT_ACTIVE' });
    }
    return res.json(body); // ready + format=json
  });

  return router;
}

module.exports = { createCoshopGoRouter };
