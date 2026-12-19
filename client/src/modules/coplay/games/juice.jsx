import React, { useEffect, useRef } from 'react';

/**
 * Shared CoPlay juice: WebAudio synth SFX (no assets), particle bursts,
 * screen shake and copyable share results. Used by the wave-5 games and
 * retrofitted into Comet Catch / Echo Tiles. Sound starts on first user
 * gesture (browser autoplay rules) and respects a persisted mute.
 */

let ctx = null;
let muted = false;
try { muted = localStorage.getItem('cogether_muted') === '1'; } catch { /* ignore */ }

export function isMuted() { return muted; }
export function toggleMuted() {
  muted = !muted;
  try { localStorage.setItem('cogether_muted', muted ? '1' : '0'); } catch { /* ignore */ }
  return muted;
}

function audio() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** One synth tone. freq Hz, dur seconds, type oscillator, gain 0..1. */
export function tone(freq, { dur = 0.16, type = 'sine', gain = 0.16, delay = 0, slideTo = null } = {}) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
export const pentaNote = (i) => PENTA[Math.max(0, Math.min(PENTA.length - 1, i))];

export const sfx = {
  pop: (combo = 0) => tone(pentaNote(2 + Math.min(combo, 7)), { dur: 0.14, type: 'triangle', gain: 0.2, slideTo: pentaNote(4 + Math.min(combo, 7)) }),
  blip: (i = 0) => tone(pentaNote(i), { dur: 0.22, type: 'sine', gain: 0.18 }),
  chime: (tier = 1) => {
    const base = Math.min(tier, 6);
    [0, 2, 4].forEach((step, k) => tone(pentaNote(base + step), { dur: 0.34, type: 'triangle', gain: 0.16, delay: k * 0.07 }));
  },
  fanfare: () => [0, 2, 4, 7].forEach((step, k) => tone(pentaNote(step), { dur: 0.4, type: 'triangle', gain: 0.18, delay: k * 0.1 })),
  buzz: () => tone(130, { dur: 0.24, type: 'sawtooth', gain: 0.1, slideTo: 82 }),
  thud: () => tone(96, { dur: 0.2, type: 'sine', gain: 0.28, slideTo: 48 }),
  stamp: () => { tone(180, { dur: 0.12, type: 'square', gain: 0.12, slideTo: 70 }); tone(523.25, { dur: 0.25, type: 'triangle', gain: 0.14, delay: 0.05 }); },
  whoosh: () => tone(320, { dur: 0.28, type: 'sine', gain: 0.07, slideTo: 880 }),
};

/** Copy a shareable result line; resolves true when copied. */
export async function copyResult(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch { return false; }
  }
}

/**
 * One-shot particle burst centred in its (position:relative) parent.
 * Render with a changing `burstKey` to fire again; unmounts itself via
 * onDone after the animation. Pure DOM + Web Animations, no canvas loop.
 */
export function ParticleBurst({ burstKey, colors = ['#FFE500', '#FF8A3D', '#7DD3FC', '#fff'], count = 22, onDone }) {
  const ref = useRef(null);
  useEffect(() => {
    const host = ref.current;
    if (!host) return undefined;
    const parts = [...host.children];
    const anims = parts.map((el, i) => {
      const angle = (i / parts.length) * Math.PI * 2 + (i % 5) * 0.35;
      const dist = 46 + (i % 7) * 16;
      return el.animate([
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
        {
          transform: `translate(calc(-50% + ${Math.cos(angle) * dist}px), calc(-50% + ${Math.sin(angle) * dist + 34}px)) scale(0.15)`,
          opacity: 0,
        },
      ], { duration: 620 + (i % 4) * 90, easing: 'cubic-bezier(.17,.84,.44,1)', fill: 'forwards' });
    });
    const t = setTimeout(() => { if (onDone) onDone(); }, 980);
    return () => { clearTimeout(t); anims.forEach((a) => a.cancel()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [burstKey]);
  return (
    <span ref={ref} aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', pointerEvents: 'none', zIndex: 5 }}>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          style={{
            position: 'absolute', width: 5 + (i % 4) * 2.5, height: 5 + (i % 4) * 2.5,
            borderRadius: i % 3 === 0 ? 2 : '50%',
            background: colors[i % colors.length],
            boxShadow: `0 0 8px ${colors[i % colors.length]}`,
          }}
        />
      ))}
    </span>
  );
}

/** Shake an element ref (wrong move / dud combo feedback). */
export function shakeEl(el) {
  if (!el || !el.animate) return;
  el.animate([
    { transform: 'translateX(0)' },
    { transform: 'translateX(-7px)' },
    { transform: 'translateX(6px)' },
    { transform: 'translateX(-4px)' },
    { transform: 'translateX(0)' },
  ], { duration: 300, easing: 'ease-in-out' });
}

export const muteBtnStyle = {
  border: '1px solid rgba(255,255,255,0.35)', background: 'rgba(16,14,32,0.85)',
  color: '#fff', borderRadius: 999, padding: '5px 12px', fontWeight: 700,
  fontSize: 12, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
};
