import React, { useEffect, useRef, useState } from 'react';
import {
  createVaultState, vaultGuess, vaultScore, hourlySeed, VAULT,
} from './wave3Logic.js';
import { postGameSync } from './builtinGames.js';
import { waveBtn, waveShell, waveHud, useBestScore } from './wave3Shared.jsx';

/**
 * Vault Cipher — original CoPlay deduction game.
 * Crack the vault's 4-digit code (digits 1–6, repeats allowed) in 8 tries.
 * After each guess: ● = right digit in the right place,
 * ○ = right digit in the wrong place. The code is seeded hourly, so the
 * whole room cracks the identical vault.
 */

const DIGIT_BG = ['', '#FFD60A', '#F87171', '#38BDF8', '#34D399', '#C084FC', '#F9A8D4'];

export default function VaultCipher() {
  const stateRef = useRef(null);
  if (!stateRef.current) stateRef.current = createVaultState(hourlySeed());
  const [entry, setEntry] = useState([]);
  const [, setTick] = useState(0);
  const [message, setMessage] = useState('Enter a 4-digit code, digits 1–6');
  const [best, recordBest] = useBestScore('cogether_best_vault-cipher');
  const state = stateRef.current;
  const score = vaultScore(state);

  useEffect(() => { postGameSync({ score }); }, [score]);

  const pressDigit = (d) => {
    if (state.over || entry.length >= VAULT.length) return;
    setEntry([...entry, d]);
  };

  const submit = () => {
    if (entry.length !== VAULT.length || state.over) return;
    const feedback = vaultGuess(state, entry);
    setEntry([]);
    setTick((t) => t + 1);
    if (!feedback) return;
    if (state.won) {
      setMessage(`Vault open! Cracked in ${state.attempts.length} ${state.attempts.length === 1 ? 'try' : 'tries'} 🎉`);
      recordBest(vaultScore(state));
      postGameSync({ score: vaultScore(state), over: true, won: true });
    } else if (state.over) {
      setMessage(`The vault stays shut. The code was ${state.code.join(' ')}`);
      recordBest(vaultScore(state));
      postGameSync({ score: vaultScore(state), over: true, won: false });
    } else {
      setMessage(`${feedback.exact} exact, ${feedback.present} misplaced — ${VAULT.maxAttempts - state.attempts.length} tries left`);
    }
  };

  const restart = () => {
    stateRef.current = createVaultState(
      hourlySeed() + Math.floor(Math.random() * 100000));
    setEntry([]);
    setMessage('A fresh vault, a fresh code');
    setTick((t) => t + 1);
    postGameSync({ score: 0 });
  };

  const peg = (filled, exact) => (
    <span style={{
      width: 12, height: 12, borderRadius: '50%', display: 'inline-block',
      background: filled ? (exact ? '#FFE500' : 'rgba(255,255,255,0.85)') : 'rgba(255,255,255,0.15)',
      border: '1px solid rgba(255,255,255,0.35)',
    }} />
  );

  return (
    <div style={waveShell('#2b2110')}>
      <div style={waveHud}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>🔐 Vault Cipher</span>
        <span>Tries <b style={{ color: '#FFE500', fontSize: 20 }}>{state.attempts.length}/{VAULT.maxAttempts}</b></span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 20 }}>{score.toLocaleString()}</b></span>
        <span style={{ opacity: 0.85 }}>Best {best.toLocaleString()}</span>
      </div>

      <div
        aria-label="Vault Cipher attempts"
        style={{
          display: 'flex', flexDirection: 'column', gap: 5,
          padding: 12, borderRadius: 18, minWidth: 'min(88vw, 320px)',
          background: 'rgba(255,255,255,0.06)',
          border: '1px solid rgba(255,255,255,0.14)',
        }}
      >
        {Array.from({ length: VAULT.maxAttempts }, (_, row) => {
          const attempt = state.attempts[row];
          const isCurrent = row === state.attempts.length && !state.over;
          const digits = attempt ? attempt.guess : isCurrent ? entry : [];
          return (
            <div key={row} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              opacity: attempt || isCurrent ? 1 : 0.35,
            }}>
              <span style={{ width: 18, fontSize: 12, opacity: 0.7 }}>{row + 1}</span>
              {Array.from({ length: VAULT.length }, (_, col) => {
                const d = digits[col];
                return (
                  <span key={col} style={{
                    width: 38, height: 38, borderRadius: 10,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 19, fontWeight: 900, color: '#14101f',
                    background: d ? DIGIT_BG[d] : 'rgba(0,0,0,0.35)',
                    border: isCurrent && col === entry.length
                      ? '2px solid #FFE500' : '1px solid rgba(255,255,255,0.2)',
                  }}>
                    {d || ''}
                  </span>
                );
              })}
              <span style={{ display: 'flex', gap: 4, marginLeft: 6 }}
                aria-label={attempt ? `${attempt.exact} exact, ${attempt.present} misplaced` : undefined}>
                {attempt
                  ? [...Array(VAULT.length)].map((_, i) => (
                    <React.Fragment key={i}>
                      {peg(i < attempt.exact + attempt.present, i < attempt.exact)}
                    </React.Fragment>
                  ))
                  : null}
              </span>
            </div>
          );
        })}
      </div>

      <div style={{ minHeight: 22, fontSize: 14, textAlign: 'center' }} aria-live="polite">
        {message}
      </div>

      {!state.over ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          {Array.from({ length: VAULT.digits }, (_, i) => i + 1).map((d) => (
            <button
              key={d} type="button" aria-label={`Digit ${d}`}
              onClick={() => pressDigit(d)}
              style={{
                width: 46, height: 46, borderRadius: 12, padding: 0,
                border: '1px solid rgba(255,255,255,0.3)', background: DIGIT_BG[d],
                color: '#14101f', fontSize: 20, fontWeight: 900, cursor: 'pointer',
                fontFamily: 'Barlow, sans-serif',
              }}
            >
              {d}
            </button>
          ))}
          <button type="button" style={waveBtn} onClick={() => setEntry(entry.slice(0, -1))}>
            ⌫
          </button>
          <button
            type="button"
            style={{ ...waveBtn, opacity: entry.length === VAULT.length ? 1 : 0.45 }}
            onClick={submit}
          >
            Try code
          </button>
        </div>
      ) : (
        <button type="button" style={waveBtn} onClick={restart}>New vault</button>
      )}
      <div style={{ fontSize: 12, opacity: 0.7 }}>
        ● right place · ○ wrong place · same hourly code for everyone in the room
      </div>
    </div>
  );
}
