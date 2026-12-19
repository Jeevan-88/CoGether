/**
 * Billing & Keypass Pro Entitlement Routes
 *
 * ₹49 / 30-day Keypass via Razorpay. Hardening (Sprint 4):
 *  - Orders are persisted (billing.keypass_orders, migration 022) at
 *    creation: activation/webhook grants check order OWNERSHIP + amount.
 *  - Grants are idempotent: an atomic created->paid order claim plus a
 *    payment_reference guard means duplicate webhook deliveries, retried
 *    activations, or webhook+activate racing never double-grant.
 *  - Webhook POST /keypass/webhook verifies HMAC over the raw body with
 *    RAZORPAY_WEBHOOK_SECRET and fails closed when it is unset.
 *  - No keys configured: production fails closed (503); non-production
 *    gets an explicitly-labelled sandbox_preview order. The frontend
 *    paywall stays "coming soon" until checkoutEnabled is true.
 * Pure logic lives in billingCore.js; this file is wiring + SQL.
 */

const express = require('express');
const crypto = require('crypto');
const core = require('./billingCore');

const {
  KEYPASS_TIER, KEYPASS_PLAN_CODE, FREE_TIER, FREE_PLAN_CODE,
  KEYPASS_PRICE_INR, KEYPASS_PRICE_PAISE, KEYPASS_CURRENCY, KEYPASS_DURATION_DAYS,
} = core;

function createBillingRouter(deps = {}) {
  const db = deps.db || require('../../packages/database').db;
  const redis = deps.redis || require('../../packages/redis').redis;
  const requireAuth = deps.requireAuth || require('./auth').requireAuth;
  const logger = deps.logger || require('../../packages/observability').logger;
  const env = deps.env || process.env;
  const fetchImpl = deps.fetchImpl || fetch;

  const router = express.Router();
  const isProd = () => env.NODE_ENV === 'production';
  const razorpayConfigured = () => Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);

  async function checkBillingRateLimit(key, limit, windowSec) {
    try {
      const res = await redis.consumeRateLimit(`billing:${key}`, limit, windowSec);
      return res.allowed;
    } catch {
      return true;
    }
  }

  async function readEntitlement(userId) {
    const result = await db.query(
      `SELECT tier, plan_code, status, expires_at, payment_provider, payment_reference, updated_at
       FROM identity.entitlements WHERE user_id = $1 LIMIT 1`,
      [userId]
    );
    return result.rows[0] || null;
  }

  function entitlementView(row) {
    if (!row) {
      return { tier: FREE_TIER, planCode: FREE_PLAN_CODE, status: 'active', expiresAt: null, isPro: false };
    }
    return {
      tier: row.tier || FREE_TIER,
      planCode: row.plan_code || FREE_PLAN_CODE,
      status: row.status || 'active',
      expiresAt: row.expires_at || null,
      paymentProvider: row.payment_provider || null,
      isPro: core.isKeypassEntitlement(row),
    };
  }

  async function persistOrder({ orderId, userId, provider }) {
    await db.query(
      `INSERT INTO billing.keypass_orders (order_id, user_id, provider, plan_code, amount_paise, currency, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'created')
       ON CONFLICT (order_id) DO NOTHING`,
      [orderId, userId, provider, KEYPASS_PLAN_CODE, KEYPASS_PRICE_PAISE, KEYPASS_CURRENCY]
    );
  }

  async function readOrder(orderId) {
    const result = await db.query(
      `SELECT order_id, user_id, provider, plan_code, amount_paise, currency, status, payment_id
       FROM billing.keypass_orders WHERE order_id = $1 LIMIT 1`,
      [orderId]
    );
    return result.rows[0] || null;
  }

  /**
   * The one grant path (activate + webhook). Returns
   * { outcome: 'granted'|'duplicate'|'conflict'|'not_owned'|'unknown_order'|'amount_mismatch', entitlement? }
   * Throws on DB errors so webhook callers can 500 and be retried.
   */
  async function claimAndGrant({ orderId, paymentId, userId, provider, allowMissingOrder = false }) {
    const order = await readOrder(orderId);
    if (!order && !allowMissingOrder) return { outcome: 'unknown_order' };

    if (order) {
      const { decision } = core.decideGrant({ order, userId, paymentId });
      if (decision !== 'grant') {
        return { outcome: decision, entitlement: entitlementView(await readEntitlement(order.user_id)) };
      }
      // Atomic claim: only one caller (activate xor webhook xor retry)
      // transitions created/failed -> paid and earns the right to grant.
      const claim = await db.query(
        `UPDATE billing.keypass_orders
         SET status = 'paid', payment_id = $2, paid_at = NOW(), updated_at = NOW()
         WHERE order_id = $1 AND status IN ('created', 'failed')
         RETURNING order_id`,
        [orderId, paymentId]
      );
      if (!claim.rows.length) {
        const fresh = await readOrder(orderId);
        const again = core.decideGrant({ order: fresh, userId, paymentId });
        return {
          outcome: again.decision === 'grant' ? 'duplicate' : again.decision,
          entitlement: entitlementView(await readEntitlement(order.user_id)),
        };
      }
    }

    const ownerId = order ? order.user_id : userId;
    const current = await readEntitlement(ownerId);
    // Second idempotency layer (also covers sandbox/simulated DB):
    // this exact payment already granted — never extend twice.
    if (current && current.payment_reference && current.payment_reference === paymentId &&
        core.isKeypassEntitlement(current)) {
      return { outcome: 'duplicate', entitlement: entitlementView(current) };
    }

    const expiresAt = core.computeExpiry(current?.expires_at);
    // Param order + KEYPASS_PRO literal kept for the simulated dev DB.
    // SQL guard: same payment_reference can never move expiry again.
    const upsert = await db.query(
      `INSERT INTO identity.entitlements (user_id, tier, plan_code, status, expires_at, payment_provider, payment_reference, amount_inr, updated_at)
       VALUES ($1, 'KEYPASS_PRO', 'keypass_monthly', 'active', $2, $3, $4, $5, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         tier = 'KEYPASS_PRO',
         plan_code = 'keypass_monthly',
         status = 'active',
         expires_at = CASE
           WHEN identity.entitlements.payment_reference = EXCLUDED.payment_reference
             THEN identity.entitlements.expires_at
           ELSE GREATEST(COALESCE(identity.entitlements.expires_at, EXCLUDED.expires_at), EXCLUDED.expires_at)
         END,
         payment_provider = EXCLUDED.payment_provider,
         payment_reference = EXCLUDED.payment_reference,
         amount_inr = EXCLUDED.amount_inr,
         updated_at = NOW()
       RETURNING tier, plan_code, status, expires_at, payment_provider`,
      [ownerId, expiresAt, provider, paymentId, KEYPASS_PRICE_INR]
    );
    const row = upsert.rows[0] || {
      tier: KEYPASS_TIER, plan_code: KEYPASS_PLAN_CODE, status: 'active',
      expires_at: expiresAt.toISOString(), payment_provider: provider,
    };
    return { outcome: 'granted', entitlement: entitlementView(row) };
  }

  // Public paywall config (no auth, no user data): lets logged-out
  // visitors see honest coming-soon vs live state before sign-in.
  router.get('/keypass/config', (req, res) => {
    res.json({
      success: true,
      keypass: {
        tier: KEYPASS_TIER, planCode: KEYPASS_PLAN_CODE,
        priceInr: KEYPASS_PRICE_INR, pricePaise: KEYPASS_PRICE_PAISE,
        currency: KEYPASS_CURRENCY, durationDays: KEYPASS_DURATION_DAYS,
        checkoutEnabled: razorpayConfigured(),
        webhookConfigured: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
        sandboxPreview: !isProd() && !razorpayConfigured(),
      },
    });
  });

  router.get('/status', requireAuth, async (req, res) => {
    try {
      let entitlement = entitlementView(null);
      try {
        entitlement = entitlementView(await readEntitlement(req.user.id));
      } catch {
        // Baseline free tier if the table cannot be queried yet.
      }
      res.json({
        success: true,
        entitlement,
        razorpayConfigured: razorpayConfigured(),
        keypass: {
          tier: KEYPASS_TIER,
          planCode: KEYPASS_PLAN_CODE,
          priceInr: KEYPASS_PRICE_INR,
          pricePaise: KEYPASS_PRICE_PAISE,
          currency: KEYPASS_CURRENCY,
          durationDays: KEYPASS_DURATION_DAYS,
          // Frontend paywall gate: real checkout only when keys exist.
          checkoutEnabled: razorpayConfigured(),
          webhookConfigured: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
          sandboxPreview: !isProd() && !razorpayConfigured(),
        },
      });
    } catch (err) {
      logger.error('Failed to read billing status', { error: err.message });
      res.status(500).json({ success: false, error: 'BILLING_STATUS_FAILED', message: 'Unable to fetch membership status.' });
    }
  });

  router.post('/keypass/create-order', requireAuth, async (req, res) => {
    try {
      const allowed = await checkBillingRateLimit(`order:${req.user.id}`, 10, 600);
      if (!allowed) {
        return res.status(429).json({
          success: false, error: 'RATE_LIMITED',
          message: 'Too many checkout requests. Please wait a few minutes.',
        });
      }

      const receipt = `kp_${String(req.user.id).slice(0, 8)}_${Date.now()}`;

      if (razorpayConfigured()) {
        const authHeader = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
        const rzpRes = await fetchImpl('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: { Authorization: `Basic ${authHeader}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: KEYPASS_PRICE_PAISE,
            currency: KEYPASS_CURRENCY,
            receipt,
            notes: { userId: req.user.id, plan: KEYPASS_PLAN_CODE },
          }),
        });
        const orderData = await rzpRes.json().catch(() => ({}));
        if (!rzpRes.ok || !orderData.id) {
          logger.error('Razorpay order creation failed', { status: rzpRes.status });
          return res.status(502).json({
            success: false, error: 'PAYMENT_GATEWAY_ERROR',
            message: 'Payment gateway failed to initialize checkout order.',
          });
        }
        // Ownership record first: never hand out an order we cannot
        // attribute. If migration 022 is unapplied this fails closed.
        try {
          await persistOrder({ orderId: orderData.id, userId: req.user.id, provider: 'razorpay' });
        } catch (err) {
          logger.error('Keypass order persist failed', { error: err.message });
          return res.status(500).json({
            success: false, error: 'ORDER_PERSIST_FAILED',
            message: 'Could not record checkout order. Please try again.',
          });
        }
        return res.json({
          success: true, provider: 'razorpay', keyId: env.RAZORPAY_KEY_ID,
          orderId: orderData.id, amountPaise: KEYPASS_PRICE_PAISE,
          amountInr: KEYPASS_PRICE_INR, currency: KEYPASS_CURRENCY,
        });
      }

      if (isProd()) {
        return res.status(503).json({
          success: false, error: 'PAYMENT_GATEWAY_NOT_CONFIGURED', requiresLiveCredentials: true,
          message: 'Live Razorpay credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the backend yet.',
        });
      }

      const orderId = `ord_sandbox_${crypto.randomBytes(6).toString('hex')}`;
      await persistOrder({ orderId, userId: req.user.id, provider: 'sandbox_preview' }).catch(() => {});
      return res.json({
        success: true, provider: 'sandbox_preview', requiresLiveCredentials: true,
        orderId, amountPaise: KEYPASS_PRICE_PAISE,
        amountInr: KEYPASS_PRICE_INR, currency: KEYPASS_CURRENCY,
      });
    } catch (err) {
      logger.error('Keypass create-order error', { error: err.message });
      res.status(500).json({ success: false, error: 'CREATE_ORDER_FAILED', message: 'Failed to create checkout order.' });
    }
  });

  router.post('/keypass/activate', requireAuth, async (req, res) => {
    try {
      const allowed = await checkBillingRateLimit(`activate:${req.user.id}`, 8, 900);
      if (!allowed) {
        return res.status(429).json({
          success: false, error: 'RATE_LIMITED',
          message: 'Too many activation attempts. Please try again shortly.',
        });
      }

      const { provider, orderId, paymentId, signature } = req.body || {};
      let grantArgs;

      if (env.RAZORPAY_KEY_SECRET) {
        if (!orderId || !paymentId || !signature) {
          return res.status(400).json({
            success: false, error: 'MISSING_PAYMENT_PROOF',
            message: 'Valid Razorpay payment confirmation fields are required.',
          });
        }
        if (!core.verifyCheckoutSignature({ orderId, paymentId, signature, keySecret: env.RAZORPAY_KEY_SECRET })) {
          return res.status(400).json({
            success: false, error: 'INVALID_PAYMENT_SIGNATURE',
            message: 'Payment signature verification failed.',
          });
        }
        grantArgs = { orderId, paymentId, userId: req.user.id, provider: 'razorpay' };
      } else if (isProd() || provider !== 'sandbox_preview') {
        return res.status(503).json({
          success: false, error: 'PAYMENT_GATEWAY_NOT_CONFIGURED',
          message: 'Payments cannot be activated in production without configured Razorpay API keys.',
        });
      } else {
        // Non-production sandbox preview only; clearly labelled, and the
        // frontend only reaches it behind the dev paywall flag.
        if (!orderId) {
          return res.status(400).json({
            success: false, error: 'MISSING_PAYMENT_PROOF',
            message: 'Sandbox order id is required.',
          });
        }
        grantArgs = {
          orderId, paymentId: orderId, userId: req.user.id,
          provider: 'sandbox_preview', allowMissingOrder: true,
        };
      }

      const { outcome, entitlement } = await claimAndGrant(grantArgs);
      if (outcome === 'not_owned') {
        return res.status(403).json({
          success: false, error: 'ORDER_NOT_OWNED',
          message: 'This checkout order belongs to a different account.',
        });
      }
      if (outcome === 'unknown_order') {
        return res.status(404).json({
          success: false, error: 'ORDER_NOT_FOUND',
          message: 'Checkout order not found. Please start checkout again.',
        });
      }
      if (outcome === 'conflict' || outcome === 'amount_mismatch') {
        return res.status(409).json({
          success: false, error: 'ORDER_CONFLICT',
          message: 'This order was already settled differently. Contact support if you were charged.',
        });
      }

      res.json({
        success: true,
        alreadyActive: outcome === 'duplicate',
        message: grantArgs.provider === 'sandbox_preview'
          ? 'Keypass Pro activated in local sandbox mode (30 days). No real payment was taken.'
          : outcome === 'duplicate'
            ? 'Keypass Pro is already active for this payment.'
            : 'Keypass Pro membership activated!',
        entitlement,
      });
    } catch (err) {
      logger.error('Keypass activation error', { error: err.message });
      res.status(500).json({ success: false, error: 'ACTIVATION_FAILED', message: 'Could not activate Keypass membership.' });
    }
  });

  /**
   * Razorpay webhook (no user auth; signature is the auth).
   * Configure in Razorpay dashboard -> URL /api/v1/billing/keypass/webhook,
   * events payment.captured + payment.failed (+ order.paid optional),
   * secret in RAZORPAY_WEBHOOK_SECRET. Fails closed when unset.
   * Requires req.rawBody (captured by express.json verify in server.js).
   */
  router.post('/keypass/webhook', async (req, res) => {
    const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      logger.error('Keypass webhook received but RAZORPAY_WEBHOOK_SECRET is not configured');
      return res.status(503).json({ success: false, error: 'WEBHOOK_NOT_CONFIGURED' });
    }
    const signature = req.headers['x-razorpay-signature'];
    if (!req.rawBody || !core.verifyWebhookSignature({ rawBody: req.rawBody, signature, webhookSecret })) {
      return res.status(400).json({ success: false, error: 'INVALID_WEBHOOK_SIGNATURE' });
    }

    let payload = req.body;
    if (!payload || typeof payload !== 'object') {
      try { payload = JSON.parse(req.rawBody.toString('utf8')); } catch { payload = null; }
    }
    const eventId = req.headers['x-razorpay-event-id'] || null;
    const parsed = core.parseWebhookEvent(payload);

    try {
      let outcome = parsed.action;
      if (parsed.action === 'grant') {
        const result = await claimAndGrant({
          orderId: parsed.orderId, paymentId: parsed.paymentId,
          userId: parsed.userId, provider: 'razorpay',
        });
        outcome = result.outcome;
        if (outcome === 'not_owned' || outcome === 'amount_mismatch' || outcome === 'conflict') {
          logger.error('Keypass webhook grant rejected', { outcome, orderId: parsed.orderId });
        }
      } else if (parsed.action === 'mark_failed') {
        await db.query(
          `UPDATE billing.keypass_orders SET status = 'failed', updated_at = NOW()
           WHERE order_id = $1 AND status = 'created'`,
          [parsed.orderId]
        );
      }

      // Audit/dedupe record. The order claim above is the idempotency
      // authority; this insert is best-effort and never blocks the ack.
      if (eventId) {
        await db.query(
          `INSERT INTO billing.webhook_events (provider, event_id, event_type, order_id, payment_id)
           VALUES ('razorpay', $1, $2, $3, $4) ON CONFLICT (provider, event_id) DO NOTHING`,
          [eventId, payload?.event || null, parsed.orderId || null, parsed.paymentId || null]
        ).catch(() => {});
      }

      // Always 200 after a valid signature (even ignored/duplicate/
      // unknown-order) so Razorpay does not retry-storm; DB errors
      // throw -> 500 -> Razorpay retries, and the claim makes it safe.
      return res.json({ success: true, outcome });
    } catch (err) {
      logger.error('Keypass webhook processing error', { error: err.message });
      return res.status(500).json({ success: false, error: 'WEBHOOK_PROCESSING_FAILED' });
    }
  });

  return router;
}

const billingRouter = createBillingRouter();

module.exports = { billingRouter, createBillingRouter };
