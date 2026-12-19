import React, { useEffect, useRef, useState } from 'react';
import {
  createEmberState, emberAct, emberFoe, hourlySeed, EMBER,
} from './wave4Logic.js';
import { postGameSync } from './builtinGames.js';
import { waveBtn, useBestScore } from './wave3Shared.jsx';

/**
 * Ember Vale — original RPG-lite. Five seeded encounters through a
 * dusk vale, ending with the Ashen Warden. Strike to build ember,
 * spend it on Emberfall, guard to halve damage, ration your tonics.
 * The vale is painted on canvas: layered ridges, drifting embers,
 * rim-lit foe silhouettes — no external assets. Encounters are seeded
 * hourly, so room partners face the identical gauntlet.
 */

function drawFoe(ctx, glyph, x, y, scale, t, flash) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 1.6) * 4);
  ctx.scale(scale, scale);
  const body = ctx.createLinearGradient(0, -120, 0, 60);
  body.addColorStop(0, flash > 0 ? '#ffd9d2' : '#3d2b52');
  body.addColorStop(0.55, flash > 0 ? '#ff9d8a' : '#241736');
  body.addColorStop(1, '#120a20');
  ctx.fillStyle = body;
  ctx.strokeStyle = 'rgba(255,150,80,0.75)';
  ctx.lineWidth = 2.5;
  const blob = (rx, ry, cy = 0) => {
    ctx.beginPath();
    ctx.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  const horn = (sx, len, bend) => {
    ctx.beginPath();
    ctx.moveTo(sx * 26, -62);
    ctx.quadraticCurveTo(sx * (34 + bend), -62 - len * 0.6, sx * (20 + bend), -62 - len);
    ctx.quadraticCurveTo(sx * 30, -70 - len * 0.4, sx * 12, -58);
    ctx.closePath();
    ctx.fillStyle = flash > 0 ? '#ffe3d9' : '#57406e';
    ctx.fill();
    ctx.fillStyle = body;
  };
  const eye = (ex, ey, r = 5) => {
    const g = ctx.createRadialGradient(ex, ey, 1, ex, ey, r * 2.6);
    g.addColorStop(0, 'rgba(255,220,140,1)');
    g.addColorStop(0.4, 'rgba(255,140,40,0.9)');
    g.addColorStop(1, 'rgba(255,90,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ex, ey, r * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(ex, ey, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = body;
  };

  if (glyph === 'boar' || glyph === 'hound') {
    blob(74, 44, 6);
    blob(34, 30, -16); // head merged left-forward
    ctx.save();
    ctx.translate(-58, -8);
    blob(30, 26, 0);
    ctx.restore();
    // legs
    ctx.fillRect(-52, 34, 13, 34);
    ctx.fillRect(34, 34, 13, 34);
    if (glyph === 'boar') {
      ctx.strokeStyle = '#e8dcc4';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(-84, 8, 15, Math.PI * 0.9, Math.PI * 1.75);
      ctx.stroke();
      horn(-1, 26, 6);
    } else {
      ctx.beginPath();
      ctx.moveTo(-72, -34); ctx.lineTo(-58, -64); ctx.lineTo(-44, -32);
      ctx.closePath(); ctx.fill();
    }
    eye(-66, -18, 4.5);
  } else if (glyph === 'serpent') {
    ctx.lineWidth = 30;
    ctx.lineCap = 'round';
    ctx.strokeStyle = flash > 0 ? '#ffb59d' : '#2c1c46';
    ctx.beginPath();
    ctx.moveTo(-78, 52);
    ctx.bezierCurveTo(-30, 66, 44, 58, 34, 14);
    ctx.bezierCurveTo(26, -22, -26, -26, -14, -58);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255,150,80,0.6)';
    ctx.beginPath();
    ctx.moveTo(-78, 40);
    ctx.bezierCurveTo(-30, 54, 40, 46, 30, 4);
    ctx.stroke();
    ctx.save();
    ctx.translate(-12, -66);
    blob(24, 18, 0);
    ctx.restore();
    eye(-20, -70, 4);
    eye(-2, -70, 4);
    ctx.strokeStyle = '#ff6b5e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-34, -58);
    ctx.lineTo(-52, -52);
    ctx.moveTo(-52, -52);
    ctx.lineTo(-60, -60);
    ctx.moveTo(-52, -52);
    ctx.lineTo(-61, -45);
    ctx.stroke();
  } else if (glyph === 'golem') {
    ctx.beginPath();
    ctx.roundRect(-52, -78, 104, 128, 18);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-30, -116, 60, 48, 12);
    ctx.fill(); ctx.stroke();
    ctx.fillRect(-84, -58, 30, 96);
    ctx.fillRect(54, -58, 30, 96);
    // glowing cracks
    ctx.strokeStyle = 'rgba(255,150,50,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-30, -30); ctx.lineTo(-8, 2); ctx.lineTo(-22, 34);
    ctx.moveTo(26, -44); ctx.lineTo(12, -6); ctx.lineTo(30, 26);
    ctx.stroke();
    eye(-14, -94, 5);
    eye(14, -94, 5);
  } else if (glyph === 'wraith' || glyph === 'herald' || glyph === 'acolyte') {
    ctx.globalAlpha = glyph === 'wraith' ? 0.88 : 1;
    ctx.beginPath();
    ctx.moveTo(0, -112);
    ctx.bezierCurveTo(44, -96, 50, -30, 58, 58);
    ctx.lineTo(34, 44); ctx.lineTo(16, 62); ctx.lineTo(0, 46);
    ctx.lineTo(-16, 62); ctx.lineTo(-34, 44); ctx.lineTo(-58, 58);
    ctx.bezierCurveTo(-50, -30, -44, -96, 0, -112);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.globalAlpha = 1;
    // hood shadow
    ctx.fillStyle = '#0a0514';
    ctx.beginPath();
    ctx.ellipse(0, -72, 24, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    eye(-9, -74, 4.5);
    eye(9, -74, 4.5);
    if (glyph === 'acolyte') {
      ctx.strokeStyle = '#8a6a42';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(56, 58); ctx.lineTo(66, -92);
      ctx.stroke();
      eye(66, -100, 7);
    }
  } else {
    // imp / warden: horned humanoid
    const big = glyph === 'warden';
    if (big) {
      // cape
      ctx.beginPath();
      ctx.moveTo(-40, -66);
      ctx.bezierCurveTo(-86, 0, -78, 52, -64, 66);
      ctx.lineTo(64, 66);
      ctx.bezierCurveTo(78, 52, 86, 0, 40, -66);
      ctx.closePath();
      ctx.fillStyle = flash > 0 ? '#c96a5a' : '#4a1420';
      ctx.fill();
      ctx.fillStyle = body;
    }
    blob(big ? 46 : 38, big ? 62 : 50, -6);
    blob(big ? 30 : 26, big ? 32 : 28, -78);
    horn(-1, big ? 58 : 36, big ? 22 : 10);
    horn(1, big ? 58 : 36, big ? 22 : 10);
    // arms with claws
    ctx.lineWidth = big ? 17 : 13;
    ctx.lineCap = 'round';
    ctx.strokeStyle = flash > 0 ? '#ffb59d' : '#2c1c46';
    ctx.beginPath();
    ctx.moveTo(-38, -34); ctx.quadraticCurveTo(-68, 2, -60, 40);
    ctx.moveTo(38, -34); ctx.quadraticCurveTo(68, 2, 60, 40);
    ctx.stroke();
    ctx.strokeStyle = '#e8dcc4';
    ctx.lineWidth = 3.5;
    for (const s of [-1, 1]) {
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(s * 60 + i * 7, 42);
        ctx.lineTo(s * 62 + i * 9, 58);
        ctx.stroke();
      }
    }
    eye(-11, -82, 5);
    eye(11, -82, 5);
    if (big) {
      // ember core in chest
      eye(0, -18, 10);
    }
  }
  ctx.restore();
}

function drawHero(ctx, x, y, t, swing, guarding, flash) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 2.1) * 2.5);
  const cloak = ctx.createLinearGradient(0, -86, 0, 40);
  cloak.addColorStop(0, flash > 0 ? '#ffb59d' : '#14532d');
  cloak.addColorStop(1, '#0a2e1a');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -88);
  ctx.bezierCurveTo(26, -70, 30, -6, 36, 44);
  ctx.lineTo(-36, 44);
  ctx.bezierCurveTo(-30, -6, -26, -70, 0, -88);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,110,0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // head + hood
  ctx.fillStyle = '#9c6644';
  ctx.beginPath();
  ctx.arc(0, -74, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f3d22';
  ctx.beginPath();
  ctx.arc(0, -78, 17, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  // sword arm: swing arc right after attacking
  const angle = swing > 0 ? -2.2 + (1 - swing) * 2.6 : -0.5;
  ctx.save();
  ctx.translate(20, -48);
  ctx.rotate(angle);
  ctx.strokeStyle = '#c9d4e6';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(52, 0);
  ctx.stroke();
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(4, -8);
  ctx.lineTo(4, 8);
  ctx.stroke();
  if (swing > 0) {
    ctx.strokeStyle = `rgba(255,180,80,${swing * 0.8})`;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(0, 0, 54, -0.7, 0.25);
    ctx.stroke();
  }
  ctx.restore();
  if (guarding) {
    ctx.strokeStyle = 'rgba(125,211,252,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(6, -30, 52, -1.15, 1.15);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(125,211,252,0.35)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(6, -30, 52, -1.15, 1.15);
    ctx.stroke();
  }
  ctx.restore();
}

export default function EmberVale() {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);
  if (!stateRef.current) stateRef.current = createEmberState(hourlySeed());
  const fxRef = useRef({ foeFlash: 0, heroFlash: 0, swing: 0, shake: 0 });
  const [, setTick] = useState(0);
  const [best, recordBest] = useBestScore('cogether_best_ember-vale');
  const state = stateRef.current;
  const foe = emberFoe(state);

  useEffect(() => { postGameSync({ score: state.score }); }, [state.score]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    let raf = 0;
    const start = performance.now();
    const embers = Array.from({ length: 46 }, () => ({
      x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 1.9,
      v: 0.012 + Math.random() * 0.03, drift: Math.random() * Math.PI * 2,
    }));
    const ridge = (base, amp, color, seedOff) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, canvas.height);
      for (let x = 0; x <= canvas.width; x += 16) {
        const y = base
          - Math.abs(Math.sin(x * 0.011 + seedOff)) * amp
          - Math.sin(x * 0.004 + seedOff * 2) * amp * 0.5;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(canvas.width, canvas.height);
      ctx.closePath();
      ctx.fill();
    };
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const t = (now - start) / 1000;
      const st = stateRef.current;
      const fx = fxRef.current;
      fx.foeFlash = Math.max(0, fx.foeFlash - 0.045);
      fx.heroFlash = Math.max(0, fx.heroFlash - 0.045);
      fx.swing = Math.max(0, fx.swing - 0.06);
      fx.shake = Math.max(0, fx.shake - 0.05);
      const W = canvas.width;
      const H = canvas.height;
      ctx.save();
      if (fx.shake > 0) {
        ctx.translate((Math.random() - 0.5) * fx.shake * 14,
          (Math.random() - 0.5) * fx.shake * 10);
      }
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#150e2e');
      sky.addColorStop(0.45, '#3b1d4d');
      sky.addColorStop(0.72, '#8a3b2e');
      sky.addColorStop(1, '#2a140f');
      ctx.fillStyle = sky;
      ctx.fillRect(-16, -16, W + 32, H + 32);
      // stars + moon
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 60; i++) {
        const sx = ((i * 137.5) % W);
        const sy = ((i * 89.3) % (H * 0.42));
        ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.8 + i));
        ctx.fillRect(sx, sy, 1.8, 1.8);
      }
      ctx.globalAlpha = 1;
      const moon = ctx.createRadialGradient(W * 0.82, H * 0.18, 4, W * 0.82, H * 0.18, 64);
      moon.addColorStop(0, 'rgba(255,244,214,1)');
      moon.addColorStop(0.32, 'rgba(255,226,170,0.9)');
      moon.addColorStop(1, 'rgba(255,210,140,0)');
      ctx.fillStyle = moon;
      ctx.beginPath();
      ctx.arc(W * 0.82, H * 0.18, 64, 0, Math.PI * 2);
      ctx.fill();
      ridge(H * 0.66, H * 0.3, '#2c1a42', 1.7);
      ridge(H * 0.76, H * 0.22, '#1e1230', 4.2);
      // ground
      const ground = ctx.createLinearGradient(0, H * 0.78, 0, H);
      ground.addColorStop(0, '#241327');
      ground.addColorStop(1, '#0d0714');
      ctx.fillStyle = ground;
      ctx.fillRect(-16, H * 0.78, W + 32, H * 0.22 + 16);
      // arena glow pool
      const pool = ctx.createRadialGradient(W / 2, H * 0.86, 8, W / 2, H * 0.86, W * 0.42);
      pool.addColorStop(0, 'rgba(255,140,60,0.28)');
      pool.addColorStop(1, 'rgba(255,140,60,0)');
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.ellipse(W / 2, H * 0.86, W * 0.42, H * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
      // shadows
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(W * 0.3, H * 0.885, 52, 10, 0, 0, Math.PI * 2);
      ctx.ellipse(W * 0.7, H * 0.885, 74, 13, 0, 0, Math.PI * 2);
      ctx.fill();

      if (!st.over || st.won) {
        const f = emberFoe(st);
        const scale = (f.glyph === 'warden' ? 1.28 : 1.05) * (H / 360);
        drawFoe(ctx, f.glyph, W * 0.7, H * 0.885 - 62 * scale, scale, t, fx.foeFlash);
      }
      drawHero(ctx, W * 0.3, H * 0.885 - 44 * (H / 360), t, fx.swing,
        st.guarding && !st.over, fx.heroFlash);
      // drifting embers
      for (const e of embers) {
        e.y -= e.v * 0.016 * 3;
        if (e.y < -0.02) { e.y = 1.02; e.x = Math.random(); }
        const ex = (e.x + Math.sin(t * 0.9 + e.drift) * 0.012) * W;
        const ey = e.y * H;
        const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, e.s * 4);
        g.addColorStop(0, 'rgba(255,214,140,0.95)');
        g.addColorStop(1, 'rgba(255,110,30,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ex, ey, e.s * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const act = (action) => {
    const events = emberAct(state, action);
    if (!events.length) return;
    const fx = fxRef.current;
    if (events.includes('hit') || events.includes('heavy')) {
      fx.foeFlash = 1;
      fx.swing = 1;
      fx.shake = events.includes('heavy') ? 0.8 : 0.35;
    }
    if (events.includes('hurt')) fx.heroFlash = 0.8;
    if (state.over) {
      recordBest(state.score);
      postGameSync({ score: state.score, over: true, won: state.won });
    }
    setTick((v) => v + 1);
  };

  const restart = () => {
    stateRef.current = createEmberState(hourlySeed());
    setTick((v) => v + 1);
    postGameSync({ score: 0 });
  };

  const bar = (value, max, colors) => (
    <div style={{
      height: 12, borderRadius: 999, background: 'rgba(255,255,255,0.14)',
      overflow: 'hidden', border: '1px solid rgba(255,255,255,0.25)',
    }}>
      <div style={{
        height: '100%', width: `${Math.max(0, Math.min(100, (value / max) * 100))}%`,
        background: `linear-gradient(90deg, ${colors})`,
        transition: 'width 0.35s ease',
      }} />
    </div>
  );

  const actionBtn = (enabled) => ({
    ...waveBtn,
    opacity: enabled ? 1 : 0.38,
    padding: '10px 16px',
    background: enabled
      ? 'linear-gradient(180deg, rgba(90,40,20,0.95), rgba(46,20,32,0.95))'
      : 'rgba(16,14,32,0.9)',
  });

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 420, display: 'flex',
      flexDirection: 'column', alignItems: 'center', gap: 10, padding: 14,
      boxSizing: 'border-box', color: '#fff', fontFamily: 'Barlow, sans-serif',
      background: 'radial-gradient(circle at 50% 0%, #3b1d4d, #0d0714 72%)',
    }}>
      <div style={{
        display: 'flex', gap: 18, alignItems: 'baseline', flexWrap: 'wrap',
        justifyContent: 'center', fontSize: 14,
      }}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>
          Ember <span style={{ color: '#FFB02E' }}>Vale</span>
        </span>
        <span>Stage <b style={{ color: '#FFB02E', fontSize: 18 }}>
          {Math.min(state.stage + 1, EMBER.stages)}/{EMBER.stages}</b></span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 18 }}>{state.score.toLocaleString()}</b></span>
        <span style={{ opacity: 0.85 }}>Best {Math.max(best, state.score).toLocaleString()}</span>
      </div>

      <div style={{
        position: 'relative', width: 'min(94vw, 620px)',
        borderRadius: 18, overflow: 'hidden',
        border: '1px solid rgba(255,176,46,0.4)',
        boxShadow: '0 18px 44px rgba(0,0,0,0.55)',
      }}>
        <canvas
          ref={canvasRef} width={620} height={300}
          role="img"
          aria-label={`Ember Vale battle scene: you face ${foe.name}`}
          style={{ display: 'block', width: '100%', height: 'auto' }}
        />
        <div style={{
          position: 'absolute', top: 10, left: 12, right: 12,
          display: 'flex', justifyContent: 'space-between', gap: 16,
          textShadow: '0 2px 8px rgba(0,0,0,0.9)', fontSize: 13.5, fontWeight: 800,
        }}>
          <span>You · {state.hp}/{state.maxHp} HP</span>
          <span>{foe.name} · {Math.max(0, foe.hp)}/{foe.maxHp} HP</span>
        </div>
      </div>

      <div style={{ width: 'min(94vw, 620px)', display: 'grid', gap: 6 }}>
        {bar(state.hp, state.maxHp, '#34d399, #a3e635')}
        {bar(state.energy, EMBER.maxEnergy, '#f97316, #ffd60a')}
        {bar(Math.max(0, foe.hp), foe.maxHp, '#e3262e, #ff7a59')}
        <div style={{ fontSize: 12, opacity: 0.85, display: 'flex', justifyContent: 'space-between' }}>
          <span>HP · Ember {state.energy}/{EMBER.maxEnergy} (Emberfall costs {EMBER.heavyCost})</span>
          <span>Tonics: {state.potions}</span>
        </div>
      </div>

      <div aria-live="polite" style={{
        minHeight: 40, maxWidth: 620, textAlign: 'center', fontSize: 14.5, lineHeight: 1.45,
      }}>
        {state.log.map((line, i) => <div key={i}>{line}</div>)}
      </div>

      {!state.over ? (
        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" style={actionBtn(true)} onClick={() => act('strike')}>
            Strike
          </button>
          <button
            type="button" style={actionBtn(state.energy >= EMBER.heavyCost)}
            onClick={() => act('heavy')}
          >
            Emberfall ({EMBER.heavyCost})
          </button>
          <button type="button" style={actionBtn(true)} onClick={() => act('guard')}>
            Guard
          </button>
          <button
            type="button" style={actionBtn(state.potions > 0)}
            onClick={() => act('potion')}
          >
            Tonic ×{state.potions}
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <div style={{ fontSize: 19, fontWeight: 900 }}>
            {state.won ? 'The vale is free. You are its keeper now.' : 'The vale keeps its secret… this time.'}
          </div>
          <button type="button" style={waveBtn} onClick={restart}>
            Walk the vale again
          </button>
        </div>
      )}
      <div style={{ fontSize: 12, opacity: 0.7 }}>
        Same hourly gauntlet for everyone in the room — compare scores, not luck.
      </div>
    </div>
  );
}
