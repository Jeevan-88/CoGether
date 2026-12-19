-- ============================================================================
-- Migration 022: Keypass billing hardening — order ownership + webhook
-- idempotency. Razorpay checkout/webhook grants are gated on an atomic
-- status transition in billing.keypass_orders, so a duplicate webhook,
-- a retried activation, or webhook+activate racing can never double-grant.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS billing;

-- One row per checkout order we created (ownership: which user may
-- activate it, for exactly how much). status: created -> paid | failed.
CREATE TABLE IF NOT EXISTS billing.keypass_orders (
  order_id VARCHAR(160) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE CASCADE,
  provider VARCHAR(32) NOT NULL DEFAULT 'razorpay',
  plan_code VARCHAR(64) NOT NULL DEFAULT 'keypass_monthly',
  amount_paise INTEGER NOT NULL,
  currency VARCHAR(8) NOT NULL DEFAULT 'INR',
  status VARCHAR(32) NOT NULL DEFAULT 'created',
  payment_id VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A payment can pay for at most one order, ever.
CREATE UNIQUE INDEX IF NOT EXISTS uq_keypass_orders_payment_id
  ON billing.keypass_orders(payment_id)
  WHERE payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_keypass_orders_user_created
  ON billing.keypass_orders(user_id, created_at DESC);

-- Processed Razorpay webhook deliveries (x-razorpay-event-id). Insert
-- ON CONFLICT DO NOTHING: a redelivery is acknowledged without re-granting.
CREATE TABLE IF NOT EXISTS billing.webhook_events (
  provider VARCHAR(32) NOT NULL DEFAULT 'razorpay',
  event_id VARCHAR(160) NOT NULL,
  event_type VARCHAR(96),
  order_id VARCHAR(160),
  payment_id VARCHAR(160),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (provider, event_id)
);
