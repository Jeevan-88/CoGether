import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  createRunnerState, stepRunner, runnerInput, runnerScore,
} from './gameLogic.js';
import { postGameSync, isTypingTarget } from './builtinGames.js';

/**
 * Lantern Dash — original CoPlay endless runner.
 * Sprint across pastel village rooftops at dusk: switch lanes, leap
 * crates, slide under festival banners, dodge stone lanterns, gather
 * floating paper lanterns. Speed ramps until your three hearts run out.
 * Course seed rotates hourly so room partners race the same course.
 */

const W = 960, H = 540;
const BEST_KEY = 'cogether_best_lantern-dash';
const hourlySeed = () => Math.floor(Date.now() / 3600000) * 2654435761 % 2147483647;
const FONT = "'Fredoka', 'Barlow', sans-serif";
const PLUM = '#5b2a4a';

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour. */
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function sparkle(ctx, x, y, r, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

/** Glowing ribbed paper lantern with halo, cap and tassel. r = half-height. */
function paperLantern(ctx, x, y, r, tint = '#ffd9a0', halo = 0.85) {
  if (halo > 0) {
    const glow = ctx.createRadialGradient(x, y, 1, x, y, r * 3.1);
    glow.addColorStop(0, `rgba(255,196,110,${0.55 * halo})`);
    glow.addColorStop(0.45, `rgba(255,170,120,${0.22 * halo})`);
    glow.addColorStop(1, 'rgba(255,170,120,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 3.1, 0, Math.PI * 2);
    ctx.fill();
  }
  const body = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.15, x, y, r * 1.25);
  body.addColorStop(0, '#fff8e2');
  body.addColorStop(0.5, tint);
  body.addColorStop(1, shade(tint, -0.22));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.82, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.82, r, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = 'rgba(190,120,70,0.35)';
  ctx.lineWidth = Math.max(0.7, r * 0.07);
  for (const f of [-0.55, -0.28, 0, 0.28, 0.55]) {
    ctx.beginPath();
    ctx.ellipse(x + f * r * 0.82, y, r * 0.30, r, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.34, y - r * 0.42, r * 0.26, r * 0.16, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#a85d72';
  rr(ctx, x - r * 0.34, y - r * 1.14, r * 0.68, r * 0.24, r * 0.1);
  ctx.fill();
  rr(ctx, x - r * 0.34, y + r * 0.92, r * 0.68, r * 0.22, r * 0.1);
  ctx.fill();
  // tassel
  ctx.strokeStyle = '#c24b74';
  ctx.lineWidth = Math.max(1, r * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + r * 1.14);
  ctx.lineTo(x, y + r * 1.38);
  ctx.stroke();
  ctx.fillStyle = '#e06a92';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.16, y + r * 1.38);
  ctx.lineTo(x + r * 0.16, y + r * 1.38);
  ctx.lineTo(x, y + r * 1.78);
  ctx.closePath();
  ctx.fill();
}

function project(lane, relZ) {
  const f = 1 / (1 + Math.max(0, relZ) * 0.045);
  return {
    x: W / 2 + (lane - 1) * W * 0.235 * f,
    y: H * 0.34 + (H * 0.94 - H * 0.34) * f,
    f,
  };
}

function drawScene(ctx, s, time, fx = []) {
  const horizon = H * 0.34;
  // ---- dusk sky: lavender-pink melting into peach (cover palette) ----
  const sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.25);
  sky.addColorStop(0, '#e9b7d4');
  sky.addColorStop(0.38, '#f7c3bd');
  sky.addColorStop(0.72, '#ffd3ab');
  sky.addColorStop(1, '#ffe7c4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // low sun glow, centre-left
  const sun = ctx.createRadialGradient(W * 0.42, horizon - 26, 8, W * 0.42, horizon - 26, 330);
  sun.addColorStop(0, 'rgba(255,248,220,0.95)');
  sun.addColorStop(0.25, 'rgba(255,214,160,0.55)');
  sun.addColorStop(1, 'rgba(255,200,150,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, horizon + 60);
  ctx.fillStyle = 'rgba(255,250,230,0.9)';
  ctx.beginPath();
  ctx.arc(W * 0.42, horizon - 26, 34, 0, Math.PI * 2);
  ctx.fill();
  // faint early stars + sparkles up high
  for (let i = 0; i < 34; i++) {
    const x = (i * 137.5) % W;
    const y = (i * 53.3) % (H * 0.20);
    const tw = 0.25 + 0.55 * Math.abs(Math.sin(time * 1.4 + i * 1.9));
    if (i % 6 === 0) sparkle(ctx, x, y, 5, '#fff3d6', tw);
    else {
      ctx.fillStyle = `rgba(255,244,224,${tw * 0.8})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // pink-cream clouds, slow parallax drift
  for (let i = 0; i < 5; i++) {
    const cx = (((i * 263 - s.distance * (1.2 + i * 0.5) + time * 3) % (W + 320)) + W + 320) % (W + 320) - 160;
    const cy = 34 + i * 30;
    const sc = 0.8 + (i % 3) * 0.35;
    ctx.fillStyle = 'rgba(232,160,190,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 9 * sc, 58 * sc, 15 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,226,0.92)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 58 * sc, 17 * sc, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 36 * sc, cy + 6 * sc, 36 * sc, 13 * sc, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 38 * sc, cy + 6 * sc, 38 * sc, 14 * sc, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 8 * sc, cy - 11 * sc, 32 * sc, 14 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // distant sky lanterns rising
  for (let i = 0; i < 7; i++) {
    const rise = (time * (6 + i * 1.7) + i * 53) % 210;
    const lx = (i * 149 + 70) % W + Math.sin(time * 0.7 + i * 2.2) * 12;
    const ly = horizon - 24 - rise;
    paperLantern(ctx, lx, ly, 6 + (i % 3) * 2.2, '#ffc98f', 0.75);
  }
  // birds
  ctx.strokeStyle = 'rgba(110,70,100,0.6)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const bx = ((i * 307 + time * 15) % (W + 90)) - 45;
    const by = 52 + i * 26 + Math.sin(time * 2 + i) * 4;
    const flap = Math.sin(time * 8 + i * 2) * 4;
    ctx.beginPath();
    ctx.moveTo(bx - 8, by + flap);
    ctx.quadraticCurveTo(bx - 2, by - 3, bx, by);
    ctx.quadraticCurveTo(bx + 2, by - 3, bx + 8, by + flap);
    ctx.stroke();
  }
  // layered lavender hills (parallax by distance)
  const hill = (base, amp, color, par, phase) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 4);
    for (let x = 0; x <= W; x += 32) {
      ctx.lineTo(x, base - amp * (0.6 + 0.4 * Math.sin(x * 0.009 + phase + s.distance * par))
        - amp * 0.35 * Math.sin(x * 0.023 + phase * 2 + s.distance * par * 1.7));
    }
    ctx.lineTo(W, horizon + 4);
    ctx.closePath();
    ctx.fill();
  };
  hill(horizon - 34, 44, 'rgba(196,170,216,0.65)', 0.004, 1.2);
  hill(horizon - 12, 34, 'rgba(168,144,205,0.75)', 0.010, 4.1);

  // ---- village houses scrolling past on both sides ----
  const houseCols = [
    { wall: '#fbe3c8', roof: '#8d84c4' }, { wall: '#f6d3d8', roof: '#7d74bd' },
    { wall: '#fdf0da', roof: '#9890cf' }, { wall: '#e8ddf2', roof: '#8478c2' },
  ];
  const drawHouse = (cx, baseY, u, seed) => {
    const w = 230 * u;
    const h = 150 * u;
    const c = houseCols[seed % houseCols.length];
    const wall = ctx.createLinearGradient(cx - w / 2, baseY - h, cx + w / 2, baseY);
    wall.addColorStop(0, shade(c.wall, 0.10));
    wall.addColorStop(1, shade(c.wall, -0.16));
    ctx.fillStyle = wall;
    rr(ctx, cx - w / 2, baseY - h, w, h, 6 * u + 1);
    ctx.fill();
    // lit windows
    for (let i = 0; i < 3; i++) {
      const wx = cx - w * 0.32 + i * w * 0.32;
      const wy = baseY - h * (i % 2 ? 0.42 : 0.62);
      const wg = ctx.createRadialGradient(wx, wy, 1, wx, wy, 26 * u + 2);
      wg.addColorStop(0, 'rgba(255,205,120,0.75)');
      wg.addColorStop(1, 'rgba(255,205,120,0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(wx, wy, 26 * u + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffdf9e';
      rr(ctx, wx - 11 * u, wy - 14 * u, 22 * u, 28 * u, 4 * u + 1);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,85,90,0.8)';
      ctx.lineWidth = Math.max(1, 2.4 * u);
      ctx.strokeRect(wx - 11 * u, wy - 14 * u, 22 * u, 28 * u);
      ctx.beginPath();
      ctx.moveTo(wx, wy - 14 * u);
      ctx.lineTo(wx, wy + 14 * u);
      ctx.stroke();
    }
    // curved tiled roof with ridge + tile rows
    const roofY = baseY - h;
    const rg = ctx.createLinearGradient(0, roofY - 52 * u, 0, roofY + 8 * u);
    rg.addColorStop(0, shade(c.roof, 0.28));
    rg.addColorStop(1, shade(c.roof, -0.18));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.62, roofY + 10 * u);
    ctx.quadraticCurveTo(cx - w * 0.30, roofY - 34 * u, cx, roofY - 44 * u);
    ctx.quadraticCurveTo(cx + w * 0.30, roofY - 34 * u, cx + w * 0.62, roofY + 10 * u);
    ctx.quadraticCurveTo(cx, roofY - 6 * u, cx - w * 0.62, roofY + 10 * u);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(70,58,130,0.35)';
    ctx.lineWidth = Math.max(1, 2.2 * u);
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.62, roofY + 10 * u - i * 13 * u);
      ctx.quadraticCurveTo(cx, roofY - 6 * u - i * 13 * u, cx + w * 0.62, roofY + 10 * u - i * 13 * u);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(240,236,255,0.85)';
    ctx.lineWidth = Math.max(1.2, 4 * u);
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.34, roofY - 40 * u);
    ctx.quadraticCurveTo(cx, roofY - 47 * u, cx + w * 0.34, roofY - 40 * u);
    ctx.stroke();
    // hanging lantern under the eave
    paperLantern(ctx, cx + w * 0.44, roofY + 30 * u, 13 * u + 1.5, '#ffc98f', 0.8);
  };
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const z = (((i * 15 - (s.distance % 15)) + 120) % 120) + 3;
      const p = project(side < 0 ? -2.15 : 4.15, z);
      if (p.f < 0.05) continue;
      drawHouse(p.x, p.y + 26 * p.f, p.f, i + (side > 0 ? 2 : 0));
    }
  }
  // cherry-blossom trees dotted between houses
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const z = (((i * 31 + 12 - (s.distance % 31)) + 124) % 124) + 4;
      const p = project(side < 0 ? -1.55 : 3.55, z);
      const u = p.f;
      if (u < 0.06) continue;
      ctx.strokeStyle = '#7a5248';
      ctx.lineWidth = Math.max(1.4, 9 * u);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 14 * u);
      ctx.quadraticCurveTo(p.x + 8 * u, p.y - 60 * u, p.x - 4 * u, p.y - 104 * u);
      ctx.stroke();
      for (const [ox, oy, r] of [[0, -128, 44], [-36, -104, 30], [34, -106, 32], [0, -96, 28]]) {
        const g = ctx.createRadialGradient(
          p.x + (ox - r * 0.3) * u, p.y + (oy - r * 0.35) * u, 2,
          p.x + ox * u, p.y + oy * u, r * u,
        );
        g.addColorStop(0, '#fbd3e0');
        g.addColorStop(0.65, '#f4a9c4');
        g.addColorStop(1, '#e583aa');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x + ox * u, p.y + oy * u, r * u, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ---- rooftop track: lavender tiles rushing toward the camera ----
  const nearL = project(-0.62, 0);
  const nearR = project(2.62, 0);
  const farL = project(-0.62, 130);
  const farR = project(2.62, 130);
  // foreground side rooftops below the eaves
  for (const side of [-1, 1]) {
    const edge = side < 0 ? nearL : nearR;
    const far = side < 0 ? farL : farR;
    const g = ctx.createLinearGradient(0, horizon, 0, H);
    g.addColorStop(0, '#8d84c4');
    g.addColorStop(1, '#655ca6');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(side < 0 ? 0 : W, H);
    ctx.lineTo(edge.x, H);
    ctx.lineTo(far.x, far.y);
    ctx.lineTo(side < 0 ? 0 : W, horizon + 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,50,120,0.30)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const z = (((i * 13 - (s.distance % 13)) + 117) % 117) + 2;
      const a = project(side < 0 ? -0.62 : 2.62, z);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(side < 0 ? 0 : W, a.y + (H - a.y) * 0.30);
      ctx.stroke();
    }
  }
  const deck = ctx.createLinearGradient(0, horizon, 0, H);
  deck.addColorStop(0, '#b3aad9');
  deck.addColorStop(0.45, '#978ecb');
  deck.addColorStop(1, '#7a70b8');
  ctx.fillStyle = deck;
  ctx.beginPath();
  ctx.moveTo(nearL.x, H);
  ctx.lineTo(nearR.x, H);
  ctx.lineTo(farR.x, farR.y);
  ctx.lineTo(farL.x, farL.y);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  // warm sunset sheen down the middle
  const sheen = ctx.createLinearGradient(W / 2 - 190, 0, W / 2 + 190, 0);
  sheen.addColorStop(0, 'rgba(255,200,150,0)');
  sheen.addColorStop(0.5, 'rgba(255,214,170,0.30)');
  sheen.addColorStop(1, 'rgba(255,200,150,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, horizon, W, H - horizon);
  // tile rows rushing past, scalloped
  for (let i = 0; i < 20; i++) {
    const z = (((i * 6 - (s.distance % 6)) + 120) % 120) + 0.4;
    const a = project(-0.62, z);
    const b = project(2.62, z);
    ctx.strokeStyle = `rgba(66,56,130,${0.16 + a.f * 0.30})`;
    ctx.lineWidth = 1 + a.f * 3.4;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = `rgba(240,236,255,${0.10 + a.f * 0.22})`;
    ctx.lineWidth = 1 + a.f * 2;
    ctx.beginPath();
    const cols = 9;
    for (let c = 0; c < cols; c++) {
      const x1 = a.x + ((b.x - a.x) * c) / cols;
      const x2 = a.x + ((b.x - a.x) * (c + 1)) / cols;
      ctx.moveTo(x1, a.y + 3 * a.f);
      ctx.quadraticCurveTo((x1 + x2) / 2, a.y + 9 * a.f, x2, a.y + 3 * a.f);
    }
    ctx.stroke();
  }
  // longitudinal tile seams
  ctx.strokeStyle = 'rgba(66,56,130,0.20)';
  ctx.lineWidth = 2;
  for (const lane of [-0.25, 0.25, 0.75, 1.25, 1.75, 2.25]) {
    const a = project(lane, 0);
    const b = project(lane, 130);
    ctx.beginPath();
    ctx.moveTo(a.x, H);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
  // glowing lane guides + eave edges
  for (const laneEdge of [0.5, 1.5]) {
    const a = project(laneEdge, 0);
    const b = project(laneEdge, 130);
    ctx.strokeStyle = 'rgba(255,240,210,0.75)';
    ctx.lineWidth = 3.4;
    ctx.setLineDash([16, 14]);
    ctx.lineDashOffset = s.distance * 14;
    ctx.beginPath();
    ctx.moveTo(a.x, H);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const laneEdge of [-0.62, 2.62]) {
    const a = project(laneEdge, 0);
    const b = project(laneEdge, 130);
    ctx.strokeStyle = 'rgba(255,214,160,0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(a.x, H);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90,70,160,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x + (laneEdge < 1 ? 5 : -5), H);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  // string lights along both eaves: sagging wires with warm bulbs
  for (const lane of [-0.78, 2.78]) {
    let prev = null;
    for (let i = 0; i < 13; i++) {
      const z = (((i * 10 - (s.distance % 10)) + 130) % 130) + 1;
      const p = project(lane, z);
      const y = p.y - 64 * p.f;
      if (prev && prev.z < z) { // wire to the farther post
        ctx.strokeStyle = 'rgba(90,60,80,0.55)';
        ctx.lineWidth = Math.max(0.8, 2 * p.f);
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.quadraticCurveTo((prev.x + p.x) / 2, Math.max(prev.y, y) + 16 * p.f, p.x, y);
        ctx.stroke();
        for (let bIdx = 1; bIdx < 4; bIdx++) {
          const f = bIdx / 4;
          const bx = prev.x + (p.x - prev.x) * f;
          const by = prev.y + (y - prev.y) * f + Math.sin(f * Math.PI) * 15 * p.f;
          const br = (4.6 - f * 1.4) * Math.max(p.f, prev.f) + 1;
          const bg = ctx.createRadialGradient(bx, by, 0.5, bx, by, br * 3);
          bg.addColorStop(0, 'rgba(255,220,150,0.85)');
          bg.addColorStop(1, 'rgba(255,190,120,0)');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(bx, by, br * 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffe3ae';
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // post + paper lantern
      ctx.strokeStyle = '#6e4a52';
      ctx.lineWidth = Math.max(1, 5 * p.f);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 4);
      ctx.lineTo(p.x, y);
      ctx.stroke();
      paperLantern(ctx, p.x, y + 15 * p.f, 13 * p.f + 1.6, i % 2 ? '#ffc4b8' : '#ffd9a0', 0.85);
      prev = { x: p.x, y, z };
    }
  }

  // ---- pickups + obstacles, far to near, soft shadows ----
  const softShadow = (x, y, rx, ry, alpha = 0.30) => {
    const g = ctx.createRadialGradient(x, y, 1, x, y, rx);
    g.addColorStop(0, `rgba(58,44,110,${alpha})`);
    g.addColorStop(1, 'rgba(58,44,110,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const drawables = [
    ...s.pickups.map((p) => ({ kind: 'lantern', lane: p.lane, z: p.z })),
    ...s.obstacles.map((o) => ({ kind: o.type, lane: o.lane, z: o.z })),
  ].sort((a, b) => b.z - a.z);
  for (const d of drawables) {
    const relZ = d.z - s.distance;
    if (relZ < -1.5 || relZ > 115) continue;
    const p = project(d.lane, relZ);
    const u = p.f;
    if (d.kind === 'lantern') {
      const bob = Math.sin(time * 3.4 + d.z) * 6 * u;
      const cy = p.y - 56 * u + bob;
      softShadow(p.x, p.y + 4, 30 * u + 3, 7 * u + 1.5, 0.20);
      paperLantern(ctx, p.x, cy, 19 * u + 2, '#ffe0ae', 1);
      for (let i = 0; i < 3; i++) {
        const a = time * 2.6 + d.z + (i * Math.PI * 2) / 3;
        sparkle(ctx, p.x + Math.cos(a) * (26 * u + 3), cy + Math.sin(a) * (20 * u + 2),
          4.4 * u + 1.4, '#fff0c0', 0.85);
      }
    } else if (d.kind === 'low') {
      // pastel wooden crate stack — jump it
      const w = 122 * u;
      const h = 64 * u;
      softShadow(p.x, p.y + 5, w * 0.62, 11 * u + 2);
      const wood = ctx.createLinearGradient(p.x - w / 2, p.y - h, p.x + w / 2, p.y);
      wood.addColorStop(0, '#e0aa72');
      wood.addColorStop(0.55, '#c98a52');
      wood.addColorStop(1, '#a9713f');
      ctx.fillStyle = wood;
      rr(ctx, p.x - w / 2, p.y - h, w, h, 7 * u + 1);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,240,215,0.5)'; // lit top
      rr(ctx, p.x - w / 2, p.y - h, w, h * 0.20, 7 * u + 1);
      ctx.fill();
      ctx.strokeStyle = 'rgba(110,68,35,0.75)';
      ctx.lineWidth = Math.max(1, 4.4 * u);
      rr(ctx, p.x - w / 2, p.y - h, w, h, 7 * u + 1);
      ctx.stroke();
      ctx.lineWidth = Math.max(1, 3.4 * u);
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, p.y - h * 0.52);
      ctx.lineTo(p.x + w / 2, p.y - h * 0.52);
      ctx.moveTo(p.x - w / 2 + 4 * u, p.y - h + 4 * u);
      ctx.lineTo(p.x + w / 2 - 4 * u, p.y - 4 * u);
      ctx.moveTo(p.x + w / 2 - 4 * u, p.y - h + 4 * u);
      ctx.lineTo(p.x - w / 2 + 4 * u, p.y - 4 * u);
      ctx.stroke();
      // blossom sprig tucked on top
      ctx.fillStyle = '#f4a9c4';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(p.x - w * 0.3 + i * 9 * u, p.y - h - 3 * u - (i % 2) * 5 * u, 4.6 * u + 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (d.kind === 'high') {
      // festival banner arch — slide under
      const w = 156 * u;
      const top = p.y - 154 * u;
      const barH = 66 * u;
      softShadow(p.x, p.y + 5, w * 0.6, 11 * u + 2, 0.24);
      for (const px of [p.x - w / 2, p.x + w / 2 - 11 * u]) {
        const post = ctx.createLinearGradient(px, 0, px + 11 * u, 0);
        post.addColorStop(0, '#8a5a68');
        post.addColorStop(1, '#5f3a4c');
        ctx.fillStyle = post;
        rr(ctx, px, top - 6 * u, 11 * u + 1, 160 * u, 4 * u + 1);
        ctx.fill();
        ctx.fillStyle = '#f6c453';
        ctx.beginPath();
        ctx.arc(px + 5.5 * u, top - 10 * u, 6 * u + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      const cloth = ctx.createLinearGradient(0, top, 0, top + barH);
      cloth.addColorStop(0, '#f78fb0');
      cloth.addColorStop(1, '#e2608c');
      ctx.fillStyle = cloth;
      rr(ctx, p.x - w / 2, top, w, barH, 8 * u + 1);
      ctx.fill();
      ctx.save();
      rr(ctx, p.x - w / 2, top, w, barH, 8 * u + 1);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(p.x - w / 2, top, w, barH * 0.24);
      ctx.fillStyle = 'rgba(255,248,232,0.9)';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(p.x - w / 2 + (i + 0.5) * (w / 6), top + barH * 0.80, 5.5 * u + 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      // scalloped hem
      ctx.fillStyle = '#e2608c';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(p.x - w / 2 + (i + 0.5) * (w / 6), top + barH, w / 12, 0, Math.PI);
        ctx.fill();
      }
      ctx.fillStyle = '#fff8e8';
      ctx.font = `700 ${Math.max(8, 31 * u)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('SLIDE', p.x, top + barH * 0.62);
      paperLantern(ctx, p.x - w / 2 + 4 * u, top + barH + 24 * u, 11 * u + 1.4, '#ffd9a0', 0.8);
      paperLantern(ctx, p.x + w / 2 - 4 * u, top + barH + 24 * u, 11 * u + 1.4, '#ffc4b8', 0.8);
    } else {
      // stone lantern pillar — must dodge
      const w = 94 * u;
      const h = 172 * u;
      softShadow(p.x, p.y + 5, w * 0.66, 12 * u + 2);
      const stone = ctx.createLinearGradient(p.x - w / 2, 0, p.x + w / 2, 0);
      stone.addColorStop(0, '#b9b3d6');
      stone.addColorStop(0.5, '#9890c2');
      stone.addColorStop(1, '#756ba6');
      ctx.fillStyle = stone;
      rr(ctx, p.x - w * 0.30, p.y - h * 0.62, w * 0.60, h * 0.62, 6 * u + 1); // shaft
      ctx.fill();
      rr(ctx, p.x - w * 0.44, p.y - 16 * u, w * 0.88, 18 * u, 5 * u + 1); // base
      ctx.fill();
      rr(ctx, p.x - w * 0.42, p.y - h * 0.88, w * 0.84, h * 0.27, 7 * u + 1); // fire box
      ctx.fill();
      // glowing window
      const wg = ctx.createRadialGradient(p.x, p.y - h * 0.745, 1, p.x, p.y - h * 0.745, 34 * u + 3);
      wg.addColorStop(0, 'rgba(255,214,140,0.95)');
      wg.addColorStop(1, 'rgba(255,190,120,0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(p.x, p.y - h * 0.745, 34 * u + 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe3ae';
      rr(ctx, p.x - 15 * u, p.y - h * 0.745 - 17 * u, 30 * u, 34 * u, 8 * u + 1);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,70,130,0.8)';
      ctx.lineWidth = Math.max(1, 3 * u);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - h * 0.745 - 17 * u);
      ctx.lineTo(p.x, p.y - h * 0.745 + 17 * u);
      ctx.moveTo(p.x - 15 * u, p.y - h * 0.745);
      ctx.lineTo(p.x + 15 * u, p.y - h * 0.745);
      ctx.stroke();
      // curved cap roof + jewel
      const cap = ctx.createLinearGradient(0, p.y - h, 0, p.y - h * 0.86);
      cap.addColorStop(0, '#a79fd2');
      cap.addColorStop(1, '#7d74bd');
      ctx.fillStyle = cap;
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.62, p.y - h * 0.86);
      ctx.quadraticCurveTo(p.x, p.y - h * 1.04, p.x + w * 0.62, p.y - h * 0.86);
      ctx.quadraticCurveTo(p.x, p.y - h * 0.80, p.x - w * 0.62, p.y - h * 0.86);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f6c453';
      ctx.beginPath();
      ctx.arc(p.x, p.y - h * 0.99, 7 * u + 1, 0, Math.PI * 2);
      ctx.fill();
      // moss + blossom at the base
      ctx.fillStyle = 'rgba(120,180,120,0.75)';
      ctx.beginPath();
      ctx.ellipse(p.x - w * 0.3, p.y - 8 * u, 14 * u, 6 * u, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x + w * 0.32, p.y - 6 * u, 11 * u, 5 * u, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- runner: cream hoodie, lavender pants, pink backpack, hand lantern ----
  const pp = project(s.lanePos, 0);
  const groundY = H * 0.94;
  const jumpPx = s.y * 74;
  const sliding = s.sliding > 0 && s.y === 0;
  const bob = s.y === 0 && !sliding ? Math.abs(Math.sin(time * 11)) * 7 : 0;
  const blink = s.invulnerable > 0 && Math.floor(time * 14) % 2 === 0;
  softShadow(pp.x, groundY + 9, 46 - s.y * 10, 11 - s.y * 2.4, 0.34);
  // petal + sparkle trail streaming behind her
  for (let i = 0; i < 8; i++) {
    const f = i / 8;
    const tx = pp.x - 26 - f * 74 + Math.sin(time * 6 + i * 1.8) * 6;
    const ty = groundY - jumpPx - 34 - f * 26 + Math.cos(time * 5 + i * 2.3) * 9;
    if (i % 2) sparkle(ctx, tx, ty, 5 - f * 2.6, '#ffd9a0', 0.75 - f * 0.5);
    else {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(time * 3 + i);
      ctx.fillStyle = `rgba(244,169,196,${0.8 - f * 0.55})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 6 - f * 2.4, 3.4 - f * 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  if (!blink) {
    const baseY = groundY - jumpPx - bob;
    ctx.save();
    ctx.translate(pp.x, baseY);
    if (sliding) ctx.rotate(-0.48);
    const run = Math.sin(time * 13);
    const limb = (x1, y1, x2, y2, width, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    const shoe = (fx, fy) => {
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.ellipse(fx + 4, fy - 3, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4a9c4';
      rr(ctx, fx - 6, fy - 1.6, 20, 3, 1.5);
      ctx.fill();
    };
    // legs: lavender pants, back leg shaded
    const legSwing = run * (s.y > 0 ? 12 : 21);
    const liftA = s.y > 0 ? -8 : Math.max(0, Math.cos(time * 13)) * 9;
    const liftB = s.y > 0 ? 4 : Math.max(0, -Math.cos(time * 13)) * 9;
    if (sliding) {
      limb(0, -26, 40, -9, 13, '#9b8fe0');
      limb(0, -26, 31, -21, 13, '#8779d4');
      shoe(40, -6);
      shoe(31, -18);
    } else {
      limb(0, -47, -legSwing * 0.55, -25, 14, '#8779d4');
      limb(-legSwing * 0.55, -25, -legSwing, -5 - liftB, 12, '#8779d4');
      shoe(-legSwing, -2 - liftB);
      limb(0, -47, legSwing * 0.55 + 3, -25, 14, '#a79bf0');
      limb(legSwing * 0.55 + 3, -25, legSwing, -5 - liftA, 12, '#a79bf0');
      shoe(legSwing, -2 - liftA);
    }
    // pink backpack with bunny patch (behind torso)
    const bpGrad = ctx.createLinearGradient(-30, -92, -6, -44);
    bpGrad.addColorStop(0, '#f7b8cb');
    bpGrad.addColorStop(1, '#e583aa');
    ctx.fillStyle = bpGrad;
    rr(ctx, -31, -94, 27, 46, 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    rr(ctx, -27, -90, 19, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#fff8e8'; // bunny face
    ctx.beginPath();
    ctx.ellipse(-17.5, -62, 7, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(-21, -72, 2.6, 6, -0.25, 0, Math.PI * 2);
    ctx.ellipse(-14, -72, 2.6, 6, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PLUM;
    ctx.beginPath();
    ctx.arc(-19.5, -63, 1.1, 0, Math.PI * 2);
    ctx.arc(-15.5, -63, 1.1, 0, Math.PI * 2);
    ctx.fill();
    // cream hoodie torso
    const torso = ctx.createLinearGradient(-14, -96, 16, -42);
    torso.addColorStop(0, '#fff6e4');
    torso.addColorStop(0.6, '#ffe9c9');
    torso.addColorStop(1, '#f2cf9e');
    ctx.fillStyle = torso;
    rr(ctx, -15, sliding ? -82 : -96, 31, sliding ? 52 : 54, 14);
    ctx.fill();
    ctx.fillStyle = 'rgba(210,150,95,0.30)'; // pocket + hem shade
    rr(ctx, -4, -58, 17, 12, 5);
    ctx.fill();
    ctx.fillRect(-15, -48, 31, 4);
    ctx.strokeStyle = '#e583aa'; // backpack strap
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-8, -92);
    ctx.quadraticCurveTo(8, -78, 6, -58);
    ctx.stroke();
    // back arm swinging
    const backHand = { x: -24 - run * 7, y: -56 - run * 6 };
    limb(-4, -84, backHand.x, backHand.y, 10.5, '#f7dcb2');
    ctx.fillStyle = '#e8b48c';
    ctx.beginPath();
    ctx.arc(backHand.x, backHand.y, 5.4, 0, Math.PI * 2);
    ctx.fill();
    // front arm holding the lantern string
    const handX = 31;
    const handY = -68 + Math.sin(time * 13) * 5;
    limb(6, -84, handX, handY, 10.5, '#ffe9c9');
    ctx.fillStyle = '#f0c096';
    ctx.beginPath();
    ctx.arc(handX, handY, 5.6, 0, Math.PI * 2);
    ctx.fill();
    // peach scarf fluttering behind
    ctx.fillStyle = '#f6a58c';
    ctx.beginPath();
    ctx.moveTo(-6, -92);
    ctx.quadraticCurveTo(-30 - run * 5, -88 + Math.sin(time * 9) * 4, -42 - run * 6, -76 + Math.sin(time * 9 + 1) * 5);
    ctx.quadraticCurveTo(-26, -76, -8, -80);
    ctx.closePath();
    ctx.fill();
    // head: shaded, bun, fringe, rosy cheek
    const headX = sliding ? -6 : 7;
    const headY = sliding ? -96 : -112;
    const skin = ctx.createRadialGradient(headX - 5, headY - 6, 3, headX, headY, 19);
    skin.addColorStop(0, '#f7cfa8');
    skin.addColorStop(1, '#eab086');
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(headX, headY, 16.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a3226'; // hair cap + bun
    ctx.beginPath();
    ctx.arc(headX, headY - 2.5, 16.8, Math.PI * 0.98, Math.PI * 2.04);
    ctx.quadraticCurveTo(headX + 15, headY - 8, headX + 8, headY - 10.5);
    ctx.quadraticCurveTo(headX + 10, headY - 5.5, headX + 2, headY - 9);
    ctx.quadraticCurveTo(headX - 6, headY - 12, headX - 11, headY - 7);
    ctx.quadraticCurveTo(headX - 16, headY - 6, headX - 16.8, headY - 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(headX - 9, headY - 17, 8.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,230,205,0.30)';
    ctx.beginPath();
    ctx.ellipse(headX - 11, headY - 20, 5, 2.6, -0.5, 0, Math.PI * 2);
    ctx.ellipse(headX - 6, headY - 13.5, 7, 2.8, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef8fb4'; // hair tie
    ctx.beginPath();
    ctx.arc(headX - 3.5, headY - 13.5, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2630'; // eye + brow + smile + cheek
    ctx.beginPath();
    ctx.ellipse(headX + 8.5, headY + 0.5, 2.2, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(headX + 9.2, headY - 0.6, 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5a3a2c';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(headX + 5, headY - 5);
    ctx.quadraticCurveTo(headX + 8.5, headY - 6.6, headX + 12, headY - 4.8);
    ctx.stroke();
    ctx.strokeStyle = '#a85d4a';
    ctx.beginPath();
    ctx.arc(headX + 6.5, headY + 5, 5.2, 0.12 * Math.PI, 0.72 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,140,140,0.55)';
    ctx.beginPath();
    ctx.ellipse(headX + 12, headY + 6, 4.2, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // hand lantern on its string, swinging gently
    const sway = Math.sin(time * 4.6) * 4;
    const lx = handX + 9 + sway;
    const ly = handY + 30;
    ctx.strokeStyle = 'rgba(110,70,80,0.8)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.quadraticCurveTo(handX + 6, handY + 14, lx, ly - 17);
    ctx.stroke();
    paperLantern(ctx, lx, ly, 15.5, '#ffe0ae', 1);
    ctx.restore();
  }

  // ---- collect bursts / hit puffs / landing dust (visual-only fx) ----
  for (const f of fx) {
    const fade = Math.max(0, 1 - f.life / f.maxLife);
    if (f.kind === 'spark') {
      sparkle(ctx, f.x, f.y, f.size * (0.5 + fade * 0.8), f.color, fade);
    } else if (f.kind === 'petal') {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.globalAlpha = fade;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, f.size, f.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const r = f.size * (1.6 - fade);
      const g = ctx.createRadialGradient(f.x, f.y, 0.5, f.x, f.y, r * 1.9);
      g.addColorStop(0, f.color);
      g.addColorStop(1, 'rgba(255,240,220,0)');
      ctx.globalAlpha = fade * 0.8;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r * 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  // ambient fireflies + falling petals in the foreground
  for (let i = 0; i < 20; i++) {
    const mx = (((i * 197 - s.distance * 9 + Math.sin(time * 0.8 + i * 2.1) * 26) % (W + 40)) + W + 40) % (W + 40) - 20;
    const my = horizon + 26 + ((i * 83) % 300) + Math.sin(time * 1.7 + i * 1.6) * 11;
    const tw = 0.3 + 0.7 * Math.abs(Math.sin(time * 2.2 + i * 2.4));
    const g = ctx.createRadialGradient(mx, my, 0.5, mx, my, 11);
    g.addColorStop(0, `rgba(255,226,150,${0.75 * tw})`);
    g.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(mx, my, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,244,200,${tw})`;
    ctx.beginPath();
    ctx.arc(mx, my, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 9; i++) {
    const fall = (time * (13 + i * 2.6) + i * 71) % (H + 30);
    const lx = (((i * 173 + Math.sin(time * 1.2 + i * 2.3) * 30 - s.distance * 5) % W) + W) % W;
    ctx.save();
    ctx.translate(lx, fall - 15);
    ctx.rotate(time * (1.1 + i * 0.18) + i);
    ctx.fillStyle = 'rgba(248,183,205,0.8)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 6, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // cherry branches framing the top corners
  const branch = (x0, dir, phase) => {
    ctx.strokeStyle = '#7a5248';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, -6);
    ctx.quadraticCurveTo(x0 + dir * 86, 22 + Math.sin(time * 1.1 + phase) * 3, x0 + dir * 168, 8);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x0 + dir * 70, 16);
    ctx.quadraticCurveTo(x0 + dir * 104, 40, x0 + dir * 140, 44);
    ctx.stroke();
    for (let i = 0; i < 15; i++) {
      const f = i / 14;
      const bx = x0 + dir * (14 + f * 156) + Math.sin(i * 2.7 + phase) * 9;
      const by = 2 + Math.sin(f * Math.PI) * 30 + ((i * 29) % 22);
      const g = ctx.createRadialGradient(bx - 3, by - 3, 1, bx, by, 13);
      g.addColorStop(0, '#fde0ea');
      g.addColorStop(1, '#f0a0be');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, 8 + (i % 3) * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  branch(-8, 1, 0);
  branch(W + 8, -1, 2.4);
  // soft dusk vignette
  const vig = ctx.createRadialGradient(W / 2, H * 0.42, H * 0.44, W / 2, H * 0.52, W * 0.74);
  vig.addColorStop(0, 'rgba(255,190,160,0)');
  vig.addColorStop(1, 'rgba(110,55,95,0.20)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

const btn = {
  border: '2px solid rgba(168,93,114,0.55)',
  background: 'linear-gradient(180deg,#fff8e8,#ffe3c4)',
  color: PLUM, borderRadius: 999, padding: '10px 24px', fontWeight: 600,
  fontSize: 16, cursor: 'pointer', fontFamily: FONT,
  boxShadow: '0 3px 0 rgba(168,93,114,0.45)',
};
const touchBtn = {
  ...btn, width: 58, height: 58, padding: 0, fontSize: 22, borderRadius: 18,
  background: 'rgba(255,248,232,0.82)', backdropFilter: 'blur(3px)',
  touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
};
const hudPill = {
  background: 'rgba(255,248,232,0.82)', border: '2px solid rgba(214,150,140,0.5)',
  borderRadius: 18, padding: '7px 16px 9px', color: PLUM,
  boxShadow: '0 3px 0 rgba(168,93,114,0.30)', backdropFilter: 'blur(3px)',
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
  const fxRef = useRef([]);
  const shakeRef = useRef(0);
  const touchRef = useRef(null);

  const setPhase = (p) => { phaseRef.current = p; setPhaseState(p); };

  const start = useCallback(() => {
    stateRef.current = createRunnerState(hourlySeed());
    fxRef.current = [];
    shakeRef.current = 0;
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
        // visual-only juice fed by the existing gameplay events
        const px = project(s.lanePos, 0).x;
        const py = H * 0.94 - s.y * 74;
        if (events.includes('lantern')) {
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            fxRef.current.push({
              kind: i % 3 === 0 ? 'petal' : 'spark',
              x: px + 30, y: py - 62, vx: Math.cos(a) * (46 + (i % 4) * 22),
              vy: Math.sin(a) * 52 - 34, size: 5 + (i % 3) * 2.4,
              color: i % 3 === 0 ? '#f4a9c4' : '#ffd98a',
              life: 0, maxLife: 0.65, rot: a,
            });
          }
          fxRef.current.push({
            kind: 'glow', x: px + 30, y: py - 62, vx: 0, vy: -16,
            size: 26, color: 'rgba(255,214,140,0.9)', life: 0, maxLife: 0.45, rot: 0,
          });
        }
        if (events.includes('hit')) {
          shakeRef.current = 1;
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            fxRef.current.push({
              kind: 'puff', x: px, y: py - 56, vx: Math.cos(a) * 58,
              vy: Math.sin(a) * 44 - 20, size: 11 + (i % 3) * 4,
              color: 'rgba(244,169,196,0.85)', life: 0, maxLife: 0.55, rot: 0,
            });
          }
        }
        if (events.includes('land')) {
          for (let i = 0; i < 8; i++) {
            fxRef.current.push({
              kind: 'puff', x: px + (i - 3.5) * 9, y: py + 4,
              vx: (i - 3.5) * 17, vy: -13 - (i % 3) * 7,
              size: 8 + (i % 3) * 3, color: 'rgba(240,226,255,0.8)',
              life: 0, maxLife: 0.5, rot: 0,
            });
          }
        }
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
      // advance visual particles + decay shake (no gameplay effect)
      fxRef.current = fxRef.current.filter((f) => {
        f.life += dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.vy += (f.kind === 'petal' ? 66 : f.kind === 'spark' ? 96 : -24) * dt;
        f.rot += dt * 4;
        return f.life < f.maxLife;
      });
      shakeRef.current = Math.max(0, shakeRef.current - dt * 2.6);
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        const sh = shakeRef.current;
        ctx.setTransform(2, 0, 0, 2,
          sh > 0 ? (Math.random() - 0.5) * sh * 17 : 0,
          sh > 0 ? (Math.random() - 0.5) * sh * 13 : 0);
        drawScene(ctx, s, now / 1000, fxRef.current);
      }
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
      background: 'linear-gradient(180deg,#f7c3bd,#ffd3ab)', color: PLUM, fontFamily: FONT,
      overflow: 'hidden',
    }}>
      <canvas
        ref={canvasRef} width={W * 2} height={H * 2}
        style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }}
        onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
        aria-label="Lantern Dash game canvas"
      />
      <div style={{
        position: 'absolute', top: 10, left: 14, right: 14, display: 'flex',
        justifyContent: 'space-between', alignItems: 'flex-start',
        pointerEvents: 'none',
      }}>
        <div style={hudPill}>
          <div style={{ fontSize: 11, letterSpacing: 2.5, fontWeight: 600, color: '#a85d72' }}>SCORE</div>
          <div style={{ fontSize: 31, fontWeight: 700, lineHeight: 1.05 }}>{hud.score.toLocaleString()}</div>
          <div style={{ fontSize: 12.5, fontWeight: 500 }}>Best {best.toLocaleString()} · {hud.speed} km/h</div>
        </div>
        <div style={{ ...hudPill, textAlign: 'right', fontSize: 18 }}>
          <div aria-label={`${hud.hearts} hearts left`}>
            {'❤️'.repeat(Math.max(0, hud.hearts))}{'🖤'.repeat(Math.max(0, 3 - hud.hearts))}
          </div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>🏮 × {hud.lanterns}</div>
        </div>
      </div>

      {phase !== 'playing' && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center',
          background: 'radial-gradient(circle at 50% 42%, rgba(255,248,232,0.14), rgba(247,195,189,0.58))', padding: 20,
        }}>
          <div style={{ fontSize: 42, fontWeight: 700, letterSpacing: 0.4, color: PLUM, textShadow: '0 2px 0 rgba(255,255,255,0.85), 0 8px 26px rgba(255,227,196,0.9)' }}>
            {phase === 'ready' ? '🏮 Lantern Dash' : phase === 'paused' ? 'Paused' : 'The lanterns go out…'}
          </div>
          <p style={{
            margin: 0, maxWidth: 480, fontSize: 15.5, fontWeight: 500, lineHeight: 1.55,
            background: 'rgba(255,248,232,0.85)', border: '2px solid rgba(214,150,140,0.5)',
            borderRadius: 18, padding: '12px 18px',
          }}>
            {phase === 'over'
              ? `Final score ${hud.score.toLocaleString()} · ${hud.lanterns} lanterns gathered.`
              : 'Leap the crates, slide under the banners, dodge the stone pillars. ← → switch lanes · ↑ / Space jump · ↓ slide · swipe on touch. Everyone in the room races the same hourly course.'}
          </p>
          <button type="button" style={{
            ...btn, background: 'linear-gradient(180deg,#8a4a72,#6e3358)', color: '#fff3e0',
            border: '2px solid rgba(90,42,74,0.65)', boxShadow: '0 4px 0 rgba(90,42,74,0.55)',
            fontSize: 18, padding: '12px 32px',
          }}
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
