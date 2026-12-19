import React, { useEffect, useRef, useState } from 'react';
import {
  PENGUIN, createPenguinMatch, restartPenguinMatch, stepPenguin, alivePenguins,
} from './penguinKnockoutLogic.js';
import { postGameSync, isTypingTarget } from './builtinGames.js';
import { waveBtn, useBestScore } from './wave3Shared.jsx';
import { sfx, isMuted, toggleMuted, muteBtnStyle } from './juice.jsx';

/**
 * Penguin Knockout — original CoPlay arena brawler. You and five AI
 * penguins belly-bump on a melting ice floe under the aurora; last
 * penguin dry wins the round, first to three rounds takes the match.
 * Canvas 2D, all vector-drawn (gradient ice, cracks, snow, scarves),
 * no external assets. WASD / arrows + Space dash, or drag / joystick
 * + DASH button on touch.
 */

const W = 680;
const SCALE = (W / 2 - 16) / (PENGUIN.arenaR + 26);
const toX = (x) => W / 2 + x * SCALE;
const toY = (y) => W / 2 + y * SCALE;

// Stable decorative scatter (cracks, sparkles, stars) — seeded once so
// the floe doesn't shimmer between frames.
function scatter(n, seed) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  return Array.from({ length: n }, () => rnd());
}
const CRACKS = scatter(9 * 5, 12345).reduce((acc, v, i, arr) => {
  if (i % 5 === 0) acc.push(arr.slice(i, i + 5));
  return acc;
}, []);
const SPARKLES = scatter(90 * 3, 777).reduce((acc, v, i, arr) => {
  if (i % 3 === 0) acc.push(arr.slice(i, i + 3));
  return acc;
}, []);
const STARS = scatter(70 * 3, 31337).reduce((acc, v, i, arr) => {
  if (i % 3 === 0) acc.push(arr.slice(i, i + 3));
  return acc;
}, []);

function drawPenguin(ctx, p, t) {
  const speed = Math.hypot(p.vx, p.vy);
  const falling = !p.alive;
  const fallScale = falling ? Math.max(0.25, 1 - p.fallT * 0.85) : 1;
  const r = p.r * SCALE * fallScale;
  const x = toX(p.x);
  const y = toY(p.y);
  const waddle = Math.sin(t * (4 + speed * 0.045) + p.wobbleSeed * 7)
    * Math.min(1, speed / 160 + 0.18);
  const lean = Math.max(-0.32, Math.min(0.32, p.vx * 0.00065));
  const bob = Math.abs(Math.sin(t * (4 + speed * 0.045) + p.wobbleSeed * 7))
    * Math.min(3.2, speed * 0.012) + Math.sin(t * 2.2 + p.wobbleSeed) * 0.7;
  const dashing = p.dashT > 0;

  ctx.save();
  ctx.translate(x, y);
  if (falling) ctx.rotate(p.fallT * 5.5 * (p.id % 2 ? 1 : -1));

  // Shadow on the ice (not while tumbling into the sea).
  if (!falling) {
    ctx.fillStyle = 'rgba(10,40,70,0.28)';
    ctx.beginPath();
    ctx.ellipse(3, r * 0.92, r * 0.86, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Player marker ring + dash cooldown arc.
  if (p.isPlayer && !falling) {
    ctx.strokeStyle = 'rgba(255,194,31,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.92, r * 1.02, r * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
    const ready = 1 - p.dashCd / PENGUIN.dashCooldown;
    ctx.strokeStyle = ready >= 1 ? '#FFE500' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.28, -Math.PI / 2, -Math.PI / 2 + ready * Math.PI * 2);
    ctx.stroke();
  }

  ctx.rotate(lean + waddle * 0.07);
  ctx.translate(0, -bob);

  // Feet — orange, alternating waddle steps.
  ctx.fillStyle = '#F59E0B';
  for (const side of [-1, 1]) {
    const step = Math.sin(t * (4 + speed * 0.045) + p.wobbleSeed * 7
      + (side > 0 ? Math.PI : 0)) * Math.min(5, speed * 0.02);
    ctx.beginPath();
    ctx.ellipse(side * r * 0.42, r * 0.94 + step * 0.4, r * 0.34, r * 0.16, side * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Flippers — flap when falling, tuck when dashing, swing when waddling.
  for (const side of [-1, 1]) {
    const flap = falling
      ? Math.sin(t * 26 + side) * 0.9
      : dashing ? side * -0.55 : waddle * side * 0.38;
    ctx.save();
    ctx.translate(side * r * 0.78, -r * 0.08);
    ctx.rotate(side * (0.5 + flap * 0.7));
    const flip = ctx.createLinearGradient(0, 0, side * r * 0.4, r * 0.9);
    flip.addColorStop(0, p.body);
    flip.addColorStop(1, '#101827');
    ctx.fillStyle = flip;
    ctx.beginPath();
    ctx.ellipse(side * r * 0.14, r * 0.42, r * 0.24, r * 0.56, side * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Body — egg-shaped, shaded slate.
  const bodyGrad = ctx.createRadialGradient(-r * 0.35, -r * 0.55, r * 0.2, 0, 0, r * 1.45);
  bodyGrad.addColorStop(0, '#5B6B8C');
  bodyGrad.addColorStop(0.45, p.body);
  bodyGrad.addColorStop(1, '#0D1420');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.88, r * 1.06, 0, 0, Math.PI * 2);
  ctx.fill();
  // Rim light on the aurora side.
  ctx.strokeStyle = 'rgba(140,240,210,0.35)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.88, r * 1.06, 0, Math.PI * 1.05, Math.PI * 1.62);
  ctx.stroke();

  // Belly — big soft white oval with its own shading.
  const belly = ctx.createRadialGradient(-r * 0.18, r * 0.1, r * 0.1, 0, r * 0.34, r * 0.95);
  belly.addColorStop(0, '#FFFFFF');
  belly.addColorStop(0.75, '#EAF4FF');
  belly.addColorStop(1, '#B9D4EE');
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.34, r * 0.58, r * 0.68, 0, 0, Math.PI * 2);
  ctx.fill();

  // Face patch, eyes (blink + dizzy), beak, cheeks.
  ctx.fillStyle = '#F7FBFF';
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.62, r * 0.52, r * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  const lookX = Math.max(-1, Math.min(1, p.vx / 260)) * r * 0.09;
  const lookY = Math.max(-1, Math.min(1, p.vy / 260)) * r * 0.06;
  const blinking = ((t * 0.37 + p.wobbleSeed) % 1) < 0.035;
  for (const side of [-1, 1]) {
    const ex = side * r * 0.24 + lookX;
    const ey = -r * 0.68 + lookY;
    if (p.stunT > 0 || falling) {
      ctx.strokeStyle = '#16233A';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ex - r * 0.1, ey - r * 0.1); ctx.lineTo(ex + r * 0.1, ey + r * 0.1);
      ctx.moveTo(ex + r * 0.1, ey - r * 0.1); ctx.lineTo(ex - r * 0.1, ey + r * 0.1);
      ctx.stroke();
    } else if (blinking) {
      ctx.strokeStyle = '#16233A';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ex - r * 0.11, ey); ctx.quadraticCurveTo(ex, ey + r * 0.07, ex + r * 0.11, ey);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#101827';
      ctx.beginPath();
      ctx.ellipse(ex, ey, r * 0.105, r * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ex + r * 0.04, ey - r * 0.05, r * 0.04, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(255,140,160,0.55)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * r * 0.42, -r * 0.46, r * 0.13, r * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const beak = ctx.createLinearGradient(0, -r * 0.58, 0, -r * 0.36);
  beak.addColorStop(0, '#FFB02E');
  beak.addColorStop(1, '#E8760A');
  ctx.fillStyle = beak;
  ctx.beginPath();
  ctx.moveTo(-r * 0.17, -r * 0.55);
  ctx.quadraticCurveTo(0, -r * 0.62, r * 0.17, -r * 0.55);
  ctx.quadraticCurveTo(r * 0.08, -r * 0.38, 0, -r * 0.35);
  ctx.quadraticCurveTo(-r * 0.08, -r * 0.38, -r * 0.17, -r * 0.55);
  ctx.fill();

  // Scarf — band + fluttering tail streaming behind the motion.
  const tailWave = Math.sin(t * 9 + p.wobbleSeed * 5) * r * 0.14;
  const backX = speed > 30 ? -(p.vx / speed) : 0.55;
  const backY = speed > 30 ? -(p.vy / speed) : 0.3;
  ctx.strokeStyle = p.scarf;
  ctx.lineWidth = r * 0.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(r * 0.34, -r * 0.24);
  ctx.quadraticCurveTo(
    r * 0.34 + backX * r * 0.7, -r * 0.24 + backY * r * 0.7 + tailWave,
    r * 0.34 + backX * r * 1.02, -r * 0.1 + backY * r * 1.02 - tailWave,
  );
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = r * 0.09;
  ctx.beginPath();
  ctx.moveTo(r * 0.34 + backX * r * 0.86, -r * 0.14 + backY * r * 0.86);
  ctx.lineTo(r * 0.34 + backX * r * 1.02, -r * 0.1 + backY * r * 1.02 - tailWave);
  ctx.stroke();
  const scarfGrad = ctx.createLinearGradient(-r, 0, r, 0);
  scarfGrad.addColorStop(0, p.scarf);
  scarfGrad.addColorStop(0.5, '#FFFFFF');
  scarfGrad.addColorStop(0.62, p.scarf);
  scarfGrad.addColorStop(1, p.scarf);
  ctx.fillStyle = scarfGrad;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.26, r * 0.66, r * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Name tag.
  if (!falling) {
    ctx.save();
    ctx.font = `800 ${p.isPlayer ? 15 : 13}px Barlow, sans-serif`;
    ctx.textAlign = 'center';
    const label = p.isPlayer ? 'YOU' : p.name;
    const wLabel = ctx.measureText(label).width + 14;
    ctx.fillStyle = p.isPlayer ? 'rgba(255,194,31,0.92)' : 'rgba(8,20,40,0.62)';
    ctx.beginPath();
    ctx.roundRect(x - wLabel / 2, y - r * 1.62 - 11, wLabel, 20, 10);
    ctx.fill();
    ctx.fillStyle = p.isPlayer ? '#231600' : '#EAF4FF';
    ctx.fillText(label, x, y - r * 1.62 + 4);
    ctx.restore();
  }
}

export default function PenguinKnockout() {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);
  if (!stateRef.current) stateRef.current = createPenguinMatch((Date.now() / 1000) | 0);
  const keysRef = useRef(new Set());
  const joyRef = useRef({ x: 0, y: 0, active: false });
  const dashQueuedRef = useRef(false);
  const fxRef = useRef({ particles: [], texts: [], shake: 0, snow: null });
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(isMuted());
  const [, setHudTick] = useState(0);
  const [best, recordBest] = useBestScore('cogether_best_penguin-knockout');
  const state = stateRef.current;
  const player = state.penguins[0];

  const startMatch = () => {
    restartPenguinMatch(stateRef.current);
    fxRef.current.particles = [];
    fxRef.current.texts = [];
    pausedRef.current = false;
    setPaused(false);
    postGameSync({ score: 0 });
    setHudTick((v) => v + 1);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const fx = fxRef.current;
    if (!fx.snow) {
      fx.snow = Array.from({ length: 110 }, (_, i) => ({
        x: (i * 137.5) % W, y: (i * 89.3) % W,
        r: 0.8 + (i % 5) * 0.55, v: 14 + (i % 7) * 7, drift: (i % 9) - 4,
      }));
    }
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    let hudAcc = 0;
    let lastSyncScore = -1;
    let lastBumpSfx = 0;
    let lastCount = 99;

    const spawnSpray = (x, y, n, color, power = 1) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (40 + Math.random() * 150) * power;
        fx.particles.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
          life: 0, ttl: 0.45 + Math.random() * 0.5,
          r: 1.6 + Math.random() * 3.4, color,
        });
      }
      if (fx.particles.length > 340) fx.particles.splice(0, fx.particles.length - 340);
    };

    const handleEvents = (events, now) => {
      const st = stateRef.current;
      for (const e of events) {
        if (e.type === 'dash') {
          const p = st.penguins[e.id];
          spawnSpray(e.x, e.y, e.id === 0 ? 16 : 8, 'rgba(220,245,255,', 0.8);
          if (e.id === 0) sfx.whoosh();
          void p;
        } else if (e.type === 'bump') {
          spawnSpray(e.x, e.y, Math.min(22, 6 + e.impact / 28), 'rgba(235,250,255,', e.impact / 260);
          if (e.a === 0 || e.b === 0) fx.shake = Math.min(9, e.impact / 55);
          if (now - lastBumpSfx > 90) { lastBumpSfx = now; sfx.thud(); }
        } else if (e.type === 'ko') {
          spawnSpray(e.x, e.y, 34, 'rgba(150,220,255,', 1.35);
          const victim = st.penguins[e.id];
          fx.texts.push({
            x: e.x, y: e.y - 34, life: 0,
            text: e.byId === 0 ? `+${PENGUIN.koPoints} KO!` : `${victim.name} is out!`,
            color: e.byId === 0 ? '#FFE500' : '#BFE9FF',
          });
          if (e.id === 0) sfx.buzz(); else sfx.pop(3);
          setHudTick((v) => v + 1);
        } else if (e.type === 'roundWin') {
          if (e.id === 0) sfx.fanfare(); else sfx.chime(2);
          recordBest(Math.floor(st.score));
          postGameSync({ score: Math.floor(st.score) });
          setHudTick((v) => v + 1);
        } else if (e.type === 'matchWin') {
          recordBest(Math.floor(st.score));
          postGameSync({ score: Math.floor(st.score), over: true, won: e.id === 0 });
          setHudTick((v) => v + 1);
        } else if (e.type === 'go') {
          sfx.chime(4);
          setHudTick((v) => v + 1);
        }
      }
    };

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.12, (now - last) / 1000);
      last = now;
      const t = (now - t0) / 1000;
      const st = stateRef.current;

      if (!pausedRef.current && st.phase !== 'idle') {
        // Player input: held keys win, else joystick / drag vector.
        const keys = keysRef.current;
        let ix = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
        let iy = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
        if (ix === 0 && iy === 0 && joyRef.current.active) {
          ix = joyRef.current.x; iy = joyRef.current.y;
        }
        // Spectating after a KO runs a little faster so rounds don't drag.
        const speedUp = st.phase === 'playing' && !st.penguins[0].alive ? 1.7 : 1;
        // Substep so low-fps devices still run in real time.
        const sub = Math.max(2, Math.min(8, Math.ceil((dt * speedUp) / (1 / 60))));
        for (let i = 0; i < sub; i++) {
          const events = stepPenguin(st, (dt * speedUp) / sub, {
            x: ix, y: iy, dash: dashQueuedRef.current && i === 0,
          });
          if (i === 0) dashQueuedRef.current = false;
          handleEvents(events, now);
        }
        if (st.phase === 'countdown') {
          const n = Math.ceil(st.phaseT / (PENGUIN.countdown / 3));
          if (n !== lastCount && n >= 1 && n <= 3) { lastCount = n; sfx.blip(2 + (3 - n)); }
        } else lastCount = 99;
        const syncScore = Math.floor(st.score);
        if (syncScore !== lastSyncScore && syncScore % 10 === 0) {
          lastSyncScore = syncScore;
          postGameSync({ score: syncScore });
        }
      }

      hudAcc += dt;
      if (hudAcc > 0.12) { hudAcc = 0; setHudTick((v) => v + 1); }

      /* ------------------------------ draw ------------------------------ */
      ctx.save();
      if (fx.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
        fx.shake *= Math.exp(-7 * dt);
      }
      // Night sky + aurora.
      const sky = ctx.createRadialGradient(W / 2, W * 0.32, 60, W / 2, W / 2, W * 0.78);
      sky.addColorStop(0, '#16365E');
      sky.addColorStop(0.55, '#0B1E3D');
      sky.addColorStop(1, '#050D1F');
      ctx.fillStyle = sky;
      ctx.fillRect(-12, -12, W + 24, W + 24);
      for (const [sx, sy, sr] of STARS) {
        ctx.fillStyle = `rgba(220,240,255,${0.35 + 0.4 * Math.abs(Math.sin(t * 1.4 + sx * 9))})`;
        ctx.beginPath();
        ctx.arc(sx * W, sy * W * 0.55, 0.7 + sr * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let band = 0; band < 3; band++) {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 16) {
          const y = 34 + band * 30 + Math.sin(x * 0.012 + t * 0.55 + band * 1.7) * 17
            + Math.sin(x * 0.03 - t * 0.8) * 6;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        for (let x = W; x >= 0; x -= 16) {
          const y = 86 + band * 30 + Math.sin(x * 0.012 + t * 0.55 + band * 1.7) * 17;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        const aur = ctx.createLinearGradient(0, 0, 0, 150);
        aur.addColorStop(0, band === 1 ? 'rgba(167,139,250,0.20)' : 'rgba(74,222,168,0.26)');
        aur.addColorStop(1, 'rgba(74,222,168,0)');
        ctx.fillStyle = aur;
        ctx.fill();
      }
      // Distant icebergs.
      ctx.fillStyle = 'rgba(120,175,220,0.5)';
      for (const [bx, bs] of [[52, 1], [W - 70, 1.3], [W * 0.22, 0.7], [W * 0.8, 0.8]]) {
        ctx.beginPath();
        ctx.moveTo(bx - 44 * bs, 150);
        ctx.lineTo(bx - 14 * bs, 150 - 42 * bs);
        ctx.lineTo(bx + 8 * bs, 150 - 24 * bs);
        ctx.lineTo(bx + 26 * bs, 150 - 48 * bs);
        ctx.lineTo(bx + 48 * bs, 150);
        ctx.closePath();
        ctx.fill();
      }
      // Sea.
      const sea = ctx.createRadialGradient(W / 2, W / 2, PENGUIN.minR * SCALE, W / 2, W / 2, W * 0.62);
      sea.addColorStop(0, '#14608C');
      sea.addColorStop(0.6, '#0C4066');
      sea.addColorStop(1, '#062741');
      ctx.fillStyle = sea;
      ctx.beginPath();
      ctx.arc(W / 2, W / 2, (PENGUIN.arenaR + 30) * SCALE, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,220,255,0.20)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const rr = (st.arenaR + 12 + i * 13 + Math.sin(t * 1.6 + i * 1.8) * 3) * SCALE;
        ctx.beginPath();
        ctx.arc(W / 2, W / 2, rr, t * 0.14 + i, t * 0.14 + i + 2.1);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(W / 2, W / 2, rr, t * 0.14 + i + Math.PI, t * 0.14 + i + Math.PI + 1.6);
        ctx.stroke();
      }

      // The floe: shadowed rim, gradient ice, rings, cracks, sparkle.
      const R = st.arenaR * SCALE;
      ctx.fillStyle = 'rgba(4,26,48,0.55)';
      ctx.beginPath();
      ctx.ellipse(W / 2, W / 2 + 13, R, R * 0.985, 0, 0, Math.PI * 2);
      ctx.fill();
      const rim = ctx.createLinearGradient(0, W / 2 - R, 0, W / 2 + R);
      rim.addColorStop(0, '#DFF4FF');
      rim.addColorStop(1, '#5FA8CF');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(W / 2, W / 2 + 7, R, 0, Math.PI * 2);
      ctx.fill();
      const ice = ctx.createRadialGradient(
        W / 2 - R * 0.35, W / 2 - R * 0.4, R * 0.1, W / 2, W / 2, R,
      );
      ice.addColorStop(0, '#FFFFFF');
      ice.addColorStop(0.45, '#E3F3FF');
      ice.addColorStop(0.82, '#A9D8F2');
      ice.addColorStop(1, '#7FBCDD');
      ctx.fillStyle = ice;
      ctx.beginPath();
      ctx.arc(W / 2, W / 2, R, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, W / 2, R, 0, Math.PI * 2);
      ctx.clip();
      for (let i = 1; i <= 3; i++) {
        ctx.strokeStyle = `rgba(90,160,210,${0.20 - i * 0.04})`;
        ctx.lineWidth = 7 - i;
        ctx.beginPath();
        ctx.arc(W / 2, W / 2, (R * i) / 3.4, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Cracks radiating with jagged branches.
      ctx.strokeStyle = 'rgba(70,140,195,0.5)';
      ctx.lineWidth = 1.8;
      for (const [a, r0, len, bend, branch] of CRACKS) {
        const ang = a * Math.PI * 2;
        let px = W / 2 + Math.cos(ang) * R * (0.16 + r0 * 0.3);
        let py = W / 2 + Math.sin(ang) * R * (0.16 + r0 * 0.3);
        ctx.beginPath();
        ctx.moveTo(px, py);
        const segs = 5;
        for (let sIdx = 1; sIdx <= segs; sIdx++) {
          const sa = ang + Math.sin(sIdx * 2.1 + bend * 6) * 0.34;
          px += Math.cos(sa) * R * (0.09 + len * 0.07);
          py += Math.sin(sa) * R * (0.09 + len * 0.07);
          ctx.lineTo(px, py);
          if (sIdx === 3) {
            ctx.moveTo(px, py);
            ctx.lineTo(
              px + Math.cos(sa + (branch > 0.5 ? 0.8 : -0.8)) * R * 0.14,
              py + Math.sin(sa + (branch > 0.5 ? 0.8 : -0.8)) * R * 0.14,
            );
            ctx.moveTo(px, py);
          }
        }
        ctx.stroke();
      }
      for (const [sx, sy, sr] of SPARKLES) {
        const px = W / 2 + (sx - 0.5) * 2 * R * 0.96;
        const py = W / 2 + (sy - 0.5) * 2 * R * 0.96;
        if (Math.hypot(px - W / 2, py - W / 2) > R) continue;
        const tw = 0.25 + 0.55 * Math.abs(Math.sin(t * 2.4 + sr * 20));
        ctx.fillStyle = `rgba(255,255,255,${tw})`;
        ctx.beginPath();
        ctx.arc(px, py, 1 + sr * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      // Melting edge warning glow once the floe starts shrinking.
      if (st.phase === 'playing' && st.elapsed > PENGUIN.grace) {
        const pulse = 0.35 + 0.3 * Math.sin(t * 5);
        ctx.strokeStyle = `rgba(255,120,80,${pulse})`;
        ctx.lineWidth = 5;
        ctx.setLineDash([16, 12]);
        ctx.lineDashOffset = -t * 42;
        ctx.beginPath();
        ctx.arc(W / 2, W / 2, R - 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
      // Foam lip.
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(W / 2, W / 2, R - 1.5, 0, Math.PI * 2);
      ctx.stroke();

      // Dash trails.
      for (const p of st.penguins) {
        if (!p.alive || p.dashT <= 0) continue;
        const sp = Math.hypot(p.vx, p.vy) || 1;
        for (let i = 1; i <= 4; i++) {
          ctx.fillStyle = `rgba(190,235,255,${0.20 - i * 0.04})`;
          ctx.beginPath();
          ctx.ellipse(
            toX(p.x) - (p.vx / sp) * i * 17, toY(p.y) - (p.vy / sp) * i * 17,
            p.r * SCALE * (0.92 - i * 0.13), p.r * SCALE * (1.02 - i * 0.13),
            0, 0, Math.PI * 2,
          );
          ctx.fill();
        }
      }

      // Penguins sorted by depth; splash rings under the fallen.
      const ordered = [...st.penguins].sort((a, b) => a.y - b.y);
      for (const p of ordered) {
        if (!p.alive && p.fallT > 0 && p.fallT < 1.4) {
          ctx.strokeStyle = `rgba(190,235,255,${0.75 * (1 - p.fallT / 1.4)})`;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.ellipse(toX(p.x), toY(p.y), 14 + p.fallT * 52, (14 + p.fallT * 52) * 0.42, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (p.alive || p.fallT < 1.15) drawPenguin(ctx, p, t);
      }

      // Particles + floating texts.
      if (!pausedRef.current) {
        fx.particles = fx.particles.filter((pt) => (pt.life += dt) < pt.ttl);
        fx.texts = fx.texts.filter((tx) => (tx.life += dt) < 1.5);
      }
      for (const pt of fx.particles) {
        const k = 1 - pt.life / pt.ttl;
        ctx.fillStyle = `${pt.color}${(k * 0.95).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(toX(pt.x + pt.vx * pt.life), toY(pt.y + pt.vy * pt.life + 130 * pt.life * pt.life),
          pt.r * k + 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.textAlign = 'center';
      for (const tx of fx.texts) {
        const k = tx.life / 1.5;
        ctx.font = '900 25px Barlow, sans-serif';
        ctx.globalAlpha = 1 - k * k;
        ctx.strokeStyle = 'rgba(5,20,40,0.85)';
        ctx.lineWidth = 5;
        const txp = toX(tx.x);
        const typ = toY(tx.y) - k * 56;
        ctx.strokeText(tx.text, txp, typ);
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, txp, typ);
        ctx.globalAlpha = 1;
      }

      // Falling snow over everything.
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const fl of fx.snow) {
        if (!pausedRef.current) {
          fl.y += fl.v * dt;
          fl.x += (fl.drift + Math.sin(t * 1.3 + fl.y * 0.02) * 9) * dt;
          if (fl.y > W + 4) { fl.y = -4; fl.x = Math.random() * W; }
          if (fl.x > W + 4) fl.x = -4;
          if (fl.x < -4) fl.x = W + 4;
        }
        ctx.globalAlpha = 0.35 + fl.r * 0.16;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const dirOf = (key) => ({
      arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
      arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
    }[key]);
    const down = (e) => {
      if (isTypingTarget(e)) return;
      const key = e.key.toLowerCase();
      const dir = dirOf(key);
      if (dir) { e.preventDefault(); keysRef.current.add(dir); return; }
      if (key === ' ' || key === 'shift') {
        e.preventDefault();
        if (!e.repeat) {
          const st = stateRef.current;
          if (st.phase === 'idle' || st.phase === 'matchOver') startMatch();
          else dashQueuedRef.current = true;
        }
      } else if (key === 'enter') {
        const st = stateRef.current;
        if (st.phase === 'idle' || st.phase === 'matchOver') startMatch();
      } else if (key === 'p' || key === 'escape') {
        pausedRef.current = !pausedRef.current;
        setPaused(pausedRef.current);
      }
    };
    const up = (e) => {
      const dir = dirOf(e.key.toLowerCase());
      if (dir) keysRef.current.delete(dir);
    };
    const blur = () => keysRef.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Drag anywhere on the arena = analog joystick from the grab point.
  const dragRef = useRef(null);
  const onArenaPointer = (e, phase) => {
    // Never steal pointer capture from overlay buttons (Start / Rematch),
    // or their click never lands.
    if (e.target.closest?.('button')) return;
    if (phase === 'down') {
      dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } else if (phase === 'move' && dragRef.current?.id === e.pointerId) {
      const dx = (e.clientX - dragRef.current.x) / 52;
      const dy = (e.clientY - dragRef.current.y) / 52;
      const m = Math.hypot(dx, dy);
      joyRef.current = m > 0.12
        ? { x: dx / Math.max(1, m), y: dy / Math.max(1, m), active: true }
        : { x: 0, y: 0, active: false };
    } else if (phase === 'up' && dragRef.current?.id === e.pointerId) {
      dragRef.current = null;
      joyRef.current = { x: 0, y: 0, active: false };
    }
  };

  const alive = alivePenguins(state).length;
  const icePct = Math.round((state.arenaR / PENGUIN.arenaR) * 100);
  const dashReady = player.dashCd <= 0;
  const winner = state.penguins[state.winnerId];
  const champion = state.penguins[state.championId];
  const countdownN = Math.max(1, Math.ceil(state.phaseT / (PENGUIN.countdown / 3)));

  const padBtn = {
    width: 74, height: 74, borderRadius: '50%',
    border: `2px solid ${dashReady ? '#FFE500' : 'rgba(160,220,255,0.4)'}`,
    background: dashReady ? 'rgba(255,194,31,0.9)' : 'rgba(10,34,60,0.8)',
    color: dashReady ? '#231600' : '#9FD8FF', fontSize: 14, fontWeight: 900,
    cursor: 'pointer', fontFamily: 'Barlow, sans-serif', touchAction: 'none',
    userSelect: 'none', WebkitUserSelect: 'none',
  };

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 480, display: 'flex',
      flexDirection: 'column', alignItems: 'center', gap: 9, padding: 14,
      boxSizing: 'border-box', color: '#fff', fontFamily: 'Barlow, sans-serif',
      background: 'radial-gradient(circle at 50% 0%, #14406E, #050D1F 78%)',
    }}>
      <div style={{
        display: 'flex', gap: 16, alignItems: 'baseline', flexWrap: 'wrap',
        justifyContent: 'center', fontSize: 14,
      }}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>
          Penguin <span style={{ color: '#7DD3FC' }}>Knockout</span>
        </span>
        <span>Round <b style={{ color: '#7DD3FC', fontSize: 17 }}>{Math.max(1, state.round)}</b></span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 17 }}>{Math.floor(state.score).toLocaleString()}</b></span>
        <span>KOs <b style={{ color: '#FF8A3D', fontSize: 17 }}>{player.kos}</b></span>
        <span>Standing <b style={{ color: '#4ADE80', fontSize: 17 }}>{alive}/6</b></span>
        <span style={{ color: icePct < 55 ? '#FF9D7A' : undefined }}>
          Ice <b style={{ fontSize: 17 }}>{icePct}%</b>
        </span>
        <span style={{ opacity: 0.85 }}>Best {Math.max(best, Math.floor(state.score)).toLocaleString()}</span>
        <button
          type="button" style={muteBtnStyle}
          onClick={() => setMuted(toggleMuted())}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        >{muted ? '🔇 Sound' : '🔊 Sound'}</button>
        {(state.phase === 'playing' || state.phase === 'countdown') && (
          <button
            type="button" style={muteBtnStyle}
            onClick={() => { pausedRef.current = !pausedRef.current; setPaused(pausedRef.current); }}
          >{paused ? '▶ Resume' : '⏸ Pause'}</button>
        )}
      </div>

      {/* Standings: scarf dot, name, round-win pips; greyed when dunked. */}
      <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', justifyContent: 'center' }}>
        {state.penguins.map((p) => (
          <span
            key={p.id}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '3px 10px', borderRadius: 999, fontSize: 12.5, fontWeight: 800,
              background: p.isPlayer ? 'rgba(255,194,31,0.22)' : 'rgba(10,34,60,0.75)',
              border: `1px solid ${p.isPlayer ? 'rgba(255,194,31,0.7)' : 'rgba(125,211,252,0.35)'}`,
              opacity: p.alive ? 1 : 0.42,
              textDecoration: p.alive ? 'none' : 'line-through',
            }}
          >
            <span style={{
              width: 10, height: 10, borderRadius: '50%', background: p.scarf,
              boxShadow: `0 0 7px ${p.scarf}`,
            }} />
            {p.name}
            <span style={{ color: '#FFE500', letterSpacing: 2 }}>
              {'●'.repeat(p.wins)}{'○'.repeat(Math.max(0, PENGUIN.winsToMatch - p.wins))}
            </span>
          </span>
        ))}
      </div>

      <div
        role="application"
        aria-label="Penguin Knockout. WASD or arrow keys to slide, Space to dash. Bump the other penguins off the melting ice floe; last penguin standing wins the round."
        onPointerDown={(e) => onArenaPointer(e, 'down')}
        onPointerMove={(e) => onArenaPointer(e, 'move')}
        onPointerUp={(e) => onArenaPointer(e, 'up')}
        onPointerCancel={(e) => onArenaPointer(e, 'up')}
        style={{
          position: 'relative', width: 'min(94vw, 540px)', borderRadius: 20,
          overflow: 'hidden', border: '1px solid rgba(125,211,252,0.45)',
          boxShadow: '0 18px 48px rgba(0,0,0,0.6)',
          touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
        }}
      >
        <canvas
          ref={canvasRef} width={W} height={W}
          style={{ display: 'block', width: '100%', height: 'auto' }}
        />
        {state.phase === 'countdown' && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', pointerEvents: 'none',
          }}>
            <div style={{ fontSize: 19, fontWeight: 900, textShadow: '0 3px 14px rgba(0,0,0,0.9)' }}>
              Round {state.round} — first to {PENGUIN.winsToMatch}
            </div>
            <div style={{
              fontSize: 92, fontWeight: 900, color: '#FFE500', lineHeight: 1.05,
              textShadow: '0 6px 30px rgba(0,0,0,0.9)',
            }}>{countdownN}</div>
          </div>
        )}
        {state.phase === 'playing' && !player.alive && (
          <div style={{
            position: 'absolute', top: 12, left: 0, right: 0, textAlign: 'center',
            fontSize: 16, fontWeight: 900, pointerEvents: 'none',
            textShadow: '0 3px 12px rgba(0,0,0,0.95)',
          }}>💦 You&apos;re dunked! Spectating the survivors…</div>
        )}
        {state.phase === 'roundOver' && winner && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 6, pointerEvents: 'none',
            background: 'radial-gradient(circle at 50% 45%, rgba(6,24,48,0.05), rgba(4,14,32,0.55))',
          }}>
            <div style={{ fontSize: 34, fontWeight: 900, textShadow: '0 4px 22px rgba(0,0,0,0.95)' }}>
              {winner.isPlayer ? '🏆 You take the round!' : `${winner.name} takes round ${state.round}!`}
            </div>
            <div style={{ fontSize: 15, textShadow: '0 2px 10px rgba(0,0,0,0.95)' }}>
              {winner.name} has {winner.wins} of {PENGUIN.winsToMatch} wins · next round coming up…
            </div>
          </div>
        )}
        {paused && state.phase !== 'idle' && state.phase !== 'matchOver' && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
            justifyContent: 'center', background: 'rgba(4,14,32,0.55)',
            fontSize: 34, fontWeight: 900,
          }}>⏸ Paused</div>
        )}
        {(state.phase === 'idle' || state.phase === 'matchOver') && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 11, textAlign: 'center',
            background: 'radial-gradient(circle at 50% 45%, rgba(6,24,48,0.10), rgba(4,14,32,0.72))',
            padding: 20,
          }}>
            <div style={{ fontSize: 32, fontWeight: 900, textShadow: '0 4px 22px rgba(0,0,0,0.95)' }}>
              {state.phase === 'matchOver'
                ? (champion?.isPlayer ? '👑 Champion of the floe!' : `${champion?.name} wins the match!`)
                : '🐧 Penguin Knockout'}
            </div>
            <div style={{
              maxWidth: 400, fontSize: 15, lineHeight: 1.55,
              textShadow: '0 2px 10px rgba(0,0,0,0.95)',
            }}>
              {state.phase === 'matchOver'
                ? `Final score ${Math.floor(state.score).toLocaleString()} · ${player.kos} KOs · ${player.wins} round win${player.wins === 1 ? '' : 's'}.`
                : `Belly-bump Pebble, Miso, Noodle, Biscuit and Waddles into the sea before the floe melts away. Dash into a rival for a huge shove — but mind your own slide, the ice is slippery! First to ${PENGUIN.winsToMatch} round wins takes the match.`}
            </div>
            <button type="button" style={{ ...waveBtn, fontSize: 16, padding: '11px 26px' }} onClick={startMatch}>
              {state.phase === 'matchOver' ? 'Rematch' : 'Start waddling'}
            </button>
            <div style={{ fontSize: 12.5, opacity: 0.9, textShadow: '0 2px 8px rgba(0,0,0,0.95)' }}>
              WASD / arrows to slide · Space to dash · drag on touch
            </div>
          </div>
        )}
      </div>

      {/* Touch controls: dash button + hint (drag on the arena steers). */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 18, justifyContent: 'center',
        width: 'min(94vw, 540px)',
      }}>
        <div style={{ fontSize: 12.5, opacity: 0.8, flex: 1, textAlign: 'right' }}>
          Drag on the ice to steer<br />Space / Shift also dashes
        </div>
        <button
          type="button" style={padBtn} aria-label="Dash"
          onPointerDown={(e) => { e.preventDefault(); dashQueuedRef.current = true; }}
        >DASH<br />💨</button>
        <div style={{ fontSize: 12.5, opacity: 0.8, flex: 1 }}>
          Dash recharges in {PENGUIN.dashCooldown}s<br />
          <span style={{ color: dashReady ? '#FFE500' : '#9FD8FF', fontWeight: 800 }}>
            {dashReady ? 'Dash ready!' : 'Dash charging…'}
          </span>
        </div>
      </div>
    </div>
  );
}
