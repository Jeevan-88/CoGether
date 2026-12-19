import React, { useEffect, useRef, useState } from 'react';
import {
  LAGORI, createLagoriState, stepLagori, aimFromDrag, adjustAim,
  trajectoryPoints, tapAt, pressAction, jumpPlayer, duckPlayer,
  neededStone, lagoriShareText,
} from './sevenStonesLogic.js';
import { hourlySeed } from './wave3Logic.js';
import { postGameSync, isTypingTarget } from './builtinGames.js';
import { waveBtn, useBestScore } from './wave3Shared.jsx';
import { sfx, copyResult, isMuted, toggleMuted, muteBtnStyle } from './juice.jsx';

/**
 * Seven Stones Lagori — original CoGether take on the traditional Indian
 * street game (pithu / lagori). Pull back and release to hurl the ball
 * at the stack of seven flat stones; topple 3+ and the rebuild begins:
 * restack all seven, biggest first, while the fielder throws at you.
 * Cartoon street scene painted on canvas 2D — houses, laundry lines,
 * chalk circle, wind flag — no external assets. Hourly seed, so room
 * partners face the same wind and scatter.
 */

const W = LAGORI.width;
const H = LAGORI.height;
const GY = LAGORI.groundY;
const FONT = "'Fredoka', 'Barlow', sans-serif";
// Pastel palette sampled from the cover art: peach / mint / cream houses,
// terracotta roofs, sandy street, teal + coral accents.
const STONE_COLORS = ['#e8836b', '#f2a65a', '#f6c453', '#8fbc94', '#5fb4ad', '#7d9cc4', '#e58bb1'];
const HOUSES = [
  { x: -8, w: 104, h: 128, wall: '#f7cfa5', wallHi: '#ffe3c2', roof: '#d97b54', roofHi: '#eda07a', trim: '#b56545' },
  { x: 92, w: 88, h: 104, wall: '#b5dfd2', wallHi: '#d8f2e7', roof: '#c96f4e', roofHi: '#e2956f', trim: '#4f8a7a' },
  { x: 176, w: 112, h: 148, wall: '#fbe3b9', wallHi: '#fff0d2', roof: '#d97b54', roofHi: '#eda07a', trim: '#b56545' },
  { x: 284, w: 84, h: 112, wall: '#f6cdd3', wallHi: '#fde4e8', roof: '#c96f4e', roofHi: '#e2956f', trim: '#a85d72' },
  { x: 364, w: 118, h: 138, wall: '#c3ddf2', wallHi: '#e2f0fb', roof: '#cf7550', roofHi: '#e89a72', trim: '#5b7fa6' },
  { x: 478, w: 92, h: 108, wall: '#f9dcb4', wallHi: '#ffedcf', roof: '#d97b54', roofHi: '#eda07a', trim: '#b56545' },
  { x: 566, w: 104, h: 144, wall: '#cfe8c0', wallHi: '#e9f6dc', roof: '#c96f4e', roofHi: '#e2956f', trim: '#6b9455' },
  { x: 666, w: 70, h: 116, wall: '#f6cfae', wallHi: '#ffe6cc', roof: '#d97b54', roofHi: '#eda07a', trim: '#b56545' },
];

/** Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour. */
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/** Soft four-point sparkle. */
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

function drawStone(ctx, s, t, highlighted) {
  ctx.save();
  // soft warm ground shadow (fades + shrinks as the stone rises)
  const heightAbove = Math.max(0, GY - (s.y + s.h / 2));
  const shA = Math.max(0.06, 0.30 - heightAbove / 520);
  const sh = ctx.createRadialGradient(s.x, s.y + s.h / 2 + 5, 2, s.x, s.y + s.h / 2 + 5, s.w * 0.58);
  sh.addColorStop(0, `rgba(122,72,32,${shA})`);
  sh.addColorStop(1, 'rgba(122,72,32,0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.ellipse(s.x, s.y + s.h / 2 + 5, s.w * 0.58, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  if (highlighted) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    const glow = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, s.w * 0.95);
    glow.addColorStop(0, `rgba(255,214,90,${0.35 + pulse * 0.25})`);
    glow.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.w * 0.95, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(245,166,35,${0.6 + pulse * 0.4})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + s.h / 2 + 5, s.w * 0.64 + pulse * 5, 10 + pulse * 3, 0, 0, Math.PI * 2);
    ctx.stroke();
    // bouncing chevron + orbiting sparkles
    const cy = s.y - 32 - Math.abs(Math.sin(t * 4.2)) * 9;
    ctx.fillStyle = '#ffb703';
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(s.x - 11, cy);
    ctx.lineTo(s.x + 11, cy);
    ctx.lineTo(s.x, cy + 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = t * 3.2 + (i * Math.PI * 2) / 3;
      sparkle(ctx, s.x + Math.cos(a) * s.w * 0.55, s.y - 6 + Math.sin(a) * 10,
        4.5 + Math.sin(t * 7 + i) * 1.6, '#ffd166', 0.9);
    }
  }
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  const base = STONE_COLORS[s.id];
  // plump oval pebble (cover-style), lit from upper-left
  const grad = ctx.createRadialGradient(-s.w * 0.22, -s.h * 0.55, 3, 0, 0, s.w * 0.72);
  grad.addColorStop(0, shade(base, 0.55));
  grad.addColorStop(0.45, shade(base, 0.18));
  grad.addColorStop(0.82, base);
  grad.addColorStop(1, shade(base, -0.28));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, s.w / 2, s.h / 2 + 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shade(base, -0.38);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // shaded underside rim
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, s.w / 2, s.h / 2 + 1.5, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(90,45,20,0.20)';
  ctx.beginPath();
  ctx.ellipse(0, s.h * 0.62, s.w * 0.52, s.h * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  // glossy top light
  const hi = ctx.createRadialGradient(-s.w * 0.18, -s.h * 0.42, 1, -s.w * 0.18, -s.h * 0.42, s.w * 0.42);
  hi.addColorStop(0, 'rgba(255,255,248,0.85)');
  hi.addColorStop(1, 'rgba(255,255,248,0)');
  ctx.fillStyle = hi;
  ctx.beginPath();
  ctx.ellipse(-s.w * 0.14, -s.h * 0.34, s.w * 0.34, s.h * 0.30, -0.18, 0, Math.PI * 2);
  ctx.fill();
  // speckles (deterministic per stone)
  ctx.fillStyle = 'rgba(90,55,35,0.28)';
  for (let i = 0; i < 6; i++) {
    const sx = -s.w / 2 + 8 + ((s.id * 37 + i * 53) % Math.max(10, s.w - 16));
    const sy = -s.h / 2 + 3 + ((s.id * 19 + i * 29) % (s.h - 5));
    ctx.beginPath();
    ctx.arc(sx, sy, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

function drawBall(ctx, ball, t) {
  if (!ball.active) return;
  // warm motion trail: tapering translucent ghosts + sparkle dust
  ball.trail.forEach((p, i) => {
    const f = (i + 1) / ball.trail.length;
    ctx.fillStyle = `rgba(244,114,82,${f * 0.26})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, ball.r * (0.30 + f * 0.55), 0, Math.PI * 2);
    ctx.fill();
    if (i % 3 === 0) sparkle(ctx, p.x, p.y - ball.r * 0.4, 3.4 * f + 1, '#ffd9a0', f * 0.8);
  });
  const heightAbove = Math.max(0, GY - ball.y);
  const shA = Math.max(0.05, 0.30 - heightAbove / 760);
  const sh = ctx.createRadialGradient(ball.x, GY + 5, 1, ball.x, GY + 5, ball.r * 1.25);
  sh.addColorStop(0, `rgba(122,72,32,${shA})`);
  sh.addColorStop(1, 'rgba(122,72,32,0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.ellipse(ball.x, GY + 5, ball.r * 1.25, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(ball.spin);
  const grad = ctx.createRadialGradient(-ball.r * 0.38, -ball.r * 0.45, 2, 0, 0, ball.r + 2);
  grad.addColorStop(0, '#ffb59d');
  grad.addColorStop(0.45, '#f4603f');
  grad.addColorStop(0.85, '#e23a24');
  grad.addColorStop(1, '#b02a18');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
  ctx.clip();
  // cream equator stripe (cover ball), shaded at the limb
  ctx.strokeStyle = 'rgba(255,243,224,0.95)';
  ctx.lineWidth = ball.r * 0.34;
  ctx.beginPath();
  ctx.ellipse(0, ball.r * 0.08, ball.r * 1.02, ball.r * 0.46, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(120,25,10,0.20)';
  ctx.beginPath();
  ctx.ellipse(ball.r * 0.35, ball.r * 0.75, ball.r * 0.95, ball.r * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(140,35,18,0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
  ctx.stroke();
  // glossy highlight
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(-ball.r * 0.36, -ball.r * 0.48, ball.r * 0.30, ball.r * 0.17, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  void t;
}

/**
 * A cute street kid, cover-style: big head, shaded clothes, rosy cheek.
 * arm: idle | run | aim | carry | windup | throw.
 */
function drawKid(ctx, x, feetY, opts) {
  const {
    dir = 1, shirt = '#f6c453', shorts = '#2a9d8f', skin = '#c98a5a',
    hair = '#3a2a20', moving = false, runPhase = 0, duck = false,
    arm = 'idle', aimAngle = 26, stun = false, blink = false, t = 0,
    ponytail = false, longPants = false, shoe = '#5b8dd9', motif = false,
  } = opts;
  if (blink) ctx.globalAlpha = 0.4;
  const bob = moving ? Math.abs(Math.sin(runPhase)) * 3.5 : Math.sin(t * 2.4 + x) * 1.2;
  const hipY = feetY - (duck ? 30 : 47) - bob;
  const shoulderY = feetY - (duck ? 56 : 83) - bob;
  const headY = feetY - (duck ? 72 : 101) - bob;
  const lean = duck ? dir * 7 : moving ? dir * 4 : 0;
  const headX = x + lean;
  const shoulderX = x + lean * 0.7;
  const skinHi = shade(skin, 0.22);
  const skinLo = shade(skin, -0.18);

  // soft warm shadow
  const sh = ctx.createRadialGradient(x, GY + 6, 2, x, GY + 6, 30);
  sh.addColorStop(0, 'rgba(122,72,32,0.34)');
  sh.addColorStop(1, 'rgba(122,72,32,0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.ellipse(x, GY + 6, 30, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const limb = (x1, y1, x2, y2, width, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  // ponytail behind everything, swinging with the run
  if (ponytail) {
    const sway = moving ? Math.sin(runPhase) * 5 : Math.sin(t * 2.6 + x) * 2.5;
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(headX - dir * 9, headY - 12);
    ctx.quadraticCurveTo(headX - dir * 26, headY - 6 + sway, headX - dir * 24, headY + 16 + sway);
    ctx.quadraticCurveTo(headX - dir * 14, headY + 8, headX - dir * 8, headY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ef6f9c';
    ctx.beginPath();
    ctx.arc(headX - dir * 10, headY - 12, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // legs (back leg slightly darker for depth)
  const swing = moving ? Math.sin(runPhase) * 17 : 7;
  const liftA = moving ? Math.max(0, Math.cos(runPhase)) * 9 : 0;
  const liftB = moving ? Math.max(0, -Math.cos(runPhase)) * 9 : 0;
  const footA = { x: x + swing * dir, y: feetY - liftA };
  const footB = { x: x - swing * dir, y: feetY - liftB };
  if (duck) { footA.x = x + 15 * dir; footB.x = x - 13 * dir; footA.y = feetY; footB.y = feetY; }
  [footB, footA].forEach((foot, i) => {
    const back = i === 0;
    const kneeX = (x + foot.x) / 2 + dir * 3;
    const kneeY = (hipY + foot.y) / 2;
    const pant = back ? shade(shorts, -0.16) : shorts;
    limb(x, hipY, kneeX, kneeY, 11, pant);
    limb(kneeX, kneeY, foot.x, foot.y - 3, longPants ? 9.5 : 8,
      longPants ? pant : (back ? skinLo : skin));
    if (!longPants) limb(kneeX, kneeY, kneeX + (foot.x - kneeX) * 0.3,
      kneeY + (foot.y - 3 - kneeY) * 0.3, 10.5, pant); // shorts cuff
    // sneaker: coloured upper, white sole + toe
    ctx.fillStyle = back ? shade(shoe, -0.15) : shoe;
    ctx.beginPath();
    ctx.ellipse(foot.x + dir * 3, foot.y - 3.4, 8.6, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.ellipse(foot.x + dir * 8.5, foot.y - 2.6, 3.6, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    rr(ctx, foot.x + dir * 3 - 8.6, foot.y - 1.8, 17.2, 2.4, 1.2);
    ctx.fill();
  });

  // arms: positions per pose
  const armSwing = moving ? Math.sin(runPhase) * 13 : Math.sin(t * 2.4 + x) * 2;
  let backHand = { x: shoulderX - dir * (10 + armSwing * 0.4), y: shoulderY + 30 };
  let frontHand = { x: shoulderX + dir * (12 - armSwing * 0.4), y: shoulderY + 30 };
  if (arm === 'aim') {
    const rad = (aimAngle * Math.PI) / 180;
    frontHand = {
      x: shoulderX + Math.cos(rad) * 32 * dir,
      y: shoulderY - Math.sin(rad) * 32 + 15,
    };
    backHand = { x: shoulderX - dir * 18, y: shoulderY + 16 };
  } else if (arm === 'carry') {
    frontHand = { x: headX + dir * 14, y: headY - 24 };
    backHand = { x: headX - dir * 14, y: headY - 24 };
  } else if (arm === 'windup') {
    frontHand = { x: shoulderX - dir * 24, y: shoulderY - 26 };
    backHand = { x: shoulderX + dir * 16, y: shoulderY + 22 };
  } else if (arm === 'throw') {
    frontHand = { x: shoulderX + dir * 30, y: shoulderY + 8 };
    backHand = { x: shoulderX - dir * 14, y: shoulderY + 24 };
  } else if (stun) {
    frontHand = { x: shoulderX + dir * 20, y: shoulderY - 14 };
    backHand = { x: shoulderX - dir * 20, y: shoulderY - 10 };
  }
  const drawArm = (hand, back) => {
    limb(shoulderX, shoulderY + 5, hand.x, hand.y, 8, back ? skinLo : skin);
    limb(shoulderX, shoulderY + 5,
      shoulderX + (hand.x - shoulderX) * 0.44,
      shoulderY + 5 + (hand.y - shoulderY - 5) * 0.44, 11,
      back ? shade(shirt, -0.18) : shirt); // sleeve
    ctx.fillStyle = back ? skinLo : skinHi;
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 4.8, 0, Math.PI * 2);
    ctx.fill();
  };
  drawArm(backHand, true);

  // torso: rounded tee with vertical light falloff + side shade
  const torsoGrad = ctx.createLinearGradient(shoulderX - 14, shoulderY, shoulderX + 14, hipY + 6);
  torsoGrad.addColorStop(0, shade(shirt, 0.30));
  torsoGrad.addColorStop(0.55, shirt);
  torsoGrad.addColorStop(1, shade(shirt, -0.20));
  ctx.fillStyle = torsoGrad;
  rr(ctx, shoulderX - 14, shoulderY - 5, 28, hipY - shoulderY + 14, 10);
  ctx.fill();
  ctx.save();
  rr(ctx, shoulderX - 14, shoulderY - 5, 28, hipY - shoulderY + 14, 10);
  ctx.clip();
  ctx.fillStyle = 'rgba(90,45,20,0.14)';
  ctx.fillRect(shoulderX + dir * 6 - (dir < 0 ? 8 : 0), shoulderY - 5, 8, hipY - shoulderY + 14);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(shoulderX - 14, hipY + 3, 28, 3); // hem light
  ctx.restore();
  // collar
  ctx.strokeStyle = shade(shirt, -0.28);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(shoulderX + dir * 2, shoulderY - 5, 6.5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  if (motif) { // little sun + cloud print, like the cover tee
    ctx.fillStyle = '#fff7e0';
    ctx.beginPath();
    ctx.ellipse(shoulderX + dir * 3, shoulderY + 17, 7, 4.2, 0, 0, Math.PI * 2);
    ctx.ellipse(shoulderX + dir * 7, shoulderY + 14.5, 4.6, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.arc(shoulderX - dir * 4, shoulderY + 12, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  drawArm(frontHand, false);

  // head: shaded sphere, ear, hair cap with fringe tufts
  const headGrad = ctx.createRadialGradient(headX - dir * 5, headY - 6, 3, headX, headY, 17);
  headGrad.addColorStop(0, skinHi);
  headGrad.addColorStop(1, skin);
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.arc(headX, headY, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = skinLo;
  ctx.beginPath();
  ctx.arc(headX - dir * 6, headY + 2, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(headX, headY - 2, 15.2, Math.PI * 1.0, Math.PI * 2.02);
  ctx.quadraticCurveTo(headX + dir * 13, headY - 7, headX + dir * 7, headY - 9.5);
  ctx.quadraticCurveTo(headX + dir * 9, headY - 5, headX + dir * 2, headY - 8);
  ctx.quadraticCurveTo(headX - dir * 4, headY - 11, headX - dir * 8, headY - 7.5);
  ctx.quadraticCurveTo(headX - dir * 14, headY - 6, headX - 15.2, headY - 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath(); // top tuft
  ctx.ellipse(headX + dir * 3, headY - 16.5, 6, 4, dir * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,235,210,0.28)'; // hair sheen
  ctx.beginPath();
  ctx.ellipse(headX - dir * 5, headY - 12.5, 6.5, 2.6, -dir * 0.45, 0, Math.PI * 2);
  ctx.fill();
  // face
  ctx.fillStyle = '#33241a';
  ctx.beginPath();
  ctx.ellipse(headX + dir * 7.5, headY + 0.5, 2, 2.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(headX + dir * 8.1, headY - 0.4, 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4a3220';
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(headX + dir * 4.5, headY - 4.6);
  ctx.quadraticCurveTo(headX + dir * 7.5, headY - 6, headX + dir * 10.5, headY - 4.4);
  ctx.stroke();
  ctx.strokeStyle = '#8a4f26';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  if (stun) {
    ctx.arc(headX + dir * 7, headY + 8.5, 3, 0, Math.PI * 2);
  } else {
    ctx.arc(headX + dir * 5.5, headY + 4.5, 5, 0.12 * Math.PI, 0.72 * Math.PI);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,130,110,0.5)';
  ctx.beginPath();
  ctx.ellipse(headX + dir * 10.5, headY + 5.5, 3.8, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  if (stun) {
    for (let i = 0; i < 3; i++) {
      const a = t * 5 + (i * Math.PI * 2) / 3;
      sparkle(ctx, headX + Math.cos(a) * 20, headY - 15 + Math.sin(a) * 5, 5.5, '#ffb703');
    }
  }
  ctx.globalAlpha = 1;
  return { frontHand, headX, headY };
}

function drawScene(ctx, state, t, drag) {
  const horizon = 334;
  // ---- sky: cover pastels, powder blue melting into warm cream ----
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#a8dcf0');
  sky.addColorStop(0.45, '#cdeef2');
  sky.addColorStop(0.78, '#fdeecb');
  sky.addColorStop(1, '#ffe3ba');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, horizon + 2);
  // sun with a wide warm halo
  const sunGlow = ctx.createRadialGradient(622, 62, 6, 622, 62, 150);
  sunGlow.addColorStop(0, 'rgba(255,246,200,0.95)');
  sunGlow.addColorStop(0.28, 'rgba(255,220,150,0.50)');
  sunGlow.addColorStop(1, 'rgba(255,205,130,0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(622, 62, 150, 0, Math.PI * 2);
  ctx.fill();
  const sunCore = ctx.createRadialGradient(614, 54, 3, 622, 62, 28);
  sunCore.addColorStop(0, '#fffbe8');
  sunCore.addColorStop(1, '#ffd98a');
  ctx.fillStyle = sunCore;
  ctx.beginPath();
  ctx.arc(622, 62, 26, 0, Math.PI * 2);
  ctx.fill();
  // puffy clouds with shaded bellies, drifting slowly
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 211 + t * (5 + i * 2)) % (W + 200)) - 100;
    const cy = 40 + i * 30;
    const s = 0.75 + (i % 3) * 0.22;
    ctx.fillStyle = 'rgba(190,215,230,0.55)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 7 * s, 42 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 42 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 26 * s, cy + 5 * s, 27 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 28 * s, cy + 5 * s, 29 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 6 * s, cy - 9 * s, 24 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // birds
  ctx.strokeStyle = 'rgba(90,110,130,0.65)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const bx = ((i * 263 + t * 16) % (W + 80)) - 40;
    const by = 56 + i * 24 + Math.sin(t * 2 + i) * 4;
    const flap = Math.sin(t * 9 + i * 2) * 4;
    ctx.beginPath();
    ctx.moveTo(bx - 8, by + flap);
    ctx.quadraticCurveTo(bx - 2, by - 3, bx, by);
    ctx.quadraticCurveTo(bx + 2, by - 3, bx + 8, by + flap);
    ctx.stroke();
  }
  // hazy lavender hills behind the rooftops
  ctx.fillStyle = 'rgba(178,196,222,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let x = 0; x <= W; x += 36) {
    ctx.lineTo(x, horizon - 118 - 34 * Math.sin(x * 0.008 + 1.4) - 14 * Math.sin(x * 0.021));
  }
  ctx.lineTo(W, horizon);
  ctx.closePath();
  ctx.fill();

  // ---- pastel houses: gradient walls, tiled roofs, shutters, flowers ----
  for (const house of HOUSES) {
    const top = horizon - house.h;
    // soft shadow the house casts on the street edge
    ctx.fillStyle = 'rgba(150,95,50,0.16)';
    ctx.beginPath();
    ctx.ellipse(house.x + house.w / 2 + 8, horizon + 4, house.w * 0.58, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const wall = ctx.createLinearGradient(house.x, top, house.x + house.w, horizon);
    wall.addColorStop(0, house.wallHi);
    wall.addColorStop(0.6, house.wall);
    wall.addColorStop(1, shade(house.wall, -0.13));
    ctx.fillStyle = wall;
    rr(ctx, house.x, top + 14, house.w, house.h - 14, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(120,70,35,0.13)'; // shaded side
    ctx.fillRect(house.x + house.w - 13, top + 14, 13, house.h - 14);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; // sunlit edge
    ctx.fillRect(house.x, top + 14, 3, house.h - 14);
    // terracotta roof with tile rows + ridge highlight
    const roofGrad = ctx.createLinearGradient(0, top - 12, 0, top + 22);
    roofGrad.addColorStop(0, house.roofHi);
    roofGrad.addColorStop(1, house.roof);
    ctx.fillStyle = roofGrad;
    ctx.beginPath();
    ctx.moveTo(house.x - 7, top + 20);
    ctx.quadraticCurveTo(house.x + house.w * 0.25, top - 6, house.x + house.w / 2, top - 11);
    ctx.quadraticCurveTo(house.x + house.w * 0.75, top - 6, house.x + house.w + 7, top + 20);
    ctx.quadraticCurveTo(house.x + house.w / 2, top + 13, house.x - 7, top + 20);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(140,70,40,0.35)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(house.x - 8, top + 4 + i * 7);
      ctx.quadraticCurveTo(house.x + house.w / 2, top - 4 + i * 7, house.x + house.w + 8, top + 4 + i * 7);
      ctx.stroke();
    }
    for (let tx = house.x + 4; tx < house.x + house.w; tx += 13) {
      ctx.beginPath();
      ctx.moveTo(tx, top - 10);
      ctx.lineTo(tx + (tx < house.x + house.w / 2 ? -5 : 5), top + 20);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,240,215,0.8)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(house.x + house.w * 0.3, top - 8.5);
    ctx.quadraticCurveTo(house.x + house.w / 2, top - 12, house.x + house.w * 0.7, top - 8.5);
    ctx.stroke();
    // arched windows with shutters + flower boxes
    const cols = Math.max(1, Math.floor(house.w / 36));
    const rows = Math.max(1, Math.floor(house.h / 50));
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const wx = house.x + 14 + c * 36;
        const wy = top + 34 + r * 46;
        if (wy + 28 > horizon - 42) continue;
        ctx.fillStyle = shade(house.trim, 0.12); // shutters
        rr(ctx, wx - 8, wy + 1, 6, 24, 2);
        ctx.fill();
        rr(ctx, wx + 18, wy + 1, 6, 24, 2);
        ctx.fill();
        ctx.fillStyle = '#fff6e8'; // frame
        rr(ctx, wx - 2.5, wy - 2.5, 21, 29, 8);
        ctx.fill();
        const glass = ctx.createLinearGradient(wx, wy, wx + 16, wy + 24);
        const warm = (c + r + house.x) % 3 === 0;
        glass.addColorStop(0, warm ? '#fff0bc' : '#dff3fb');
        glass.addColorStop(1, warm ? '#f7c873' : '#a8d4e8');
        ctx.fillStyle = glass;
        rr(ctx, wx, wy, 16, 24, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; // glass glint
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(wx + 3, wy + 17);
        ctx.lineTo(wx + 9, wy + 5);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(120,85,55,0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(wx + 8, wy + 1);
        ctx.lineTo(wx + 8, wy + 23);
        ctx.stroke();
        if (r === 0) { // flower box
          ctx.fillStyle = '#a9713f';
          rr(ctx, wx - 3, wy + 25, 22, 6, 2.5);
          ctx.fill();
          const blooms = ['#ef6f9c', '#f6c453', '#e8836b', '#c084fc'];
          for (let b = 0; b < 5; b++) {
            ctx.fillStyle = blooms[(b + c + house.x) % 4];
            ctx.beginPath();
            ctx.arc(wx + 1 + b * 4.2, wy + 24.5 - (b % 2) * 2.4, 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#6fae5e';
          ctx.beginPath();
          ctx.ellipse(wx + 8, wy + 26.5, 9, 2.6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // arched wooden door + step + knob
    const doorX = house.x + house.w / 2 - 11;
    ctx.fillStyle = '#fff6e8';
    rr(ctx, doorX - 3, horizon - 44, 28, 44, 11);
    ctx.fill();
    const doorGrad = ctx.createLinearGradient(doorX, horizon - 42, doorX + 22, horizon);
    doorGrad.addColorStop(0, '#c98a52');
    doorGrad.addColorStop(1, '#96602f');
    ctx.fillStyle = doorGrad;
    rr(ctx, doorX, horizon - 42, 22, 42, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,55,25,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(doorX + 7.3, horizon - 40);
    ctx.lineTo(doorX + 7.3, horizon - 1);
    ctx.moveTo(doorX + 14.6, horizon - 40);
    ctx.lineTo(doorX + 14.6, horizon - 1);
    ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(doorX + 17, horizon - 20, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(160,110,65,0.55)';
    rr(ctx, doorX - 5, horizon - 2, 32, 4.5, 2);
    ctx.fill();
  }
  // bougainvillea spilling over one corner (cover's pink blooms)
  for (let i = 0; i < 26; i++) {
    const bx = 648 + ((i * 37) % 62);
    const by = horizon - 118 + ((i * 53) % 74);
    ctx.fillStyle = i % 3 ? 'rgba(236,110,160,0.9)' : 'rgba(250,160,190,0.9)';
    ctx.beginPath();
    ctx.arc(bx, by, 3.4 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  // white picket fence along the house fronts
  ctx.fillStyle = 'rgba(255,252,244,0.92)';
  for (let fx = 196; fx < 560; fx += 15) {
    if (fx > 320 && fx < 356) continue; // gate gap
    rr(ctx, fx, horizon - 24, 6.5, 24, 3);
    ctx.fill();
  }
  ctx.fillRect(196, horizon - 17, 364, 3.4);
  ctx.fillRect(196, horizon - 8, 364, 3.4);
  // potted plants by the doors
  for (const px of [120, 300, 452, 600]) {
    ctx.fillStyle = '#c46a42';
    ctx.beginPath();
    ctx.moveTo(px - 8, horizon - 13);
    ctx.lineTo(px + 8, horizon - 13);
    ctx.lineTo(px + 6, horizon);
    ctx.lineTo(px - 6, horizon);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5d9c4e';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.42 + Math.sin(t * 1.8 + px + i) * 0.05;
      ctx.beginPath();
      ctx.ellipse(px + Math.cos(a) * 8, horizon - 15 + Math.sin(a) * 8, 7, 3.4, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // utility pole + festive bunting strung across the street
  ctx.strokeStyle = '#8a6a4a';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(338, horizon);
  ctx.lineTo(338, horizon - 168);
  ctx.moveTo(318, horizon - 156);
  ctx.lineTo(358, horizon - 156);
  ctx.stroke();
  const buntCols = ['#ef6f9c', '#5fb4ad', '#f6c453', '#f2a65a', '#8fbc94', '#7d9cc4'];
  const bunting = (x1, y1, x2, y2, sag, phase) => {
    ctx.strokeStyle = 'rgba(110,85,60,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag, x2, y2);
    ctx.stroke();
    const n = Math.floor(Math.abs(x2 - x1) / 26);
    for (let i = 1; i < n; i++) {
      const f = i / n;
      const bx = x1 + (x2 - x1) * f;
      const by = (1 - f) * (1 - f) * y1 + 2 * (1 - f) * f * (Math.max(y1, y2) + sag) + f * f * y2;
      const flutter = Math.sin(t * 3.2 + phase + i * 1.3) * 2.2 + state.wind * 0.045;
      ctx.fillStyle = buntCols[(i + phase) % buntCols.length];
      ctx.beginPath();
      ctx.moveTo(bx - 8, by);
      ctx.lineTo(bx + 8, by);
      ctx.lineTo(bx + flutter, by + 15);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(bx - 8, by);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + flutter, by + 15);
      ctx.closePath();
      ctx.fill();
    }
  };
  bunting(338, horizon - 160, 566, horizon - 138, 30, 0);
  bunting(120, horizon - 132, 338, horizon - 158, 26, 3);
  // leafy trees framing the street (big one right, like the cover)
  const tree = (tx, scale, phase) => {
    ctx.strokeStyle = '#8a5f3d';
    ctx.lineWidth = 11 * scale;
    ctx.beginPath();
    ctx.moveTo(tx, horizon + 2);
    ctx.quadraticCurveTo(tx + 4 * scale, horizon - 52 * scale, tx - 2 * scale, horizon - 92 * scale);
    ctx.stroke();
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    ctx.moveTo(tx, horizon - 58 * scale);
    ctx.quadraticCurveTo(tx - 26 * scale, horizon - 84 * scale, tx - 40 * scale, horizon - 104 * scale);
    ctx.moveTo(tx + 2 * scale, horizon - 66 * scale);
    ctx.quadraticCurveTo(tx + 28 * scale, horizon - 88 * scale, tx + 42 * scale, horizon - 100 * scale);
    ctx.stroke();
    const blobs = [[0, -128, 46], [-40, -106, 32], [40, -108, 34], [-14, -96, 30], [20, -92, 28], [0, -152, 34]];
    for (const [ox, oy, r] of blobs) {
      const sway = Math.sin(t * 1.1 + phase + ox * 0.05) * 1.6;
      const g = ctx.createRadialGradient(
        tx + (ox - r * 0.35) * scale + sway, horizon + (oy - r * 0.4) * scale, 4,
        tx + ox * scale + sway, horizon + oy * scale, r * scale,
      );
      g.addColorStop(0, '#a5d68f');
      g.addColorStop(0.6, '#74b45e');
      g.addColorStop(1, '#4e8a42');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(tx + ox * scale + sway, horizon + oy * scale, r * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    // dappled leaf light
    ctx.fillStyle = 'rgba(255,250,205,0.35)';
    for (let i = 0; i < 9; i++) {
      const lx = tx + (((i * 47 + phase * 31) % 90) - 45) * scale;
      const ly = horizon + (-150 + ((i * 37) % 62)) * scale;
      ctx.beginPath();
      ctx.ellipse(lx, ly, 7 * scale, 4 * scale, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  tree(686, 1.05, 2);
  tree(34, 0.78, 5);
  // rounded bushes along the kerb
  for (const [bx, br] of [[86, 20], [238, 16], [402, 19], [528, 15], [622, 18]]) {
    const g = ctx.createRadialGradient(bx - br * 0.35, horizon - br * 0.9, 3, bx, horizon - br * 0.45, br * 1.25);
    g.addColorStop(0, '#9ccc7e');
    g.addColorStop(1, '#55883f');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, horizon - br * 0.42, br * 1.25, br * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,250,205,0.4)';
    ctx.beginPath();
    ctx.ellipse(bx - br * 0.4, horizon - br * 0.78, br * 0.42, br * 0.24, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- sandy street: warm peach ground with soft texture ----
  const ground = ctx.createLinearGradient(0, horizon, 0, H);
  ground.addColorStop(0, '#f6dcae');
  ground.addColorStop(0.4, '#f2cf9c');
  ground.addColorStop(1, '#e6b57e');
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizon, W, H - horizon);
  // sun-washed light pool in the middle of the street
  const pool = ctx.createRadialGradient(W * 0.52, GY + 18, 30, W * 0.52, GY + 18, 380);
  pool.addColorStop(0, 'rgba(255,244,205,0.55)');
  pool.addColorStop(1, 'rgba(255,244,205,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(0, horizon, W, H - horizon);
  ctx.fillStyle = 'rgba(255,250,230,0.65)';
  ctx.fillRect(0, horizon, W, 3);
  // soft worn patches + long house shadows raking across
  for (let i = 0; i < 9; i++) {
    const px = (i * 137 + 60) % W;
    const py = horizon + 22 + ((i * 41) % (H - horizon - 34));
    ctx.fillStyle = i % 2 ? 'rgba(214,160,100,0.20)' : 'rgba(255,238,200,0.28)';
    ctx.beginPath();
    ctx.ellipse(px, py, 52 + (i % 3) * 22, 10 + (i % 3) * 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(170,105,55,0.10)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(90 + i * 150, horizon + 16, 78, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // speckles, tiny pebbles, fallen petals
  for (let i = 0; i < 90; i++) {
    const px = (i * 97 + 31) % W;
    const py = horizon + 10 + ((i * 53) % (H - horizon - 16));
    ctx.fillStyle = i % 3 ? 'rgba(170,115,60,0.26)' : 'rgba(255,240,210,0.4)';
    ctx.beginPath();
    ctx.ellipse(px, py, 2 + (i % 4), 1.3 + (i % 3) * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 16; i++) {
    const px = (i * 149 + 44) % W;
    const py = horizon + 16 + ((i * 67) % (H - horizon - 24));
    ctx.fillStyle = i % 2 ? 'rgba(244,150,180,0.55)' : 'rgba(255,205,140,0.6)';
    ctx.beginPath();
    ctx.ellipse(px, py, 3.6, 2, i * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  // grass tufts along the kerb, swaying with the wind
  ctx.strokeStyle = '#6fae5e';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const gx = (i * 61 + 18) % W;
    const sway = Math.sin(t * 2.2 + i) * 1.6 + state.wind * 0.02;
    ctx.beginPath();
    ctx.moveTo(gx, horizon + 7);
    ctx.quadraticCurveTo(gx + sway, horizon - 3, gx + sway * 1.6 - 3, horizon - 9);
    ctx.moveTo(gx + 4, horizon + 7);
    ctx.quadraticCurveTo(gx + 4 + sway, horizon - 4, gx + 7 + sway * 1.6, horizon - 10);
    ctx.stroke();
  }
  // drifting dust motes + falling leaves in the sunlight
  for (let i = 0; i < 22; i++) {
    const mx = ((i * 173 + t * (7 + (i % 4) * 3) + state.wind * t * 0.12) % (W + 30) + W + 30) % (W + 30) - 15;
    const my = 120 + ((i * 89) % 250) + Math.sin(t * 0.9 + i * 1.7) * 9;
    ctx.fillStyle = `rgba(255,240,200,${0.25 + 0.3 * Math.abs(Math.sin(t * 1.6 + i))})`;
    ctx.beginPath();
    ctx.arc(mx, my, 1.6 + (i % 3) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 7; i++) {
    const fall = (t * (11 + i * 2.4) + i * 67) % 300;
    const lx = ((i * 211 + Math.sin(t * 1.3 + i * 2.1) * 22 + state.wind * fall * 0.008) % W + W) % W;
    const ly = 66 + fall;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(t * (1 + i * 0.2) + i);
    ctx.fillStyle = i % 2 ? 'rgba(140,195,110,0.8)' : 'rgba(244,170,190,0.8)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // chalk throw line + stack circle
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.moveTo(172, GY - 8);
  ctx.lineTo(172, GY + 34);
  ctx.stroke();
  ctx.setLineDash([]);
  const carrying = state.player.carrying !== null;
  if (carrying) { // glowing target pool while carrying a stone home
    const pulse = 0.5 + 0.5 * Math.sin(t * 7);
    const cg = ctx.createRadialGradient(state.stackX, GY + 5, 6, state.stackX, GY + 5, 78);
    cg.addColorStop(0, `rgba(140,230,160,${0.30 + pulse * 0.18})`);
    cg.addColorStop(1, 'rgba(140,230,160,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(state.stackX, GY + 5, 78, 17, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = carrying
    ? `rgba(74,180,110,${0.7 + 0.3 * Math.sin(t * 7)})`
    : 'rgba(255,255,255,0.9)';
  ctx.lineWidth = carrying ? 4 : 3;
  ctx.beginPath();
  ctx.ellipse(state.stackX, GY + 5, 66, 13, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(state.stackX, GY + 5, 54, 9.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // wind flag
  const flagX = state.stackX - 84;
  ctx.strokeStyle = '#8a6a4a';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(flagX, GY + 2);
  ctx.lineTo(flagX, GY - 118);
  ctx.stroke();
  ctx.fillStyle = '#f6c453';
  ctx.beginPath();
  ctx.arc(flagX, GY - 120, 4.4, 0, Math.PI * 2);
  ctx.fill();
  const windDir = state.wind === 0 ? 1 : Math.sign(state.wind);
  const flagLen = state.wind === 0 ? 15 : 16 + Math.min(30, Math.abs(state.wind) * 0.42);
  const wave = Math.sin(t * (4 + Math.abs(state.wind) * 0.09)) * (state.wind === 0 ? 1.5 : 4.5);
  const flagGrad = ctx.createLinearGradient(flagX, GY - 116, flagX + windDir * flagLen, GY - 100);
  flagGrad.addColorStop(0, '#f2785c');
  flagGrad.addColorStop(1, '#ef6f9c');
  ctx.fillStyle = flagGrad;
  ctx.beginPath();
  ctx.moveTo(flagX, GY - 116);
  ctx.quadraticCurveTo(
    flagX + windDir * flagLen * 0.55, GY - 112 + wave,
    flagX + windDir * flagLen, GY - 106 + wave * 1.4,
  );
  ctx.quadraticCurveTo(
    flagX + windDir * flagLen * 0.5, GY - 100 + wave,
    flagX, GY - 98,
  );
  ctx.closePath();
  ctx.fill();

  // aim preview + drag band
  if (state.phase === 'aim') {
    const pts = trajectoryPoints(state);
    pts.forEach((p, i) => {
      const fade = 1 - i / (pts.length + 2);
      const r = 2.6 + fade * 3;
      const dg = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, 0.5, p.x, p.y, r * 1.9);
      dg.addColorStop(0, `rgba(255,252,238,${0.55 + fade * 0.45})`);
      dg.addColorStop(0.55, `rgba(95,180,173,${0.35 + fade * 0.5})`);
      dg.addColorStop(1, 'rgba(95,180,173,0)');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2);
      ctx.fill();
    });
    if (drag) {
      ctx.strokeStyle = 'rgba(146,90,50,0.85)';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(LAGORI.handX - 8, LAGORI.handY + 10);
      ctx.lineTo(drag.x, drag.y);
      ctx.lineTo(LAGORI.handX + 10, LAGORI.handY - 12);
      ctx.stroke();
      ctx.fillStyle = 'rgba(242,120,92,0.9)';
      ctx.beginPath();
      ctx.arc(drag.x, drag.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // power meter
    const pw = 92;
    const px = 64;
    const py = GY - 148;
    ctx.fillStyle = 'rgba(255,248,232,0.92)';
    rr(ctx, px - 7, py - 20, pw + 14, 40, 13);
    ctx.fill();
    ctx.strokeStyle = 'rgba(214,150,95,0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#6b4226';
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`POWER ${Math.round(state.aim.power * 100)}% · ${Math.round(state.aim.angle)}°`, px, py - 6);
    ctx.fillStyle = 'rgba(180,130,85,0.25)';
    rr(ctx, px, py, pw, 9, 4.5);
    ctx.fill();
    const pGrad = ctx.createLinearGradient(px, 0, px + pw, 0);
    pGrad.addColorStop(0, '#8fbc94');
    pGrad.addColorStop(0.6, '#f6c453');
    pGrad.addColorStop(1, '#f2785c');
    ctx.fillStyle = pGrad;
    rr(ctx, px, py, Math.max(9, pw * state.aim.power), 9, 4.5);
    ctx.fill();
  }

  // stones (loose first, then stack/placed/carried on top)
  const need = state.phase === 'rebuild' ? neededStone(state) : null;
  const ordered = [...state.stones].sort((a, b) => {
    const rank = (s) => (s.state === 'carried' ? 3 : s.state === 'loose' ? 0 : 1 + s.id / 10);
    return rank(a) - rank(b);
  });
  for (const s of ordered) {
    if (s.state !== 'carried') drawStone(ctx, s, t, Boolean(need && s.id === need.id));
  }

  // fielder
  const f = state.fielder;
  const fielderArm = f.mode === 'windup' ? 'windup'
    : f.mode === 'recover' ? 'throw' : 'idle';
  drawKid(ctx, f.x, GY, {
    dir: -1, shirt: '#f4a9c0', shorts: '#9b7ed9', skin: '#b97a4e',
    hair: '#3a2a20', arm: fielderArm, t: t + 2,
    ponytail: true, longPants: true, shoe: '#ef6f9c',
  });
  if (f.mode === 'windup') {
    ctx.fillStyle = '#fff8e8';
    ctx.strokeStyle = 'rgba(214,120,80,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(f.x - 4, GY - 132, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e2543e';
    ctx.font = `700 19px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('!', f.x - 4, GY - 125);
    // ball cocked back in hand
    drawBall(ctx, {
      x: f.x + 8, y: GY - 112, r: LAGORI.ballR, active: true, spin: 0, trail: [],
    }, t);
  } else if (!state.fielderBall.active && state.phase === 'rebuild') {
    drawBall(ctx, {
      x: f.x - 26, y: GY - 52, r: LAGORI.ballR, active: true, spin: 0, trail: [],
    }, t);
  }

  // player
  const p = state.player;
  const inAim = state.phase === 'aim' || state.phase === 'flight'
    || state.phase === 'weak' || state.phase === 'scatter';
  const playerArm = p.carrying !== null ? 'carry'
    : state.phase === 'aim' ? 'aim'
      : p.moving ? 'run' : 'idle';
  drawKid(ctx, inAim ? 118 : p.x, inAim ? GY : p.y, {
    dir: inAim ? 1 : p.dir, shirt: '#f6c453', shorts: '#2a9d8f',
    skin: '#c98a5a', hair: '#3a2a20', arm: playerArm, motif: true, shoe: '#5b8dd9',
    aimAngle: state.aim.angle, moving: !inAim && p.moving,
    runPhase: p.runPhase, duck: !inAim && p.duck, stun: p.stun > 0,
    blink: p.invuln > 0 && Math.floor(t * 12) % 2 === 0, t,
  });
  // carried stone above the head
  if (p.carrying !== null) drawStone(ctx, state.stones[p.carrying], t, false);
  // ball in hand while aiming
  if (state.phase === 'aim') {
    drawBall(ctx, {
      x: LAGORI.handX, y: LAGORI.handY, r: LAGORI.ballR,
      active: true, spin: 0, trail: [],
    }, t);
  }
  drawBall(ctx, state.ball, t);
  drawBall(ctx, state.fielderBall, t);

  // particles: soft dust puffs with sparkle glints on top
  for (const fx of state.fx) {
    const fade = Math.max(0, 1 - fx.life / fx.maxLife);
    const r = fx.size * (0.6 + (1 - fade) * 1.5);
    const pg = ctx.createRadialGradient(fx.x, fx.y, 0.5, fx.x, fx.y, r * 1.8);
    pg.addColorStop(0, fx.color);
    pg.addColorStop(1, 'rgba(255,240,215,0)');
    ctx.globalAlpha = fade * 0.75;
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, r * 1.8, 0, Math.PI * 2);
    ctx.fill();
    if (fx.size > 3.2) sparkle(ctx, fx.x, fx.y - r * 0.4, r * 0.9, '#fff3cf', fade);
  }
  ctx.globalAlpha = 1;
  // gentle warm vignette to seat the scene
  const vig = ctx.createRadialGradient(W / 2, H * 0.42, H * 0.42, W / 2, H * 0.5, W * 0.72);
  vig.addColorStop(0, 'rgba(255,190,110,0)');
  vig.addColorStop(1, 'rgba(150,85,40,0.16)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // message banner
  if (state.messageTime > 0 && state.message) {
    ctx.font = `600 17px ${FONT}`;
    const tw = Math.min(W - 40, ctx.measureText(state.message).width + 34);
    const bx = (W - tw) / 2;
    ctx.fillStyle = 'rgba(255,248,232,0.94)';
    rr(ctx, bx, 14, tw, 36, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242,166,90,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#6b4226';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, W / 2, 37, tw - 22);
  }
}

function snapshot(state) {
  return {
    phase: state.phase,
    round: state.round,
    cleared: state.cleared,
    score: state.score,
    hearts: state.hearts,
    attempts: state.attempts,
    placed: state.placed,
    carrying: state.player.carrying !== null,
    timeLeft: Math.ceil(state.timeLeft),
    timeFrac: Math.round((state.timeLeft / state.cfg.time) * 50) / 50,
    wind: Math.round(state.wind),
    over: state.over,
    won: state.won,
  };
}

const PHASE_HINT = {
  aim: 'Pull back anywhere and release to throw — topple 3+ stones!',
  flight: 'Come on, come on…',
  weak: 'Not enough stones down!',
  scatter: 'Lagori! Get in there and restack!',
  rebuild: 'Tap the glowing stone, then the chalk circle. Dodge the fielder!',
  roundEnd: 'Catch your breath…',
  over: 'Game over',
};

const pastelBtn = {
  ...waveBtn, fontFamily: FONT, fontWeight: 600, color: '#6b4226',
  background: 'linear-gradient(180deg,#fff8e8,#ffe9c9)',
  border: '2px solid rgba(214,150,95,0.55)',
  boxShadow: '0 3px 0 rgba(180,110,60,0.40)',
};
const mutePastel = {
  ...muteBtnStyle, fontFamily: FONT, fontWeight: 600, color: '#6b4226',
  background: 'rgba(255,248,232,0.9)',
  border: '2px solid rgba(214,150,95,0.5)',
  boxShadow: '0 2px 0 rgba(180,110,60,0.35)',
};
const chip = {
  background: 'rgba(255,248,232,0.85)', border: '2px solid rgba(214,150,95,0.4)',
  borderRadius: 999, padding: '4px 13px', boxShadow: '0 2px 0 rgba(180,110,60,0.25)',
};

export default function SevenStones() {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);
  if (!stateRef.current) stateRef.current = createLagoriState(hourlySeed());
  const [started, setStarted] = useState(false);
  const startedRef = useRef(false);
  const [hud, setHud] = useState(() => snapshot(stateRef.current));
  const hudKeyRef = useRef(JSON.stringify(snapshot(stateRef.current)));
  const [best, recordBest] = useBestScore('cogether_best_seven-stones');
  const [muted, setMuted] = useState(isMuted());
  const [copied, setCopied] = useState(false);
  const inputRef = useRef({ left: false, right: false, duck: false });
  const dragRef = useRef(null);
  const overSyncRef = useRef(false);
  const lastThudRef = useRef(0);

  const syncHud = () => {
    const snap = snapshot(stateRef.current);
    const key = JSON.stringify(snap);
    if (key !== hudKeyRef.current) {
      hudKeyRef.current = key;
      setHud(snap);
    }
  };

  const handleEvents = (events) => {
    const now = performance.now();
    for (const e of events) {
      if (e === 'throw' || e === 'fielder-throw') sfx.whoosh();
      else if (e === 'hit-stack') { sfx.stamp(); sfx.pop(3); }
      else if (e === 'scatter' || e === 'rebuild') sfx.chime(2);
      else if (e === 'weak' || e === 'miss' || e === 'wrong-stone') sfx.buzz();
      else if (e === 'pickup') sfx.pop(stateRef.current.placed);
      else if (e === 'place') { sfx.stamp(); sfx.blip(stateRef.current.placed + 1); }
      else if (e === 'player-hit') { sfx.buzz(); sfx.thud(); }
      else if (e === 'fielder-windup') sfx.blip(7);
      else if (e === 'jump') sfx.whoosh();
      else if (e === 'round-win') sfx.fanfare();
      else if (e === 'round-fail') sfx.buzz();
      else if (e === 'round-start') sfx.chime(1);
      else if (e === 'over') {
        if (stateRef.current.won) sfx.fanfare();
        else sfx.buzz();
      } else if ((e === 'bounce' || e === 'stone-bounce') && now - lastThudRef.current > 140) {
        lastThudRef.current = now;
        sfx.thud();
      }
    }
    if (events.includes('over') && !overSyncRef.current) {
      overSyncRef.current = true;
      recordBest(stateRef.current.score);
      postGameSync({
        score: stateRef.current.score, over: true, won: stateRef.current.won,
      });
    }
    syncHud();
  };
  const handleEventsRef = useRef(handleEvents);
  handleEventsRef.current = handleEvents;

  useEffect(() => { postGameSync({ score: hud.score }); }, [hud.score]);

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
      const state = stateRef.current;
      if (startedRef.current) {
        const events = stepLagori(state, dt, inputRef.current);
        if (events.length) handleEventsRef.current(events);
        else handleEventsRef.current([]);
      }
      const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 11 : 0;
      const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 8 : 0;
      ctx.setTransform(2, 0, 0, 2, shakeX * 2, shakeY * 2);
      ctx.clearRect(-12, -12, W + 24, H + 24);
      drawScene(ctx, state, t, dragRef.current);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const startGame = () => {
    startedRef.current = true;
    setStarted(true);
    sfx.chime(1);
    postGameSync({ score: stateRef.current.score });
  };

  const restart = () => {
    stateRef.current = createLagoriState(hourlySeed());
    overSyncRef.current = false;
    dragRef.current = null;
    inputRef.current = { left: false, right: false, duck: false };
    hudKeyRef.current = '';
    syncHud();
    startedRef.current = true;
    setStarted(true);
    setCopied(false);
    postGameSync({ score: 0 });
    sfx.chime(1);
  };
  const restartRef = useRef(restart);
  restartRef.current = restart;
  const startRef = useRef(startGame);
  startRef.current = startGame;

  useEffect(() => {
    const onKeyDown = (e) => {
      if (isTypingTarget(e)) return;
      const state = stateRef.current;
      const key = e.key;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(key)) {
        e.preventDefault();
      }
      if (!startedRef.current) {
        if (key === 'Enter' || key === ' ') startRef.current();
        return;
      }
      if (state.over) {
        if (key === 'Enter' || key === ' ') restartRef.current();
        return;
      }
      if (state.phase === 'aim') {
        if (key === 'ArrowLeft' || key === 'a' || key === 'A') adjustAim(state, 0, -0.04);
        else if (key === 'ArrowRight' || key === 'd' || key === 'D') adjustAim(state, 0, 0.04);
        else if (key === 'ArrowUp' || key === 'w' || key === 'W') adjustAim(state, 2, 0);
        else if (key === 'ArrowDown' || key === 's' || key === 'S') adjustAim(state, -2, 0);
        else if ((key === ' ' || key === 'Enter') && !e.repeat) {
          handleEventsRef.current(pressAction(state));
        }
        return;
      }
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') inputRef.current.left = true;
      else if (key === 'ArrowRight' || key === 'd' || key === 'D') inputRef.current.right = true;
      else if (key === 'ArrowDown' || key === 's' || key === 'S') inputRef.current.duck = true;
      else if ((key === 'ArrowUp' || key === 'w' || key === 'W') && !e.repeat) {
        handleEventsRef.current(jumpPlayer(state));
      } else if ((key === ' ' || key === 'Enter') && !e.repeat) {
        handleEventsRef.current(pressAction(state));
      }
    };
    const onKeyUp = (e) => {
      const key = e.key;
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') inputRef.current.left = false;
      else if (key === 'ArrowRight' || key === 'd' || key === 'D') inputRef.current.right = false;
      else if (key === 'ArrowDown' || key === 's' || key === 'S') inputRef.current.duck = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const pointerPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const onPointerDown = (e) => {
    if (!startedRef.current || stateRef.current.over) return;
    const pos = pointerPos(e);
    const state = stateRef.current;
    if (state.phase === 'aim') {
      dragRef.current = pos;
      const aim = aimFromDrag(pos.x, pos.y);
      if (aim) state.aim = aim;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    } else if (state.phase === 'rebuild') {
      handleEvents(tapAt(state, pos.x, pos.y));
    }
  };
  const onPointerMove = (e) => {
    if (!dragRef.current || stateRef.current.phase !== 'aim') return;
    const pos = pointerPos(e);
    dragRef.current = pos;
    const aim = aimFromDrag(pos.x, pos.y);
    if (aim) stateRef.current.aim = aim;
  };
  const onPointerUp = (e) => {
    if (!dragRef.current) return;
    const pos = pointerPos(e);
    const dist = Math.hypot(LAGORI.handX - pos.x, LAGORI.handY - pos.y);
    dragRef.current = null;
    if (stateRef.current.phase === 'aim' && dist > 34) {
      handleEvents(pressAction(stateRef.current));
    }
  };

  const holdBtn = (field) => ({
    onPointerDown: (e) => { e.preventDefault(); inputRef.current[field] = true; },
    onPointerUp: () => { inputRef.current[field] = false; },
    onPointerLeave: () => { inputRef.current[field] = false; },
    onPointerCancel: () => { inputRef.current[field] = false; },
    onContextMenu: (e) => e.preventDefault(),
  });

  const share = async () => {
    const ok = await copyResult(lagoriShareText(stateRef.current));
    setCopied(ok);
  };

  const windLabel = hud.wind === 0
    ? 'calm'
    : `${hud.wind > 0 ? '→' : '←'} ${Math.abs(hud.wind) > 46 ? 'strong' : 'breeze'}`;
  const showOverlay = !started || hud.over;

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 460, display: 'flex',
      flexDirection: 'column', alignItems: 'center', gap: 10, padding: 14,
      boxSizing: 'border-box', color: '#6b4226', fontFamily: FONT,
      background: 'linear-gradient(180deg,#cdeef2 0%,#fdeecb 46%,#f6dcae 100%)',
    }}>
      <div style={{
        display: 'flex', gap: 16, alignItems: 'baseline', flexWrap: 'wrap',
        justifyContent: 'center', fontSize: 14,
      }}>
        <span style={{ fontSize: 25, fontWeight: 700, color: '#2a9d8f', letterSpacing: 0.2 }}>
          Seven Stones <span style={{ color: '#f2785c' }}>Lagori</span>
        </span>
        <span style={chip}>Round <b style={{ color: '#e07b39', fontSize: 18 }}>{hud.round}</b></span>
        <span style={chip}>Score <b style={{ color: '#e2543e', fontSize: 18 }}>{hud.score.toLocaleString()}</b></span>
        <span aria-label={`${hud.hearts} hearts left`} style={{ ...chip, fontSize: 17, letterSpacing: 2 }}>
          {[0, 1, 2].map((i) => (
            <span key={i} style={{ color: i < hud.hearts ? '#ef5d6b' : 'rgba(160,110,70,0.28)' }}>♥</span>
          ))}
        </span>
        {(hud.phase === 'aim' || hud.phase === 'flight' || hud.phase === 'weak') && (
          <span style={chip}>Throws <b style={{ color: '#2a9d8f', fontSize: 16 }}>
            {'●'.repeat(Math.max(0, hud.attempts))}{'○'.repeat(Math.max(0, 3 - hud.attempts))}
          </b></span>
        )}
        {(hud.phase === 'rebuild' || hud.phase === 'scatter') && (
          <span style={chip}>Stones <b style={{ color: '#4a9e5c', fontSize: 18 }}>{hud.placed}/7</b></span>
        )}
        <span style={chip}>Wind {windLabel}</span>
        <span style={chip}>Best {Math.max(best, hud.score).toLocaleString()}</span>
        <button
          type="button" style={mutePastel}
          onClick={() => setMuted(toggleMuted())}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        >
          {muted ? '🔇 Sound' : '🔊 Sound'}
        </button>
        <button type="button" style={mutePastel} onClick={restart}>
          ↻ Restart
        </button>
      </div>

      {hud.phase === 'rebuild' && started && !hud.over && (
        <div style={{
          width: 'min(94vw, 760px)', display: 'flex', alignItems: 'center', gap: 10,
          fontSize: 13, fontWeight: 800,
        }}>
          <span style={{ color: hud.timeLeft <= 8 ? '#e2543e' : '#e07b39', minWidth: 34 }}>
            ⏱ {hud.timeLeft}s
          </span>
          <div style={{
            flex: 1, height: 12, borderRadius: 999,
            background: 'rgba(255,248,232,0.85)', overflow: 'hidden',
            border: '2px solid rgba(214,150,95,0.45)', boxSizing: 'border-box',
          }}>
            <div style={{
              width: `${Math.max(0, Math.min(100, hud.timeFrac * 100))}%`,
              height: '100%', borderRadius: 999,
              background: hud.timeLeft <= 8
                ? 'linear-gradient(90deg,#ef5d6b,#f2a65a)'
                : 'linear-gradient(90deg,#8fbc94,#f6c453)',
              transition: 'width 120ms linear',
            }} />
          </div>
          <span>{hud.carrying ? 'Carrying — to the circle!' : 'Fetch the glowing stone'}</span>
        </div>
      )}

      <div style={{
        position: 'relative', width: 'min(94vw, 760px)', borderRadius: 22,
        overflow: 'hidden', border: '3px solid rgba(255,248,232,0.95)',
        boxShadow: '0 18px 40px rgba(160,95,45,0.35), 0 4px 0 rgba(214,150,95,0.45)',
        touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
      }}>
        <canvas
          ref={canvasRef} width={W * 2} height={H * 2}
          role="img"
          aria-label="Seven Stones Lagori. Pull back and release to throw the ball at the stone stack, then tap stones to restack them while dodging the fielder."
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { dragRef.current = null; }}
          style={{ display: 'block', width: '100%', height: 'auto', cursor: 'pointer' }}
        />
        {showOverlay && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 10, textAlign: 'center',
            background: 'radial-gradient(circle at 50% 42%, rgba(255,248,232,0.10), rgba(255,227,186,0.62))',
            padding: 18,
          }}>
            <div style={{ fontSize: 34, fontWeight: 700, color: '#2a7d74', textShadow: '0 2px 0 rgba(255,255,255,0.9), 0 6px 22px rgba(255,240,210,0.9)' }}>
              {hud.over
                ? (hud.won ? '🏆 Lagori champion!' : 'Tagged out!')
                : 'Seven Stones Lagori'}
            </div>
            <div style={{
              maxWidth: 470, fontSize: 15, lineHeight: 1.55, fontWeight: 500, color: '#6b4226',
              background: 'rgba(255,248,232,0.82)', borderRadius: 16, padding: '10px 16px',
              border: '2px solid rgba(214,150,95,0.4)',
            }}>
              {hud.over
                ? `${hud.cleared} round${hud.cleared === 1 ? '' : 's'} cleared · score ${hud.score.toLocaleString()} · best ${Math.max(best, hud.score).toLocaleString()}.`
                : 'The street classic: pull back and release to knock the 7-stone stack down, then restack every stone, biggest first — while the fielder hurls the ball at you. Clear 5 rounds to be Lagori champion!'}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button type="button" style={pastelBtn} onClick={hud.over ? restart : startGame}>
                {hud.over ? 'Play again' : '▶ Start throwing'}
              </button>
              {hud.over && (
                <button type="button" style={pastelBtn} onClick={share}>
                  {copied ? '✓ Copied!' : 'Share result'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div style={{ fontSize: 13.5, fontWeight: 700, textAlign: 'center', minHeight: 18 }}>
        {started && !hud.over ? PHASE_HINT[hud.phase] : 'Drag to aim · arrows + Space work too'}
      </div>

      {started && !hud.over && hud.phase === 'aim' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" style={pastelBtn} aria-label="Lower angle"
            onClick={() => adjustAim(stateRef.current, -2, 0)}>Angle −</button>
          <button type="button" style={pastelBtn} aria-label="Raise angle"
            onClick={() => adjustAim(stateRef.current, 2, 0)}>Angle +</button>
          <button type="button" style={pastelBtn} aria-label="Less power"
            onClick={() => adjustAim(stateRef.current, 0, -0.05)}>Power −</button>
          <button type="button" style={pastelBtn} aria-label="More power"
            onClick={() => adjustAim(stateRef.current, 0, 0.05)}>Power +</button>
          <button type="button" style={{ ...pastelBtn, background: 'linear-gradient(180deg,#f78d6b,#f2603f)', color: '#fff8e8', border: '2px solid rgba(190,70,40,0.6)' }}
            onClick={() => handleEvents(pressAction(stateRef.current))}>
            🎯 Throw!
          </button>
        </div>
      )}
      {started && !hud.over && hud.phase === 'rebuild' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" style={pastelBtn} aria-label="Run left (hold)" {...holdBtn('left')}>
            ◀ Run
          </button>
          <button type="button" style={pastelBtn} aria-label="Run right (hold)" {...holdBtn('right')}>
            Run ▶
          </button>
          <button type="button" style={pastelBtn} aria-label="Jump"
            onPointerDown={(e) => { e.preventDefault(); handleEvents(jumpPlayer(stateRef.current)); }}>
            ⬆ Jump
          </button>
          <button type="button" style={pastelBtn} aria-label="Duck (hold)" {...holdBtn('duck')}>
            ⬇ Duck
          </button>
          <button type="button" style={{ ...pastelBtn, background: 'linear-gradient(180deg,#7cc48a,#4a9e5c)', color: '#fff8e8', border: '2px solid rgba(60,130,75,0.6)' }}
            onClick={() => handleEvents(pressAction(stateRef.current))}>
            {hud.carrying ? '🪨 Place stone' : '🪨 Fetch stone'}
          </button>
        </div>
      )}
      <div style={{ fontSize: 12.5, opacity: 0.8, textAlign: 'center', fontWeight: 500 }}>
        Aim: drag / ←→ power / ↑↓ angle / Space throw · Rebuild: tap stone &amp; circle,
        ←→ or A/D run, W jump, S duck, Space pick/place · each round: farther stack,
        wind, faster fielder
      </div>
    </div>
  );
}
