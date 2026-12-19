import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createMetroState, stepMetro, metroInput, metroScore, hourlySeed, METRO,
} from './wave4Logic.js';
import { postGameSync, isTypingTarget } from './builtinGames.js';
import { useBestScore } from './wave3Shared.jsx';

/**
 * Metro Rush — CoGether's flagship original 3D endless runner.
 * Three.js/WebGL, everything procedural (no external assets), styled to
 * match its pastel cover art: peach-sunset sky with soft clouds, pink-cream
 * metro trains with teal accents, pastel city facades with awnings and
 * shopfronts, mint trees/bushes/flowers, a cute chibi runner (coral cap,
 * cream hoodie, teal backpack, chunky sneakers), gold star coins, drifting
 * petals and sparkle bursts. Canvas-generated textures throughout (track,
 * facades, train livery, hazard/chevron boards, signs, coins), warm
 * directional sun with soft shadows + hemisphere fill, peach fog, ACES
 * tone mapping, squash-and-stretch run/jump/slide rig, pooled obstacles,
 * instanced coins/trees, camera bob/roll/FOV kick and coin-magnet sparkle.
 * Quality tiers cap pixel ratio, shadows, scenery and particles for
 * low-end phones (auto-detected, manually toggleable). The course is
 * seeded hourly, so room partners race the identical line.
 */

const QUALITY = {
  high: { label: 'High', pixelRatio: 2, shadow: 2048, buildings: 44, particles: 320 },
  medium: { label: 'Med', pixelRatio: 1.5, shadow: 1024, buildings: 30, particles: 180 },
  low: { label: 'Low', pixelRatio: 1, shadow: 0, buildings: 18, particles: 80 },
};

function detectQuality() {
  try {
    const cores = navigator.hardwareConcurrency || 4;
    const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent || '');
    if (cores <= 2) return 'low';
    if (mobile || cores <= 4) return 'medium';
    return 'high';
  } catch { return 'medium'; }
}

/* ---------------- procedural canvas textures ---------------- */

function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

function noiseSpeckle(ctx, w, h, count, colors, size = 2) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[(Math.random() * colors.length) | 0];
    ctx.globalAlpha = 0.18 + Math.random() * 0.4;
    ctx.fillRect(Math.random() * w, Math.random() * h,
      1 + Math.random() * size, 1 + Math.random() * size);
  }
  ctx.globalAlpha = 1;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/* Warm cream ballast, pale sleepers, shiny rails, teal walkway dashes. */
function trackTexture() {
  // One tile = 3 tracks. u across lanes, v along travel.
  return canvasTexture(512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#b7a196');
    grad.addColorStop(0.5, '#cbb3a4');
    grad.addColorStop(1, '#ae968a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    noiseSpeckle(ctx, w, h, 2600, ['#e8d5c4', '#97816f', '#f4e3d2', '#8a7462'], 3);
    const laneW = w / 3;
    for (let lane = 0; lane < 3; lane++) {
      const cx = laneW * lane + laneW / 2;
      // Soft shadow bed under each track
      const bed = ctx.createLinearGradient(cx - laneW * 0.44, 0, cx + laneW * 0.44, 0);
      bed.addColorStop(0, 'rgba(90,64,52,0)');
      bed.addColorStop(0.5, 'rgba(90,64,52,0.28)');
      bed.addColorStop(1, 'rgba(90,64,52,0)');
      ctx.fillStyle = bed;
      ctx.fillRect(cx - laneW * 0.44, 0, laneW * 0.88, h);
      // Pale wooden sleepers with a top highlight
      for (let y = 6; y < h; y += 42) {
        const sg = ctx.createLinearGradient(cx - laneW * 0.36, 0, cx + laneW * 0.36, 0);
        sg.addColorStop(0, '#9a7a5e');
        sg.addColorStop(0.5, '#c49a72');
        sg.addColorStop(1, '#8d6e54');
        ctx.fillStyle = sg;
        roundRectPath(ctx, cx - laneW * 0.36, y, laneW * 0.72, 20, 5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,240,220,0.5)';
        ctx.fillRect(cx - laneW * 0.36 + 4, y + 2, laneW * 0.72 - 8, 3);
        ctx.fillStyle = 'rgba(70,48,36,0.35)';
        ctx.fillRect(cx - laneW * 0.36, y + 17, laneW * 0.72, 3);
      }
      // Steel rails with a bright running edge
      for (const side of [-1, 1]) {
        const rx = cx + side * laneW * 0.24;
        ctx.fillStyle = 'rgba(70,58,66,0.85)';
        ctx.fillRect(rx - 5, 0, 10, h);
        const rg = ctx.createLinearGradient(rx - 4, 0, rx + 4, 0);
        rg.addColorStop(0, '#9aa4b2');
        rg.addColorStop(0.45, '#ffffff');
        rg.addColorStop(1, '#7e8896');
        ctx.fillStyle = rg;
        ctx.fillRect(rx - 4, 0, 8, h);
      }
    }
    // Teal walkway dashes between tracks (matches the cover platform stripe)
    ctx.fillStyle = 'rgba(43,179,163,0.65)';
    for (const x of [laneW, laneW * 2]) {
      for (let y = 0; y < h; y += 64) {
        roundRectPath(ctx, x - 3, y, 6, 32, 3);
        ctx.fill();
      }
    }
  }, true);
}

/* Pastel facade: white-framed teal windows, cornice, striped awning shopfront. */
function facadeTextures(base, trim, awning) {
  const lit = [];
  const map = canvasTexture(256, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, base);
    grad.addColorStop(1, trim);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    noiseSpeckle(ctx, w, h, 420, ['rgba(255,255,255,0.8)', 'rgba(120,80,60,0.5)'], 2);
    // Cornice band + soft top light
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillStyle = 'rgba(120,80,60,0.25)';
    ctx.fillRect(0, 16, w, 5);
    const cols = 4; const rows = 8;
    const top = 34; const bottom = h - 96;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cellW = (w - 32) / cols;
        const cellH = (bottom - top) / rows;
        const x = 16 + c * cellW + 7;
        const y = top + r * cellH + 6;
        const ww = cellW - 14;
        const hh = cellH - 14;
        const isLit = Math.random() < 0.22;
        if (isLit) lit.push([x, y, ww, hh]);
        // White frame + sill shadow
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        roundRectPath(ctx, x - 3, y - 3, ww + 6, hh + 6, 7);
        ctx.fill();
        const wg = ctx.createLinearGradient(x, y, x + ww, y + hh);
        if (isLit) { wg.addColorStop(0, '#fff3c4'); wg.addColorStop(1, '#ffc46b'); }
        else {
          wg.addColorStop(0, '#cdeef2');
          wg.addColorStop(0.55, '#7fc6cf');
          wg.addColorStop(1, '#4d97a8');
        }
        ctx.fillStyle = wg;
        roundRectPath(ctx, x, y, ww, hh, 5);
        ctx.fill();
        // Glass shine slash + mullion
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.moveTo(x + ww * 0.15, y + hh);
        ctx.lineTo(x + ww * 0.55, y);
        ctx.lineTo(x + ww * 0.78, y);
        ctx.lineTo(x + ww * 0.38, y + hh);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(x + ww / 2 - 1, y, 2, hh);
        ctx.fillStyle = 'rgba(120,80,60,0.28)';
        ctx.fillRect(x - 4, y + hh + 4, ww + 8, 4);
      }
    }
    // Ground-floor shopfront: sign pill, striped scalloped awning, glass + door
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    roundRectPath(ctx, 28, h - 92, w - 56, 26, 13);
    ctx.fill();
    ctx.fillStyle = awning;
    ctx.font = '700 17px Fredoka, Barlow, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('· METRO MART ·', w / 2, h - 74);
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? '#fff7ee' : awning;
      const ax = 14 + i * ((w - 28) / 10);
      ctx.fillRect(ax, h - 62, (w - 28) / 10, 20);
      ctx.beginPath();
      ctx.arc(ax + (w - 28) / 20, h - 42, (w - 28) / 20, 0, Math.PI);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(120,80,60,0.3)';
    ctx.fillRect(14, h - 40, w - 28, 4);
    const shop = ctx.createLinearGradient(0, h - 36, 0, h);
    shop.addColorStop(0, '#a8dde2');
    shop.addColorStop(1, '#5ea7b4');
    ctx.fillStyle = shop;
    ctx.fillRect(20, h - 36, w - 110, 36);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(20, h - 36, w - 110, 4);
    ctx.fillStyle = awning;
    roundRectPath(ctx, w - 76, h - 38, 52, 38, 6);
    ctx.fill();
    ctx.fillStyle = '#fff7ee';
    ctx.beginPath();
    ctx.arc(w - 36, h - 18, 4, 0, Math.PI * 2);
    ctx.fill();
  });
  const emissiveMap = canvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    for (const [x, y, ww, hh] of lit) {
      const wg = ctx.createLinearGradient(x, y, x, y + hh);
      wg.addColorStop(0, '#ffe9a8');
      wg.addColorStop(1, '#e8a34d');
      ctx.fillStyle = wg;
      roundRectPath(ctx, x, y, ww, hh, 5);
      ctx.fill();
    }
  });
  return { map, emissiveMap };
}

/* Pink-cream train side (tileable): teal glass, seats + straps, doors, roundel. */
function trainSideTexture(body, deep, accent) {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#fff8ef');
    grad.addColorStop(0.34, '#fff1e2');
    grad.addColorStop(0.52, body);
    grad.addColorStop(0.86, deep);
    grad.addColorStop(1, accent);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Roof highlight + coral pinstripe + teal skirt
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(0, 0, w, 10);
    ctx.fillStyle = '#ff8a70';
    ctx.fillRect(0, h * 0.47, w, 7);
    ctx.fillStyle = accent;
    ctx.fillRect(0, h - 34, w, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(0, h - 38, w, 4);
    // Windows with seat backs and hanging straps (like the cover train)
    const win = (x, ww) => {
      ctx.fillStyle = '#fff8ef';
      roundRectPath(ctx, x - 5, 39, ww + 10, 92, 16);
      ctx.fill();
      const wg = ctx.createLinearGradient(x, 44, x, 126);
      wg.addColorStop(0, '#d8f4f4');
      wg.addColorStop(0.5, '#7fc9cf');
      wg.addColorStop(1, '#3f8b9c');
      ctx.fillStyle = wg;
      roundRectPath(ctx, x, 44, ww, 82, 13);
      ctx.fill();
      ctx.save();
      roundRectPath(ctx, x, 44, ww, 82, 13);
      ctx.clip();
      ctx.fillStyle = 'rgba(43,130,150,0.75)'; // seat backs
      for (let s = 0; s < 3; s++) {
        roundRectPath(ctx, x + 10 + s * (ww / 3), 96, ww / 3 - 14, 34, 8);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; // strap handles
      ctx.lineWidth = 3;
      for (let s = 0; s < 2; s++) {
        const sx = x + ww * (0.32 + s * 0.36);
        ctx.beginPath();
        ctx.moveTo(sx, 44);
        ctx.lineTo(sx, 62);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sx, 70, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; // shine
      ctx.beginPath();
      ctx.moveTo(x + 8, 126);
      ctx.lineTo(x + ww * 0.45, 44);
      ctx.lineTo(x + ww * 0.68, 44);
      ctx.lineTo(x + ww * 0.3, 126);
      ctx.fill();
      ctx.restore();
    };
    win(28, 150); win(216, 150); win(658, 150); win(846, 150);
    // Sliding doors, cream with teal glass
    const dx = 428;
    ctx.fillStyle = '#fff6ea';
    roundRectPath(ctx, dx, 30, 168, h - 62, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,90,80,0.55)';
    ctx.lineWidth = 4;
    roundRectPath(ctx, dx, 30, 168, h - 62, 14);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dx + 84, 30);
    ctx.lineTo(dx + 84, h - 32);
    ctx.stroke();
    for (const s of [0, 1]) {
      const wg = ctx.createLinearGradient(0, 48, 0, 128);
      wg.addColorStop(0, '#d8f4f4');
      wg.addColorStop(1, '#4d97a8');
      ctx.fillStyle = wg;
      roundRectPath(ctx, dx + 16 + s * 84, 48, 52, 80, 10);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(dx + 70 + s * 28, 168, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // METRO pill + M roundel
    ctx.fillStyle = '#2f6f76';
    roundRectPath(ctx, 60, 148, 108, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px Fredoka, Barlow, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('METRO', 114, 170);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(928, 163, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = '700 30px Fredoka, Barlow, sans-serif';
    ctx.fillText('M', 928, 174);
    noiseSpeckle(ctx, w, h, 160, ['rgba(255,255,255,0.9)'], 2);
  }, true);
}

/* Cute rounded train nose: big teal windshield, destination pill, headlights. */
function trainFrontTexture(body, deep, accent) {
  return canvasTexture(384, 448, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#fff8ef');
    grad.addColorStop(0.42, body);
    grad.addColorStop(0.82, deep);
    grad.addColorStop(1, accent);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(0, 0, w, 12);
    // Destination board
    ctx.fillStyle = '#2f4a52';
    roundRectPath(ctx, w * 0.24, 28, w * 0.52, 46, 14);
    ctx.fill();
    ctx.fillStyle = '#ffd98e';
    ctx.font = '700 30px Fredoka, Barlow, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('METRO', w / 2, 62);
    // Windshield with white frame, seats and shine
    ctx.fillStyle = '#fff8ef';
    roundRectPath(ctx, 28, 92, w - 56, 168, 34);
    ctx.fill();
    const wg = ctx.createLinearGradient(0, 100, 0, 252);
    wg.addColorStop(0, '#dcf6f6');
    wg.addColorStop(0.5, '#7fc9cf');
    wg.addColorStop(1, '#357d90');
    ctx.fillStyle = wg;
    roundRectPath(ctx, 38, 102, w - 76, 148, 27);
    ctx.fill();
    ctx.save();
    roundRectPath(ctx, 38, 102, w - 76, 148, 27);
    ctx.clip();
    ctx.fillStyle = 'rgba(43,130,150,0.8)';
    roundRectPath(ctx, 70, 196, 86, 60, 14);
    ctx.fill();
    roundRectPath(ctx, w - 156, 196, 86, 60, 14);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.beginPath();
    ctx.moveTo(76, 250);
    ctx.lineTo(176, 102);
    ctx.lineTo(232, 102);
    ctx.lineTo(132, 250);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,248,239,0.95)';
    ctx.fillRect(w / 2 - 5, 102, 10, 148);
    // Coral stripe + M roundel
    ctx.fillStyle = '#ff8a70';
    ctx.fillRect(0, h * 0.66, w, 12);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.78, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = '700 42px Fredoka, Barlow, sans-serif';
    ctx.fillText('M', w / 2, h * 0.78 + 15);
    // Headlights with warm glow
    for (const s of [-1, 1]) {
      const hx = w / 2 + s * w * 0.34;
      const hy = h * 0.78;
      const hg = ctx.createRadialGradient(hx, hy, 4, hx, hy, 48);
      hg.addColorStop(0, 'rgba(255,251,232,1)');
      hg.addColorStop(0.4, 'rgba(255,229,138,0.85)');
      hg.addColorStop(1, 'rgba(255,190,60,0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(hx, hy, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(hx, hy, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    // Teal skirt
    ctx.fillStyle = accent;
    ctx.fillRect(0, h - 40, w, 40);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(0, h - 44, w, 4);
  });
}

function hazardTexture(a, b) {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = a;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = b;
    for (let x = -h; x < w + h; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + 28, h);
      ctx.lineTo(x + 28 + h, 0);
      ctx.lineTo(x + h, 0);
      ctx.fill();
    }
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(255,255,255,0.38)');
    shade.addColorStop(0.5, 'rgba(255,255,255,0)');
    shade.addColorStop(1, 'rgba(140,70,50,0.28)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
  }, true);
}

/* Teal ramp with cream/coral chevrons pointing up the slope. */
function chevronTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#5fd3c4');
    grad.addColorStop(1, '#2bb3a3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) {
      const y = 52 + i * 72;
      ctx.strokeStyle = i % 2 ? '#ff8a70' : '#fff7ee';
      ctx.lineWidth = 26;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(48, y + 34);
      ctx.lineTo(w / 2, y - 22);
      ctx.lineTo(w - 48, y + 34);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, 0, 10, h);
    ctx.fillRect(w - 10, 0, 10, h);
  }, true);
}

function signTexture() {
  return canvasTexture(512, 224, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#fffaf1');
    grad.addColorStop(1, '#ffe9d6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2bb3a3';
    ctx.lineWidth = 12;
    roundRectPath(ctx, 12, 12, w - 24, h - 24, 28);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '700 74px Fredoka, Barlow, sans-serif';
    ctx.fillStyle = '#2aa79b';
    ctx.fillText('METRO', w / 2 - 92, 96);
    ctx.fillStyle = '#ff7a5c';
    ctx.fillText('RUSH', w / 2 + 118, 96);
    // Down chevrons: slide under!
    ctx.strokeStyle = '#ff7a5c';
    ctx.lineWidth = 20;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const cx of [w / 2 - 92, w / 2, w / 2 + 92]) {
      ctx.beginPath();
      ctx.moveTo(cx - 34, 132);
      ctx.lineTo(cx, 168);
      ctx.lineTo(cx + 34, 132);
      ctx.stroke();
    }
    ctx.fillStyle = '#2f6f76';
    ctx.font = '700 30px Fredoka, Barlow, sans-serif';
    ctx.fillText('DUCK!', w / 2, 208);
  });
}

function concreteTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#f7e8d8');
    grad.addColorStop(1, '#eed9c6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    noiseSpeckle(ctx, w, h, 1100, ['#ffffff', '#e3c8ae', '#ffd9c2'], 2);
    ctx.strokeStyle = 'rgba(178,140,118,0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  }, true);
}

/* Gold coin face with embossed star, like the cover coins. */
function coinTexture() {
  return canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(48, 44, 6, 64, 64, 64);
    g.addColorStop(0, '#fff3b0');
    g.addColorStop(0.55, '#ffd93d');
    g.addColorStop(1, '#f0a51f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(184,110,10,0.8)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(64, 64, 45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e8940f';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 15 : 34;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = 64 + Math.cos(a) * r;
      const y = 64 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(44, 38, 20, 11, -0.6, 0, Math.PI * 2);
    ctx.fill();
  });
}

function roundelTexture() {
  return canvasTexture(160, 160, (ctx) => {
    ctx.clearRect(0, 0, 160, 160);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(80, 80, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2bb3a3';
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.fillStyle = '#2bb3a3';
    ctx.font = '700 88px Fredoka, Barlow, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('M', 80, 112);
  });
}

function glowSprite(inner, outer) {
  const tex = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, inner);
    g.addColorStop(0.4, outer);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  return new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/* ---------------- character rig (cute chibi runner) ---------------- */

function buildRunner() {
  const mat = (color, rough = 0.75) => new THREE.MeshStandardMaterial({
    color, roughness: rough, metalness: 0.02,
  });
  const skin = mat(0xf2b98a, 0.6);
  const hoodie = mat(0xfff6ea, 0.8);
  const hoodieShade = mat(0xf3ddc8, 0.85);
  const coral = mat(0xff7a5c, 0.65);
  const shorts = mat(0x33507e, 0.8);
  const shoeMat = mat(0xffffff, 0.5);
  const hairMat = mat(0x6b4230, 0.85);
  const packMat = mat(0x3ec6b8, 0.7);
  const packDark = mat(0x2aa79b, 0.7);

  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  root.add(hips);

  // Rounded hoodie torso with coral zip + hood resting on the back.
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.235, 0.3, 6, 16), hoodie);
  torso.position.y = 0.3;
  torso.scale.set(1.18, 1, 0.86);
  hips.add(torso);
  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.03), coral);
  zip.position.set(0, 0.3, -0.2);
  hips.add(zip);
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.13, 0.05), hoodieShade);
  pocket.position.set(0, 0.1, -0.19);
  hips.add(pocket);
  const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.09, 18), coral);
  hem.position.y = 0.02;
  hem.scale.set(1.05, 1, 0.82);
  hips.add(hem);
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12), hoodieShade);
  hood.position.set(0, 0.56, 0.16);
  hood.scale.set(1.15, 0.72, 0.8);
  hips.add(hood);

  // Teal backpack with coral flap, mint pocket and a side bottle.
  const backpack = new THREE.Group();
  backpack.position.set(0, 0.32, 0.27);
  const packBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.24, 6, 14), packMat);
  packBody.scale.set(1, 1, 0.62);
  backpack.add(packBody);
  const packFlap = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 10), coral);
  packFlap.position.y = 0.17;
  packFlap.scale.set(1.02, 0.55, 0.66);
  backpack.add(packFlap);
  const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.05), mat(0xbdf0e4));
  packPocket.position.set(0, -0.08, 0.12);
  backpack.add(packPocket);
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.16, 10), mat(0xffd93d, 0.5));
  bottle.position.set(0.21, -0.05, 0.02);
  backpack.add(bottle);
  hips.add(backpack);
  // Shoulder straps over the hoodie.
  for (const s of [-1, 1]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.03), packDark);
    strap.position.set(s * 0.16, 0.36, -0.19);
    strap.rotation.z = s * 0.12;
    hips.add(strap);
  }

  // Big chibi head, brown swoop hair, coral cap worn forwards.
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.72;
  hips.add(headGroup);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 26, 20), skin);
  head.position.y = 0.12;
  head.scale.set(1, 0.96, 0.94);
  headGroup.add(head);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), skin);
    ear.position.set(s * 0.235, 0.1, 0);
    headGroup.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), mat(0x33231c, 0.35));
    eye.position.set(s * 0.09, 0.14, -0.215);
    headGroup.add(eye);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mat(0xffb3a0, 0.9));
    cheek.position.set(s * 0.15, 0.05, -0.19);
    cheek.scale.set(1, 0.7, 0.4);
    headGroup.add(cheek);
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), hairMat);
    tuft.position.set(s * 0.19, 0.24, 0.1);
    tuft.scale.set(0.8, 1.1, 1);
    headGroup.add(tuft);
  }
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.245, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hairBack.position.set(0, 0.15, 0.035);
  headGroup.add(hairBack);
  const capGroup = new THREE.Group();
  capGroup.position.y = 0.2;
  capGroup.rotation.x = -0.08;
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.46), coral);
  capGroup.add(cap);
  const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.252, 0.258, 0.05, 24, 1, true),
    mat(0x2bb3a3, 0.65));
  capBand.position.y = 0.015;
  capGroup.add(capBand);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.035, 20), coral);
  brim.position.set(0, 0.02, -0.26);
  brim.scale.set(1, 1, 1.3);
  capGroup.add(brim);
  const capButton = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), mat(0xffd93d, 0.5));
  capButton.position.y = 0.25;
  capGroup.add(capButton);
  headGroup.add(capGroup);

  function limb(upperMat, lowerMat, upperLen, lowerLen, radius, endMesh) {
    const joint = new THREE.Group();
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(radius, upperLen, 5, 12), upperMat);
    upper.position.y = -upperLen / 2;
    joint.add(upper);
    const mid = new THREE.Group();
    mid.position.y = -upperLen - radius;
    joint.add(mid);
    const lower = new THREE.Mesh(
      new THREE.CapsuleGeometry(radius * 0.85, lowerLen, 5, 12), lowerMat);
    lower.position.y = -lowerLen / 2;
    mid.add(lower);
    if (endMesh) {
      endMesh.position.y = -lowerLen - radius * 1.4;
      mid.add(endMesh);
    }
    return { joint, mid };
  }

  // Cream sleeves, coral cuffs, skin hands.
  const handGeo = new THREE.SphereGeometry(0.08, 14, 10);
  const armL = limb(hoodie, skin, 0.24, 0.22, 0.085, new THREE.Mesh(handGeo, skin));
  const armR = limb(hoodie, skin, 0.24, 0.22, 0.085, new THREE.Mesh(handGeo, skin));
  for (const arm of [armL, armR]) {
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.07, 12), coral);
    cuff.position.y = -0.05;
    arm.mid.add(cuff);
  }
  armL.joint.position.set(-0.32, 0.5, 0);
  armR.joint.position.set(0.32, 0.5, 0);
  hips.add(armL.joint, armR.joint);

  // Navy shorts, skin shins, chunky white/coral sneakers.
  function sneaker() {
    const shoe = new THREE.Group();
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.055, 0.34), coral);
    sole.position.set(0, -0.045, -0.05);
    shoe.add(sole);
    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), shoeMat);
    upper.position.set(0, 0.01, -0.06);
    upper.scale.set(0.92, 0.72, 1.95);
    shoe.add(upper);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), mat(0xffd9c2, 0.6));
    toe.position.set(0, -0.005, -0.2);
    toe.scale.set(1, 0.7, 1);
    shoe.add(toe);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.035, 0.07), mat(0x2bb3a3, 0.6));
    stripe.position.set(0, 0.015, -0.02);
    shoe.add(stripe);
    return shoe;
  }
  const legL = limb(shorts, skin, 0.3, 0.3, 0.105, sneaker());
  const legR = limb(shorts, skin, 0.3, 0.3, 0.105, sneaker());
  legL.joint.position.set(-0.14, -0.04, 0);
  legR.joint.position.set(0.14, -0.04, 0);
  hips.add(legL.joint, legR.joint);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return { root, hips, headGroup, capGroup, backpack, armL, armR, legL, legR };
}

function poseRunner(rig, state, time, laneVel) {
  const sliding = state.sliding > 0 && state.grounded;
  const airborne = !state.grounded;
  const freq = 7 + state.speed * 0.42;
  const swing = Math.sin(time * freq);
  const swing2 = Math.sin(time * freq + Math.PI);

  if (sliding) {
    rig.root.rotation.x = -1.05;
    rig.hips.position.y = 0.42;
    rig.legL.joint.rotation.x = -1.35;
    rig.legR.joint.rotation.x = -1.15;
    rig.legL.mid.rotation.x = 0.15;
    rig.legR.mid.rotation.x = 0.35;
    rig.armL.joint.rotation.x = 0.9;
    rig.armR.joint.rotation.x = 0.7;
    rig.armL.mid.rotation.x = -0.4;
    rig.armR.mid.rotation.x = -0.4;
    rig.backpack.position.y = 0.32;
    rig.capGroup.rotation.x = -0.3;
  } else if (airborne) {
    rig.root.rotation.x = state.vy > 0 ? 0.16 : -0.1;
    rig.hips.position.y = 0.92;
    rig.legL.joint.rotation.x = -0.9;
    rig.legR.joint.rotation.x = 0.5;
    rig.legL.mid.rotation.x = 1.2;
    rig.legR.mid.rotation.x = 0.55;
    rig.armL.joint.rotation.x = -2.6;
    rig.armR.joint.rotation.x = -2.15;
    rig.armL.mid.rotation.x = -0.45;
    rig.armR.mid.rotation.x = -0.95;
    rig.backpack.position.y = 0.36;
    rig.capGroup.rotation.x = state.vy > 0 ? 0.14 : -0.22;
  } else {
    rig.root.rotation.x = 0.13;
    rig.hips.position.y = 0.92 + Math.abs(Math.cos(time * freq)) * 0.075;
    rig.legL.joint.rotation.x = swing * 1.0;
    rig.legR.joint.rotation.x = swing2 * 1.0;
    rig.legL.mid.rotation.x = Math.max(0, -swing) * 1.35 + 0.12;
    rig.legR.mid.rotation.x = Math.max(0, -swing2) * 1.35 + 0.12;
    rig.armL.joint.rotation.x = swing2 * 0.95;
    rig.armR.joint.rotation.x = swing * 0.95;
    rig.armL.mid.rotation.x = -0.9 - Math.max(0, swing2) * 0.45;
    rig.armR.mid.rotation.x = -0.9 - Math.max(0, swing) * 0.45;
    // Backpack + cap bounce a beat behind the stride.
    rig.backpack.position.y = 0.32 + Math.abs(Math.cos(time * freq - 0.55)) * 0.045;
    rig.backpack.rotation.x = Math.sin(time * freq - 0.55) * 0.07;
    rig.capGroup.rotation.x = -0.08 + Math.sin(time * freq * 2) * 0.045;
  }
  rig.root.rotation.z = THREE.MathUtils.clamp(-laneVel * 0.22, -0.4, 0.4);
  rig.armL.joint.rotation.z = 0.14 + THREE.MathUtils.clamp(laneVel * 0.1, -0.3, 0.3);
  rig.armR.joint.rotation.z = -0.14 + THREE.MathUtils.clamp(laneVel * 0.1, -0.3, 0.3);
  rig.headGroup.rotation.x = sliding ? 0.7 : -0.05;
  rig.headGroup.rotation.z = airborne ? 0 : Math.sin(time * freq) * 0.045;
}

/* ---------------- obstacle meshes ---------------- */

function buildTrain(variant, length, headlightGlow) {
  const group = new THREE.Group();
  const disposables = [];
  // Repeat the side livery along the car so windows/doors never stretch.
  const sideTex = variant.sideTex.clone();
  sideTex.needsUpdate = true;
  sideTex.wrapS = THREE.RepeatWrapping;
  sideTex.repeat.set(Math.max(1, Math.round(length / 9)), 1);
  const sideMat = new THREE.MeshStandardMaterial({
    map: sideTex, roughness: 0.42, metalness: 0.08,
  });
  disposables.push(sideTex, sideMat);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: variant.bodyColor, roughness: 0.45, metalness: 0.05,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: variant.accentColor, roughness: 0.5, metalness: 0.05,
  });
  const bogieMat = new THREE.MeshStandardMaterial({ color: 0x4a4a58, roughness: 0.85 });
  disposables.push(bodyMat, accentMat, bogieMat);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, METRO.trainHeight, length),
    [sideMat, sideMat, variant.roofMat, variant.roofMat, variant.frontMat, variant.frontMat]);
  body.position.y = METRO.trainHeight / 2 + 0.12;
  group.add(body);
  // Rounded cream roof arc + AC pods.
  const roofArc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, length, 20, 1, false, 0, Math.PI),
    variant.roofMat);
  roofArc.rotation.z = Math.PI / 2;
  roofArc.rotation.y = Math.PI / 2;
  roofArc.scale.set(1, 1, 0.34);
  roofArc.position.y = METRO.trainHeight + 0.12;
  group.add(roofArc);
  const podCount = Math.max(2, Math.round(length / 7));
  for (let i = 0; i < podCount; i++) {
    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.5, 4, 10), variant.roofMat);
    pod.rotation.x = Math.PI / 2;
    pod.scale.set(1.25, 1, 0.45);
    pod.position.set(0, METRO.trainHeight + 0.42,
      -length / 2 + (length * (i + 0.5)) / podCount);
    group.add(pod);
  }
  // Rounded corner pillars + teal side skirts soften the box silhouette.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.13, METRO.trainHeight, 12), bodyMat);
      pillar.position.set(sx * 0.9, METRO.trainHeight / 2 + 0.12, sz * (length / 2 - 0.05));
      group.add(pillar);
    }
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, length - 0.4), accentMat);
    skirt.position.set(sx * 0.94, 0.26, 0);
    group.add(skirt);
    const roofRail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, length, 10), variant.roofMat);
    roofRail.rotation.x = Math.PI / 2;
    roofRail.position.set(sx * 0.92, METRO.trainHeight + 0.14, 0);
    group.add(roofRail);
  }
  // Bogies with visible wheels.
  for (const t of [0.12, 0.5, 0.88]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.28, 2.3), bogieMat);
    bogie.position.set(0, 0.17, -length / 2 + length * t);
    group.add(bogie);
    for (const sx of [-1, 1]) {
      for (const dz of [-0.75, 0.75]) {
        const wheel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.21, 0.21, 0.1, 16), bogieMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(sx * 0.78, 0.21, -length / 2 + length * t + dz);
        group.add(wheel);
      }
    }
  }
  // Headlight glows on the end facing the runner.
  for (const sx of [-1, 1]) {
    const glow = new THREE.Sprite(headlightGlow);
    glow.scale.set(1.15, 1.15, 1);
    glow.position.set(sx * 0.65, 0.62, length / 2 + 0.12);
    group.add(glow);
  }
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  group.userData.disposables = disposables;
  return group;
}

function buildBarrier(tex) {
  const group = new THREE.Group();
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.85, 0.16),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }));
  board.position.y = 0.62;
  group.add(board);
  const topRail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 1.94, 12),
    new THREE.MeshStandardMaterial({ color: 0xff7a5c, roughness: 0.5 }));
  topRail.rotation.z = Math.PI / 2;
  topRail.position.y = 1.06;
  group.add(topRail);
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2aa79b, roughness: 0.45, metalness: 0.35 });
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.62, 10), legMat);
    leg.position.set(s * 0.8, 0.31, 0);
    group.add(leg);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.07, 14), legMat);
    foot.position.set(s * 0.8, 0.035, 0);
    group.add(foot);
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 12, 10),
      new THREE.MeshStandardMaterial({
        color: 0xffd93d, emissive: 0xffb02e, emissiveIntensity: 1.8,
      }));
    lamp.position.set(s * 0.8, 1.2, 0);
    group.add(lamp);
  }
  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return group;
}

function buildGantry(signTex) {
  const group = new THREE.Group();
  const teal = new THREE.MeshStandardMaterial({ color: 0x2aa79b, roughness: 0.42, metalness: 0.35 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xfff6ea, roughness: 0.55 });
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 3.1, 12), teal);
    post.position.set(s * 1.05, 1.55, 0);
    group.add(post);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 12), cream);
    collar.position.set(s * 1.05, 2.6, 0);
    group.add(collar);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.1, 14), teal);
    foot.position.set(s * 1.05, 0.05, 0);
    group.add(foot);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0xff7a5c, roughness: 0.5 }));
    ball.position.set(s * 1.05, 3.22, 0);
    group.add(ball);
  }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.3, 12), teal);
  beam.rotation.z = Math.PI / 2;
  beam.position.y = 3.08;
  group.add(beam);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.88, 0.1),
    new THREE.MeshStandardMaterial({
      map: signTex, roughness: 0.45,
      emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.32,
    }));
  sign.position.y = 1.74; // bottom edge ~1.3: slide under it
  group.add(sign);
  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return group;
}

function buildRamp(tex) {
  // Wedge rising toward -z (direction of travel).
  const w = 0.95; const len = 3; const hgt = 1.15;
  const verts = new Float32Array([
    -w, 0, len / 2, w, 0, len / 2, w, hgt, -len / 2, // slope quad (2 tris below)
    -w, 0, len / 2, w, hgt, -len / 2, -w, hgt, -len / 2,
    -w, 0, len / 2, -w, hgt, -len / 2, -w, 0, -len / 2, // left side
    w, 0, len / 2, w, 0, -len / 2, w, hgt, -len / 2,   // right side
    -w, hgt, -len / 2, w, hgt, -len / 2, w, 0, -len / 2, // back
    -w, hgt, -len / 2, w, 0, -len / 2, -w, 0, -len / 2,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  const uv = new Float32Array(verts.length / 3 * 2);
  for (let i = 0; i < uv.length; i += 2) {
    uv[i] = (verts[(i / 2) * 3] + w) / (2 * w);
    uv[i + 1] = (verts[(i / 2) * 3 + 2] + len / 2) / len;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: tex, roughness: 0.5, side: THREE.DoubleSide,
  }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/* ---------------- main component ---------------- */

export default function MetroRush() {
  const mountRef = useRef(null);
  const stateRef = useRef(null);
  if (!stateRef.current) stateRef.current = createMetroState(hourlySeed());
  const engineRef = useRef(null);
  const [phase, setPhase] = useState('idle'); // idle | playing | over
  const [hud, setHud] = useState({ score: 0, coins: 0, hearts: METRO.hearts, speed: 0, fps: 0 });
  const [quality, setQuality] = useState(detectQuality);
  const [best, recordBest] = useBestScore('cogether_best_metro-rush');
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const qualityRef = useRef(quality);
  qualityRef.current = quality;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xf8cdb4, 0.0085);
    const camera = new THREE.PerspectiveCamera(64, 1, 0.1, 300);

    // Pastel sunset sky dome: peach horizon, pink band, powder-blue zenith,
    // with a soft sun glow toward the end of the line.
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(260, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {},
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `varying vec3 vP;
          void main(){
            vec3 dir = normalize(vP);
            float t = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
            vec3 horizon = vec3(1.0, 0.80, 0.63);
            vec3 pink = vec3(1.0, 0.72, 0.70);
            vec3 peach = vec3(0.99, 0.84, 0.78);
            vec3 zenith = vec3(0.62, 0.83, 0.96);
            vec3 col = mix(horizon, pink, smoothstep(0.46, 0.56, t));
            col = mix(col, peach, smoothstep(0.56, 0.68, t));
            col = mix(col, zenith, smoothstep(0.68, 0.95, t));
            float sunAmt = pow(max(dot(dir, normalize(vec3(-0.22, 0.20, -1.0))), 0.0), 18.0);
            col += vec3(1.0, 0.62, 0.34) * sunAmt * 0.55;
            float sunCore = pow(max(dot(dir, normalize(vec3(-0.22, 0.20, -1.0))), 0.0), 220.0);
            col += vec3(1.0, 0.88, 0.66) * sunCore * 0.9;
            gl_FragColor = vec4(col, 1.0);
          }`,
      }));
    scene.add(sky);
    const sunSprite = new THREE.Sprite(glowSprite('rgba(255,246,220,1)', 'rgba(255,170,110,0.5)'));
    sunSprite.scale.set(85, 85, 1);
    sunSprite.position.set(-42, 38, -200);
    scene.add(sunSprite);
    // Puffy white clouds with pink bellies, like the cover art.
    const cloudTex = canvasTexture(256, 128, (ctx) => {
      const puff = (x, y, r, top, bottom) => {
        const g = ctx.createRadialGradient(x, y - r * 0.35, 2, x, y, r);
        g.addColorStop(0, top);
        g.addColorStop(0.72, bottom);
        g.addColorStop(1, 'rgba(255,214,205,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };
      puff(128, 78, 52, 'rgba(255,255,255,0.95)', 'rgba(255,205,198,0.55)');
      puff(82, 86, 38, 'rgba(255,255,255,0.92)', 'rgba(255,205,198,0.5)');
      puff(176, 86, 40, 'rgba(255,255,255,0.92)', 'rgba(255,205,198,0.5)');
      puff(112, 62, 34, 'rgba(255,255,255,0.98)', 'rgba(255,220,210,0.45)');
      puff(152, 66, 30, 'rgba(255,255,255,0.95)', 'rgba(255,220,210,0.45)');
    });
    const clouds = [];
    for (let i = 0; i < 12; i++) {
      const cloud = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cloudTex, transparent: true, depthWrite: false, opacity: 0.95, fog: false,
      }));
      cloud.scale.set(34 + Math.random() * 38, 15 + Math.random() * 12, 1);
      cloud.position.set((Math.random() - 0.5) * 210, 36 + Math.random() * 34, -160 - Math.random() * 60);
      scene.add(cloud);
      clouds.push(cloud);
    }

    // Warm sun with soft shadows + pastel hemisphere fill + pink rim.
    const sun = new THREE.DirectionalLight(0xffe0b8, 2.9);
    sun.position.set(-16, 26, -10);
    sun.castShadow = true;
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -14;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    scene.add(sun);
    scene.add(sun.target);
    scene.add(new THREE.HemisphereLight(0xcfe8ff, 0xffd9c2, 1.05));
    const rim = new THREE.DirectionalLight(0xffb3c2, 0.55);
    rim.position.set(10, 8, 14);
    scene.add(rim);

    // Ground apron + mint lawn strips so the world never falls into sky.
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 260),
      new THREE.MeshStandardMaterial({ color: 0xf2d8c2, roughness: 1 }));
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(0, -0.04, -100);
    apron.receiveShadow = true;
    scene.add(apron);
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0xa9dfba, roughness: 1 });
    for (const s of [-1, 1]) {
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.08, 230), lawnMat);
      lawn.position.set(s * 10.6, 0.0, -96);
      lawn.receiveShadow = true;
      scene.add(lawn);
    }

    // Track bed + cream platforms with teal edge stripe and white safety line.
    const trackTex = trackTexture();
    trackTex.repeat.set(1, 26);
    const track = new THREE.Mesh(
      new THREE.PlaneGeometry(METRO.laneWidth * 3 + 0.6, 220),
      new THREE.MeshStandardMaterial({ map: trackTex, roughness: 0.95 }));
    track.rotation.x = -Math.PI / 2;
    track.position.z = -96;
    track.receiveShadow = true;
    scene.add(track);
    const concreteTex = concreteTexture();
    concreteTex.repeat.set(3, 60);
    for (const s of [-1, 1]) {
      const platform = new THREE.Mesh(
        new THREE.BoxGeometry(4.6, 0.55, 220),
        new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.92 }));
      platform.position.set(s * (METRO.laneWidth * 1.5 + 2.55), 0.27, -96);
      platform.receiveShadow = true;
      scene.add(platform);
      const edge = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.58, 220),
        new THREE.MeshStandardMaterial({
          color: 0x2bb3a3, roughness: 0.55,
          emissive: 0x0f766e, emissiveIntensity: 0.22,
        }));
      edge.position.set(s * (METRO.laneWidth * 1.5 + 0.42), 0.28, -96);
      scene.add(edge);
      const safety = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.02, 220),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }));
      safety.position.set(s * (METRO.laneWidth * 1.5 + 0.85), 0.56, -96);
      scene.add(safety);
      const tactile = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.02, 220),
        new THREE.MeshStandardMaterial({ color: 0xffd93d, roughness: 0.7 }));
      tactile.position.set(s * (METRO.laneWidth * 1.5 + 1.2), 0.56, -96);
      scene.add(tactile);
    }

    // Pastel buildings: varied facades, white cornices, rooftop huts.
    const facadePalettes = [
      ['#ffd9c2', '#f2ab84', '#2aa79b'], ['#cdeedd', '#8fd0b2', '#ff7a5c'],
      ['#ffeec2', '#f2c879', '#f28bb4'], ['#cfe8f7', '#93c4e4', '#ff7a5c'],
      ['#e6dcf7', '#b7a6e0', '#2aa79b'], ['#ffd6e0', '#f2a0b5', '#2aa79b'],
    ];
    const facadeMats = facadePalettes.map(([a, b, awning]) => {
      const { map, emissiveMap } = facadeTextures(a, b, awning);
      return new THREE.MeshStandardMaterial({
        map, emissiveMap, emissive: 0xffc978, emissiveIntensity: 0.32, roughness: 0.88,
      });
    });
    const roofMats = [0xe88f6d, 0x7fc9a8, 0x7d9bb5, 0xf2a0b5].map((c) => (
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })));
    const corniceMat = new THREE.MeshStandardMaterial({ color: 0xfff8ef, roughness: 0.8 });
    const buildings = [];
    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);
    {
      let seed = 1234567;
      const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < 44; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const w = 6 + rand() * 5;
        const hgt = 8 + rand() * 17;
        const depth = 6 + rand() * 5;
        const roofMat = roofMats[i % roofMats.length];
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(w, hgt, depth),
          [facadeMats[i % facadeMats.length], facadeMats[i % facadeMats.length],
            roofMat, roofMat, facadeMats[(i + 2) % facadeMats.length],
            facadeMats[(i + 2) % facadeMats.length]]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const cornice = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.45, 0.42, depth + 0.45), corniceMat);
        cornice.position.y = hgt / 2 + 0.12;
        cornice.castShadow = true;
        mesh.add(cornice);
        if (i % 2 === 0) {
          const hut = new THREE.Mesh(
            new THREE.BoxGeometry(w * 0.42, 1.5, depth * 0.42), roofMat);
          hut.position.set((rand() - 0.5) * w * 0.3, hgt / 2 + 1.0, (rand() - 0.5) * depth * 0.3);
          hut.castShadow = true;
          mesh.add(hut);
          const hutRoof = new THREE.Mesh(
            new THREE.CylinderGeometry(0.1, Math.max(w, depth) * 0.34, 0.9, 4), corniceMat);
          hutRoof.rotation.y = Math.PI / 4;
          hutRoof.position.copy(hut.position);
          hutRoof.position.y += 1.15;
          mesh.add(hutRoof);
        }
        const slot = Math.floor(i / 2);
        mesh.userData = { side, slot, w, hgt };
        buildingGroup.add(mesh);
        buildings.push(mesh);
      }
    }

    // Mint trees, bushes and flowers (instanced, recycled with the world).
    const TREE_COUNT = 26;
    const trunkMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.09, 0.14, 1.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x9a7a5e, roughness: 0.95 }),
      TREE_COUNT);
    const foliageMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.85, 16, 12),
      new THREE.MeshStandardMaterial({ roughness: 0.95 }),
      TREE_COUNT * 3);
    const BUSH_COUNT = 36;
    const bushMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.48, 14, 10),
      new THREE.MeshStandardMaterial({ roughness: 0.95 }),
      BUSH_COUNT);
    const FLOWER_COUNT = 90;
    const flowerMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.07, 8, 6),
      new THREE.MeshStandardMaterial({ roughness: 0.7, emissiveIntensity: 0.25 }),
      FLOWER_COUNT);
    for (const m of [trunkMesh, foliageMesh, bushMesh, flowerMesh]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = true;
      m.frustumCulled = false;
      scene.add(m);
    }
    {
      const greens = [0x7ed6a5, 0x5fc98e, 0x9fe3b8, 0x6fd3b0].map((c) => new THREE.Color(c));
      const blooms = [0xff9ec4, 0xffffff, 0xffd93d, 0xff8a70].map((c) => new THREE.Color(c));
      for (let i = 0; i < TREE_COUNT * 3; i++) foliageMesh.setColorAt(i, greens[i % greens.length]);
      for (let i = 0; i < BUSH_COUNT; i++) bushMesh.setColorAt(i, greens[(i + 1) % greens.length]);
      for (let i = 0; i < FLOWER_COUNT; i++) flowerMesh.setColorAt(i, blooms[i % blooms.length]);
      foliageMesh.instanceColor.needsUpdate = true;
      bushMesh.instanceColor.needsUpdate = true;
      flowerMesh.instanceColor.needsUpdate = true;
    }

    // Teal station poles with M roundels, cream lamps and overhead wire.
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2aa79b, roughness: 0.42, metalness: 0.4 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff6ea, roughness: 0.55 });
    const lampGlowMat = glowSprite('rgba(255,240,200,0.9)', 'rgba(255,190,110,0.35)');
    const roundelMat = new THREE.MeshBasicMaterial({
      map: roundelTexture(), transparent: true, side: THREE.DoubleSide,
    });
    const poles = [];
    for (let i = 0; i < 14; i++) {
      const group = new THREE.Group();
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 6.4, 10), poleMat);
        post.position.set(s * 4.1, 3.2, 0);
        post.castShadow = true;
        group.add(post);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), creamMat);
        arm.rotation.z = Math.PI / 2;
        arm.position.set(s * 3.1, 6.15, 0);
        group.add(arm);
        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 12, 10),
          new THREE.MeshStandardMaterial({
            color: 0xfff3d0, emissive: 0xffbe4d, emissiveIntensity: 1.6,
          }));
        lamp.position.set(s * 2.15, 6.0, 0);
        group.add(lamp);
        const glow = new THREE.Sprite(lampGlowMat);
        glow.scale.set(1.9, 1.9, 1);
        glow.position.copy(lamp.position);
        group.add(glow);
        if (i % 2 === 0) {
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), roundelMat);
          sign.position.set(s * 4.1, 4.55, 0);
          group.add(sign);
        }
      }
      const wire = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.03, 0.03), creamMat);
      wire.position.y = 6.32;
      group.add(wire);
      group.userData = { slot: i };
      scene.add(group);
      poles.push(group);
    }

    // Runner + soft blob shadow.
    const rig = buildRunner();
    const RIG_SCALE = 1.06;
    rig.root.scale.setScalar(RIG_SCALE);
    scene.add(rig.root);
    const blobShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.44, 24),
      new THREE.MeshBasicMaterial({ color: 0x7a4a3a, transparent: true, opacity: 0.3, depthWrite: false }));
    blobShadow.rotation.x = -Math.PI / 2;
    blobShadow.position.y = 0.02;
    scene.add(blobShadow);

    // Obstacle pools keyed by logic object identity. Pastel liveries:
    // hero pink/teal, mint/coral, butter/sky.
    const headlightGlow = glowSprite('rgba(255,246,216,0.95)', 'rgba(255,190,90,0.4)');
    const liveries = [
      { body: '#f7a8a0', deep: '#ef8b84', accent: '#2bb3a3', bodyColor: 0xf7a8a0, accentColor: 0x2bb3a3 },
      { body: '#a8e6c3', deep: '#7fd3a8', accent: '#ff8a70', bodyColor: 0xa8e6c3, accentColor: 0xff8a70 },
      { body: '#ffd98e', deep: '#f7be6b', accent: '#4aa8d8', bodyColor: 0xffd98e, accentColor: 0x4aa8d8 },
    ].map((l) => {
      const frontTex = trainFrontTexture(l.body, l.deep, l.accent);
      return {
        ...l,
        sideTex: trainSideTexture(l.body, l.deep, l.accent),
        frontMat: new THREE.MeshStandardMaterial({
          map: frontTex, roughness: 0.42, metalness: 0.08,
          emissive: 0xffffff, emissiveMap: frontTex, emissiveIntensity: 0.22,
        }),
        roofMat: new THREE.MeshStandardMaterial({ color: 0xfff6ea, roughness: 0.5, metalness: 0.1 }),
      };
    });
    const hazardTex = hazardTexture('#ff8a70', '#fff7ee');
    const rampTex = chevronTexture();
    const signTex = signTexture();
    const obstacleMeshes = new Map();
    let trainVariant = 0;
    function meshForObstacle(o) {
      let mesh = obstacleMeshes.get(o);
      if (mesh) return mesh;
      if (o.type === 'train') {
        mesh = buildTrain(liveries[trainVariant++ % liveries.length], o.length, headlightGlow);
      } else if (o.type === 'barrier') mesh = buildBarrier(hazardTex);
      else if (o.type === 'gantry') mesh = buildGantry(signTex);
      else mesh = buildRamp(rampTex);
      obstacleMeshes.set(o, mesh);
      scene.add(mesh);
      return mesh;
    }

    // Instanced gold star coins.
    const COIN_MAX = 140;
    const coinFace = new THREE.MeshStandardMaterial({
      map: coinTexture(), metalness: 0.55, roughness: 0.3,
      emissive: 0xcc7a00, emissiveIntensity: 0.35,
    });
    const coinEdge = new THREE.MeshStandardMaterial({
      color: 0xf0a51f, metalness: 0.7, roughness: 0.28,
      emissive: 0x995c00, emissiveIntensity: 0.4,
    });
    const coinMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.34, 0.34, 0.09, 24),
      [coinEdge, coinFace, coinFace],
      COIN_MAX);
    coinMesh.castShadow = true;
    coinMesh.frustumCulled = false;
    coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(coinMesh);
    const coinDummy = new THREE.Object3D();
    const sceneryDummy = new THREE.Object3D();

    // Burst particles (coin sparkles + petals, landing dust, crash burst).
    const PARTICLE_MAX = 320;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(PARTICLE_MAX * 3);
    const pCol = new Float32Array(PARTICLE_MAX * 3);
    for (let i = 0; i < PARTICLE_MAX; i++) pPos[i * 3 + 1] = -50;
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
      size: 0.17, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));
    particles.frustumCulled = false;
    scene.add(particles);
    const pData = Array.from({ length: PARTICLE_MAX }, () => ({
      life: 0, vx: 0, vy: 0, vz: 0,
    }));
    let pCursor = 0;
    const tmpColor = new THREE.Color();
    function burst(x, y, z, count, colorHex, spread = 2.4, up = 2.6) {
      tmpColor.setHex(colorHex);
      const budget = QUALITY[qualityRef.current].particles;
      for (let i = 0; i < count; i++) {
        const idx = pCursor;
        pCursor = (pCursor + 1) % Math.min(budget, PARTICLE_MAX);
        pPos[idx * 3] = x;
        pPos[idx * 3 + 1] = y;
        pPos[idx * 3 + 2] = z;
        pCol[idx * 3] = tmpColor.r;
        pCol[idx * 3 + 1] = tmpColor.g;
        pCol[idx * 3 + 2] = tmpColor.b;
        const p = pData[idx];
        p.life = 0.55 + Math.random() * 0.5;
        p.vx = (Math.random() - 0.5) * spread;
        p.vy = Math.random() * up;
        p.vz = (Math.random() - 0.5) * spread + 2;
      }
    }

    // Ambient drifting petals.
    const PETAL_MAX = 140;
    const petalGeo = new THREE.BufferGeometry();
    const petalPos = new Float32Array(PETAL_MAX * 3);
    for (let i = 0; i < PETAL_MAX; i++) {
      petalPos[i * 3] = (Math.random() - 0.5) * 19;
      petalPos[i * 3 + 1] = 0.3 + Math.random() * 6.5;
      petalPos[i * 3 + 2] = 8 - Math.random() * 78;
    }
    petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
    const petalTex = canvasTexture(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, 'rgba(255,214,226,1)');
      g.addColorStop(0.6, 'rgba(255,170,196,0.85)');
      g.addColorStop(1, 'rgba(255,170,196,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(32, 32, 26, 15, 0.7, 0, Math.PI * 2);
      ctx.fill();
    });
    const petals = new THREE.Points(petalGeo, new THREE.PointsMaterial({
      size: 0.22, map: petalTex, transparent: true, opacity: 0.85,
      depthWrite: false, sizeAttenuation: true, color: 0xffc2d4,
    }));
    petals.frustumCulled = false;
    scene.add(petals);

    function applyQuality(q) {
      const cfg = QUALITY[q];
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.pixelRatio));
      if (cfg.shadow > 0) {
        sun.castShadow = true;
        if (sun.shadow.mapSize.x !== cfg.shadow) {
          sun.shadow.mapSize.set(cfg.shadow, cfg.shadow);
          if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
        }
      } else {
        sun.castShadow = false;
      }
      buildings.forEach((b, i) => { b.visible = i < cfg.buildings; });
      const sceneryT = q === 'high' ? 1 : q === 'medium' ? 0.7 : 0.42;
      trunkMesh.count = Math.floor(TREE_COUNT * sceneryT);
      foliageMesh.count = Math.floor(TREE_COUNT * 3 * sceneryT);
      bushMesh.count = Math.floor(BUSH_COUNT * sceneryT);
      flowerMesh.count = Math.floor(FLOWER_COUNT * sceneryT);
      petalGeo.setDrawRange(0, Math.floor(PETAL_MAX * sceneryT));
      resize();
    }

    function resize() {
      const w = mount.clientWidth || 640;
      const h = mount.clientHeight || 420;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);
    applyQuality(qualityRef.current);
    engineRef.current = { applyQuality };

    let raf = 0;
    let last = performance.now();
    let elapsed = 0;
    let lastLanePos = stateRef.current.lanePos;
    let hudTimer = 0;
    let syncTimer = 0;
    let fpsFrames = 0;
    let fpsTimer = 0;
    let fps = 0;
    let shake = 0;
    let squash = 0;
    let landDip = 0;
    let fovPulse = 0;
    const camPos = new THREE.Vector3(0, 4.7, 7.7);

    function frame(now) {
      raf = requestAnimationFrame(frame);
      const rawDt = Math.max(0.001, (now - last) / 1000);
      const dt = Math.min(0.1, rawDt);
      last = now;
      fpsFrames += 1;
      fpsTimer += rawDt;
      if (fpsTimer >= 0.5) {
        fps = Math.round(fpsFrames / fpsTimer);
        fpsFrames = 0;
        fpsTimer = 0;
      }

      const state = stateRef.current;
      const playing = phaseRef.current === 'playing';
      if (playing) {
        // Substep so slow devices still run in real time without tunneling.
        const events = [];
        let remaining = dt;
        while (remaining > 0 && !state.over) {
          const step = Math.min(remaining, 1 / 30);
          events.push(...stepMetro(state, step));
          remaining -= step;
        }
        elapsed += dt;
        for (const e of events) {
          const px = (state.lanePos - 1) * METRO.laneWidth;
          if (e === 'coin') {
            burst(px, state.y + 1, -0.4, 9, 0xffd93d);
            burst(px, state.y + 1.1, -0.4, 6, 0xff9ec4, 1.8, 2.0);
          } else if (e === 'crash') {
            burst(px, state.y + 1, -0.4, 24, 0xff7a5c, 4, 3.4);
            burst(px, state.y + 1, -0.4, 10, 0xffffff, 3, 2.6);
            shake = 0.55;
            squash = 1;
          } else if (e === 'land') {
            burst(px, state.y + 0.12, 0.2, 8, 0xf7e3cc, 1.8, 0.8);
            squash = 1;
            landDip = 0.16;
          } else if (e === 'ramp') {
            burst(px, 0.6, -0.6, 12, 0x5fd3c4);
            fovPulse = 5;
          } else if (e === 'over') {
            const score = metroScore(state);
            recordBest(score);
            postGameSync({ score, over: true, won: score >= 2500 });
            setPhase('over');
          }
        }
        syncTimer += dt;
        if (syncTimer > 0.3) {
          syncTimer = 0;
          postGameSync({ score: metroScore(state) });
        }
      } else {
        elapsed += dt * 0.35; // idle attract: gentle run-in-place
      }

      // Runner transform, pose and squash-and-stretch.
      const laneVel = dt > 0 ? (state.lanePos - lastLanePos) / dt : 0;
      lastLanePos = state.lanePos;
      const px = (state.lanePos - 1) * METRO.laneWidth;
      rig.root.position.set(px, state.y, 0);
      const blink = state.invulnerable > 0 && Math.floor(now / 90) % 2 === 0;
      rig.root.visible = !blink;
      poseRunner(rig, playing || phaseRef.current === 'over' ? state : { ...state, sliding: 0, grounded: true, vy: 0 }, elapsed, laneVel);
      squash = Math.max(0, squash - dt * 5.5);
      const stretch = !state.grounded
        ? THREE.MathUtils.clamp(state.vy * 0.011, -0.05, 0.1) : 0;
      const squashAmt = Math.sin(Math.min(1, squash) * Math.PI) * 0.14;
      rig.root.scale.set(
        RIG_SCALE * (1 + squashAmt - stretch * 0.5),
        RIG_SCALE * (1 - squashAmt + stretch),
        RIG_SCALE * (1 + squashAmt * 0.6 - stretch * 0.5));
      blobShadow.position.x = px;
      const groundY = state.onRoof ? METRO.trainHeight : 0;
      blobShadow.position.y = groundY + 0.03;
      const airGap = Math.max(0, state.y - groundY);
      blobShadow.scale.setScalar(Math.max(0.45, 1 - airGap * 0.16));
      blobShadow.material.opacity = Math.max(0.12, 0.3 - airGap * 0.07);

      // World scroll: track/platform textures + recycled scenery.
      trackTex.offset.y = (state.distance / (220 / 26)) % 1;
      concreteTex.offset.y = (state.distance / (220 / 60)) % 1;
      const segment = 11;
      for (const b of buildings) {
        const { side, slot, w, hgt } = b.userData;
        const cycle = 22 * segment;
        const z = -(((slot * segment - state.distance) % cycle + cycle) % cycle) + 12;
        b.position.set(side * (9.6 + w / 2), hgt / 2 - 0.4, z);
      }
      for (const pole of poles) {
        const cycle = 14 * 16;
        const z = -(((pole.userData.slot * 16 - state.distance) % cycle + cycle) % cycle) + 10;
        pole.position.z = z;
      }
      // Trees on the platform backs, bushes + flowers at the platform edge.
      {
        const cycle = 13 * 15;
        for (let i = 0; i < TREE_COUNT; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          const slot = (Math.floor(i / 2) * 5) % 13;
          const z = -(((slot * 15 + (side > 0 ? 7.5 : 0) - state.distance) % cycle + cycle) % cycle) + 10;
          const sway = Math.sin(elapsed * 1.4 + i * 1.7) * 0.04;
          sceneryDummy.rotation.set(0, 0, sway);
          sceneryDummy.scale.setScalar(1);
          sceneryDummy.position.set(side * 7.35, 1.25, z);
          sceneryDummy.updateMatrix();
          trunkMesh.setMatrixAt(i, sceneryDummy.matrix);
          const puffs = [[0, 2.45, 0, 1.15], [-0.55, 2.0, 0.15, 0.8], [0.55, 2.05, -0.1, 0.85]];
          for (let p = 0; p < 3; p++) {
            sceneryDummy.position.set(
              side * 7.35 + puffs[p][0] + sway * 2, puffs[p][1], z + puffs[p][2]);
            sceneryDummy.scale.setScalar(puffs[p][3]);
            sceneryDummy.updateMatrix();
            foliageMesh.setMatrixAt(i * 3 + p, sceneryDummy.matrix);
          }
        }
        trunkMesh.instanceMatrix.needsUpdate = true;
        foliageMesh.instanceMatrix.needsUpdate = true;
        const bushCycle = 18 * 11;
        for (let i = 0; i < BUSH_COUNT; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          const slot = (Math.floor(i / 2) * 7) % 18;
          const z = -(((slot * 11 + (side > 0 ? 5.5 : 0) - state.distance) % bushCycle + bushCycle) % bushCycle) + 10;
          const s = 0.85 + ((i * 37) % 10) / 22;
          sceneryDummy.rotation.set(0, i * 1.3, 0);
          sceneryDummy.scale.set(s, s * 0.78, s);
          sceneryDummy.position.set(side * 4.55, 0.78, z);
          sceneryDummy.updateMatrix();
          bushMesh.setMatrixAt(i, sceneryDummy.matrix);
          for (let f = 0; f < 2; f++) {
            const fi = i * 2 + f;
            if (fi >= FLOWER_COUNT) break;
            const a = i * 2.4 + f * 2.8;
            sceneryDummy.scale.setScalar(1);
            sceneryDummy.position.set(
              side * 4.55 + Math.cos(a) * 0.34 * s,
              0.78 + 0.3 * s + (f ? 0.08 : 0),
              z + Math.sin(a) * 0.34 * s);
            sceneryDummy.updateMatrix();
            flowerMesh.setMatrixAt(fi, sceneryDummy.matrix);
          }
        }
        // Remaining flowers dot the lawn strips.
        for (let fi = BUSH_COUNT * 2; fi < FLOWER_COUNT; fi++) {
          const side = fi % 2 === 0 ? -1 : 1;
          const slot = fi - BUSH_COUNT * 2;
          const z = -(((slot * 9 - state.distance) % 162 + 162) % 162) + 10;
          sceneryDummy.scale.setScalar(1.2);
          sceneryDummy.position.set(side * (9.2 + (fi % 5) * 0.55), 0.16, z);
          sceneryDummy.updateMatrix();
          flowerMesh.setMatrixAt(fi, sceneryDummy.matrix);
        }
        bushMesh.instanceMatrix.needsUpdate = true;
        flowerMesh.instanceMatrix.needsUpdate = true;
      }
      for (const cloud of clouds) {
        cloud.position.x += dt * 0.55;
        if (cloud.position.x > 125) cloud.position.x = -125;
      }

      // Obstacles.
      const live = new Set(state.obstacles);
      for (const o of state.obstacles) {
        const mesh = meshForObstacle(o);
        const x = (o.lane - 1) * METRO.laneWidth;
        if (o.type === 'train') {
          mesh.position.set(x, 0, -(o.z + o.length / 2 - state.distance));
        } else {
          mesh.position.set(x, 0, -(o.z - state.distance));
        }
        mesh.visible = mesh.position.z > -120 && mesh.position.z < 16;
      }
      for (const [o, mesh] of obstacleMeshes) {
        if (!live.has(o)) {
          scene.remove(mesh);
          mesh.traverse((n) => { if (n.geometry) n.geometry.dispose(); });
          for (const d of mesh.userData.disposables || []) d.dispose();
          obstacleMeshes.delete(o);
        }
      }

      // Coins (instanced, spinning, bobbing, magnet-sparkle near the runner).
      let coinCount = 0;
      for (const p of state.pickups) {
        if (coinCount >= COIN_MAX) break;
        const z = -(p.z - state.distance);
        if (z < -115 || z > 12) continue;
        let cx = (p.lane - 1) * METRO.laneWidth;
        let cy = p.y + Math.sin(elapsed * 3.2 + p.z) * 0.07;
        let scale = 1;
        if (playing && z > -5.5 && z < 1.2) {
          const dx = px - cx;
          const dy = (state.y + 1) - cy;
          const dist = Math.hypot(dx, dy, Math.max(0, -z));
          if (dist < 3.2) {
            const pull = (1 - dist / 3.2) ** 2 * 0.55;
            cx += dx * pull;
            cy += dy * pull;
            scale = 1 + pull * 0.4;
            if (pull > 0.18 && Math.random() < 0.1) {
              burst(cx, cy, z, 1, 0xffe58a, 0.7, 0.7);
            }
          }
        }
        coinDummy.position.set(cx, cy, z);
        coinDummy.rotation.set(Math.PI / 2, 0, elapsed * 3.6 + p.z);
        coinDummy.scale.setScalar(scale);
        coinDummy.updateMatrix();
        coinMesh.setMatrixAt(coinCount++, coinDummy.matrix);
      }
      coinMesh.count = coinCount;
      coinMesh.instanceMatrix.needsUpdate = true;

      // Particles + petals.
      for (let i = 0; i < PARTICLE_MAX; i++) {
        const p = pData[i];
        if (p.life <= 0) { pPos[i * 3 + 1] = -50; continue; }
        p.life -= dt;
        p.vy -= 5.5 * dt;
        pPos[i * 3] += p.vx * dt;
        pPos[i * 3 + 1] += p.vy * dt;
        pPos[i * 3 + 2] += (p.vz + (playing ? state.speed * 0.55 : 0)) * dt;
      }
      pGeo.attributes.position.needsUpdate = true;
      pGeo.attributes.color.needsUpdate = true;
      for (let i = 0; i < PETAL_MAX; i++) {
        petalPos[i * 3] += Math.sin(elapsed * 1.6 + i * 2.1) * dt * 0.55;
        petalPos[i * 3 + 1] -= dt * (0.32 + (i % 5) * 0.06);
        petalPos[i * 3 + 2] += dt * (playing ? state.speed * 0.82 : 1.1);
        if (petalPos[i * 3 + 2] > 9 || petalPos[i * 3 + 1] < 0.15) {
          petalPos[i * 3] = (Math.random() - 0.5) * 19;
          petalPos[i * 3 + 1] = 3.5 + Math.random() * 4;
          petalPos[i * 3 + 2] = -70 + Math.random() * 12;
        }
      }
      petalGeo.attributes.position.needsUpdate = true;

      // Camera: smooth follow, run bob, landing dip, roll, FOV kick, shake.
      shake = Math.max(0, shake - dt * 1.6);
      landDip = Math.max(0, landDip - dt * 0.9);
      fovPulse = Math.max(0, fovPulse - dt * 9);
      const speedT = (state.speed - METRO.startSpeed) / (METRO.maxSpeed - METRO.startSpeed);
      const targetFov = 62 + speedT * 13 + fovPulse;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3.2);
        camera.updateProjectionMatrix();
      }
      const runBob = playing && state.grounded
        ? Math.abs(Math.cos(elapsed * (7 + state.speed * 0.42))) * 0.055 : 0;
      camPos.x += (px * 0.58 - camPos.x) * Math.min(1, dt * 6);
      camPos.y += ((4.7 + state.y * 0.34 + runBob - landDip) - camPos.y) * Math.min(1, dt * 5);
      camPos.z = 7.7;
      camera.position.set(
        camPos.x + (Math.random() - 0.5) * shake * 0.5,
        camPos.y + (Math.random() - 0.5) * shake * 0.4,
        camPos.z);
      camera.lookAt(px * 0.82, 1.25 + state.y * 0.4, -12);
      camera.rotation.z += THREE.MathUtils.clamp(-laneVel * 0.028, -0.09, 0.09)
        + (Math.random() - 0.5) * shake * 0.05;
      sun.position.set(px - 16, 26, -10);
      sun.target.position.set(px, 0, -8);

      hudTimer += dt;
      if (hudTimer > 0.12) {
        hudTimer = 0;
        setHud({
          score: metroScore(state),
          coins: state.coins,
          hearts: state.hearts,
          speed: Math.round(state.speed * 3.6),
          fps,
        });
      }
      renderer.render(scene, camera);
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of mats) {
          for (const key of ['map', 'emissiveMap']) {
            if (m[key]) m[key].dispose();
          }
          m.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
    // Engine mounts once; state/phase/quality flow through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (engineRef.current) engineRef.current.applyQuality(quality);
  }, [quality]);

  const start = () => {
    stateRef.current = createMetroState(hourlySeed());
    setHud({ score: 0, coins: 0, hearts: METRO.hearts, speed: 0, fps: 0 });
    postGameSync({ score: 0 });
    setPhase('playing');
  };

  const input = (action) => {
    if (phaseRef.current === 'idle') { start(); return; }
    if (phaseRef.current !== 'playing') return;
    metroInput(stateRef.current, action);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (isTypingTarget(e)) return;
      const key = e.key.toLowerCase();
      const map = {
        arrowleft: 'left', a: 'left',
        arrowright: 'right', d: 'right',
        arrowup: 'jump', w: 'jump', ' ': 'jump',
        arrowdown: 'slide', s: 'slide',
      };
      if (map[key]) {
        e.preventDefault();
        input(map[key]);
      } else if (key === 'enter' && phaseRef.current !== 'playing') {
        start();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const touchRef = useRef(null);
  const onTouchStart = (e) => {
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e) => {
    if (!touchRef.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchRef.current.x;
    const dy = t.clientY - touchRef.current.y;
    touchRef.current = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) { input('jump'); return; }
    if (Math.abs(dx) > Math.abs(dy)) input(dx > 0 ? 'right' : 'left');
    else input(dy > 0 ? 'slide' : 'jump');
  };

  const cycleQuality = () => {
    setQuality((q) => (q === 'high' ? 'medium' : q === 'medium' ? 'low' : 'high'));
  };

  const heart = (filled) => (
    <svg width="18" height="16" viewBox="0 0 24 22" aria-hidden="true">
      <path
        d="M12 21C6 16.5 2 12.8 2 8.6 2 5.2 4.6 2.8 7.7 2.8c1.8 0 3.4 1 4.3 2.5.9-1.5 2.5-2.5 4.3-2.5 3.1 0 5.7 2.4 5.7 5.8 0 4.2-4 7.9-10 12.4z"
        fill={filled ? '#ff4757' : 'rgba(120,90,80,0.22)'}
        stroke={filled ? '#d92b3a' : 'rgba(120,90,80,0.35)'} strokeWidth="1.2"
      />
    </svg>
  );

  const FONT = "'Fredoka','Outfit',system-ui,sans-serif";
  const pill = {
    display: 'inline-flex', alignItems: 'center', gap: 6,
    background: 'rgba(255,255,255,0.94)', color: '#37474f',
    borderRadius: 999, padding: '5px 13px', fontWeight: 600, fontSize: 13.5,
    boxShadow: '0 3px 0 rgba(214,140,110,0.55), 0 8px 20px rgba(160,90,70,0.18)',
    whiteSpace: 'nowrap',
  };
  const overlayBtn = {
    border: 'none', background: 'linear-gradient(180deg,#ff9678,#ff6f52)',
    color: '#fff', borderRadius: 999, padding: '13px 38px', fontWeight: 700,
    fontSize: 17, cursor: 'pointer', fontFamily: FONT, letterSpacing: 0.3,
    boxShadow: '0 5px 0 #d94f38, 0 16px 32px rgba(255,111,82,0.4)',
  };
  const padBtn = {
    width: 56, height: 56, borderRadius: '50%',
    border: 'none',
    background: 'rgba(255,255,255,0.88)', color: '#2aa79b', fontSize: 22,
    fontWeight: 700, cursor: 'pointer', fontFamily: FONT,
    boxShadow: '0 4px 0 rgba(42,167,155,0.55), 0 10px 22px rgba(160,90,70,0.22)',
    backdropFilter: 'blur(4px)',
  };

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 420, display: 'flex',
      flexDirection: 'column',
      background: 'linear-gradient(180deg,#bfe6f7 0%,#ffd9c2 55%,#ffc9b8 100%)',
      color: '#37474f', fontFamily: FONT, overflow: 'hidden',
    }}>
      <style>{`
        @keyframes metroPop { 0% { transform: scale(1.45); } 100% { transform: scale(1); } }
        @keyframes metroFloat { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
        .metro-pop { display: inline-block; animation: metroPop 0.28s ease-out; }
        .metro-float { animation: metroFloat 2.6s ease-in-out infinite; }
      `}</style>
      <div
        ref={mountRef}
        role="application"
        aria-label="Metro Rush 3D endless runner. Arrow keys or swipe: switch lanes, jump barriers, slide under gantries, dodge trains."
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={{
          position: 'relative', flex: 1, minHeight: 380,
          touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
        }}
      >
        {/* Floating pastel HUD pills (no dark bar) */}
        <div style={{
          position: 'absolute', top: 10, left: 10, right: 10, zIndex: 4,
          display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap',
          pointerEvents: 'none',
        }}>
          <span style={{ ...pill, fontSize: 16, fontWeight: 700, padding: '5px 15px' }}>
            <span style={{ color: '#2aa79b' }}>METRO</span>
            <span style={{ color: '#ff6f52' }}>RUSH</span>
            <span style={{
              fontSize: 9.5, fontWeight: 700, color: '#fff', background: '#2bb3a3',
              borderRadius: 6, padding: '2px 6px',
            }}>3D</span>
          </span>
          <span style={pill}>
            Score
            <b style={{ color: '#ff6f52', fontSize: 17 }}>{hud.score.toLocaleString()}</b>
          </span>
          <span style={{ ...pill, background: 'linear-gradient(180deg,#ffe873,#ffd93d)', color: '#7a5200' }}>
            <span aria-hidden="true" style={{
              width: 15, height: 15, borderRadius: '50%', display: 'inline-block',
              background: 'radial-gradient(circle at 35% 32%,#fff3b0,#ffd93d 58%,#f0a51f)',
              border: '2px solid #d98a0b', boxSizing: 'border-box',
            }} />
            <b key={hud.coins} className="metro-pop" style={{ fontSize: 16 }}>{hud.coins}</b>
          </span>
          <span style={pill} aria-label={`${hud.hearts} hearts`}>
            {[0, 1, 2].map((i) => <React.Fragment key={i}>{heart(i < hud.hearts)}</React.Fragment>)}
          </span>
          <span style={pill}>
            <b style={{ color: '#2aa79b', fontSize: 15 }}>{hud.speed}</b> km/h
          </span>
          <span style={{ ...pill, opacity: 0.92 }}>
            Best <b>{Math.max(best, hud.score).toLocaleString()}</b>
          </span>
          <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8, alignItems: 'center' }}>
            <span style={{ ...pill, opacity: hud.fps ? 0.85 : 0, fontSize: 11.5, padding: '4px 10px' }}>
              {hud.fps ? `${hud.fps} fps` : '·'}
            </span>
            <button
              type="button" onClick={cycleQuality}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
              aria-label={`Graphics quality ${QUALITY[quality].label}, tap to change`}
              style={{
                ...pill, border: 'none', cursor: 'pointer', fontFamily: FONT,
                pointerEvents: 'auto', fontSize: 12.5,
              }}
            >
              Quality: <b style={{ color: '#2aa79b' }}>{QUALITY[quality].label}</b>
            </button>
          </span>
        </div>

        {phase !== 'playing' && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center',
            background: 'radial-gradient(circle at 50% 40%, rgba(255,244,230,0.05), rgba(255,183,158,0.38))',
            padding: 20, zIndex: 3,
          }}>
            <div className="metro-float" style={{
              background: 'rgba(255,251,244,0.94)', borderRadius: 30,
              padding: '24px 34px 22px', maxWidth: 500,
              boxShadow: '0 6px 0 rgba(214,140,110,0.5), 0 24px 50px rgba(160,90,70,0.28)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12,
            }}>
              <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.05, letterSpacing: 0.4 }}>
                {phase === 'over' ? (
                  <span style={{ color: '#37474f' }}>End of the <span style={{ color: '#ff6f52' }}>line</span></span>
                ) : (
                  <><span style={{ color: '#2aa79b' }}>METRO</span>{' '}
                  <span style={{ color: '#ff6f52' }}>RUSH</span></>
                )}
              </div>
              <div style={{ fontSize: 15, lineHeight: 1.55, color: '#5d6d74', fontWeight: 500 }}>
                {phase === 'over'
                  ? `Score ${hud.score.toLocaleString()} · ${hud.coins} coins. The same hourly course awaits — beat your room rival.`
                  : 'Sprint the pastel sunset metro: switch lanes, leap barriers, slide under gantries, ride train roofs off the ramps and grab every coin. Same hourly course for the whole room.'}
              </div>
              <button type="button" style={overlayBtn} onClick={start}>
                {phase === 'over' ? 'Run again' : 'Start running'}
              </button>
              <div style={{
                fontSize: 12.5, color: '#2f6f76', fontWeight: 600,
                background: '#e2f5f1', borderRadius: 999, padding: '5px 14px',
              }}>
                ← → lanes · ↑ / Space jump · ↓ slide · swipe on touch
              </div>
            </div>
          </div>
        )}
        {phase === 'playing' && (
          <div style={{
            position: 'absolute', left: 0, right: 0, bottom: 12, zIndex: 3,
            display: 'flex', justifyContent: 'space-between', padding: '0 14px',
            pointerEvents: 'none',
          }}>
            <div style={{ display: 'flex', gap: 10, pointerEvents: 'auto' }}>
              <button type="button" style={padBtn} aria-label="Move left"
                onPointerDown={() => input('left')}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}>←</button>
              <button type="button" style={padBtn} aria-label="Move right"
                onPointerDown={() => input('right')}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}>→</button>
            </div>
            <div style={{ display: 'flex', gap: 10, pointerEvents: 'auto' }}>
              <button type="button" style={{ ...padBtn, color: '#ff6f52' }} aria-label="Slide"
                onPointerDown={() => input('slide')}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}>↓</button>
              <button type="button" style={{ ...padBtn, color: '#ff6f52' }} aria-label="Jump"
                onPointerDown={() => input('jump')}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}>↑</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
