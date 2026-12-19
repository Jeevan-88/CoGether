import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  RotateCcw,
  ShoppingBag,
  Sparkles
} from 'lucide-react';
import { SHOWROOM_CATEGORIES, SHOWROOM_BY_ID } from '../coshopRoomCatalog';
import { API_URL } from '../../../config/api.js';
import { outboundHref } from '../affiliate.js';

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

const STRUCTURAL_SHELL_RE =
  /^(Room_|FashionVilla_|ElecRoom_|Gym_Front|Kitchen_(Floor|Ceiling|BackWall|LeftWall|RightWall|Front|DoorFrame)|Living_(Floor|Ceiling|BackWall|LeftWall|RightWall|Front|DoorFrame)|Sanctuary_(Floor|Ceiling|BackWall|LeftWall|RightWall|Front|DoorFrame)|Playroom_(Floor|Ceiling|BackWall|LeftWall|RightWall|Front|DoorFrame)|Plane(\.00[1-9])?|HOKASU)/i;

function resolveHitCompartment(meshName, room) {
  if (!room || !meshName) return null;
  const list = room.compartments || [];
  for (const comp of list) {
    if (comp.match && comp.match.test(meshName)) {
      return comp;
    }
  }
  return null;
}

export function CoShopCircularShowroom({
  activeCategory,
  onSelectCategory,
  onViewProduct,
  onAddToCart
}) {
  const canvasHostRef = useRef(null);
  const stripTrackRef = useRef(null);
  const activeCatRef = useRef(SHOWROOM_BY_ID[activeCategory] ? activeCategory : SHOWROOM_CATEGORIES[0].id);

  const [hoveredComp, setHoveredComp] = useState(null);
  const [focusedCompId, setFocusedCompId] = useState(null);
  const [isDraggingScene, setIsDraggingScene] = useState(false);
  const [isWalkingDoor, setIsWalkingDoor] = useState(false);

  const scrollerDragRef = useRef({ active: false, startX: 0, scrollLeft: 0, moved: false });
  const wheelAccumRef = useRef(0);
  const wheelCooldownRef = useRef(0);

  const threeStateRef = useRef({
    roomCache: new Map(),
    pendingLoads: new Map(),
    switchRoom: null,
    focusCompartment: null,
    resetToRoomOverview: null,
    resetOrbit: null
  });

  const currentRoom = useMemo(
    () => SHOWROOM_BY_ID[activeCategory] || SHOWROOM_CATEGORIES[0],
    [activeCategory]
  );

  const activeCompartment = useMemo(() => {
    const list = currentRoom.compartments || [];
    if (focusedCompId) {
      const hit = list.find((c) => c.id === focusedCompId);
      if (hit) return hit;
    }
    return list[0] || null;
  }, [currentRoom, focusedCompId]);

  const stepCategory = useCallback(
    (delta) => {
      const idx = SHOWROOM_CATEGORIES.findIndex((r) => r.id === activeCatRef.current);
      const next = (idx + delta + SHOWROOM_CATEGORIES.length) % SHOWROOM_CATEGORIES.length;
      onSelectCategory(SHOWROOM_CATEGORIES[next].id);
    },
    [onSelectCategory]
  );

  const stepCategoryRef = useRef(stepCategory);
  stepCategoryRef.current = stepCategory;

  useEffect(() => {
    const nextId = SHOWROOM_BY_ID[activeCategory] ? activeCategory : SHOWROOM_CATEGORIES[0].id;
    const prevId = activeCatRef.current;
    activeCatRef.current = nextId;
    setFocusedCompId(null);
    setHoveredComp(null);
    if (threeStateRef.current.switchRoom && prevId !== nextId) {
      threeStateRef.current.switchRoom(nextId, prevId);
    }
    const btn = stripTrackRef.current?.querySelector(`[data-showroom-cat="${nextId}"]`);
    if (btn && stripTrackRef.current) {
      const container = stripTrackRef.current;
      const targetLeft = btn.offsetLeft - container.clientWidth / 2 + btn.clientWidth / 2;
      container.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
    }
  }, [activeCategory]);

  // Escape exits focused item zoom back into room overview
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && focusedCompId) {
        setFocusedCompId(null);
        threeStateRef.current.resetToRoomOverview?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedCompId]);

  const handleAffiliateBuy = useCallback((prod) => {
    if (!prod) return;
    // /go/<slug> once server redirect exists; direct merchant link until then
    // (no affiliate tag configured yet — see ../affiliate.js).
    const targetUrl = outboundHref(prod, 'showroom');
    fetch(`${API_URL}/api/coshop/click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productId: prod.id,
        retailerId: 'amazon',
        targetUrl
      })
    }).catch(() => {});
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  }, []);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return undefined;

    let rafId = 0;
    let disposed = false;

    const width = Math.max(host.clientWidth, 320);
    const height = Math.max(host.clientHeight, 380);

    const initialRoom = SHOWROOM_BY_ID[activeCatRef.current] || SHOWROOM_CATEGORIES[0];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initialRoom.skyColor);

    const camera = new THREE.PerspectiveCamera(
      initialRoom.camera.fov || 42,
      width / height,
      0.08,
      100
    );
    camera.position.set(...initialRoom.camera.pos);
    camera.lookAt(...initialRoom.camera.lookAt);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.72;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    // Immediate procedural IBL for zero startup delay, upgraded dynamically by genuine studio_overcast.hdr!
    const pmrem = new THREE.PMREMGenerator(renderer);
    let envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.24;

    const rgbeLoader = new RGBELoader();
    rgbeLoader.load(
      '/coshop/env/studio_overcast.hdr',
      (hdrTex) => {
        if (disposed) {
          hdrTex.dispose();
          return;
        }
        const prevRT = envRT;
        envRT = pmrem.fromEquirectangular(hdrTex);
        scene.environment = envRT.texture;
        // Studio HDR sky dome carries >2.5x HDR luminance, so 0.21 keeps metals crisp while preserving rich midtone wall/wood contrast!
        scene.environmentIntensity = 0.21;
        hdrTex.dispose();
        prevRT.dispose();
        animState.activeUntil = Math.max(animState.activeUntil, performance.now() + 900);
      },
      undefined,
      () => {}
    );

    // Calibrated Editorial Daylight Rig (filmic contrast — no washed-out white walls)
    const hemiLight = new THREE.HemisphereLight(0xf6eee4, 0x7f8896, 0.24);
    scene.add(hemiLight);

    const keySun = new THREE.DirectionalLight(0xffeed6, 0.58);
    keySun.position.set(2.8, 5.8, 4.6);
    keySun.castShadow = true;
    keySun.shadow.mapSize.set(1024, 1024);
    keySun.shadow.camera.near = 0.4;
    keySun.shadow.camera.far = 22;
    keySun.shadow.camera.left = -6.0;
    keySun.shadow.camera.right = 6.0;
    keySun.shadow.camera.top = 6.0;
    keySun.shadow.camera.bottom = -6.0;
    keySun.shadow.bias = -0.0003;
    keySun.shadow.normalBias = 0.015;
    scene.add(keySun);

    const coolBounce = new THREE.DirectionalLight(0xd4e2f4, 0.18);
    coolBounce.position.set(-4.2, 3.2, -3.5);
    scene.add(coolBounce);

    const interiorFill = new THREE.PointLight(0xffedd4, 1.18, 22, 1.25);
    interiorFill.position.set(0, 2.38, 0.15);
    scene.add(interiorFill);

    const apronMat = new THREE.MeshStandardMaterial({
      color: 0xbcb6ae,
      roughness: 0.80,
      metalness: 0.04
    });
    const apronFloor = new THREE.Mesh(new THREE.CircleGeometry(16, 48), apronMat);
    apronFloor.rotation.x = -Math.PI / 2;
    apronFloor.position.y = -0.085;
    apronFloor.receiveShadow = true;
    scene.add(apronFloor);

    const roomContainer = new THREE.Group();
    scene.add(roomContainer);

    const gltfLoader = new GLTFLoader();
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);

    const loadRoomAsset = (roomUrl) => {
      if (threeStateRef.current.roomCache.has(roomUrl)) {
        return Promise.resolve(threeStateRef.current.roomCache.get(roomUrl));
      }
      if (threeStateRef.current.pendingLoads.has(roomUrl)) {
        return threeStateRef.current.pendingLoads.get(roomUrl);
      }
      const job = new Promise((resolve) => {
        gltfLoader.load(
          roomUrl,
          (gltf) => {
            if (disposed) {
              resolve(null);
              return;
            }
            const root = gltf.scene;
            root.traverse((child) => {
              if (child.isMesh) {
                const isEnv = STRUCTURAL_SHELL_RE.test(child.name || '');
                child.castShadow = !isEnv;
                child.receiveShadow = true;
                if (child.material) {
                  const mats = Array.isArray(child.material) ? child.material : [child.material];
                  mats.forEach((m) => {
                    if (m.map) m.map.anisotropy = 4;
                    if ('transmission' in m && m.transmission > 0) m.transmission = 0;
                    if ('envMapIntensity' in m) {
                      m.envMapIntensity = m.metalness > 0.45 ? 1.45 : 1.05;
                    }
                    m.needsUpdate = true;
                  });
                }
              }
            });
            threeStateRef.current.pendingLoads.delete(roomUrl);
            threeStateRef.current.roomCache.set(roomUrl, root);
            resolve(root);
          },
          undefined,
          (err) => {
            console.error('Full room GLB load error:', roomUrl, err);
            threeStateRef.current.pendingLoads.delete(roomUrl);
            resolve(null);
          }
        );
      });
      threeStateRef.current.pendingLoads.set(roomUrl, job);
      return job;
    };

    const animState = {
      currentRoomUrl: null,
      mountGeneration: 0,
      targetSkyColor: new THREE.Color(initialRoom.skyColor),
      targetCamPos: new THREE.Vector3(...initialRoom.camera.pos),
      targetLookAt: new THREE.Vector3(...initialRoom.camera.lookAt),
      currentLookAt: new THREE.Vector3(...initialRoom.camera.lookAt),
      targetFov: initialRoom.camera.fov || 42,
      targetRoomScale: 1.0,
      roomScale: 0.96,
      dragYawTarget: 0,
      dragYawCurrent: 0,
      dragPitchTarget: 0,
      dragPitchCurrent: 0,
      pointerTiltX: 0,
      pointerTiltY: 0,
      lastHoveredId: null,
      lastHoverMs: 0,
      activeUntil: performance.now() + 2400
    };

    const wakeRender = (ms = 1600) => {
      animState.activeUntil = Math.max(animState.activeUntil, performance.now() + ms);
    };

    const mountFullRoom = async (roomId, prevId = null) => {
      const room = SHOWROOM_BY_ID[roomId];
      if (!room) return;
      const prevRoom = prevId ? SHOWROOM_BY_ID[prevId] : null;
      const gen = ++animState.mountGeneration;
      const isCrossWing = Boolean(
        prevRoom && prevRoom.wingId !== room.wingId && animState.currentRoomUrl
      );

      wakeRender(2600);
      animState.dragYawTarget = 0;
      animState.dragPitchTarget = 0;

      // Same architectural house wing (e.g. Beauty -> Women -> Men through internal oak archway): pure 0ms flythrough!
      if (animState.currentRoomUrl === room.roomUrl && roomContainer.children.length > 0) {
        const crossesArchway =
          room.wingId === 'fashion-villa' &&
          prevRoom &&
          (prevRoom.id === 'men' || room.id === 'men') &&
          prevRoom.id !== room.id;
        animState.targetSkyColor.setHex(room.skyColor);
        if (crossesArchway) {
          setIsWalkingDoor(true);
          animState.targetCamPos.set(-1.68, 1.38, 0.25);
          animState.targetLookAt.set(
            room.id === 'men' ? -2.95 : 0.72,
            1.14,
            room.id === 'men' ? -0.55 : -0.15
          );
          animState.targetFov = 46;
          window.setTimeout(() => {
            if (disposed || gen !== animState.mountGeneration) return;
            setIsWalkingDoor(false);
            animState.targetCamPos.set(...room.camera.pos);
            animState.targetLookAt.set(...room.camera.lookAt);
            animState.targetFov = room.camera.fov || 42;
            wakeRender(2400);
            host.setAttribute('data-room-ready', roomId);
          }, 260);
          return;
        }
        animState.targetCamPos.set(...room.camera.pos);
        animState.targetLookAt.set(...room.camera.lookAt);
        animState.targetFov = room.camera.fov || 42;
        host.setAttribute('data-room-ready', roomId);
        return;
      }

      // Cross-wing House Walkthrough: glide smoothly toward glass doorway -> threshold veil -> emerge inside next wing!
      if (isCrossWing && prevRoom?.doorExit) {
        animState.targetCamPos.set(...prevRoom.doorExit.pos);
        animState.targetLookAt.set(...prevRoom.doorExit.lookAt);
        animState.targetFov = 50;
        setIsWalkingDoor(true);
      }

      host.removeAttribute('data-room-ready');
      const loadPromise = loadRoomAsset(room.roomUrl);
      const minWalkDelay = isCrossWing
        ? new Promise((r) => window.setTimeout(r, 270))
        : Promise.resolve();

      const [loadedScene] = await Promise.all([loadPromise, minWalkDelay]);
      if (disposed || gen !== animState.mountGeneration) return;

      while (roomContainer.children.length > 0) {
        roomContainer.remove(roomContainer.children[0]);
      }

      if (loadedScene) {
        animState.currentRoomUrl = room.roomUrl;
        roomContainer.add(loadedScene);
        roomContainer.scale.setScalar(1.0);
        animState.roomScale = 1.0;
        renderer.shadowMap.needsUpdate = true;
        // Compile shaders off the critical path: a synchronous first
        // render of ~94 physical materials blocked the main thread for
        // ~15s on software/low-end WebGL. compileAsync uses
        // KHR_parallel_shader_compile where available; rendering is
        // paused (placeholder/previous frame stays) until it resolves.
        if (renderer.compileAsync) {
          animState.compilePending = true;
          renderer.compileAsync(scene, camera)
            .catch(() => {})
            .finally(() => {
              animState.compilePending = false;
              wakeRender(2200);
            });
        }
      }

      if (isCrossWing && room.doorEntry) {
        camera.position.set(...room.doorEntry.pos);
        animState.currentLookAt.set(...room.doorEntry.lookAt);
        camera.lookAt(animState.currentLookAt);
        animState.dragYawCurrent = 0;
        animState.dragPitchCurrent = 0;
      }

      animState.targetSkyColor.setHex(room.skyColor);
      animState.targetCamPos.set(...room.camera.pos);
      animState.targetLookAt.set(...room.camera.lookAt);
      animState.targetFov = room.camera.fov || 42;

      setIsWalkingDoor(false);
      wakeRender(2200);
      host.setAttribute('data-room-ready', roomId);
    };

    threeStateRef.current.switchRoom = (nextId, prevId) => {
      mountFullRoom(nextId, prevId);
    };
    threeStateRef.current.prefetchRoom = (roomId) => {
      const room = SHOWROOM_BY_ID[roomId];
      if (room) loadRoomAsset(room.roomUrl);
    };

    threeStateRef.current.focusCompartment = (comp) => {
      if (!comp?.focusCamera) return;
      animState.targetCamPos.set(...comp.focusCamera.pos);
      animState.targetLookAt.set(...comp.focusCamera.lookAt);
      animState.targetFov = comp.focusCamera.fov || 34;
      animState.dragYawTarget = 0;
      animState.dragPitchTarget = 0;
      wakeRender(1800);
    };

    threeStateRef.current.resetToRoomOverview = () => {
      const room = SHOWROOM_BY_ID[activeCatRef.current];
      if (!room) return;
      animState.targetCamPos.set(...room.camera.pos);
      animState.targetLookAt.set(...room.camera.lookAt);
      animState.targetFov = room.camera.fov || 42;
      animState.dragYawTarget = 0;
      animState.dragPitchTarget = 0;
      wakeRender(1600);
    };

    threeStateRef.current.resetOrbit = () => {
      animState.dragYawTarget = 0;
      animState.dragPitchTarget = 0;
      wakeRender(1500);
    };

    mountFullRoom(initialRoom.id);
    // No idle prefetch of the other rooms: it downloaded ~12 MB and
    // GLB-parsed every room on the main thread after first paint,
    // keeping /coshop busy for tens of seconds (Sprint 3: 41.1s) and
    // burning bandwidth for rooms most visitors never open. Rooms now
    // prefetch only on hover/focus intent (see category buttons) and
    // otherwise load on selection, exactly as before.

    // Raycaster + Unlimited 360° Horizontal Drag Orbit
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pointerState = { down: false, startX: 0, startY: 0, lastX: 0, lastY: 0, dragged: false };

    const updatePointer = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickSceneTarget = () => {
      const room = SHOWROOM_BY_ID[activeCatRef.current];
      if (!room || roomContainer.children.length === 0) return null;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(roomContainer.children, true);
      for (const hit of hits) {
        const name = hit.object?.name || '';
        if (/DoorFrame_/i.test(name)) {
          return { isDoorPortal: true };
        }
        if (STRUCTURAL_SHELL_RE.test(name)) {
          continue;
        }
        const comp = resolveHitCompartment(name, room);
        if (comp) return { comp };
      }
      return null;
    };

    const onPointerDown = (e) => {
      pointerState.down = true;
      pointerState.startX = e.clientX;
      pointerState.startY = e.clientY;
      pointerState.lastX = e.clientX;
      pointerState.lastY = e.clientY;
      pointerState.dragged = false;
      setIsDraggingScene(true);
      wakeRender(1600);
    };

    const onPointerMove = (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      animState.pointerTiltX = nx * 0.14;
      animState.pointerTiltY = ny * 0.08;
      wakeRender(1200);

      if (pointerState.down) {
        const dx = e.clientX - pointerState.lastX;
        const dy = e.clientY - pointerState.lastY;
        pointerState.lastX = e.clientX;
        pointerState.lastY = e.clientY;
        if (Math.abs(e.clientX - pointerState.startX) > 6 || Math.abs(e.clientY - pointerState.startY) > 6) {
          pointerState.dragged = true;
        }
        // Full unrestricted 360° horizontal spin + safe vertical head tilt!
        animState.dragYawTarget -= dx * 0.0062;
        animState.dragPitchTarget = THREE.MathUtils.clamp(
          animState.dragPitchTarget + dy * 0.0036,
          -0.42,
          0.62
        );
        return;
      }

      const nowMs = performance.now();
      if (nowMs - animState.lastHoverMs < 42) return;
      animState.lastHoverMs = nowMs;

      updatePointer(e);
      const hit = pickSceneTarget();
      const nextComp = hit?.comp || null;
      const nextId = hit?.isDoorPortal ? '__door__' : nextComp?.id || null;
      if (nextId !== animState.lastHoveredId) {
        animState.lastHoveredId = nextId;
        setHoveredComp(
          hit?.isDoorPortal
            ? { id: '__door__', label: 'Walk through doorway to next room' }
            : nextComp
        );
        renderer.domElement.style.cursor = nextId ? 'pointer' : 'grab';
      }
    };

    const onPointerUp = (e) => {
      if (!pointerState.down) return;
      pointerState.down = false;
      setIsDraggingScene(false);
      if (!pointerState.dragged) {
        updatePointer(e);
        const hit = pickSceneTarget();
        if (hit?.isDoorPortal) {
          stepCategoryRef.current?.(1);
        } else if (hit?.comp) {
          setFocusedCompId(hit.comp.id);
          threeStateRef.current.focusCompartment?.(hit.comp);
        }
      }
    };

    const onPointerLeave = () => {
      pointerState.down = false;
      setIsDraggingScene(false);
      animState.lastHoveredId = null;
      setHoveredComp(null);
    };

    const domElem = renderer.domElement;
    domElem.addEventListener('pointerdown', onPointerDown);
    domElem.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domElem.addEventListener('pointerleave', onPointerLeave);

    const handleResize = () => {
      if (!host || disposed) return;
      const w = Math.max(host.clientWidth, 320);
      const h = Math.max(host.clientHeight, 380);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      wakeRender(1200);
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(host);

    const clock = new THREE.Clock();
    const orbitVec = new THREE.Vector3();
    const desiredCamVec = new THREE.Vector3();

    let hostVisible = true;
    const visObs = new IntersectionObserver(
      (entries) => { hostVisible = entries[0]?.isIntersecting !== false; if (hostVisible) wakeRender(900); },
      { threshold: 0.02 }
    );
    visObs.observe(host);

    const renderLoop = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(renderLoop);
      if (!hostVisible || document.hidden || animState.compilePending) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      const now = performance.now();

      scene.background.lerp(animState.targetSkyColor, 1 - Math.exp(-6.5 * dt));
      apronMat.color.copy(scene.background).multiplyScalar(0.95);

      animState.dragYawCurrent = damp(animState.dragYawCurrent, animState.dragYawTarget, 9.5, dt);
      animState.dragPitchCurrent = damp(animState.dragPitchCurrent, animState.dragPitchTarget, 9.5, dt);
      animState.currentLookAt.lerp(animState.targetLookAt, 1 - Math.exp(-6.8 * dt));

      orbitVec.copy(animState.targetCamPos).sub(animState.targetLookAt);
      const totalYaw = animState.dragYawCurrent - animState.pointerTiltX * 0.14;
      orbitVec.applyAxisAngle(THREE.Object3D.DEFAULT_UP, totalYaw);
      desiredCamVec.copy(animState.currentLookAt).add(orbitVec);
      desiredCamVec.y = THREE.MathUtils.clamp(
        desiredCamVec.y + animState.dragPitchCurrent - animState.pointerTiltY * 0.12,
        0.35,
        2.58
      );

      // Keep 360° horizontal spin strictly inside the room's inner walls so camera never clips outside!
      const curRoom = SHOWROOM_BY_ID[activeCatRef.current];
      const rb = curRoom?.bounds || { minX: -2.65, maxX: 2.65, minZ: -2.15, maxZ: 2.48 };
      const ax = THREE.MathUtils.clamp(animState.currentLookAt.x, rb.minX + 0.15, rb.maxX - 0.15);
      const az = THREE.MathUtils.clamp(animState.currentLookAt.z, rb.minZ + 0.15, rb.maxZ - 0.15);
      const dxRay = desiredCamVec.x - ax;
      const dzRay = desiredCamVec.z - az;
      let rayScale = 1.0;
      if (dxRay > 1e-4 && desiredCamVec.x > rb.maxX) rayScale = Math.min(rayScale, (rb.maxX - ax) / dxRay);
      if (dxRay < -1e-4 && desiredCamVec.x < rb.minX) rayScale = Math.min(rayScale, (rb.minX - ax) / dxRay);
      if (dzRay > 1e-4 && desiredCamVec.z > rb.maxZ) rayScale = Math.min(rayScale, (rb.maxZ - az) / dzRay);
      if (dzRay < -1e-4 && desiredCamVec.z < rb.minZ) rayScale = Math.min(rayScale, (rb.minZ - az) / dzRay);
      if (rayScale < 1.0) {
        desiredCamVec.x = ax + dxRay * Math.max(0.18, rayScale);
        desiredCamVec.z = az + dzRay * Math.max(0.18, rayScale);
      }

      camera.position.lerp(desiredCamVec, 1 - Math.exp(-7.5 * dt));
      if (Math.abs(camera.fov - animState.targetFov) > 0.04) {
        camera.fov = damp(camera.fov, animState.targetFov, 7.2, dt);
        camera.updateProjectionMatrix();
      }
      camera.lookAt(animState.currentLookAt);

      const isSettled =
        now > animState.activeUntil &&
        !pointerState.down &&
        camera.position.distanceToSquared(desiredCamVec) < 1e-6 &&
        Math.abs(animState.dragYawCurrent - animState.dragYawTarget) < 1e-4;

      if (!isSettled) {
        renderer.render(scene, camera);
      }
    };
    renderLoop();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      visObs.disconnect();
      domElem.removeEventListener('pointerdown', onPointerDown);
      domElem.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domElem.removeEventListener('pointerleave', onPointerLeave);
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (domElem.parentNode === host) {
        host.removeChild(domElem);
      }
    };
  }, []);

  const handleStripWheel = useCallback(
    (e) => {
      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);
      const axisDelta = absX >= absY ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (Math.abs(axisDelta) < 2) return;
      e.preventDefault();
      const now = performance.now();
      if (now < wheelCooldownRef.current) return;
      wheelAccumRef.current += axisDelta;
      if (Math.abs(wheelAccumRef.current) >= 48) {
        const dir = wheelAccumRef.current > 0 ? 1 : -1;
        wheelAccumRef.current = 0;
        wheelCooldownRef.current = now + 260;
        stepCategory(dir);
      }
    },
    [stepCategory]
  );

  const handleStripPointerDown = (e) => {
    if (!stripTrackRef.current) return;
    scrollerDragRef.current = {
      active: true,
      startX: e.clientX,
      scrollLeft: stripTrackRef.current.scrollLeft,
      moved: false
    };
  };

  const handleStripPointerMove = (e) => {
    if (!scrollerDragRef.current.active || !stripTrackRef.current) return;
    const dx = e.clientX - scrollerDragRef.current.startX;
    if (Math.abs(dx) > 5) scrollerDragRef.current.moved = true;
    stripTrackRef.current.scrollLeft = scrollerDragRef.current.scrollLeft - dx;
  };

  const handleStripPointerUp = () => {
    scrollerDragRef.current.active = false;
  };

  return (
    <section
      className="coshop-showroom-fullbleed"
      data-testid="banner-carousel-section"
      aria-label="CoShop 3D Architectural House"
    >
      {/* Pure Edge-to-Edge 3D Viewport (Zero cluttering titles/badges over 3D photography!) */}
      <div
        className={`coshop-showroom-viewport ${isDraggingScene ? 'is-dragging' : ''}`}
        ref={canvasHostRef}
      >
        {/* Cross-wing Doorway Walkthrough Threshold Fade */}
        <div className={`coshop-doorway-veil ${isWalkingDoor ? 'is-walking' : ''}`} />

        {/* Subtle Top-Right 360° Reset Control & Back-to-Room Pill ONLY when focused on an item */}
        <div className="coshop-showroom-top-controls">
          {focusedCompId && (
            <button
              type="button"
              className="coshop-showroom-focus-back-btn"
              onClick={() => {
                setFocusedCompId(null);
                threeStateRef.current.resetToRoomOverview?.();
              }}
            >
              <ArrowLeft size={14} />
              <span>Room View</span>
            </button>
          )}
          <button
            type="button"
            className="coshop-showroom-reset-btn"
            onClick={() => {
              setFocusedCompId(null);
              threeStateRef.current.resetToRoomOverview?.();
            }}
            title="Reset 360° Room Angle"
            aria-label="Reset 360° Room Angle"
          >
            <RotateCcw size={15} />
          </button>
        </div>

        {/* Transient Cursor Hover Badge (appears ONLY while pointing over an interactive 3D item/door) */}
        {hoveredComp && (
          <div className="coshop-showroom-hover-float">
            <Sparkles size={13} />
            <span>
              <strong>{hoveredComp.label}</strong>
              {hoveredComp.id !== '__door__' && ' · Click to focus'}
            </span>
          </div>
        )}
      </div>

      {/* Horizontal Category Switcher Bar Directly Below 3D Studio */}
      <div className="coshop-showroom-scroller-wrap" data-testid="curation-strip-section">
        <div className="coshop-showroom-scroller-bar">
          <button
            type="button"
            className="coshop-showroom-nav-arrow left"
            onClick={() => stepCategory(-1)}
            aria-label="Previous 3D Room"
          >
            <ChevronLeft size={18} />
          </button>

          <div
            ref={stripTrackRef}
            className="coshop-showroom-scroller-track"
            onWheel={handleStripWheel}
            onPointerDown={handleStripPointerDown}
            onPointerMove={handleStripPointerMove}
            onPointerUp={handleStripPointerUp}
            onPointerLeave={handleStripPointerUp}
          >
            {SHOWROOM_CATEGORIES.map((room) => {
              const isActive = room.id === currentRoom.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  data-showroom-cat={room.id}
                  className={`coshop-showroom-word-btn ${isActive ? 'active' : ''}`}
                  style={isActive ? { '--room-accent': room.ambientTint } : undefined}
                  onPointerEnter={() => threeStateRef.current.prefetchRoom?.(room.id)}
                  onFocus={() => threeStateRef.current.prefetchRoom?.(room.id)}
                  onClick={() => {
                    if (scrollerDragRef.current.moved) return;
                    onSelectCategory(room.id);
                  }}
                >
                  {room.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="coshop-showroom-nav-arrow right"
            onClick={() => stepCategory(1)}
            aria-label="Next 3D Room"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {/* Compartmentalized Item Focus Switcher, Direct Affiliate Link & Segregated Suggestions Dock */}
      <div className="coshop-compartment-dock" data-testid="coshop-compartment-dock">
        <div className="coshop-compartment-tabs" role="tablist" aria-label="Room compartments">
          <button
            type="button"
            role="tab"
            aria-selected={!focusedCompId}
            className={`coshop-comp-pill ${!focusedCompId ? 'active' : ''}`}
            onClick={() => {
              setFocusedCompId(null);
              threeStateRef.current.resetToRoomOverview?.();
            }}
          >
            Room Overview
          </button>
          {(currentRoom.compartments || []).map((comp) => {
            const isSel = focusedCompId === comp.id;
            return (
              <button
                key={comp.id}
                type="button"
                role="tab"
                data-compartment-id={comp.id}
                aria-selected={isSel}
                className={`coshop-comp-pill ${isSel ? 'active' : ''}`}
                onClick={() => {
                  setFocusedCompId(comp.id);
                  threeStateRef.current.focusCompartment?.(comp);
                }}
              >
                {comp.label}
              </button>
            );
          })}
        </div>

        {activeCompartment?.product && (
          <div className="coshop-compartment-showcase-grid">
            {/* Hero Item Card with Direct Affiliate Product Link + Specs/Bag */}
            <div className="coshop-hero-affiliate-card" data-testid="coshop-hero-affiliate-card">
              <div className="coshop-hero-affiliate-thumb-wrap">
                <img
                  src={activeCompartment.product.image}
                  alt={activeCompartment.product.title}
                  className="coshop-hero-affiliate-thumb"
                />
              </div>

              <div className="coshop-hero-affiliate-body">
                <div className="coshop-hero-meta-top">
                  <span className="coshop-hero-compartment-tag">{activeCompartment.label}</span>
                  <span className="coshop-hero-brand">{activeCompartment.product.brand}</span>
                </div>

                <h3 className="coshop-hero-product-title">{activeCompartment.product.title}</h3>
                {activeCompartment.product.description && (
                  <p className="coshop-hero-product-desc">{activeCompartment.product.description}</p>
                )}

                <div className="coshop-hero-price-row">
                  <span className="coshop-hero-price">{activeCompartment.product.price}</span>
                  {activeCompartment.product.originalPrice && (
                    <span className="coshop-hero-orig">{activeCompartment.product.originalPrice}</span>
                  )}
                  <span className="coshop-hero-retailer">
                    via {activeCompartment.product.retailerName || 'Amazon India'}
                  </span>
                  <span style={{ fontSize: '11px', color: '#6b7280' }}>indicative — verify at retailer</span>
                </div>

                <div className="coshop-hero-actions">
                  <button
                    type="button"
                    className="coshop-btn-affiliate-buy"
                    data-testid="coshop-affiliate-buy-btn"
                    onClick={() => handleAffiliateBuy(activeCompartment.product)}
                  >
                    <span>Check price on retailer</span>
                    <ExternalLink size={14} />
                  </button>
                  <span className="coshop-affiliate-link-label" style={{ fontSize: '11px', color: '#6b7280', alignSelf: 'center' }}>Merchant link · affiliate program not yet active · checkout on retailer</span>
                  <button
                    type="button"
                    className="coshop-btn-secondary-dock"
                    onClick={() => onViewProduct?.(activeCompartment.product)}
                  >
                    <Eye size={14} />
                    <span>Details</span>
                  </button>
                  <button
                    type="button"
                    className="coshop-btn-secondary-dock"
                    onClick={(e) => onAddToCart?.(activeCompartment.product, e)}
                  >
                    <ShoppingBag size={14} />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Strictly Segregated Suggestions in THIS Compartment */}
            {(activeCompartment.suggestions || []).length > 0 && (
              <div className="coshop-suggestions-panel">
                <div className="coshop-suggestions-header">
                  <span>More in {activeCompartment.label}</span>
                  <span className="coshop-suggestions-count">
                    {activeCompartment.suggestions.length} curated matches
                  </span>
                </div>
                <div className="coshop-suggestions-row">
                  {activeCompartment.suggestions.map((sug) => (
                    <div key={sug.id} className="coshop-suggestion-mini-card">
                      <img
                        src={sug.image}
                        alt={sug.title}
                        className="coshop-suggestion-thumb"
                        loading="lazy"
                      />
                      <div className="coshop-suggestion-info">
                        <span className="coshop-suggestion-brand">{sug.brand}</span>
                        <div className="coshop-suggestion-title">{sug.title}</div>
                        <div className="coshop-suggestion-footer">
                          <span className="coshop-suggestion-price">{sug.price}</span>
                          <div className="coshop-suggestion-btns">
                            <button
                              type="button"
                              className="coshop-sug-pdp-btn"
                              onClick={() => onViewProduct?.(sug)}
                              title="View details"
                            >
                              <Eye size={12} />
                            </button>
                            <button
                              type="button"
                              className="coshop-sug-buy-btn"
                              onClick={() => handleAffiliateBuy(sug)}
                              title="Open official product link"
                            >
                              <span>Buy</span>
                              <ExternalLink size={11} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default CoShopCircularShowroom;
