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
 * Three.js/WebGL, everything procedural (no external assets): a cartoon
 * red-and-white desk (canvas-textured notebook-paper top, red trim and
 * legs), a red player pen vs a white-and-blue rival pen, books / pencil
 * cup / rug props, soft shadows and ACES tone mapping.
 *
 * Controls (mouse + touch): on your turn, press and pull back anywhere
 * on the desk like a slingshot — the dotted arrow shows direction and
 * the meter shows power — then release to flick. Slide into the rival
 * pen and knock it off the desk edge to win the round; fall off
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

/** Notebook-paper desk top: white, red border, ruled lines, centre ring. */
function deskTopTexture() {
  return canvasTexture(1024, 656, (ctx, w, h) => {
    ctx.fillStyle = '#fff8ee';
    ctx.fillRect(0, 0, w, h);
    // Ruled notebook lines.
    ctx.strokeStyle = 'rgba(96,150,220,0.35)';
    ctx.lineWidth = 2;
    for (let y = 64; y < h; y += 52) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    // Margin line, like a school notebook.
    ctx.strokeStyle = 'rgba(230,60,60,0.45)';
    ctx.beginPath(); ctx.moveTo(72, 0); ctx.lineTo(72, h); ctx.stroke();
    // Centre ring + halfway line.
    ctx.strokeStyle = 'rgba(220,38,38,0.8)';
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 118, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(w / 2, 26); ctx.lineTo(w / 2, h - 26); ctx.stroke();
    // Red border frame.
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 34;
    ctx.strokeRect(17, 17, w - 34, h - 34);
    // Hazard corners so the edge reads as danger.
    ctx.save();
    ctx.fillStyle = '#fbbf24';
    const corner = (x, y, sx, sy) => {
      ctx.save(); ctx.translate(x, y); ctx.scale(sx, sy);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(120, 0); ctx.lineTo(0, 120);
      ctx.closePath(); ctx.clip();
      ctx.fillRect(0, 0, 120, 120);
      ctx.fillStyle = '#dc2626';
      for (let i = -2; i < 6; i++) {
        ctx.save(); ctx.translate(i * 36, 0); ctx.rotate(Math.PI / 4);
        ctx.fillRect(0, -90, 18, 220); ctx.restore();
      }
      ctx.restore();
    };
    corner(0, 0, 1, 1); corner(w, 0, -1, 1);
    corner(0, h, 1, -1); corner(w, h, -1, -1);
    ctx.restore();
  });
}

const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({
  color, roughness: 0.55, metalness: 0.05, ...opts,
});

function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A cartoon ballpoint pen lying along +X, centred on the origin. */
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
  // Main barrel.
  alongX(new THREE.Mesh(
    new THREE.CylinderGeometry(R, R * 0.92, L * 0.62, 24), mat(body, { roughness: 0.35 }),
  ), -L * 0.05);
  // Cap (rear half, chunkier).
  alongX(new THREE.Mesh(
    new THREE.CylinderGeometry(R * 1.12, R * 1.12, L * 0.3, 24), mat(cap, { roughness: 0.4 }),
  ), -L * 0.36);
  // Click button.
  alongX(new THREE.Mesh(
    new THREE.CylinderGeometry(R * 0.55, R * 0.55, L * 0.09, 16), mat(accent),
  ), -L * 0.55);
  // Grip rings near the tip.
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.98, R * 0.16, 10, 24), mat(accent),
    );
    ring.rotation.y = Math.PI / 2; // torus axis Z -> pen axis X
    ring.position.x = L * (0.2 + i * 0.055);
    ring.castShadow = true;
    pen.add(ring);
  }
  // Tapered nose + writing tip.
  alongX(new THREE.Mesh(
    new THREE.CylinderGeometry(R * 0.35, R * 0.92, L * 0.17, 24), mat(cap, { roughness: 0.4 }),
  ), L * 0.345);
  const tip = alongX(new THREE.Mesh(
    new THREE.ConeGeometry(R * 0.34, L * 0.11, 16), mat(0x334155, { metalness: 0.6, roughness: 0.3 }),
  ), L * 0.485);
  tip.rotation.z = -Math.PI / 2; // cone point toward +X
  // Pocket clip on the cap.
  const clip = box(L * 0.26, R * 0.28, R * 0.7, mat(accent, { metalness: 0.4, roughness: 0.35 }),
    -L * 0.38, R * 1.28, 0);
  pen.add(clip);
  // Glossy highlight stripe along the barrel.
  const stripe = box(L * 0.55, R * 0.22, R * 0.5,
    mat(0xffffff, { roughness: 0.2, transparent: true, opacity: 0.55 }),
    -L * 0.05, R * 0.82, R * 0.45);
  stripe.castShadow = false;
  pen.add(stripe);
  return pen;
}

function buildScene(scene) {
  scene.background = new THREE.Color(0xfdf3e3);
  scene.fog = new THREE.Fog(0x1e2a4a, 26, 46);

  scene.add(new THREE.HemisphereLight(0xfff2d9, 0x33406e, 0.95));
  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.position.set(6, 12, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -9; sun.shadow.camera.right = 9;
  sun.shadow.camera.top = 9; sun.shadow.camera.bottom = -9;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xbfd4ff, 0.5);
  fill.position.set(-7, 6, -6);
  scene.add(fill);

  const W = PEN.tableHalfW * 2;
  const D = PEN.tableHalfD * 2;
  const red = mat(0xdc2626, { roughness: 0.45 });
  const white = mat(0xfff8ee);

  // Desk top: textured upper face, red sides.
  const topMat = new THREE.MeshStandardMaterial({
    map: deskTopTexture(), roughness: 0.6, metalness: 0.02,
  });
  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(W, 0.36, D),
    [red, red, topMat, red, red, red],
  );
  desk.position.y = -0.18;
  desk.castShadow = true;
  desk.receiveShadow = true;
  scene.add(desk);
  // White apron under the top + red legs with white feet.
  scene.add(box(W - 0.7, 0.5, D - 0.7, white, 0, -0.62, 0));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      scene.add(box(0.42, 2.6, 0.42, red, sx * (PEN.tableHalfW - 0.55), -2.05, sz * (PEN.tableHalfD - 0.55)));
      scene.add(box(0.62, 0.22, 0.62, white, sx * (PEN.tableHalfW - 0.55), -3.42, sz * (PEN.tableHalfD - 0.55)));
    }
  }
  // Drawer front with a knob, facing the camera.
  scene.add(box(3.4, 0.44, 0.1, red, 0, -0.62, PEN.tableHalfD - 0.3));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), mat(0xfbbf24, { metalness: 0.5, roughness: 0.3 }));
  knob.position.set(0, -0.62, PEN.tableHalfD - 0.18);
  knob.castShadow = true;
  scene.add(knob);

  // Floor + round rug under the desk.
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(30, 40), mat(0x27335c, { roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -3.55;
  floor.receiveShadow = true;
  scene.add(floor);
  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(8.6, 40), mat(0x8f1d2c, { roughness: 0.95 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = -3.52;
  rug.receiveShadow = true;
  scene.add(rug);
  const rugRing = new THREE.Mesh(
    new THREE.RingGeometry(7.7, 8.15, 40), mat(0xfff8ee, { roughness: 0.95 }),
  );
  rugRing.rotation.x = -Math.PI / 2;
  rugRing.position.y = -3.51;
  rugRing.receiveShadow = true;
  scene.add(rugRing);

  // Props beside the desk (never on the play surface): book stack,
  // pencil cup with pencils, a backpack-ish blob, wall posters.
  const bookCols = [0x2563eb, 0xf59e0b, 0x10b981];
  bookCols.forEach((c, i) => {
    const b = box(2.2 - i * 0.25, 0.34, 1.6 - i * 0.15, mat(c),
      -PEN.tableHalfW - 1.7, -3.35 + i * 0.36, 1.4);
    b.rotation.y = (i - 1) * 0.22;
    scene.add(b);
    const pages = box(2.05 - i * 0.25, 0.24, 1.48 - i * 0.15, white,
      -PEN.tableHalfW - 1.62, -3.35 + i * 0.36, 1.4);
    pages.rotation.y = b.rotation.y;
    scene.add(pages);
  });
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.45, 1.15, 20, 1, true),
    mat(0xfbbf24, { side: THREE.DoubleSide }),
  );
  cup.position.set(PEN.tableHalfW + 1.6, -2.95, -1.2);
  cup.castShadow = true;
  scene.add(cup);
  [0xdc2626, 0x2563eb, 0x10b981, 0x9333ea].forEach((c, i) => {
    const pencil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 1.9, 10), mat(c),
    );
    pencil.position.set(
      PEN.tableHalfW + 1.6 + Math.cos(i * 1.7) * 0.22,
      -2.25,
      -1.2 + Math.sin(i * 1.7) * 0.22,
    );
    pencil.rotation.z = Math.cos(i * 1.7) * 0.22;
    pencil.rotation.x = Math.sin(i * 1.7) * 0.22;
    pencil.castShadow = true;
    scene.add(pencil);
  });
  // Posters on the back wall.
  [[-6.5, 3.4, 0xdc2626], [0, 4.1, 0xfff8ee], [6.5, 3.4, 0x2563eb]].forEach(([x, y, c]) => {
    const poster = box(3.6, 4.6, 0.08, mat(c, { roughness: 0.85 }), x, y, -11.5);
    poster.castShadow = false;
    scene.add(poster);
    const inner = box(3.0, 3.9, 0.1, mat(c === 0xfff8ee ? 0xf59e0b : 0xfff8ee, { roughness: 0.85 }), x, y, -11.48);
    inner.castShadow = false;
    scene.add(inner);
  });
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
      player: buildPen({ body: 0xdc2626, cap: 0xfff8ee, accent: 0x7f1d1d }),
      opponent: buildPen({ body: 0xf8fafc, cap: 0x2563eb, accent: 0x1e40af }),
    };
    scene.add(penMeshes.player, penMeshes.opponent);

    // Aim guide: dotted prediction + arrowhead, recoloured by power.
    const aimGroup = new THREE.Group();
    const dotGeo = new THREE.SphereGeometry(0.09, 10, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.9 });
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
    const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
      color: 0xfde68a, size: 0.14, transparent: true, opacity: 0,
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
    };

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
          width: 14, height: 14, borderRadius: '50%',
          background: i < won ? color : 'rgba(255,255,255,0.18)',
          border: '1px solid rgba(0,0,0,0.4)',
          display: 'inline-block',
        }} />
      ))}
    </span>
  );

  const btn = {
    border: '1px solid rgba(255,255,255,0.35)', background: 'rgba(10,10,24,0.55)',
    color: '#fff', borderRadius: 999, padding: '6px 14px', fontWeight: 800,
    fontSize: 13, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
  };

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 440, display: 'flex',
      flexDirection: 'column', background: '#1e2a4a', color: '#fff',
      fontFamily: 'Barlow, sans-serif', overflow: 'hidden',
    }}>
      <div style={{
        display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap',
        padding: '8px 14px', background: 'linear-gradient(90deg,#7f1d1d,#dc2626 55%,#1e40af)',
        fontSize: 14,
      }}>
        <span style={{ fontSize: 20, fontWeight: 900 }}>
          Pen Fight <span style={{ color: '#fde68a' }}>3D</span>
        </span>
        <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontWeight: 800 }}>
          <span style={{ color: '#fecaca' }}>You</span> {pips(hud.wins.player, '#ef4444')}
          <span style={{ opacity: 0.8 }}>{hud.wins.player}–{hud.wins.opponent}</span>
          {pips(hud.wins.opponent, '#60a5fa')} <span style={{ color: '#bfdbfe' }}>Rival</span>
        </span>
        <span style={{ fontWeight: 700, opacity: 0.92 }}>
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
          background: 'rgba(10,10,24,0.62)', borderRadius: 999, padding: '7px 18px',
          fontWeight: 800, fontSize: 15, whiteSpace: 'nowrap', pointerEvents: 'none',
          border: hud.phase === 'aim' && hud.turn === 'player'
            ? '1px solid rgba(253,230,138,0.8)' : '1px solid rgba(255,255,255,0.25)',
        }}>
          {hud.message}
        </div>
        {hud.power > 0 && (
          <div style={{
            position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
            width: 'min(320px, 70%)', pointerEvents: 'none',
          }}>
            <div style={{
              height: 14, borderRadius: 999, background: 'rgba(10,10,24,0.6)',
              border: '1px solid rgba(255,255,255,0.4)', overflow: 'hidden',
            }}>
              <div style={{
                height: '100%', width: `${Math.round(hud.power * 100)}%`,
                background: `hsl(${130 - hud.power * 130}, 90%, 50%)`,
                transition: 'width 40ms linear',
              }} />
            </div>
            <div style={{ textAlign: 'center', fontWeight: 900, fontSize: 12, marginTop: 4 }}>
              POWER {Math.round(hud.power * 100)}%
            </div>
          </div>
        )}
        {hud.phase === 'over' && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 14,
            background: 'rgba(10,10,24,0.45)',
          }}>
            <div style={{ fontSize: 34, fontWeight: 900, textAlign: 'center', padding: '0 16px' }}>
              {hud.wins.player > hud.wins.opponent ? '🏆 Desk Champion!' : 'Rival takes the desk'}
            </div>
            <div style={{ fontWeight: 800, fontSize: 17 }}>
              Final score {hud.wins.player}–{hud.wins.opponent}
            </div>
            <button type="button" onClick={restart} style={{
              border: 'none', background: 'linear-gradient(180deg,#ffe500,#ffb02e)',
              color: '#1d1405', borderRadius: 999, padding: '12px 34px', fontWeight: 900,
              fontSize: 16, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
              boxShadow: '0 10px 28px rgba(255,176,46,0.45)',
            }}>
              Play again
            </button>
          </div>
        )}
      </div>

      <div style={{
        padding: '7px 14px', fontSize: 13, background: 'rgba(10,10,24,0.55)',
        display: 'flex', gap: 16, flexWrap: 'wrap',
      }}>
        <span><b>How to play:</b> press &amp; pull back on the desk, release to flick your red pen.</span>
        <span>Knock the white-blue pen off the edge to win the round — fall off yourself and you lose it.</span>
      </div>
    </div>
  );
}
