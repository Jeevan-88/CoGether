import React, { useCallback, useEffect, useState } from 'react';
import { API_URL } from '../../../config/api.js';
import './ExtensionTokenPanel.css';

/**
 * CoGether Extension token connect flow.
 *
 * A signed-in user mints a scoped, expiring, revocable extension token
 * (shown exactly once, never stored in the browser) and pastes it into
 * the CoGether Sync extension popup. The extension uses it only for
 * playback-state sync — it never holds the full account access token,
 * and no media is fetched/proxied/decrypted (no DRM bypass).
 */
export default function ExtensionTokenPanel({ accessToken, isGuest, onOpenAuth }) {
  const [tokens, setTokens] = useState([]);
  const [freshToken, setFreshToken] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const authHeaders = useCallback(
    () => ({ Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }),
    [accessToken]
  );

  const loadTokens = useCallback(async () => {
    if (!accessToken || isGuest) return;
    try {
      const res = await fetch(`${API_URL}/api/v1/cowatch/extension-tokens`, {
        headers: authHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) setTokens(data.tokens || []);
    } catch (_e) {
      /* panel stays usable; create/revoke surface their own errors */
    }
  }, [accessToken, isGuest, authHeaders]);

  useEffect(() => {
    loadTokens();
  }, [loadTokens]);

  const createToken = async () => {
    setBusy(true);
    setError('');
    setCopied(false);
    try {
      const res = await fetch(`${API_URL}/api/v1/cowatch/extension-tokens`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ label: 'CoGether Sync extension' })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.token) {
        setError(data.message || 'Could not create an extension token right now.');
        return;
      }
      setFreshToken(data);
      loadTokens();
    } catch (_e) {
      setError('Could not reach the CoGether server. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const revokeToken = async (id) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`${API_URL}/api/v1/cowatch/extension-tokens/${id}`, {
        method: 'DELETE',
        headers: authHeaders()
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data.message || 'Could not revoke that token.');
        return;
      }
      if (freshToken?.id === id) setFreshToken(null);
      loadTokens();
    } catch (_e) {
      setError('Could not reach the CoGether server. Please retry.');
    } finally {
      setBusy(false);
    }
  };

  const copyToken = async () => {
    if (!freshToken?.token) return;
    try {
      await navigator.clipboard.writeText(freshToken.token);
      setCopied(true);
    } catch (_e) {
      setError('Copy failed — select the token text and copy it manually.');
    }
  };

  const activeTokens = tokens.filter((t) => !t.revokedAt && new Date(t.expiresAt) > new Date());

  return (
    <section className="cw-ext-panel" aria-label="CoGether Extension token">
      <div className="cw-ext-copy">
        <strong>CoGether Extension sync</strong>
        <p>
          Watch on your own Netflix / Prime / Disney+ / Crunchyroll / YouTube account while
          CoWatch keeps play, pause and seek in sync. Create a token, paste it into the
          extension popup with your room code — it only syncs playback state, never the
          video itself, and you can revoke it anytime.
        </p>
      </div>
      {isGuest || !accessToken ? (
        <button type="button" className="cw-btn" onClick={onOpenAuth}>
          Sign in to get an extension token
        </button>
      ) : (
        <div className="cw-ext-actions">
          <button type="button" className="cw-btn" onClick={createToken} disabled={busy}>
            {busy ? 'Working…' : 'Create extension token'}
          </button>
          {activeTokens.length > 0 && (
            <ul className="cw-ext-list">
              {activeTokens.map((t) => (
                <li key={t.id}>
                  <span>
                    {t.label || 'Extension token'} · expires{' '}
                    {new Date(t.expiresAt).toLocaleDateString()}
                  </span>
                  <button
                    type="button"
                    className="cw-ext-revoke"
                    onClick={() => revokeToken(t.id)}
                    disabled={busy}
                  >
                    Revoke
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {freshToken?.token && (
        <div className="cw-ext-fresh" role="status">
          <p>
            Copy this token into the extension now — it is shown only once and expires{' '}
            {new Date(freshToken.expiresAt).toLocaleDateString()}.
          </p>
          <div className="cw-ext-token-row">
            <code>{freshToken.token}</code>
            <button type="button" className="cw-btn ghost" onClick={copyToken}>
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="cw-ext-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
