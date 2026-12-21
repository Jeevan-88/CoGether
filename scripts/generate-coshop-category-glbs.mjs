// Procedurally builds realistic category models and exports REAL .glb
// files (lipstick, shirt, cricket bat, headphones, liquid-gold blob).
// Run: node scripts/generate-coshop-category-glbs.mjs
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { writeFileSync, mkdirSync } from 'node:fs';

// GLTFExporter binary path uses FileReader in browsers; polyfill for Node.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buf) => { this.result = buf; this.onloadend?.(); });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = 'data:application/octet-stream;base64,' + Buffer.from(buf).toString('base64');
      this.onloadend?.();
    });
  }
};

const M = (color, metalness = 0, roughness = 0.35) =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness });
const GOLD = M(0xd4af37, 1, 0.18);
const GOLD_DARK = M(0x9a7418, 1, 0.28);
const BLACK_GLOSS = M(0x111111, 0.4, 0.22);
const RED = M(0xc8102e, 0.1, 0.28);

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}
const cyl = (rt, rb, h, seg = 48) => new THREE.CylinderGeometry(rt, rb, h, seg);

function lipstick() {
  const g = new THREE.Group();
  g.add(mesh(cyl(0.34, 0.36, 1.15), BLACK_GLOSS, 0, -0.85, 0));          // case
  g.add(mesh(cyl(0.37, 0.37, 0.14), GOLD, 0, -0.24, 0));                 // gold ring
  g.add(mesh(cyl(0.30, 0.32, 0.55), GOLD, 0, 0.08, 0));                  // inner tube
  // Bullet: lathe with a slanted, rounded tip.
  const pts = [];
  pts.push(new THREE.Vector2(0.001, 0));
  pts.push(new THREE.Vector2(0.24, 0));
  pts.push(new THREE.Vector2(0.25, 0.55));
  pts.push(new THREE.Vector2(0.22, 0.82));
  pts.push(new THREE.Vector2(0.12, 1.02));
  pts.push(new THREE.Vector2(0.001, 1.1));
  const bullet = mesh(new THREE.LatheGeometry(pts, 48), RED, 0, 0.34, 0);
  bullet.rotation.z = 0.06;
  g.add(bullet);
  const cap = mesh(cyl(0.36, 0.36, 1.0), BLACK_GLOSS, 0.62, -0.92, 0.18); // cap beside
  cap.rotation.z = 0.12;
  g.add(cap);
  g.add(mesh(cyl(0.365, 0.365, 0.08), GOLD_DARK, 0.56, -0.46, 0.18));
  return g;
}

function shirt() {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  // T-shirt / casual shirt silhouette.
  s.moveTo(-0.42, 1.05); s.lineTo(-0.95, 0.82); s.lineTo(-1.28, 0.28);
  s.lineTo(-0.82, 0.02); s.lineTo(-0.78, -1.15); s.lineTo(0.78, -1.15);
  s.lineTo(0.82, 0.02); s.lineTo(1.28, 0.28); s.lineTo(0.95, 0.82);
  s.lineTo(0.42, 1.05); s.quadraticCurveTo(0, 0.78, -0.42, 1.05);
  const bodyGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.34, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.14,
    bevelSegments: 5, curveSegments: 24,
  });
  bodyGeo.center();
  const fabric = M(0x14532d, 0, 0.72);
  g.add(mesh(bodyGeo, fabric));
  // Collar
  const collar = mesh(new THREE.TorusGeometry(0.34, 0.09, 20, 48, Math.PI), M(0x0b3d20, 0, 0.7), 0, 0.98, 0.18);
  collar.rotation.z = Math.PI;
  g.add(collar);
  // Placket + gold buttons
  g.add(mesh(new THREE.BoxGeometry(0.16, 1.9, 0.05), M(0x0b3d20, 0, 0.7), 0, -0.05, 0.34));
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.SphereGeometry(0.055, 24, 18), GOLD, 0, 0.68 - i * 0.38, 0.39));
  // Pocket
  g.add(mesh(new THREE.BoxGeometry(0.42, 0.46, 0.05), M(0x0e4627, 0, 0.72), -0.42, 0.28, 0.33));
  return g;
}

function bat() {
  const g = new THREE.Group();
  // Blade: extruded bat outline, thick with bevelled edges.
  const s = new THREE.Shape();
  s.moveTo(-0.16, 0.55); s.lineTo(-0.34, 0.1); s.lineTo(-0.36, -1.25);
  s.quadraticCurveTo(-0.36, -1.5, -0.1, -1.52); s.lineTo(0.1, -1.52);
  s.quadraticCurveTo(0.36, -1.5, 0.36, -1.25); s.lineTo(0.34, 0.1);
  s.lineTo(0.16, 0.55); s.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.2, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.09, bevelSegments: 4,
  });
  bladeGeo.center();
  const willow = M(0xe8cf9f, 0, 0.55);
  const blade = mesh(bladeGeo, willow, 0, -0.45, 0);
  g.add(blade);
  // Spine ridge
  const spine = mesh(new THREE.BoxGeometry(0.1, 1.85, 0.08), M(0xdcc08a, 0, 0.6), 0, -0.5, 0.17);
  g.add(spine);
  // Gold sticker band
  g.add(mesh(new THREE.BoxGeometry(0.62, 0.34, 0.04), GOLD, 0, 0.02, 0.18));
  g.add(mesh(new THREE.BoxGeometry(0.62, 0.1, 0.04), M(0x06351f, 0.2, 0.4), 0, -0.24, 0.18));
  // Handle + grip rings
  g.add(mesh(cyl(0.085, 0.095, 1.15), M(0x2b2b2b, 0, 0.85), 0, 1.12, 0));
  for (let i = 0; i < 6; i++) {
    const ring = mesh(new THREE.TorusGeometry(0.095, 0.018, 12, 32), i % 2 ? GOLD : M(0x06351f, 0, 0.6), 0, 0.72 + i * 0.16, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  }
  g.add(mesh(cyl(0.11, 0.11, 0.09), GOLD_DARK, 0, 1.72, 0));
  g.rotation.z = 0.28;
  return g;
}

function headphones() {
  const g = new THREE.Group();
  const band = mesh(new THREE.TorusGeometry(0.92, 0.11, 24, 72, Math.PI), BLACK_GLOSS, 0, 0.05, 0);
  g.add(band);
  const cushion = mesh(new THREE.TorusGeometry(0.92, 0.075, 20, 72, Math.PI), M(0x06351f, 0, 0.8), 0, -0.02, 0);
  g.add(cushion);
  for (const side of [-1, 1]) {
    const cup = new THREE.Group();
    const shell = mesh(new THREE.SphereGeometry(0.46, 48, 36), BLACK_GLOSS);
    shell.scale.set(0.62, 1.05, 0.92);
    cup.add(shell);
    const pad = mesh(new THREE.TorusGeometry(0.3, 0.13, 24, 48), M(0x1c1c1c, 0, 0.9), -side * 0.2, 0, 0);
    pad.rotation.y = Math.PI / 2;
    pad.scale.set(1, 1.25, 1);
    cup.add(pad);
    const ring = mesh(new THREE.TorusGeometry(0.34, 0.035, 16, 56), GOLD, side * 0.24, 0, 0);
    ring.rotation.y = Math.PI / 2;
    ring.scale.set(1, 1.3, 1);
    cup.add(ring);
    const yoke = mesh(cyl(0.045, 0.045, 0.5), GOLD, 0, 0.62, 0);
    cup.add(yoke);
    cup.position.set(side * 0.92, -0.28, 0);
    g.add(cup);
  }
  return g;
}

function liquidGoldBlob() {
  const geo = new THREE.SphereGeometry(1, 96, 72);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = 1
      + 0.22 * Math.sin(v.x * 2.6 + 1.2) * Math.cos(v.y * 2.1)
      + 0.14 * Math.sin(v.z * 3.4 + v.y * 1.8)
      + 0.08 * Math.cos((v.x + v.z) * 4.2);
    v.multiplyScalar(n);
    v.x *= 1.45; v.y *= 0.82; v.z *= 0.9;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const g = new THREE.Group();
  g.add(mesh(geo, M(0xe6b93d, 1, 0.07)));
  g.add(mesh(new THREE.SphereGeometry(0.22, 48, 36), M(0xf0c64a, 1, 0.06), 1.25, 0.72, 0.2));
  g.add(mesh(new THREE.SphereGeometry(0.14, 40, 30), M(0xe6b93d, 1, 0.07), -1.35, -0.55, 0.3));
  return g;
}

const MODELS = { lipstick, shirt, bat, headphones, 'liquid-gold': liquidGoldBlob };
mkdirSync(new URL('../client/public/coshop/models/category/', import.meta.url), { recursive: true });

for (const [name, build] of Object.entries(MODELS)) {
  const scene = new THREE.Scene();
  scene.add(build());
  const exporter = new GLTFExporter();
  const result = await exporter.parseAsync(scene, { binary: true });
  const path = new URL(`../client/public/coshop/models/category/${name}.glb`, import.meta.url);
  writeFileSync(path, Buffer.from(result));
  console.log(name, Buffer.from(result).length, 'bytes');
}
