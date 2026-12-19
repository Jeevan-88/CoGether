import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  createMetroState, stepMetro, metroInput, metroScore, hourlySeed, METRO,
} from './wave4Logic.js';
import { postGameSync, isTypingTarget } from './builtinGames.js';
import { useBestScore } from './wave3Shared.jsx';

/**
 * Metro Rush — CoGether's flagship original 3D endless runner.
 * Three.js/WebGL, everything procedural (no external assets): canvas-
 * generated textures (track ballast + rails, lit building facades, train
 * livery, hazard stripes), directional sun with soft shadows, hemisphere
 * fill, exponential fog, gradient sky dome with sun glow and clouds,
 * ACES tone mapping, an articulated runner rig (run cycle / jump / slide
 * poses), pooled 3D trains/barriers/gantries/ramps, instanced spinning
 * coins, sparkle + dust particles, FOV kick with speed and a smooth
 * follow camera. Quality tiers cap pixel ratio and shadow resolution
 * for low-end phones (auto-detected, manually toggleable).
 * The course is seeded hourly, so room partners race the identical line.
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
    ctx.globalAlpha = 0.25 + Math.random() * 0.5;
    ctx.fillRect(Math.random() * w, Math.random() * h,
      1 + Math.random() * size, 1 + Math.random() * size);
  }
  ctx.globalAlpha = 1;
}

function trackTexture() {
  // One tile = 3 tracks. u across lanes, v along travel.
  return canvasTexture(512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#554b63');
    grad.addColorStop(0.5, '#6a5d7d');
    grad.addColorStop(1, '#4e435e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    noiseSpeckle(ctx, w, h, 2600, ['#7d6f92', '#453a56', '#8d7fa5', '#382e4a'], 3);
    const laneW = w / 3;
    for (let lane = 0; lane < 3; lane++) {
      const cx = laneW * lane + laneW / 2;
      // Sleepers
      for (let y = 6; y < h; y += 42) {
        const sg = ctx.createLinearGradient(cx - laneW * 0.36, 0, cx + laneW * 0.36, 0);
        sg.addColorStop(0, '#4d3a2c');
        sg.addColorStop(0.5, '#6b4f38');
        sg.addColorStop(1, '#42301f');
        ctx.fillStyle = sg;
        ctx.fillRect(cx - laneW * 0.36, y, laneW * 0.72, 20);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(cx - laneW * 0.36, y + 17, laneW * 0.72, 3);
      }
      // Steel rails with a bright running edge
      for (const side of [-1, 1]) {
        const rx = cx + side * laneW * 0.24;
        ctx.fillStyle = '#191720';
        ctx.fillRect(rx - 5, 0, 10, h);
        const rg = ctx.createLinearGradient(rx - 4, 0, rx + 4, 0);
        rg.addColorStop(0, '#7d8494');
        rg.addColorStop(0.45, '#e8edf5');
        rg.addColorStop(1, '#5d6372');
        ctx.fillStyle = rg;
        ctx.fillRect(rx - 4, 0, 8, h);
      }
    }
    // Centre walkway paint dashes between tracks
    ctx.fillStyle = 'rgba(255,213,74,0.5)';
    for (const x of [laneW, laneW * 2]) {
      for (let y = 0; y < h; y += 64) ctx.fillRect(x - 2, y, 4, 30);
    }
  }, true);
}

function facadeTextures(base, trim) {
  const lit = [];
  const map = canvasTexture(256, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, base);
    grad.addColorStop(1, trim);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    noiseSpeckle(ctx, w, h, 500, ['rgba(255,255,255,0.5)', 'rgba(0,0,0,0.6)'], 2);
    const cols = 5; const rows = 11;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 18 + c * ((w - 36) / cols);
        const y = 22 + r * ((h - 44) / rows);
        const ww = (w - 36) / cols - 14;
        const hh = (h - 44) / rows - 16;
        const isLit = Math.random() < 0.42;
        if (isLit) lit.push([x, y, ww, hh]);
        const wg = ctx.createLinearGradient(x, y, x, y + hh);
        if (isLit) { wg.addColorStop(0, '#ffe9a8'); wg.addColorStop(1, '#f5a83d'); }
        else { wg.addColorStop(0, '#2b3550'); wg.addColorStop(1, '#141b30'); }
        ctx.fillStyle = wg;
        ctx.fillRect(x, y, ww, hh);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(x, y, ww, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(x, y + hh - 2, ww, 2);
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, h - 26, w, 26);
  });
  const emissiveMap = canvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    for (const [x, y, ww, hh] of lit) {
      const wg = ctx.createLinearGradient(x, y, x, y + hh);
      wg.addColorStop(0, '#ffdf8e');
      wg.addColorStop(1, '#c97a1e');
      ctx.fillStyle = wg;
      ctx.fillRect(x, y, ww, hh);
    }
  });
  return { map, emissiveMap };
}

function trainSideTexture(livery, stripe) {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#e8ecf2');
    grad.addColorStop(0.55, livery);
    grad.addColorStop(1, '#23262e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = stripe;
    ctx.fillRect(0, h * 0.58, w, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(0, h * 0.58 + 18, w, 4);
    // Windows
    for (let i = 0; i < 9; i++) {
      const x = 36 + i * 108;
      if (i === 4) continue; // door gap
      const wg = ctx.createLinearGradient(x, 44, x, 118);
      wg.addColorStop(0, '#bfe3ff');
      wg.addColorStop(0.5, '#3d5a80');
      wg.addColorStop(1, '#1c2b44');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.roundRect(x, 44, 78, 74, 10);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(x + 6, 50, 26, 8);
    }
    // Sliding doors
    const dx = 36 + 4 * 108 - 6;
    ctx.fillStyle = '#cfd6e0';
    ctx.fillRect(dx, 34, 96, h - 58);
    ctx.strokeStyle = 'rgba(20,24,34,0.7)';
    ctx.lineWidth = 4;
    ctx.strokeRect(dx, 34, 96, h - 58);
    ctx.beginPath();
    ctx.moveTo(dx + 48, 34);
    ctx.lineTo(dx + 48, h - 24);
    ctx.stroke();
    for (const s of [0, 1]) {
      const wg = ctx.createLinearGradient(0, 52, 0, 128);
      wg.addColorStop(0, '#bfe3ff');
      wg.addColorStop(1, '#22354f');
      ctx.fillStyle = wg;
      ctx.fillRect(dx + 10 + s * 48, 52, 32, 76);
    }
    // Vents + grime
    ctx.fillStyle = 'rgba(15,17,24,0.55)';
    for (let i = 0; i < 12; i++) ctx.fillRect(24 + i * 84, h - 40, 52, 8);
    noiseSpeckle(ctx, w, h, 350, ['rgba(0,0,0,0.7)', 'rgba(255,255,255,0.6)'], 2);
  });
}

function trainFrontTexture(livery, stripe) {
  return canvasTexture(384, 448, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#eef1f6');
    grad.addColorStop(0.6, livery);
    grad.addColorStop(1, '#1d2027');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = stripe;
    ctx.fillRect(0, h * 0.66, w, 20);
    // Destination board
    ctx.fillStyle = '#10131c';
    ctx.beginPath();
    ctx.roundRect(w * 0.22, 26, w * 0.56, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#ffb02e';
    ctx.font = 'bold 30px Barlow, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('METRO RUSH', w / 2, 58);
    // Windshield
    const wg = ctx.createLinearGradient(0, 92, 0, 240);
    wg.addColorStop(0, '#cfe9ff');
    wg.addColorStop(0.45, '#40638c');
    wg.addColorStop(1, '#16263e');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.roundRect(34, 92, w - 68, 148, 22);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(70, 240);
    ctx.lineTo(170, 92);
    ctx.lineTo(226, 92);
    ctx.lineTo(126, 240);
    ctx.fill();
    ctx.fillStyle = '#141821';
    ctx.fillRect(w / 2 - 5, 92, 10, 148);
    // Headlights
    for (const s of [-1, 1]) {
      const hx = w / 2 + s * w * 0.32;
      const hg = ctx.createRadialGradient(hx, h * 0.8, 4, hx, h * 0.8, 44);
      hg.addColorStop(0, '#fffbe8');
      hg.addColorStop(0.35, '#ffe58a');
      hg.addColorStop(1, 'rgba(255,190,60,0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(hx, h * 0.8, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(hx, h * 0.8, 17, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(10,12,18,0.8)';
    ctx.fillRect(0, h - 34, w, 34);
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
    shade.addColorStop(0, 'rgba(255,255,255,0.28)');
    shade.addColorStop(0.5, 'rgba(255,255,255,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    noiseSpeckle(ctx, w, h, 220, ['rgba(0,0,0,0.8)'], 2);
  }, true);
}

function signTexture() {
  return canvasTexture(512, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1d2a52');
    grad.addColorStop(1, '#0e1734');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ffd54a';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#ffd54a';
    ctx.font = '900 54px Barlow, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('METRO RUSH', w / 2, 66);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '700 26px Barlow, sans-serif';
    ctx.fillText('MIND THE GANTRY · DUCK!', w / 2, 104);
  });
}

function concreteTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5d5a66';
    ctx.fillRect(0, 0, w, h);
    noiseSpeckle(ctx, w, h, 1500, ['#6e6a78', '#4c4954', '#7d7888'], 2);
    ctx.strokeStyle = 'rgba(20,18,28,0.65)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
  }, true);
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

/* ---------------- character rig ---------------- */

function buildRunner() {
  const mat = (color, rough = 0.65) => new THREE.MeshStandardMaterial({
    color, roughness: rough, metalness: 0.05,
  });
  const skin = mat(0x9c6644, 0.55);
  const jacket = mat(0xe3262e, 0.5);
  const jacketDark = mat(0xa3161e, 0.55);
  const pants = mat(0x1f2a52, 0.7);
  const shoe = mat(0xf5f2ea, 0.4);
  const capMat = mat(0xffd60a, 0.5);
  const pack = mat(0x0f766e, 0.6);

  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.98;
  root.add(hips);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.34, 6, 14), jacket);
  torso.position.y = 0.32;
  torso.scale.set(1.15, 1, 0.82);
  hips.add(torso);
  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.09, 0.36), capMat);
  chestStripe.position.y = 0.42;
  hips.add(chestStripe);
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.18), pack);
  backpack.position.set(0, 0.34, 0.27);
  hips.add(backpack);
  const packFlap = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.2), mat(0x115e59));
  packFlap.position.set(0, 0.52, 0.27);
  hips.add(packFlap);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.78;
  hips.add(headGroup);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 24, 18), skin);
  head.position.y = 0.1;
  headGroup.add(head);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.195, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    mat(0x1a1210, 0.85));
  hair.position.y = 0.12;
  headGroup.add(hair);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.205, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), capMat);
  cap.position.y = 0.16;
  headGroup.add(cap);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.03, 20), capMat);
  brim.position.set(0, 0.2, -0.2);
  brim.scale.set(1, 1, 1.25);
  headGroup.add(brim);

  function limb(material, upperLen, lowerLen, radius, endMesh) {
    const joint = new THREE.Group();
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(radius, upperLen, 5, 12), material);
    upper.position.y = -upperLen / 2;
    joint.add(upper);
    const mid = new THREE.Group();
    mid.position.y = -upperLen - radius;
    joint.add(mid);
    const lower = new THREE.Mesh(
      new THREE.CapsuleGeometry(radius * 0.85, lowerLen, 5, 12), material);
    lower.position.y = -lowerLen / 2;
    mid.add(lower);
    if (endMesh) {
      endMesh.position.y = -lowerLen - radius * 1.4;
      mid.add(endMesh);
    }
    return { joint, mid };
  }

  const handGeo = new THREE.SphereGeometry(0.075, 14, 10);
  const armL = limb(jacketDark, 0.26, 0.24, 0.075, new THREE.Mesh(handGeo, skin));
  const armR = limb(jacketDark, 0.26, 0.24, 0.075, new THREE.Mesh(handGeo, skin));
  armL.joint.position.set(-0.3, 0.52, 0);
  armR.joint.position.set(0.3, 0.52, 0);
  hips.add(armL.joint, armR.joint);

  const shoeGeo = new THREE.BoxGeometry(0.13, 0.09, 0.3);
  const shoeL = new THREE.Mesh(shoeGeo, shoe);
  shoeL.position.z = -0.06;
  const shoeR = new THREE.Mesh(shoeGeo, shoe);
  shoeR.position.z = -0.06;
  const legL = limb(pants, 0.34, 0.32, 0.095, shoeL);
  const legR = limb(pants, 0.34, 0.32, 0.095, shoeR);
  legL.joint.position.set(-0.13, -0.02, 0);
  legR.joint.position.set(0.13, -0.02, 0);
  hips.add(legL.joint, legR.joint);

  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return { root, hips, headGroup, armL, armR, legL, legR };
}

function poseRunner(rig, state, time, laneVel) {
  const sliding = state.sliding > 0 && state.grounded;
  const airborne = !state.grounded;
  const swing = Math.sin(time * (7 + state.speed * 0.42));
  const swing2 = Math.sin(time * (7 + state.speed * 0.42) + Math.PI);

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
  } else if (airborne) {
    rig.root.rotation.x = state.vy > 0 ? 0.18 : -0.08;
    rig.hips.position.y = 0.98;
    rig.legL.joint.rotation.x = -0.85;
    rig.legR.joint.rotation.x = 0.45;
    rig.legL.mid.rotation.x = 1.15;
    rig.legR.mid.rotation.x = 0.5;
    rig.armL.joint.rotation.x = -2.5;
    rig.armR.joint.rotation.x = -2.1;
    rig.armL.mid.rotation.x = -0.5;
    rig.armR.mid.rotation.x = -0.9;
  } else {
    rig.root.rotation.x = 0.12;
    rig.hips.position.y = 0.98 + Math.abs(Math.cos(time * (7 + state.speed * 0.42))) * 0.07;
    rig.legL.joint.rotation.x = swing * 0.95;
    rig.legR.joint.rotation.x = swing2 * 0.95;
    rig.legL.mid.rotation.x = Math.max(0, -swing) * 1.25 + 0.12;
    rig.legR.mid.rotation.x = Math.max(0, -swing2) * 1.25 + 0.12;
    rig.armL.joint.rotation.x = swing2 * 0.85;
    rig.armR.joint.rotation.x = swing * 0.85;
    rig.armL.mid.rotation.x = -0.85 - Math.max(0, swing2) * 0.4;
    rig.armR.mid.rotation.x = -0.85 - Math.max(0, swing) * 0.4;
  }
  rig.root.rotation.z = THREE.MathUtils.clamp(-laneVel * 0.22, -0.4, 0.4);
  rig.headGroup.rotation.x = sliding ? 0.7 : -0.05;
}

/* ---------------- obstacle meshes ---------------- */

function buildTrain(materials, length) {
  const group = new THREE.Group();
  const { side, front, roof } = materials;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, METRO.trainHeight, length),
    [side, side, roof, roof, front, front]);
  body.position.y = METRO.trainHeight / 2 + 0.12;
  group.add(body);
  const roofArc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, length, 18, 1, false, 0, Math.PI),
    roof);
  roofArc.rotation.z = Math.PI / 2;
  roofArc.rotation.y = Math.PI / 2;
  roofArc.scale.set(1, 1, 0.32);
  roofArc.position.y = METRO.trainHeight + 0.12;
  group.add(roofArc);
  // Bogies
  const bogieMat = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.9 });
  for (const t of [0.12, 0.5, 0.88]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 2.4), bogieMat);
    bogie.position.set(0, 0.15, -length / 2 + length * t);
    group.add(bogie);
  }
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return group;
}

function buildBarrier(tex) {
  const group = new THREE.Group();
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.85, 0.16),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  board.position.y = 0.62;
  group.add(board);
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2b2f3a, roughness: 0.5, metalness: 0.6 });
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.34), legMat);
    leg.position.set(s * 0.8, 0.31, 0);
    group.add(leg);
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 12, 10),
      new THREE.MeshStandardMaterial({
        color: 0xffb02e, emissive: 0xff9500, emissiveIntensity: 2.2,
      }));
    lamp.position.set(s * 0.8, 1.14, 0);
    group.add(lamp);
  }
  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return group;
}

function buildGantry(signTex) {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x39415a, roughness: 0.42, metalness: 0.75 });
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.1, 12), steel);
    post.position.set(s * 1.05, 1.55, 0);
    group.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.22, 0.22), steel);
  beam.position.y = 3.05;
  group.add(beam);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.85, 0.1),
    new THREE.MeshStandardMaterial({
      map: signTex, roughness: 0.45,
      emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.55,
    }));
  sign.position.y = 1.72; // bottom edge ~1.3: slide under it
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
    map: tex, roughness: 0.55, side: THREE.DoubleSide,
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
    renderer.toneMappingExposure = 1.32;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xf6c9b8, 0.011);
    const camera = new THREE.PerspectiveCamera(64, 1, 0.1, 260);

    // Gradient sky dome (sunset) + sun glow + clouds.
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(240, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {},
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `varying vec3 vP;
          void main(){
            float t = clamp(normalize(vP).y * 0.5 + 0.5, 0.0, 1.0);
            vec3 horizon = vec3(0.98, 0.55, 0.30);
            vec3 mid = vec3(0.45, 0.25, 0.52);
            vec3 zenith = vec3(0.10, 0.12, 0.34);
            vec3 col = mix(horizon, mid, smoothstep(0.42, 0.62, t));
            col = mix(col, zenith, smoothstep(0.62, 0.92, t));
            gl_FragColor = vec4(col, 1.0);
          }`,
      }));
    scene.add(sky);
    const sunSprite = new THREE.Sprite(glowSprite('rgba(255,244,200,1)', 'rgba(255,140,50,0.55)'));
    sunSprite.scale.set(90, 90, 1);
    sunSprite.position.set(-38, 26, -190);
    scene.add(sunSprite);
    const cloudTex = canvasTexture(256, 128, (ctx) => {
      for (let i = 0; i < 26; i++) {
        const x = 30 + Math.random() * 196;
        const y = 44 + Math.random() * 40;
        const r = 16 + Math.random() * 30;
        const g = ctx.createRadialGradient(x, y, 2, x, y, r);
        g.addColorStop(0, 'rgba(255,205,190,0.5)');
        g.addColorStop(1, 'rgba(255,205,190,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    const clouds = [];
    for (let i = 0; i < 10; i++) {
      const cloud = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cloudTex, transparent: true, depthWrite: false, opacity: 0.85,
      }));
      cloud.scale.set(46 + Math.random() * 40, 13 + Math.random() * 9, 1);
      cloud.position.set((Math.random() - 0.5) * 190, 34 + Math.random() * 30, -150 - Math.random() * 60);
      scene.add(cloud);
      clouds.push(cloud);
    }

    // Lights: warm sun w/ shadows + hemisphere fill.
    const sun = new THREE.DirectionalLight(0xffd9a0, 3.5);
    sun.position.set(-16, 26, -10);
    sun.castShadow = true;
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -14;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0006;
    scene.add(sun);
    scene.add(sun.target);
    scene.add(new THREE.HemisphereLight(0xa8c4ff, 0x5a3a52, 1.15));
    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.7);
    rim.position.set(10, 8, 14);
    scene.add(rim);

    // Track bed + platforms.
    const trackTex = trackTexture();
    trackTex.repeat.set(1, 26);
    const track = new THREE.Mesh(
      new THREE.PlaneGeometry(METRO.laneWidth * 3 + 0.6, 220),
      new THREE.MeshStandardMaterial({ map: trackTex, roughness: 0.92 }));
    track.rotation.x = -Math.PI / 2;
    track.position.z = -96;
    track.receiveShadow = true;
    scene.add(track);
    const concreteTex = concreteTexture();
    concreteTex.repeat.set(3, 60);
    for (const s of [-1, 1]) {
      const platform = new THREE.Mesh(
        new THREE.BoxGeometry(4.6, 0.55, 220),
        new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.9 }));
      platform.position.set(s * (METRO.laneWidth * 1.5 + 2.55), 0.27, -96);
      platform.receiveShadow = true;
      scene.add(platform);
      const edge = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.58, 220),
        new THREE.MeshStandardMaterial({
          color: 0xffd60a, roughness: 0.6,
          emissive: 0x8a6d00, emissiveIntensity: 0.35,
        }));
      edge.position.set(s * (METRO.laneWidth * 1.5 + 0.42), 0.28, -96);
      scene.add(edge);
    }

    // Buildings: recycled rows with lit facades.
    const facadePalettes = [
      ['#5b4a72', '#332845'], ['#71563e', '#453122'], ['#3e5a72', '#243447'],
      ['#6e3e4e', '#42242f'], ['#4a6e5a', '#2c4436'], ['#635a8a', '#3a3460'],
    ];
    const facadeMats = facadePalettes.map(([a, b]) => {
      const { map, emissiveMap } = facadeTextures(a, b);
      return new THREE.MeshStandardMaterial({
        map, emissiveMap, emissive: 0xffc978, emissiveIntensity: 0.85, roughness: 0.85,
      });
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x241f30, roughness: 0.95 });
    const buildings = [];
    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);
    {
      let seed = 1234567;
      const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < 44; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const w = 6 + rand() * 5;
        const hgt = 9 + rand() * 22;
        const depth = 6 + rand() * 5;
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(w, hgt, depth),
          [facadeMats[i % facadeMats.length], facadeMats[i % facadeMats.length],
            roofMat, roofMat, facadeMats[(i + 2) % facadeMats.length],
            facadeMats[(i + 2) % facadeMats.length]]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const slot = Math.floor(i / 2);
        mesh.userData = { side, slot, w };
        buildingGroup.add(mesh);
        buildings.push(mesh);
      }
    }
    // Overhead wire poles + lamps, recycled by segment.
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2e3345, roughness: 0.45, metalness: 0.7 });
    const lampGlowMat = glowSprite('rgba(255,230,160,0.95)', 'rgba(255,170,60,0.4)');
    const poles = [];
    for (let i = 0; i < 14; i++) {
      const group = new THREE.Group();
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 6.4, 10), poleMat);
        post.position.set(s * 4.1, 3.2, 0);
        post.castShadow = true;
        group.add(post);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.09, 0.09), poleMat);
        arm.position.set(s * 3.1, 6.15, 0);
        group.add(arm);
        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 12, 10),
          new THREE.MeshStandardMaterial({
            color: 0xffe9a8, emissive: 0xffbe4d, emissiveIntensity: 3,
          }));
        lamp.position.set(s * 2.15, 6.0, 0);
        group.add(lamp);
        const glow = new THREE.Sprite(lampGlowMat);
        glow.scale.set(2.6, 2.6, 1);
        glow.position.copy(lamp.position);
        group.add(glow);
      }
      const wire = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.035, 0.035), poleMat);
      wire.position.y = 6.32;
      group.add(wire);
      group.userData = { slot: i };
      scene.add(group);
      poles.push(group);
    }

    // Runner.
    const rig = buildRunner();
    rig.root.scale.setScalar(1.14);
    scene.add(rig.root);
    const blobShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false }));
    blobShadow.rotation.x = -Math.PI / 2;
    blobShadow.position.y = 0.02;
    scene.add(blobShadow);

    // Obstacle pools keyed by logic object identity.
    const liveries = [
      ['#b91c2e', '#ffd60a'], ['#1d4ed8', '#7dd3fc'], ['#0f766e', '#fde68a'],
    ].map(([livery, stripe]) => {
      const sideTex = trainSideTexture(livery, stripe);
      const frontTex = trainFrontTexture(livery, stripe);
      return {
        side: new THREE.MeshStandardMaterial({
          map: sideTex, roughness: 0.38, metalness: 0.35,
        }),
        front: new THREE.MeshStandardMaterial({
          map: frontTex, roughness: 0.38, metalness: 0.3,
          emissive: 0xffffff, emissiveMap: frontTex, emissiveIntensity: 0.28,
        }),
        roof: new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.5, metalness: 0.55 }),
      };
    });
    const hazardTex = hazardTexture('#ffd60a', '#1d1d24');
    const rampTex = hazardTexture('#f97316', '#fff7ed');
    const signTex = signTexture();
    const obstacleMeshes = new Map();
    let trainVariant = 0;
    function meshForObstacle(o) {
      let mesh = obstacleMeshes.get(o);
      if (mesh) return mesh;
      if (o.type === 'train') {
        mesh = buildTrain(liveries[trainVariant++ % liveries.length], o.length);
      } else if (o.type === 'barrier') mesh = buildBarrier(hazardTex);
      else if (o.type === 'gantry') mesh = buildGantry(signTex);
      else mesh = buildRamp(rampTex);
      obstacleMeshes.set(o, mesh);
      scene.add(mesh);
      return mesh;
    }

    // Instanced coins.
    const COIN_MAX = 140;
    const coinMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.34, 0.34, 0.09, 24),
      new THREE.MeshStandardMaterial({
        color: 0xffc21f, metalness: 0.85, roughness: 0.24,
        emissive: 0xcc7a00, emissiveIntensity: 0.55,
      }),
      COIN_MAX);
    coinMesh.castShadow = true;
    coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(coinMesh);
    const coinDummy = new THREE.Object3D();

    // Particles (coin sparkles, landing dust, crash burst).
    const PARTICLE_MAX = 320;
    const pGeo = new THREE.BufferGeometry();
    const pPos = new Float32Array(PARTICLE_MAX * 3);
    const pCol = new Float32Array(PARTICLE_MAX * 3);
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
      size: 0.16, vertexColors: true, transparent: true, opacity: 0.95,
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
          if (e === 'coin') burst(px, state.y + 1, -0.4, 10, 0xffd54a);
          else if (e === 'crash') {
            burst(px, state.y + 1, -0.4, 26, 0xff5347, 4, 3.4);
            shake = 0.55;
          } else if (e === 'land') burst(px, state.y + 0.12, 0.2, 8, 0xcbb7ff, 1.8, 0.8);
          else if (e === 'ramp') burst(px, 0.6, -0.6, 12, 0x7dd3fc);
          else if (e === 'over') {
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

      // Runner transform + pose.
      const laneVel = dt > 0 ? (state.lanePos - lastLanePos) / dt : 0;
      lastLanePos = state.lanePos;
      const px = (state.lanePos - 1) * METRO.laneWidth;
      rig.root.position.set(px, state.y, 0);
      const blink = state.invulnerable > 0 && Math.floor(now / 90) % 2 === 0;
      rig.root.visible = !blink;
      poseRunner(rig, playing || phaseRef.current === 'over' ? state : { ...state, sliding: 0, grounded: true, vy: 0 }, elapsed, laneVel);
      blobShadow.position.x = px;
      const groundY = state.onRoof ? METRO.trainHeight : 0;
      blobShadow.position.y = groundY + 0.03;
      const airGap = Math.max(0, state.y - groundY);
      blobShadow.scale.setScalar(Math.max(0.45, 1 - airGap * 0.16));
      blobShadow.material.opacity = Math.max(0.12, 0.34 - airGap * 0.07);

      // World scroll: track texture + recycled scenery.
      trackTex.offset.y = (state.distance / (220 / 26)) % 1;
      concreteTex.offset.y = (state.distance / (220 / 60)) % 1;
      const segment = 11;
      for (const b of buildings) {
        const { side, slot, w } = b.userData;
        const cycle = 22 * segment;
        const z = -(((slot * segment - state.distance) % cycle + cycle) % cycle) + 12;
        b.position.set(side * (9.3 + w / 2), b.geometry.parameters.height / 2 - 0.4, z);
      }
      for (const pole of poles) {
        const cycle = 14 * 16;
        const z = -(((pole.userData.slot * 16 - state.distance) % cycle + cycle) % cycle) + 10;
        pole.position.z = z;
      }
      for (const cloud of clouds) {
        cloud.position.x += dt * 0.55;
        if (cloud.position.x > 120) cloud.position.x = -120;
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
          obstacleMeshes.delete(o);
        }
      }

      // Coins (instanced, spinning, bobbing).
      let coinCount = 0;
      for (const p of state.pickups) {
        if (coinCount >= COIN_MAX) break;
        const z = -(p.z - state.distance);
        if (z < -115 || z > 12) continue;
        coinDummy.position.set(
          (p.lane - 1) * METRO.laneWidth,
          p.y + Math.sin(elapsed * 3.2 + p.z) * 0.07,
          z);
        coinDummy.rotation.set(Math.PI / 2, 0, elapsed * 3.6 + p.z);
        coinDummy.scale.setScalar(1);
        coinDummy.updateMatrix();
        coinMesh.setMatrixAt(coinCount++, coinDummy.matrix);
      }
      coinMesh.count = coinCount;
      coinMesh.instanceMatrix.needsUpdate = true;

      // Particles.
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

      // Camera: smooth follow + FOV kick + crash shake.
      shake = Math.max(0, shake - dt * 1.6);
      const speedT = (state.speed - METRO.startSpeed) / (METRO.maxSpeed - METRO.startSpeed);
      const targetFov = 62 + speedT * 13;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
        camera.updateProjectionMatrix();
      }
      camPos.x += (px * 0.58 - camPos.x) * Math.min(1, dt * 6);
      camPos.y += ((4.7 + state.y * 0.34) - camPos.y) * Math.min(1, dt * 5);
      camPos.z = 7.7;
      camera.position.set(
        camPos.x + (Math.random() - 0.5) * shake * 0.5,
        camPos.y + (Math.random() - 0.5) * shake * 0.4,
        camPos.z);
      camera.lookAt(px * 0.82, 1.25 + state.y * 0.4, -12);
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
        fill={filled ? '#ff4757' : 'rgba(255,255,255,0.18)'}
        stroke="rgba(0,0,0,0.35)" strokeWidth="1"
      />
    </svg>
  );

  const overlayBtn = {
    border: 'none', background: 'linear-gradient(180deg,#ffe500,#ffb02e)',
    color: '#1d1405', borderRadius: 999, padding: '12px 34px', fontWeight: 900,
    fontSize: 16, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
    boxShadow: '0 10px 28px rgba(255,176,46,0.45)',
  };
  const padBtn = {
    width: 54, height: 54, borderRadius: '50%',
    border: '1px solid rgba(255,255,255,0.4)',
    background: 'rgba(10,10,24,0.55)', color: '#fff', fontSize: 20,
    fontWeight: 900, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
    backdropFilter: 'blur(4px)',
  };

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 420, display: 'flex',
      flexDirection: 'column', background: '#14102a', color: '#fff',
      fontFamily: 'Barlow, sans-serif', overflow: 'hidden',
    }}>
      <div style={{
        display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap',
        padding: '8px 14px', background: 'linear-gradient(90deg,#1d1438,#2b1b4d)',
        borderBottom: '1px solid rgba(255,229,0,0.35)', fontSize: 14,
      }}>
        <span style={{ fontSize: 20, fontWeight: 900, letterSpacing: 0.4 }}>
          Metro <span style={{ color: '#FFE500' }}>Rush</span>
          <span style={{
            marginLeft: 8, fontSize: 10, fontWeight: 900, color: '#14102a',
            background: '#FFE500', borderRadius: 6, padding: '2px 6px',
            verticalAlign: 'middle',
          }}>3D</span>
        </span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 18 }}>{hud.score.toLocaleString()}</b></span>
        <span>Coins <b style={{ color: '#FFC21F', fontSize: 18 }}>{hud.coins}</b></span>
        <span style={{ display: 'inline-flex', gap: 3 }} aria-label={`${hud.hearts} hearts`}>
          {[0, 1, 2].map((i) => <React.Fragment key={i}>{heart(i < hud.hearts)}</React.Fragment>)}
        </span>
        <span style={{ opacity: 0.9 }}>{hud.speed} km/h</span>
        <span style={{ opacity: 0.75 }}>Best {Math.max(best, hud.score).toLocaleString()}</span>
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8, alignItems: 'center' }}>
          <span style={{ opacity: 0.6, fontSize: 12 }}>{hud.fps ? `${hud.fps} fps` : ''}</span>
          <button
            type="button" onClick={cycleQuality}
            aria-label={`Graphics quality ${QUALITY[quality].label}, tap to change`}
            style={{
              border: '1px solid rgba(255,229,0,0.5)', background: 'rgba(16,14,32,0.9)',
              color: '#fff', borderRadius: 999, padding: '5px 12px', fontWeight: 800,
              fontSize: 12, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
            }}
          >
            Quality: {QUALITY[quality].label}
          </button>
        </span>
      </div>

      <div
        ref={mountRef}
        role="application"
        aria-label="Metro Rush 3D endless runner. Arrow keys or swipe: switch lanes, jump barriers, slide under gantries, dodge trains."
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={{
          position: 'relative', flex: 1, minHeight: 340,
          touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
        }}
      >
        {phase !== 'playing' && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center',
            background: 'radial-gradient(circle at 50% 42%, rgba(20,12,44,0.18), rgba(8,6,20,0.72))',
            padding: 20, zIndex: 3,
          }}>
            <div style={{ fontSize: 34, fontWeight: 900, textShadow: '0 4px 24px rgba(0,0,0,0.7)' }}>
              {phase === 'over' ? 'End of the line' : 'Metro Rush'}
            </div>
            <div style={{ maxWidth: 460, fontSize: 15, lineHeight: 1.5, textShadow: '0 2px 10px rgba(0,0,0,0.8)' }}>
              {phase === 'over'
                ? `Score ${hud.score.toLocaleString()} · ${hud.coins} coins. The same hourly course awaits — beat your room rival.`
                : 'Sprint the sunset metro: switch lanes, leap barriers, slide under gantries, ride train roofs off the ramps and grab every coin. Same hourly course for the whole room.'}
            </div>
            <button type="button" style={overlayBtn} onClick={start}>
              {phase === 'over' ? 'Run again' : 'Start running'}
            </button>
            <div style={{ fontSize: 12.5, opacity: 0.9 }}>
              ← → lanes · ↑ / Space jump · ↓ slide · swipe on touch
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
                onPointerDown={() => input('left')}>←</button>
              <button type="button" style={padBtn} aria-label="Move right"
                onPointerDown={() => input('right')}>→</button>
            </div>
            <div style={{ display: 'flex', gap: 10, pointerEvents: 'auto' }}>
              <button type="button" style={padBtn} aria-label="Slide"
                onPointerDown={() => input('slide')}>↓</button>
              <button type="button" style={padBtn} aria-label="Jump"
                onPointerDown={() => input('jump')}>↑</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
