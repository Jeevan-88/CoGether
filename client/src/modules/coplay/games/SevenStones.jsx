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
const STONE_COLORS = ['#FF5A5A', '#FF8A3D', '#FFC93D', '#7CFC9A', '#38BDF8', '#818CF8', '#FF7AB6'];
const HOUSES = [
  { x: -8, w: 104, h: 128, wall: '#f2c99b', roof: '#b5542f' },
  { x: 92, w: 88, h: 104, wall: '#a8d8c8', roof: '#3f7d6b' },
  { x: 176, w: 112, h: 148, wall: '#f6dfae', roof: '#c46a35' },
  { x: 284, w: 84, h: 112, wall: '#e8b4c4', roof: '#8a4a63' },
  { x: 364, w: 118, h: 138, wall: '#bcd6f2', roof: '#46689c' },
  { x: 478, w: 92, h: 108, wall: '#f2d49b', roof: '#a85a2c' },
  { x: 566, w: 104, h: 144, wall: '#c9e4b8', roof: '#557d3f' },
  { x: 666, w: 70, h: 116, wall: '#f0c4a8', roof: '#9c4a34' },
];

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
  // ground shadow
  const heightAbove = Math.max(0, GY - (s.y + s.h / 2));
  ctx.fillStyle = `rgba(60,35,15,${Math.max(0.08, 0.34 - heightAbove / 420)})`;
  ctx.beginPath();
  ctx.ellipse(s.x, s.y + s.h / 2 + 4, s.w * 0.52, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (highlighted) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    ctx.strokeStyle = `rgba(255,229,0,${0.55 + pulse * 0.45})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + s.h / 2 + 4, s.w * 0.62 + pulse * 5, 9 + pulse * 3, 0, 0, Math.PI * 2);
    ctx.stroke();
    // bouncing chevron
    const cy = s.y - 30 - Math.abs(Math.sin(t * 4.2)) * 9;
    ctx.fillStyle = '#FFE500';
    ctx.strokeStyle = 'rgba(90,55,0,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(s.x - 10, cy);
    ctx.lineTo(s.x + 10, cy);
    ctx.lineTo(s.x, cy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  const grad = ctx.createLinearGradient(0, -s.h / 2, 0, s.h / 2);
  grad.addColorStop(0, '#cfc4b4');
  grad.addColorStop(0.35, '#a89a86');
  grad.addColorStop(1, '#776a58');
  rr(ctx, -s.w / 2, -s.h / 2, s.w, s.h, 6);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(62,50,38,0.85)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // painted festival stripe, one colour per stone
  ctx.fillStyle = STONE_COLORS[s.id];
  ctx.globalAlpha = 0.9;
  rr(ctx, -s.w / 2 + 3, -2.4, s.w - 6, 4.8, 2.4);
  ctx.fill();
  ctx.globalAlpha = 1;
  // top light + speckles (deterministic per stone)
  ctx.fillStyle = 'rgba(255,250,235,0.75)';
  rr(ctx, -s.w / 2 + 4, -s.h / 2 + 1.4, s.w - 8, 2.6, 1.3);
  ctx.fill();
  ctx.fillStyle = 'rgba(70,58,44,0.5)';
  for (let i = 0; i < 5; i++) {
    const sx = -s.w / 2 + 8 + ((s.id * 37 + i * 53) % Math.max(10, s.w - 16));
    const sy = -s.h / 2 + 3 + ((s.id * 19 + i * 29) % (s.h - 5));
    ctx.beginPath();
    ctx.arc(sx, sy, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBall(ctx, ball, t) {
  if (!ball.active) return;
  ball.trail.forEach((p, i) => {
    ctx.fillStyle = `rgba(255,90,90,${(i / ball.trail.length) * 0.22})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, ball.r * (0.35 + (i / ball.trail.length) * 0.5), 0, Math.PI * 2);
    ctx.fill();
  });
  const heightAbove = Math.max(0, GY - ball.y);
  ctx.fillStyle = `rgba(60,35,15,${Math.max(0.06, 0.32 - heightAbove / 700)})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, GY + 4, ball.r * 0.95, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(ball.x, ball.y);
  ctx.rotate(ball.spin);
  const grad = ctx.createRadialGradient(-4, -5, 2, 0, 0, ball.r + 2);
  grad.addColorStop(0, '#ff9d8a');
  grad.addColorStop(0.55, '#f0442e');
  grad.addColorStop(1, '#b42318');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, ball.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,20,10,0.7)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,246,230,0.9)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, ball.r * 0.62, 0.4, Math.PI - 0.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, ball.r * 0.62, Math.PI + 0.4, Math.PI * 2 - 0.4);
  ctx.stroke();
  ctx.restore();
  void t;
}

/**
 * A cartoon street kid. arm: idle | run | aim | carry | windup | throw.
 */
function drawKid(ctx, x, feetY, opts) {
  const {
    dir = 1, shirt = '#0ea5a4', shorts = '#334155', skin = '#b97a4e',
    hair = '#2b2118', moving = false, runPhase = 0, duck = false,
    arm = 'idle', aimAngle = 26, stun = false, blink = false, t = 0,
  } = opts;
  if (blink) ctx.globalAlpha = 0.4;
  const bob = moving ? Math.abs(Math.sin(runPhase)) * 3.5 : Math.sin(t * 2.4 + x) * 1.2;
  const hipY = feetY - (duck ? 30 : 47) - bob;
  const shoulderY = feetY - (duck ? 56 : 83) - bob;
  const headY = feetY - (duck ? 70 : 98) - bob;
  const lean = duck ? dir * 7 : moving ? dir * 4 : 0;
  const headX = x + lean;
  const shoulderX = x + lean * 0.7;

  // shadow
  ctx.fillStyle = 'rgba(60,35,15,0.32)';
  ctx.beginPath();
  ctx.ellipse(x, GY + 5, 24, 5.5, 0, 0, Math.PI * 2);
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

  // legs
  const swing = moving ? Math.sin(runPhase) * 17 : 7;
  const liftA = moving ? Math.max(0, Math.cos(runPhase)) * 9 : 0;
  const liftB = moving ? Math.max(0, -Math.cos(runPhase)) * 9 : 0;
  const footA = { x: x + swing * dir, y: feetY - liftA };
  const footB = { x: x - swing * dir, y: feetY - liftB };
  if (duck) { footA.x = x + 15 * dir; footB.x = x - 13 * dir; footA.y = feetY; footB.y = feetY; }
  for (const foot of [footB, footA]) {
    const kneeX = (x + foot.x) / 2 + dir * 3;
    const kneeY = (hipY + foot.y) / 2;
    limb(x, hipY, kneeX, kneeY, 10, shorts);
    limb(kneeX, kneeY, foot.x, foot.y - 2, 7.5, skin);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(foot.x + dir * 3, foot.y - 2, 8, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shirt;
    ctx.fillRect(foot.x + dir * 3 - 8, foot.y - 3.4, 16, 2);
  }

  // back arm (behind torso)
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
    frontHand = { x: headX + dir * 13, y: headY - 22 };
    backHand = { x: headX - dir * 13, y: headY - 22 };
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
  limb(shoulderX, shoulderY + 4, backHand.x, backHand.y, 7.5, skin);
  limb(shoulderX, shoulderY + 4,
    shoulderX + (backHand.x - shoulderX) * 0.42,
    shoulderY + 4 + (backHand.y - shoulderY - 4) * 0.42, 10, shirt);

  // torso
  const torsoGrad = ctx.createLinearGradient(0, shoulderY, 0, hipY + 6);
  torsoGrad.addColorStop(0, shirt);
  torsoGrad.addColorStop(1, shirt);
  ctx.fillStyle = torsoGrad;
  rr(ctx, shoulderX - 13, shoulderY - 4, 26, hipY - shoulderY + 12, 9);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(shoulderX - 13, hipY - 4, 26, 4);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(shoulderX + 6, shoulderY - 4, 7, hipY - shoulderY + 12);

  // front arm
  limb(shoulderX, shoulderY + 4, frontHand.x, frontHand.y, 7.5, skin);
  limb(shoulderX, shoulderY + 4,
    shoulderX + (frontHand.x - shoulderX) * 0.42,
    shoulderY + 4 + (frontHand.y - shoulderY - 4) * 0.42, 10, shirt);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(frontHand.x, frontHand.y, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(backHand.x, backHand.y, 4.6, 0, Math.PI * 2);
  ctx.fill();

  // head
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(headX, headY, 13.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(headX, headY - 1.5, 13.6, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(headX + dir * 4, headY - 9, headX - dir * 2, headY - 6.5);
  ctx.quadraticCurveTo(headX - dir * 8, headY - 9, headX - 13.4, headY - 2.5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(headX + dir * 5, headY - 14.5, 4.6, 0, Math.PI * 2);
  ctx.fill();
  // face
  ctx.fillStyle = '#2b2118';
  ctx.beginPath();
  ctx.arc(headX + dir * 6.5, headY + 0.5, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7c4a21';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (stun) {
    ctx.arc(headX + dir * 6, headY + 8, 3, 0, Math.PI * 2);
  } else {
    ctx.arc(headX + dir * 5, headY + 4.5, 4.6, 0.15 * Math.PI, 0.75 * Math.PI);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,120,110,0.45)';
  ctx.beginPath();
  ctx.arc(headX + dir * 9.5, headY + 5, 3.2, 0, Math.PI * 2);
  ctx.fill();
  if (stun) {
    ctx.fillStyle = '#FFE500';
    ctx.font = '900 13px Barlow, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = t * 5 + (i * Math.PI * 2) / 3;
      ctx.fillText('★', headX + Math.cos(a) * 19, headY - 14 + Math.sin(a) * 5);
    }
  }
  ctx.globalAlpha = 1;
  return { frontHand, headX, headY };
}

function drawScene(ctx, state, t, drag) {
  const horizon = 334;
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#6fc3e7');
  sky.addColorStop(0.55, '#bfe6f2');
  sky.addColorStop(0.85, '#fde9c4');
  sky.addColorStop(1, '#ffd9a0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, horizon + 2);
  // sun
  const sunGlow = ctx.createRadialGradient(618, 66, 6, 618, 66, 110);
  sunGlow.addColorStop(0, 'rgba(255,244,190,0.95)');
  sunGlow.addColorStop(0.3, 'rgba(255,214,130,0.55)');
  sunGlow.addColorStop(1, 'rgba(255,200,110,0)');
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(618, 66, 110, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(618, 66, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,90,0.8)';
  ctx.lineWidth = 3;
  ctx.stroke();
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 211 + t * (6 + i * 2.5)) % (W + 180)) - 90;
    const cy = 42 + i * 30;
    const s = 0.75 + (i % 3) * 0.22;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 42 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 26 * s, cy + 5 * s, 28 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 28 * s, cy + 5 * s, 30 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // birds
  ctx.strokeStyle = 'rgba(50,70,90,0.75)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const bx = ((i * 263 + t * 17) % (W + 80)) - 40;
    const by = 58 + i * 24 + Math.sin(t * 2 + i) * 4;
    const flap = Math.sin(t * 9 + i * 2) * 4;
    ctx.beginPath();
    ctx.moveTo(bx - 8, by + flap);
    ctx.quadraticCurveTo(bx - 2, by - 3, bx, by);
    ctx.quadraticCurveTo(bx + 2, by - 3, bx + 8, by + flap);
    ctx.stroke();
  }

  // houses
  for (const house of HOUSES) {
    const top = horizon - house.h;
    ctx.fillStyle = house.wall;
    ctx.fillRect(house.x, top + 16, house.w, house.h - 16);
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.fillRect(house.x + house.w - 12, top + 16, 12, house.h - 16);
    // roof
    ctx.fillStyle = house.roof;
    ctx.beginPath();
    ctx.moveTo(house.x - 6, top + 20);
    ctx.lineTo(house.x + house.w / 2, top - 8);
    ctx.lineTo(house.x + house.w + 6, top + 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(house.x - 6 + (house.w + 12) * (i / 4) * 0.5, top + 20 - 28 * (i / 4) * 0.5 + 8);
      ctx.stroke();
    }
    // windows with warm light
    const cols = Math.max(1, Math.floor(house.w / 34));
    const rows = Math.max(1, Math.floor(house.h / 46));
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const wx = house.x + 12 + c * 34;
        const wy = top + 34 + r * 44;
        if (wy + 24 > horizon - 6) continue;
        ctx.fillStyle = '#5b4632';
        rr(ctx, wx - 2, wy - 2, 20, 26, 3);
        ctx.fill();
        ctx.fillStyle = (c + r + house.x) % 3 === 0 ? '#ffe9a8' : '#bfe3f2';
        rr(ctx, wx, wy, 16, 22, 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(91,70,50,0.8)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(wx + 8, wy);
        ctx.lineTo(wx + 8, wy + 22);
        ctx.stroke();
      }
    }
    // door
    ctx.fillStyle = '#6b4a30';
    rr(ctx, house.x + house.w / 2 - 10, horizon - 38, 20, 38, 4);
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(house.x + house.w / 2 + 5, horizon - 19, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // water tank + antenna silhouettes
  ctx.fillStyle = '#3c4a5a';
  rr(ctx, 226, horizon - 176, 34, 24, 5);
  ctx.fill();
  ctx.fillRect(232, horizon - 152, 4, 12);
  ctx.fillRect(250, horizon - 152, 4, 12);
  ctx.strokeStyle = '#3c4a5a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(612, horizon - 150);
  ctx.lineTo(612, horizon - 196);
  ctx.moveTo(596, horizon - 186);
  ctx.lineTo(628, horizon - 186);
  ctx.moveTo(600, horizon - 174);
  ctx.lineTo(624, horizon - 174);
  ctx.stroke();
  // laundry line
  ctx.strokeStyle = 'rgba(70,60,50,0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(288, horizon - 118);
  ctx.quadraticCurveTo(330, horizon - 104, 372, horizon - 118);
  ctx.stroke();
  const cloth = ['#FF7AB6', '#38BDF8', '#FFC93D', '#7CFC9A'];
  cloth.forEach((color, i) => {
    const lx = 298 + i * 19;
    const ly = horizon - 114 + Math.sin((i / 3) * Math.PI) * 5;
    const flutter = Math.sin(t * 3.4 + i * 1.7) * 2.4 + state.wind * 0.03;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + 14, ly);
    ctx.lineTo(lx + 14 + flutter, ly + 17);
    ctx.lineTo(lx + flutter, ly + 17);
    ctx.closePath();
    ctx.fill();
  });
  // tree (left)
  ctx.fillStyle = '#6b4a30';
  ctx.fillRect(28, horizon - 64, 10, 64);
  ctx.beginPath();
  ctx.moveTo(33, horizon - 56);
  ctx.lineTo(12, horizon - 88);
  ctx.lineTo(20, horizon - 92);
  ctx.lineTo(33, horizon - 68);
  ctx.lineTo(52, horizon - 96);
  ctx.lineTo(58, horizon - 90);
  ctx.lineTo(38, horizon - 60);
  ctx.closePath();
  ctx.fill();
  const leafGrad = ctx.createRadialGradient(30, horizon - 116, 8, 34, horizon - 104, 58);
  leafGrad.addColorStop(0, '#7cc46a');
  leafGrad.addColorStop(1, '#3f7d3a');
  ctx.fillStyle = leafGrad;
  for (const [lx, ly, lr] of [[34, -112, 34], [8, -94, 24], [60, -96, 26], [34, -88, 28]]) {
    ctx.beginPath();
    ctx.arc(lx, horizon + ly, lr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.beginPath();
  ctx.arc(22, horizon - 122, 15, 0, Math.PI * 2);
  ctx.fill();

  // street / ground
  const ground = ctx.createLinearGradient(0, horizon, 0, H);
  ground.addColorStop(0, '#c9a06b');
  ground.addColorStop(0.35, '#b98d58');
  ground.addColorStop(1, '#8a653c');
  ctx.fillStyle = ground;
  ctx.fillRect(0, horizon, W, H - horizon);
  ctx.fillStyle = 'rgba(255,240,210,0.35)';
  ctx.fillRect(0, horizon, W, 3);
  // street bands + pebbles + cracks
  ctx.fillStyle = 'rgba(90,60,30,0.16)';
  ctx.fillRect(0, GY + 26, W, 10);
  ctx.fillRect(0, H - 22, W, 22);
  for (let i = 0; i < 70; i++) {
    const px = (i * 97 + 31) % W;
    const py = horizon + 12 + ((i * 53) % (H - horizon - 18));
    ctx.fillStyle = i % 3 ? 'rgba(80,55,30,0.28)' : 'rgba(255,235,200,0.30)';
    ctx.beginPath();
    ctx.ellipse(px, py, 2 + (i % 4), 1.4 + (i % 3) * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(80,55,30,0.35)';
  ctx.lineWidth = 1.4;
  for (const [cx, cy] of [[210, 414], [430, 428], [590, 408]]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 16, cy + 4);
    ctx.lineTo(cx + 26, cy - 2);
    ctx.lineTo(cx + 44, cy + 3);
    ctx.stroke();
  }
  // grass tufts along the kerb
  ctx.strokeStyle = '#5d9c4e';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const gx = (i * 61 + 18) % W;
    const sway = Math.sin(t * 2.2 + i) * 1.6 + state.wind * 0.02;
    ctx.beginPath();
    ctx.moveTo(gx, horizon + 6);
    ctx.quadraticCurveTo(gx + sway, horizon - 4, gx + sway * 1.6 - 3, horizon - 9);
    ctx.moveTo(gx + 4, horizon + 6);
    ctx.quadraticCurveTo(gx + 4 + sway, horizon - 5, gx + 7 + sway * 1.6, horizon - 10);
    ctx.stroke();
  }
  // chalk throw line + stack circle
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.moveTo(172, GY - 8);
  ctx.lineTo(172, GY + 34);
  ctx.stroke();
  ctx.setLineDash([]);
  const carrying = state.player.carrying !== null;
  ctx.strokeStyle = carrying
    ? `rgba(124,252,154,${0.65 + 0.35 * Math.sin(t * 7)})`
    : 'rgba(255,255,255,0.8)';
  ctx.lineWidth = carrying ? 4 : 3;
  ctx.beginPath();
  ctx.ellipse(state.stackX, GY + 5, 66, 13, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(state.stackX, GY + 5, 54, 9.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // wind flag
  const flagX = state.stackX - 84;
  ctx.strokeStyle = '#5b4632';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(flagX, GY + 2);
  ctx.lineTo(flagX, GY - 118);
  ctx.stroke();
  ctx.fillStyle = '#FFC93D';
  ctx.beginPath();
  ctx.arc(flagX, GY - 120, 4, 0, Math.PI * 2);
  ctx.fill();
  const windDir = state.wind === 0 ? 1 : Math.sign(state.wind);
  const flagLen = state.wind === 0 ? 15 : 16 + Math.min(30, Math.abs(state.wind) * 0.42);
  const wave = Math.sin(t * (4 + Math.abs(state.wind) * 0.09)) * (state.wind === 0 ? 1.5 : 4.5);
  ctx.fillStyle = '#FF5A5A';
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
      ctx.fillStyle = `rgba(255,229,0,${0.35 + fade * 0.6})`;
      ctx.strokeStyle = 'rgba(90,50,10,0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3 + fade * 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    if (drag) {
      ctx.strokeStyle = 'rgba(90,50,20,0.85)';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(LAGORI.handX - 8, LAGORI.handY + 10);
      ctx.lineTo(drag.x, drag.y);
      ctx.lineTo(LAGORI.handX + 10, LAGORI.handY - 12);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,90,90,0.85)';
      ctx.beginPath();
      ctx.arc(drag.x, drag.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // power meter
    const pw = 92;
    const px = 64;
    const py = GY - 148;
    ctx.fillStyle = 'rgba(30,22,14,0.72)';
    rr(ctx, px - 6, py - 19, pw + 12, 38, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '800 10.5px Barlow, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`POWER ${Math.round(state.aim.power * 100)}% · ${Math.round(state.aim.angle)}°`, px, py - 6);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    rr(ctx, px, py, pw, 9, 4.5);
    ctx.fill();
    const pGrad = ctx.createLinearGradient(px, 0, px + pw, 0);
    pGrad.addColorStop(0, '#7CFC9A');
    pGrad.addColorStop(0.6, '#FFC93D');
    pGrad.addColorStop(1, '#FF5A5A');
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
    dir: -1, shirt: '#f97316', shorts: '#7c2d12', skin: '#8a5a34',
    hair: '#171310', arm: fielderArm, t: t + 2,
  });
  if (f.mode === 'windup') {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(90,40,10,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(f.x - 4, GY - 132, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e11d48';
    ctx.font = '900 19px Barlow, sans-serif';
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
    dir: inAim ? 1 : p.dir, shirt: '#0ea5a4', shorts: '#1e3a5f',
    skin: '#b97a4e', hair: '#2b2118', arm: playerArm,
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

  // particles
  for (const fx of state.fx) {
    const fade = 1 - fx.life / fx.maxLife;
    ctx.globalAlpha = Math.max(0, fade);
    ctx.fillStyle = fx.color;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, fx.size * (0.5 + fade * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // message banner
  if (state.messageTime > 0 && state.message) {
    ctx.font = '900 17px Barlow, sans-serif';
    const tw = Math.min(W - 40, ctx.measureText(state.message).width + 34);
    const bx = (W - tw) / 2;
    ctx.fillStyle = 'rgba(28,20,12,0.78)';
    rr(ctx, bx, 14, tw, 36, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,201,61,0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff7e6';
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
      boxSizing: 'border-box', color: '#fff', fontFamily: 'Barlow, sans-serif',
      background: 'radial-gradient(circle at 50% 0%, #7c4a21, #241407 78%)',
    }}>
      <div style={{
        display: 'flex', gap: 16, alignItems: 'baseline', flexWrap: 'wrap',
        justifyContent: 'center', fontSize: 14,
      }}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>
          Seven Stones <span style={{ color: '#FFC93D' }}>Lagori</span>
        </span>
        <span>Round <b style={{ color: '#FFC93D', fontSize: 18 }}>{hud.round}</b></span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 18 }}>{hud.score.toLocaleString()}</b></span>
        <span aria-label={`${hud.hearts} hearts left`} style={{ fontSize: 17, letterSpacing: 2 }}>
          {[0, 1, 2].map((i) => (
            <span key={i} style={{ color: i < hud.hearts ? '#FF5A5A' : 'rgba(255,255,255,0.25)' }}>♥</span>
          ))}
        </span>
        {(hud.phase === 'aim' || hud.phase === 'flight' || hud.phase === 'weak') && (
          <span>Throws <b style={{ color: '#7DD3FC', fontSize: 16 }}>
            {'●'.repeat(Math.max(0, hud.attempts))}{'○'.repeat(Math.max(0, 3 - hud.attempts))}
          </b></span>
        )}
        {(hud.phase === 'rebuild' || hud.phase === 'scatter') && (
          <span>Stones <b style={{ color: '#7CFC9A', fontSize: 18 }}>{hud.placed}/7</b></span>
        )}
        <span style={{ opacity: 0.9 }}>Wind {windLabel}</span>
        <span style={{ opacity: 0.85 }}>Best {Math.max(best, hud.score).toLocaleString()}</span>
        <button
          type="button" style={muteBtnStyle}
          onClick={() => setMuted(toggleMuted())}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        >
          {muted ? '🔇 Sound' : '🔊 Sound'}
        </button>
        <button type="button" style={muteBtnStyle} onClick={restart}>
          ↻ Restart
        </button>
      </div>

      {hud.phase === 'rebuild' && started && !hud.over && (
        <div style={{
          width: 'min(94vw, 760px)', display: 'flex', alignItems: 'center', gap: 10,
          fontSize: 13, fontWeight: 800,
        }}>
          <span style={{ color: hud.timeLeft <= 8 ? '#FF5A5A' : '#FFC93D', minWidth: 34 }}>
            ⏱ {hud.timeLeft}s
          </span>
          <div style={{
            flex: 1, height: 10, borderRadius: 999,
            background: 'rgba(255,255,255,0.18)', overflow: 'hidden',
          }}>
            <div style={{
              width: `${Math.max(0, Math.min(100, hud.timeFrac * 100))}%`,
              height: '100%', borderRadius: 999,
              background: hud.timeLeft <= 8
                ? 'linear-gradient(90deg,#FF5A5A,#FF8A3D)'
                : 'linear-gradient(90deg,#7CFC9A,#FFC93D)',
              transition: 'width 120ms linear',
            }} />
          </div>
          <span style={{ opacity: 0.9 }}>{hud.carrying ? 'Carrying — to the circle!' : 'Fetch the glowing stone'}</span>
        </div>
      )}

      <div style={{
        position: 'relative', width: 'min(94vw, 760px)', borderRadius: 18,
        overflow: 'hidden', border: '1px solid rgba(255,201,61,0.45)',
        boxShadow: '0 18px 44px rgba(0,0,0,0.55)',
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
            background: 'radial-gradient(circle at 50% 45%, rgba(60,32,8,0.08), rgba(24,12,2,0.68))',
            padding: 18,
          }}>
            <div style={{ fontSize: 30, fontWeight: 900, textShadow: '0 4px 20px rgba(0,0,0,0.85)' }}>
              {hud.over
                ? (hud.won ? '🏆 Lagori champion!' : 'Tagged out!')
                : 'Seven Stones Lagori'}
            </div>
            <div style={{
              maxWidth: 470, fontSize: 14.5, lineHeight: 1.55,
              textShadow: '0 2px 10px rgba(0,0,0,0.9)',
            }}>
              {hud.over
                ? `${hud.cleared} round${hud.cleared === 1 ? '' : 's'} cleared · score ${hud.score.toLocaleString()} · best ${Math.max(best, hud.score).toLocaleString()}.`
                : 'The street classic: pull back and release to knock the 7-stone stack down, then restack every stone, biggest first — while the fielder hurls the ball at you. Clear 5 rounds to be Lagori champion!'}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button type="button" style={waveBtn} onClick={hud.over ? restart : startGame}>
                {hud.over ? 'Play again' : '▶ Start throwing'}
              </button>
              {hud.over && (
                <button type="button" style={waveBtn} onClick={share}>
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
          <button type="button" style={waveBtn} aria-label="Lower angle"
            onClick={() => adjustAim(stateRef.current, -2, 0)}>Angle −</button>
          <button type="button" style={waveBtn} aria-label="Raise angle"
            onClick={() => adjustAim(stateRef.current, 2, 0)}>Angle +</button>
          <button type="button" style={waveBtn} aria-label="Less power"
            onClick={() => adjustAim(stateRef.current, 0, -0.05)}>Power −</button>
          <button type="button" style={waveBtn} aria-label="More power"
            onClick={() => adjustAim(stateRef.current, 0, 0.05)}>Power +</button>
          <button type="button" style={{ ...waveBtn, background: 'rgba(124,45,18,0.95)' }}
            onClick={() => handleEvents(pressAction(stateRef.current))}>
            🎯 Throw!
          </button>
        </div>
      )}
      {started && !hud.over && hud.phase === 'rebuild' && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" style={waveBtn} aria-label="Run left (hold)" {...holdBtn('left')}>
            ◀ Run
          </button>
          <button type="button" style={waveBtn} aria-label="Run right (hold)" {...holdBtn('right')}>
            Run ▶
          </button>
          <button type="button" style={waveBtn} aria-label="Jump"
            onPointerDown={(e) => { e.preventDefault(); handleEvents(jumpPlayer(stateRef.current)); }}>
            ⬆ Jump
          </button>
          <button type="button" style={waveBtn} aria-label="Duck (hold)" {...holdBtn('duck')}>
            ⬇ Duck
          </button>
          <button type="button" style={{ ...waveBtn, background: 'rgba(20,83,45,0.95)' }}
            onClick={() => handleEvents(pressAction(stateRef.current))}>
            {hud.carrying ? '🪨 Place stone' : '🪨 Fetch stone'}
          </button>
        </div>
      )}
      <div style={{ fontSize: 12.5, opacity: 0.75, textAlign: 'center' }}>
        Aim: drag / ←→ power / ↑↓ angle / Space throw · Rebuild: tap stone &amp; circle,
        ←→ or A/D run, W jump, S duck, Space pick/place · each round: farther stack,
        wind, faster fielder
      </div>
    </div>
  );
}
