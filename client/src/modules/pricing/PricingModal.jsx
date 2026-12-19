import React, { useEffect, useState } from 'react';
import { X, ShieldCheck, CheckCircle2, ArrowRight, Sparkles, AlertCircle } from 'lucide-react';
import { useAuth } from '../../core/AuthContext.jsx';
import { API_URL, parseApiResponse, formatNetworkError } from '../../config/api.js';
import { analytics } from '../../core/analytics.js';
import { decideKeypassGate, keypassFlagEnabled } from './keypassGate.js';
import './PricingModal.css';

export default function PricingModal({ onClose, onSuccess }) {
  const { isAuthenticated, user, accessToken, restoreSession } = useAuth();
  const [step, setStep] = useState('summary'); // summary | checkout | success
  const [upiId, setUpiId] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [serverKeypass, setServerKeypass] = useState(null);
  const [sandboxActivated, setSandboxActivated] = useState(false);

  // Paywall gate: real checkout only when the build flag is on AND the
  // server reports Razorpay configured (post-KYC). Otherwise honest
  // "coming soon" — never a fake checkout success.
  const gate = decideKeypassGate({
    flagEnabled: keypassFlagEnabled(import.meta.env),
    isDev: import.meta.env.DEV,
    serverKeypass,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const headers = {};
        if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
        const res = await fetch(`${API_URL}/api/v1/billing/keypass/config`, { headers, credentials: 'include' });
        const data = await parseApiResponse(res);
        if (!cancelled && res.ok && data.success) setServerKeypass(data.keypass || null);
      } catch { /* gate stays coming_soon (fail closed) */ }
    })();
    return () => { cancelled = true; };
  }, [accessToken]);

  const handlePay = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!gate.canCheckout) {
      setErrorMessage('Keypass payments are not live yet. No payment has been taken.');
      return;
    }
    if (!isAuthenticated || user?.isGuest) {
      setErrorMessage('Please sign in with your CoGether account before unlocking Keypass.');
      return;
    }

    setLoading(true);
    try {
      analytics.trackEvent('keypass_checkout_started');
      const headers = { 'Content-Type': 'application/json' };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

      const orderRes = await fetch(`${API_URL}/api/v1/billing/keypass/create-order`, {
        method: 'POST',
        headers,
        credentials: 'include'
      });
      const orderData = await parseApiResponse(orderRes);

      if (!orderRes.ok || !orderData.success) {
        setErrorMessage(
          orderData.message || 'Live payment gateway is not configured on this server yet.'
        );
        return;
      }

      if (orderData.provider === 'razorpay' && window.Razorpay) {
        await new Promise((resolve, reject) => {
          const rzp = new window.Razorpay({
            key: orderData.keyId,
            amount: orderData.amountPaise,
            currency: orderData.currency || 'INR',
            name: 'CoGether',
            description: 'Master Keypass Monthly Membership',
            order_id: orderData.orderId,
            prefill: { email: user?.email || '', name: user?.displayName || '' },
            handler: async (paymentResp) => {
              try {
                const verifyRes = await fetch(`${API_URL}/api/v1/billing/keypass/activate`, {
                  method: 'POST',
                  headers,
                  credentials: 'include',
                  body: JSON.stringify({
                    provider: 'razorpay',
                    orderId: paymentResp.razorpay_order_id,
                    paymentId: paymentResp.razorpay_payment_id,
                    signature: paymentResp.razorpay_signature
                  })
                });
                const verifyData = await parseApiResponse(verifyRes);
                if (!verifyRes.ok || !verifyData.success) {
                  reject(new Error(verifyData.message || 'Payment verification failed.'));
                  return;
                }
                resolve(verifyData);
              } catch (err) {
                reject(err);
              }
            },
            modal: {
              ondismiss: () => reject(new Error('Checkout cancelled before completion.'))
            }
          });
          rzp.open();
        });
      } else if (orderData.provider === 'sandbox_preview') {
        const activateRes = await fetch(`${API_URL}/api/v1/billing/keypass/activate`, {
          method: 'POST',
          headers,
          credentials: 'include',
          body: JSON.stringify({
            provider: 'sandbox_preview',
            orderId: orderData.orderId,
            upiId: upiId.trim()
          })
        });
        const activateData = await parseApiResponse(activateRes);
        if (!activateRes.ok || !activateData.success) {
          setErrorMessage(activateData.message || 'Activation failed.');
          return;
        }
        setSandboxActivated(true);
      } else {
        setErrorMessage('Razorpay checkout script is unavailable right now. Please try again later.');
        return;
      }

      analytics.trackEvent('keypass_activated');
      await restoreSession?.().catch(() => {});
      setStep('success');
      if (onSuccess) onSuccess();
    } catch (err) {
      setErrorMessage(formatNetworkError(err, 'Checkout failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay fade-in">
      <div className="pricing-modal-card">
        <button className="modal-close" onClick={onClose} aria-label="Close modal">
          <X size={18} />
        </button>

        {step === 'summary' && (
          <div className="pricing-summary-view">
            <div className="badge-glow">[ ALL-ACCESS KEYPASS ]</div>
            <h2>CoGether Master Keypass</h2>
            <p className="modal-sub">One payment unlocks 30 days of Keypass membership. No auto-renewal — renew only if you want to.</p>

            <div className="price-box">
              <span className="price-currency">₹</span>
              <span className="price-number">49</span>
              <span className="price-unit">/ 30 days</span>
            </div>

            <ul className="modal-feature-list">
              <li><CheckCircle2 size={16} /> Together Overlay shared-room camera for you and your partner</li>
              <li><CheckCircle2 size={16} /> Keypass member tier on your CoGether profile</li>
              <li><CheckCircle2 size={16} /> Early access to new CoPlay, CoWatch, CoShop & CoStudy features as they roll out</li>
              <li><CheckCircle2 size={16} /> Directly supports a student-built, self-funded CoGether</li>
            </ul>

            {gate.state === 'coming_soon' ? (
              <>
                <button className="btn-pay-now" disabled aria-disabled="true">
                  Keypass Coming Soon
                </button>
                <p className="modal-sub" style={{ marginTop: '10px' }}>
                  Payments are not live yet — we are completing payment setup.
                  Nothing to pay today, and no card or UPI details are collected here.
                </p>
              </>
            ) : (
              <button className="btn-pay-now" onClick={() => setStep('checkout')}>
                {gate.state === 'sandbox' ? 'Open Sandbox Preview (No Real Payment)' : 'Acquire Master Keypass (₹49)'} <ArrowRight size={16} />
              </button>
            )}
          </div>
        )}

        {step === 'checkout' && (
          <div className="pricing-checkout-view">
            <div className="razorpay-header">
              <ShieldCheck size={20} className="shield-icon" />
              <span>Secure Instant Payment</span>
            </div>

            <div className="order-summary-row">
              <span>Plan: CoGether Master Keypass</span>
              <strong>₹49.00</strong>
            </div>

            <form onSubmit={handlePay} className="checkout-form">
              <label>Payment Method</label>
              <div className="payment-options">
                <label className="payment-radio active">
                  <input type="radio" name="pay" defaultChecked />
                  <span>UPI (Google Pay / PhonePe / Paytm / BHIM)</span>
                </label>
              </div>

              <input
                type="text"
                placeholder="UPI ID (optional — Razorpay collects payment securely)"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="upi-input"
              />

              {errorMessage && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '8px',
                  background: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239, 68, 68, 0.4)',
                  color: '#fca5a5', padding: '10px 12px', borderRadius: '10px', fontSize: '12px', marginBottom: '10px'
                }}>
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button type="submit" className="btn-confirm-pay" disabled={loading || !gate.canCheckout}>
                {loading ? 'Activating Keypass...' : gate.label}
              </button>
            </form>
          </div>
        )}

        {step === 'success' && (
          <div className="pricing-success-view">
            <div className="success-icon-circle">
              <CheckCircle2 size={40} />
            </div>
            <h2>{sandboxActivated ? 'Sandbox Preview Activated' : 'Keypass Activated!'}</h2>
            <p>{sandboxActivated
              ? 'This is a local sandbox preview — no real payment was taken and no live membership was purchased.'
              : 'Your CoGether Master Keypass is active for 30 days. Thank you for supporting CoGether!'}</p>

            <button className="btn-continue" onClick={onClose}>
              Enter CoGether Hub <Sparkles size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
