import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  createRunnerState, stepRunner, runnerInput, runnerScore,
} from './gameLogic.js';
import { postGameSync, isTypingTarget } from './builtinGames.js';

/**
 * Lantern Dash — original CoPlay endless runner.
 * Sprint along a lantern-lit pier over night water: switch lanes, leap
 * crates, slide under festival banners, dodge stone pillars, gather
 * floating lanterns. Speed ramps until your three hearts run out.
 * Course seed rotates hourly so room partners race the same course.
 */

const W = 960, H = 540;
const BEST_KEY = 'cogether_best_lantern-dash';
const hourlySeed = () => Math.floor(Date.now() / 3600000) * 2654435761 % 2147483647;

function project(lane, relZ) {
  const f = 1 / (1 + Math.max(0, relZ) * 0.045);
  return {
    x: W / 2 + (lane - 1) * W * 0.235 * f,
    y: H * 0.34 + (H * 0.94 - H * 0.34) * f,
    f,
  };
}

function drawScene(ctx, s, time) {
  // Sky + moon
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.4);
  sky.addColorStop(0, '#0b1026'); sky.addColorStop(1, '#2b1b4d');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#FFF3B0';
  ctx.beginPath(); ctx.arc(W * 0.82, H * 0.14, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,243,176,0.18)';
  ctx.beginPath(); ctx.arc(W * 0.82, H * 0.14, 52, 0, Math.PI * 2); ctx.fill();
  // Stars (deterministic pseudo-random)
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 70; i++) {
    const x = (i * 137.5) % W, y = (i * 61.3) % (H * 0.3);
    ctx.fillRect(x, y, i % 5 === 0 ? 2.4 : 1.3, i % 5 === 0 ? 2.4 : 1.3);
  }
  // Distant hills
  ctx.fillStyle = '#171233';
  ctx.beginPath(); ctx.moveTo(0, H * 0.34);
  for (let x = 0; x <= W; x += 48) ctx.lineTo(x, H * 0.34 - 26 - 22 * Math.sin(x * 0.011 + 2));
  ctx.lineTo(W, H * 0.34); ctx.closePath(); ctx.fill();
  // Water
  const water = ctx.createLinearGradient(0, H * 0.34, 0, H);
  water.addColorStop(0, '#1b2450'); water.addColorStop(1, '#0a0e2a');
  ctx.fillStyle = water; ctx.fillRect(0, H * 0.34, W, H * 0.66);
  ctx.fillStyle = 'rgba(255,213,79,0.35)';
  for (let i = 0; i < 46; i++) {
    const z = ((i * 9.7 + s.distance * 1.6) % 90);
    const p = project((i % 5) - 1.6, z);
    ctx.fillRect(p.x + Math.sin(time * 2 + i) * 6, p.y, 14 * p.f + 2, 2);
  }

  // Pier deck (trapezoid) + lane lines + planks rushing past
  const nearL = project(-0.62, 0), nearR = project(2.62, 0);
  const farL = project(-0.62, 120), farR = project(2.62, 120);
  ctx.fillStyle = '#3a2a4d';
  ctx.beginPath();
  ctx.moveTo(nearL.x, H); ctx.lineTo(nearR.x, H);
  ctx.lineTo(farR.x, farR.y); ctx.lineTo(farL.x, farL.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,229,0,0.5)'; ctx.lineWidth = 3;
  for (const laneEdge of [-0.62, 0.5, 1.5, 2.62]) {
    const a = project(laneEdge, 0), b = project(laneEdge, 120);
    ctx.beginPath(); ctx.moveTo(a.x, H); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
  for (let i = 0; i < 22; i++) {
    const z = ((i * 5 - (s.distance % 5)) + 110) % 110;
    const a = project(-0.62, z), b = project(2.62, z);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // Festival lanterns strung along both edges
  for (let i = 0; i < 14; i++) {
    const z = ((i * 9 - (s.distance % 9)) + 126) % 126;
    for (const lane of [-0.85, 2.85]) {
      const p = project(lane, z);
      const r = 13 * p.f + 1.5;
      const glow = ctx.createRadialGradient(p.x, p.y - 46 * p.f, 1, p.x, p.y - 46 * p.f, r * 2.6);
      glow.addColorStop(0, 'rgba(255,170,60,0.55)');
      glow.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y - 46 * p.f, r * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = i % 2 ? '#FF8A3D' : '#E3262E';
      ctx.beginPath(); ctx.ellipse(p.x, p.y - 46 * p.f, r * 0.8, r, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFE500';
      ctx.fillRect(p.x - r * 0.35, p.y - 46 * p.f - r * 1.15, r * 0.7, r * 0.3);
    }
  }

  // Pickups + obstacles, far to near
  const drawables = [
    ...s.pickups.map((p) => ({ kind: 'lantern', lane: p.lane, z: p.z })),
    ...s.obstacles.map((o) => ({ kind: o.type, lane: o.lane, z: o.z })),
  ].sort((a, b) => b.z - a.z);
  for (const d of drawables) {
    const relZ = d.z - s.distance;
    if (relZ < -1.5 || relZ > 115) continue;
    const p = project(d.lane, relZ);
    const u = p.f; // unit scale
    if (d.kind === 'lantern') {
      const bob = Math.sin(time * 3.4 + d.z) * 5 * u;
      const cy = p.y - 52 * u + bob;
      const glow = ctx.createRadialGradient(p.x, cy, 1, p.x, cy, 44 * u + 4);
      glow.addColorStop(0, 'rgba(255,229,0,0.8)');
      glow.addColorStop(1, 'rgba(255,229,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, cy, 44 * u + 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFE500';
      ctx.beginPath(); ctx.ellipse(p.x, cy, 13 * u + 1, 17 * u + 1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#B8860B';
      ctx.fillRect(p.x - 6 * u, cy - 20 * u, 12 * u, 5 * u);
    } else if (d.kind === 'low') {
      // Crate stack — jump it
      const w = 120 * u, h = 62 * u;
      ctx.fillStyle = '#8A5A2B'; ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.fillStyle = '#A9713A'; ctx.fillRect(p.x - w / 2, p.y - h, w, h * 0.32);
      ctx.strokeStyle = '#5d3c1a'; ctx.lineWidth = Math.max(1, 4 * u);
      ctx.strokeRect(p.x - w / 2, p.y - h, w, h);
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, p.y - h); ctx.lineTo(p.x + w / 2, p.y);
      ctx.moveTo(p.x + w / 2, p.y - h); ctx.lineTo(p.x - w / 2, p.y);
      ctx.stroke();
    } else if (d.kind === 'high') {
      // Festival banner arch — slide under
      const w = 150 * u, top = p.y - 150 * u, barH = 64 * u;
      ctx.fillStyle = '#241a3d';
      ctx.fillRect(p.x - w / 2, top, 10 * u + 1, 150 * u);
      ctx.fillRect(p.x + w / 2 - 10 * u, top, 10 * u + 1, 150 * u);
      ctx.fillStyle = '#E3262E'; ctx.fillRect(p.x - w / 2, top, w, barH);
      ctx.fillStyle = '#FFE500';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        const fx = p.x - w / 2 + (i + 0.5) * (w / 5);
        ctx.moveTo(fx - w / 12, top + barH);
        ctx.lineTo(fx + w / 12, top + barH);
        ctx.lineTo(fx, top + barH + 22 * u);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#fff';
      ctx.font = `900 ${Math.max(7, 30 * u)}px Barlow, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('SLIDE', p.x, top + barH * 0.68);
    } else {
      // Stone pillar — must dodge
      const w = 92 * u, h = 168 * u;
      ctx.fillStyle = '#4b4f63'; ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.fillStyle = '#646a86'; ctx.fillRect(p.x - w / 2, p.y - h, w * 0.36, h);
      ctx.fillStyle = '#33374a'; ctx.fillRect(p.x - w * 0.62, p.y - h - 16 * u, w * 1.24, 18 * u);
      ctx.fillStyle = 'rgba(255,140,60,0.9)';
      ctx.beginPath(); ctx.arc(p.x, p.y - h * 0.72, 13 * u + 1, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Player — little runner with a hand lantern
  const pp = project(s.lanePos, 0);
  const groundY = H * 0.94;
  const jumpPx = s.y * 74;
  const sliding = s.sliding > 0 && s.y === 0;
  const bob = s.y === 0 && !sliding ? Math.abs(Math.sin(time * 11)) * 7 : 0;
  const blink = s.invulnerable > 0 && Math.floor(time * 14) % 2 === 0;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(pp.x, groundY + 8, 42 - s.y * 9, 10 - s.y * 2, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!blink) {
    const baseY = groundY - jumpPx - bob;
    ctx.save();
    ctx.translate(pp.x, baseY);
    if (sliding) ctx.rotate(-0.5);
    const legSwing = Math.sin(time * 13) * (s.y > 0 ? 10 : 20);
    ctx.strokeStyle = '#1D1D1F'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath(); // legs
    if (sliding) {
      ctx.moveTo(0, -26); ctx.lineTo(38, -8);
      ctx.moveTo(0, -26); ctx.lineTo(30, -20);
    } else {
      ctx.moveTo(0, -46); ctx.lineTo(legSwing, -4);
      ctx.moveTo(0, -46); ctx.lineTo(-legSwing, -4);
    }
    ctx.stroke();
    ctx.strokeStyle = '#E3262E'; ctx.lineWidth = 17; // torso
    ctx.beginPath();
    ctx.moveTo(0, sliding ? -28 : -48);
    ctx.lineTo(sliding ? -8 : 3, sliding ? -52 : -88);
    ctx.stroke();
    ctx.strokeStyle = '#F2C49B'; ctx.lineWidth = 9; // arms
    ctx.beginPath();
    ctx.moveTo(2, -80); ctx.lineTo(30, -62 + Math.sin(time * 13) * 6);
    ctx.moveTo(2, -80); ctx.lineTo(-24, -58 - Math.sin(time * 13) * 6);
    ctx.stroke();
    ctx.fillStyle = '#F2C49B'; // head
    ctx.beginPath(); ctx.arc(sliding ? -12 : 6, sliding ? -64 : -102, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1D1D1F'; // cap
    ctx.beginPath(); ctx.arc(sliding ? -12 : 6, sliding ? -68 : -106, 15, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect((sliding ? -12 : 6) + 8, (sliding ? -70 : -108), 18, 5);
    // Hand lantern
    const lx = 38, ly = -56 + Math.sin(time * 13) * 6;
    const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 40);
    glow.addColorStop(0, 'rgba(255,200,60,0.85)');
    glow.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lx, ly, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFB03A';
    ctx.beginPath(); ctx.ellipse(lx, ly, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

const btn = {
  border: '1px solid rgba(255,229,0,0.5)', background: 'rgba(16,16,28,0.88)',
  color: '#fff', borderRadius: 999, padding: '9px 20px', fontWeight: 800,
  fontSize: 14, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
};
const touchBtn = {
  ...btn, width: 58, height: 58, padding: 0, fontSize: 22, borderRadius: 18,
  touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
};

export default function LanternDash() {
  const canvasRef = useRef(null);
  const stateRef = useRef(createRunnerState(hourlySeed()));
  const phaseRef = useRef('ready');
  const [phase, setPhaseState] = useState('ready');
  const [hud, setHud] = useState({ score: 0, hearts: 3, lanterns: 0, speed: 0 });
  const [best, setBest] = useState(() => {
    try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
  });
  const syncAtRef = useRef(0);
  const touchRef = useRef(null);

  const setPhase = (p) => { phaseRef.current = p; setPhaseState(p); };

  const start = useCallback(() => {
    stateRef.current = createRunnerState(hourlySeed());
    setPhase('playing');
    postGameSync({ score: 0 });
  }, []);

  const act = useCallback((action) => {
    if (phaseRef.current === 'ready' || phaseRef.current === 'over') {
      if (action === 'jump') start();
      return;
    }
    if (phaseRef.current !== 'playing') return;
    runnerInput(stateRef.current, action);
  }, [start]);

  useEffect(() => {
    const onKey = (e) => {
      if (isTypingTarget(e)) return;
      const map = {
        ArrowLeft: 'left', a: 'left', A: 'left',
        ArrowRight: 'right', d: 'right', D: 'right',
        ArrowUp: 'jump', w: 'jump', W: 'jump', ' ': 'jump',
        ArrowDown: 'slide', s: 'slide', S: 'slide',
      };
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (phaseRef.current === 'playing') setPhase('paused');
        else if (phaseRef.current === 'paused') setPhase('playing');
        return;
      }
      const action = map[e.key];
      if (action) { e.preventDefault(); act(action); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act]);

  useEffect(() => {
    let raf;
    let last = performance.now();
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (phaseRef.current === 'playing') {
        const events = stepRunner(s, dt);
        const score = runnerScore(s);
        setHud({ score, hearts: s.hearts, lanterns: s.lanterns, speed: Math.round(s.speed * 3.6) });
        if (now - syncAtRef.current > 400) {
          syncAtRef.current = now;
          postGameSync({ score });
        }
        if (events.includes('over')) {
          setPhase('over');
          postGameSync({ score, over: true });
          setBest((prev) => {
            const next = Math.max(prev, score);
            try { localStorage.setItem(BEST_KEY, String(next)); } catch { /* private mode */ }
            return next;
          });
        }
      }
      const canvas = canvasRef.current;
      if (canvas) drawScene(canvas.getContext('2d'), s, now / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const onTouchStart = (e) => {
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e) => {
    const startPos = touchRef.current;
    touchRef.current = null;
    if (!startPos) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - startPos.x, dy = t.clientY - startPos.y;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) { act('jump'); return; }
    if (Math.abs(dx) > Math.abs(dy)) act(dx > 0 ? 'right' : 'left');
    else act(dy > 0 ? 'slide' : 'jump');
  };

  return (
    <div style={{
      position: 'relative', width: '100%', height: '100%', minHeight: 320,
      background: '#0b1026', color: '#fff', fontFamily: 'Barlow, sans-serif',
      overflow: 'hidden',
    }}>
      <canvas
        ref={canvasRef} width={W} height={H}
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }}
        onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
        aria-label="Lantern Dash game canvas"
      />
      <div style={{
        position: 'absolute', top: 10, left: 14, right: 14, display: 'flex',
        justifyContent: 'space-between', alignItems: 'flex-start',
        textShadow: '0 2px 8px rgba(0,0,0,0.8)', pointerEvents: 'none',
      }}>
        <div>
          <div style={{ fontSize: 11, letterSpacing: 2, opacity: 0.85 }}>SCORE</div>
          <div style={{ fontSize: 30, fontWeight: 900, lineHeight: 1 }}>{hud.score.toLocaleString()}</div>
          <div style={{ fontSize: 12, opacity: 0.9 }}>Best {best.toLocaleString()} · {hud.speed} km/h</div>
        </div>
        <div style={{ textAlign: 'right', fontSize: 18 }}>
          <div aria-label={`${hud.hearts} hearts left`}>
            {'❤️'.repeat(Math.max(0, hud.hearts))}{'🖤'.repeat(Math.max(0, 3 - hud.hearts))}
          </div>
          <div style={{ fontSize: 14, fontWeight: 800 }}>🏮 × {hud.lanterns}</div>
        </div>
      </div>

      {phase !== 'playing' && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center',
          background: 'rgba(5,6,18,0.55)', padding: 20,
        }}>
          <div style={{ fontSize: 34, fontWeight: 900, letterSpacing: 1 }}>
            {phase === 'ready' ? '🏮 Lantern Dash' : phase === 'paused' ? 'Paused' : 'The lanterns go out…'}
          </div>
          <p style={{ margin: 0, maxWidth: 460, opacity: 0.92, fontSize: 15 }}>
            {phase === 'over'
              ? `Final score ${hud.score.toLocaleString()} · ${hud.lanterns} lanterns gathered.`
              : 'Leap the crates, slide under the banners, dodge the stone pillars. ← → switch lanes · ↑ / Space jump · ↓ slide · swipe on touch. Everyone in the room races the same hourly course.'}
          </p>
          <button type="button" style={{ ...btn, background: '#FFE500', color: '#1D1D1F', border: 'none' }}
            onClick={() => (phase === 'paused' ? setPhase('playing') : start())}>
            {phase === 'ready' ? 'Start running' : phase === 'paused' ? 'Resume' : 'Run again'}
          </button>
        </div>
      )}

      <div style={{
        position: 'absolute', bottom: 12, left: 12, right: 12, display: 'flex',
        justifyContent: 'space-between', pointerEvents: 'none',
      }}>
        <div style={{ display: 'flex', gap: 10, pointerEvents: 'auto' }}>
          <button type="button" style={touchBtn} aria-label="Move left"
            onPointerDown={(e) => { e.preventDefault(); act('left'); }}>◀</button>
          <button type="button" style={touchBtn} aria-label="Move right"
            onPointerDown={(e) => { e.preventDefault(); act('right'); }}>▶</button>
        </div>
        <div style={{ display: 'flex', gap: 10, pointerEvents: 'auto' }}>
          <button type="button" style={touchBtn} aria-label="Slide"
            onPointerDown={(e) => { e.preventDefault(); act('slide'); }}>▼</button>
          <button type="button" style={touchBtn} aria-label="Jump"
            onPointerDown={(e) => { e.preventDefault(); act('jump'); }}>▲</button>
        </div>
      </div>
    </div>
  );
}
