import React, { useEffect, useRef, useState } from 'react';
import {
  createSerpentState, stepSerpent, serpentTurn, hourlySeed, SERPENT,
} from './wave4Logic.js';
import { postGameSync, isTypingTarget } from './builtinGames.js';
import { waveBtn, useBestScore } from './wave3Shared.jsx';

/**
 * Serpent Trail — original grid serpent. Glide through a moonlit
 * meadow eating ember orbs (every fifth is golden), grow to length
 * twenty to win, and never bite your own tail. Painted on canvas:
 * textured checker meadow, tapered gradient serpent with eyes and
 * tongue, glowing orbs. Orb spawns are seeded hourly, so room
 * partners chase the identical trail.
 */

export default function SerpentTrail() {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);
  if (!stateRef.current) stateRef.current = createSerpentState(hourlySeed());
  const [phase, setPhase] = useState('idle'); // idle | playing | over
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [, setTick] = useState(0);
  const [best, recordBest] = useBestScore('cogether_best_serpent-trail');
  const state = stateRef.current;

  useEffect(() => { postGameSync({ score: state.score }); }, [state.score]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const start = last;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = (now - start) / 1000;
      const st = stateRef.current;

      if (phaseRef.current === 'playing') {
        // Speed ramps gently as the serpent grows.
        const interval = Math.max(0.085, 0.17 - st.snake.length * 0.004);
        acc += dt;
        while (acc >= interval && phaseRef.current === 'playing') {
          acc -= interval;
          const events = stepSerpent(st);
          if (events.includes('over') || events.includes('won')) {
            recordBest(st.score);
            postGameSync({ score: st.score, over: true, won: st.won });
            setPhase('over');
          }
          setTick((v) => v + 1);
        }
      }

      const W = canvas.width;
      const cell = W / SERPENT.size;
      // Meadow checker with radial moonlight.
      for (let y = 0; y < SERPENT.size; y++) {
        for (let x = 0; x < SERPENT.size; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#173d2a' : '#123222';
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
      // grass speckles (stable pseudo-random per cell)
      ctx.fillStyle = 'rgba(140,230,170,0.35)';
      for (let i = 0; i < 190; i++) {
        const gx = ((i * 197.3) % W);
        const gy = ((i * 131.7) % W);
        ctx.fillRect(gx, gy, 2, 4.5);
      }
      const moon = ctx.createRadialGradient(W * 0.72, W * 0.2, 10, W * 0.72, W * 0.2, W * 0.85);
      moon.addColorStop(0, 'rgba(190,230,255,0.22)');
      moon.addColorStop(1, 'rgba(190,230,255,0)');
      ctx.fillStyle = moon;
      ctx.fillRect(0, 0, W, W);

      // Orb
      if (st.orb) {
        const ox = (st.orb.x + 0.5) * cell;
        const oy = (st.orb.y + 0.5) * cell;
        const pulse = 1 + Math.sin(t * 5) * 0.13;
        const r = cell * 0.34 * pulse;
        const glow = ctx.createRadialGradient(ox, oy, 1, ox, oy, r * 2.7);
        if (st.orb.golden) {
          glow.addColorStop(0, 'rgba(255,240,190,1)');
          glow.addColorStop(0.35, 'rgba(255,190,40,0.85)');
          glow.addColorStop(1, 'rgba(255,150,0,0)');
        } else {
          glow.addColorStop(0, 'rgba(255,220,190,1)');
          glow.addColorStop(0.35, 'rgba(255,110,60,0.85)');
          glow.addColorStop(1, 'rgba(255,70,20,0)');
        }
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(ox, oy, r * 2.7, 0, Math.PI * 2);
        ctx.fill();
        const core = ctx.createRadialGradient(ox - r * 0.3, oy - r * 0.3, 1, ox, oy, r);
        core.addColorStop(0, '#fff8e6');
        core.addColorStop(0.55, st.orb.golden ? '#ffc21f' : '#ff7a3d');
        core.addColorStop(1, st.orb.golden ? '#b45309' : '#c2410c');
        ctx.fillStyle = core;
        ctx.beginPath();
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Serpent: tapered gradient segments, tail to head.
      const n = st.snake.length;
      for (let i = n - 1; i >= 0; i--) {
        const seg = st.snake[i];
        const cx = (seg.x + 0.5) * cell;
        const cy = (seg.y + 0.5) * cell;
        const taper = 1 - (i / Math.max(1, n)) * 0.52;
        const r = cell * 0.46 * taper;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(cx + 2, cy + r * 0.55, r * 0.95, r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        const grad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, 1, cx, cy, r * 1.25);
        const hue = 152 - (i / Math.max(1, n)) * 46;
        grad.addColorStop(0, `hsl(${hue} 78% 66%)`);
        grad.addColorStop(0.55, `hsl(${hue} 72% 42%)`);
        grad.addColorStop(1, `hsl(${hue} 76% 24%)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        if (i % 2 === 0 && i > 0) {
          ctx.fillStyle = 'rgba(255,255,220,0.28)';
          ctx.beginPath();
          ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Head details: eyes + flicking tongue.
      const head = st.snake[0];
      const hx = (head.x + 0.5) * cell;
      const hy = (head.y + 0.5) * cell;
      const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
      const [dx, dy] = dirs[st.dir];
      const px = -dy;
      const py = dx;
      for (const s of [-1, 1]) {
        const ex = hx + dx * cell * 0.16 + px * s * cell * 0.2;
        const ey = hy + dy * cell * 0.16 + py * s * cell * 0.2;
        ctx.fillStyle = '#fffbe8';
        ctx.beginPath();
        ctx.arc(ex, ey, cell * 0.13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#14231a';
        ctx.beginPath();
        ctx.arc(ex + dx * 2, ey + dy * 2, cell * 0.07, 0, Math.PI * 2);
        ctx.fill();
      }
      if (Math.sin(t * 6) > 0.25 && phaseRef.current === 'playing') {
        ctx.strokeStyle = '#ff5e6c';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        const tx = hx + dx * cell * 0.48;
        const ty = hy + dy * cell * 0.48;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + dx * cell * 0.3, ty + dy * cell * 0.3);
        ctx.moveTo(tx + dx * cell * 0.3, ty + dy * cell * 0.3);
        ctx.lineTo(tx + dx * cell * 0.44 + px * cell * 0.1,
          ty + dy * cell * 0.44 + py * cell * 0.1);
        ctx.moveTo(tx + dx * cell * 0.3, ty + dy * cell * 0.3);
        ctx.lineTo(tx + dx * cell * 0.44 - px * cell * 0.1,
          ty + dy * cell * 0.44 - py * cell * 0.1);
        ctx.stroke();
      }
      // vignette
      const vig = ctx.createRadialGradient(W / 2, W / 2, W * 0.34, W / 2, W / 2, W * 0.74);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(2,10,6,0.55)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, W);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // recordBest stable enough for engine lifetime
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const turn = (dir) => {
    if (phaseRef.current === 'idle') setPhase('playing');
    if (phaseRef.current === 'playing' || phaseRef.current === 'idle') {
      serpentTurn(stateRef.current, dir);
    }
  };

  const restart = () => {
    stateRef.current = createSerpentState(hourlySeed());
    setTick((v) => v + 1);
    postGameSync({ score: 0 });
    setPhase('playing');
  };

  useEffect(() => {
    const onKey = (e) => {
      if (isTypingTarget(e)) return;
      const map = {
        arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
        arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
      };
      const dir = map[e.key.toLowerCase()];
      if (dir) {
        e.preventDefault();
        turn(dir);
      } else if ((e.key === ' ' || e.key === 'Enter') && phaseRef.current !== 'playing') {
        e.preventDefault();
        if (phaseRef.current === 'over') restart();
        else setPhase('playing');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const touchRef = useRef(null);
  const padBtn = {
    width: 52, height: 52, borderRadius: '50%',
    border: '1px solid rgba(160,255,200,0.45)',
    background: 'rgba(8,26,18,0.72)', color: '#d9ffe6', fontSize: 19,
    fontWeight: 900, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
  };

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 440, display: 'flex',
      flexDirection: 'column', alignItems: 'center', gap: 10, padding: 14,
      boxSizing: 'border-box', color: '#fff', fontFamily: 'Barlow, sans-serif',
      background: 'radial-gradient(circle at 50% 0%, #17402c, #07170f 75%)',
    }}>
      <div style={{
        display: 'flex', gap: 18, alignItems: 'baseline', flexWrap: 'wrap',
        justifyContent: 'center', fontSize: 14,
      }}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>
          Serpent <span style={{ color: '#5EEAD4' }}>Trail</span>
        </span>
        <span>Length <b style={{ color: '#5EEAD4', fontSize: 18 }}>
          {state.snake.length}/{SERPENT.winLength}</b></span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 18 }}>{state.score.toLocaleString()}</b></span>
        <span>Orbs <b style={{ color: '#FFB02E', fontSize: 18 }}>{state.orbsEaten}</b></span>
        <span style={{ opacity: 0.85 }}>Best {Math.max(best, state.score).toLocaleString()}</span>
      </div>

      <div
        role="application"
        aria-label="Serpent Trail. Arrow keys, WASD or swipe to steer the serpent to the ember orbs."
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchRef.current.x;
          const dy = t.clientY - touchRef.current.y;
          touchRef.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
          turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
        }}
        style={{
          position: 'relative', width: 'min(92vw, 440px)', borderRadius: 18,
          overflow: 'hidden', border: '1px solid rgba(94,234,212,0.4)',
          boxShadow: '0 18px 44px rgba(0,0,0,0.55)',
          touchAction: 'none', userSelect: 'none',
        }}
      >
        <canvas
          ref={canvasRef} width={440} height={440}
          style={{ display: 'block', width: '100%', height: 'auto' }}
        />
        {phase !== 'playing' && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 10, textAlign: 'center',
            background: 'radial-gradient(circle at 50% 45%, rgba(6,24,16,0.12), rgba(3,12,8,0.7))',
            padding: 18,
          }}>
            <div style={{ fontSize: 28, fontWeight: 900, textShadow: '0 4px 20px rgba(0,0,0,0.85)' }}>
              {phase === 'over'
                ? (state.won ? 'A legend of the meadow!' : 'The trail ends here…')
                : 'Serpent Trail'}
            </div>
            <div style={{ maxWidth: 360, fontSize: 14.5, lineHeight: 1.5, textShadow: '0 2px 10px rgba(0,0,0,0.9)' }}>
              {phase === 'over'
                ? `Length ${state.snake.length} · score ${state.score.toLocaleString()}.`
                : `Eat ember orbs to grow to length ${SERPENT.winLength}. Every fifth orb is golden — and your own tail is not food.`}
            </div>
            <button
              type="button" style={waveBtn}
              onClick={phase === 'over' ? restart : () => setPhase('playing')}
            >
              {phase === 'over' ? 'Glide again' : 'Start gliding'}
            </button>
          </div>
        )}
      </div>

      <div style={{
        display: 'grid', gridTemplateColumns: '52px 52px 52px', gap: 7,
        justifyContent: 'center',
      }}>
        <span />
        <button type="button" style={padBtn} aria-label="Steer up" onPointerDown={() => turn('up')}>↑</button>
        <span />
        <button type="button" style={padBtn} aria-label="Steer left" onPointerDown={() => turn('left')}>←</button>
        <button type="button" style={padBtn} aria-label="Steer down" onPointerDown={() => turn('down')}>↓</button>
        <button type="button" style={padBtn} aria-label="Steer right" onPointerDown={() => turn('right')}>→</button>
      </div>
      <div style={{ fontSize: 12, opacity: 0.7 }}>
        Same hourly orb trail for everyone in the room
      </div>
    </div>
  );
}
