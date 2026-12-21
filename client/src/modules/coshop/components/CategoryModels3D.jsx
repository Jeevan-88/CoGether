import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Real GLB models (not images): lipstick / heel / shirt / cricket bat /
// headphones + gold sculpture. One WebGL canvas, models in a row.
// Calm by default: models sit still. Hover -> slow gentle turn.
// Drag -> rotate it yourself. Click -> opens that category.
export const CATEGORY_MODELS = [
  { id: 'beauty', label: 'Beauty', url: '/coshop/models/category/lipstick.glb', size: 2.5 },
  { id: 'women', label: 'Women', url: '/coshop/room-models/women_heels.glb', size: 2.3 },
  { id: 'men', label: 'Men', url: '/coshop/models/category/shirt.glb', size: 2.5 },
  { id: 'sporting', label: 'Sporting', url: '/coshop/models/category/bat.glb', size: 2.7 },
  { id: 'electronics', label: 'Electronics', url: '/coshop/models/category/headphones.glb', size: 2.4 },
];

function normalize(obj, size) {
  const box = new THREE.Box3().setFromObject(obj);
  const center = box.getCenter(new THREE.Vector3());
  const dims = box.getSize(new THREE.Vector3());
  const scale = size / Math.max(dims.x, dims.y, dims.z, 0.001);
  const inner = new THREE.Group();
  obj.position.sub(center);
  inner.add(obj);
  inner.scale.setScalar(scale);
  const outer = new THREE.Group();
  outer.add(inner);
  return outer;
}

export default function CategoryModels3D({ onSelect, variant = 'strip' }) {
  const mountRef = useRef(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    const isHero = variant === 'hero';
    const items = isHero
      ? [
          { id: 'gold', url: '/coshop/models/category/liquid-gold.glb', size: 4.6, x: 0, y: 0.15, z: -1.6, slow: true },
          { id: 'women', url: '/coshop/room-models/women_heels.glb', size: 2.9, x: 0.25, y: -0.25, z: 0.6 },
          { id: 'beauty', url: '/coshop/models/category/lipstick.glb', size: 2.5, x: -2.15, y: -0.5, z: 0.2 },
          { id: 'electronics', url: '/coshop/models/category/headphones.glb', size: 2.1, x: 2.25, y: 0.75, z: -0.2 },
          { id: 'sporting', url: '/coshop/models/category/bat.glb', size: 2.9, x: -2.95, y: 0.5, z: -0.7, lean: -0.42 },
        ]
      : CATEGORY_MODELS.map((m, i) => ({ ...m, x: (i - 2) * 2.35, y: 0, z: 0 }));

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab';

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 0.35, isHero ? 9.2 : 8.4);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.DirectionalLight(0xfff2cf, 2.4);
    key.position.set(4, 6, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xd4af37, 1.5);
    rim.position.set(-6, 3, -4);
    scene.add(rim);

    // Soft gold floor shadow discs.
    for (const it of items) {
      if (it.id === 'gold') continue;
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(1.05, 48),
        new THREE.ShadowMaterial({ color: 0x06351f, opacity: 0.22 }),
      );
      disc.receiveShadow = true;
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(it.x, -1.52, it.z);
      scene.add(disc);
    }

    const groups = new Map();
    const loader = new GLTFLoader();
    let disposed = false;
    for (const it of items) {
      loader.load(it.url, (gltf) => {
        if (disposed) return;
        const group = normalize(gltf.scene, it.size);
        group.position.set(it.x, it.y, it.z);
        group.userData = { ...it, baseY: it.y, spin: 0, vel: 0, phase: Math.random() * 6.28 };
        group.traverse((o) => {
          o.userData.modelId = it.id;
          if (o.isMesh) {
            o.castShadow = true;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            mats.forEach((m) => { if ('envMapIntensity' in m) m.envMapIntensity = 1.25; });
          }
        });
        scene.add(group);
        groups.set(it.id, group);
      });
    }

    const resize = () => {
      const w = mount.clientWidth || 600;
      const h = mount.clientHeight || 320;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      // Phone-width canvas: pull the camera back so all five models
      // fit inside the frame instead of clipping at both edges.
      if (!isHero) {
        const fitZ = 11.6 / (2 * Math.tan(THREE.MathUtils.degToRad(19)) * camera.aspect);
        camera.position.z = Math.max(8.4, fitZ);
      }
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hovered = null;
    let dragging = null;
    let lastX = 0;
    let downAt = 0;
    let moved = 0;

    const pick = (e) => {
      const r = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...groups.values()], true);
      return hits[0]?.object?.userData?.modelId || null;
    };
    const onMove = (e) => {
      if (dragging) {
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        moved += Math.abs(dx);
        const g = groups.get(dragging);
        if (g) { g.userData.spin += dx * 0.012; g.userData.vel = dx * 0.012; }
        return;
      }
      hovered = pick(e);
      renderer.domElement.style.cursor = hovered ? 'pointer' : 'grab';
    };
    const onDown = (e) => {
      dragging = pick(e);
      lastX = e.clientX;
      moved = 0;
      downAt = Date.now();
      if (dragging) renderer.domElement.setPointerCapture?.(e.pointerId);
    };
    const onUp = () => {
      if (dragging && moved < 6 && Date.now() - downAt < 400 && dragging !== 'gold') {
        selectRef.current?.(dragging);
      }
      dragging = null;
    };
    const el = renderer.domElement;
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointerleave', () => { hovered = null; });

    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: '120px' });
    io.observe(mount);
    const clock = new THREE.Clock();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (!visible || document.hidden) { clock.getDelta(); return; }
      const dt = Math.min(clock.getDelta(), 0.05);
      for (const [id, g] of groups) {
        const u = g.userData;
        // Static premium: no idle turntable, no bobbing, no pulsing.
        // Only a slow turn while hovered, plus drag inertia that settles.
        if (id !== 'gold' && hovered === id && dragging !== id) {
          u.spin += dt * 0.55;
        } else if (dragging !== id && Math.abs(u.vel) > 0.0001) {
          u.vel *= 0.92;
          u.spin += u.vel;
        }
        g.rotation.y = u.spin;
        g.rotation.z = u.lean || 0;
        g.position.y = u.baseY;
        const target = hovered === id && id !== 'gold' ? 1.04 : 1;
        const s = g.scale.x + (target - g.scale.x) * 0.08;
        g.scale.setScalar(s);
      }
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
      scene.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      });
      pmrem.dispose();
      renderer.dispose();
      mount.removeChild(el);
    };
  }, [variant]);

  if (variant === 'hero') {
    return <div ref={mountRef} className="coshop-3d-canvas" data-testid="coshop-hero-3d" aria-label="3D heel, lipstick, headphones and cricket bat." />;
  }
  return (
    <div className="coshop-3d-strip" data-testid="coshop-3d-strip">
      <div ref={mountRef} className="coshop-3d-canvas" aria-label="3D category models. Drag to rotate, click to open category." />
      <div className="coshop-3d-labels">
        {CATEGORY_MODELS.map((m) => (
          <button key={m.id} type="button" onClick={() => onSelect?.(m.id)}>{m.label}</button>
        ))}
      </div>
    </div>
  );
}
