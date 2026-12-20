import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Pause, Play, RotateCcw, Volume2, VolumeX, ChevronRight } from 'lucide-react';
import { EPISODES, EP_SECONDS, beatAt } from '../originalsSeries.js';

const mat = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
function mesh(geo, c, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; }
function limb(c, len, r = 0.055) { const g = new THREE.Group(); const m = mesh(new THREE.CapsuleGeometry(r, len, 4, 8), c, 0, -len / 2, 0); g.add(m); return g; }

function stickman() {
  const g = new THREE.Group();
  const head = mesh(new THREE.SphereGeometry(0.34, 24, 18), 0xfff6e8, 0, 1.72, 0);
  const eyeL = mesh(new THREE.SphereGeometry(0.045, 10, 8), 0x111111, -0.12, 1.78, 0.3);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.12;
  const cap = mesh(new THREE.ConeGeometry(0.36, 0.34, 20), 0xe50914, 0, 2.06, 0);
  const body = mesh(new THREE.CapsuleGeometry(0.09, 0.72, 4, 10), 0x161616, 0, 1.02, 0);
  const shirt = mesh(new THREE.CapsuleGeometry(0.17, 0.34, 4, 10), 0xffc21c, 0, 1.18, 0);
  const armL = limb(0x161616, 0.62); armL.position.set(-0.16, 1.36, 0);
  const armR = limb(0x161616, 0.62); armR.position.set(0.16, 1.36, 0);
  const legL = limb(0x24408e, 0.66, 0.065); legL.position.set(-0.11, 0.68, 0);
  const legR = limb(0x24408e, 0.66, 0.065); legR.position.set(0.11, 0.68, 0);
  g.add(head, eyeL, eyeR, cap, body, shirt, armL, armR, legL, legR);
  g.userData = { armL, armR, legL, legR, head };
  return g;
}
function animal(kind) {
  const g = new THREE.Group();
  const conf = { cat: [0xf28c28, 0.52], dog: [0x9a6432, 0.62], monkey: [0x8a5a33, 0.66], elephant: [0x9aa7b8, 0.95] }[kind] || [0xf28c28, 0.52];
  const [c, s] = conf;
  const body = mesh(new THREE.SphereGeometry(0.5 * s + 0.18, 22, 16), c, 0, 0.55 * s + 0.22, 0);
  body.scale.set(1.25, 0.85, 0.9);
  const head = mesh(new THREE.SphereGeometry(0.34 * s + 0.12, 22, 16), c, 0.62 * s + 0.18, 0.82 * s + 0.24, 0);
  const muzzle = mesh(new THREE.SphereGeometry(0.16 * s + 0.05, 14, 10), 0xfff1dd, head.position.x + 0.24 * s, head.position.y - 0.08, 0);
  const nose = mesh(new THREE.SphereGeometry(0.05, 10, 8), 0x222222, muzzle.position.x + 0.13, muzzle.position.y + 0.04, 0);
  g.add(body, head, muzzle, nose);
  [-1, 1].forEach((d) => {
    const eye = mesh(new THREE.SphereGeometry(0.045, 10, 8), 0x111111, head.position.x + 0.2 * s, head.position.y + 0.1, d * 0.14);
    g.add(eye);
    if (kind === 'cat' || kind === 'dog') { const ear = mesh(new THREE.ConeGeometry(0.13, 0.28, 10), c, head.position.x - 0.08, head.position.y + 0.34 * s, d * 0.16); ear.rotation.x = d * 0.25; g.add(ear); }
    if (kind === 'monkey' || kind === 'elephant') { const ear = mesh(new THREE.SphereGeometry(kind === 'elephant' ? 0.34 : 0.16, 14, 10), kind === 'elephant' ? 0xb9c6d6 : 0xd9a066, head.position.x - 0.12, head.position.y + 0.05, d * (kind === 'elephant' ? 0.42 : 0.3)); ear.scale.set(0.35, 1, 1); g.add(ear); }
    [-0.34, 0.34].forEach((lx) => g.add(mesh(new THREE.CapsuleGeometry(0.07 * s + 0.02, 0.34 * s, 4, 8), c, lx * s, 0.24 * s, d * 0.22 * s)));
  });
  if (kind === 'elephant') { const trunk = mesh(new THREE.CapsuleGeometry(0.09, 0.55, 4, 10), c, head.position.x + 0.42, head.position.y - 0.34, 0); trunk.rotation.z = 0.5; g.add(trunk); }
  const tail = limb(c, 0.55 * s + 0.2, 0.045); tail.position.set(-0.55 * s - 0.15, 0.72 * s + 0.2, 0); tail.rotation.z = 2.2; g.add(tail);
  g.userData = { tail, head, body };
  return g;
}
function tree(x, z, s = 1, fruit = 0xff8c1a) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.14 * s, 0.22 * s, 1.7 * s, 10), 0x6b4423, 0, 0.85 * s, 0));
  [[0, 2.25, 0, 0.95], [-0.62, 1.85, 0.15, 0.66], [0.62, 1.9, -0.1, 0.7]].forEach(([a, b, c, r]) =>
    g.add(mesh(new THREE.SphereGeometry(r * s, 18, 14), 0x2e8b3a, a * s, b * s, c * s)));
  for (let i = 0; i < 9; i++) g.add(mesh(new THREE.SphereGeometry(0.09 * s, 10, 8), fruit, Math.sin(i * 2.4) * 0.8 * s, (1.75 + (i % 3) * 0.34) * s, Math.cos(i * 2.4) * 0.8 * s));
  g.position.set(x, 0, z); return g;
}
function house(x, z, wall, roof) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.7, 1.25, 1.4), wall, 0, 0.62, 0));
  const r = mesh(new THREE.ConeGeometry(1.45, 0.85, 4), roof, 0, 1.68, 0); r.rotation.y = Math.PI / 4; g.add(r);
  g.add(mesh(new THREE.BoxGeometry(0.42, 0.78, 0.06), 0x5a3a1e, 0, 0.4, 0.72));
  const win = mesh(new THREE.BoxGeometry(0.4, 0.4, 0.05), 0xffe9a3, -0.5, 0.82, 0.72); win.material.emissive = new THREE.Color(0xffc95e); win.material.emissiveIntensity = 0.7; g.add(win);
  g.position.set(x, 0, z); g.rotation.y = x < 0 ? 0.35 : -0.35; return g;
}

function buildScene(ep) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(ep.sky);
  scene.fog = new THREE.Fog(ep.sky, 16, 34);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a5f2f, ep.mood === 'night' ? 0.55 : 1.05));
  const sun = new THREE.DirectionalLight(ep.mood === 'night' ? 0xaFC4ff : 0xfff2d9, ep.mood === 'night' ? 0.8 : 2.1);
  sun.position.set(6, 10, 5); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); scene.add(sun);
  const ground = mesh(new THREE.CircleGeometry(15, 40), ep.ground, 0, 0, 0);
  ground.rotation.x = -Math.PI / 2; ground.castShadow = false; scene.add(ground);
  const path = mesh(new THREE.PlaneGeometry(2.1, 15), 0xd9b978, 0, 0.015, 2.5);
  path.rotation.x = -Math.PI / 2; path.castShadow = false; scene.add(path);
  if (ep.prop === 'river') {
    const river = mesh(new THREE.PlaneGeometry(16, 2.6), 0x2f9fd8, 0, 0.03, -3.4);
    river.rotation.x = -Math.PI / 2; river.material.roughness = 0.2; scene.add(river);
  }
  scene.add(house(-4.6, -3.4, 0xfff3d6, 0xc23b2e), house(4.8, -3.8, 0xd6ecff, 0x7a4a21), house(-5.4, 1.8, 0xffe0e6, 0x8e44ad));
  scene.add(tree(-3.4, -1.2, 1.25), tree(3.7, -0.8, 1.05), tree(5.2, 2.4, 0.9), tree(-5.6, -4.6, 1.4));
  [[-8, -8, 3.2], [0, -10, 4.2], [8, -8, 3.4]].forEach(([x, z, r]) => scene.add(mesh(new THREE.ConeGeometry(r, r * 1.15, 7), ep.mood === 'night' ? 0x24402e : 0x4c8a4f, x, r * 0.55, z)));
  const orb = mesh(new THREE.SphereGeometry(0.75, 20, 14), ep.mood === 'night' ? 0xf4f1de : 0xffd94d, -6.5, 6.8, -9);
  orb.material.emissive = new THREE.Color(ep.mood === 'night' ? 0xcfd8ff : 0xffb703); orb.material.emissiveIntensity = 1.2; scene.add(orb);
  for (let i = 0; i < 6; i++) {
    const cloud = new THREE.Group();
    [0, 0.55, -0.55].forEach((dx, j) => cloud.add(mesh(new THREE.SphereGeometry(0.55 - j * 0.1, 14, 10), ep.mood === 'rain' ? 0x8b98a5 : 0xffffff, dx, 0, 0)));
    cloud.position.set(-8 + i * 3.1, 5.6 + (i % 2), -7 - (i % 3)); cloud.scale.y = 0.55; scene.add(cloud);
  }
  // The Big Stone — hero prop, glowing crack grows with episode
  const stone = new THREE.Group();
  const rock = mesh(new THREE.DodecahedronGeometry(1.35, 1), 0x8d9299, 0, 1.12, 0);
  rock.scale.set(1, 1.18, 0.92); rock.rotation.set(0.2, 0.6, 0.08); stone.add(rock);
  const crackMat = new THREE.MeshStandardMaterial({ color: 0xffd94d, emissive: 0xff9f1c, emissiveIntensity: 2.2 });
  const crackPts = [];
  for (let i = 0; i <= 8; i++) crackPts.push(new THREE.Vector3(Math.sin(i * 1.7) * 0.16, 2.25 - i * 0.24, 1.18 - Math.abs(i - 4) * 0.05));
  const crack = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(crackPts), 32, 0.035 + ep.n * 0.006, 6), crackMat);
  if (ep.n >= 2) stone.add(crack);
  const eye = mesh(new THREE.SphereGeometry(0.13, 14, 10), 0xffffff, -0.42, 1.72, 1.12);
  const pupil = mesh(new THREE.SphereGeometry(0.06, 10, 8), 0x111111, -0.42, 1.72, 1.24);
  if (ep.n <= 7) stone.add(eye, pupil);
  if (ep.prop === 'door') {
    const door = mesh(new THREE.PlaneGeometry(1.15, 2.1), 0xfff3b0, 0, 1.15, 1.26);
    door.material.emissive = new THREE.Color(0xffd94d); door.material.emissiveIntensity = 1.6; stone.add(door);
  }
  stone.position.set(0, 0, -1.7); scene.add(stone);
  const glow = new THREE.PointLight(0xffb703, ep.mood === 'night' ? 18 : 7, 8); glow.position.set(0, 1.6, -0.4); scene.add(glow);
  // paw prints
  if (ep.prop === 'prints') for (let i = 0; i < 10; i++) {
    const p = mesh(new THREE.CircleGeometry(0.13, 12), 0xffe66d, Math.sin(i * 0.9) * 1.7, 0.035, -0.6 + i * 0.42);
    p.rotation.x = -Math.PI / 2; p.material.emissive = new THREE.Color(0xffc21c); p.material.emissiveIntensity = 1.4; scene.add(p);
  }
  // rain / fireflies / sparkles
  const pCount = ep.mood === 'rain' ? 700 : 160;
  const pGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) { pos[i * 3] = (Math.random() - 0.5) * 20; pos[i * 3 + 1] = Math.random() * 9; pos[i * 3 + 2] = (Math.random() - 0.5) * 16; }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: ep.mood === 'rain' ? 0xbfe3ff : 0xffe66d, size: ep.mood === 'rain' ? 0.05 : 0.09, transparent: true, opacity: 0.85 }));
  scene.add(particles);
  const stick = stickman(); const milo = animal('cat'); const guest = animal(ep.guest);
  scene.add(stick, milo, guest);
  return { scene, stick, milo, guest, stone, rock, glow, particles, pupil };
}

const VOICE_LANG = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN', ta: 'ta-IN' };
export default function OriginalsPlayer({ epIndex, lang, onNext, onClose }) {
  const ep = EPISODES[epIndex];
  const mountRef = useRef(null);
  const stateRef = useRef({ t: 0, playing: true, voice: false });
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [voice, setVoice] = useState(false);
  const beat = beatAt(t);
  const ended = t >= EP_SECONDS - 0.05;

  useEffect(() => { stateRef.current.playing = playing; }, [playing]);
  useEffect(() => { stateRef.current.voice = voice; }, [voice]);
  useEffect(() => { // dubbing voice per beat (device voice, honest)
    if (!voice || !playing || ended) return;
    const u = new SpeechSynthesisUtterance(ep.beats[beat][lang]);
    u.lang = VOICE_LANG[lang]; u.rate = 0.98;
    window.speechSynthesis?.cancel(); window.speechSynthesis?.speak(u);
  }, [beat, voice, lang, epIndex]); // eslint-disable-line
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  useEffect(() => {
    stateRef.current.t = 0; setT(0); setPlaying(true);
    const mount = mountRef.current; if (!mount) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);
    const camera = new THREE.PerspectiveCamera(46, 9 / 16, 0.1, 60);
    const W = buildScene(ep);
    const resize = () => { const w = mount.clientWidth, h = mount.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    resize(); const ro = new ResizeObserver(resize); ro.observe(mount);
    let raf; let last = performance.now(); let uiTick = 0;
    const ease = (x) => x * x * (3 - 2 * x);
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const st = stateRef.current;
      if (st.playing && st.t < EP_SECONDS) st.t = Math.min(EP_SECONDS, st.t + dt);
      const time = st.t; const b = beatAt(time); const bp = ease(Math.min(1, (time - b * 10) / 10));
      const run = Math.sin(now / 130);
      // choreography per beat: approach stone, react, circle, celebrate, cliffhanger freeze
      const spots = [[-1.35, 2.4], [-1.05, 0.9], [-0.85, 0.05], [-1.25, 1.0], [-0.72, 0.45]];
      const [sx, sz] = spots[b]; const [px, pz] = spots[Math.max(0, b - 1)];
      W.stick.position.set(px + (sx - px) * bp, Math.abs(Math.sin(now / 160)) * (b === 1 || b === 3 ? 0.16 : 0.05), pz + (sz - pz) * bp);
      W.stick.rotation.y = Math.atan2(0 - W.stick.position.x, -1.7 - W.stick.position.z);
      const swing = b === 4 ? 0.25 : 0.85;
      W.stick.userData.armL.rotation.x = run * swing; W.stick.userData.armR.rotation.x = -run * swing;
      W.stick.userData.legL.rotation.x = -run * swing; W.stick.userData.legR.rotation.x = run * swing;
      if (b === 4) { W.stick.userData.armL.rotation.z = 2.6; W.stick.userData.armR.rotation.z = -2.6; } else { W.stick.userData.armL.rotation.z = 0.18; W.stick.userData.armR.rotation.z = -0.18; }
      W.milo.position.set(W.stick.position.x + 0.78, Math.abs(Math.sin(now / 120)) * 0.12, W.stick.position.z + 0.35);
      W.milo.rotation.y = W.stick.rotation.y - Math.PI / 2 + Math.sin(now / 900) * 0.2;
      W.milo.userData.tail.rotation.x = Math.sin(now / 180) * 0.55;
      W.guest.position.set(1.55 - bp * (b % 2 ? 0.55 : 0.15), Math.abs(Math.sin(now / 200 + 2)) * 0.09, 1.6 - b * 0.28);
      W.guest.rotation.y = -2.2 + Math.sin(now / 1100) * 0.25;
      W.guest.userData.tail.rotation.x = Math.sin(now / 150) * 0.6;
      W.stone.rotation.y = Math.sin(now / 2400) * 0.05;
      W.stone.position.y = ep.n === 4 && b === 4 ? Math.abs(Math.sin(now / 300)) * 0.12 : 0;
      W.rock.scale.y = 1.18 + Math.sin(now / 700) * 0.015; // heartbeat breathing
      W.glow.intensity = (ep.mood === 'night' ? 8 : 3) + Math.sin(now / 420) * 1.6 + (b === 4 ? 5 : 0);
      if (W.pupil) W.pupil.position.x = -0.42 + Math.sin(now / 1300) * 0.05;
      const posAttr = W.particles.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) - dt * (ep.mood === 'rain' ? 7 : 0.35);
        if (y < 0) y = 9;
        posAttr.setY(i, y);
        if (ep.mood !== 'rain') posAttr.setX(i, posAttr.getX(i) + Math.sin(now / 800 + i) * dt * 0.25);
      }
      posAttr.needsUpdate = true;
      const ang = Math.sin(time / EP_SECONDS * Math.PI * 1.15) * 0.42;
      const dist = 12.6 - (time / EP_SECONDS) * 2.4;
      camera.position.set(Math.sin(ang) * dist, 3.4 + Math.sin(time / 9) * 0.35, Math.cos(ang) * dist);
      camera.lookAt(0, 1.05, -0.5);
      renderer.render(W.scene, camera);
      if (now - uiTick > 120) { uiTick = now; setT(time); if (time >= EP_SECONDS) setPlaying(false); }
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); mount.removeChild(renderer.domElement); };
  }, [epIndex]); // eslint-disable-line

  const seek = (v) => { stateRef.current.t = Number(v); setT(Number(v)); };
  return (
    <div className="cws-orig-player">
      <div className="cws-orig-stage" ref={mountRef} data-testid="originals-stage" />
      <div className="cws-orig-top">
        <span>COGETHER ORIGINAL · EP {ep.n}/10</span><b>{ep.title}</b>
      </div>
      <div className="cws-orig-caption" key={`${epIndex}-${beat}-${lang}`}>{ep.beats[beat][lang]}</div>
      {ended && <div className="cws-orig-end"><span>CLIFFHANGER</span><b>{ep.cliff}</b>
        {epIndex < 9
          ? <button className="cws-red" onClick={onNext}>Next episode <ChevronRight size={16} /></button>
          : <button className="cws-red" onClick={onClose}>Season 2 soon — back to Shorts</button>}</div>}
      <div className="cws-orig-controls">
        <button aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (ended) seek(0); setPlaying(!playing); }}>{playing ? <Pause size={19} /> : <Play size={19} />}</button>
        <button aria-label="Restart" onClick={() => { seek(0); setPlaying(true); }}><RotateCcw size={17} /></button>
        <input aria-label="Seek" type="range" min="0" max={EP_SECONDS} step="0.1" value={t} onChange={(e) => seek(e.target.value)} />
        <span>{Math.floor(t)}s</span>
        <button aria-label="Dubbing voice" className={voice ? 'on' : ''} onClick={() => { setVoice(!voice); if (voice) window.speechSynthesis?.cancel(); }}>
          {voice ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
      </div>
    </div>
  );
}
export function EpisodeThumb({ ep }) {
  const sky = `#${ep.sky.toString(16).padStart(6, '0')}`;
  return (
    <svg viewBox="0 0 300 400" className="cws-orig-thumb" role="img" aria-label={`Episode ${ep.n} thumbnail`}>
      <defs><linearGradient id={`g${ep.n}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={sky} /><stop offset="1" stopColor="#12351f" /></linearGradient></defs>
      <rect width="300" height="400" fill={`url(#g${ep.n})`} />
      <circle cx="248" cy="58" r="26" fill={ep.mood === 'night' ? '#f4f1de' : '#ffd94d'} />
      <path d="M0 318 Q80 272 150 306 T300 300 V400 H0Z" fill="#2e7d3a" />
      <polygon points="150,96 214,196 196,308 104,308 86,196" fill="#8d9299" stroke="#5f666d" strokeWidth="5" />
      <path d="M150 118 L138 176 L162 226 L146 292" stroke="#ffd94d" strokeWidth="6" fill="none" strokeLinecap="round" />
      <circle cx="126" cy="176" r="13" fill="#fff" /><circle cx="126" cy="176" r="6" fill="#111" />
      <g stroke="#111" strokeWidth="9" strokeLinecap="round">
        <line x1="62" y1="286" x2="62" y2="338" /><line x1="62" y1="300" x2="34" y2="322" />
        <line x1="62" y1="300" x2="92" y2="282" /><line x1="62" y1="338" x2="40" y2="376" /><line x1="62" y1="338" x2="86" y2="374" /></g>
      <circle cx="62" cy="262" r="24" fill="#fff6e8" stroke="#111" strokeWidth="5" />
      <path d="M38 252 Q62 224 88 252Z" fill="#e50914" />
      <g fill="#f28c28"><ellipse cx="238" cy="344" rx="34" ry="22" /><circle cx="272" cy="326" r="19" />
        <polygon points="260,312 266,292 276,310" /><polygon points="278,310 290,294 292,316" /></g>
      <circle cx="278" cy="324" r="3.5" fill="#111" />
      <text x="18" y="44" fontSize="30" fontWeight="900" fill="#fff" stroke="#000" strokeWidth="1">EP {ep.n}</text>
    </svg>
  );
}
