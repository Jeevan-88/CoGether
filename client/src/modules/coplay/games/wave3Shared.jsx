import { useState } from 'react';

/** Shared chrome for Sprint 3 built-ins, matching the earlier games' feel. */

export const waveBtn = {
  border: '1px solid rgba(255,229,0,0.5)', background: 'rgba(16,14,32,0.9)',
  color: '#fff', borderRadius: 999, padding: '8px 18px', fontWeight: 800,
  fontSize: 13, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
};

export const waveShell = (inner) => ({
  width: '100%', height: '100%', minHeight: 340, display: 'flex',
  flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
  gap: 12, padding: 16, boxSizing: 'border-box', color: '#fff',
  background: `radial-gradient(circle at 50% 20%, ${inner}, #07070f)`,
  fontFamily: 'Barlow, sans-serif',
});

export const waveHud = {
  display: 'flex', gap: 20, alignItems: 'baseline', flexWrap: 'wrap',
  justifyContent: 'center', textAlign: 'center', fontSize: 14,
};

/** Personal best in localStorage, like Prism Pop / Lantern Dash. */
export function useBestScore(key) {
  const [best, setBest] = useState(() => {
    try { return Number(localStorage.getItem(key)) || 0; } catch { return 0; }
  });
  const record = (score) => setBest((prev) => {
    const next = Math.max(prev, score);
    try { localStorage.setItem(key, String(next)); } catch { /* ignore */ }
    return next;
  });
  return [best, record];
}
