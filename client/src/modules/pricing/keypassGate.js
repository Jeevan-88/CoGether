/**
 * keypassGate.js — pure paywall gating for the ₹49 Keypass.
 *
 * Real checkout requires BOTH the build-time flag VITE_KEYPASS_ENABLED=true
 * AND the server reporting checkoutEnabled (Razorpay keys configured after
 * KYC). Anything else is an honest "coming soon" — never a fake checkout.
 * Sandbox preview is dev-build only and always labelled as no real payment.
 *
 * decideKeypassGate({ flagEnabled, isDev, serverKeypass }) ->
 *   { state: 'live' | 'sandbox' | 'coming_soon', canCheckout, label }
 * serverKeypass: the `keypass` object from GET /api/v1/billing/status
 * (null while loading / on error -> coming_soon, fail closed).
 */
export function decideKeypassGate({ flagEnabled = false, isDev = false, serverKeypass = null } = {}) {
  if (flagEnabled && serverKeypass?.checkoutEnabled) {
    return { state: 'live', canCheckout: true, label: 'Pay ₹49 & Unlock Access' };
  }
  if (flagEnabled && isDev && serverKeypass?.sandboxPreview) {
    return { state: 'sandbox', canCheckout: true, label: 'Sandbox Preview — No Real Payment' };
  }
  return { state: 'coming_soon', canCheckout: false, label: 'Keypass Coming Soon' };
}

export function keypassFlagEnabled(env) {
  return env?.VITE_KEYPASS_ENABLED === 'true';
}
