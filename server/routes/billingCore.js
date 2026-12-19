/**
 * billingCore.js — pure Keypass billing logic (no DB, no network, no env
 * reads beyond what callers pass in). Single source of truth for tier/plan
 * naming so billing, auth and the frontend cannot drift apart.
 *
 * Money rules encoded here:
 *  - ₹49 / 30 days, amount always server-side (4900 paise), never client-sent.
 *  - Checkout signature: HMAC-SHA256(key_secret, "<order_id>|<payment_id>").
 *  - Webhook signature: HMAC-SHA256(webhook_secret, raw_body_bytes).
 *  - A payment grants exactly once: duplicate order/payment/webhook is a
 *    no-op success, never a second 30-day extension.
 *  - Renewal extends from max(now, current expiry), so paying early does
 *    not burn remaining days.
 */

const crypto = require('crypto');

const KEYPASS_TIER = 'KEYPASS_PRO';
const KEYPASS_PLAN_CODE = 'keypass_monthly';
const FREE_TIER = 'FREE';
const FREE_PLAN_CODE = 'free';
const KEYPASS_PRICE_INR = 49;
const KEYPASS_PRICE_PAISE = 4900;
const KEYPASS_CURRENCY = 'INR';
const KEYPASS_DURATION_DAYS = 30;

function isKeypassEntitlement(row, now = new Date()) {
  if (!row) return false;
  const notExpired = !row.expires_at || new Date(row.expires_at) > now;
  return (row.tier === KEYPASS_TIER || row.plan_code === KEYPASS_PLAN_CODE) &&
    row.status === 'active' && notExpired;
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Razorpay checkout handler signature (order_id|payment_id). */
function verifyCheckoutSignature({ orderId, paymentId, signature, keySecret }) {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeEqualStr(signature, expected);
}

/** Razorpay webhook signature over the RAW request body bytes. */
function verifyWebhookSignature({ rawBody, signature, webhookSecret }) {
  if (!rawBody || !signature || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  return timingSafeEqualStr(signature, expected);
}

/**
 * Normalise a Razorpay webhook payload into a grant decision.
 * Returns { action: 'grant'|'mark_failed'|'ignore', reason, orderId,
 * paymentId, userId, amountPaise, currency } — pure, no side effects.
 * Only payment.captured / order.paid with the exact Keypass amount and
 * currency may grant; anything else is ignored or marks the order failed.
 */
function parseWebhookEvent(payload) {
  const ignore = (reason) => ({ action: 'ignore', reason });
  if (!payload || typeof payload !== 'object') return ignore('malformed_payload');

  const event = payload.event;
  const payment = payload.payload?.payment?.entity || null;
  const order = payload.payload?.order?.entity || null;

  if (event === 'payment.failed') {
    if (!payment?.order_id) return ignore('failed_without_order');
    return { action: 'mark_failed', reason: 'payment_failed', orderId: payment.order_id, paymentId: payment.id || null };
  }

  if (event !== 'payment.captured' && event !== 'order.paid') {
    return ignore(`unhandled_event:${event || 'none'}`);
  }
  if (!payment?.id || !payment?.order_id) return ignore('missing_payment_entity');
  if (payment.status && payment.status !== 'captured' && payment.status !== 'authorized') {
    return ignore(`payment_not_captured:${payment.status}`);
  }
  if (Number(payment.amount) !== KEYPASS_PRICE_PAISE) return ignore('amount_mismatch');
  if ((payment.currency || KEYPASS_CURRENCY) !== KEYPASS_CURRENCY) return ignore('currency_mismatch');

  const notes = payment.notes || order?.notes || {};
  if (notes.plan && notes.plan !== KEYPASS_PLAN_CODE) return ignore('plan_mismatch');

  return {
    action: 'grant',
    reason: event,
    orderId: payment.order_id,
    paymentId: payment.id,
    userId: notes.userId || null,
    amountPaise: Number(payment.amount),
    currency: payment.currency || KEYPASS_CURRENCY,
  };
}

/**
 * Decide what an activation/webhook attempt means given the stored order.
 * order: { user_id, status, payment_id, amount_paise, currency } | null
 * Returns { decision: 'grant'|'duplicate'|'conflict'|'not_owned'|'unknown_order'|'amount_mismatch' }
 */
function decideGrant({ order, userId, paymentId }) {
  if (!order) return { decision: 'unknown_order' };
  if (userId && order.user_id !== userId) return { decision: 'not_owned' };
  if (Number(order.amount_paise) !== KEYPASS_PRICE_PAISE || order.currency !== KEYPASS_CURRENCY) {
    return { decision: 'amount_mismatch' };
  }
  if (order.status === 'paid') {
    return order.payment_id === paymentId
      ? { decision: 'duplicate' }
      : { decision: 'conflict' };
  }
  return { decision: 'grant' };
}

/** New expiry for a fresh grant: extend from max(now, current expiry). */
function computeExpiry(currentExpiresAt, now = new Date()) {
  const current = currentExpiresAt ? new Date(currentExpiresAt) : null;
  const base = current && current > now ? current : now;
  return new Date(base.getTime() + KEYPASS_DURATION_DAYS * 24 * 60 * 60 * 1000);
}

module.exports = {
  KEYPASS_TIER,
  KEYPASS_PLAN_CODE,
  FREE_TIER,
  FREE_PLAN_CODE,
  KEYPASS_PRICE_INR,
  KEYPASS_PRICE_PAISE,
  KEYPASS_CURRENCY,
  KEYPASS_DURATION_DAYS,
  isKeypassEntitlement,
  verifyCheckoutSignature,
  verifyWebhookSignature,
  parseWebhookEvent,
  decideGrant,
  computeExpiry,
};
