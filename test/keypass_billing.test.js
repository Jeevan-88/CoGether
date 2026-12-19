/**
 * Keypass billing hardening tests — mocked DB/signatures, NO live keys.
 * Covers: tier alignment, checkout+webhook signature verify, webhook
 * fail-closed, order ownership, idempotency (duplicate activate/webhook
 * never double-grants), amount/plan validation, paywall gate states.
 */
const crypto = require('crypto');
const path = require('path');
const { pathToFileURL } = require('url');
const core = require('../server/routes/billingCore.js');
const { createBillingRouter } = require('../server/routes/billing.js');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}

const KEY_SECRET = 'test_key_secret_not_live';
const WEBHOOK_SECRET = 'test_webhook_secret_not_live';
const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

/** Minimal in-memory DB implementing exactly the SQL shapes billing.js uses. */
function makeFakeDb() {
  const orders = new Map();
  const entitlements = new Map();
  const webhookEvents = new Map();
  return {
    orders, entitlements, webhookEvents,
    async query(sql, params = []) {
      const s = sql.replace(/\s+/g, ' ').trim();
      if (s.startsWith('INSERT INTO billing.keypass_orders')) {
        const [order_id, user_id, provider, plan_code, amount_paise, currency] = params;
        if (!orders.has(order_id)) {
          orders.set(order_id, { order_id, user_id, provider, plan_code, amount_paise, currency, status: 'created', payment_id: null });
        }
        return { rows: [], rowCount: 1 };
      }
      if (s.startsWith('SELECT') && s.includes('billing.keypass_orders')) {
        const row = orders.get(params[0]);
        return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
      }
      if (s.startsWith('UPDATE billing.keypass_orders') && s.includes("status = 'paid'")) {
        const row = orders.get(params[0]);
        if (row && (row.status === 'created' || row.status === 'failed')) {
          row.status = 'paid'; row.payment_id = params[1];
          return { rows: [{ order_id: row.order_id }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      }
      if (s.startsWith('UPDATE billing.keypass_orders') && s.includes("status = 'failed'")) {
        const row = orders.get(params[0]);
        if (row && row.status === 'created') row.status = 'failed';
        return { rows: [], rowCount: 1 };
      }
      if (s.startsWith('INSERT INTO billing.webhook_events')) {
        const key = `razorpay:${params[0]}`;
        if (!webhookEvents.has(key)) webhookEvents.set(key, params);
        return { rows: [], rowCount: 1 };
      }
      if (s.startsWith('SELECT') && s.includes('identity.entitlements')) {
        const row = entitlements.get(params[0]);
        return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
      }
      if (s.startsWith('INSERT INTO identity.entitlements')) {
        const [user_id, expires_at, provider, ref, amount] = params;
        const existing = entitlements.get(user_id);
        const keepExpiry = existing && existing.payment_reference === ref;
        const row = {
          user_id, tier: 'KEYPASS_PRO', plan_code: 'keypass_monthly', status: 'active',
          expires_at: keepExpiry ? existing.expires_at
            : (existing?.expires_at && new Date(existing.expires_at) > new Date(expires_at) ? existing.expires_at : expires_at),
          payment_provider: provider, payment_reference: ref, amount_inr: amount,
        };
        entitlements.set(user_id, row);
        return { rows: [{ ...row }], rowCount: 1 };
      }
      throw new Error(`fake db: unhandled SQL: ${s.slice(0, 80)}`);
    },
  };
}

function invoke(router, method, urlPath, { body = {}, headers = {}, rawBody = null, userId = 'user-a' } = {}) {
  return new Promise((resolve) => {
    const norm = {};
    for (const [k, v] of Object.entries(headers)) norm[k.toLowerCase()] = v;
    const req = {
      method, url: urlPath, path: urlPath.split('?')[0], body, headers: norm,
      cookies: {}, ip: '127.0.0.1', rawBody, testUserId: userId,
      get: (h) => norm[h.toLowerCase()],
    };
    let statusCode = 200;
    const res = {
      status(code) { statusCode = code; return res; },
      setHeader() {}, cookie() {}, clearCookie() {},
      json(data) { resolve({ status: statusCode, body: data }); },
      send(data) { resolve({ status: statusCode, body: data }); },
    };
    router.handle(req, res, () => resolve({ status: 404, body: {} }));
  });
}

function makeRouter(db, env) {
  return createBillingRouter({
    db,
    redis: { consumeRateLimit: async () => ({ allowed: true }) },
    requireAuth: (req, _res, next) => { req.user = { id: req.testUserId }; next(); },
    logger: { error() {}, warn() {}, info() {} },
    env,
    fetchImpl: async () => ({
      ok: true, status: 200,
      json: async () => ({ id: `order_${crypto.randomBytes(4).toString('hex')}` }),
    }),
  });
}

const capturedPayload = (orderId, paymentId, userId = 'user-a', amount = 4900) => ({
  event: 'payment.captured',
  payload: { payment: { entity: {
    id: paymentId, order_id: orderId, amount, currency: 'INR', status: 'captured',
    notes: { userId, plan: 'keypass_monthly' },
  } } },
});

(async () => {
  // --- Pure core ---
  check('tier/plan/price constants aligned (₹49, 4900p, 30d)',
    core.KEYPASS_TIER === 'KEYPASS_PRO' && core.KEYPASS_PLAN_CODE === 'keypass_monthly' &&
    core.KEYPASS_PRICE_INR === 49 && core.KEYPASS_PRICE_PAISE === 4900 && core.KEYPASS_DURATION_DAYS === 30);
  check('isKeypassEntitlement respects tier+status+expiry',
    core.isKeypassEntitlement({ tier: 'KEYPASS_PRO', plan_code: 'keypass_monthly', status: 'active', expires_at: new Date(Date.now() + 864e5) }) &&
    !core.isKeypassEntitlement({ tier: 'KEYPASS_PRO', plan_code: 'keypass_monthly', status: 'active', expires_at: new Date(Date.now() - 864e5) }) &&
    !core.isKeypassEntitlement({ tier: 'FREE', plan_code: 'free', status: 'active', expires_at: null }));
  const sig = hmac(KEY_SECRET, 'order_1|pay_1');
  check('checkout signature verifies / rejects tamper / rejects missing secret',
    core.verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_1', signature: sig, keySecret: KEY_SECRET }) &&
    !core.verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_2', signature: sig, keySecret: KEY_SECRET }) &&
    !core.verifyCheckoutSignature({ orderId: 'order_1', paymentId: 'pay_1', signature: sig, keySecret: '' }));
  const raw = Buffer.from(JSON.stringify(capturedPayload('order_1', 'pay_1')));
  check('webhook signature verifies over raw bytes / rejects re-serialised body',
    core.verifyWebhookSignature({ rawBody: raw, signature: hmac(WEBHOOK_SECRET, raw), webhookSecret: WEBHOOK_SECRET }) &&
    !core.verifyWebhookSignature({ rawBody: Buffer.from(raw.toString() + ' '), signature: hmac(WEBHOOK_SECRET, raw), webhookSecret: WEBHOOK_SECRET }));
  check('webhook parse: captured grants, wrong amount/plan ignored, failed marks',
    core.parseWebhookEvent(capturedPayload('o', 'p')).action === 'grant' &&
    core.parseWebhookEvent(capturedPayload('o', 'p', 'user-a', 100)).action === 'ignore' &&
    core.parseWebhookEvent({ event: 'payment.failed', payload: { payment: { entity: { id: 'p', order_id: 'o' } } } }).action === 'mark_failed' &&
    core.parseWebhookEvent({ event: 'refund.created', payload: {} }).action === 'ignore');
  const now = new Date('2026-12-19T00:00:00Z');
  check('expiry extends from current expiry when renewing early',
    core.computeExpiry(new Date('2027-01-10T00:00:00Z'), now).toISOString() === '2027-02-09T00:00:00.000Z' &&
    core.computeExpiry(new Date('2026-01-01T00:00:00Z'), now).toISOString() === '2027-01-18T00:00:00.000Z');

  // --- Router: live-key shape with mocked Razorpay order API ---
  const db = makeFakeDb();
  const env = { NODE_ENV: 'production', RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: KEY_SECRET, RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET };
  const router = makeRouter(db, env);

  const status = await invoke(router, 'GET', '/status');
  check('status reports checkoutEnabled + price when keys configured',
    status.body.keypass.checkoutEnabled === true && status.body.keypass.priceInr === 49 &&
    status.body.keypass.webhookConfigured === true && status.body.entitlement.isPro === false);

  const pubConfig = await invoke(router, 'GET', '/keypass/config');
  check('public keypass config readable without auth (paywall gate)',
    pubConfig.body.keypass.checkoutEnabled === true && pubConfig.body.keypass.priceInr === 49 &&
    !('entitlement' in pubConfig.body));

  const created = await invoke(router, 'POST', '/keypass/create-order');
  const orderId = created.body.orderId;
  check('create-order persists ownership row',
    created.body.success && db.orders.get(orderId)?.user_id === 'user-a' &&
    db.orders.get(orderId)?.amount_paise === 4900);

  const paySig = hmac(KEY_SECRET, `${orderId}|pay_100`);
  const badSig = await invoke(router, 'POST', '/keypass/activate',
    { body: { orderId, paymentId: 'pay_100', signature: 'deadbeef' } });
  check('activate rejects bad signature', badSig.status === 400 && !db.entitlements.has('user-a'));

  const notOwned = await invoke(router, 'POST', '/keypass/activate',
    { body: { orderId, paymentId: 'pay_100', signature: paySig }, userId: 'user-b' });
  check('activate rejects non-owner even with valid signature',
    notOwned.status === 403 && !db.entitlements.has('user-b'));

  const unknown = await invoke(router, 'POST', '/keypass/activate',
    { body: { orderId: 'order_nope', paymentId: 'pay_9', signature: hmac(KEY_SECRET, 'order_nope|pay_9') } });
  check('activate rejects unknown order', unknown.status === 404);

  const ok = await invoke(router, 'POST', '/keypass/activate',
    { body: { orderId, paymentId: 'pay_100', signature: paySig } });
  const expiry1 = db.entitlements.get('user-a').expires_at;
  check('activate grants Keypass 30 days',
    ok.body.success && ok.body.entitlement.isPro && ok.body.entitlement.tier === 'KEYPASS_PRO' &&
    Math.abs(new Date(expiry1) - Date.now() - 30 * 864e5) < 60e3);

  const dup = await invoke(router, 'POST', '/keypass/activate',
    { body: { orderId, paymentId: 'pay_100', signature: paySig } });
  check('duplicate activate is idempotent (no double extension)',
    dup.body.success && dup.body.alreadyActive === true &&
    String(db.entitlements.get('user-a').expires_at) === String(expiry1));

  const conflict = await invoke(router, 'POST', '/keypass/activate',
    { body: { orderId, paymentId: 'pay_101', signature: hmac(KEY_SECRET, `${orderId}|pay_101`) } });
  check('same order different payment conflicts', conflict.status === 409);

  // Webhook duplicate of the same payment: acknowledged, no re-grant.
  const whRaw = Buffer.from(JSON.stringify(capturedPayload(orderId, 'pay_100')));
  const wh = await invoke(router, 'POST', '/keypass/webhook', {
    body: JSON.parse(whRaw), rawBody: whRaw,
    headers: { 'x-razorpay-signature': hmac(WEBHOOK_SECRET, whRaw), 'x-razorpay-event-id': 'evt_1' },
  });
  check('webhook duplicate after activate does not double-grant',
    wh.status === 200 && wh.body.outcome === 'duplicate' &&
    String(db.entitlements.get('user-a').expires_at) === String(expiry1));

  // Webhook-first grant on a fresh order, delivered twice.
  const created2 = await invoke(router, 'POST', '/keypass/create-order');
  const order2 = created2.body.orderId;
  const wh2Raw = Buffer.from(JSON.stringify(capturedPayload(order2, 'pay_200')));
  const whHeaders = { 'x-razorpay-signature': hmac(WEBHOOK_SECRET, wh2Raw), 'x-razorpay-event-id': 'evt_2' };
  const wh2 = await invoke(router, 'POST', '/keypass/webhook',
    { body: JSON.parse(wh2Raw), rawBody: wh2Raw, headers: whHeaders });
  const expiry2 = db.entitlements.get('user-a').expires_at;
  const wh2dup = await invoke(router, 'POST', '/keypass/webhook',
    { body: JSON.parse(wh2Raw), rawBody: wh2Raw, headers: whHeaders });
  check('webhook grants once (renewal extends), redelivery is duplicate',
    wh2.body.outcome === 'granted' && new Date(expiry2) > new Date(expiry1) &&
    wh2dup.body.outcome === 'duplicate' &&
    String(db.entitlements.get('user-a').expires_at) === String(expiry2));

  const whBad = await invoke(router, 'POST', '/keypass/webhook',
    { body: JSON.parse(wh2Raw), rawBody: wh2Raw, headers: { 'x-razorpay-signature': 'bad' } });
  check('webhook rejects bad signature', whBad.status === 400);

  const whUnknownRaw = Buffer.from(JSON.stringify(capturedPayload('order_ghost', 'pay_300')));
  const whUnknown = await invoke(router, 'POST', '/keypass/webhook', {
    body: JSON.parse(whUnknownRaw), rawBody: whUnknownRaw,
    headers: { 'x-razorpay-signature': hmac(WEBHOOK_SECRET, whUnknownRaw), 'x-razorpay-event-id': 'evt_3' },
  });
  check('webhook unknown order acked+ignored (no retry storm, no grant)',
    whUnknown.status === 200 && whUnknown.body.outcome === 'unknown_order');

  // Fail closed: no webhook secret / no keys in production.
  const db2 = makeFakeDb();
  const noSecretRouter = makeRouter(db2, { NODE_ENV: 'production', RAZORPAY_KEY_ID: 'x', RAZORPAY_KEY_SECRET: KEY_SECRET });
  const whNoSecret = await invoke(noSecretRouter, 'POST', '/keypass/webhook',
    { body: {}, rawBody: Buffer.from('{}'), headers: { 'x-razorpay-signature': 'x' } });
  check('webhook fails closed when RAZORPAY_WEBHOOK_SECRET unset', whNoSecret.status === 503);

  const bareRouter = makeRouter(makeFakeDb(), { NODE_ENV: 'production' });
  const bareOrder = await invoke(bareRouter, 'POST', '/keypass/create-order');
  const bareStatus = await invoke(bareRouter, 'GET', '/status');
  check('production without keys: create-order 503, checkoutEnabled false',
    bareOrder.status === 503 && bareStatus.body.keypass.checkoutEnabled === false &&
    bareStatus.body.keypass.sandboxPreview === false);

  // Sandbox: dev only, labelled, duplicate-safe.
  const db3 = makeFakeDb();
  const sandboxRouter = makeRouter(db3, { NODE_ENV: 'development' });
  const sbOrder = await invoke(sandboxRouter, 'POST', '/keypass/create-order');
  const sbAct = await invoke(sandboxRouter, 'POST', '/keypass/activate',
    { body: { provider: 'sandbox_preview', orderId: sbOrder.body.orderId } });
  const sbExpiry = db3.entitlements.get('user-a').expires_at;
  const sbDup = await invoke(sandboxRouter, 'POST', '/keypass/activate',
    { body: { provider: 'sandbox_preview', orderId: sbOrder.body.orderId } });
  check('sandbox preview grants once, labelled no real payment',
    sbOrder.body.provider === 'sandbox_preview' && sbAct.body.success &&
    /No real payment/.test(sbAct.body.message) && sbDup.body.alreadyActive === true &&
    String(db3.entitlements.get('user-a').expires_at) === String(sbExpiry));

  // --- Frontend paywall gate ---
  const gate = await import(pathToFileURL(path.join(__dirname, '..', 'client/src/modules/pricing/keypassGate.js')).href);
  check('gate: flag off -> coming soon even if server configured',
    gate.decideKeypassGate({ flagEnabled: false, serverKeypass: { checkoutEnabled: true } }).state === 'coming_soon');
  check('gate: flag on + server configured -> live',
    gate.decideKeypassGate({ flagEnabled: true, serverKeypass: { checkoutEnabled: true } }).canCheckout === true);
  check('gate: flag on, no keys, prod build -> coming soon (no fake checkout)',
    gate.decideKeypassGate({ flagEnabled: true, isDev: false, serverKeypass: { checkoutEnabled: false, sandboxPreview: true } }).state === 'coming_soon');
  check('gate: sandbox only in dev build',
    gate.decideKeypassGate({ flagEnabled: true, isDev: true, serverKeypass: { sandboxPreview: true } }).state === 'sandbox');
  check('gate: unknown server status fails closed',
    gate.decideKeypassGate({ flagEnabled: true, isDev: true, serverKeypass: null }).state === 'coming_soon');

  console.log(`\nKeypass billing: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
