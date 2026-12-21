import React, { useEffect, useRef, useState } from 'react';

// Transparent 360° product spin for category cards. The WebGL canvas is
// alpha:true with clearAlpha 0 — ONLY the 3D product renders, the card's
// marble/wood/label photograph stays visible behind it. three.js and the
// GLB load lazily on first hover/focus/touch intent, never on page load;
// parsed models are cached module-wide so re-hover never re-downloads.
const modelCache = new Map();
let threePromise = null;
function loadThree() {
  if (!threePromise) {
    threePromise = Promise.all([
      import('three'),
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      import('three/examples/jsm/environments/RoomEnvironment.js'),
    ]).then(([THREE, { GLTFLoader }, { RoomEnvironment }]) => ({ THREE, GLTFLoader, RoomEnvironment }));
  }
  return threePromise;
}
export function preloadCategoryModel(url) {
  // Hover-intent preload: fetch bytes into HTTP cache without WebGL cost.
  if (!modelCache.has(url)) fetch(url).catch(() => {});
}

export default function CategorySpin360({ url, size = 2.4, offsetX = 0, offsetY = 0, tiltZ = 0 }) {
  const mountRef = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    let disposed = false;
    let raf = 0;
    let renderer = null;

    loadThree().then(async ({ THREE, GLTFLoader, RoomEnvironment }) => {
      if (disposed) return;
      if (!modelCache.has(url)) {
        modelCache.set(url, new GLTFLoader().loadAsync(url).then((g) => g.scene));
      }
      const source = await modelCache.get(url).catch(() => null);
      if (disposed || !source) return;

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setClearColor(0x000000, 0); // genuine transparency
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.92;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;pointer-events:none';
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene(); // no background — transparent
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
      camera.position.set(0, 0.25, 7.4);
      camera.lookAt(0, 0, 0);
      scene.add(new THREE.AmbientLight(0xffffff, 0.3));
      const key = new THREE.DirectionalLight(0xfff2cf, 1.7);
      key.position.set(4, 6, 6);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xd4af37, 1.4); // champagne rim
      rim.position.set(-6, 3, -4);
      scene.add(rim);

      const obj = source.clone(true);
      const box = new THREE.Box3().setFromObject(obj);
      const center = box.getCenter(new THREE.Vector3());
      const dims = box.getSize(new THREE.Vector3());
      obj.position.sub(center);
      const inner = new THREE.Group();
      inner.add(obj);
      inner.scale.setScalar(size / Math.max(dims.x, dims.y, dims.z, 0.001));
      const group = new THREE.Group();
      group.add(inner);
      group.position.set(offsetX, offsetY, 0);
      group.rotation.z = tiltZ;
      group.traverse((o) => {
        if (o.isMesh) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => { if ('envMapIntensity' in m) m.envMapIntensity = 0.65; });
        }
      });
      scene.add(group);

      const resize = () => {
        const w = mount.clientWidth || 300;
        const h = mount.clientHeight || 200;
        renderer.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(mount);
      mount._spinCleanup = () => ro.disconnect();

      // One complete 360° rotation every 7s, constant speed, seamless loop,
      // fixed camera, product centred — returns to original orientation.
      const start = performance.now();
      const tick = (now) => {
        if (disposed) return;
        raf = requestAnimationFrame(tick);
        if (document.hidden) return;
        const t = ((now - start) / 7000) % 1;
        group.rotation.y = t * Math.PI * 2;
        renderer.render(scene, camera);
      };
      raf = requestAnimationFrame(tick);
      setReady(true);
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      mount._spinCleanup?.();
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [url, size, offsetX, offsetY, tiltZ]);

  return (
    <div
      ref={mountRef}
      className={`coshop-cat-spin360${ready ? ' is-ready' : ''}`}
      data-testid="coshop-cat-spin360"
      aria-hidden="true"
    />
  );
}
