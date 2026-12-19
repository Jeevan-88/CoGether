import React, { useEffect, useRef, useState } from 'react';
import {
  createStackState, stepStack, dropStack, hourlySeed, STACK,
} from './wave4Logic.js';
import { postGameSync, isTypingTarget } from './builtinGames.js';
import { waveBtn, useBestScore } from './wave3Shared.jsx';

/**
 * Harbour Stack — original timing game. A harbour crane swings crates
 * over the dock; drop each one flush on the tower. Overhang is trimmed
 * away, perfect drops regrow the crate a little, fifteen crates wins.
 * Painted on canvas: dusk harbour, shimmering water, plank-textured
 * shaded crates, crane silhouette. Crane swing pattern is seeded
 * hourly, so the room stacks under the same sky.
 */

const CRATE_HUES = [28, 36, 20, 42, 24, 33];

function drawCrate(ctx, x, y, w, h, hue, flash) {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, `hsl(${hue} 52% ${flash ? 72 : 52}%)`);
  grad.addColorStop(0.5, `hsl(${hue} 48% ${flash ? 60 : 40}%)`);
  grad.addColorStop(1, `hsl(${hue} 50% ${flash ? 48 : 29}%)`);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);
  // planks
  ctx.strokeStyle = 'rgba(60,32,10,0.55)';
  ctx.lineWidth = 1.4;
  const planks = Math.max(2, Math.round(w / 46));
  for (let i = 1; i < planks; i++) {
    ctx.beginPath();
    ctx.moveTo(x + (w / planks) * i, y + 2);
    ctx.lineTo(x + (w / planks) * i, y + h - 2);
    ctx.stroke();
  }
  // frame + diagonal brace
  ctx.strokeStyle = `hsl(${hue} 55% 22%)`;
  ctx.lineWidth = 4;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 4, y + h - 4);
  ctx.lineTo(x + w - 4, y + 4);
  ctx.stroke();
  // top light + bottom shade
  ctx.fillStyle = 'rgba(255,240,210,0.5)';
  ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.fillRect(x, y + h - 4, w, 4);
  // stencil mark
  if (w > 54) {
    ctx.fillStyle = 'rgba(255,246,224,0.75)';
    ctx.font = `900 ${Math.min(15, h * 0.42)}px Barlow, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('CoGether', x + w / 2, y + h / 2 + 5);
  }
}

export default function HarbourStack() {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);
  if (!stateRef.current) stateRef.current = createStackState(hourlySeed());
  const [phase, setPhase] = useState('idle'); // idle | playing | over
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const flashRef = useRef(0);
  const [, setTick] = useState(0);
  const [best, recordBest] = useBestScore('cogether_best_harbour-stack');
  const state = stateRef.current;

  useEffect(() => { postGameSync({ score: state.score }); }, [state.score]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let raf = 0;
    let last = performance.now();
    const start = last;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = (now - start) / 1000;
      const st = stateRef.current;
      if (phaseRef.current === 'playing') stepStack(st, dt);
      flashRef.current = Math.max(0, flashRef.current - dt * 2.2);

      const W = canvas.width;
      const H = canvas.height;
      const dockY = H * 0.9;
      const crateH = 25;
      const unit = W / STACK.width;
      const camLift = Math.max(0, (st.stack.length - 7)) * crateH * 0.9;

      // Sky
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#1b2a52');
      sky.addColorStop(0.42, '#5b3a6e');
      sky.addColorStop(0.68, '#c95f3d');
      sky.addColorStop(0.86, '#f2a65a');
      sky.addColorStop(1, '#7a3b2e');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      const sun = ctx.createRadialGradient(W * 0.78, H * 0.66, 4, W * 0.78, H * 0.66, 120);
      sun.addColorStop(0, 'rgba(255,240,200,0.95)');
      sun.addColorStop(0.25, 'rgba(255,190,110,0.75)');
      sun.addColorStop(1, 'rgba(255,150,80,0)');
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(W * 0.78, H * 0.66, 120, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe9bd';
      ctx.beginPath();
      ctx.arc(W * 0.78, H * 0.66, 27, 0, Math.PI * 2);
      ctx.fill();
      // distant cranes + skyline silhouette
      ctx.fillStyle = 'rgba(24,18,44,0.82)';
      ctx.fillRect(0, dockY - 58, W, 58);
      for (const cx of [W * 0.12, W * 0.88]) {
        ctx.fillRect(cx - 4, dockY - 150, 8, 96);
        ctx.fillRect(cx - 66, dockY - 150, 138, 6);
        ctx.fillRect(cx - 3, dockY - 182, 6, 34);
        ctx.strokeStyle = 'rgba(24,18,44,0.82)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, dockY - 182);
        ctx.lineTo(cx - 66, dockY - 150);
        ctx.moveTo(cx, dockY - 182);
        ctx.lineTo(cx + 72, dockY - 150);
        ctx.moveTo(cx + 44, dockY - 144);
        ctx.lineTo(cx + 44, dockY - 104);
        ctx.stroke();
        ctx.fillRect(cx + 34, dockY - 104, 20, 15);
      }
      // water
      const water = ctx.createLinearGradient(0, dockY, 0, H);
      water.addColorStop(0, '#3a2a52');
      water.addColorStop(1, '#14102c');
      ctx.fillStyle = water;
      ctx.fillRect(0, dockY, W, H - dockY);
      ctx.strokeStyle = 'rgba(255,190,120,0.5)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 26; i++) {
        const wy = dockY + 6 + ((i * 37) % Math.max(10, H - dockY - 10));
        const wx = ((i * 173 + Math.sin(t * 1.4 + i) * 14) % W + W) % W;
        const len = 14 + (i % 5) * 9;
        ctx.globalAlpha = 0.22 + 0.5 * Math.abs(Math.sin(t * 1.1 + i * 1.7));
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + len, wy);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // dock planks
      const dock = ctx.createLinearGradient(0, dockY - 12, 0, dockY + 4);
      dock.addColorStop(0, '#6b4a30');
      dock.addColorStop(1, '#3d2817');
      ctx.fillStyle = dock;
      ctx.fillRect(0, dockY - 12, W, 16);
      ctx.fillStyle = 'rgba(255,220,170,0.35)';
      ctx.fillRect(0, dockY - 12, W, 2.5);

      ctx.save();
      ctx.translate(0, camLift);
      // tower shadow + crates
      st.stack.forEach((crate, i) => {
        const x = crate.x * unit;
        const w = crate.w * unit;
        const y = dockY - 12 - (i + 1) * crateH;
        if (i === 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.beginPath();
          ctx.ellipse(x + w / 2, dockY - 8, w * 0.58, 7, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        const isTop = i === st.stack.length - 1;
        drawCrate(ctx, x, y, w, crateH - 2, CRATE_HUES[i % CRATE_HUES.length],
          isTop && flashRef.current > 0.4 && st.lastDrop?.perfect);
      });

      // crane + swinging crate
      const topY = dockY - 12 - st.stack.length * crateH;
      const craneY = Math.max(34, topY - crateH * 3.4);
      ctx.strokeStyle = 'rgba(16,14,34,0.92)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(14, craneY - 26);
      ctx.lineTo(W - 14, craneY - 26);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,210,150,0.5)';
      ctx.beginPath();
      ctx.moveTo(14, craneY - 30);
      ctx.lineTo(W - 14, craneY - 30);
      ctx.stroke();
      if (st.current && phaseRef.current !== 'over') {
        const c = st.current;
        const x = c.x * unit;
        const w = c.w * unit;
        const y = topY - crateH * 2.15;
        // guide lines to tower top
        const top = st.stack[st.stack.length - 1];
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 6]);
        for (const gx of [top.x * unit, (top.x + top.w) * unit]) {
          ctx.beginPath();
          ctx.moveTo(gx, y + crateH);
          ctx.lineTo(gx, topY);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        // cables
        ctx.strokeStyle = 'rgba(10,10,24,0.9)';
        ctx.lineWidth = 2.6;
        for (const cx of [x + 8, x + w - 8]) {
          ctx.beginPath();
          ctx.moveTo(x + w / 2, craneY - 26);
          ctx.lineTo(cx, y);
          ctx.stroke();
        }
        ctx.fillStyle = '#14102c';
        ctx.fillRect(x + w / 2 - 13, craneY - 36, 26, 14);
        drawCrate(ctx, x, y, w, crateH - 2,
          CRATE_HUES[st.stack.length % CRATE_HUES.length], false);
      }
      ctx.restore();

      if (flashRef.current > 0 && st.lastDrop?.perfect) {
        ctx.fillStyle = `rgba(255,229,0,${flashRef.current * 0.9})`;
        ctx.font = '900 26px Barlow, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('PERFECT', W / 2, 44);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const drop = () => {
    if (phaseRef.current === 'idle') { setPhase('playing'); return; }
    if (phaseRef.current !== 'playing') return;
    const events = dropStack(stateRef.current);
    if (events.includes('perfect')) flashRef.current = 1;
    if (stateRef.current.over) {
      recordBest(stateRef.current.score);
      postGameSync({
        score: stateRef.current.score, over: true, won: stateRef.current.won,
      });
      setPhase('over');
    }
    setTick((v) => v + 1);
  };

  const restart = () => {
    stateRef.current = createStackState(hourlySeed());
    setTick((v) => v + 1);
    postGameSync({ score: 0 });
    setPhase('playing');
  };

  useEffect(() => {
    const onKey = (e) => {
      if (isTypingTarget(e)) return;
      if (e.key === ' ' || e.key === 'ArrowDown' || e.key === 'Enter') {
        e.preventDefault();
        if (phaseRef.current === 'over') restart();
        else drop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 420, display: 'flex',
      flexDirection: 'column', alignItems: 'center', gap: 10, padding: 14,
      boxSizing: 'border-box', color: '#fff', fontFamily: 'Barlow, sans-serif',
      background: 'radial-gradient(circle at 50% 0%, #2b2148, #0d0a20 75%)',
    }}>
      <div style={{
        display: 'flex', gap: 18, alignItems: 'baseline', flexWrap: 'wrap',
        justifyContent: 'center', fontSize: 14,
      }}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>
          Harbour <span style={{ color: '#FFB02E' }}>Stack</span>
        </span>
        <span>Crates <b style={{ color: '#FFB02E', fontSize: 18 }}>
          {state.placed}/{STACK.target}</b></span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 18 }}>{state.score.toLocaleString()}</b></span>
        <span>Perfect <b style={{ color: '#7DD3FC', fontSize: 18 }}>{state.perfects}</b></span>
        <span style={{ opacity: 0.85 }}>Best {Math.max(best, state.score).toLocaleString()}</span>
      </div>

      <div
        role="button"
        tabIndex={0}
        aria-label="Harbour Stack. Press space or tap to drop the swinging crate onto the tower."
        onPointerDown={drop}
        style={{
          position: 'relative', width: 'min(94vw, 560px)', borderRadius: 18,
          overflow: 'hidden', border: '1px solid rgba(255,176,46,0.4)',
          boxShadow: '0 18px 44px rgba(0,0,0,0.55)', cursor: 'pointer',
          touchAction: 'manipulation', userSelect: 'none',
        }}
      >
        <canvas
          ref={canvasRef} width={560} height={400}
          style={{ display: 'block', width: '100%', height: 'auto' }}
        />
        {phase !== 'playing' && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 10, textAlign: 'center',
            background: 'radial-gradient(circle at 50% 45%, rgba(20,12,44,0.1), rgba(8,6,20,0.66))',
            padding: 18,
          }}>
            <div style={{ fontSize: 28, fontWeight: 900, textShadow: '0 4px 20px rgba(0,0,0,0.8)' }}>
              {phase === 'over'
                ? (state.won ? 'Tower complete, harbour master!' : 'The crate splashes down…')
                : 'Harbour Stack'}
            </div>
            <div style={{ maxWidth: 420, fontSize: 14.5, lineHeight: 1.5, textShadow: '0 2px 10px rgba(0,0,0,0.85)' }}>
              {phase === 'over'
                ? `${state.placed} crates stacked · score ${state.score.toLocaleString()}.`
                : `Drop ${STACK.target} crates flush. Overhang gets trimmed, perfect drops regrow the crate — a clean miss ends the shift.`}
            </div>
            <button
              type="button" style={waveBtn}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={phase === 'over' ? restart : () => setPhase('playing')}
            >
              {phase === 'over' ? 'Stack again' : 'Start stacking'}
            </button>
          </div>
        )}
      </div>
      <div style={{ fontSize: 12.5, opacity: 0.75 }}>
        Tap / click / Space to drop · the crane swings faster every crate
      </div>
    </div>
  );
}
