import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  createRaceState, stepRace, raceLap, racePosition, raceScore,
  trackPointAt, TRACK_POINTS, RACE,
} from './gameLogic.js';
import { postGameSync, isTypingTarget } from './builtinGames.js';

/**
 * Monsoon Circuit — original CoPlay top-down racing.
 * Three laps of a rain-slick circuit against five AI rivals. Wet tarmac,
 * puddles, and grass that punishes shortcuts. Arrow keys / WASD to drive,
 * on-screen pedals and steering on touch. AI field seeded hourly so room
 * partners face the same rivals.
 */

const W = 960, H = 540;
const BEST_KEY = 'cogether_best_monsoon-circuit';
const hourlySeed = () => Math.floor(Date.now() / 3600000) * 2246822519 % 2147483647;

const FREDOKA = "'Fredoka','Barlow',sans-serif";
const TEAL = '#0f5f6b';
const CAR_PASTEL = {
  '#FFE500': '#6fd3c2', '#38BDF8': '#8ec9ee', '#A78BFA': '#c3b2f2',
  '#34D399': '#8fe0b8', '#F472B6': '#f7a8c4', '#FBBF24': '#f9d976',
};
const LIGHTHOUSE = { x: 428, y: -58 };
const POND = { x: -12, y: 8, rx: 86, ry: 44 };
const BUILDINGS = [
  { x: -402, y: -196, w: 74, h: 52, roof: '#f7a8c4', rot: -0.18 },
  { x: 386, y: -214, w: 82, h: 56, roof: '#8ec9ee', rot: 0.14 },
  { x: 404, y: 196, w: 78, h: 54, roof: '#f9d976', rot: -0.1 },
  { x: -414, y: 178, w: 70, h: 50, roof: '#a8dfc5', rot: 0.2 },
  { x: -356, y: 34, w: 58, h: 44, roof: '#c3b2f2', rot: 0.08 },
  { x: 348, y: 74, w: 60, h: 44, roof: '#f6b98a', rot: -0.16 },
];

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const cl = (v) => Math.max(0, Math.min(255, v));
  const r = cl((n >> 16) + amt), g = cl(((n >> 8) & 255) + amt), b = cl((n & 255) + amt);
  return `rgb(${r},${g},${b})`;
}
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const distToTrack = (x, y) => Math.min(...TRACK_POINTS.map(([tx, ty]) => Math.hypot(tx - x, ty - y)));

/* Deterministic scenery, kept clear of the racing line. */
const SCENERY = (() => {
  const rnd = seeded(20261220);
  const out = [];
  for (let i = 0; i < 900 && out.length < 118; i++) {
    const x = -525 + rnd() * 1050, y = -335 + rnd() * 670;
    if ((x / 545) ** 2 + (y / 348) ** 2 > 0.94) continue;
    if (distToTrack(x, y) < 76) continue;
    if (((x - POND.x) / (POND.rx + 26)) ** 2 + ((y - POND.y) / (POND.ry + 22)) ** 2 < 1) continue;
    if (Math.hypot(x - LIGHTHOUSE.x, y - LIGHTHOUSE.y) < 74) continue;
    if (BUILDINGS.some((b) => Math.hypot(x - b.x, y - b.y) < 72)) continue;
    const r = rnd();
    out.push({
      x, y, s: 0.7 + rnd() * 0.5, seed: rnd() * 10,
      type: r < 0.34 ? 'tree' : r < 0.52 ? 'palm' : r < 0.78 ? 'bush' : r < 0.9 ? 'flowers' : 'rock',
      tone: Math.floor(rnd() * 4),
    });
  }
  return out.sort((a, b) => a.y - b.y);
})();

const PUDDLES = TRACK_POINTS.filter((_, i) => i % 13 === 4).map((_, k) => {
  const pos = trackPointAt(k * 13 + 4, Math.sin(k * 2.7) * 17);
  return { ...pos, rx: 17 + (k % 4) * 5, ry: 6 + (k % 3) * 2 };
});

const ell = (ctx, x, y, rx, ry, rot = 0) => {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
};
const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

function drawTree(ctx, o) {
  const greens = [['#b7e6c8', '#7fcfa4'], ['#a5dec0', '#6fc49b'], ['#c4ecd2', '#8fd8ae'], ['#f3c6d8', '#e79ec0']][o.tone];
  ell(ctx, o.x + 7, o.y + 16 * o.s, 30 * o.s, 10 * o.s); ctx.fillStyle = 'rgba(23,94,84,0.20)'; ctx.fill();
  ctx.strokeStyle = '#b08968'; ctx.lineCap = 'round'; ctx.lineWidth = 7 * o.s;
  ctx.beginPath(); ctx.moveTo(o.x, o.y + 16 * o.s);
  ctx.quadraticCurveTo(o.x + 3 * o.s, o.y + 2 * o.s, o.x, o.y - 8 * o.s); ctx.stroke();
  const blobs = [[0, -26, 27], [-20, -14, 20], [20, -14, 21], [-9, -38, 20], [12, -36, 18]];
  for (const [bx, by, br] of blobs) {
    const g = ctx.createRadialGradient(o.x + (bx - 7) * o.s, o.y + (by - 8) * o.s, 3, o.x + bx * o.s, o.y + by * o.s, br * o.s);
    g.addColorStop(0, greens[0]); g.addColorStop(1, greens[1]);
    ell(ctx, o.x + bx * o.s, o.y + by * o.s, br * o.s, br * 0.88 * o.s); ctx.fillStyle = g; ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 5; i++) {
    ell(ctx, o.x + Math.sin(o.seed + i * 2.4) * 22 * o.s, o.y - (18 + (i % 3) * 11) * o.s, 3.2 * o.s, 2.4 * o.s); ctx.fill();
  }
  if (o.tone === 3) {
    ctx.fillStyle = '#fff0f6';
    for (let i = 0; i < 6; i++) {
      ell(ctx, o.x + Math.cos(o.seed + i * 1.7) * 24 * o.s, o.y - (14 + (i % 4) * 9) * o.s, 3.6 * o.s, 3 * o.s); ctx.fill();
    }
  }
}

function drawPalm(ctx, o) {
  const lean = Math.sin(o.seed) * 12 * o.s;
  ell(ctx, o.x + 8, o.y + 17 * o.s, 26 * o.s, 8 * o.s); ctx.fillStyle = 'rgba(23,94,84,0.20)'; ctx.fill();
  ctx.strokeStyle = '#c09a72'; ctx.lineCap = 'round'; ctx.lineWidth = 6.5 * o.s;
  ctx.beginPath(); ctx.moveTo(o.x, o.y + 17 * o.s);
  ctx.quadraticCurveTo(o.x + lean * 0.4, o.y - 8 * o.s, o.x + lean, o.y - 30 * o.s); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2 * o.s;
  ctx.beginPath(); ctx.moveTo(o.x - 2 * o.s, o.y + 15 * o.s);
  ctx.quadraticCurveTo(o.x + lean * 0.4 - 2 * o.s, o.y - 8 * o.s, o.x + lean - 2 * o.s, o.y - 28 * o.s); ctx.stroke();
  const tx = o.x + lean, ty = o.y - 31 * o.s;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + o.seed;
    const ex = tx + Math.cos(a) * 34 * o.s, ey = ty + Math.sin(a) * 15 * o.s + 11 * o.s;
    ctx.strokeStyle = i % 2 ? '#63bd92' : '#7fd1a8'; ctx.lineWidth = 5.5 * o.s;
    ctx.beginPath(); ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.cos(a) * 22 * o.s, ty + Math.sin(a) * 12 * o.s - 9 * o.s, ex, ey); ctx.stroke();
  }
  ctx.fillStyle = '#a97c50';
  ell(ctx, tx - 4 * o.s, ty + 4 * o.s, 4 * o.s, 4 * o.s); ctx.fill();
  ell(ctx, tx + 4 * o.s, ty + 5 * o.s, 3.6 * o.s, 3.6 * o.s); ctx.fill();
}

function drawBush(ctx, o) {
  ell(ctx, o.x + 4, o.y + 8 * o.s, 20 * o.s, 6 * o.s); ctx.fillStyle = 'rgba(23,94,84,0.18)'; ctx.fill();
  const cols = ['#a9dfc0', '#8fd3ab', '#bfe9cd'];
  [[-11, 0, 13], [10, 0, 14], [0, -9, 15]].forEach(([bx, by, br], i) => {
    const g = ctx.createRadialGradient(o.x + (bx - 4) * o.s, o.y + (by - 5) * o.s, 2, o.x + bx * o.s, o.y + by * o.s, br * o.s);
    g.addColorStop(0, cols[i]); g.addColorStop(1, '#69b98d');
    ell(ctx, o.x + bx * o.s, o.y + by * o.s, br * o.s, br * 0.8 * o.s); ctx.fillStyle = g; ctx.fill();
  });
  ctx.fillStyle = ['#ffd6e7', '#fff3b0', '#ffffff'][o.tone % 3];
  for (let i = 0; i < 5; i++) {
    ell(ctx, o.x + Math.sin(o.seed + i * 2.1) * 15 * o.s, o.y - (2 + (i % 3) * 5) * o.s, 2.6 * o.s, 2.2 * o.s); ctx.fill();
  }
}

function drawBuilding(ctx, b) {
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
  rr(ctx, -b.w / 2 + 7, -b.h / 2 + 10, b.w, b.h, 14); ctx.fillStyle = 'rgba(23,94,84,0.20)'; ctx.fill();
  const wall = ctx.createLinearGradient(0, -b.h / 2, 0, b.h / 2);
  wall.addColorStop(0, '#fffaf0'); wall.addColorStop(1, '#f3e3cb');
  rr(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 14); ctx.fillStyle = wall; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.stroke();
  const roof = ctx.createLinearGradient(-b.w / 2, -b.h / 2, b.w / 2, b.h / 2);
  roof.addColorStop(0, shade(b.roof, 42)); roof.addColorStop(0.55, b.roof); roof.addColorStop(1, shade(b.roof, -34));
  rr(ctx, -b.w / 2 + 7, -b.h / 2 + 6, b.w - 14, b.h - 18, 11); ctx.fillStyle = roof; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-b.w / 2 + 16, -4); ctx.lineTo(b.w / 2 - 16, -4); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  rr(ctx, -b.w / 2 + 12, -b.h / 2 + 10, b.w * 0.42, 7, 4); ctx.fill();
  for (let i = 0; i < 3; i++) {
    const wx = -b.w / 2 + 14 + i * (b.w - 28) / 2;
    const wg = ctx.createLinearGradient(wx, b.h / 2 - 13, wx, b.h / 2 - 3);
    wg.addColorStop(0, '#dff4ff'); wg.addColorStop(1, '#8ec9ee');
    rr(ctx, wx - 6, b.h / 2 - 13, 12, 10, 3); ctx.fillStyle = wg; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.restore();
}

function drawLighthouse(ctx) {
  const { x, y } = LIGHTHOUSE;
  ell(ctx, x + 10, y + 34, 46, 14); ctx.fillStyle = 'rgba(23,94,84,0.22)'; ctx.fill();
  ell(ctx, x, y + 30, 42, 15); ctx.fillStyle = '#e9e2d2'; ctx.fill();
  ell(ctx, x - 8, y + 26, 30, 10); ctx.fillStyle = '#f7efdd'; ctx.fill();
  const bands = ['#ffffff', '#6fd3c2', '#ffffff', '#f7a8c4', '#ffffff'];
  bands.forEach((c, i) => {
    const topY = y - 58 + i * 18, wTop = 17 + i * 2.6, wBot = 19.6 + i * 2.6;
    const g = ctx.createLinearGradient(x - wBot, 0, x + wBot, 0);
    g.addColorStop(0, shade(c === '#ffffff' ? '#e8f4f6' : c, -26));
    g.addColorStop(0.38, c); g.addColorStop(1, shade(c === '#ffffff' ? '#d7e8ec' : c, -44));
    ctx.beginPath();
    ctx.moveTo(x - wTop, topY); ctx.lineTo(x + wTop, topY);
    ctx.lineTo(x + wBot, topY + 18); ctx.lineTo(x - wBot, topY + 18);
    ctx.closePath(); ctx.fillStyle = g; ctx.fill();
  });
  rr(ctx, x - 7, y + 8, 14, 22, 7); ctx.fillStyle = TEAL; ctx.fill();
  ell(ctx, x + 3.5, y + 19, 2, 2); ctx.fillStyle = '#ffe9a8'; ctx.fill();
  rr(ctx, x - 23, y - 68, 46, 12, 6); ctx.fillStyle = '#2b7f8c'; ctx.fill();
  rr(ctx, x - 15, y - 88, 30, 22, 7);
  const lamp = ctx.createRadialGradient(x - 4, y - 80, 2, x, y - 77, 20);
  lamp.addColorStop(0, '#fffbe8'); lamp.addColorStop(0.55, '#ffe9a8'); lamp.addColorStop(1, '#f9c86e');
  ctx.fillStyle = lamp; ctx.fill();
  ctx.strokeStyle = '#2b7f8c'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 21, y - 86); ctx.lineTo(x, y - 108); ctx.lineTo(x + 21, y - 86);
  ctx.closePath();
  const cap = ctx.createLinearGradient(x - 21, y - 108, x + 21, y - 86);
  cap.addColorStop(0, '#8fd8c8'); cap.addColorStop(1, '#2b7f8c');
  ctx.fillStyle = cap; ctx.fill();
  ell(ctx, x, y - 109, 4.5, 4.5); ctx.fillStyle = '#fff3b0'; ctx.fill();
}

function islandPath(ctx, scale = 1, dy = 0) {
  ctx.beginPath();
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const wob = 1 + Math.sin(a * 3 + 0.7) * 0.022 + Math.cos(a * 5) * 0.014;
    const x = Math.cos(a) * 552 * scale * wob;
    const y = Math.sin(a) * 354 * scale * wob + dy;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function renderStatic() {
  const cv = document.createElement('canvas');
  cv.width = 1180; cv.height = 780;
  const ctx = cv.getContext('2d');
  ctx.translate(590, 390);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  islandPath(ctx, 1.015, 16); ctx.fillStyle = 'rgba(18,96,112,0.28)'; ctx.fill();
  islandPath(ctx, 1, 7);
  const sand = ctx.createRadialGradient(-160, -150, 80, 0, 0, 620);
  sand.addColorStop(0, '#fdf3d8'); sand.addColorStop(1, '#f2dcb4');
  ctx.fillStyle = sand; ctx.fill();
  islandPath(ctx, 0.965, 0);
  const grass = ctx.createRadialGradient(-190, -170, 60, 0, 10, 640);
  grass.addColorStop(0, '#dcf5df'); grass.addColorStop(0.55, '#b9e8c6'); grass.addColorStop(1, '#8fd3ab');
  ctx.fillStyle = grass; ctx.fill();

  /* Mown meadow patches + sparkle dew */
  const rnd = seeded(777);
  for (let i = 0; i < 46; i++) {
    const x = -500 + rnd() * 1000, y = -310 + rnd() * 620;
    if ((x / 530) ** 2 + (y / 335) ** 2 > 0.92) continue;
    ell(ctx, x, y, 34 + rnd() * 52, 13 + rnd() * 20, rnd() * 3);
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.13)' : 'rgba(76,175,125,0.13)'; ctx.fill();
  }

  /* Infield pond with a little plank bridge */
  ell(ctx, POND.x + 5, POND.y + 9, POND.rx, POND.ry); ctx.fillStyle = 'rgba(23,94,84,0.20)'; ctx.fill();
  const pond = ctx.createRadialGradient(POND.x - 30, POND.y - 16, 8, POND.x, POND.y, POND.rx);
  pond.addColorStop(0, '#e3f7ff'); pond.addColorStop(0.55, '#a9dcf2'); pond.addColorStop(1, '#74bcd9');
  ell(ctx, POND.x, POND.y, POND.rx, POND.ry); ctx.fillStyle = pond; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3; ctx.stroke();
  ell(ctx, POND.x - 30, POND.y - 15, 34, 10, -0.25); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
  for (let i = 0; i < 7; i++) {
    const bx = POND.x - 42 + i * 14;
    rr(ctx, bx, POND.y - 10 + Math.sin(i * 0.9) * 2, 12, 20, 4);
    ctx.fillStyle = i % 2 ? '#d9b48c' : '#c9a173'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  ctx.fillStyle = '#7fcfa4';
  [[-58, 22], [52, -24], [64, 18]].forEach(([dx, dy]) => {
    ell(ctx, POND.x + dx, POND.y + dy, 13, 6, dx * 0.02); ctx.fill();
  });
  ctx.fillStyle = '#ffd6e7';
  ell(ctx, POND.x + 52, POND.y - 26, 5, 4); ctx.fill();

  const path = () => {
    ctx.beginPath();
    TRACK_POINTS.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
  };
  /* Soft shadow, mint/white kerbs, then layered glossy wet tarmac */
  ctx.save(); ctx.translate(0, 9);
  path(); ctx.strokeStyle = 'rgba(18,96,112,0.26)'; ctx.lineWidth = RACE.trackWidth + 22; ctx.stroke();
  ctx.restore();
  path(); ctx.strokeStyle = '#7fd1b9'; ctx.lineWidth = RACE.trackWidth + 15; ctx.stroke();
  path(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = RACE.trackWidth + 15;
  ctx.setLineDash([25, 25]); ctx.stroke(); ctx.setLineDash([]);
  path(); ctx.strokeStyle = '#6faec4'; ctx.lineWidth = RACE.trackWidth; ctx.stroke();
  path(); ctx.strokeStyle = '#8fc3d6'; ctx.lineWidth = RACE.trackWidth * 0.84; ctx.stroke();
  path(); ctx.strokeStyle = 'rgba(196,232,244,0.85)'; ctx.lineWidth = RACE.trackWidth * 0.52; ctx.stroke();
  /* Sky reflections drifting across the wet surface */
  for (let i = 0; i < TRACK_POINTS.length; i += 8) {
    const pos = trackPointAt(i, Math.sin(i * 0.55) * 14);
    ell(ctx, pos.x, pos.y, 30, 7.5, pos.angle);
    ctx.fillStyle = 'rgba(255,255,255,0.20)'; ctx.fill();
  }
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= TRACK_POINTS.length; i += 2) {
      const pos = trackPointAt(i % TRACK_POINTS.length, side * (RACE.trackWidth / 2 - 3.5));
      if (i === 0) ctx.moveTo(pos.x, pos.y); else ctx.lineTo(pos.x, pos.y);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.6; ctx.stroke();
  }
  path(); ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 4;
  ctx.setLineDash([17, 21]); ctx.stroke(); ctx.setLineDash([]);

  /* Glossy puddles on the racing line */
  for (const pd of PUDDLES) {
    const g = ctx.createRadialGradient(pd.x - pd.rx * 0.35, pd.y - 3, 2, pd.x, pd.y, pd.rx);
    g.addColorStop(0, 'rgba(255,255,255,0.92)');
    g.addColorStop(0.45, 'rgba(196,236,250,0.72)');
    g.addColorStop(1, 'rgba(116,188,217,0.35)');
    ell(ctx, pd.x, pd.y, pd.rx, pd.ry, pd.angle); ctx.fillStyle = g; ctx.fill();
    ell(ctx, pd.x - pd.rx * 0.3, pd.y - 2, pd.rx * 0.36, pd.ry * 0.34, pd.angle);
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
  }

  /* Start/finish chequers in teal + white */
  const start = trackPointAt(0, 0);
  ctx.save(); ctx.translate(start.x, start.y); ctx.rotate(start.angle);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 ? TEAL : '#ffffff';
      ctx.fillRect(-8 + r * 4, -RACE.trackWidth / 2 + c * (RACE.trackWidth / 8), 4, RACE.trackWidth / 8);
    }
  }
  ctx.restore();

  /* Trackside lamps */
  for (let i = 10; i < TRACK_POINTS.length; i += 28) {
    const pos = trackPointAt(i, (Math.floor(i / 28) % 2 ? 1 : -1) * (RACE.trackWidth / 2 + 17));
    ell(ctx, pos.x + 3, pos.y + 5, 9, 4); ctx.fillStyle = 'rgba(23,94,84,0.2)'; ctx.fill();
    ctx.strokeStyle = '#5b8a94'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(pos.x, pos.y + 6); ctx.lineTo(pos.x, pos.y - 8); ctx.stroke();
    const glow = ctx.createRadialGradient(pos.x, pos.y - 11, 1, pos.x, pos.y - 11, 17);
    glow.addColorStop(0, 'rgba(255,246,200,0.95)'); glow.addColorStop(1, 'rgba(255,233,168,0)');
    ell(ctx, pos.x, pos.y - 11, 17, 17); ctx.fillStyle = glow; ctx.fill();
    ell(ctx, pos.x, pos.y - 11, 4.6, 4.6); ctx.fillStyle = '#fff7d6'; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.stroke();
  }

  BUILDINGS.forEach((b) => drawBuilding(ctx, b));
  for (const o of SCENERY) {
    if (o.type === 'tree') drawTree(ctx, o);
    else if (o.type === 'palm') drawPalm(ctx, o);
    else if (o.type === 'bush') drawBush(ctx, o);
    else if (o.type === 'flowers') {
      const cols = ['#ffd6e7', '#fff3b0', '#ffffff', '#c3b2f2'];
      for (let i = 0; i < 7; i++) {
        const fx = o.x + Math.sin(o.seed + i * 2.3) * 15 * o.s;
        const fy = o.y + Math.cos(o.seed + i * 1.9) * 8 * o.s;
        ell(ctx, fx, fy, 3.4 * o.s, 3 * o.s); ctx.fillStyle = cols[(o.tone + i) % 4]; ctx.fill();
        ell(ctx, fx, fy, 1.3 * o.s, 1.2 * o.s); ctx.fillStyle = '#f9c86e'; ctx.fill();
      }
    } else {
      ell(ctx, o.x + 4, o.y + 6 * o.s, 17 * o.s, 6 * o.s); ctx.fillStyle = 'rgba(23,94,84,0.18)'; ctx.fill();
      const g = ctx.createRadialGradient(o.x - 6 * o.s, o.y - 6 * o.s, 2, o.x, o.y, 18 * o.s);
      g.addColorStop(0, '#eef4f6'); g.addColorStop(1, '#a9bfc9');
      ell(ctx, o.x, o.y, 16 * o.s, 11 * o.s, o.seed); ctx.fillStyle = g; ctx.fill();
      ell(ctx, o.x - 5 * o.s, o.y - 4 * o.s, 6 * o.s, 3 * o.s, -0.4);
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    }
  }
  drawLighthouse(ctx);
  return cv;
}
let staticLayer = null;

function drawSpray(ctx, x, y, angle, intensity, time, seed) {
  if (intensity <= 0.04) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  const mist = ctx.createRadialGradient(-42, 0, 2, -42, 0, 42);
  mist.addColorStop(0, `rgba(255,255,255,${0.4 * intensity})`);
  mist.addColorStop(1, 'rgba(255,255,255,0)');
  ell(ctx, -42, 0, 44, 17); ctx.fillStyle = mist; ctx.fill();
  for (let i = 0; i < 16; i++) {
    const cycle = ((i * 0.618 + time * (0.9 + intensity)) % 1);
    const back = 26 + cycle * (34 + intensity * 42);
    const spread = Math.sin(seed + i * 2.39) * (5 + cycle * 17);
    const r = (1.4 + (i % 4) * 0.8) * (1 - cycle * 0.45);
    ell(ctx, -back, spread, r * 1.5, r);
    ctx.fillStyle = `rgba(235,250,255,${(1 - cycle) * 0.75 * intensity})`; ctx.fill();
  }
  ctx.restore();
}

function drawCar(ctx, x, y, angle, color, isPlayer, label, time = 0, speed = 0) {
  const pastel = CAR_PASTEL[color] || color;
  drawSpray(ctx, x, y, angle, isPlayer ? Math.min(1, Math.abs(speed) / 200) : 0.5, time, x * 0.01 + y * 0.013);
  ctx.save();
  ctx.translate(x, y);
  /* Wet reflection shimmering under the car */
  ell(ctx, 2, 15, 31, 10, angle * 0.12);
  ctx.fillStyle = pastel; ctx.globalAlpha = 0.32; ctx.fill(); ctx.globalAlpha = 1;
  ell(ctx, -4, 17, 18, 4.5); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fill();
  ctx.rotate(angle);
  /* Headlight beams on the wet road */
  for (const s of [-1, 1]) {
    const beam = ctx.createLinearGradient(20, 0, 104, 0);
    beam.addColorStop(0, 'rgba(255,244,190,0.42)');
    beam.addColorStop(1, 'rgba(255,244,190,0)');
    ctx.beginPath();
    ctx.moveTo(21, s * 8); ctx.lineTo(104, s * 27); ctx.lineTo(104, s * 3);
    ctx.closePath(); ctx.fillStyle = beam; ctx.fill();
  }
  ell(ctx, 3, 7, 27, 14); ctx.fillStyle = 'rgba(15,70,80,0.30)'; ctx.fill();
  ell(ctx, 2, 5, 25, 12.5); ctx.fillStyle = 'rgba(15,70,80,0.18)'; ctx.fill();
  /* Chunky rounded wheels with hubcaps */
  for (const [wx, wy] of [[12, -15], [12, 9], [-17, -15], [-17, 9]]) {
    rr(ctx, wx, wy, 12, 6.5, 3.2); ctx.fillStyle = '#334155'; ctx.fill();
    ell(ctx, wx + 6, wy + 3.2, 2.1, 2.1); ctx.fillStyle = '#e2e8f0'; ctx.fill();
  }
  /* Glossy rounded body */
  const body = ctx.createLinearGradient(-24, -14, 24, 14);
  body.addColorStop(0, shade(pastel, 52)); body.addColorStop(0.5, pastel); body.addColorStop(1, shade(pastel, -42));
  rr(ctx, -24, -13.5, 48, 27, 12); ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.8; ctx.stroke();
  ell(ctx, 7, -7.5, 15, 4.6, -0.12); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
  rr(ctx, -23, -3, 46, 6, 3); ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.fill();
  /* Spoiler */
  rr(ctx, -28, -14.5, 7, 29, 3.5); ctx.fillStyle = shade(pastel, -30); ctx.fill();
  rr(ctx, -28, -14.5, 7, 9, 3.5); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fill();
  /* Glass cabin + cute helmet driver */
  const glass = ctx.createLinearGradient(-8, -10, 12, 10);
  glass.addColorStop(0, '#e8f7ff'); glass.addColorStop(0.55, '#9fd4ec'); glass.addColorStop(1, '#5f9fc0');
  rr(ctx, -8, -9.5, 19, 19, 8); ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.6; ctx.stroke();
  if (isPlayer) {
    ctx.fillStyle = '#fff7d6';
    ell(ctx, -6, -7, 7, 3, -0.7); ctx.fill();
    ell(ctx, -6, 7, 7, 3, 0.7); ctx.fill();
    ctx.fillStyle = '#ffd6e7';
    ell(ctx, -6, -7, 3.6, 1.5, -0.7); ctx.fill();
    ell(ctx, -6, 7, 3.6, 1.5, 0.7); ctx.fill();
  }
  const helmet = ctx.createRadialGradient(-2, -3, 1, 1, 0, 8);
  helmet.addColorStop(0, '#fffbe8');
  helmet.addColorStop(1, isPlayer ? '#f9d976' : '#ffffff');
  ell(ctx, 1, 0, 7, 7); ctx.fillStyle = helmet; ctx.fill();
  ctx.strokeStyle = 'rgba(15,95,107,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  ell(ctx, -1.5, -2.5, 2.4, 1.7, -0.5); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(4, -7); ctx.lineTo(9, 5); ctx.stroke();
  /* Lights */
  ctx.save();
  ctx.shadowColor = 'rgba(255,240,180,0.95)'; ctx.shadowBlur = 9;
  ctx.fillStyle = '#fff7c2';
  ell(ctx, 22.5, -8, 3.4, 3); ctx.fill();
  ell(ctx, 22.5, 8, 3.4, 3); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ff9eb8';
  ell(ctx, -23.5, -8, 2.6, 2.6); ctx.fill();
  ell(ctx, -23.5, 8, 2.6, 2.6); ctx.fill();
  if (isPlayer) {
    const pulse = 1 + Math.sin(time * 4.5) * 0.045;
    ell(ctx, 0, 0, 33 * pulse, 21 * pulse);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 3; ctx.stroke();
    ell(ctx, 0, 0, 36.5 * pulse, 23.5 * pulse);
    ctx.strokeStyle = 'rgba(15,95,107,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.restore();
  if (isPlayer) {
    const bob = Math.sin(time * 4.5) * 3;
    ctx.beginPath();
    ctx.moveTo(x, y - 34 + bob); ctx.lineTo(x - 8, y - 47 + bob); ctx.lineTo(x + 8, y - 47 + bob);
    ctx.closePath();
    const mg = ctx.createLinearGradient(x, y - 47 + bob, x, y - 34 + bob);
    mg.addColorStop(0, '#ffe9a8'); mg.addColorStop(1, '#f9c86e');
    ctx.fillStyle = mg; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
  }
  if (label) {
    ctx.font = `600 11.5px ${FREDOKA}`;
    const w = ctx.measureText(label).width + 16;
    ctx.save();
    ctx.shadowColor = 'rgba(15,70,80,0.28)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    rr(ctx, x - w / 2, y - 42, w, 18, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
    ctx.restore();
    ctx.fillStyle = TEAL; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y - 32.5);
    ctx.textBaseline = 'alphabetic';
  }
}

function drawScene(ctx, s, time) {
  const p = s.player;
  const camX = p.x + Math.cos(p.angle) * 46;
  const camY = p.y + Math.sin(p.angle) * 46;

  /* Pastel sea / sky backdrop with drifting clouds */
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#cdeef7'); bg.addColorStop(0.55, '#b7e3ea'); bg.addColorStop(1, '#9fd8dd');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const wx = ((i * 173.3 + Math.sin(time * 0.5 + i) * 9) % (W + 90)) - 45;
    const wy = ((i * 97.7) % (H + 30)) - 15;
    ctx.beginPath(); ctx.arc(wx, wy, 15 + (i % 3) * 6, Math.PI * 1.08, Math.PI * 1.62); ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 271 + time * (7 + i * 2)) % (W + 260)) - 130;
    const cy = 34 + (i % 3) * 44 + Math.sin(time * 0.4 + i * 2) * 5;
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ell(ctx, cx, cy, 52, 17); ctx.fill();
    ell(ctx, cx - 30, cy + 6, 34, 13); ctx.fill();
    ell(ctx, cx + 32, cy + 5, 38, 14); ctx.fill();
    ell(ctx, cx + 2, cy - 12, 34, 16); ctx.fill();
  }

  if (!staticLayer && typeof document !== 'undefined') staticLayer = renderStatic();
  ctx.save();
  ctx.translate(W / 2 - camX, H / 2 - camY);
  if (staticLayer) ctx.drawImage(staticLayer, -590, -390);

  /* Animated puddle + pond ripples */
  ctx.lineWidth = 1.7;
  PUDDLES.forEach((pd, i) => {
    const phase = (time * 0.55 + i * 0.37) % 1;
    ell(ctx, pd.x, pd.y, 3 + phase * pd.rx * 0.72, 1.4 + phase * pd.ry * 0.72, pd.angle);
    ctx.strokeStyle = `rgba(255,255,255,${(1 - phase) * 0.65})`; ctx.stroke();
  });
  for (let i = 0; i < 4; i++) {
    const phase = (time * 0.4 + i * 0.27) % 1;
    ell(ctx, POND.x - 34 + i * 24, POND.y + (i % 2 ? 14 : -12), 3 + phase * 15, 1.5 + phase * 6);
    ctx.strokeStyle = `rgba(255,255,255,${(1 - phase) * 0.7})`; ctx.stroke();
  }

  /* Rotating lighthouse beam */
  const beamA = time * 0.55;
  const beam = ctx.createRadialGradient(LIGHTHOUSE.x, LIGHTHOUSE.y - 77, 4, LIGHTHOUSE.x, LIGHTHOUSE.y - 77, 190);
  beam.addColorStop(0, 'rgba(255,244,190,0.4)'); beam.addColorStop(1, 'rgba(255,244,190,0)');
  ctx.beginPath();
  ctx.moveTo(LIGHTHOUSE.x, LIGHTHOUSE.y - 77);
  ctx.lineTo(LIGHTHOUSE.x + Math.cos(beamA - 0.16) * 190, LIGHTHOUSE.y - 77 + Math.sin(beamA - 0.16) * 190);
  ctx.lineTo(LIGHTHOUSE.x + Math.cos(beamA + 0.16) * 190, LIGHTHOUSE.y - 77 + Math.sin(beamA + 0.16) * 190);
  ctx.closePath(); ctx.fillStyle = beam; ctx.fill();

  for (const a of s.ai) {
    const pos = trackPointAt(a.progress, a.lateral + Math.sin(a.wobble) * 5);
    drawCar(ctx, pos.x, pos.y, pos.angle, a.color, false, a.name, time, 150);
  }
  drawCar(ctx, p.x, p.y, p.angle, '#FFE500', true, null, time, p.speed);
  ctx.restore();

  /* Rain: two streak layers + splash rings */
  for (const [count, alpha, len, speed] of [[46, 0.22, 11, 470], [64, 0.42, 17, 680]]) {
    ctx.strokeStyle = `rgba(240,252,255,${alpha})`;
    ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const x = (i * 97.3 + time * 150) % (W + 60) - 30;
      const y = (i * 61.7 + time * speed) % (H + 40) - 20;
      ctx.moveTo(x, y); ctx.lineTo(x - len * 0.32, y + len);
    }
    ctx.stroke();
  }
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 30; i++) {
    const phase = (time * 1.15 + i * 0.381) % 1;
    const x = (i * 137.5) % W, y = (i * 89.3) % H;
    ell(ctx, x, y, 2 + phase * 10, 1 + phase * 4.2);
    ctx.strokeStyle = `rgba(255,255,255,${(1 - phase) * 0.55})`; ctx.stroke();
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.46, W / 2, H / 2, H * 1.02);
  v.addColorStop(0, 'rgba(255,255,255,0)'); v.addColorStop(1, 'rgba(15,95,107,0.20)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  const gloss = ctx.createLinearGradient(0, 0, 0, H * 0.32);
  gloss.addColorStop(0, 'rgba(255,255,255,0.16)'); gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss; ctx.fillRect(0, 0, W, H * 0.32);
}

const btn = {
  border: '2px solid rgba(255,255,255,0.9)',
  background: 'linear-gradient(180deg,#8fd8c8,#3aa79b)',
  color: '#ffffff', borderRadius: 999, padding: '10px 26px', fontWeight: 600,
  fontSize: 16, cursor: 'pointer', fontFamily: FREDOKA, letterSpacing: 0.3,
  boxShadow: '0 8px 20px rgba(15,95,107,0.35), inset 0 1px 0 rgba(255,255,255,0.7)',
  textShadow: '0 1px 2px rgba(15,95,107,0.45)',
};
const pedal = {
  ...btn, width: 64, height: 64, padding: 0, fontSize: 13, borderRadius: 20,
  background: 'rgba(255,255,255,0.82)', color: TEAL, textShadow: 'none',
  backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
  boxShadow: '0 8px 20px rgba(15,95,107,0.28), inset 0 1px 0 rgba(255,255,255,0.95)',
  touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
};

const fmtTime = (t) => (t === null || t === undefined)
  ? '—'
  : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor((t % 1) * 10)}`;

export default function MonsoonCircuit({ currentUsername = 'You' }) {
  const canvasRef = useRef(null);
  const stateRef = useRef(createRaceState(hourlySeed()));
  const keysRef = useRef({ up: false, down: false, left: false, right: false });
  const phaseRef = useRef('ready'); // ready | countdown | racing | paused | finished
  const [phase, setPhaseState] = useState('ready');
  const [count, setCount] = useState(3);
  const [hud, setHud] = useState({ lap: 1, pos: 6, speed: 0, time: 0, bestLap: null, offTrack: false });
  const [result, setResult] = useState(null);
  const [best, setBest] = useState(() => {
    try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
  });
  const syncAtRef = useRef(0);

  const setPhase = (p) => { phaseRef.current = p; setPhaseState(p); };

  const start = useCallback(() => {
    stateRef.current = createRaceState(hourlySeed());
    setResult(null);
    setCount(3);
    setPhase('countdown');
    postGameSync({ score: 0 });
  }, []);

  useEffect(() => {
    if (phase !== 'countdown') return undefined;
    if (count === 0) {
      const t = setTimeout(() => setPhase('racing'), 450);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setCount((c) => c - 1), 750);
    return () => clearTimeout(t);
  }, [phase, count]);

  useEffect(() => {
    const keyMap = {
      ArrowUp: 'up', w: 'up', W: 'up',
      ArrowDown: 'down', s: 'down', S: 'down',
      ArrowLeft: 'left', a: 'left', A: 'left',
      ArrowRight: 'right', d: 'right', D: 'right',
    };
    const down = (e) => {
      if (isTypingTarget(e)) return;
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (phaseRef.current === 'racing') setPhase('paused');
        else if (phaseRef.current === 'paused') setPhase('racing');
        return;
      }
      const k = keyMap[e.key];
      if (k) { e.preventDefault(); keysRef.current[k] = true; }
      if (e.key === ' ' && (phaseRef.current === 'ready' || phaseRef.current === 'finished')) {
        e.preventDefault(); start();
      }
    };
    const up = (e) => {
      const k = keyMap[e.key];
      if (k) keysRef.current[k] = false;
    };
    const blur = () => { keysRef.current = { up: false, down: false, left: false, right: false }; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [start]);

  useEffect(() => {
    let raf;
    let last = performance.now();
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (phaseRef.current === 'racing') {
        const events = stepRace(s, keysRef.current, dt);
        setHud({
          lap: raceLap(s), pos: racePosition(s),
          speed: Math.round(Math.abs(s.player.speed) * 0.9),
          time: s.time, bestLap: s.player.bestLap, offTrack: s.player.offTrack,
        });
        if (now - syncAtRef.current > 500) {
          syncAtRef.current = now;
          postGameSync({ score: raceScore(s) });
        }
        if (events.includes('finished')) {
          const pos = racePosition(s);
          const score = raceScore(s);
          setResult({ pos, time: s.player.finishTime, bestLap: s.player.bestLap, score });
          setPhase('finished');
          postGameSync({ score, over: true, won: pos === 1 });
          setBest((prev) => {
            const next = Math.max(prev, score);
            try { localStorage.setItem(BEST_KEY, String(next)); } catch { /* ignore */ }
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

  const hold = (key) => ({
    onPointerDown: (e) => { e.preventDefault(); keysRef.current[key] = true; },
    onPointerUp: () => { keysRef.current[key] = false; },
    onPointerLeave: () => { keysRef.current[key] = false; },
    onPointerCancel: () => { keysRef.current[key] = false; },
  });

  return (
    <div style={{
      position: 'relative', width: '100%', height: '100%', minHeight: 320,
      background: 'linear-gradient(180deg,#cdeef7,#9fd8dd)', color: TEAL, fontFamily: FREDOKA,
      overflow: 'hidden',
    }}>
      <canvas ref={canvasRef} width={W} height={H}
        style={{ width: '100%', height: '100%', display: 'block' }}
        aria-label="Monsoon Circuit game canvas" />
      <div style={{
        position: 'absolute', top: 12, left: 14, right: 14, display: 'flex',
        justifyContent: 'space-between', alignItems: 'flex-start',
        pointerEvents: 'none', fontFamily: FREDOKA,
      }}>
        <div style={{
          background: 'rgba(255,255,255,0.82)', border: '2px solid rgba(255,255,255,0.95)',
          borderRadius: 22, padding: '9px 18px 11px', color: TEAL,
          boxShadow: '0 10px 26px rgba(15,95,107,0.26), inset 0 1px 0 rgba(255,255,255,1)',
          backdropFilter: 'blur(7px)', WebkitBackdropFilter: 'blur(7px)',
        }}>
          <div style={{ fontSize: 11, letterSpacing: 2, fontWeight: 600, color: '#3a8a94' }}>
            LAP {hud.lap}/{RACE.laps} · POSITION
          </div>
          <div style={{ fontSize: 36, fontWeight: 700, lineHeight: 1.02 }}>
            P{hud.pos}<span style={{ fontSize: 16, color: '#6aa7ad' }}> / {RACE.aiCount + 1}</span>
          </div>
          <div style={{ fontSize: 13, fontWeight: 500, color: '#2b7f8c' }}>
            {fmtTime(hud.time)} · best lap {fmtTime(hud.bestLap)}
            {hud.offTrack && phase === 'racing' ? ' · ⚠ OFF TRACK' : ''}
          </div>
        </div>
        <div style={{
          textAlign: 'right', background: 'rgba(255,255,255,0.82)',
          border: '2px solid rgba(255,255,255,0.95)', borderRadius: 22,
          padding: '9px 18px 11px', color: TEAL,
          boxShadow: '0 10px 26px rgba(15,95,107,0.26), inset 0 1px 0 rgba(255,255,255,1)',
          backdropFilter: 'blur(7px)', WebkitBackdropFilter: 'blur(7px)',
        }}>
          <div style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.02 }}>{hud.speed}</div>
          <div style={{ fontSize: 11, letterSpacing: 2, fontWeight: 600, color: '#3a8a94' }}>KM/H</div>
          <div style={{ fontSize: 13, fontWeight: 500, color: '#2b7f8c' }}>Best score {best.toLocaleString()}</div>
        </div>
      </div>

      {phase === 'countdown' && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
          justifyContent: 'center', pointerEvents: 'none',
        }}>
          <div style={{
            fontSize: 118, fontWeight: 700, fontFamily: FREDOKA,
            color: count === 0 ? '#2fae8f' : TEAL,
            textShadow: '0 3px 0 rgba(255,255,255,0.95), 0 10px 34px rgba(15,95,107,0.45)',
          }}>
            {count === 0 ? 'GO!' : count}
          </div>
        </div>
      )}

      {(phase === 'ready' || phase === 'paused' || phase === 'finished') && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center',
          background: 'linear-gradient(180deg,rgba(220,245,250,0.42),rgba(159,216,221,0.55))', padding: 20,
        }}>
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12,
          background: 'rgba(255,255,255,0.88)', border: '2px solid rgba(255,255,255,1)',
          borderRadius: 32, padding: '26px 34px', maxWidth: 560,
          boxShadow: '0 22px 54px rgba(15,95,107,0.34), inset 0 1px 0 rgba(255,255,255,1)',
          backdropFilter: 'blur(9px)', WebkitBackdropFilter: 'blur(9px)',
        }}>
          <div style={{ fontSize: 38, fontWeight: 700, fontFamily: FREDOKA, color: TEAL, letterSpacing: 0.2 }}>
            {phase === 'ready' && '🌧️ Monsoon Circuit'}
            {phase === 'paused' && 'Paused'}
            {phase === 'finished' && result && (result.pos === 1 ? '🏆 You win the Monsoon Cup!' : `Finished P${result.pos}`)}
          </div>
          <p style={{ margin: 0, maxWidth: 480, color: '#2b6b74', fontSize: 15.5, fontWeight: 500, lineHeight: 1.5 }}>
            {phase === 'finished' && result
              ? `${currentUsername} · time ${fmtTime(result.time)} · best lap ${fmtTime(result.bestLap)} · score ${result.score.toLocaleString()}`
              : 'Three laps, five rivals, one very wet circuit. ↑ accelerate · ↓ brake/reverse · ← → steer. Grass and puddles are slow — keep it on the tarmac.'}
          </p>
          <button type="button" style={btn}
            onClick={() => (phase === 'paused' ? setPhase('racing') : start())}>
            {phase === 'ready' ? 'Start race' : phase === 'paused' ? 'Resume' : 'Race again'}
          </button>
        </div>
        </div>
      )}

      <div style={{
        position: 'absolute', bottom: 12, left: 12, right: 12, display: 'flex',
        justifyContent: 'space-between', pointerEvents: 'none',
      }}>
        <div style={{ display: 'flex', gap: 10, pointerEvents: 'auto' }}>
          <button type="button" style={pedal} aria-label="Steer left" {...hold('left')}>◀</button>
          <button type="button" style={pedal} aria-label="Steer right" {...hold('right')}>▶</button>
        </div>
        <div style={{ display: 'flex', gap: 10, pointerEvents: 'auto' }}>
          <button type="button" style={{ ...pedal, background: 'rgba(255,225,232,0.9)', color: '#b84a6e' }} aria-label="Brake" {...hold('down')}>BRAKE</button>
          <button type="button" style={{
              ...pedal, color: '#ffffff', textShadow: '0 1px 2px rgba(15,95,107,0.45)',
              background: 'linear-gradient(180deg,#8fe0b8,#35b58a)',
            }}
            aria-label="Accelerate" {...hold('up')}>GAS</button>
        </div>
      </div>
    </div>
  );
}
