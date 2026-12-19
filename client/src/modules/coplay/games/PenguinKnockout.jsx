import React, { useEffect, useRef, useState } from 'react';
import {
  PENGUIN, createPenguinMatch, restartPenguinMatch, stepPenguin, alivePenguins,
} from './penguinKnockoutLogic.js';
import { postGameSync, isTypingTarget } from './builtinGames.js';
import { waveBtn, useBestScore } from './wave3Shared.jsx';
import { sfx, isMuted, toggleMuted, muteBtnStyle } from './juice.jsx';

/**
 * Penguin Knockout — original CoPlay arena brawler. You and five AI
 * penguins belly-bump on a melting ice floe under a pastel sky; last
 * penguin dry wins the round, first to three rounds takes the match.
 * Canvas 2D, all vector-drawn (glossy cracked ice, snow rim, clouds,
 * icebergs, pink/mint scarves), styled after the cover art, no
 * external assets. WASD / arrows + Space dash, or drag / joystick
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
// Cover-art scarf colours by penguin id (logic keeps its own palette).
const DISPLAY_SCARF = ['#FF8FAB', '#4FD1A5', '#B79CED', '#FFB26B', '#6EC1E4', '#FF7E7E'];
const FONT = "'Fredoka', 'Barlow', system-ui, sans-serif";
// Puffy cloud puffs: [x, y, scale, driftSpeed] in canvas units.
const CLOUDS = [
  [86, 58, 1.05, 5], [268, 38, 0.8, 7], [452, 66, 1.25, 4],
  [598, 42, 0.85, 6], [168, 118, 0.62, 8], [540, 122, 0.7, 5.5],
];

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
  const scarf = DISPLAY_SCARF[p.id % DISPLAY_SCARF.length];

  ctx.save();
  ctx.translate(x, y);
  if (falling) ctx.rotate(p.fallT * 5.5 * (p.id % 2 ? 1 : -1));

  // Soft double shadow on the ice (not while tumbling into the sea).
  if (!falling) {
    ctx.fillStyle = 'rgba(70,130,180,0.20)';
    ctx.beginPath();
    ctx.ellipse(4, r * 0.95, r * 1.0, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,90,140,0.22)';
    ctx.beginPath();
    ctx.ellipse(2, r * 0.92, r * 0.78, r * 0.27, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Player marker ring + dash cooldown arc.
  if (p.isPlayer && !falling) {
    ctx.strokeStyle = 'rgba(255,143,171,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.92, r * 1.02, r * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
    const ready = 1 - p.dashCd / PENGUIN.dashCooldown;
    ctx.strokeStyle = ready >= 1 ? '#FF8FAB' : 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.28, -Math.PI / 2, -Math.PI / 2 + ready * Math.PI * 2);
    ctx.stroke();
  }

  ctx.rotate(lean + waddle * 0.07);
  ctx.translate(0, -bob);
  // Squash & stretch: stretch along travel when dashing/fast, jelly
  // wobble when stunned, gentle breathing squash while idle.
  const speedK = Math.min(1, speed / 420);
  let squashX = 1 + speedK * 0.1;
  let squashY = 1 - speedK * 0.07;
  if (dashing) { squashX = 1.16; squashY = 0.86; }
  if (p.stunT > 0) {
    const jelly = Math.sin(t * 22 + p.wobbleSeed * 9) * 0.09;
    squashX += jelly; squashY -= jelly;
  }
  if (speed < 24 && !falling) {
    const breathe = Math.sin(t * 3 + p.wobbleSeed * 4) * 0.018;
    squashX += breathe; squashY -= breathe;
  }
  ctx.scale(squashX, squashY);

  // Feet — glossy orange, alternating waddle steps.
  const feetGrad = ctx.createLinearGradient(0, r * 0.78, 0, r * 1.12);
  feetGrad.addColorStop(0, '#FFB94D');
  feetGrad.addColorStop(1, '#EE7F12');
  ctx.fillStyle = feetGrad;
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
    flip.addColorStop(0, '#54678C');
    flip.addColorStop(1, '#232F47');
    ctx.fillStyle = flip;
    ctx.beginPath();
    ctx.ellipse(side * r * 0.14, r * 0.42, r * 0.24, r * 0.56, side * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Body — plump rounded egg, soft slate with a glossy sheen.
  const bodyGrad = ctx.createRadialGradient(-r * 0.38, -r * 0.6, r * 0.18, 0, 0, r * 1.5);
  bodyGrad.addColorStop(0, '#7C8FB3');
  bodyGrad.addColorStop(0.42, p.body);
  bodyGrad.addColorStop(1, '#1B2740');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.92, r * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();
  // Glossy highlight blob, top-left.
  const sheen = ctx.createRadialGradient(-r * 0.42, -r * 0.62, 1, -r * 0.42, -r * 0.62, r * 0.55);
  sheen.addColorStop(0, 'rgba(255,255,255,0.5)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.ellipse(-r * 0.42, -r * 0.62, r * 0.34, r * 0.5, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // Warm rim light on the sun side.
  ctx.strokeStyle = 'rgba(255,205,190,0.55)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.92, r * 1.05, 0, Math.PI * 1.08, Math.PI * 1.58);
  ctx.stroke();

  // Belly — big soft white oval with its own shading.
  const belly = ctx.createRadialGradient(-r * 0.18, r * 0.1, r * 0.1, 0, r * 0.34, r * 0.95);
  belly.addColorStop(0, '#FFFFFF');
  belly.addColorStop(0.72, '#F2F8FF');
  belly.addColorStop(1, '#C4DDF2');
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.36, r * 0.62, r * 0.66, 0, 0, Math.PI * 2);
  ctx.fill();

  // Face patch, eyes (blink + dizzy), beak, cheeks.
  const faceGrad = ctx.createRadialGradient(0, -r * 0.72, r * 0.1, 0, -r * 0.6, r * 0.62);
  faceGrad.addColorStop(0, '#FFFFFF');
  faceGrad.addColorStop(1, '#E3F0FC');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.6, r * 0.56, r * 0.47, 0, 0, Math.PI * 2);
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
      ctx.fillStyle = '#141D2E';
      ctx.beginPath();
      ctx.ellipse(ex, ey, r * 0.125, r * 0.165, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ex + r * 0.045, ey - r * 0.06, r * 0.048, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ex - r * 0.04, ey + r * 0.055, r * 0.024, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const side of [-1, 1]) {
    const blush = ctx.createRadialGradient(
      side * r * 0.44, -r * 0.44, 1, side * r * 0.44, -r * 0.44, r * 0.17,
    );
    blush.addColorStop(0, 'rgba(255,150,170,0.75)');
    blush.addColorStop(1, 'rgba(255,150,170,0)');
    ctx.fillStyle = blush;
    ctx.beginPath();
    ctx.ellipse(side * r * 0.44, -r * 0.44, r * 0.17, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const beak = ctx.createLinearGradient(0, -r * 0.58, 0, -r * 0.34);
  beak.addColorStop(0, '#FFC24D');
  beak.addColorStop(1, '#F07F0E');
  ctx.fillStyle = beak;
  ctx.beginPath();
  ctx.moveTo(-r * 0.18, -r * 0.55);
  ctx.quadraticCurveTo(0, -r * 0.63, r * 0.18, -r * 0.55);
  ctx.quadraticCurveTo(r * 0.09, -r * 0.37, 0, -r * 0.34);
  ctx.quadraticCurveTo(-r * 0.09, -r * 0.37, -r * 0.18, -r * 0.55);
  ctx.fill();
  // Open happy mouth under the beak (closed when dizzy/falling).
  if (p.stunT <= 0 && !falling) {
    ctx.fillStyle = '#8A3B2E';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.36, r * 0.09, r * 0.07, 0, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#FF9DB0';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.335, r * 0.055, r * 0.035, 0, 0, Math.PI);
    ctx.fill();
  }

  // Scarf — band + fluttering tail streaming behind the motion.
  const tailWave = Math.sin(t * 9 + p.wobbleSeed * 5) * r * 0.14;
  const backX = speed > 30 ? -(p.vx / speed) : 0.55;
  const backY = speed > 30 ? -(p.vy / speed) : 0.3;
  ctx.strokeStyle = scarf;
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
  const scarfGrad = ctx.createLinearGradient(-r, -r * 0.5, r, -r * 0.05);
  scarfGrad.addColorStop(0, scarf);
  scarfGrad.addColorStop(0.45, '#FFFFFF');
  scarfGrad.addColorStop(0.58, scarf);
  scarfGrad.addColorStop(1, scarf);
  ctx.fillStyle = scarfGrad;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.25, r * 0.7, r * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  // Knit stripes across the band.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.25, r * 0.7, r * 0.26, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = r * 0.09;
  for (const fx of [-0.45, -0.18, 0.12, 0.42]) {
    ctx.beginPath();
    ctx.moveTo(r * fx, -r * 0.54);
    ctx.lineTo(r * (fx + 0.1), r * 0.02);
    ctx.stroke();
  }
  ctx.restore();
  // Fringe on the tail tip.
  ctx.strokeStyle = scarf;
  ctx.lineWidth = r * 0.07;
  ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(r * 0.34 + backX * r * 1.02, -r * 0.1 + backY * r * 1.02 - tailWave);
    ctx.lineTo(
      r * 0.34 + backX * r * 1.22 + i * r * 0.09,
      -r * 0.1 + backY * r * 1.22 - tailWave + r * 0.12,
    );
    ctx.stroke();
  }
  ctx.restore();

  // Name tag.
  if (!falling) {
    ctx.save();
    ctx.font = `600 ${p.isPlayer ? 15 : 13}px ${FONT}`;
    ctx.textAlign = 'center';
    const label = p.isPlayer ? 'YOU' : p.name;
    const wLabel = ctx.measureText(label).width + 14;
    ctx.fillStyle = 'rgba(90,140,190,0.25)';
    ctx.beginPath();
    ctx.roundRect(x - wLabel / 2, y - r * 1.62 - 8, wLabel, 20, 10);
    ctx.fill();
    ctx.fillStyle = p.isPlayer ? '#FF8FAB' : 'rgba(255,255,255,0.94)';
    ctx.beginPath();
    ctx.roundRect(x - wLabel / 2, y - r * 1.62 - 11, wLabel, 20, 10);
    ctx.fill();
    ctx.fillStyle = p.isPlayer ? '#ffffff' : '#33506E';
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
          star: Math.random() < 0.3, rot: Math.random() * Math.PI,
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
          spawnSpray(e.x, e.y, Math.min(26, 8 + e.impact / 24), 'rgba(255,255,255,', e.impact / 260);
          if (e.a === 0 || e.b === 0) fx.shake = Math.min(9, e.impact / 55);
          if (now - lastBumpSfx > 90) { lastBumpSfx = now; sfx.thud(); }
        } else if (e.type === 'ko') {
          spawnSpray(e.x, e.y, 40, 'rgba(190,235,255,', 1.4);
          const victim = st.penguins[e.id];
          fx.texts.push({
            x: e.x, y: e.y - 34, life: 0,
            text: e.byId === 0 ? `+${PENGUIN.koPoints} KO!` : `${victim.name} is out!`,
            color: e.byId === 0 ? '#FF7E9D' : '#2B7FB8',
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
      // Pastel sky: peach horizon melting into soft blue, sun glow.
      const sky = ctx.createLinearGradient(0, 0, 0, W);
      sky.addColorStop(0, '#8FCBF2');
      sky.addColorStop(0.38, '#BFE3F8');
      sky.addColorStop(0.68, '#FDEBD8');
      sky.addColorStop(1, '#FBDCC8');
      ctx.fillStyle = sky;
      ctx.fillRect(-12, -12, W + 24, W + 24);
      const sunGlow = ctx.createRadialGradient(W * 0.8, 74, 6, W * 0.8, 74, 150);
      sunGlow.addColorStop(0, 'rgba(255,246,214,0.95)');
      sunGlow.addColorStop(0.25, 'rgba(255,232,190,0.55)');
      sunGlow.addColorStop(1, 'rgba(255,232,190,0)');
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, W, 240);
      ctx.fillStyle = '#FFF6DC';
      ctx.beginPath();
      ctx.arc(W * 0.8, 74, 25, 0, Math.PI * 2);
      ctx.fill();
      // Drifting puffy clouds with pink-lit bellies.
      for (const [cx, cy, cs, drift] of CLOUDS) {
        const x = ((cx + t * drift) % (W + 220)) - 110;
        ctx.fillStyle = 'rgba(255,214,222,0.75)';
        for (const [ox, oy, orr] of [[-34, 8, 24], [0, 12, 30], [36, 8, 23]]) {
          ctx.beginPath();
          ctx.ellipse(x + ox * cs, cy + oy * cs, orr * cs, orr * 0.62 * cs, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        for (const [ox, oy, orr] of [[-36, 2, 25], [-6, -10, 33], [30, -4, 27], [52, 6, 18]]) {
          ctx.beginPath();
          ctx.ellipse(x + ox * cs, cy + oy * cs, orr * cs, orr * 0.68 * cs, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Distant pastel icebergs with snowy caps.
      for (const [bx, bs] of [[46, 1], [W - 58, 1.35], [W * 0.2, 0.72], [W * 0.82, 0.82]]) {
        const berg = ctx.createLinearGradient(0, 150 - 52 * bs, 0, 156);
        berg.addColorStop(0, '#EAF6FF');
        berg.addColorStop(1, '#9FD0EE');
        ctx.fillStyle = berg;
        ctx.beginPath();
        ctx.moveTo(bx - 48 * bs, 154);
        ctx.quadraticCurveTo(bx - 30 * bs, 150 - 38 * bs, bx - 14 * bs, 150 - 44 * bs);
        ctx.quadraticCurveTo(bx + 2 * bs, 150 - 26 * bs, bx + 16 * bs, 150 - 50 * bs);
        ctx.quadraticCurveTo(bx + 38 * bs, 150 - 30 * bs, bx + 52 * bs, 154);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.ellipse(bx + 14 * bs, 150 - 47 * bs, 15 * bs, 7 * bs, -0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Turquoise sea with sun-sparkle arcs and reflection streaks.
      const sea = ctx.createRadialGradient(W / 2, W / 2, PENGUIN.minR * SCALE, W / 2, W / 2, W * 0.64);
      sea.addColorStop(0, '#5FC4E8');
      sea.addColorStop(0.55, '#3AA6D8');
      sea.addColorStop(1, '#2B8CC4');
      ctx.fillStyle = sea;
      ctx.beginPath();
      ctx.arc(W / 2, W / 2, (PENGUIN.arenaR + 34) * SCALE, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, W / 2, (PENGUIN.arenaR + 34) * SCALE, 0, Math.PI * 2);
      ctx.clip();
      const seaSheen = ctx.createLinearGradient(0, W * 0.1, W, W * 0.9);
      seaSheen.addColorStop(0, 'rgba(255,240,214,0.35)');
      seaSheen.addColorStop(0.45, 'rgba(255,255,255,0)');
      seaSheen.addColorStop(1, 'rgba(20,90,150,0.22)');
      ctx.fillStyle = seaSheen;
      ctx.fillRect(0, 0, W, W);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        const a = (i * 2.399) + Math.sin(t * 0.7 + i) * 0.05;
        const rr = (st.arenaR + 16 + (i % 5) * 9) * SCALE;
        const px = W / 2 + Math.cos(a) * rr;
        const py = W / 2 + Math.sin(a) * rr;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(px - 9, py);
        ctx.quadraticCurveTo(px, py - 3.5, px + 9, py);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 4; i++) {
        const rr = (st.arenaR + 14 + i * 14 + Math.sin(t * 1.6 + i * 1.8) * 3) * SCALE;
        ctx.beginPath();
        ctx.arc(W / 2, W / 2, rr, t * 0.14 + i, t * 0.14 + i + 2.1);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(W / 2, W / 2, rr, t * 0.14 + i + Math.PI, t * 0.14 + i + Math.PI + 1.6);
        ctx.stroke();
      }

      // The floe: soft shadow, thick glossy ice side, scalloped snow rim.
      const R = st.arenaR * SCALE;
      ctx.fillStyle = 'rgba(24,96,150,0.35)';
      ctx.beginPath();
      ctx.ellipse(W / 2, W / 2 + 20, R * 1.02, R * 0.99, 0, 0, Math.PI * 2);
      ctx.fill();
      const rim = ctx.createLinearGradient(0, W / 2 - R, 0, W / 2 + R + 16);
      rim.addColorStop(0, '#CDEEFC');
      rim.addColorStop(0.72, '#8CCBEE');
      rim.addColorStop(1, '#5FAEDD');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(W / 2, W / 2 + 13, R, 0, Math.PI * 2);
      ctx.fill();
      // Vertical shine streaks down the ice side.
      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, W / 2 + 13, R, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      for (let i = 0; i < 9; i++) {
        const a = 0.25 + i * 0.32;
        const px = W / 2 + Math.cos(a) * R * 0.97;
        const py = W / 2 + 13 + Math.sin(a) * R * 0.97;
        if (py < W / 2 + 6) continue;
        ctx.beginPath();
        ctx.ellipse(px, py - 6, 7, 15, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      const ice = ctx.createRadialGradient(
        W / 2 - R * 0.38, W / 2 - R * 0.42, R * 0.08, W / 2, W / 2, R,
      );
      ice.addColorStop(0, '#FFFFFF');
      ice.addColorStop(0.45, '#EAF7FF');
      ice.addColorStop(0.82, '#BCE2F7');
      ice.addColorStop(1, '#93CCEE');
      ctx.fillStyle = ice;
      ctx.beginPath();
      ctx.arc(W / 2, W / 2, R, 0, Math.PI * 2);
      ctx.fill();
      // Scalloped snow rim: soft bumps all around the edge.
      for (let i = 0; i < 44; i++) {
        const a = (i / 44) * Math.PI * 2;
        const bump = 7 + Math.sin(i * 2.7) * 2.4;
        ctx.fillStyle = i % 2 ? '#FFFFFF' : '#EFF9FF';
        ctx.beginPath();
        ctx.arc(W / 2 + Math.cos(a) * (R - 3), W / 2 + Math.sin(a) * (R - 3), bump, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(W / 2, W / 2, R - 4, 0, Math.PI * 2);
      ctx.clip();
      // Glossy diagonal sheen across the ice top.
      const glossBand = ctx.createLinearGradient(W / 2 - R, W / 2 - R, W / 2 + R * 0.4, W / 2 + R * 0.4);
      glossBand.addColorStop(0, 'rgba(255,255,255,0.55)');
      glossBand.addColorStop(0.4, 'rgba(255,255,255,0.08)');
      glossBand.addColorStop(0.62, 'rgba(255,255,255,0.3)');
      glossBand.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glossBand;
      ctx.fillRect(W / 2 - R, W / 2 - R, R * 2, R * 2);
      // Soft snow patches.
      for (const [sx, sy, sr] of SPARKLES.slice(0, 14)) {
        const px = W / 2 + (sx - 0.5) * 1.7 * R;
        const py = W / 2 + (sy - 0.5) * 1.7 * R;
        if (Math.hypot(px - W / 2, py - W / 2) > R * 0.92) continue;
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.beginPath();
        ctx.ellipse(px, py, 16 + sr * 30, 9 + sr * 16, sr * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 1; i <= 3; i++) {
        ctx.strokeStyle = `rgba(110,180,225,${0.22 - i * 0.045})`;
        ctx.lineWidth = 7 - i;
        ctx.beginPath();
        ctx.arc(W / 2, W / 2, (R * i) / 3.4, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Cracks: white highlight under a soft blue line, jagged branches.
      for (const pass of [0, 1]) {
        ctx.strokeStyle = pass === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(86,158,210,0.55)';
        ctx.lineWidth = pass === 0 ? 3.4 : 1.9;
        ctx.lineJoin = 'round';
        for (const [a, r0, len, bend, branch] of CRACKS) {
          const ang = a * Math.PI * 2;
          let px = W / 2 + Math.cos(ang) * R * (0.16 + r0 * 0.3);
          let py = W / 2 + Math.sin(ang) * R * (0.16 + r0 * 0.3);
          ctx.beginPath();
          ctx.moveTo(px, py + (pass === 0 ? 1.6 : 0));
          const segs = 5;
          for (let sIdx = 1; sIdx <= segs; sIdx++) {
            const sa = ang + Math.sin(sIdx * 2.1 + bend * 6) * 0.34;
            px += Math.cos(sa) * R * (0.09 + len * 0.07);
            py += Math.sin(sa) * R * (0.09 + len * 0.07);
            ctx.lineTo(px, py + (pass === 0 ? 1.6 : 0));
            if (sIdx === 3) {
              ctx.moveTo(px, py + (pass === 0 ? 1.6 : 0));
              ctx.lineTo(
                px + Math.cos(sa + (branch > 0.5 ? 0.8 : -0.8)) * R * 0.14,
                py + Math.sin(sa + (branch > 0.5 ? 0.8 : -0.8)) * R * 0.14 + (pass === 0 ? 1.6 : 0),
              );
              ctx.moveTo(px, py + (pass === 0 ? 1.6 : 0));
            }
          }
          ctx.stroke();
        }
      }
      // Twinkling 4-point sparkles on the ice.
      for (const [sx, sy, sr] of SPARKLES) {
        const px = W / 2 + (sx - 0.5) * 2 * R * 0.94;
        const py = W / 2 + (sy - 0.5) * 2 * R * 0.94;
        if (Math.hypot(px - W / 2, py - W / 2) > R) continue;
        const tw = 0.2 + 0.65 * Math.abs(Math.sin(t * 2.4 + sr * 20));
        const arm = 3 + sr * 6;
        ctx.strokeStyle = `rgba(255,255,255,${tw})`;
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px - arm, py); ctx.lineTo(px + arm, py);
        ctx.moveTo(px, py - arm); ctx.lineTo(px, py + arm);
        ctx.stroke();
      }
      // Melting edge warning: clean coral dashed ring, gently pulsing.
      if (st.phase === 'playing' && st.elapsed > PENGUIN.grace) {
        const pulse = 0.55 + 0.3 * Math.sin(t * 4);
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 8;
        ctx.setLineDash([18, 13]);
        ctx.lineDashOffset = -t * 36;
        ctx.beginPath();
        ctx.arc(W / 2, W / 2, R - 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,110,95,${pulse})`;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(W / 2, W / 2, R - 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
      // Foam lip where ice meets sea.
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(W / 2, W / 2 + 12, R - 1, 0.15, Math.PI - 0.15);
      ctx.stroke();

      // Dash trails.
      for (const p of st.penguins) {
        if (!p.alive || p.dashT <= 0) continue;
        const sp = Math.hypot(p.vx, p.vy) || 1;
        for (let i = 1; i <= 4; i++) {
          ctx.globalAlpha = 0.22 - i * 0.045;
          ctx.fillStyle = DISPLAY_SCARF[p.id % DISPLAY_SCARF.length];
          ctx.beginPath();
          ctx.ellipse(
            toX(p.x) - (p.vx / sp) * i * 17, toY(p.y) - (p.vy / sp) * i * 17,
            p.r * SCALE * (0.92 - i * 0.13), p.r * SCALE * (1.02 - i * 0.13),
            0, 0, Math.PI * 2,
          );
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // Penguins sorted by depth; splash rings under the fallen.
      const ordered = [...st.penguins].sort((a, b) => a.y - b.y);
      for (const p of ordered) {
        if (!p.alive && p.fallT > 0 && p.fallT < 1.4) {
          ctx.strokeStyle = `rgba(255,255,255,${0.85 * (1 - p.fallT / 1.4)})`;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.ellipse(toX(p.x), toY(p.y), 14 + p.fallT * 52, (14 + p.fallT * 52) * 0.42, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (p.alive || p.fallT < 1.15) drawPenguin(ctx, p, t);
      }

      // Snow crumbles off the edge while the floe melts.
      if (!pausedRef.current && st.phase === 'playing' && st.elapsed > PENGUIN.grace
        && Math.random() < dt * 7) {
        const a = Math.random() * Math.PI * 2;
        spawnSpray(
          Math.cos(a) * st.arenaR, Math.sin(a) * st.arenaR,
          3, 'rgba(255,255,255,', 0.45,
        );
      }

      // Particles + floating texts.
      if (!pausedRef.current) {
        fx.particles = fx.particles.filter((pt) => (pt.life += dt) < pt.ttl);
        fx.texts = fx.texts.filter((tx) => (tx.life += dt) < 1.5);
      }
      for (const pt of fx.particles) {
        const k = 1 - pt.life / pt.ttl;
        const px = toX(pt.x + pt.vx * pt.life);
        const py = toY(pt.y + pt.vy * pt.life + 130 * pt.life * pt.life);
        ctx.fillStyle = `${pt.color}${(k * 0.95).toFixed(3)})`;
        if (pt.star) {
          const arm = (pt.r * k + 1.5) * 1.9;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(pt.rot + pt.life * 5);
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const rr = i % 2 === 0 ? arm : arm * 0.38;
            if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(px, py, pt.r * k + 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.textAlign = 'center';
      for (const tx of fx.texts) {
        const k = tx.life / 1.5;
        ctx.font = `700 26px ${FONT}`;
        ctx.globalAlpha = 1 - k * k;
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 6;
        ctx.lineJoin = 'round';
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
    width: 76, height: 76, borderRadius: '50%',
    border: `3px solid ${dashReady ? '#ffffff' : '#cfe8f7'}`,
    background: dashReady
      ? 'linear-gradient(180deg,#FFA8BE,#FF7E9D)'
      : 'linear-gradient(180deg,#e8f4fc,#cfe8f7)',
    color: dashReady ? '#ffffff' : '#7FA8C4', fontSize: 14.5, fontWeight: 700,
    cursor: 'pointer', fontFamily: FONT, touchAction: 'none',
    userSelect: 'none', WebkitUserSelect: 'none',
    boxShadow: dashReady
      ? '0 5px 0 #E85D82, 0 14px 28px rgba(255,126,157,0.45)'
      : '0 4px 0 #b9d9ee',
  };
  const pillBtn = {
    ...muteBtnStyle, fontFamily: FONT, fontWeight: 600, fontSize: 13.5,
    background: '#ffffff', color: '#33506E', border: '2px solid #d7ecfa',
    borderRadius: 999, padding: '6px 14px', boxShadow: '0 3px 0 #c8e4f6',
    cursor: 'pointer',
  };

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 480, display: 'flex',
      flexDirection: 'column', alignItems: 'center', gap: 9, padding: 14,
      boxSizing: 'border-box', color: '#33506E', fontFamily: FONT,
      background: 'linear-gradient(180deg,#BFE3F8 0%,#E3F2FC 45%,#FDEBD8 100%)',
    }}>
      <div style={{
        display: 'flex', gap: 16, alignItems: 'baseline', flexWrap: 'wrap',
        justifyContent: 'center', fontSize: 14,
      }}>
        <span style={{ fontSize: 25, fontWeight: 700 }}>
          <span style={{ color: '#2B7FB8' }}>Penguin</span>{' '}
          <span style={{ color: '#FF7E9D' }}>Knockout</span>
        </span>
        <span>Round <b style={{ color: '#2B7FB8', fontSize: 17 }}>{Math.max(1, state.round)}</b></span>
        <span>Score <b style={{ color: '#E85D82', fontSize: 17 }}>{Math.floor(state.score).toLocaleString()}</b></span>
        <span>KOs <b style={{ color: '#F07F0E', fontSize: 17 }}>{player.kos}</b></span>
        <span>Standing <b style={{ color: '#1FA87C', fontSize: 17 }}>{alive}/6</b></span>
        <span style={{
          color: icePct < 55 ? '#E85D4D' : undefined,
          background: icePct < 55 ? '#FFE9E4' : 'rgba(255,255,255,0.75)',
          border: `2px solid ${icePct < 55 ? '#FFB59A' : '#d7ecfa'}`,
          borderRadius: 999, padding: '2px 11px', fontWeight: 600,
        }}>
          Ice <b style={{ fontSize: 16 }}>{icePct}%</b>
        </span>
        <span style={{ color: '#6E8CA8' }}>Best {Math.max(best, Math.floor(state.score)).toLocaleString()}</span>
        <button
          type="button" style={pillBtn}
          onClick={() => setMuted(toggleMuted())}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        >{muted ? '🔇 Sound' : '🔊 Sound'}</button>
        {(state.phase === 'playing' || state.phase === 'countdown') && (
          <button
            type="button" style={pillBtn}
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
              padding: '4px 11px', borderRadius: 999, fontSize: 13, fontWeight: 600,
              background: p.isPlayer ? '#FF8FAB' : 'rgba(255,255,255,0.92)',
              color: p.isPlayer ? '#ffffff' : '#33506E',
              border: `2px solid ${p.isPlayer ? '#ffffff' : '#d7ecfa'}`,
              boxShadow: '0 3px 8px rgba(90,140,190,0.18)',
              opacity: p.alive ? 1 : 0.42,
              textDecoration: p.alive ? 'none' : 'line-through',
            }}
          >
            <span style={{
              width: 11, height: 11, borderRadius: '50%',
              background: DISPLAY_SCARF[p.id % DISPLAY_SCARF.length],
              border: '2px solid #ffffff',
              boxShadow: `0 0 7px ${DISPLAY_SCARF[p.id % DISPLAY_SCARF.length]}`,
            }} />
            {p.name}
            <span style={{ color: p.isPlayer ? '#ffffff' : '#FFB94D', letterSpacing: 2 }}>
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
          position: 'relative', width: 'min(94vw, 540px)', borderRadius: 28,
          overflow: 'hidden', border: '4px solid #ffffff',
          boxShadow: '0 22px 48px rgba(70,130,190,0.35)',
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
            <div style={{
              fontSize: 20, fontWeight: 600, color: '#33506E',
              background: 'rgba(255,255,255,0.9)', borderRadius: 999, padding: '5px 18px',
              boxShadow: '0 6px 18px rgba(90,140,190,0.3)',
            }}>
              Round {state.round} — first to {PENGUIN.winsToMatch}
            </div>
            <div style={{
              fontSize: 96, fontWeight: 700, color: '#FF7E9D', lineHeight: 1.05,
              textShadow: '0 4px 0 #ffffff, 0 14px 34px rgba(232,93,130,0.45)',
            }}>{countdownN}</div>
          </div>
        )}
        {state.phase === 'playing' && !player.alive && (
          <div style={{
            position: 'absolute', top: 12, left: 0, right: 0, textAlign: 'center',
            fontSize: 16, fontWeight: 600, pointerEvents: 'none', color: '#33506E',
          }}>
            <span style={{
              background: 'rgba(255,255,255,0.92)', borderRadius: 999, padding: '6px 18px',
              boxShadow: '0 6px 18px rgba(90,140,190,0.3)',
            }}>💦 You&apos;re dunked! Spectating the survivors…</span>
          </div>
        )}
        {state.phase === 'roundOver' && winner && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 6, pointerEvents: 'none',
            background: 'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.05), rgba(190,226,248,0.45))',
          }}>
            <div style={{
              fontSize: 36, fontWeight: 700, color: winner.isPlayer ? '#E85D82' : '#2B7FB8',
              textShadow: '0 3px 0 #ffffff, 0 12px 28px rgba(90,140,190,0.4)', textAlign: 'center',
            }}>
              {winner.isPlayer ? '🏆 You take the round!' : `${winner.name} takes round ${state.round}!`}
            </div>
            <div style={{
              fontSize: 15.5, color: '#33506E', background: 'rgba(255,255,255,0.9)',
              borderRadius: 999, padding: '5px 16px',
            }}>
              {winner.name} has {winner.wins} of {PENGUIN.winsToMatch} wins · next round coming up…
            </div>
          </div>
        )}
        {paused && state.phase !== 'idle' && state.phase !== 'matchOver' && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
            justifyContent: 'center', background: 'rgba(220,240,252,0.6)',
            fontSize: 36, fontWeight: 700, color: '#33506E',
            textShadow: '0 3px 0 #ffffff',
          }}>⏸ Paused</div>
        )}
        {(state.phase === 'idle' || state.phase === 'matchOver') && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 11, textAlign: 'center',
            background: 'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.12), rgba(174,220,248,0.62))',
            padding: 20,
          }}>
            <div style={{
              fontSize: 36, fontWeight: 700, color: '#2B7FB8',
              textShadow: '0 3px 0 #ffffff, 0 12px 28px rgba(90,140,190,0.4)',
            }}>
              {state.phase === 'matchOver'
                ? (champion?.isPlayer ? '👑 Champion of the floe!' : `${champion?.name} wins the match!`)
                : '🐧 Penguin Knockout'}
            </div>
            <div style={{
              maxWidth: 410, fontSize: 15.5, lineHeight: 1.55, color: '#33506E',
              background: 'rgba(255,255,255,0.88)', borderRadius: 20, padding: '12px 18px',
              boxShadow: '0 10px 26px rgba(90,140,190,0.28)',
            }}>
              {state.phase === 'matchOver'
                ? `Final score ${Math.floor(state.score).toLocaleString()} · ${player.kos} KOs · ${player.wins} round win${player.wins === 1 ? '' : 's'}.`
                : `Belly-bump Pebble, Miso, Noodle, Biscuit and Waddles into the sea before the floe melts away. Dash into a rival for a huge shove — but mind your own slide, the ice is slippery! First to ${PENGUIN.winsToMatch} round wins takes the match.`}
            </div>
            <button
              type="button"
              style={{
                ...waveBtn, fontFamily: FONT, fontSize: 17, fontWeight: 700,
                padding: '13px 34px', borderRadius: 999, border: '3px solid #ffffff',
                background: 'linear-gradient(180deg,#FFA8BE,#FF7E9D)', color: '#ffffff',
                boxShadow: '0 5px 0 #E85D82, 0 16px 32px rgba(255,126,157,0.45)',
                cursor: 'pointer',
              }}
              onClick={startMatch}
            >
              {state.phase === 'matchOver' ? 'Rematch' : 'Start waddling'}
            </button>
            <div style={{
              fontSize: 13, color: '#33506E', background: 'rgba(255,255,255,0.85)',
              borderRadius: 999, padding: '4px 14px',
            }}>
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
        <div style={{ fontSize: 13, color: '#6E8CA8', flex: 1, textAlign: 'right' }}>
          Drag on the ice to steer<br />Space / Shift also dashes
        </div>
        <button
          type="button" style={padBtn} aria-label="Dash"
          onPointerDown={(e) => { e.preventDefault(); dashQueuedRef.current = true; }}
        >DASH<br />💨</button>
        <div style={{ fontSize: 13, color: '#6E8CA8', flex: 1 }}>
          Dash recharges in {PENGUIN.dashCooldown}s<br />
          <span style={{ color: dashReady ? '#E85D82' : '#7FA8C4', fontWeight: 700 }}>
            {dashReady ? 'Dash ready!' : 'Dash charging…'}
          </span>
        </div>
      </div>
    </div>
  );
}
