import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// CoShop hero brought to life: the reference scene as REAL movable 3D.
// Glossy green balloon "CoShop" letters (tube geometry, clearcoat),
// round wooden podium with procedural wood grain, dark-green watch /
// phone / headphones / earbuds / tablet, leaf-shadow wall, wooden arch.
// Drag to rotate the stage (inertia + settle), gentle idle sway,
// mouse parallax, hover lifts a product. Reference image stays as
// poster/fallback until the first 3D frame renders.

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function woodTexture(base = '#9a5a2e', dark = '#6e3d1c', light = '#c07f45') {
  return canvasTexture(1024, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 220; i += 1) {
      const y = Math.random() * h;
      const amp = 2 + Math.random() * 7;
      const len = 140 + Math.random() * (w - 140);
      const x0 = Math.random() * 120 - 40;
      g.strokeStyle = Math.random() > 0.45 ? dark : light;
      g.globalAlpha = 0.08 + Math.random() * 0.22;
      g.lineWidth = 0.6 + Math.random() * 2.6;
      g.beginPath();
      for (let x = 0; x <= len; x += 14) {
        const yy = y + Math.sin((x / len) * Math.PI * 2 + i) * amp;
        if (x === 0) g.moveTo(x0 + x, yy); else g.lineTo(x0 + x, yy);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 7; i += 1) { // knots
      const x = Math.random() * w; const y = Math.random() * h;
      for (let r = 16; r > 2; r -= 3) {
        g.strokeStyle = dark; g.globalAlpha = 0.16;
        g.beginPath(); g.ellipse(x, y, r * 1.7, r, 0.2, 0, Math.PI * 2); g.stroke();
      }
    }
    g.globalAlpha = 1;
  });
}

function wallTexture() {
  return canvasTexture(1600, 1000, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#f7f3ea'); grad.addColorStop(0.55, '#f1ebdf'); grad.addColorStop(1, '#e9e1d2');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    // Soft diagonal window light.
    g.save(); g.translate(w * 0.28, -h * 0.2); g.rotate(0.5);
    const beam = g.createLinearGradient(0, 0, w * 0.55, 0);
    beam.addColorStop(0, 'rgba(255,252,240,0)');
    beam.addColorStop(0.5, 'rgba(255,252,240,0.55)');
    beam.addColorStop(1, 'rgba(255,252,240,0)');
    g.fillStyle = beam; g.fillRect(0, 0, w * 0.55, h * 1.7);
    g.restore();
    // Blurred leaf shadows cast on the wall.
    const leaf = (x, y, s, rot, alpha) => {
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s * 0.42);
      g.fillStyle = `rgba(96,102,84,${alpha})`;
      g.shadowColor = `rgba(96,102,84,${alpha})`; g.shadowBlur = 46;
      g.beginPath(); g.ellipse(0, 0, 120, 120, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    };
    leaf(w * 0.16, h * 0.16, 1.5, -0.6, 0.16);
    leaf(w * 0.30, h * 0.30, 1.1, -0.4, 0.13);
    leaf(w * 0.10, h * 0.42, 0.9, -0.8, 0.12);
    leaf(w * 0.42, h * 0.12, 0.8, -0.5, 0.10);
    leaf(w * 0.24, h * 0.55, 0.7, -0.7, 0.09);
    leaf(w * 0.62, h * 0.20, 0.65, -0.45, 0.07);
  });
}

function slatTexture() {
  return canvasTexture(512, 1024, (g, w, h) => {
    g.fillStyle = '#8a5527'; g.fillRect(0, 0, w, h);
    const slat = 34;
    for (let x = 0; x < w; x += slat) {
      const grad = g.createLinearGradient(x, 0, x + slat, 0);
      grad.addColorStop(0, '#7c4c22'); grad.addColorStop(0.35, '#bd8148');
      grad.addColorStop(0.75, '#9a6230'); grad.addColorStop(1, '#6e421e');
      g.fillStyle = grad; g.fillRect(x, 0, slat - 3, h);
      g.fillStyle = 'rgba(40,20,6,0.85)'; g.fillRect(x + slat - 3, 0, 3, h);
      for (let i = 0; i < 26; i += 1) {
        g.strokeStyle = Math.random() > 0.5 ? 'rgba(90,52,20,0.35)' : 'rgba(214,160,102,0.3)';
        g.lineWidth = 1;
        const gx = x + 3 + Math.random() * (slat - 8);
        g.beginPath(); g.moveTo(gx, 0);
        g.bezierCurveTo(gx + 3, h * 0.33, gx - 3, h * 0.66, gx + 2, h); g.stroke();
      }
    }
  });
}

function stoneTexture() {
  return canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#e7ddcb'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i += 1) {
      g.fillStyle = Math.random() > 0.5 ? 'rgba(160,145,118,0.35)' : 'rgba(255,250,238,0.5)';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
}

const GREEN = 0x1a4a30;
const GREEN_DEEP = 0x0d3b21;
const GREEN_SOFT = 0x20513a;

function phys(color, opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    color, roughness: 0.32, metalness: 0.05, clearcoat: 0.7,
    clearcoatRoughness: 0.25, envMapIntensity: 1.1, ...opts,
  });
}

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function tube(points, radius, mat, closed = false) {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y]) => new THREE.Vector3(x, y, 0)), closed, 'catmullrom', 0.35,
  );
  const m = mesh(new THREE.TubeGeometry(curve, 96, radius, 24, closed), mat);
  m.scale.z = 0.78;
  return m;
}

function arcPoints(cx, cy, r, fromDeg, toDeg, n = 28) {
  const pts = [];
  for (let i = 0; i <= n; i += 1) {
    const a = THREE.MathUtils.degToRad(fromDeg + ((toDeg - fromDeg) * i) / n);
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

// Glossy balloon letters, like the reference inflated green type.
function balloonText(mat) {
  const group = new THREE.Group();
  const R = 0.185;
  const cap = (x, y) => {
    const s = mesh(new THREE.SphereGeometry(R, 24, 18), mat, x, y, 0);
    s.scale.z = 0.78; group.add(s);
  };
  let x = 0;
  const advance = (w) => { x += w; };
  // C
  const cPts = arcPoints(x + 0.58, 0.12, 0.56, 52, 308);
  group.add(tube(cPts, R, mat)); cap(...cPts[0]); cap(...cPts[cPts.length - 1]);
  advance(1.32);
  // o
  group.add(tube(arcPoints(x + 0.42, -0.16, 0.40, 0, 360), R, mat, true));
  advance(1.04);
  // S
  const sPts = [[0.72, 0.52], [0.42, 0.74], [0.10, 0.62], [0.08, 0.30], [0.38, 0.12],
    [0.70, -0.02], [0.74, -0.36], [0.44, -0.58], [0.10, -0.46]]
    .map(([px, py]) => [x + px, py]);
  group.add(tube(sPts, R, mat)); cap(...sPts[0]); cap(...sPts[sPts.length - 1]);
  advance(1.02);
  // h
  group.add(tube([[x, -0.56], [x, 0.1], [x, 0.78]], R, mat));
  cap(x, 0.78); cap(x, -0.56);
  const arch = [[x, -0.02], [x + 0.10, 0.30], [x + 0.42, 0.38], [x + 0.62, 0.16], [x + 0.62, -0.56]];
  group.add(tube(arch, R, mat)); cap(x + 0.62, -0.56);
  advance(1.02);
  // o
  group.add(tube(arcPoints(x + 0.42, -0.16, 0.40, 0, 360), R, mat, true));
  advance(1.04);
  // p (descender)
  group.add(tube([[x, 0.26], [x, -0.4], [x, -1.06]], R, mat));
  cap(x, -1.06);
  group.add(tube(arcPoints(x + 0.40, -0.14, 0.40, 0, 360), R, mat, true));
  advance(1.0);
  group.children.forEach((m) => { m.position.x -= x / 2; });
  return group;
}

function leafMesh(scale, color) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.55, 0.28, 0.72, 0.95, 0, 1.7);
  shape.bezierCurveTo(-0.72, 0.95, -0.55, 0.28, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 24);
  const mat = phys(color, { roughness: 0.55, clearcoat: 0.35, side: THREE.DoubleSide });
  const m = mesh(geo, mat);
  m.scale.setScalar(scale);
  // Centre vein.
  const vein = mesh(
    new THREE.CylinderGeometry(0.012, 0.02, 1.66, 6),
    phys(0x2c6e3f, { roughness: 0.6 }), 0, 0.83, 0.012,
  );
  m.add(vein);
  return m;
}

function buildWatch() {
  const g = new THREE.Group();
  const strapMat = phys(GREEN_SOFT, { roughness: 0.6, clearcoat: 0.2 });
  const strap = mesh(new THREE.TorusGeometry(0.34, 0.085, 18, 48), strapMat, 0, 0.42, -0.05);
  strap.scale.set(0.72, 1.18, 0.5);
  g.add(strap);
  const body = mesh(new RoundedBoxGeometry(0.52, 0.64, 0.16, 5, 0.09), phys(GREEN_DEEP, { roughness: 0.25 }), 0, 0.46, 0.10);
  g.add(body);
  const screen = mesh(new RoundedBoxGeometry(0.44, 0.56, 0.03, 4, 0.07),
    phys(0x050807, { roughness: 0.08, clearcoat: 1 }), 0, 0.46, 0.19);
  g.add(screen);
  const crown = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 20),
    phys(0x9aa39c, { metalness: 0.9, roughness: 0.3 }), 0.29, 0.56, 0.10);
  crown.rotation.z = Math.PI / 2;
  g.add(crown);
  return g;
}

function buildPhone() {
  const g = new THREE.Group();
  g.add(mesh(new RoundedBoxGeometry(0.92, 1.92, 0.11, 5, 0.10), phys(GREEN, { roughness: 0.28 }), 0, 0.96, 0));
  const module_ = mesh(new RoundedBoxGeometry(0.44, 0.44, 0.05, 4, 0.10), phys(GREEN_DEEP, { roughness: 0.22 }), -0.19, 1.62, 0.07);
  g.add(module_);
  const lensMat = phys(0x0a0f0c, { roughness: 0.05, clearcoat: 1 });
  const ringMat = phys(0xb9c4bb, { metalness: 0.9, roughness: 0.25 });
  [[-0.29, 1.72], [-0.09, 1.72], [-0.19, 1.50]].forEach(([lx, ly]) => {
    const ring = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.045, 28), ringMat, lx, ly, 0.10);
    ring.rotation.x = Math.PI / 2; g.add(ring);
    const lens = mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.05, 28), lensMat, lx, ly, 0.105);
    lens.rotation.x = Math.PI / 2; g.add(lens);
    const glint = mesh(new THREE.SphereGeometry(0.018, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x9fd8ff }), lx + 0.02, ly + 0.02, 0.135);
    g.add(glint);
  });
  const flash = mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 18),
    phys(0xf5ead0, { roughness: 0.2, emissive: 0x554411 }), 0.02, 1.60, 0.08);
  flash.rotation.x = Math.PI / 2; g.add(flash);
  return g;
}

function buildHeadphones() {
  const g = new THREE.Group();
  const shell = phys(GREEN, { roughness: 0.3 });
  const cushion = phys(GREEN_DEEP, { roughness: 0.75, clearcoat: 0.1 });
  const metal = phys(0xb9c4bb, { metalness: 0.9, roughness: 0.28 });
  const band = mesh(new THREE.TorusGeometry(0.78, 0.085, 20, 64, Math.PI), shell, 0, 0.86, 0);
  band.scale.set(1, 1.08, 1.5);
  g.add(band);
  const bandPad = mesh(new THREE.TorusGeometry(0.72, 0.055, 16, 56, Math.PI), cushion, 0, 0.86, 0);
  bandPad.scale.set(1, 1.08, 1.3);
  g.add(bandPad);
  [-1, 1].forEach((side) => {
    const slider = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 14), metal, side * 0.78, 0.82, 0);
    g.add(slider);
    const cup = mesh(new THREE.SphereGeometry(0.42, 36, 28), shell, side * 0.72, 0.44, 0);
    cup.scale.set(0.62, 1.05, 0.92);
    g.add(cup);
    const pad = mesh(new THREE.TorusGeometry(0.27, 0.10, 18, 40), cushion, side * 0.52, 0.44, 0);
    pad.rotation.y = Math.PI / 2;
    pad.scale.set(1, 1.25, 1);
    g.add(pad);
    const capDisc = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 32), phys(GREEN_DEEP, { roughness: 0.2 }), side * 0.97, 0.44, 0);
    capDisc.rotation.z = Math.PI / 2;
    g.add(capDisc);
  });
  return g;
}

function buildEarbuds() {
  const g = new THREE.Group();
  const shell = phys(GREEN, { roughness: 0.26 });
  g.add(mesh(new RoundedBoxGeometry(0.72, 0.62, 0.42, 5, 0.14), shell, 0, 0.31, 0));
  const lid = mesh(new RoundedBoxGeometry(0.72, 0.34, 0.42, 5, 0.14), shell, 0, 0.78, -0.16);
  lid.rotation.x = -0.85;
  g.add(lid);
  [-0.17, 0.17].forEach((bx, i) => {
    const bud = new THREE.Group();
    const head = mesh(new THREE.SphereGeometry(0.13, 24, 18), phys(GREEN_DEEP, { roughness: 0.3 }), 0, 0.08, 0);
    head.scale.set(1, 1.1, 1);
    bud.add(head);
    const tip = mesh(new THREE.SphereGeometry(0.07, 18, 14), phys(0x0a2e1a, { roughness: 0.6 }), i ? 0.08 : -0.08, 0.12, 0.02);
    bud.add(tip);
    const stem = mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.26, 14), shell, i ? -0.05 : 0.05, -0.08, 0);
    stem.rotation.z = i ? 0.35 : -0.35;
    bud.add(stem);
    bud.position.set(bx, 0.66, 0.05);
    g.add(bud);
  });
  const led = mesh(new THREE.SphereGeometry(0.022, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0x7dffb0 }), 0, 0.34, 0.215);
  g.add(led);
  return g;
}

function buildTablet() {
  const g = new THREE.Group();
  const body = mesh(new RoundedBoxGeometry(1.55, 2.05, 0.09, 5, 0.07), phys(GREEN, { roughness: 0.3 }), 0, 1.03, 0);
  g.add(body);
  const cam = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 20),
    phys(0x0a0f0c, { roughness: 0.08, clearcoat: 1 }), -0.62, 1.88, 0.05);
  cam.rotation.x = Math.PI / 2; g.add(cam);
  const logo = mesh(new THREE.TorusGeometry(0.16, 0.028, 14, 40),
    phys(0x2c5c40, { metalness: 0.4, roughness: 0.4 }), 0, 1.05, 0.05);
  g.add(logo);
  const stylus = mesh(new THREE.CylinderGeometry(0.035, 0.028, 1.7, 16),
    phys(0xf4f1ea, { roughness: 0.35 }), 0.88, 0.92, 0.10);
  stylus.rotation.z = 0.10;
  g.add(stylus);
  const tip = mesh(new THREE.ConeGeometry(0.03, 0.12, 16),
    phys(0xd8d2c4, { roughness: 0.4 }), 0.965, 0.05, 0.10);
  tip.rotation.z = Math.PI + 0.10;
  g.add(tip);
  g.rotation.y = -0.16;
  return g;
}

export default function Hero3D({ onReady }) {
  const mountRef = useRef(null);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      return undefined; // poster image remains
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab';
    renderer.domElement.setAttribute('data-testid', 'coshop-hero-3d-canvas');

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf3eee3);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    const camera = new THREE.PerspectiveCamera(34, 1.8, 0.1, 80);
    camera.position.set(0, 0.9, 14.5);

    scene.add(new THREE.HemisphereLight(0xfff8ea, 0x8a7a5f, 0.5));
    const key = new THREE.DirectionalLight(0xfff1d8, 2.6);
    key.position.set(-5, 7, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -8; key.shadow.camera.right = 8;
    key.shadow.camera.top = 7; key.shadow.camera.bottom = -5;
    key.shadow.bias = -0.0004;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xe8f2e4, 0.7);
    fill.position.set(6, 3, 6);
    scene.add(fill);

    const stage = new THREE.Group();
    scene.add(stage);

    // Wall with leaf shadows + floor.
    const wall = mesh(new THREE.PlaneGeometry(30, 17),
      new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.95 }), 0, 2.2, -3.4);
    wall.castShadow = false;
    stage.add(wall);
    const floor = mesh(new THREE.PlaneGeometry(30, 14),
      new THREE.MeshStandardMaterial({ color: 0xece4d4, roughness: 0.9 }), 0, -2.62, 2.5);
    floor.rotation.x = -Math.PI / 2;
    floor.castShadow = false;
    stage.add(floor);

    // Wooden slat arch, right side like the reference.
    const archShape = new THREE.Shape();
    archShape.moveTo(-1.15, 0);
    archShape.lineTo(-1.15, 3.4);
    archShape.absarc(0, 3.4, 1.15, Math.PI, 0, true);
    archShape.lineTo(1.15, 0);
    archShape.closePath();
    const archTex = slatTexture();
    archTex.wrapS = archTex.wrapT = THREE.RepeatWrapping;
    const arch = mesh(
      new THREE.ExtrudeGeometry(archShape, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 }),
      new THREE.MeshStandardMaterial({ map: archTex, roughness: 0.7 }),
      5.6, -2.6, -2.6,
    );
    stage.add(arch);
    const archBase = mesh(new RoundedBoxGeometry(2.5, 1.15, 0.55, 3, 0.05),
      new THREE.MeshStandardMaterial({ map: woodTexture('#8a5527','#5f3413','#b0713a'), roughness: 0.7 }), 5.6, -2.05, -2.35);
    stage.add(archBase);

    // Glossy green balloon CoShop.
    const titleMat = phys(0x0e5c2b, { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.5 });
    const title = balloonText(titleMat);
    title.position.set(-0.15, 1.95, -1.7);
    title.scale.setScalar(1.28);
    stage.add(title);

    // Round wooden podium.
    const woodTop = woodTexture('#8a5527', '#5f3413', '#b0713a');
    woodTop.wrapS = woodTop.wrapT = THREE.RepeatWrapping;
    const woodSide = woodTexture('#7c4520', '#4e2a0e', '#a06535');
    woodSide.wrapS = THREE.RepeatWrapping; woodSide.repeat.set(3, 1);
    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(4.85, 4.95, 0.52, 96),
      [
        new THREE.MeshStandardMaterial({ map: woodSide, roughness: 0.55 }),
        new THREE.MeshStandardMaterial({ map: woodTop, roughness: 0.42 }),
        new THREE.MeshStandardMaterial({ color: 0x6e3d1c, roughness: 0.8 }),
      ],
    );
    podium.position.set(0, -2.36, 0.4);
    podium.castShadow = true; podium.receiveShadow = true;
    stage.add(podium);
    const PODIUM_TOP = -2.10;

    const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTexture(), roughness: 0.85 });
    const pedestal = (x, r, h) => {
      const p = mesh(new THREE.CylinderGeometry(r, r * 1.04, h, 48), stoneMat, x, PODIUM_TOP + h / 2, 0.45);
      stage.add(p);
      return PODIUM_TOP + h;
    };

    const products = [];
    const place = (builder, x, baseY, z = 0.45, rotY = 0) => {
      const p = builder();
      p.position.set(x, baseY, z);
      p.rotation.y = rotY;
      p.userData = { baseY, baseScale: 1 };
      p.traverse((o) => { o.userData.productRoot = p; });
      stage.add(p);
      products.push(p);
      return p;
    };
    place(buildWatch, -3.15, pedestal(-3.15, 0.52, 0.34), 0.5, 0.25);
    place(buildPhone, -1.95, PODIUM_TOP, 0.42, 0.10);
    place(buildHeadphones, 0.05, pedestal(0.05, 0.95, 0.30), 0.5, 0);
    place(buildEarbuds, 1.72, PODIUM_TOP, 0.62, -0.12);
    place(buildTablet, 3.05, PODIUM_TOP, 0.28, 0);

    // Real leaves framing the scene.
    const leafCluster = (x, y, z, flip) => {
      const cluster = new THREE.Group();
      const specs = [
        [0, 0, 1.5, -2.25], [0.9, 0.35, 1.25, -1.75], [1.7, 0.15, 1.05, -1.35],
        [0.45, -0.55, 1.1, -2.7], [1.35, -0.45, 0.9, -1.95],
      ];
      specs.forEach(([lx, ly, s, rot], i) => {
        const leaf = leafMesh(s, i % 2 ? 0x1a5c31 : 0x0f4626);
        leaf.position.set(lx * flip, ly, i * 0.06);
        leaf.rotation.z = rot * flip;
        leaf.rotation.y = flip > 0 ? -0.25 : 0.25;
        cluster.add(leaf);
      });
      cluster.position.set(x, y, z);
      stage.add(cluster);
      return cluster;
    };
    leafCluster(-7.3, 4.1, 1.6, 1).scale.setScalar(0.85);
    const fgLeaves = leafCluster(7.2, -4.2, 3.2, -1);
    fgLeaves.scale.setScalar(1.1);

    const resize = () => {
      const w = mount.clientWidth || 1200;
      const h = mount.clientHeight || 660;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.position.z = camera.aspect < 0.85 ? 23 : camera.aspect < 1.25 ? 18.5 : 14.5;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // Drag to rotate the stage; hover lifts a product; mouse parallax.
    let dragging = false;
    let lastX = 0; let lastY = 0;
    let yaw = 0; let pitch = 0;
    let targetYaw = 0; let targetPitch = 0;
    let velYaw = 0;
    let parallaxX = 0; let parallaxY = 0;
    let hovered = null;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const el = renderer.domElement;

    const pick = (e) => {
      const r = el.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(products, true);
      return hits[0]?.object?.userData?.productRoot || null;
    };
    const onDown = (e) => {
      dragging = true; lastX = e.clientX; lastY = e.clientY; velYaw = 0;
      el.style.cursor = 'grabbing';
      el.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e) => {
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX; lastY = e.clientY;
        targetYaw = THREE.MathUtils.clamp(targetYaw + dx * 0.0042, -0.62, 0.62);
        targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.0016, -0.06, 0.20);
        velYaw = dx * 0.0042;
        return;
      }
      const r = el.getBoundingClientRect();
      parallaxX = ((e.clientX - r.left) / r.width - 0.5) * 2;
      parallaxY = ((e.clientY - r.top) / r.height - 0.5) * 2;
      hovered = pick(e);
      el.style.cursor = hovered ? 'pointer' : 'grab';
    };
    const onUp = () => { dragging = false; el.style.cursor = 'grab'; };
    const onLeave = () => { hovered = null; parallaxX = 0; parallaxY = 0; };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('pointerleave', onLeave);

    let raf = 0;
    let visible = true;
    let announced = false;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: '100px' });
    io.observe(mount);
    const clock = new THREE.Clock();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden) { clock.getDelta(); return; }
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      if (!dragging && Math.abs(velYaw) > 0.0004) {
        targetYaw = THREE.MathUtils.clamp(targetYaw + velYaw, -0.62, 0.62);
        velYaw *= 0.94;
      }
      yaw += (targetYaw - yaw) * Math.min(1, dt * 7);
      pitch += (targetPitch - pitch) * Math.min(1, dt * 7);
      const sway = reduced ? 0 : Math.sin(t * 0.35) * 0.022;
      stage.rotation.y = yaw + sway + parallaxX * 0.045;
      stage.rotation.x = pitch + parallaxY * 0.018;
      camera.position.y = 0.9 - parallaxY * 0.14;
      camera.lookAt(0, 0.15, 0);
      products.forEach((p) => {
        const target = hovered === p ? 1.05 : 1;
        const s = p.scale.x + (target - p.scale.x) * Math.min(1, dt * 9);
        p.scale.setScalar(s);
        p.position.y = p.userData.baseY + (hovered === p ? 0.05 : 0);
      });
      renderer.render(scene, camera);
      if (!announced) { announced = true; readyRef.current?.(); }
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('pointerleave', onLeave);
      scene.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
            m.map?.dispose?.(); m.dispose();
          });
        }
      });
      pmrem.dispose();
      renderer.dispose();
      if (el.parentNode === mount) mount.removeChild(el);
    };
  }, []);

  return (
    <div ref={mountRef} className="coshop-hero-3d" data-testid="coshop-hero-3d"
      role="img"
      aria-label="CoShop in 3D — glossy green letters above a watch, phone, headphones, earbuds and tablet on a round wooden podium. Drag to rotate." />
  );
}
