import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  PEN, createPenFightState, resetRound, applyShot, stepPhysics,
  flickToVelocity, aiShot, penFightScore, other,
} from './penFightLogic.js';
import { postGameSync } from './builtinGames.js';
import { sfx, isMuted, toggleMuted } from './juice.jsx';

/**
 * Pen Fight 3D — CoGether's original school-desk duel.
 * Three.js/WebGL, everything procedural (no external assets), styled
 * after the pastel cover art: glossy red vs blue ballpoint pens with
 * determined little faces, duelling on a spiral notebook on a soft
 * pastel desk with a succulent, eraser, sticky notes and a mug.
 *
 * Controls (mouse + touch): on your turn, press and pull back anywhere
 * on the desk like a slingshot — the dotted arrow shows direction and
 * the meter shows power — then release to flick. Slide into the rival
 * pen and knock it off the notebook edge to win the round; fall off
 * yourself (or both pens fall) and the rival takes it. Turns alternate
 * after each flick settles, the AI rival flicks back, first to three
 * rounds (best of five) wins the match. Pure physics lives in
 * penFightLogic.js so it is unit-tested in Node.
 */

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Spiral-notebook page: cream paper, ruled lines, washi tape, doodles. */
function deskTopTexture() {
  return canvasTexture(1024, 656, (ctx, w, h) => {
    const paper = ctx.createLinearGradient(0, 0, w, h);
    paper.addColorStop(0, '#fffdf6');
    paper.addColorStop(0.55, '#fff8ea');
    paper.addColorStop(1, '#fdf0da');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    // Soft top-light sheen so the page never reads flat.
    const sheen = ctx.createRadialGradient(w * 0.32, h * 0.16, 60, w * 0.32, h * 0.16, w * 0.85);
    sheen.addColorStop(0, 'rgba(255,255,255,0.75)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
    // Ruled notebook lines.
    ctx.strokeStyle = 'rgba(110,168,225,0.42)';
    ctx.lineWidth = 2.5;
    for (let y = 66; y < h - 20; y += 52) {
      ctx.beginPath(); ctx.moveTo(28, y); ctx.lineTo(w - 28, y); ctx.stroke();
    }
    // Pink margin line, like a school notebook.
    ctx.strokeStyle = 'rgba(244,130,160,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(86, 24); ctx.lineTo(86, h - 24); ctx.stroke();
    // Faint pencil doodles in the corners (stars, a heart, squiggles).
    ctx.strokeStyle = 'rgba(240,170,90,0.5)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const star = (cx, cy, r) => {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
        const x = cx + Math.cos(a) * r; const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.stroke();
    };
    star(150, 108, 20); star(w - 140, h - 104, 16); star(w - 118, 128, 12);
    ctx.strokeStyle = 'rgba(244,130,160,0.5)';
    ctx.beginPath();
    ctx.moveTo(150, h - 92);
    ctx.bezierCurveTo(112, h - 132, 150, h - 158, 150, h - 126);
    ctx.bezierCurveTo(150, h - 158, 188, h - 132, 150, h - 92);
    ctx.stroke();
    // Centre ring + halfway line: soft coral / sky, dashed like chalk.
    ctx.strokeStyle = 'rgba(244,114,96,0.75)';
    ctx.lineWidth = 9;
    ctx.setLineDash([26, 14]);
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 116, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(96,165,225,0.5)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(w / 2, 40); ctx.lineTo(w / 2, h - 40); ctx.stroke();
    // Edge band: pastel blue frame with white dashes = the drop-off edge.
    ctx.strokeStyle = '#a8cfee';
    ctx.lineWidth = 30;
    ctx.strokeRect(15, 15, w - 30, h - 30);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 6;
    ctx.setLineDash([30, 22]);
    ctx.strokeRect(15, 15, w - 30, h - 30);
    ctx.setLineDash([]);
    // Washi-tape strips holding the page corners down.
    const tape = (x, y, rot, color) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.roundRect(-64, -17, 128, 34, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.arc(i * 26, 0, 4.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    };
    tape(70, 44, -0.5, 'rgba(148,216,196,0.8)');
    tape(w - 70, 44, 0.5, 'rgba(251,196,150,0.85)');
    tape(w - 70, h - 44, -0.5, 'rgba(168,207,238,0.85)');
  });
}

const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({
  color, roughness: 0.55, metalness: 0.05, ...opts,
});

/** Glossy plastic with a clearcoat sheen, like the cover-art pens. */
const gloss = (color, opts = {}) => new THREE.MeshPhysicalMaterial({
  color, roughness: 0.22, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.25, ...opts,
});

function ball(r, material, x = 0, y = 0, z = 0, sy = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), material);
  m.position.set(x, y, z);
  m.scale.y = sy;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A glossy ballpoint pen lying along +X, centred on the origin. */
function buildPen({ body, cap, accent }) {
  const pen = new THREE.Group();
  const L = PEN.penLen;
  const R = PEN.penR;
  const alongX = (mesh, x) => {
    mesh.rotation.z = Math.PI / 2; // cylinder/cone Y axis -> X axis
    mesh.position.x = x;
    mesh.castShadow = true;
    pen.add(mesh);
    return mesh;
  };
  // Main barrel with rounded shoulders.
  alongX(new THREE.Mesh(
    new THREE.CylinderGeometry(R * 0.96, R, L * 0.6, 32), gloss(body),
  ), -L * 0.04);
  pen.add(ball(R * 0.96, gloss(body), L * 0.26, 0, 0));
  // Chunkier cap (rear half) with a domed end + clear band, like the cover.
  alongX(new THREE.Mesh(
    new THREE.CylinderGeometry(R * 1.14, R * 1.14, L * 0.3, 32), gloss(cap),
  ), -L * 0.37);
  const capDome = ball(R * 1.14, gloss(cap), -L * 0.52, 0, 0);
  capDome.scale.x = 0.55;
  pen.add(capDome);
  alongX(new THREE.Mesh(
    new THREE.CylinderGeometry(R * 1.16, R * 1.16, L * 0.045, 32),
    gloss(0xffffff, { transparent: true, opacity: 0.55, roughness: 0.08 }),
  ), -L * 0.215);
  // Click button.
  alongX(new THREE.Mesh(
    new THREE.CapsuleGeometry(R * 0.52, L * 0.05, 6, 16), gloss(accent),
  ), -L * 0.565);
  // Clear grip section showing the ink tube inside.
  alongX(new THREE.Mesh(
    new THREE.CylinderGeometry(R * 0.72, R * 0.94, L * 0.16, 32),
    gloss(0xeaf6ff, { transparent: true, opacity: 0.45, roughness: 0.06 }),
  ), L * 0.34);
  alongX(new THREE.Mesh(
    new THREE.CylinderGeometry(R * 0.3, R * 0.3, L * 0.2, 12), gloss(body, { roughness: 0.35 }),
  ), L * 0.33);
  // Grip rings.
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.86, R * 0.13, 10, 28), gloss(accent, { roughness: 0.35 }),
    );
    ring.rotation.y = Math.PI / 2; // torus axis Z -> pen axis X
    ring.position.x = L * (0.285 + i * 0.05);
    ring.castShadow = true;
    pen.add(ring);
  }
  // Shiny metal nose + writing tip with an ink dot.
  const tip = alongX(new THREE.Mesh(
    new THREE.ConeGeometry(R * 0.62, L * 0.13, 24),
    mat(0xd7dee8, { metalness: 0.9, roughness: 0.18 }),
  ), L * 0.475);
  tip.rotation.z = -Math.PI / 2; // cone point toward +X
  pen.add(ball(R * 0.2, gloss(accent), L * 0.545, 0, 0));
  // Pocket clip: rounded bar with ball ends, hugging the cap.
  const clip = new THREE.Mesh(
    new THREE.CapsuleGeometry(R * 0.3, L * 0.2, 6, 14), gloss(accent, { roughness: 0.3 }),
  );
  clip.rotation.z = Math.PI / 2;
  clip.scale.z = 1.7;
  clip.position.set(-L * 0.38, R * 1.22, 0);
  clip.castShadow = true;
  pen.add(clip);
  pen.add(ball(R * 0.34, gloss(accent), -L * 0.24, R * 1.05, 0));
  // Long glossy highlight stripe along the barrel.
  const stripe = new THREE.Mesh(
    new THREE.CapsuleGeometry(R * 0.2, L * 0.42, 4, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }),
  );
  stripe.rotation.z = Math.PI / 2;
  stripe.scale.y = 1; stripe.scale.z = 0.55;
  stripe.position.set(-L * 0.08, R * 0.78, R * 0.52);
  pen.add(stripe);
  // Determined little face on top of the barrel (cover-art expression):
  // white eyes, pupils glancing at the rival, angled brows, tiny mouth.
  const face = new THREE.Group();
  for (const side of [-1, 1]) {
    const eye = ball(R * 0.34, gloss(0xffffff, { roughness: 0.15 }),
      -L * 0.13, R * 0.86, side * R * 0.42);
    eye.scale.y = 0.55;
    face.add(eye);
    const pupil = ball(R * 0.17, mat(0x1c2430, { roughness: 0.25 }),
      -L * 0.115, R * 1.02, side * R * 0.42);
    pupil.scale.y = 0.6;
    face.add(pupil);
    const glint = ball(R * 0.06, new THREE.MeshBasicMaterial({ color: 0xffffff }),
      -L * 0.1, R * 1.12, side * R * 0.36);
    face.add(glint);
    const brow = new THREE.Mesh(
      new THREE.CapsuleGeometry(R * 0.09, R * 0.5, 4, 8), mat(0x1c2430, { roughness: 0.4 }),
    );
    brow.rotation.x = Math.PI / 2;
    brow.rotation.y = side * 0.55; // angled down toward the middle = determined
    brow.position.set(-L * 0.185, R * 0.98, side * R * 0.44);
    face.add(brow);
    const cheek = ball(R * 0.2,
      new THREE.MeshBasicMaterial({ color: 0xff9d9d, transparent: true, opacity: 0.55 }),
      -L * 0.055, R * 0.82, side * R * 0.72);
    cheek.scale.y = 0.35;
    face.add(cheek);
  }
  const mouth = new THREE.Mesh(
    new THREE.TorusGeometry(R * 0.22, R * 0.07, 8, 16, Math.PI), mat(0x1c2430, { roughness: 0.4 }),
  );
  mouth.rotation.x = Math.PI / 2;
  mouth.rotation.z = Math.PI; // flat determined arc
  mouth.position.set(-L * 0.045, R * 0.94, 0);
  face.add(mouth);
  pen.add(face);
  return pen;
}

function buildScene(scene) {
  scene.background = new THREE.Color(0xfdf0dc);
  scene.fog = new THREE.Fog(0xfdf0dc, 30, 55);

  scene.add(new THREE.HemisphereLight(0xfff6e6, 0xbcd6ee, 1.05));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.0);
  sun.position.set(6, 12, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -10; sun.shadow.camera.right = 10;
  sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -10;
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xcfe6ff, 0.55);
  fill.position.set(-7, 6, -6);
  scene.add(fill);
  const bounce = new THREE.PointLight(0xffd9c2, 12, 30, 1.8);
  bounce.position.set(-5, 4, 7);
  scene.add(bounce);

  const W = PEN.tableHalfW * 2;
  const D = PEN.tableHalfD * 2;
  const DESK_Y = -0.62; // pastel desk surface the notebook rests on

  // Pastel desk: big soft slab with a cream-to-peach gradient + blobs.
  const deskTex = canvasTexture(1024, 768, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#fdf3e0');
    g.addColorStop(0.5, '#fbe8d2');
    g.addColorStop(1, '#f6ddc4');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const blob = (x, y, r, c) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.72, 0.4, 0, Math.PI * 2);
      ctx.fill();
    };
    blob(w * 0.1, h * 0.14, 190, 'rgba(251,205,170,0.5)');
    blob(w * 0.92, h * 0.1, 210, 'rgba(178,226,214,0.45)');
    blob(w * 0.88, h * 0.92, 240, 'rgba(168,207,238,0.4)');
    blob(w * 0.06, h * 0.9, 170, 'rgba(251,196,206,0.4)');
    // Tiny confetti sprinkles, cover-art style.
    const cols = ['rgba(96,165,225,0.5)', 'rgba(244,114,96,0.45)', 'rgba(240,180,90,0.55)', 'rgba(94,214,181,0.5)'];
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = cols[i % cols.length];
      const x = ((i * 173) % 997) / 997 * w;
      const y = ((i * 311) % 991) / 991 * h;
      ctx.beginPath(); ctx.arc(x, y, 3 + (i % 3) * 2, 0, Math.PI * 2); ctx.fill();
    }
  });
  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(30, 0.5, 22),
    mat(0xfbe8d2, { roughness: 0.9 }),
  );
  desk.position.y = DESK_Y - 0.25;
  desk.receiveShadow = true;
  scene.add(desk);
  const deskTop = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 22),
    new THREE.MeshStandardMaterial({ map: deskTex, roughness: 0.9 }),
  );
  deskTop.rotation.x = -Math.PI / 2;
  deskTop.position.y = DESK_Y + 0.001;
  deskTop.receiveShadow = true;
  scene.add(deskTop);

  // Notebook: pastel-blue cover peeking out, stacked pages, ruled top page.
  const cover = box(W + 0.55, 0.16, D + 0.55, gloss(0xa8cfee, { roughness: 0.45 }), 0.14, -0.54, 0.14);
  scene.add(cover);
  scene.add(box(W + 0.3, 0.14, D + 0.3, mat(0xf3ead8, { roughness: 0.85 }), 0.06, -0.4, 0.06));
  scene.add(box(W + 0.14, 0.12, D + 0.14, mat(0xfffaf0, { roughness: 0.85 }), 0.02, -0.28, 0.02));
  const pageEdge = mat(0xfff6e4, { roughness: 0.8 });
  const topMat = new THREE.MeshStandardMaterial({
    map: deskTopTexture(), roughness: 0.65, metalness: 0.0,
  });
  const page = new THREE.Mesh(
    new THREE.BoxGeometry(W, 0.22, D),
    [pageEdge, pageEdge, topMat, pageEdge, pageEdge, pageEdge],
  );
  page.position.y = -0.11;
  page.castShadow = true;
  page.receiveShadow = true;
  scene.add(page);
  // Spiral binding rings along the left edge.
  const ringMat = mat(0x9db8cc, { metalness: 0.75, roughness: 0.3 });
  for (let i = 0; i < 11; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.045, 10, 22), ringMat);
    ring.position.set(-W / 2 - 0.12, -0.16, -D / 2 + 0.45 + i * ((D - 0.9) / 10));
    ring.rotation.y = Math.PI / 2.6;
    ring.castShadow = true;
    scene.add(ring);
  }

  /* ---- desk props (around the notebook, never on the play surface) ---- */
  // Succulent in a white pot, top-right like the cover.
  const plant = new THREE.Group();
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.48, 0.85, 24), gloss(0xffffff, { roughness: 0.35 }),
  );
  pot.position.y = 0.43; pot.castShadow = true; pot.receiveShadow = true;
  plant.add(pot);
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.09, 10, 28), gloss(0xf6e3d3));
  potRim.rotation.x = Math.PI / 2; potRim.position.y = 0.86; potRim.castShadow = true;
  plant.add(potRim);
  plant.add(ball(0.52, mat(0x8a6a52, { roughness: 1 }), 0, 0.86, 0, 0.35));
  const leafCols = [0x7fd6a8, 0x5ec98f, 0xa5e3bc];
  for (let ringI = 0; ringI < 3; ringI++) {
    const n = 8 - ringI * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ringI * 0.5;
      const leaf = ball(0.3 - ringI * 0.05, gloss(leafCols[ringI], { roughness: 0.4 }),
        Math.cos(a) * (0.34 - ringI * 0.1), 1.02 + ringI * 0.22, Math.sin(a) * (0.34 - ringI * 0.1));
      leaf.scale.set(0.75, 1.25, 0.75);
      leaf.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
      plant.add(leaf);
    }
  }
  plant.position.set(W / 2 + 2.1, DESK_Y, -D / 2 - 0.7);
  scene.add(plant);

  // Chunky eraser (yellow with a peach band), bottom-right.
  const eraser = new THREE.Group();
  const eraserBody = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.42, 0.85, 8, 18), gloss(0xffd95e, { roughness: 0.5 }),
  );
  eraserBody.rotation.z = Math.PI / 2;
  eraserBody.scale.set(1, 1, 0.72);
  eraserBody.castShadow = true; eraserBody.receiveShadow = true;
  eraser.add(eraserBody);
  const eraserBand = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.44, 0.22, 8, 18), gloss(0xffb59a, { roughness: 0.5 }),
  );
  eraserBand.rotation.z = Math.PI / 2;
  eraserBand.scale.set(1, 1, 0.74);
  eraserBand.position.x = 0.42;
  eraserBand.castShadow = true;
  eraser.add(eraserBand);
  eraser.position.set(W / 2 + 1.5, DESK_Y + 0.4, D / 2 + 0.9);
  eraser.rotation.y = -0.5;
  scene.add(eraser);

  // Sticky-note stack, top-left, slightly fanned.
  const noteCols = [0xffc9d6, 0xfff3a6, 0xb8ecd9];
  noteCols.forEach((c, i) => {
    const note = box(1.5, 0.07, 1.5, mat(c, { roughness: 0.85 }),
      -W / 2 - 1.9 + i * 0.09, DESK_Y + 0.06 + i * 0.075, -D / 2 - 0.5);
    note.rotation.y = -0.28 + i * 0.17;
    scene.add(note);
  });

  // Mug of cocoa, bottom-left, with a torus handle and marshmallow.
  const mug = new THREE.Group();
  const mugBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.58, 0.5, 1.0, 28), gloss(0x8fc7ec, { roughness: 0.3 }),
  );
  mugBody.position.y = 0.5; mugBody.castShadow = true; mugBody.receiveShadow = true;
  mug.add(mugBody);
  const cocoa = new THREE.Mesh(
    new THREE.CircleGeometry(0.52, 28), mat(0x7a4a2b, { roughness: 0.35 }),
  );
  cocoa.rotation.x = -Math.PI / 2; cocoa.position.y = 0.97;
  mug.add(cocoa);
  mug.add(ball(0.17, gloss(0xffffff, { roughness: 0.5 }), 0.14, 1.0, 0.08, 0.7));
  mug.add(ball(0.13, gloss(0xffe3ec, { roughness: 0.5 }), -0.18, 0.99, -0.1, 0.7));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.1, 12, 24), gloss(0x8fc7ec, { roughness: 0.3 }));
  handle.position.set(-0.62, 0.52, 0);
  handle.castShadow = true;
  mug.add(handle);
  const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.6, 0.1, 28), gloss(0xffffff, { roughness: 0.35 }));
  saucer.position.y = 0.05; saucer.castShadow = true; saucer.receiveShadow = true;
  mug.add(saucer);
  mug.position.set(-W / 2 - 2.0, DESK_Y, D / 2 + 0.7);
  scene.add(mug);

  // A spare pencil + paperclip lying on the desk.
  const pencil = new THREE.Group();
  const pencilBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 2.6, 6), gloss(0x9fd0f2, { roughness: 0.4 }),
  );
  pencilBody.rotation.z = Math.PI / 2; pencilBody.castShadow = true;
  pencil.add(pencilBody);
  const pencilTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 12), mat(0xf2d8b0, { roughness: 0.7 }));
  pencilTip.rotation.z = -Math.PI / 2; pencilTip.position.x = 1.5; pencilTip.castShadow = true;
  pencil.add(pencilTip);
  pencil.add(ball(0.05, mat(0x333a45), 1.72, 0, 0));
  const pencilEnd = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.3, 12), gloss(0xffa8bc));
  pencilEnd.rotation.z = Math.PI / 2; pencilEnd.position.x = -1.42; pencilEnd.castShadow = true;
  pencil.add(pencilEnd);
  pencil.position.set(W / 2 + 0.6, DESK_Y + 0.12, -D / 2 - 1.9);
  pencil.rotation.y = 0.42;
  scene.add(pencil);
  const clipProp = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.05, 8, 28),
    mat(0x9fd0f2, { metalness: 0.6, roughness: 0.35 }),
  );
  clipProp.rotation.x = Math.PI / 2;
  clipProp.scale.set(1.7, 1, 1);
  clipProp.position.set(-2.6, DESK_Y + 0.06, D / 2 + 1.6);
  clipProp.castShadow = true;
  scene.add(clipProp);
}

export default function PenFight3D() {
  const mountRef = useRef(null);
  const stateRef = useRef(null);
  if (!stateRef.current) stateRef.current = createPenFightState(Date.now() % 100000);
  const dragRef = useRef(null); // {startX, startY, vx, vz, power} while aiming
  const [hud, setHud] = useState({
    wins: { player: 0, opponent: 0 }, round: 1, turn: 'player',
    phase: 'aim', message: stateRef.current.message, power: 0, muted: isMuted(),
  });

  const restart = () => {
    stateRef.current = createPenFightState(Date.now() % 100000);
    dragRef.current = null;
    postGameSync({ score: 0 });
    setHud((h) => ({
      ...h, wins: { player: 0, opponent: 0 }, round: 1, turn: 'player',
      phase: 'aim', message: stateRef.current.message, power: 0,
    }));
  };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    buildScene(scene);
    const camera = new THREE.PerspectiveCamera(46, 1.6, 0.1, 80);

    const penMeshes = {
      player: buildPen({ body: 0xf4483c, cap: 0xd92b20, accent: 0xa31610 }),
      opponent: buildPen({ body: 0x3d9be9, cap: 0x1f7fd1, accent: 0x145a96 }),
    };
    scene.add(penMeshes.player, penMeshes.opponent);

    // Aim guide: dotted prediction + arrowhead, recoloured by power.
    const aimGroup = new THREE.Group();
    const dotGeo = new THREE.SphereGeometry(0.09, 10, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0x5ec98f, transparent: true, opacity: 0.9 });
    const dots = [];
    for (let i = 0; i < 16; i++) {
      const d = new THREE.Mesh(dotGeo, dotMat);
      aimGroup.add(d);
      dots.push(d);
    }
    const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 14), dotMat);
    aimGroup.add(arrowHead);
    aimGroup.visible = false;
    scene.add(aimGroup);

    // Hit spark particles (pooled Points).
    const P_COUNT = 90;
    const pPos = new Float32Array(P_COUNT * 3);
    const pVel = new Float32Array(P_COUNT * 3);
    let pLife = 0;
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const starTex = canvasTexture(64, 64, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? 30 : 11;
        const x = 32 + Math.cos(a) * r; const y = 32 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.fill();
    });
    const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
      color: 0xffcf4d, size: 0.34, map: starTex, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    particles.frustumCulled = false;
    scene.add(particles);
    const burst = (x, z, strength) => {
      for (let i = 0; i < P_COUNT; i++) {
        pPos[i * 3] = x; pPos[i * 3 + 1] = 0.25; pPos[i * 3 + 2] = z;
        const a = Math.random() * Math.PI * 2;
        const sp = (0.6 + Math.random() * 1.8) * Math.min(2, strength * 0.4);
        pVel[i * 3] = Math.cos(a) * sp;
        pVel[i * 3 + 1] = 1.2 + Math.random() * 2.2;
        pVel[i * 3 + 2] = Math.sin(a) * sp;
      }
      pGeo.attributes.position.needsUpdate = true;
      pLife = 0.55;
      ring.position.set(x, 0.1, z);
      ringLife = 0.45;
      ringScale = 0.5 + Math.min(1.6, strength * 0.28);
    };
    // Expanding impact ring on the page.
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1, 40),
      new THREE.MeshBasicMaterial({
        color: 0xffb59a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.1;
    scene.add(ring);
    let ringLife = 0;
    let ringScale = 1;
    // Spin trails: pooled soft sprites dropped behind fast-moving pens.
    const trailTex = canvasTexture(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    const TRAIL_N = 30;
    const trails = {};
    for (const [id, color] of [['player', 0xff8a7a], ['opponent', 0x7cc4f5]]) {
      trails[id] = { idx: 0, timer: 0, sprites: [] };
      for (let i = 0; i < TRAIL_N; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: trailTex, color, transparent: true, opacity: 0, depthWrite: false,
        }));
        sp.scale.set(0.55, 0.55, 1);
        sp.userData.life = 0;
        scene.add(sp);
        trails[id].sprites.push(sp);
      }
    }

    function resize() {
      const w = mount.clientWidth || 640;
      const h = mount.clientHeight || 420;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Pull back on narrow screens so the whole desk stays in frame.
      camera.fov = camera.aspect < 1 ? 62 : camera.aspect < 1.4 ? 52 : 46;
      camera.updateProjectionMatrix();
    }
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);
    resize();

    /* -------- pointer aiming (mouse + touch via Pointer Events) -------- */
    const el = renderer.domElement;
    const toWorldDrag = (dxPx, dyPx) => {
      const maxDragPx = Math.max(120, Math.min(mount.clientWidth, mount.clientHeight) * 0.55);
      const scale = 3.2 / maxDragPx; // 3.2 world units = full power
      return { x: dxPx * scale, z: dyPx * scale };
    };
    const onDown = (e) => {
      const st = stateRef.current;
      if (st.phase !== 'aim' || st.turn !== 'player') return;
      el.setPointerCapture(e.pointerId);
      dragRef.current = { startX: e.clientX, startY: e.clientY, vx: 0, vz: 0, power: 0 };
    };
    const onMove = (e) => {
      const drag = dragRef.current;
      if (!drag) return;
      const w = toWorldDrag(e.clientX - drag.startX, e.clientY - drag.startY);
      const shot = flickToVelocity(w.x, w.z);
      drag.vx = shot ? shot.vx : 0;
      drag.vz = shot ? shot.vz : 0;
      drag.power = shot ? shot.power : 0;
    };
    const onUp = () => {
      const drag = dragRef.current;
      dragRef.current = null;
      if (!drag || drag.power <= 0) return;
      if (applyShot(stateRef.current, drag.vx, drag.vz)) sfx.whoosh();
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);

    /* -------- game loop -------- */
    let raf = 0;
    let last = performance.now();
    let aiAt = 0; // timestamp for the rival's flick
    let aiPending = null; // precomputed rival shot (for the telegraph)
    let roundEndAt = 0;
    let shake = 0;
    let lastSyncedScore = -1;
    let lastHudKey = '';
    const fall = { player: 0, opponent: 0 }; // visual fall progress 0..1
    const camTarget = new THREE.Vector3(0, -0.4, 0);

    const syncHud = (power) => {
      const st = stateRef.current;
      const key = [
        st.wins.player, st.wins.opponent, st.round, st.turn, st.phase,
        st.message, Math.round(power * 20),
      ].join('|');
      if (key === lastHudKey) return;
      lastHudKey = key;
      setHud((h) => ({
        ...h,
        wins: { ...st.wins }, round: st.round, turn: st.turn,
        phase: st.phase, message: st.message, power,
      }));
    };

    function frame(now) {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const st = stateRef.current;

      // Rival turn: brief think, telegraphed aim, then flick.
      if (st.phase === 'aim' && st.turn === 'opponent') {
        if (!aiPending) {
          aiPending = aiShot(st);
          aiAt = now + 1150;
        } else if (now >= aiAt) {
          if (applyShot(st, aiPending.vx, aiPending.vz)) sfx.whoosh();
          aiPending = null;
        }
      } else {
        aiPending = null;
      }

      // Next round after a short celebration pause.
      if (st.phase === 'roundEnd') {
        if (!roundEndAt) roundEndAt = now + 1900;
        else if (now >= roundEndAt) {
          roundEndAt = 0;
          st.round += 1;
          resetRound(st, other(st.lastRoundWinner || 'player'));
        }
      } else {
        roundEndAt = 0;
      }

      if (st.phase === 'rolling') {
        for (const ev of stepPhysics(st, dt)) {
          if (ev.startsWith('hit:')) {
            const strength = parseFloat(ev.slice(4));
            const midX = (st.pens.player.x + st.pens.opponent.x) / 2;
            const midZ = (st.pens.player.z + st.pens.opponent.z) / 2;
            burst(midX, midZ, strength);
            shake = Math.min(0.35, strength * 0.05);
            if (strength > 2.2) sfx.thud(); else sfx.pop(2);
          } else if (ev.startsWith('off:')) {
            sfx.buzz();
          } else if (ev.startsWith('round:')) {
            if (ev === 'round:player') sfx.chime(3); else sfx.buzz();
          } else if (ev.startsWith('over:')) {
            if (ev === 'over:player') sfx.fanfare();
            postGameSync({
              score: penFightScore(st), over: true, won: ev === 'over:player',
            });
            lastSyncedScore = penFightScore(st);
          }
        }
      }

      // Room score sync whenever it changes (round wins + solid hits).
      const score = penFightScore(st);
      if (score !== lastSyncedScore && st.phase !== 'over') {
        lastSyncedScore = score;
        postGameSync({ score });
      }

      // Sync pen meshes; a fallen pen tumbles off the edge visually.
      for (const id of ['player', 'opponent']) {
        const pen = st.pens[id];
        const mesh = penMeshes[id];
        fall[id] = pen.off
          ? Math.min(1, fall[id] + dt * 1.6)
          : Math.max(0, fall[id] - dt * 4);
        const f = fall[id];
        mesh.position.set(pen.x, PEN.penR - f * f * 3.4, pen.z);
        mesh.rotation.set(f * 2.4, -pen.angle, f * 1.2);
      }

      // Spin trails behind fast pens; impact ring expands and fades.
      for (const id of ['player', 'opponent']) {
        const pen = st.pens[id];
        const tr = trails[id];
        const speed = Math.hypot(pen.vx, pen.vz);
        tr.timer -= dt;
        if (!pen.off && speed > 2.4 && tr.timer <= 0) {
          tr.timer = 0.028;
          const sp = tr.sprites[tr.idx];
          tr.idx = (tr.idx + 1) % TRAIL_N;
          sp.position.set(pen.x, PEN.penR + 0.05, pen.z);
          const s = 0.4 + Math.min(0.55, speed * 0.045);
          sp.scale.set(s, s, 1);
          sp.userData.life = 0.42;
        }
        for (const sp of tr.sprites) {
          if (sp.userData.life > 0) {
            sp.userData.life -= dt;
            sp.material.opacity = Math.max(0, sp.userData.life / 0.42) * 0.4;
          } else sp.material.opacity = 0;
        }
      }
      if (ringLife > 0) {
        ringLife -= dt;
        const k = 1 - Math.max(0, ringLife) / 0.45;
        const rs = ringScale * (0.35 + k * 1.5);
        ring.scale.set(rs, rs, 1);
        ring.material.opacity = (1 - k) * 0.75;
      } else ring.material.opacity = 0;

      // Aim guide for the player's pull-back or the rival's telegraph.
      const drag = dragRef.current;
      let aim = null;
      if (drag && drag.power > 0 && st.phase === 'aim' && st.turn === 'player') {
        aim = { pen: st.pens.player, vx: drag.vx, vz: drag.vz, power: drag.power };
      } else if (aiPending && now > aiAt - 500) {
        const sp = Math.hypot(aiPending.vx, aiPending.vz);
        aim = {
          pen: st.pens.opponent, vx: aiPending.vx, vz: aiPending.vz,
          power: sp / PEN.maxShotSpeed,
        };
      }
      if (aim) {
        aimGroup.visible = true;
        const speed = Math.hypot(aim.vx, aim.vz) || 1;
        const ux = aim.vx / speed;
        const uz = aim.vz / speed;
        // Stopping distance under friction, capped for the guide.
        const reach = Math.min(7.5, (speed * speed) / (2 * (PEN.friction + PEN.drag * speed * 0.5)));
        dots.forEach((d, i) => {
          const t = (i + 1) / dots.length;
          const dist = reach * (1 - Math.pow(1 - t, 1.6)); // dots bunch as it slows
          d.position.set(aim.pen.x + ux * dist, 0.16, aim.pen.z + uz * dist);
          const s = 1 - t * 0.45;
          d.scale.set(s, s, s);
        });
        arrowHead.position.set(
          aim.pen.x + ux * (reach + 0.35), 0.16, aim.pen.z + uz * (reach + 0.35),
        );
        arrowHead.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0), new THREE.Vector3(ux, 0, uz),
        );
        dotMat.color.setHSL(0.36 - aim.power * 0.36, 0.9, 0.55); // green -> red
      } else {
        aimGroup.visible = false;
      }

      // Particles.
      if (pLife > 0) {
        pLife -= dt;
        for (let i = 0; i < P_COUNT; i++) {
          pVel[i * 3 + 1] -= 6.5 * dt;
          pPos[i * 3] += pVel[i * 3] * dt;
          pPos[i * 3 + 1] = Math.max(0.05, pPos[i * 3 + 1] + pVel[i * 3 + 1] * dt);
          pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
        }
        pGeo.attributes.position.needsUpdate = true;
        particles.material.opacity = Math.max(0, pLife / 0.55) * 0.95;
      } else {
        particles.material.opacity = 0;
      }

      // Gentle camera: drifts toward the action, shakes on impact.
      shake = Math.max(0, shake - dt * 1.4);
      const focusX = (st.pens.player.x + st.pens.opponent.x) / 2;
      camTarget.x += (focusX * 0.22 - camTarget.x) * Math.min(1, dt * 2.5);
      camera.position.set(
        camTarget.x + (Math.random() - 0.5) * shake,
        9.6 + (Math.random() - 0.5) * shake,
        8.6,
      );
      camera.lookAt(camTarget.x, -0.5, -0.2);

      syncHud(drag ? drag.power : 0);
      renderer.render(scene, camera);
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of mats) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
    // Engine mounts once; game state flows through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pips = (won, color) => (
    <span style={{ display: 'inline-flex', gap: 4 }}>
      {[0, 1, 2].map((i) => (
        <span key={i} style={{
          width: 15, height: 15, borderRadius: '50%',
          background: i < won
            ? `radial-gradient(circle at 32% 28%, #ffffff 0 18%, ${color} 42%)`
            : '#f1e4d2',
          border: '2px solid #ffffff',
          boxShadow: i < won ? `0 2px 7px ${color}88` : 'inset 0 1px 3px rgba(120,90,60,0.25)',
          display: 'inline-block',
        }} />
      ))}
    </span>
  );

  const btn = {
    border: '2px solid #f3ddc4', background: '#ffffff',
    color: '#5b4632', borderRadius: 999, padding: '6px 15px', fontWeight: 600,
    fontSize: 13.5, cursor: 'pointer', fontFamily: "'Fredoka', 'Barlow', system-ui, sans-serif",
    boxShadow: '0 3px 0 #ecd9bd',
  };

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 440, display: 'flex',
      flexDirection: 'column', color: '#4a3826',
      background: 'linear-gradient(180deg,#fdf3e0,#fbe8d2)',
      fontFamily: "'Fredoka', 'Barlow', system-ui, sans-serif", overflow: 'hidden',
    }}>
      <div style={{
        display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap',
        padding: '9px 16px', fontSize: 14.5,
        background: 'rgba(255,253,247,0.88)',
        borderBottom: '2px solid #f6e3c8',
        boxShadow: '0 4px 18px rgba(190,140,80,0.14)',
      }}>
        <span style={{ fontSize: 23, fontWeight: 700, letterSpacing: 0.2 }}>
          <span style={{ color: '#2456a6' }}>Pen</span>{' '}
          <span style={{ color: '#f4483c' }}>Fight</span>{' '}
          <span style={{
            color: '#fff', background: 'linear-gradient(180deg,#5db4ef,#2f8fd8)',
            borderRadius: 9, padding: '0 8px', fontSize: 17,
            boxShadow: '0 3px 0 #1f6fae', display: 'inline-block',
          }}>3D</span>
        </span>
        <span style={{
          display: 'inline-flex', gap: 7, alignItems: 'center', fontWeight: 600,
          background: '#fff8ec', border: '2px solid #f3ddc4', borderRadius: 999,
          padding: '4px 13px',
        }}>
          <span style={{ color: '#d92b20' }}>You</span> {pips(hud.wins.player, '#f4483c')}
          <span style={{ color: '#8a6f52' }}>{hud.wins.player}–{hud.wins.opponent}</span>
          {pips(hud.wins.opponent, '#3d9be9')} <span style={{ color: '#1f7fd1' }}>Rival</span>
        </span>
        <span style={{ fontWeight: 500, color: '#8a6f52' }}>
          Round {Math.min(hud.round, 5)} · best of 5
        </span>
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8 }}>
          <button type="button" style={btn} onClick={() => {
            const m = toggleMuted();
            setHud((h) => ({ ...h, muted: m }));
          }}>
            {hud.muted ? 'Sound off' : 'Sound on'}
          </button>
          <button type="button" style={btn} onClick={restart}>Restart</button>
        </span>
      </div>

      <div style={{ position: 'relative', flex: 1, minHeight: 340 }}>
        <div ref={mountRef} style={{ position: 'absolute', inset: 0 }} />
        <div style={{
          position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)',
          background: 'rgba(255,253,247,0.94)', borderRadius: 999, padding: '8px 20px',
          fontWeight: 600, fontSize: 15.5, whiteSpace: 'nowrap', pointerEvents: 'none',
          color: '#4a3826', boxShadow: '0 6px 20px rgba(170,120,70,0.22)',
          border: hud.phase === 'aim' && hud.turn === 'player'
            ? '2px solid #ffc94d' : '2px solid #f3ddc4',
        }}>
          {hud.message}
        </div>
        {hud.power > 0 && (
          <div style={{
            position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
            width: 'min(320px, 70%)', pointerEvents: 'none',
          }}>
            <div style={{
              height: 16, borderRadius: 999, background: 'rgba(255,253,247,0.9)',
              border: '2px solid #f3ddc4', overflow: 'hidden',
              boxShadow: '0 5px 16px rgba(170,120,70,0.25)',
            }}>
              <div style={{
                height: '100%', width: `${Math.round(hud.power * 100)}%`,
                background: `linear-gradient(180deg, hsl(${130 - hud.power * 130}, 85%, 68%), hsl(${130 - hud.power * 130}, 88%, 52%))`,
                transition: 'width 40ms linear',
              }} />
            </div>
            <div style={{
              textAlign: 'center', fontWeight: 700, fontSize: 12.5, marginTop: 5,
              color: '#7a5c3e', letterSpacing: 1.2,
            }}>
              POWER {Math.round(hud.power * 100)}%
            </div>
          </div>
        )}
        {hud.phase === 'over' && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 14,
            background: 'radial-gradient(circle at 50% 45%, rgba(255,248,232,0.25), rgba(253,232,205,0.78))',
          }}>
            <div style={{
              fontSize: 38, fontWeight: 700, textAlign: 'center', padding: '0 16px',
              color: hud.wins.player > hud.wins.opponent ? '#d92b20' : '#1f7fd1',
              textShadow: '0 3px 0 #ffffff, 0 10px 26px rgba(170,120,70,0.35)',
            }}>
              {hud.wins.player > hud.wins.opponent ? '🏆 Desk Champion!' : 'Rival takes the desk'}
            </div>
            <div style={{ fontWeight: 600, fontSize: 18, color: '#6b5138' }}>
              Final score {hud.wins.player}–{hud.wins.opponent}
            </div>
            <button type="button" onClick={restart} style={{
              border: 'none', background: 'linear-gradient(180deg,#ff7a5c,#f4483c)',
              color: '#fff', borderRadius: 999, padding: '13px 36px', fontWeight: 700,
              fontSize: 17, cursor: 'pointer', fontFamily: "'Fredoka', 'Barlow', system-ui, sans-serif",
              boxShadow: '0 5px 0 #c22a1e, 0 14px 30px rgba(244,72,60,0.4)',
            }}>
              Play again
            </button>
          </div>
        )}
      </div>

      <div style={{
        padding: '8px 16px', fontSize: 13.5, color: '#7a5c3e',
        background: 'rgba(255,253,247,0.85)', borderTop: '2px solid #f6e3c8',
        display: 'flex', gap: 16, flexWrap: 'wrap',
      }}>
        <span><b>How to play:</b> press &amp; pull back on the desk, release to flick your red pen.</span>
        <span>Knock the blue pen off the notebook edge to win the round — fall off yourself and you lose it.</span>
      </div>
    </div>
  );
}
