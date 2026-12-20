import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Armchair, DoorOpen, Footprints } from 'lucide-react';

// True 3D walkable theater (Three.js), matching the reference graphic:
// red recliner rows on raked tiers, star ceiling, warm cove lighting,
// wall sconces, curtains and a big glowing screen. You enter through
// the back door, roam with WASD + drag-look (touch joystick + drag),
// hover any seat and click to sit in it. The real movie player is
// perspective-projected onto the 3D screen every frame (homography),
// so it stays glued to the screen while you walk and sit.
const ROWS = 7;
const SEAT_X = [-7.75, -6.2, -4.65, -3.1, -1.55, 0, 1.55, 3.1, 4.65, 6.2, 7.75];
const rowZ = (r) => -4.6 + r * 2.2;
const rowY = (r) => r * 0.55;
const tierOfRow = (r) => (r <= 1 ? 'front' : r <= 4 ? 'middle' : 'back');
const PRESET_ROW = { front: 1, middle: 3, back: 5 };
const SCREEN = { w: 13.6, h: 7.65, cy: 4.62, z: -13.82 };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);

// Homography: map the player div (1280x720) onto the projected screen
// quad so the movie sits in true perspective on the 3D screen.
function homography(src, dst) {
  const A = []; const b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i]; const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  for (let i = 0; i < 8; i++) {
    let piv = i;
    for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    if (Math.abs(A[piv][i]) < 1e-9) return null;
    [A[i], A[piv]] = [A[piv], A[i]]; [b[i], b[piv]] = [b[piv], b[i]];
    for (let r = 0; r < 8; r++) {
      if (r === i) continue;
      const f = A[r][i] / A[i][i];
      for (let c = i; c < 8; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  const h = A.map((row, i) => b[i] / row[i]);
  return `matrix3d(${h[0]},${h[3]},0,${h[6]},${h[1]},${h[4]},0,${h[7]},0,0,1,0,${h[2]},${h[5]},0,1)`;
}

function canvasTexture(draw, w = 512, h = 512, repeat = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(...repeat);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

export default function TheaterStage({ seat = 'middle', lightsDim = true, onSeatPick, children }) {
  const mountRef = useRef(null);
  const playerWrapRef = useRef(null);
  const apiRef = useRef(null);
  const [mode, setMode] = useState('walk'); // walk | sitting | seated
  const [seatLabel, setSeatLabel] = useState('');
  const [hoverLabel, setHoverLabel] = useState('');
  const [failed, setFailed] = useState(false);
  const seatPropRef = useRef(seat);
  const lightsRef = useRef(lightsDim);
  lightsRef.current = lightsDim;
  const onSeatPickRef = useRef(onSeatPick);
  onSeatPickRef.current = onSeatPick;

  // Seat preset buttons (Front/Middle/Back in the top bar) sit you in
  // the centre seat of that tier. Picking a seat by hand updates the
  // tier without re-sitting (guarded inside the scene api).
  useEffect(() => {
    if (seatPropRef.current !== seat) {
      seatPropRef.current = seat;
      apiRef.current?.sitPreset(seat);
    }
  }, [seat]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch { setFailed(true); return undefined; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; // static room: bake shadows once
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.domElement.className = 'cw2-theater-canvas';
    renderer.domElement.dataset.testid = 'cowatch-theater-canvas';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050507);
    scene.fog = new THREE.Fog(0x050507, 26, 46);
    const camera = new THREE.PerspectiveCamera(66, 1, 0.1, 80);
    camera.rotation.order = 'YXZ';

    // ---------- textures / materials ----------
    const carpetTex = canvasTexture((g, w, h) => {
      g.fillStyle = '#17121f'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = ['#241a33', '#2b1430', '#1d2440', '#3a1530'][i % 4];
        g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
      }
      g.strokeStyle = 'rgba(150,90,60,.35)'; g.lineWidth = 2;
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo((w / 4) * i, 0); g.lineTo((w / 4) * i, h); g.stroke(); }
    }, 512, 512, [8, 8]);
    const wallTex = canvasTexture((g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#2a2430'); grad.addColorStop(0.7, '#1c1822'); grad.addColorStop(1, '#120f16');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(214,178,120,.5)'; g.lineWidth = 3;
      g.strokeRect(26, 26, w - 52, h - 52);
      g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1;
      g.strokeRect(44, 44, w - 88, h - 88);
    }, 256, 512, [6, 1]);
    const exitTex = canvasTexture((g, w, h) => {
      g.fillStyle = '#160404'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ff3b30'; g.font = '900 92px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.shadowColor = '#ff3b30'; g.shadowBlur = 26; g.fillText('EXIT', w / 2, h / 2 + 4);
    }, 256, 96);
    const mat = {
      carpet: new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.96 }),
      tier: new THREE.MeshStandardMaterial({ color: 0x1a1522, roughness: 0.94 }),
      wall: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 }),
      darkWall: new THREE.MeshStandardMaterial({ color: 0x141118, roughness: 0.95 }),
      ceiling: new THREE.MeshStandardMaterial({ color: 0x0b0b14, roughness: 1 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xc9a15c, roughness: 0.35, metalness: 0.75 }),
      black: new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.85 }),
      curtain: new THREE.MeshStandardMaterial({ color: 0x141830, roughness: 0.95 }),
      seatRed: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }),
      seatDark: new THREE.MeshStandardMaterial({ color: 0x3d1116, roughness: 0.9 }),
      screenFrame: new THREE.MeshStandardMaterial({ color: 0xf2ead8, roughness: 0.4, emissive: 0x554a33, emissiveIntensity: 0.35 }),
      screenGlow: new THREE.MeshBasicMaterial({ color: 0x1a2030 }),
      cove: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
      sconce: new THREE.MeshBasicMaterial({ color: 0xffc98a }),
      stepLight: new THREE.MeshBasicMaterial({ color: 0xffb46b }),
      doorGlow: new THREE.MeshBasicMaterial({ color: 0xffdfae }),
    };
    const box = (w, h, d, material, x, y, z, parent = scene) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      m.position.set(x, y, z); parent.add(m); return m;
    };

    // ---------- room shell ----------
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(22.4, 29), mat.carpet);
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 0); floor.receiveShadow = true; scene.add(floor);
    // raked tiers under seat rows
    for (let r = 0; r < ROWS; r++) {
      const tier = box(19.6, Math.max(0.12, rowY(r)), 2.2, mat.tier, 0, rowY(r) / 2, rowZ(r));
      tier.receiveShadow = true;
      const carpetTop = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 2.2), mat.carpet);
      carpetTop.rotation.x = -Math.PI / 2; carpetTop.position.set(0, rowY(r) + 0.006, rowZ(r));
      carpetTop.receiveShadow = true; scene.add(carpetTop);
      // aisle step lights on tier edge
      for (const ax of [-3.88, 3.88]) box(0.9, 0.045, 0.06, mat.stepLight, ax, rowY(r) + 0.03, rowZ(r) - 1.08);
    }
    // walls + ceiling
    const wallL = box(0.4, 9.4, 29, mat.wall, -11.2, 4.7, 0);
    const wallR = box(0.4, 9.4, 29, mat.wall, 11.2, 4.7, 0);
    box(22.8, 9.4, 0.4, mat.darkWall, 0, 4.7, -14.2);
    box(22.8, 9.4, 0.4, mat.wall, 0, 4.7, 14.2);
    box(22.8, 0.4, 29, mat.ceiling, 0, 9.35, 0);
    wallL.receiveShadow = wallR.receiveShadow = true;
    // gold wall trim + columns
    for (const sx of [-10.95, 10.95]) {
      box(0.12, 0.09, 28, mat.gold, sx, 6.9, 0);
      box(0.12, 0.09, 28, mat.gold, sx, 1.1, 0);
      for (let i = 0; i < 5; i++) box(0.34, 9.2, 0.6, mat.darkWall, sx * 0.995, 4.6, -10 + i * 5.2);
    }
    // star ceiling
    const starCount = 1100;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 20.5;
      starPos[i * 3 + 1] = 9.12;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 26.5;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xcfe0ff, size: 0.055, transparent: true, opacity: 0.9, depthWrite: false });
    scene.add(new THREE.Points(starGeo, starMat));
    // warm cove light strips: stepped ceiling rectangles like the photo
    const coveStrips = [];
    const coveRect = (w, d, y, zc) => {
      coveStrips.push(box(w, 0.05, 0.1, mat.cove, 0, y, zc - d / 2));
      coveStrips.push(box(w, 0.05, 0.1, mat.cove, 0, y, zc + d / 2));
      coveStrips.push(box(0.1, 0.05, d, mat.cove, -w / 2, y, zc));
      coveStrips.push(box(0.1, 0.05, d, mat.cove, w / 2, y, zc));
    };
    coveRect(18.6, 23, 8.92, 0.6);
    coveRect(15.4, 18.4, 9.08, 0.6);
    // wall sconces
    const sconces = [];
    for (const sx of [-10.9, 10.9]) for (let i = 0; i < 4; i++) {
      const z = -8.5 + i * 5.6;
      box(0.08, 0.7, 0.16, mat.gold, sx, 4.6, z);
      sconces.push(box(0.12, 0.34, 0.18, mat.sconce, sx * 0.992, 4.6, z));
    }
    // ---------- screen + stage + curtains ----------
    box(16.4, 0.55, 3.4, mat.black, 0, 0.27, -12.2).receiveShadow = true; // stage
    box(SCREEN.w + 0.55, SCREEN.h + 0.55, 0.18, mat.screenFrame, 0, SCREEN.cy, SCREEN.z - 0.12);
    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), mat.screenGlow);
    screenMesh.position.set(0, SCREEN.cy, SCREEN.z - 0.02); scene.add(screenMesh);
    const curtain = (x, w, h, y) => {
      const geo = new THREE.PlaneGeometry(w, h, 72, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getX(i) / w) * Math.PI * 14) * 0.16);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat.curtain);
      m.position.set(x, y, -13.55); scene.add(m); return m;
    };
    curtain(-8.9, 4.4, 9.2, 4.6); curtain(8.9, 4.4, 9.2, 4.6);
    curtain(0, 22, 1.5, 8.75); // valance
    // speaker towers
    for (const sx of [-7.6, 7.6]) {
      box(0.85, 4.6, 0.7, mat.black, sx, 2.3, -13.2);
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.3 - i * 0.05, 0.3 - i * 0.05, 0.08, 24), mat.seatDark);
        cone.rotation.x = Math.PI / 2; cone.position.set(sx, 3.7 - i * 1.05, -12.82); scene.add(cone);
      }
    }
    // ---------- entrance door (back right, where you start) ----------
    box(2.0, 3.6, 0.24, mat.gold, 8.8, 1.8 + rowY(6), 13.95);
    const doorGlowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3.35), mat.doorGlow);
    doorGlowPlane.position.set(8.8, 1.72 + rowY(6), 13.9); doorGlowPlane.rotation.y = Math.PI; scene.add(doorGlowPlane);
    const door = box(1.62, 3.3, 0.09, new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.7 }), 0, 0, 0);
    door.geometry.translate(0.81, 0, 0);
    door.position.set(8.02, 1.68 + rowY(6), 13.86); door.rotation.y = -0.85; // ajar, warm light spills in
    const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.43),
      new THREE.MeshBasicMaterial({ map: exitTex }));
    exitSign.position.set(8.8, 3.95 + rowY(6), 13.92); exitSign.rotation.y = Math.PI; scene.add(exitSign);
    const exitSign2 = exitSign.clone(); exitSign2.position.set(-10.92, 3.6, -11.5); exitSign2.rotation.y = Math.PI / 2; scene.add(exitSign2);

    // ---------- seats (instanced recliners, click any to sit) ----------
    const seats = [];
    for (let r = 0; r < ROWS; r++) SEAT_X.forEach((x, i) => {
      seats.push({ row: r, num: i + 1, x, y: rowY(r), z: rowZ(r), tier: tierOfRow(r) });
    });
    const parts = [
      { geo: new RoundedBoxGeometry(1.06, 0.3, 1.02, 3, 0.11), m: mat.seatRed, p: [0, 0.6, 0.02], rx: -0.07, shadow: true },
      { geo: new RoundedBoxGeometry(1.06, 1.3, 0.3, 3, 0.13), m: mat.seatRed, p: [0, 1.22, 0.5], rx: 0.17, shadow: true },
      { geo: new RoundedBoxGeometry(0.8, 0.44, 0.26, 3, 0.11), m: mat.seatRed, p: [0, 1.8, 0.62], rx: 0.17 },
      { geo: new RoundedBoxGeometry(0.24, 0.24, 1.08, 3, 0.09), m: mat.seatRed, p: [-0.66, 0.86, 0] },
      { geo: new RoundedBoxGeometry(0.24, 0.24, 1.08, 3, 0.09), m: mat.seatRed, p: [0.66, 0.86, 0] },
      { geo: new THREE.BoxGeometry(0.2, 0.62, 0.85), m: mat.seatDark, p: [-0.66, 0.42, 0.05] },
      { geo: new THREE.BoxGeometry(0.2, 0.62, 0.85), m: mat.seatDark, p: [0.66, 0.42, 0.05] },
      { geo: new RoundedBoxGeometry(0.96, 0.24, 0.6, 3, 0.1), m: mat.seatRed, p: [0, 0.34, -0.66], rx: -0.38 },
      { geo: new THREE.BoxGeometry(0.9, 0.42, 0.9), m: mat.seatDark, p: [0, 0.21, 0.08] },
      { geo: new THREE.CylinderGeometry(0.115, 0.115, 0.05, 20), m: mat.black, p: [-0.66, 0.99, -0.34] },
      { geo: new THREE.CylinderGeometry(0.115, 0.115, 0.05, 20), m: mat.black, p: [0.66, 0.99, -0.34] },
      { geo: new RoundedBoxGeometry(0.82, 0.92, 0.09, 3, 0.05), m: mat.seatDark, p: [0, 1.16, 0.68], rx: 0.17 },
      { geo: new RoundedBoxGeometry(0.9, 0.16, 0.1, 2, 0.04), m: mat.seatDark, p: [0, 0.78, 0.62], rx: 0.17 },
    ];
    const dummy = new THREE.Object3D();
    const seatColor = new THREE.Color();
    const instanced = parts.map((part) => {
      const im = new THREE.InstancedMesh(part.geo, part.m, seats.length);
      im.castShadow = Boolean(part.shadow); im.receiveShadow = true;
      seats.forEach((s, i) => {
        dummy.position.set(s.x + part.p[0], s.y + part.p[1], s.z + part.p[2]);
        dummy.rotation.set(part.rx || 0, 0, 0); dummy.scale.setScalar(1);
        dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
        seatColor.setHSL(0.985 + (Math.sin(i * 12.9898) * 0.5 + 0.5) * 0.012, 0.76, 0.15 + (Math.sin(i * 78.233) * 0.5 + 0.5) * 0.06);
        im.setColorAt(i, seatColor);
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      scene.add(im); return im;
    });
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
    const hitGeo = new THREE.BoxGeometry(1.5, 2.1, 1.7);
    const hitBoxes = seats.map((s, i) => {
      const hb = new THREE.Mesh(hitGeo, hitMat);
      hb.position.set(s.x, s.y + 1.0, s.z); hb.userData.seatIndex = i; scene.add(hb); return hb;
    });
    const hoverRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.035, 10, 40),
      new THREE.MeshBasicMaterial({ color: 0xffffff }));
    hoverRing.rotation.x = Math.PI / 2; hoverRing.visible = false; scene.add(hoverRing);

    // ---------- lights ----------
    const hemi = new THREE.HemisphereLight(0x8a7a66, 0x14101c, 0.55); scene.add(hemi);
    const coveLight = new THREE.PointLight(0xffd2a0, 260, 34, 1.9); coveLight.position.set(0, 8.4, 2); scene.add(coveLight);
    const coveLight2 = new THREE.PointLight(0xffd2a0, 130, 30, 1.9); coveLight2.position.set(0, 8.4, -9); scene.add(coveLight2);
    const screenLight = new THREE.SpotLight(0xdfe8ff, 420, 40, 0.85, 0.9, 1.6);
    screenLight.position.set(0, 4.8, -13.2);
    screenLight.target.position.set(0, 1.6, 6);
    screenLight.castShadow = true;
    screenLight.shadow.mapSize.set(1024, 1024);
    screenLight.shadow.bias = -0.0004;
    scene.add(screenLight, screenLight.target);
    const doorLight = new THREE.PointLight(0xffc98a, 60, 12, 1.8);
    doorLight.position.set(8.8, 3.4 + rowY(6), 12.8); scene.add(doorLight);

    // ---------- player state: walk physics / sit tween ----------
    const START = { pos: new THREE.Vector3(9.45, rowY(6) + 1.68, 12.55), yaw: 0.4, pitch: -0.03 };
    const player = {
      pos: START.pos.clone(), vel: new THREE.Vector3(),
      yaw: START.yaw, pitch: START.pitch, bob: 0, roll: 0,
      mode: 'walk', seatIndex: -1, tween: null, fov: 66,
    };
    const keys = new Set();
    const joy = { x: 0, y: 0, active: false };
    const floorYAt = (z) => {
      if (z < rowZ(0) - 1.1) return 0;
      const r = clamp(Math.round((z - rowZ(0)) / 2.2), 0, ROWS - 1);
      return rowY(r);
    };
    const collide = (p) => {
      p.x = clamp(p.x, -10.3, 10.3);
      p.z = clamp(p.z, -10.6, 13.3);
      // seat blocks (left / centre / right per row) push you into aisles
      for (let r = 0; r < ROWS; r++) {
        const z0 = rowZ(r) - 0.95; const z1 = rowZ(r) + 1.0;
        if (p.z < z0 || p.z > z1) continue;
        for (const [x0, x1] of [[-8.6, -3.95], [-3.8, 3.8], [3.95, 8.6]]) {
          if (p.x > x0 && p.x < x1) {
            const pushL = p.x - x0; const pushR = x1 - p.x;
            const pushB = p.z - z0; const pushF = z1 - p.z;
            const m = Math.min(pushL, pushR, pushB, pushF);
            if (m === pushL) p.x = x0; else if (m === pushR) p.x = x1;
            else if (m === pushB) p.z = z0; else p.z = z1;
          }
        }
      }
    };
    let hovered = -1;
    const setModeBoth = (m, label = '') => { player.mode = m; setMode(m); if (label) setSeatLabel(label); };
    const tweenTo = (toPos, toYaw, toPitch, dur, done) => {
      player.tween = {
        t: 0, dur, done, start: performance.now(),
        fromPos: player.pos.clone(), toPos: toPos.clone(),
        fromYaw: player.yaw, toYaw, fromPitch: player.pitch, toPitch,
      };
    };
    const sitInSeat = (index, announce = true) => {
      const s = seats[index];
      player.seatIndex = index;
      const eye = new THREE.Vector3(s.x, s.y + 1.46, s.z + 0.3);
      const lookYaw = Math.atan2(-(0 - eye.x), -(SCREEN.z - eye.z)) + Math.PI;
      const yawToScreen = Math.atan2(eye.x - 0, eye.z - SCREEN.z);
      const pitchToScreen = Math.atan2(SCREEN.cy - eye.y,
        Math.hypot(eye.x, eye.z - SCREEN.z)) * 0.82;
      setModeBoth('sitting', `Row ${'ABCDEFG'[s.row]} · Seat ${s.num}`);
      tweenTo(eye, yawToScreen, pitchToScreen, 1.5, () => setModeBoth('seated'));
      if (announce) onSeatPickRef.current?.(s.tier);
      void lookYaw;
    };
    const standUp = () => {
      const s = seats[player.seatIndex];
      if (!s) return;
      const aisleX = s.x < -3.8 ? -3.88 : s.x > 3.8 ? 3.88 : (s.x <= 0 ? -3.88 : 3.88);
      setModeBoth('sitting');
      tweenTo(new THREE.Vector3(aisleX, s.y + 1.68, s.z + 0.4), 0, -0.03, 1.1,
        () => { player.seatIndex = -1; setModeBoth('walk'); setSeatLabel(''); });
    };
    apiRef.current = {
      sitPreset: (tier) => {
        const row = PRESET_ROW[tier] ?? 3;
        const idx = seats.findIndex((s) => s.row === row && s.num === 6);
        if (idx >= 0 && idx !== player.seatIndex) sitInSeat(idx, false);
      },
      standUp,
      toDoor: () => {
        player.seatIndex = -1; setSeatLabel('');
        setModeBoth('sitting');
        tweenTo(START.pos, START.yaw, START.pitch, 1.2, () => setModeBoth('walk'));
      },
    };

    // ---------- input: drag look, click seat, keys, joystick ----------
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let drag = null;
    const el = renderer.domElement;
    const pickSeat = (e) => {
      const rect = el.getBoundingClientRect();
      pointerNdc.set(((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointerNdc, camera);
      const hit = raycaster.intersectObjects(hitBoxes, false)[0];
      return hit ? hit.object.userData.seatIndex : -1;
    };
    const onPointerDown = (e) => {
      drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, id: e.pointerId };
      el.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e) => {
      if (drag && e.pointerId === drag.id) {
        const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        drag.x = e.clientX; drag.y = e.clientY;
        if (player.mode !== 'sitting') {
          player.yaw -= dx * 0.0034;
          player.pitch = clamp(player.pitch - dy * 0.003, -0.85, 0.85);
          if (player.mode === 'seated') {
            const s = seats[player.seatIndex];
            const baseYaw = s ? Math.atan2(s.x, s.z + 0.28 - SCREEN.z) : 0;
            player.yaw = clamp(player.yaw, baseYaw - 1.05, baseYaw + 1.05);
            player.pitch = clamp(player.pitch, -0.55, 0.7);
          }
        }
      } else if (e.pointerType === 'mouse' && player.mode === 'walk') {
        const idx = pickSeat(e);
        if (idx !== hovered) {
          hovered = idx;
          if (idx >= 0) {
            const s = seats[idx];
            hoverRing.position.set(s.x, s.y + 0.07, s.z);
            hoverRing.visible = true;
            setHoverLabel(`Row ${'ABCDEFG'[s.row]} · Seat ${s.num} — click to sit`);
            el.style.cursor = 'pointer';
          } else {
            hoverRing.visible = false; setHoverLabel(''); el.style.cursor = 'grab';
          }
        }
      }
    };
    const onPointerUp = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const wasClick = drag.moved < 10 && performance.now() - drag.t < 1000;
      drag = null;
      if (wasClick && player.mode !== 'sitting') {
        const idx = pickSeat(e);
        if (idx >= 0 && idx !== player.seatIndex) sitInSeat(idx);
      }
    };
    el.style.cursor = 'grab';
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    const onKey = (down) => (e) => {
      if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
      const k = e.key.toLowerCase();
      if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) return;
      if (down) {
        keys.add(k);
        if (player.mode === 'seated' && (k === 'w' || k === 'arrowup')) standUp();
      } else keys.delete(k);
      if (k.startsWith('arrow')) e.preventDefault();
    };
    const keyDown = onKey(true); const keyUp = onKey(false);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    // touch joystick (rendered by React, wired via dataset hooks)
    const joyEl = mount.parentElement?.querySelector('[data-testid="cowatch-theater-joystick"]');
    const joyKnob = joyEl?.firstElementChild;
    const joyMove = (e) => {
      if (!joy.active) return;
      const rect = joyEl.getBoundingClientRect();
      const dx = clamp((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2), -1, 1);
      const dy = clamp((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2), -1, 1);
      joy.x = dx; joy.y = dy;
      if (joyKnob) joyKnob.style.transform = `translate(${dx * 26}px, ${dy * 26}px)`;
    };
    const joyDown = (e) => { joy.active = true; joyEl.setPointerCapture?.(e.pointerId); joyMove(e); };
    const joyUp = () => { joy.active = false; joy.x = 0; joy.y = 0; if (joyKnob) joyKnob.style.transform = ''; };
    joyEl?.addEventListener('pointerdown', joyDown);
    joyEl?.addEventListener('pointermove', joyMove);
    joyEl?.addEventListener('pointerup', joyUp);
    joyEl?.addEventListener('pointercancel', joyUp);

    // ---------- resize ----------
    const resize = () => {
      const w = mount.clientWidth || 1; const h = mount.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(mount);

    // ---------- main loop: physics + projection ----------
    const screenCorners = [
      new THREE.Vector3(-SCREEN.w / 2, SCREEN.cy + SCREEN.h / 2, SCREEN.z),
      new THREE.Vector3(SCREEN.w / 2, SCREEN.cy + SCREEN.h / 2, SCREEN.z),
      new THREE.Vector3(SCREEN.w / 2, SCREEN.cy - SCREEN.h / 2, SCREEN.z),
      new THREE.Vector3(-SCREEN.w / 2, SCREEN.cy - SCREEN.h / 2, SCREEN.z),
    ];
    const clock = new THREE.Clock();
    let raf; let lightMix = lightsRef.current ? 1 : 0; // 1 = dim
    const tmpV = new THREE.Vector3();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dtRaw = Math.min(clock.getDelta(), 0.25);
      const dt = Math.min(dtRaw, 0.05);
      const now = clock.elapsedTime;

      if (player.tween) {
        const tw = player.tween;
        tw.t = (performance.now() - tw.start) / (tw.dur * 1000);
        const k = easeInOut(clamp(tw.t, 0, 1));
        player.pos.lerpVectors(tw.fromPos, tw.toPos, k);
        player.pos.y += Math.sin(k * Math.PI) * 0.35; // gentle arc, like settling in
        let dyaw = tw.toYaw - tw.fromYaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        player.yaw = tw.fromYaw + dyaw * k;
        player.pitch = lerp(tw.fromPitch, tw.toPitch, k);
        if (tw.t >= 1) { player.tween = null; tw.done?.(); }
      } else if (player.mode === 'walk') {
        const fwd = (keys.has('w') || keys.has('arrowup') ? 1 : 0)
          - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - joy.y;
        const strafe = (keys.has('d') || keys.has('arrowright') ? 1 : 0)
          - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.x;
        const run = keys.has('shift') ? 1.75 : 1;
        const sin = Math.sin(player.yaw); const cos = Math.cos(player.yaw);
        const wish = new THREE.Vector3(
          (-sin * fwd + cos * strafe), 0, (-cos * fwd - sin * strafe));
        if (wish.lengthSq() > 1) wish.normalize();
        // acceleration + friction = real walking momentum
        player.vel.addScaledVector(wish, dt * 26 * run);
        player.vel.multiplyScalar(Math.exp(-dt * 7.5));
        const speed = player.vel.length();
        const maxSpeed = 4.3 * run;
        if (speed > maxSpeed) player.vel.multiplyScalar(maxSpeed / speed);
        player.pos.addScaledVector(player.vel, dt);
        collide(player.pos);
        const eyeY = floorYAt(player.pos.z) + 1.68;
        player.pos.y += (eyeY - player.pos.y) * Math.min(1, dt * 9);
        player.bob += dt * speed * 2.35;
        player.roll = lerp(player.roll, clamp(-strafe * 0.012, -0.02, 0.02), dt * 6);
      } else {
        player.vel.multiplyScalar(Math.exp(-dt * 8));
        player.roll = lerp(player.roll, 0, dt * 4);
      }
      const bobY = player.mode === 'walk' ? Math.sin(player.bob * 2) * 0.028 * clamp(player.vel.length() / 4, 0, 1) : 0;
      const breathe = player.mode === 'seated' ? Math.sin(now * 1.15) * 0.008 : 0;
      camera.position.set(player.pos.x, player.pos.y + bobY + breathe, player.pos.z);
      camera.rotation.set(player.pitch, player.yaw, player.roll);
      const targetFov = player.mode === 'seated' ? 57 : 66;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = lerp(camera.fov, targetFov, dt * 3.2);
        camera.updateProjectionMatrix();
      }

      // lights dim/bright crossfade (dark mode)
      lightMix += ((lightsRef.current ? 1 : 0) - lightMix) * Math.min(1, dt * 2.6);
      const dim = lightMix;
      hemi.intensity = lerp(0.68, 0.3, dim);
      coveLight.intensity = lerp(300, 95, dim);
      coveLight2.intensity = lerp(160, 55, dim);
      screenLight.intensity = lerp(300, 430, dim);
      doorLight.intensity = lerp(70, 34, dim);
      mat.cove.color.setHex(0xffd9a0).multiplyScalar(lerp(1, 0.45, dim));
      mat.sconce.color.setHex(0xffc98a).multiplyScalar(lerp(1, 0.4, dim));
      starMat.opacity = lerp(0.45, 0.95, dim) * (0.86 + Math.sin(now * 2.2) * 0.14);
      renderer.toneMappingExposure = lerp(1.24, 1.1, dim);

      renderer.render(scene, camera);

      // project the movie player onto the screen quad
      const wrap = playerWrapRef.current;
      if (wrap) {
        const w = mount.clientWidth; const h = mount.clientHeight;
        const camDir = camera.getWorldDirection(tmpV);
        let visible = true;
        const pts = screenCorners.map((c) => {
          const toCorner = c.clone().sub(camera.position);
          if (toCorner.dot(camDir) < 1.2) visible = false;
          const p = c.clone().project(camera);
          return [(p.x * 0.5 + 0.5) * w, (-p.y * 0.5 + 0.5) * h];
        });
        const m = visible ? homography([[0, 0], [1280, 0], [1280, 720], [0, 720]], pts) : null;
        if (m) {
          wrap.style.transform = m;
          wrap.style.opacity = '1';
          wrap.style.pointerEvents = player.mode === 'seated' ? 'auto' : 'none';
        } else {
          wrap.style.opacity = '0';
          wrap.style.pointerEvents = 'none';
        }
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      joyEl?.removeEventListener('pointerdown', joyDown);
      joyEl?.removeEventListener('pointermove', joyMove);
      joyEl?.removeEventListener('pointerup', joyUp);
      joyEl?.removeEventListener('pointercancel', joyUp);
      scene.traverse((o) => {
        o.geometry?.dispose?.();
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach((mm) => { mm?.map?.dispose?.(); mm?.dispose?.(); });
      });
      instanced.forEach((im) => im.dispose());
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed) {
    return (
      <div className="cw2-viewstage theater seat-middle" data-testid="cowatch-stage-theater">
        <img src="/cowatch/theater-room.webp" alt="Ultra realistic 3D cinema theater" />
        <div className="cw2-view-screen theater-screen">{children}</div>
        <span className="cw2-seat-label">3D unavailable on this device</span>
      </div>
    );
  }
  return (
    <div className={`cw2-viewstage theater-3d seat-${seat} ${lightsDim ? 'lights-dim' : 'lights-bright'}`}
      data-testid="cowatch-stage-theater">
      <div className="cw2-theater-mount" ref={mountRef} />
      <div className="cw2-theater-player" ref={playerWrapRef} data-testid="cowatch-theater-player">
        {children}
      </div>
      <div className="cw2-theater-crosshair" aria-hidden="true" />
      <div className="cw2-theater-joystick" data-testid="cowatch-theater-joystick" aria-hidden="true">
        <span />
      </div>
      <div className="cw2-theater-hud">
        {mode === 'seated' ? (
          <>
            <span className="cw2-theater-hud-label"><Armchair size={14} strokeWidth={1.5} /> {seatLabel}</span>
            <button type="button" data-testid="cowatch-theater-stand"
              onClick={() => apiRef.current?.standUp()}>Stand up</button>
          </>
        ) : mode === 'sitting' ? (
          <span className="cw2-theater-hud-label"><Armchair size={14} strokeWidth={1.5} /> {seatLabel || 'Walking…'}</span>
        ) : (
          <>
            <span className="cw2-theater-hud-label">
              <Footprints size={14} strokeWidth={1.5} />
              {hoverLabel || 'WASD walk · drag look · click any seat to sit'}
            </span>
            <button type="button" data-testid="cowatch-theater-door"
              onClick={() => apiRef.current?.toDoor()}>
              <DoorOpen size={13} strokeWidth={1.5} /> Entrance
            </button>
          </>
        )}
      </div>
      <span className="cw2-seat-label">
        {mode === 'seated' ? seatLabel : `${seat} seat`} · theatrical sound{lightsDim ? ' · lights dim' : ''}
      </span>
    </div>
  );
}
