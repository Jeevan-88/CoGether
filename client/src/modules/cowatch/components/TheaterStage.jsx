import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Armchair, Cookie, DoorOpen, Footprints, Glasses, Popcorn, Shirt, Sparkles } from 'lucide-react';
import TheaterGroupFaces from './TheaterFaces.jsx';
import { THEATER_MAX_PEOPLE, contiguousSeatBlock, ledFaceMode, sanitizeAvatarUrl } from './theaterFaces.js';

const SNACKS=[['popcorn','Popcorn',149],['samosa','Samosa (2 pc)',79],['kachori','Kachori (2 pc)',69],['coke','Coke',99],['cookie','Cookie',59]];
const WEARABLES=[['glasses','3D Glasses',99],['hoodie','CoWatch Hoodie',799],['cap','CoWatch Cap',399]];
const SHOP=[...SNACKS,...WEARABLES];
const ENHANCE={off:'none',vivid:'saturate(1.35) contrast(1.12) brightness(1.04)',cinema:'contrast(1.18) saturate(1.08) brightness(.97) sepia(.12)',bright:'brightness(1.18) contrast(1.05) saturate(1.12)',sharp:'contrast(1.28) saturate(1.18) brightness(1.02)'};
const skinHex=(id='')=>id.includes('deep')?0x6b4423:id.includes('tan')||id.includes('medium')?0xb07a4f:id.includes('warm')?0xd9a066:0xf1c9a5;
const clothHex=(id='')=>id.includes('crimson')||id.includes('red')?0xb91c1c:id.includes('blue')?0x2563eb:id.includes('green')?0x16a34a:id.includes('yellow')?0xeab308:id.includes('pink')?0xec4899:id.includes('purple')?0x7c3aed:0x334155;

// True 3D walkable theater (Three.js), matching the reference graphic:
// red recliner rows on raked tiers, star ceiling, warm cove lighting,
// wall sconces, curtains and a big glowing screen. You enter through
// the back door, roam with WASD + drag-look (touch joystick + drag),
// hover any seat and click to sit in it. The real movie player is
// perspective-projected onto the 3D screen every frame (homography),
// so it stays glued to the screen while you walk and sit.
const ROWS = 7;
const SEAT_X = [-8.75, -7, -5.25, -3.5, -1.75, 0, 1.75, 3.5, 5.25, 7, 8.75];
const rowZ = (r) => -4.6 + r * 2.2;
const rowY = (r) => r * 0.8; // stepped rows: each row sits high enough to see over the seat ahead
const tierOfRow = (r) => (r <= 1 ? 'front' : r <= 4 ? 'middle' : 'back');
const PRESET_ROW = { front: 1, middle: 3, back: 5 };
const SCREEN = { w: 22.8, h: 10.6, cy: 5.55, z: -13.82, curve: 2.6 }; // true IMAX: floor-to-ceiling, edges wrap 2.6 toward the seats, screen covers the room
// Screen formats like a real IMAX auditorium: 70mm is tall (1.43:1),
// flat 1.85:1, scope 2.39:1 wide. The film itself stays 16:9 inside
// the masking - never stretched.
const ASPECTS = { imax70: { label: 'IMAX 70mm', ratio: 1.43 }, scope: { label: 'Scope 2.39:1', ratio: 2.39 }, screenx: { label: 'ScreenX 270°', ratio: 2.39 }, flat: { label: 'Flat 1.85:1', ratio: 1.85 } };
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

export default function TheaterStage({ seat = 'middle', lightsDim = true, onSeatPick, title = 'Now Showing', socket = null, selfName = 'Guest', avatarConfig = null, participants = null, children }) {
  const mountRef = useRef(null);
  const playerWrapRef = useRef(null);
  const apiRef = useRef(null);
  const [mode, setMode] = useState('walk'); // walk | sitting | seated
  const [seatLabel, setSeatLabel] = useState('');
  const [hoverLabel, setHoverLabel] = useState('');
  const [failed, setFailed] = useState(false);
  const [phase, setPhase] = useState('lobby'); // lobby (outside spawn) -> tunnel -> hall, from player position
  const [counterOpen, setCounterOpen] = useState(false);
  const [nearCounter, setNearCounter] = useState(false);
  const [controlsOn, setControlsOn] = useState(true);
  const controlsTimer = useRef(null);
  const wakeControls = () => {
    setControlsOn(true); clearTimeout(controlsTimer.current);
    controlsTimer.current = setTimeout(() => setControlsOn(false), 3500);
  };
  useEffect(() => { wakeControls(); return () => clearTimeout(controlsTimer.current); }, []);
  const [tray, setTray] = useState({});
  const [enhance, setEnhance] = useState(() => localStorage.getItem('cw-enhance') || 'vivid');
  const [peerCount, setPeerCount] = useState(0);
  const [theaterFull, setTheaterFull] = useState(false); // 10 people limit reached
  const [insideCount, setInsideCount] = useState(1);
  const insideCountRef = useRef(1);
  const [groupSeats, setGroupSeats] = useState([]); // sit-together block (mine or suggested)
  const [aspect, setAspect] = useState('imax70');
  const [panelOpen, setPanelOpen] = useState(true);
  // Theater is a landscape experience: on a portrait phone prompt to
  // rotate, and the button (a user gesture) tries fullscreen +
  // landscape orientation lock. Dismissable — portrait stays usable
  // with the compact panel/bar layout.
  const [portraitPhone, setPortraitPhone] = useState(false);
  const [rotateDismissed, setRotateDismissed] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(orientation: portrait) and (pointer: coarse)');
    const sync = () => setPortraitPhone(mq.matches);
    sync(); mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);
  const goLandscape = async () => {
    try {
      const el = document.querySelector('.cw2-fullscreen') || document.documentElement;
      if (!document.fullscreenElement) await el.requestFullscreen?.();
      await window.screen?.orientation?.lock?.('landscape');
    } catch { /* iOS Safari: no orientation lock — prompt text still guides */ }
    setRotateDismissed(true);
  };
  // Seat selection is manual + hideable: it auto-hides once seated so
  // the film fills the display, and the pill reopens it any time.
  useEffect(() => { if (mode === 'seated') setPanelOpen(false); }, [mode]);
  const [selected, setSelected] = useState(-1); // seat-map selection (preview before reserve)
  const [started, setStarted] = useState(false); // movie starts only after sitting; CoWatch slate till then
  const [occupiedList, setOccupiedList] = useState([]);
  const [ambience, setAmbience] = useState(true);
  const [reclined, setReclined] = useState(false);
  const [seatQuery, setSeatQuery] = useState('');
  const ambienceRef = useRef(null);
  const reclineRef = useRef(0);
  // Dolby-style hall ambience: generated warm room tone + deep sub
  // rumble, panned slowly around the ears. Starts on a user tap.
  const startAmbience = () => {
    if (ambienceRef.current || !ambience) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const len = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { const white = Math.random() * 2 - 1; last = (last + 0.02 * white) / 1.02; data[i] = last * 3.2; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
      const panner = ctx.createStereoPanner();
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.55;
      lfo.connect(lfoGain).connect(panner.pan);
      const gain = ctx.createGain(); gain.gain.value = 0;
      gain.gain.linearRampToValueAtTime(0.016, ctx.currentTime + 2.5);
      const sub = ctx.createOscillator(); sub.frequency.value = 38;
      const subGain = ctx.createGain(); subGain.gain.value = 0.0035;
      src.connect(filter).connect(panner).connect(gain).connect(ctx.destination);
      sub.connect(subGain).connect(ctx.destination);
      src.start(); lfo.start(); sub.start();
      ambienceRef.current = { ctx, gain, subGain };
    } catch { /* ambience is a bonus, never a blocker */ }
  };
  const stopAmbience = () => {
    const a = ambienceRef.current; if (!a) return;
    a.gain.gain.linearRampToValueAtTime(0, a.ctx.currentTime + 0.6);
    a.subGain.gain.linearRampToValueAtTime(0, a.ctx.currentTime + 0.6);
    setTimeout(() => a.ctx.close().catch(() => {}), 800);
    ambienceRef.current = null;
  };
  useEffect(() => () => stopAmbience(), []);
  const aspectRef = useRef(1.43); aspectRef.current = ASPECTS[aspect].ratio;
  const reclinedRef = useRef(false); reclinedRef.current = reclined;
  const startedRef = useRef(false);
  const beginMovie = () => {
    if (startedRef.current) return;
    startedRef.current = true; setStarted(true);
    // Player mounts now (live iframe autoplays); movie player starts on this signal.
    setTimeout(() => window.dispatchEvent(new CustomEvent('cogether:theater-start')), 900);
    setTimeout(() => window.dispatchEvent(new CustomEvent('cogether:theater-start')), 2600);
  };
  const phaseRef = useRef('lobby'); phaseRef.current = phase;
  const trayRef = useRef({}); trayRef.current = tray;
  const socketRef = useRef(socket); socketRef.current = socket;
  const selfRef = useRef({ selfName, avatarConfig }); selfRef.current = { selfName, avatarConfig };
  const participantsRef = useRef(participants); participantsRef.current = participants;
  const selfCameraOn = Boolean(participants?.self?.cameraOn);
  useEffect(() => { apiRef.current?.emitPresence?.(); }, [selfCameraOn]);
  const seatPropRef = useRef(seat);
  const lightsRef = useRef(lightsDim);
  lightsRef.current = lightsDim || started; // session lighting: hall dims itself when the film starts
  const onSeatPickRef = useRef(onSeatPick);
  onSeatPickRef.current = onSeatPick;

  // Seat preset buttons (Front/Middle/Back in the top bar) sit you in
  // the centre seat of that tier. Picking a seat by hand updates the
  // tier without re-sitting (guarded inside the scene api).
  useEffect(() => { apiRef.current?.emitPresence?.(); }, [tray]);
  // Bind theater presence whenever the signaling socket appears /
  // reconnects, then ask everyone already inside to re-announce so
  // both characters show each other after an invite join.
  useEffect(() => {
    if (!socket) return undefined;
    const bind = () => {
      const presence = apiRef.current?.presence;
      if (!presence) return;
      socket.off?.('theater-presence', presence.onPresence);
      socket.on?.('theater-presence', presence.onPresence);
      socket.off?.('theater-presence-request', presence.onPresenceRequest);
      socket.on?.('theater-presence-request', presence.onPresenceRequest);
      socket.off?.('theater-presence-leave', presence.onPresenceLeave);
      socket.on?.('theater-presence-leave', presence.onPresenceLeave);
      socket.off?.('theater-full', presence.onTheaterFull);
      socket.on?.('theater-full', presence.onTheaterFull);
      socket.off?.('theater-admitted', presence.onTheaterAdmitted);
      socket.on?.('theater-admitted', presence.onTheaterAdmitted);
      socket.emit?.('theater-presence-request');
      presence.emitPresence();
    };
    bind();
    const retry = setTimeout(bind, 1200); // scene api may mount after socket
    socket.on?.('connect', bind);
    const timer = setInterval(() => apiRef.current?.presence?.emitPresence(), 8000);
    return () => {
      clearTimeout(retry); clearInterval(timer);
      socket.off?.('connect', bind);
      const presence = apiRef.current?.presence;
      if (presence) {
        socket.off?.('theater-presence', presence.onPresence);
        socket.off?.('theater-presence-request', presence.onPresenceRequest);
        socket.off?.('theater-presence-leave', presence.onPresenceLeave);
        socket.off?.('theater-full', presence.onTheaterFull);
        socket.off?.('theater-admitted', presence.onTheaterAdmitted);
      }
      socket.emit?.('theater-presence', { seatIndex: -1, leaving: true, name: selfRef.current.selfName });
    };
  }, [socket]);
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
    const lowEnd = Math.min(window.innerWidth, window.innerHeight) < 700 || (navigator.hardwareConcurrency || 8) <= 4;
      try {
      renderer = new THREE.WebGLRenderer({ antialias: !lowEnd, powerPreference: 'high-performance' });
    } catch { setFailed(true); return undefined; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowEnd ? 1 : 2));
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
    scene.background = new THREE.Color(0x020203);
    scene.fog = new THREE.Fog(0x020203, 26, 52);
    const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 90);
    camera.rotation.order = 'YXZ';

    // ---------- textures / materials ----------
    const carpetTex = canvasTexture((g, w, h) => {
      g.fillStyle = '#0d0a14'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = ['#171126', '#1c0e20', '#121830', '#260f20'][i % 4];
        g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
      }
      g.strokeStyle = 'rgba(150,90,60,.35)'; g.lineWidth = 2;
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo((w / 4) * i, 0); g.lineTo((w / 4) * i, h); g.stroke(); }
    }, 512, 512, [8, 8]);
    const wallTex = canvasTexture((g, w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#1a1620'); grad.addColorStop(0.7, '#100d16'); grad.addColorStop(1, '#08060c');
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
      carpet: new THREE.MeshStandardMaterial({ map: carpetTex, color: 0x9a8a76, roughness: 0.96 }),
      tier: new THREE.MeshStandardMaterial({ color: 0x100c16, roughness: 0.94 }),
      wall: new THREE.MeshStandardMaterial({ map: wallTex, color: 0x77644e, roughness: 0.9 }),
      darkWall: new THREE.MeshStandardMaterial({ color: 0x0a080e, roughness: 0.95 }),
      ceiling: new THREE.MeshStandardMaterial({ color: 0x05050a, roughness: 1 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xc9a15c, roughness: 0.35, metalness: 0.75 }),
      black: new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.85 }),
      curtain: new THREE.MeshStandardMaterial({ color: 0x0a0d20, roughness: 0.95 }),
      seatRed: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }),
      seatDark: new THREE.MeshStandardMaterial({ color: 0x3d1116, roughness: 0.9 }),
      screenFrame: new THREE.MeshStandardMaterial({ color: 0x8f8570, roughness: 0.5, emissive: 0x2a2416, emissiveIntensity: 0.18 }),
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
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(25.6, 29), mat.carpet);
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 0); floor.receiveShadow = true; scene.add(floor);
    // raked tiers under seat rows
    for (let r = 0; r < ROWS; r++) {
      const tier = box(22.6, Math.max(0.12, rowY(r)), 2.2, mat.tier, 0, rowY(r) / 2, rowZ(r));
      tier.receiveShadow = true;
      const carpetTop = new THREE.Mesh(new THREE.PlaneGeometry(22.6, 2.2), mat.carpet);
      carpetTop.rotation.x = -Math.PI / 2; carpetTop.position.set(0, rowY(r) + 0.006, rowZ(r));
      carpetTop.receiveShadow = true; scene.add(carpetTop);
      // aisle step lights on tier edge
      for (const ax of [-4.38, 4.38]) box(0.9, 0.045, 0.06, mat.stepLight, ax, rowY(r) + 0.03, rowZ(r) - 1.08);
    }
    // walls + ceiling
    const wallL = box(0.4, 11, 29, mat.wall, -12.8, 5.5, 0);
    const wallR = box(0.4, 11, 29, mat.wall, 12.8, 5.5, 0);
    box(26, 11, 0.4, mat.darkWall, 0, 5.5, -14.2);
    // Hall back wall with a real tunnel gap on the left (x -10.4..-7.2):
    // Screen 1 lobby is OUTSIDE the theater, you spawn there and walk
    // through the tunnel into the hall. No overlay lobby card.
    const LOBBY_Y = rowY(6);
    box(2.4, 11, 0.4, mat.wall, -11.6, 5.5, 14.2);
    box(20, 11, 0.4, mat.wall, 2.8, 5.5, 14.2);
    box(3.2, 11 - (LOBBY_Y + 3.5), 0.4, mat.wall, -8.8, (11 + LOBBY_Y + 3.5) / 2, 14.2);
    box(26, 0.4, 29, mat.ceiling, 0, 10.95, 0);
    // back walkway platform behind the last row, level with the lobby
    box(25.6, LOBBY_Y, 4.6, mat.tier, 0, LOBBY_Y / 2, 11.95);
    const walkCarpet = new THREE.Mesh(new THREE.PlaneGeometry(25.6, 4.6), mat.carpet);
    walkCarpet.rotation.x = -Math.PI / 2; walkCarpet.position.set(0, LOBBY_Y + 0.006, 11.95); scene.add(walkCarpet);
    // ---- foyer (outside spawn): floor, walls, ceiling ----
    box(25.6, LOBBY_Y, 8.8, mat.tier, 0, LOBBY_Y / 2, 22.4);
    const foyerCarpet = new THREE.Mesh(new THREE.PlaneGeometry(25.6, 8.8), mat.carpet);
    foyerCarpet.rotation.x = -Math.PI / 2; foyerCarpet.position.set(0, LOBBY_Y + 0.006, 22.4); scene.add(foyerCarpet);
    box(0.4, 11, 8.8, mat.wall, -12.8, 5.5, 22.4);
    box(0.4, 11, 8.8, mat.wall, 12.8, 5.5, 22.4);
    box(26, 11, 0.4, mat.wall, 0, 5.5, 26.8);
    box(26, 0.4, 8.8, mat.ceiling, 0, 10.95, 22.4);
    // foyer front wall (z=18) with the tunnel mouth gap on the left
    box(2.4, 11, 0.4, mat.wall, -11.6, 5.5, 18);
    box(20, 11, 0.4, mat.wall, 2.8, 5.5, 18);
    box(3.2, 11 - (LOBBY_Y + 3.5), 0.4, mat.wall, -8.8, (11 + LOBBY_Y + 3.5) / 2, 18);
    // ---- tunnel: enclosed corridor foyer -> hall ----
    const tunnelWall = new THREE.MeshStandardMaterial({ color: 0x140f0a, roughness: 0.82 }); // dark premium tunnel, gold ribs
    box(0.35, 3.5, 5.6, tunnelWall, -10.38, LOBBY_Y + 1.75, 15.4);
    box(0.35, 3.5, 5.6, tunnelWall, -7.22, LOBBY_Y + 1.75, 15.4);
    box(3.5, 0.3, 5.6, mat.ceiling, -8.8, LOBBY_Y + 3.65, 15.4);
    box(3.2, LOBBY_Y, 5.6, mat.tier, -8.8, LOBBY_Y / 2, 15.4);
    const tunnelCarpet = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.6), mat.carpet);
    tunnelCarpet.rotation.x = -Math.PI / 2; tunnelCarpet.position.set(-8.8, LOBBY_Y + 0.006, 15.4); scene.add(tunnelCarpet);
    // tunnel arch ribs + floor guide lights, like a PVR entry passage
    for (let i = 0; i < 5; i++) {
      const z = 13.1 + i * 1.15;
      box(0.14, 3.5, 0.14, mat.gold, -10.18, LOBBY_Y + 1.75, z);
      box(0.14, 3.5, 0.14, mat.gold, -7.42, LOBBY_Y + 1.75, z);
      box(2.9, 0.14, 0.14, mat.gold, -8.8, LOBBY_Y + 3.42, z);
      box(0.07, 0.05, 0.9, mat.stepLight, -10.05, LOBBY_Y + 0.04, z);
      box(0.07, 0.05, 0.9, mat.stepLight, -7.55, LOBBY_Y + 0.04, z);
    }
    // dark-golden foyer: gold wall lines, warm ceiling strips in tunnel
    for (const sx of [-12.55, 12.55]) {
      box(0.1, 0.08, 8.4, mat.gold, sx, LOBBY_Y + 3.4, 22.4);
      box(0.1, 0.08, 8.4, mat.gold, sx, LOBBY_Y + 0.7, 22.4);
    }
    for (let i = 0; i < 5; i++) box(1.7, 0.05, 0.12, mat.cove, -8.8, LOBBY_Y + 3.48, 13.1 + i * 1.15);
    // ScreenX 270: side-wall screens that glow only in that format
    const screenxMat = new THREE.MeshBasicMaterial({ color: 0x2a3550, transparent: true, opacity: 0 });
    for (const sx of [-12.55, 12.55]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(13, 6.4), screenxMat);
      side.position.set(sx, 5.4, -7.6); side.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
      scene.add(side);
    }
    wallL.receiveShadow = wallR.receiveShadow = true;
    // gold wall trim + columns
    for (const sx of [-12.55, 12.55]) {
      box(0.12, 0.09, 28, mat.gold, sx, 8.2, 0);
      box(0.12, 0.09, 28, mat.gold, sx, 1.1, 0);
      for (let i = 0; i < 5; i++) box(0.34, 10.8, 0.6, mat.darkWall, sx * 0.995, 5.4, -10 + i * 5.2);
    }
    // star ceiling
    const starCount = lowEnd ? 450 : 1100;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 23.5;
      starPos[i * 3 + 1] = 10.72;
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
    coveRect(21.6, 23, 10.5, 0.6);
    coveRect(18.2, 18.4, 10.66, 0.6);
    coveRect(21.6, 6.4, 10.5, 22.4); // foyer cove
    // IMAX blue accent strips down both side walls
    const imaxStrip = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (const sx of [-12.52, 12.52]) {
      coveStrips.push(box(0.08, 0.07, 26, imaxStrip, sx, 7.4, 0));
      coveStrips.push(box(0.08, 0.07, 26, imaxStrip, sx, 2.2, 0));
    }
    // wall sconces
    const sconces = [];
    for (const sx of [-12.5, 12.5]) for (let i = 0; i < 4; i++) {
      const z = -8.5 + i * 5.6;
      box(0.08, 0.7, 0.16, mat.gold, sx, 5.6, z);
      sconces.push(box(0.12, 0.34, 0.18, mat.sconce, sx * 0.992, 5.6, z));
    }
    // ---------- screen + stage + curtains ----------
    box(22.4, 0.55, 3.4, mat.black, 0, 0.27, -12.2).receiveShadow = true; // stage
    // true IMAX: huge curved screen wrapping toward the audience
    const curveGeo = (w, h) => {
      const geo = new THREE.PlaneGeometry(w, h, 96, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        pos.setZ(i, SCREEN.curve * (x / (SCREEN.w / 2)) ** 2);
      }
      geo.computeVertexNormals(); return geo;
    };
    const screenFrameMesh = new THREE.Mesh(curveGeo(SCREEN.w + 0.6, SCREEN.h + 0.6), mat.screenFrame);
    screenFrameMesh.position.set(0, SCREEN.cy, SCREEN.z - 0.14); scene.add(screenFrameMesh);
    const screenMesh = new THREE.Mesh(curveGeo(SCREEN.w, SCREEN.h), mat.screenGlow);
    screenMesh.position.set(0, SCREEN.cy, SCREEN.z - 0.02); scene.add(screenMesh);
    const imaxTex = canvasTexture((g, w, h) => {
      g.fillStyle = '#05070d'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#7dd3fc'; g.textAlign = 'center'; g.font = '900 74px Arial';
      g.fillText('IMAX', w / 2, h / 2 + 26);
    }, 512, 128);
    // Screen now runs floor-to-ceiling, so the IMAX sign sits on the
    // stage front below it, like a real IMAX auditorium.
    const imaxSign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.42), new THREE.MeshBasicMaterial({ map: imaxTex }));
    imaxSign.position.set(0, 0.28, -10.46); scene.add(imaxSign);
    const curtain = (x, w, h, y) => {
      const geo = new THREE.PlaneGeometry(w, h, 72, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin((pos.getX(i) / w) * Math.PI * 14) * 0.16);
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat.curtain);
      m.position.set(x, y, -13.55); scene.add(m); return m;
    };
    curtain(-11.75, 2.0, 10.8, 5.4); curtain(11.75, 2.0, 10.8, 5.4);
    curtain(0, 25.6, 0.55, 10.68); // slim valance above the taller screen
    // speaker towers flanking the wrapped screen edges
    for (const sx of [-11.05, 11.05]) {
      box(0.85, 4.6, 0.7, mat.black, sx, 2.3, -10.95);
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.3 - i * 0.05, 0.3 - i * 0.05, 0.08, 24), mat.seatDark);
        cone.rotation.x = Math.PI / 2; cone.position.set(sx, 3.7 - i * 1.05, -10.57); scene.add(cone);
      }
    }
    // ---------- Screen 1 lobby OUTSIDE the theater (spawn point) ----------
    // You spawn in this foyer: snack + wearable shop counter on the
    // right, ticket checker + tunnel mouth on the left under the
    // SCREEN 1 sign. Walk through the tunnel to enter the hall.
    const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.43),
      new THREE.MeshBasicMaterial({ map: exitTex }));
    exitSign.position.set(-8.8, LOBBY_Y + 3.85, 12.62); exitSign.rotation.y = Math.PI; scene.add(exitSign);
    const screen1Tex = canvasTexture((g, w, h) => {
      g.fillStyle = '#0b0b10'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#c9a15c'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 44px Arial';
      g.fillText('CoWatch', w / 2, 62); g.fillStyle = '#e50914'; g.font = '900 64px Arial';
      g.fillText('SCREEN 1', w / 2, 132);
    }, 512, 160);
    const screen1 = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.12), new THREE.MeshBasicMaterial({ map: screen1Tex }));
    screen1.position.set(-8.8, LOBBY_Y + 4.05, 18.26); scene.add(screen1);
    // gold frame around the tunnel mouth (foyer side)
    box(0.16, 3.6, 0.16, mat.gold, -10.42, LOBBY_Y + 1.8, 17.8);
    box(0.16, 3.6, 0.16, mat.gold, -7.18, LOBBY_Y + 1.8, 17.8);
    box(3.4, 0.16, 0.16, mat.gold, -8.8, LOBBY_Y + 3.58, 17.8);
    // warm light spilling from the tunnel mouth
    const tunnelGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.4),
      new THREE.MeshBasicMaterial({ color: 0xffdfae, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
    tunnelGlow.position.set(-8.8, LOBBY_Y + 1.7, 17.86); scene.add(tunnelGlow);
    // shop counter in the foyer: snacks + wearables, warm display, menu
    const counterMat = new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 0.55 });
    const counterMesh = box(5.4, 1.08, 0.9, counterMat, 3.2, LOBBY_Y + 0.54, 19.1);
    box(5.5, 0.07, 1.0, mat.gold, 3.2, LOBBY_Y + 1.12, 19.1);
    const display = box(5.0, 0.62, 0.55, new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xcc8833, emissiveIntensity: 0.55, transparent: true, opacity: 0.85 }), 3.2, LOBBY_Y + 1.48, 18.85);
    void display;
    // wearable display stand: 3D glasses, hoodie, cap on the counter
    const standMat = new THREE.MeshStandardMaterial({ color: 0x111116, roughness: 0.4, metalness: 0.4 });
    const glasses3d = new THREE.Group();
    for (const gx of [-0.14, 0.14]) {
      const lens = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.16, 0.03, 2, 0.05),
        new THREE.MeshStandardMaterial({ color: gx < 0 ? 0x7c3aed : 0x0ea5e9, roughness: 0.15, transparent: true, opacity: 0.75 }));
      lens.position.x = gx; glasses3d.add(lens);
    }
    box(0.1, 0.03, 0.03, standMat, 0, 0.03, 0, glasses3d);
    glasses3d.position.set(1.2, LOBBY_Y + 1.28, 19.35); scene.add(glasses3d);
    const hoodieStand = new THREE.Group();
    const hoodieBody = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.8, 0.3, 3, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.95 }));
    hoodieBody.position.y = 0.42; hoodieStand.add(hoodieBody);
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.09, 10, 20),
      hoodieBody.material);
    hood.position.set(0, 0.88, -0.05); hood.rotation.x = 0.5; hoodieStand.add(hood);
    hoodieStand.position.set(3.2, LOBBY_Y + 1.16, 19.3); scene.add(hoodieStand);
    const capStand = new THREE.Group();
    const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));
    capStand.add(capDome);
    const capBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 20, 1, false, -0.7, 1.4),
      capDome.material);
    capBrim.position.set(0, -0.01, 0.16); capStand.add(capBrim);
    capStand.position.set(5.1, LOBBY_Y + 1.32, 19.35); scene.add(capStand);
    const menuTex = canvasTexture((g, w, h) => {
      g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.textAlign = 'left';
      g.fillStyle = '#ffd9a0'; g.font = '900 38px Arial'; g.fillText('SNACKS + WEAR', 24, 48);
      g.fillStyle = '#fff'; g.font = '600 27px Arial';
      ['Popcorn ₹149 · Samosa ₹79', 'Kachori ₹69 · Coke ₹99', 'Cookie ₹59 · 3D Glasses ₹99', 'Hoodie ₹799 · Cap ₹399'].forEach((t, i) => g.fillText(t, 24, 96 + i * 38));
    }, 512, 280);
    const menu = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.48), new THREE.MeshBasicMaterial({ map: menuTex }));
    menu.position.set(3.2, LOBBY_Y + 3.15, 18.26); scene.add(menu);
    // now-showing posters on the foyer back wall
    for (let i = 0; i < 3; i++) {
      const posterTex = canvasTexture((g, w, h) => {
        const grad = g.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, ['#7f1d1d', '#1e3a5f', '#3b0764'][i]); grad.addColorStop(1, '#0b0b10');
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#c9a15c'; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16);
        g.fillStyle = '#ffd9a0'; g.textAlign = 'center'; g.font = '900 34px Arial';
        g.fillText(i === 1 ? 'NOW SHOWING' : 'CoWatch', w / 2, 64);
        g.fillStyle = '#fff'; g.font = '700 25px Arial';
        const words = String(title || 'Now Showing').split(' ');
        words.slice(0, 4).forEach((word, wi) => g.fillText(word, w / 2, 130 + wi * 34));
      }, 256, 384);
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.55), new THREE.MeshBasicMaterial({ map: posterTex }));
      poster.position.set(-5.5 + i * 5.5, LOBBY_Y + 2.6, 26.55); poster.rotation.y = Math.PI; scene.add(poster);
      box(1.84, 2.69, 0.06, mat.gold, -5.5 + i * 5.5, LOBBY_Y + 2.6, 26.6);
    }
    // person figure (ticket checker + seated friends), wearables included
    const person = (x, y, z, skin, cloth, scale = 1, wearable = []) => {
      const g = new THREE.Group();
      const worn = Array.isArray(wearable) ? wearable : [wearable].filter(Boolean);
      const bodyMat = new THREE.MeshStandardMaterial({ color: worn.includes('hoodie') ? 0xb91c1c : cloth, roughness: 0.85 });
      const body = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.78, 0.3, 3, 0.12), bodyMat);
      body.position.y = 0.95; g.add(body);
      if (worn.includes('hoodie')) {
        const hoodRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.09, 10, 20), bodyMat);
        hoodRing.position.set(0, 1.42, -0.08); hoodRing.rotation.x = 0.6; g.add(hoodRing);
      }
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 16), new THREE.MeshStandardMaterial({ color: skin, roughness: 0.65 }));
      head.position.y = 1.58; g.add(head);
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.215, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.9 }));
      hair.position.y = 1.62; g.add(hair);
      // LED face display wrapped around the back/sides of the head:
      // seated facing the screen, your friend beside/behind you sees
      // your face + expression on it. Camera on = live face texture,
      // camera off = profile avatar. Never a blank head.
      const ledCanvas = document.createElement('canvas'); ledCanvas.width = 256; ledCanvas.height = 256;
      const ledTex = new THREE.CanvasTexture(ledCanvas);
      ledTex.colorSpace = THREE.SRGBColorSpace;
      const led = new THREE.Mesh(
        new THREE.CylinderGeometry(0.232, 0.232, 0.36, 32, 1, true, Math.PI - 1.95, 3.9),
        new THREE.MeshBasicMaterial({ map: ledTex, side: THREE.DoubleSide }));
      led.position.y = 1.58; g.add(led);
      g.userData.led = { canvas: ledCanvas, tex: ledTex, mode: '' };
      if (worn.includes('cap')) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.235, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
          new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));
        cap.position.y = 1.64; g.add(cap);
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.025, 20, 1, false, -0.7, 1.4), cap.material);
        brim.position.set(0, 1.63, 0.15); g.add(brim);
      }
      if (worn.includes('glasses')) {
        for (const gx of [-0.1, 0.1]) {
          const lens = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.12, 0.03, 2, 0.04),
            new THREE.MeshStandardMaterial({ color: gx < 0 ? 0x7c3aed : 0x0ea5e9, roughness: 0.15, transparent: true, opacity: 0.8 }));
          lens.position.set(gx, 1.6, 0.2); g.add(lens);
        }
      }
      for (const sx of [-0.34, 0.34]) {
        const arm = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.62, 0.14, 2, 0.06), bodyMat);
        arm.position.set(sx, 0.98, 0); arm.rotation.z = sx < 0 ? 0.18 : -0.18; g.add(arm);
      }
      g.position.set(x, y, z); g.scale.setScalar(scale); scene.add(g); return g;
    };
    const checker = person(-6.55, LOBBY_Y, 17.15, 0xb07a4f, 0x7f1d1d);
    checker.rotation.y = 0.45;
    const stub = box(0.3, 0.18, 0.02, new THREE.MeshBasicMaterial({ color: 0xffffff }), -6.2, LOBBY_Y + 1.05, 17.42);
    stub.rotation.y = 0.45;
    // projector booth window + beam to screen (dust in the light)
    box(1.5, 0.8, 0.15, mat.black, 0, 9.3, 13.95);
    const beamGeo = new THREE.ConeGeometry(3.4, 27.5, 32, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff2d8, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 7.45, 0.1); beam.rotation.x = -Math.PI / 2 + 0.135; scene.add(beam);
    const dustCount = lowEnd ? 120 : 320;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const t = Math.random(); const rad = 0.25 + t * 2.6;
      dustPos[i * 3] = (Math.random() - 0.5) * rad;
      dustPos[i * 3 + 1] = 9.15 - t * 3.5 + (Math.random() - 0.5) * rad * 0.55;
      dustPos[i * 3 + 2] = 13.6 - t * 27.2;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffe9c4, size: 0.035, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(dust);
    // snack tray that appears on your armrest once seated with snacks
    const trayGroup = new THREE.Group();
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.26, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0xe50914, roughness: 0.6, side: THREE.DoubleSide }));
    bucket.position.y = 0.13; trayGroup.add(bucket);
    const corn = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), new THREE.MeshStandardMaterial({ color: 0xfff3c4, roughness: 1 }));
    corn.scale.y = 0.55; corn.position.y = 0.28; trayGroup.add(corn);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.2, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    cup.position.set(0.3, 0.1, 0.05); trayGroup.add(cup);
    trayGroup.visible = false; scene.add(trayGroup);
    const exitSign2 = exitSign.clone(); exitSign2.position.set(-12.52, 3.6, -11.5); exitSign2.rotation.y = Math.PI / 2; scene.add(exitSign2);

    // ---------- seats (instanced recliners, click any to sit) ----------
    const seats = [];
    for (let r = 0; r < ROWS; r++) SEAT_X.forEach((x, i) => {
      seats.push({ row: r, num: i + 1, x, y: rowY(r), z: rowZ(r), tier: tierOfRow(r) });
    });
    const parts = [
      { geo: new RoundedBoxGeometry(1.06, 0.3, 1.02, 3, 0.11), m: mat.seatRed, p: [0, 0.6, 0.02], rx: -0.07, shadow: true },
      { geo: new RoundedBoxGeometry(1.06, 1.14, 0.3, 3, 0.13), m: mat.seatRed, p: [0, 1.12, 0.5], rx: 0.17, shadow: true },
      { geo: new RoundedBoxGeometry(0.8, 0.36, 0.26, 3, 0.11), m: mat.seatRed, p: [0, 1.62, 0.6], rx: 0.17 },
      { geo: new RoundedBoxGeometry(0.24, 0.24, 1.08, 3, 0.09), m: mat.seatRed, p: [-0.66, 0.86, 0] },
      { geo: new RoundedBoxGeometry(0.24, 0.24, 1.08, 3, 0.09), m: mat.seatRed, p: [0.66, 0.86, 0] },
      { geo: new THREE.BoxGeometry(0.2, 0.62, 0.85), m: mat.seatDark, p: [-0.66, 0.42, 0.05] },
      { geo: new THREE.BoxGeometry(0.2, 0.62, 0.85), m: mat.seatDark, p: [0.66, 0.42, 0.05] },
      { geo: new RoundedBoxGeometry(0.96, 0.24, 0.6, 3, 0.1), m: mat.seatRed, p: [0, 0.34, -0.66], rx: -0.38 },
      { geo: new THREE.BoxGeometry(0.9, 0.42, 0.9), m: mat.seatDark, p: [0, 0.21, 0.08] },
      { geo: new THREE.CylinderGeometry(0.115, 0.115, 0.05, 20), m: mat.black, p: [-0.66, 0.99, -0.34] },
      { geo: new THREE.CylinderGeometry(0.115, 0.115, 0.05, 20), m: mat.black, p: [0.66, 0.99, -0.34] },
      { geo: new RoundedBoxGeometry(0.82, 0.82, 0.09, 3, 0.05), m: mat.seatDark, p: [0, 1.06, 0.68], rx: 0.17 },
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
    const coveLight = new THREE.PointLight(0xffd2a0, 380, 42, 1.9); coveLight.position.set(0, 10, 2); scene.add(coveLight);
    const coveLight2 = new THREE.PointLight(0xffd2a0, 200, 38, 1.9); coveLight2.position.set(0, 10, -9); scene.add(coveLight2);
    const screenLight = new THREE.SpotLight(0xdfe8ff, 620, 48, 0.95, 0.9, 1.6);
    screenLight.position.set(0, 5.6, -13.2);
    screenLight.target.position.set(0, 1.6, 6);
    screenLight.castShadow = true;
    screenLight.shadow.mapSize.set(lowEnd ? 512 : 2048, lowEnd ? 512 : 2048);
    screenLight.shadow.bias = -0.0004;
    scene.add(screenLight, screenLight.target);
    const foyerLight = new THREE.PointLight(0xffb45e, 300, 30, 1.9); // super rich warm golden lobby
    foyerLight.position.set(0, 9.6, 22.6); scene.add(foyerLight);
    const counterLight = new THREE.PointLight(0xffa64d, 190, 16, 1.75);
    counterLight.position.set(3.2, LOBBY_Y + 3.4, 20.6); scene.add(counterLight);
    const doorLight = new THREE.PointLight(0xffb45e, 95, 13, 1.75);
    doorLight.position.set(-8.8, LOBBY_Y + 3.2, 16.6); scene.add(doorLight);

    // ---------- player state: walk physics / sit tween ----------
    const START = { pos: new THREE.Vector3(-0.6, LOBBY_Y + 1.68, 24.6), yaw: 0.16, pitch: 0.03 }; // spawn OUTSIDE, in the Screen 1 lobby
    const player = {
      pos: START.pos.clone(), vel: new THREE.Vector3(),
      yaw: START.yaw, pitch: START.pitch, bob: 0, roll: 0,
      mode: 'walk', seatIndex: -1, tween: null, fov: 66, zoomFov: null, yawVel: 0, pitchVel: 0,
    };
    const keys = new Set();
    const joy = { x: 0, y: 0, active: false };
    const floorYAt = (z) => {
      if (z < rowZ(0) - 1.1) return 0;
      if (z > 9.7) return LOBBY_Y; // back walkway, tunnel and foyer
      const r = clamp(Math.round((z - rowZ(0)) / 2.2), 0, ROWS - 1);
      return rowY(r);
    };
    // solid walls as AABBs [x0,x1,z0,z1]; tunnel gap stays walkable
    const WALLS = [
      [-11.2, -10.4, 13.9, 14.5], [-7.2, 11.2, 13.9, 14.5], // hall back wall
      [-10.75, -10.2, 12.55, 18.2], [-7.4, -6.85, 12.55, 18.2], // tunnel sides
      [-11.2, -10.4, 17.8, 18.2], [-7.2, 11.2, 17.8, 18.2], // foyer front wall
      [0.2, 6.2, 18.45, 19.65], // shop counter
      [-7.0, -6.1, 16.7, 17.6], // ticket checker
    ];
    const collide = (p) => {
      p.x = clamp(p.x, -12.15, 12.15);
      p.z = clamp(p.z, -10.6, 26.05);
      for (const [x0, x1, z0, z1] of WALLS) {
        if (p.x <= x0 || p.x >= x1 || p.z <= z0 || p.z >= z1) continue;
        const pushL = p.x - x0; const pushR = x1 - p.x;
        const pushB = p.z - z0; const pushF = z1 - p.z;
        const m = Math.min(pushL, pushR, pushB, pushF);
        if (m === pushL) p.x = x0; else if (m === pushR) p.x = x1;
        else if (m === pushB) p.z = z0; else p.z = z1;
      }
      // seat blocks (left / centre / right per row) push you into aisles
      for (let r = 0; r < ROWS; r++) {
        const z0 = rowZ(r) - 0.95; const z1 = rowZ(r) + 1.0;
        if (p.z < z0 || p.z > z1) continue;
        for (const [x0, x1] of [[-9.65, -4.5], [-4.25, 4.25], [4.5, 9.65]]) {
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
    // Smooth camera: distance-based duration, ease-in-out, waypoint
    // chain so lobby -> tunnel -> seat is one continuous dolly move
    // (forward and back), never a jump cut.
    const tweenTo = (toPos, toYaw, toPitch, dur, done) => {
      const dist = player.pos.distanceTo(toPos);
      player.tween = {
        t: 0, dur: dur || clamp(0.9 + dist * 0.14, 1.1, 3.2), done, start: performance.now(),
        fromPos: player.pos.clone(), toPos: toPos.clone(),
        fromYaw: player.yaw, toYaw, fromPitch: player.pitch, toPitch,
      };
    };
    const tweenPath = (points, done) => {
      const [first, ...rest] = points;
      if (!first) { done?.(); return; }
      tweenTo(first.pos, first.yaw ?? 0, first.pitch ?? -0.02, first.dur,
        () => (rest.length ? tweenPath(rest, done) : done?.()));
    };
    // Click a seat (map or 3D) = smooth dolly to eye-level preview.
    // Reserve = actually sit, and only then the movie starts.
    const sitInSeat = (index, announce = true, reserve = false) => {
      const s = seats[index];
      player.seatIndex = index;
      setSelected(index);
      const eye = new THREE.Vector3(s.x, s.y + 1.74, s.z + 0.48);
      const yawToScreen = Math.atan2(eye.x - 0, eye.z - SCREEN.z);
      const pitchToScreen = Math.atan2(SCREEN.cy - eye.y,
        Math.hypot(eye.x, eye.z - SCREEN.z)) * 0.92;
      setModeBoth('sitting', `Row ${'ABCDEFG'[s.row]} · Seat ${s.num}`);
      const arrive = () => {
        if (reserve) { setModeBoth('seated'); beginMovie(); setPanelOpen(false); }
        else setModeBoth('preview');
        emitPresence();
      };
      if (player.pos.z > 12.55) { // from lobby/tunnel: glide through the tunnel, then to the seat
        tweenPath([
          { pos: new THREE.Vector3(-8.8, LOBBY_Y + 1.68, 19.6), yaw: 0.12 },
          { pos: new THREE.Vector3(-8.8, LOBBY_Y + 1.68, 11.4), yaw: 0.05 },
          { pos: new THREE.Vector3(clamp(s.x, -4.38, 4.38), Math.max(s.y, LOBBY_Y) + 1.68, Math.max(s.z + 2.4, 8.6)), yaw: yawToScreen * 0.5 },
          { pos: eye, yaw: yawToScreen, pitch: pitchToScreen },
        ], arrive);
      } else {
        tweenTo(eye, yawToScreen, pitchToScreen, 0, arrive);
      }
      if (announce) onSeatPickRef.current?.(s.tier);
    };
    const reserveSeat = () => {
      if (player.seatIndex < 0) return;
      setModeBoth('seated'); beginMovie(); setPanelOpen(false); emitPresence();
    };
    const standUp = () => {
      const s = seats[player.seatIndex];
      setPanelOpen(true);
      if (!s) { setModeBoth('walk'); return; }
      const aisleX = s.x < -4.25 ? -4.38 : s.x > 4.25 ? 4.38 : (s.x <= 0 ? -4.38 : 4.38);
      setModeBoth('sitting');
      tweenTo(new THREE.Vector3(aisleX, s.y + 1.68, s.z + 0.4), 0, -0.03, 1.1,
        () => { player.seatIndex = -1; setModeBoth('walk'); setSeatLabel(''); emitPresence(); });
    };
    apiRef.current = {
      sitPreset: (tier) => {
        const row = PRESET_ROW[tier] ?? 3;
        const idx = seats.findIndex((s) => s.row === row && s.num === 6);
        if (idx < 0) return;
        sitInSeat(idx, false, true); // preset = reserve straight away
      },
      previewSeat: (index) => { if (!occupied.has(index)) sitInSeat(index); },
      // Sit together: find a contiguous free block for the whole
      // group (up to 10), preview its middle seat, and suggest the
      // block to everyone so friends pick the seats beside you.
      sitTogether: () => {
        const groupSize = Math.min(THEATER_MAX_PEOPLE,
          Math.max(insideCountRef.current, 1 + peerFigures.size, 1 + (participantsRef.current?.peers?.length || 0)));
        const block = contiguousSeatBlock({ rows: ROWS, seatsPerRow: SEAT_X.length,
          occupied: [...occupied.keys()], groupSize });
        if (!block.length) return;
        setGroupSeats(block);
        sitInSeat(block[Math.floor(block.length / 2)]);
        setTimeout(() => emitPresence(block), 60);
      },
      reserveSeat,
      emitPresence: () => emitPresence(),
      standUp,
      toDoor: () => {
        player.seatIndex = -1; setSeatLabel('');
        setModeBoth('sitting');
        tweenTo(START.pos, START.yaw, START.pitch, 1.2, () => setModeBoth('walk'));
      },
    };

    // ---------- multiplayer avatars: friends sit beside you in real time ----------
    const peerFigures = new Map(); // socketId -> {group, seatIndex}
    const occupied = new Map(); // seatIndex -> name
    const nameSprite = (text) => {
      const tex = canvasTexture((g, w, h) => {
        g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.roundRect(6, 18, w - 12, 52, 26); g.fill();
        g.fillStyle = '#fff'; g.font = '700 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(text).slice(0, 16), w / 2, h / 2 + 2);
      }, 320, 88);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sp.scale.set(1.15, 0.32, 1); return sp;
    };
    const emitPresence = (suggested = null) => {
      const s = seats[player.seatIndex];
      socketRef.current?.emit?.('theater-presence', {
        seatIndex: player.seatIndex, row: s?.row ?? -1, num: s?.num ?? 0,
        name: selfRef.current.selfName,
        avatarConfig: { ...(selfRef.current.avatarConfig || {}),
          wearable: WEARABLES.map(([id]) => id).filter((id) => (trayRef.current[id] || 0) > 0) },
        avatarUrl: sanitizeAvatarUrl(participantsRef.current?.self?.avatarUrl),
        cameraOn: Boolean(participantsRef.current?.self?.cameraOn),
        state: player.mode,
        // Live walking position: peers see your character in the
        // lobby/tunnel/hall like a multiplayer game, not only seated.
        pos: { x: +player.pos.x.toFixed(2), z: +player.pos.z.toFixed(2), yaw: +player.yaw.toFixed(3) },
        ...(Array.isArray(suggested) ? { groupSeats: suggested.slice(0, THEATER_MAX_PEOPLE) } : {}),
      });
    };
    // LED face painting: live camera frame (face crop) or avatar.
    const peerVideos = new Map(); // socketId -> hidden <video>
    const paintLedAvatar = (fig, data) => {
      const { canvas, tex } = fig.group.userData.led;
      const g2 = canvas.getContext('2d');
      const cfg = data.avatarConfig || {};
      const grad = g2.createRadialGradient(128, 105, 20, 128, 128, 180);
      grad.addColorStop(0, '#3b2d16'); grad.addColorStop(1, '#0b0b10');
      g2.fillStyle = grad; g2.fillRect(0, 0, 256, 256);
      const url = sanitizeAvatarUrl(data.avatarUrl);
      const drawFace = () => {
        // Stylised profile face from avatar colours + initials.
        g2.fillStyle = `#${skinHex(cfg.skinToneId).toString(16).padStart(6, '0')}`;
        g2.beginPath(); g2.arc(128, 118, 58, 0, Math.PI * 2); g2.fill();
        g2.fillStyle = '#1a120c';
        g2.beginPath(); g2.arc(128, 92, 60, Math.PI, Math.PI * 2); g2.fill();
        g2.fillStyle = '#14100c';
        for (const ex of [106, 150]) { g2.beginPath(); g2.arc(ex, 118, 6, 0, Math.PI * 2); g2.fill(); }
        g2.strokeStyle = '#14100c'; g2.lineWidth = 5; g2.lineCap = 'round';
        g2.beginPath(); g2.arc(128, 136, 22, 0.25, Math.PI - 0.25); g2.stroke();
        g2.fillStyle = `#${clothHex(cfg.clothingColorId).toString(16).padStart(6, '0')}`;
        g2.beginPath(); g2.arc(128, 238, 62, Math.PI, Math.PI * 2); g2.fill();
        g2.fillStyle = '#ffd9a0'; g2.font = '700 25px Arial'; g2.textAlign = 'center';
        g2.fillText(String(data.name || 'Friend').slice(0, 14), 128, 244);
        tex.needsUpdate = true;
      };
      if (url) {
        const img = new Image(); img.crossOrigin = 'anonymous';
        img.onload = () => {
          g2.save(); g2.beginPath(); g2.arc(128, 122, 82, 0, Math.PI * 2); g2.clip();
          g2.drawImage(img, 46, 40, 164, 164); g2.restore();
          g2.strokeStyle = '#c9a15c'; g2.lineWidth = 5;
          g2.beginPath(); g2.arc(128, 122, 82, 0, Math.PI * 2); g2.stroke();
          g2.fillStyle = '#ffd9a0'; g2.font = '700 25px Arial'; g2.textAlign = 'center';
          g2.fillText(String(data.name || 'Friend').slice(0, 14), 128, 244);
          tex.needsUpdate = true;
        };
        img.onerror = drawFace;
        img.src = url;
      } else drawFace();
    };
    const paintLedLive = (fig, video) => {
      const { canvas, tex } = fig.group.userData.led;
      if (!video?.videoWidth) return;
      const g2 = canvas.getContext('2d');
      const s = Math.min(video.videoWidth, video.videoHeight) * 0.72;
      const x = (video.videoWidth - s) / 2; const y = video.videoHeight * 0.04;
      g2.save(); g2.translate(256, 0); g2.scale(-1, 1);
      g2.drawImage(video, x, y, s, s, 0, 0, 256, 256);
      g2.restore();
      tex.needsUpdate = true;
    };
    const upsertPeer = (id, data) => {
      if (!id || !data || typeof data.seatIndex !== 'number') return;
      if (Array.isArray(data.groupSeats) && data.groupSeats.length) {
        setGroupSeats(data.groupSeats.filter((i) => Number.isInteger(i) && seats[i]).slice(0, THEATER_MAX_PEOPLE));
      }
      const seated = data.seatIndex >= 0 && Boolean(seats[data.seatIndex]);
      const pos = data.pos && Number.isFinite(data.pos.x) && Number.isFinite(data.pos.z) ? data.pos : null;
      // 10 people limit: you + 9 characters (walking or seated).
      if (!peerFigures.has(id) && (seated || pos) && peerFigures.size >= THEATER_MAX_PEOPLE - 1) return;
      const old = peerFigures.get(id);
      if (!seated && !pos) { // left / no position: remove character
        if (old) { scene.remove(old.group); if (occupied.get(old.seatIndex) === old.name) occupied.delete(old.seatIndex); peerFigures.delete(id); }
        setOccupiedList([...occupied.keys()]); setPeerCount(peerFigures.size); return;
      }
      // Target transform: seated in their seat, or standing/walking
      // at their live lobby/tunnel/hall position.
      let tx; let ty; let tz; let tYaw; let scale;
      if (seated) {
        const s = seats[data.seatIndex];
        tx = s.x; ty = s.y + 0.18; tz = s.z + 0.18; tYaw = Math.PI; scale = 0.92;
      } else {
        tx = clamp(pos.x, -12.15, 12.15); tz = clamp(pos.z, -10.6, 26.05);
        ty = floorYAt(tz); tYaw = (Number.isFinite(pos.yaw) ? pos.yaw : 0) + Math.PI; scale = 1;
        // Spawn points overlap: nudge a peer standing on top of the
        // camera beside you so their character is actually visible.
        if (Math.hypot(tx - player.pos.x, tz - player.pos.z) < 0.9) tx += tx <= 0 ? 1.35 : -1.35;
      }
      if (old) { // reuse figure: glide to new transform, no rebuild flicker
        if (occupied.get(old.seatIndex) === old.name && old.seatIndex !== data.seatIndex) occupied.delete(old.seatIndex);
        old.seatIndex = seated ? data.seatIndex : -1;
        old.name = data.name || old.name;
        old.target = { x: tx, y: ty, z: tz, yaw: tYaw };
        old.group.scale.setScalar(scale);
        const faceChanged = old.data?.cameraOn !== data.cameraOn || old.data?.avatarUrl !== data.avatarUrl;
        old.data = data;
        if (faceChanged && !data.cameraOn) paintLedAvatar(old, data);
        if (seated) occupied.set(data.seatIndex, old.name);
        setOccupiedList([...occupied.keys()]); setPeerCount(peerFigures.size);
        return;
      }
      const cfg = data.avatarConfig || {};
      const g = person(tx, ty, tz, skinHex(cfg.skinToneId), clothHex(cfg.clothingColorId), scale, cfg.wearable || []);
      g.rotation.y = tYaw;
      const label = nameSprite(data.name || 'Friend'); label.position.set(0, 2.05, 0); g.add(label);
      const fig = { group: g, seatIndex: seated ? data.seatIndex : -1, name: data.name || 'Friend', data,
        target: { x: tx, y: ty, z: tz, yaw: tYaw } };
      peerFigures.set(id, fig);
      paintLedAvatar(fig, data);
      if (seated) occupied.set(data.seatIndex, data.name || 'Friend');
      setOccupiedList([...occupied.keys()]);
      setPeerCount(peerFigures.size);
    };
    // Presence is bound by a React effect keyed on the socket prop:
    // on first mount the signaling socket does not exist yet, so
    // binding here once meant characters never showed each other
    // in the real invite flow.
    apiRef.current.presence = {
      onPresence: (data) => {
        if (Number.isInteger(data?.count)) { insideCountRef.current = data.count; setInsideCount(data.count); }
        upsertPeer(data?.senderId, data);
      },
      onTheaterFull: () => setTheaterFull(true),
      onTheaterAdmitted: (data) => {
        setTheaterFull(false);
        if (Number.isInteger(data?.count)) { insideCountRef.current = data.count; setInsideCount(data.count); }
      },
      onPresenceRequest: () => emitPresence(),
      onPresenceLeave: ({ senderId } = {}) => upsertPeer(senderId, { seatIndex: -1 }),
      emitPresence,
    };
    const onSeatEvent = (e) => apiRef.current?.sitPreset(e.detail?.tier);
    window.addEventListener('cogether:theater-seat', onSeatEvent);

    // ---------- input: drag look, click seat, keys, joystick ----------
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let drag = null;
    const pointers = new Map(); let pinchDist = 0;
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
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinchDist = Math.hypot(a.x - b.x, a.y - b.y); }
      drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, id: e.pointerId };
      el.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) { // pinch to zoom
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0) player.zoomFov = clamp((player.zoomFov ?? camera.fov) - (d - pinchDist) * 0.08, 40, 74);
        pinchDist = d; return;
      }
      if (drag && e.pointerId === drag.id) {
        const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
        drag.moved += Math.abs(dx) + Math.abs(dy);
        drag.x = e.clientX; drag.y = e.clientY;
        if (player.mode !== 'sitting') {
          player.yaw -= dx * 0.0034;
          player.pitch = clamp(player.pitch - dy * 0.003, -0.85, 0.85);
          player.yawVel = -dx * 0.0034 * 60; player.pitchVel = -dy * 0.003 * 60;
          if (player.mode === 'seated' || player.mode === 'preview') {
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
            setHoverLabel(occupied.has(idx) ? `Row ${'ABCDEFG'[s.row]} · Seat ${s.num} — ${occupied.get(idx)} is sitting here` : `Row ${'ABCDEFG'[s.row]} · Seat ${s.num} — click to sit`);
            el.style.cursor = 'pointer';
          } else {
            hoverRing.visible = false; setHoverLabel(''); el.style.cursor = 'grab';
          }
        }
      }
    };
    const onPointerUp = (e) => {
      pointers.delete(e.pointerId);
      if (!drag || e.pointerId !== drag.id) return;
      const wasClick = drag.moved < 10 && performance.now() - drag.t < 1000;
      drag = null;
      if (wasClick && player.mode !== 'sitting' && phaseRef.current === 'lobby') {
        const rect = el.getBoundingClientRect();
        pointerNdc.set(((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1);
        raycaster.setFromCamera(pointerNdc, camera);
        if (raycaster.intersectObject(counterMesh, false).length) setCounterOpen(true);
      }
      if (wasClick && player.mode !== 'sitting' && phaseRef.current === 'hall') {
        const idx = pickSeat(e);
        if (idx >= 0 && idx !== player.seatIndex && !occupied.has(idx)) sitInSeat(idx);
      }
    };
    el.style.cursor = 'grab';
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    // Scroll to zoom, smoothly (fov eases toward the target in the loop).
    const onWheel = (e) => {
      e.preventDefault();
      const base = player.zoomFov ?? camera.fov;
      player.zoomFov = clamp(base + Math.sign(e.deltaY) * 4, 40, 74);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    const onKey = (down) => (e) => {
      if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
      const k = e.key.toLowerCase();
      if (!['w', 'a', 's', 'd', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) return;
      if (down) {
        if (k === 'e' && player.pos.z > 18 && Math.abs(player.pos.x - 3.2) < 3.4 && player.pos.z < 21.5) setCounterOpen((v) => !v);
        keys.add(k);
        if ((player.mode === 'seated' || player.mode === 'preview') && (k === 'w' || k === 'arrowup')) standUp();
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
    let aspectNow = 1.43; // eases toward the selected format
    const screenCornersFor = (ratio) => {
      let w = SCREEN.w; let h = w / ratio;
      if (h > SCREEN.h) { h = SCREEN.h; w = h * ratio; }
      const zEdge = SCREEN.z + SCREEN.curve * (w / SCREEN.w) ** 2;
      return [
        new THREE.Vector3(-w / 2, SCREEN.cy + h / 2, zEdge),
        new THREE.Vector3(w / 2, SCREEN.cy + h / 2, zEdge),
        new THREE.Vector3(w / 2, SCREEN.cy - h / 2, zEdge),
        new THREE.Vector3(-w / 2, SCREEN.cy - h / 2, zEdge),
      ];
    };
    const clock = new THREE.Clock();
    let raf; let lightMix = lightsRef.current ? 1 : 0; // 1 = dim
    const tmpV = new THREE.Vector3();
    let lastFrame = 0;
    const animate = (tms = 0) => {
      raf = requestAnimationFrame(animate);
      if (document.hidden) return;
      if (lowEnd && tms - lastFrame < 33) return; // 30fps cap on phones
      lastFrame = tms;
      const dtRaw = Math.min(clock.getDelta(), 0.25);
      const dt = Math.min(dtRaw, 0.05);
      const now = clock.elapsedTime;

      if (player.tween) {
        const tw = player.tween;
        tw.t = (performance.now() - tw.start) / (tw.dur * 1000);
        const k = easeInOut(clamp(tw.t, 0, 1));
        player.pos.lerpVectors(tw.fromPos, tw.toPos, k);
        player.pos.y += Math.sin(k * Math.PI) * 0.12; // gentle arc, like settling in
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
        // drag-look inertia: the view glides to a stop, never jerks
        if (!drag && (Math.abs(player.yawVel) > 0.01 || Math.abs(player.pitchVel) > 0.01)) {
          player.yaw += player.yawVel * dt;
          player.pitch = clamp(player.pitch + player.pitchVel * dt, -0.85, 0.85);
          const decay = Math.exp(-dt * 5.5);
          player.yawVel *= decay; player.pitchVel *= decay;
          if (player.mode === 'seated' || player.mode === 'preview') {
            const s = seats[player.seatIndex];
            const baseYaw = s ? Math.atan2(s.x, s.z + 0.28 - SCREEN.z) : 0;
            player.yaw = clamp(player.yaw, baseYaw - 1.05, baseYaw + 1.05);
            player.pitch = clamp(player.pitch, -0.55, 0.7);
          }
        }
      }
      const bobY = player.mode === 'walk' ? Math.sin(player.bob * 2) * 0.028 * clamp(player.vel.length() / 4, 0, 1) : 0;
      const breathe = (player.mode === 'seated' || player.mode === 'preview') ? Math.sin(now * 1.15) * 0.008 : 0;
      reclineRef.current = lerp(reclineRef.current, player.mode === 'seated' && reclinedRef.current ? 1 : 0, Math.min(1, dt * 2.2));
      camera.position.set(player.pos.x, player.pos.y + bobY + breathe - reclineRef.current * 0.16,
        player.pos.z + reclineRef.current * 0.42);
      const zone = player.pos.z > 18.2 ? 'lobby' : player.pos.z > 12.55 ? 'tunnel' : 'hall';
      if (zone !== phaseRef.current) setPhase(zone);
      const near = zone === 'lobby' && Math.abs(player.pos.x - 3.2) < 3.6 && player.pos.z < 21.6;
      setNearCounter((prev) => (prev === near ? prev : near));
      camera.rotation.set(player.pitch, player.yaw, player.roll);
      // Seated/preview: tighter fov so the huge screen fills the room
      // view like the reference; scroll zoom overrides smoothly.
      const seatedView = player.mode === 'seated' || player.mode === 'preview';
      const targetFov = player.zoomFov ?? (seatedView ? 54 : 66);
      if (Math.abs(camera.fov - targetFov) > 0.02) {
        camera.fov = lerp(camera.fov, targetFov, Math.min(1, dt * 4.5));
        camera.updateProjectionMatrix();
      }

      // lights dim/bright crossfade: dim is now true cinema darkness —
      // the screen is the light source, hall fittings barely glow.
      // The lobby outside stays lit so spawn/shop remain welcoming.
      lightMix += ((lightsRef.current ? 1 : 0) - lightMix) * Math.min(1, dt * 2.6);
      const dim = lightMix;
      hemi.intensity = lerp(0.68, 0.1, dim);
      coveLight.intensity = lerp(430, 34, dim);
      coveLight2.intensity = lerp(240, 18, dim);
      screenLight.intensity = lerp(430, 780, dim);
      doorLight.intensity = lerp(70, 16, dim);
      foyerLight.intensity = lerp(320, 230, dim); // lobby stays dark-golden lit
      counterLight.intensity = lerp(170, 130, dim);
      mat.cove.color.setHex(0xffd9a0).multiplyScalar(lerp(1, 0.08, dim));
      mat.sconce.color.setHex(0xffc98a).multiplyScalar(lerp(1, 0.14, dim));
      mat.stepLight.color.setHex(0xffb46b).multiplyScalar(lerp(1, 0.5, dim));
      imaxStrip.color.setHex(0x38bdf8).multiplyScalar(lerp(1, 0.35, dim));
      starMat.opacity = lerp(0.45, 1, dim) * (0.86 + Math.sin(now * 2.2) * 0.14);
      renderer.toneMappingExposure = lerp(1.24, 0.9, dim);

      beamMat.opacity = lerp(0.02, 0.065, dim) * (0.92 + Math.sin(now * 23) * 0.08);
      screenxMat.opacity = lerp(screenxMat.opacity, aspectRef.current > 2.3 && startedRef.current ? 0.5 : 0, Math.min(1, dt * 2));
      dust.rotation.y = Math.sin(now * 0.05) * 0.01;
      dust.position.y = Math.sin(now * 0.35) * 0.05;
      const mySeat = seats[player.seatIndex];
      const hasSnacks = Object.values(trayRef.current).some((n) => n > 0);
      trayGroup.visible = Boolean(mySeat && hasSnacks && player.mode === 'seated');
      if (trayGroup.visible) trayGroup.position.set(mySeat.x + 0.66, mySeat.y + 1.0, mySeat.z - 0.3);
      // Live LED faces: peer camera frame on their character's head
      // display, ~12fps, only for seated peers with camera on.
      if (!animate.ledAt || tms - animate.ledAt > 80) {
        animate.ledAt = tms;
        const peers = participantsRef.current?.peers || [];
        peerFigures.forEach((fig, id) => {
          const peer = peers.find((pp) => pp.id === id);
          const mode = ledFaceMode(peer?.cameraOn ?? fig.data?.cameraOn, Boolean(peer?.stream));
          if (mode === 'live') {
            let v = peerVideos.get(id);
            if (!v) { v = document.createElement('video'); v.muted = true; v.playsInline = true; peerVideos.set(id, v); }
            if (v.srcObject !== peer.stream) { v.srcObject = peer.stream; v.play?.().catch(() => {}); }
            paintLedLive(fig, v);
            fig.group.userData.led.mode = 'live';
          } else if (fig.group.userData.led.mode === 'live') {
            fig.group.userData.led.mode = 'avatar';
            paintLedAvatar(fig, fig.data || {});
          }
        });
      }
      // Peer characters glide to their live position (lobby walking,
      // tunnel, hall, seat) like a multiplayer game.
      peerFigures.forEach((fig) => {
        if (!fig.target) return;
        const k = Math.min(1, dt * 9);
        fig.group.position.x += (fig.target.x - fig.group.position.x) * k;
        fig.baseY = (fig.baseY ?? fig.group.position.y) + (fig.target.y - (fig.baseY ?? fig.group.position.y)) * k;
        fig.group.position.y = fig.baseY;
        fig.group.position.z += (fig.target.z - fig.group.position.z) * k;
        let dy = fig.target.yaw - fig.group.rotation.y;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        fig.group.rotation.y += dy * k;
        const moving = Math.hypot(fig.target.x - fig.group.position.x, fig.target.z - fig.group.position.z) > 0.08;
        fig.group.position.y += moving ? Math.abs(Math.sin(now * 9)) * 0.045 : 0; // walk bob
      });
      // Broadcast my walking position ~7x/sec when it changes, so
      // friends see me come/connect in the lobby in real time.
      if (!animate.posAt || tms - animate.posAt > 140) {
        const last = animate.posLast;
        if (!last || Math.hypot(player.pos.x - last.x, player.pos.z - last.z) > 0.04
          || Math.abs(player.yaw - last.yaw) > 0.05 || tms - animate.posAt > 2500) {
          animate.posAt = tms;
          animate.posLast = { x: player.pos.x, z: player.pos.z, yaw: player.yaw };
          emitPresence();
        }
      }
      renderer.render(scene, camera);
      // Stepped rows: the seat ahead sits below your sightline, so
      // nothing is drawn over the movie.

      // project the movie player onto the screen quad
      const wrap = playerWrapRef.current;
      if (wrap) {
        const w = mount.clientWidth; const h = mount.clientHeight;
        const camDir = camera.getWorldDirection(tmpV);
        let visible = true;
        aspectNow = lerp(aspectNow, aspectRef.current, Math.min(1, dt * 3));
        const pts = screenCornersFor(aspectNow).map((c) => {
          const toCorner = c.clone().sub(camera.position);
          if (toCorner.dot(camDir) < 1.2) visible = false;
          const p = c.clone().project(camera);
          return [(p.x * 0.5 + 0.5) * w, (-p.y * 0.5 + 0.5) * h];
        });
        const srcH = Math.round(1280 / aspectRef.current);
        const m = visible && player.pos.z < 14.6 ? homography([[0, 0], [1280, 0], [1280, srcH], [0, srcH]], pts) : null;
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
      window.removeEventListener('cogether:theater-seat', onSeatEvent);
      socketRef.current?.emit?.('theater-presence', { seatIndex: -1, name: selfRef.current.selfName });
      peerVideos.forEach((v) => { v.srcObject = null; }); peerVideos.clear();
      ro.disconnect();
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      el.removeEventListener('pointerup', onPointerUp);
      el.removeEventListener('pointercancel', onPointerUp);
      el.removeEventListener('wheel', onWheel);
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
  const worn = WEARABLES.map(([id]) => id).filter((id) => (tray[id] || 0) > 0);
  const shopRow = ([id, label, price], wearable) => (
    <div key={id} className="cw2-snack-row">
      <span>{label}{wearable && (tray[id] || 0) > 0 ? ' · wearing' : ''}</span><em>₹{price}</em>
      <button type="button" aria-label={`Remove ${label}`}
        onClick={() => setTray((t) => ({ ...t, [id]: Math.max(0, (t[id] || 0) - 1) }))}>−</button>
      <b>{tray[id] || 0}</b>
      <button type="button" aria-label={`Add ${label}`} data-testid={`cowatch-snack-${id}`}
        onClick={() => setTray((t) => ({ ...t, [id]: wearable ? 1 : (t[id] || 0) + 1 }))}>+</button>
    </div>
  );
  const selSeat = selected >= 0 ? { row: Math.floor(selected / SEAT_X.length), num: (selected % SEAT_X.length) + 1 } : null;
  const selScore = selSeat
    ? Math.round(100 - Math.abs(selSeat.num - 6) * 6 - Math.abs(selSeat.row - 3.5) * 4) : 0;
  const selQuality = !selSeat ? 'Pick a seat on the map'
    : `${selScore >= 92 ? 'BEST SEAT' : selScore >= 80 ? 'Excellent view' : 'Wide view'} · ${selScore}/100`;
  const wrapH = Math.round(1280 / ASPECTS[aspect].ratio);
  const innerW = Math.min(1280, Math.round(wrapH * 16 / 9));
  const innerH = Math.round(innerW * 9 / 16);
  const hudText = mode === 'seated' ? seatLabel
    : mode === 'preview' ? `${seatLabel} · preview — reserve to start`
    : mode === 'sitting' ? (seatLabel || 'Walking…')
      : phase === 'lobby' ? (nearCounter ? 'E · shop counter' : `Screen 1 lobby · ${title} · tunnel on your left`)
        : phase === 'tunnel' ? 'Tunnel → Screen 1'
          : (hoverLabel || 'WASD walk · drag look · click any seat to sit');
  return (
    <div className={`cw2-viewstage theater-3d seat-${seat} ${lightsDim ? 'lights-dim' : 'lights-bright'} ${controlsOn || counterOpen ? 'controls-on' : 'controls-hidden'}`}
      data-testid="cowatch-stage-theater" data-phase={phase}
      onMouseMove={wakeControls} onTouchStart={wakeControls} onKeyDown={wakeControls}>
      <div className="cw2-theater-mount" ref={mountRef} />
      <div className="cw2-theater-player" ref={playerWrapRef} data-testid="cowatch-theater-player"
        style={{ filter: ENHANCE[enhance] || 'none', opacity: 0, pointerEvents: 'none', height: wrapH }}>
        {started ? (
          <div className="cw2-theater-film" style={{ width: innerW, height: innerH }}>{children}</div>
        ) : (
          <div className="cw2-theater-slate" data-testid="cowatch-theater-slate">
            <span className="cw2-slate-kicker">SCREEN 1 · {ASPECTS[aspect].label}</span>
            <b>CoWatch</b>
            <span className="cw2-slate-title">{title}</span>
            <span className="cw2-slate-sub">Take your seat — the movie starts when you sit</span>
          </div>
        )}
        <div className="cw2-curved-shade" aria-hidden="true" />
      </div>
      {/* wearable experience, first person: glasses frame / cap brim / hoodie edge */}
      {worn.includes('glasses') && <div className="cw2-wear-glasses" data-testid="cowatch-wear-glasses" aria-hidden="true"><span /><span /></div>}
      {worn.includes('cap') && <div className="cw2-wear-cap" data-testid="cowatch-wear-cap" aria-hidden="true" />}
      {worn.includes('hoodie') && <div className="cw2-wear-hoodie" data-testid="cowatch-wear-hoodie" aria-hidden="true" />}
      {/* shop panel only when you walk to the counter and open it (E / click) */}
      {counterOpen && (
        <div className="cw2-theater-shop" data-testid="cowatch-snack-counter">
          <div className="cw2-shop-head">
            <b><Popcorn size={15} strokeWidth={1.5} /> Lobby shop</b>
            <button type="button" aria-label="Close shop" onClick={() => setCounterOpen(false)}>×</button>
          </div>
          <span className="cw2-shop-group">Snacks</span>
          {SNACKS.map((item) => shopRow(item, false))}
          <span className="cw2-shop-group"><Shirt size={13} strokeWidth={1.5} /> Wear it <Glasses size={13} strokeWidth={1.5} /></span>
          {WEARABLES.map((item) => shopRow(item, true))}
          <div className="cw2-snack-total">
            <span>Tray total ₹{SHOP.reduce((sum, [id, , price]) => sum + (tray[id] || 0) * price, 0)}</span>
            <span className="cw2-snack-note"><Cookie size={13} strokeWidth={1.5} /> Payment opening soon — no charge yet. Snacks ride to your seat, wearables go on you.</span>
          </div>
        </div>
      )}
      {panelOpen ? (
        <aside className="cw2-seat-panel" data-testid="cowatch-seat-panel" aria-label="Seat selection">
          <div className="cw2-seat-panel-row">
            <span className="cw2-seat-panel-label">SCREEN ASPECT</span>
            <select data-testid="cowatch-screen-aspect" value={aspect} aria-label="Screen aspect"
              onChange={(e) => setAspect(e.target.value)}>
              {Object.entries(ASPECTS).map(([id, a]) => <option key={id} value={id}>{a.label}</option>)}
            </select>
          </div>
          <span className="cw2-seat-panel-ratio">{ASPECTS[aspect].ratio.toFixed(2)}:1</span>
          <div className="cw2-seat-panel-row">
            <span className="cw2-seat-panel-label">SELECTED SEAT</span>
            <b data-testid="cowatch-selected-seat">{selSeat ? `Row ${'ABCDEFG'[selSeat.row]} · Seat ${selSeat.num}` : '—'}</b>
          </div>
          <span className="cw2-seat-panel-sub">{selQuality}{selSeat ? ' · CoWatch Screen 1' : ' · click a seat to preview the view'}</span>
          <button type="button" className="cw2-reserve" data-testid="cowatch-reserve-seat"
            disabled={selected < 0 || mode === 'sitting'}
            onClick={() => { startAmbience(); if (mode === 'preview') apiRef.current?.reserveSeat(); else apiRef.current?.previewSeat(selected); }}>
            {mode === 'seated' ? 'You are seated' : mode === 'preview' ? 'Reserve seat — start movie' : 'Preview seat'} <span aria-hidden="true">→</span>
          </button>
          <div className="cw2-seat-group">
            <span data-testid="cowatch-theater-count">
              {Math.min(THEATER_MAX_PEOPLE, Math.max(insideCount, 1 + peerCount, 1 + (participants?.peers?.length || 0)))}/{THEATER_MAX_PEOPLE} inside
            </span>
            <button type="button" data-testid="cowatch-sit-together"
              onClick={() => apiRef.current?.sitTogether()}>Sit together</button>
          </div>
          {theaterFull && (
            <span className="cw2-theater-full" data-testid="cowatch-theater-full" role="alert">
              Theater is full — {THEATER_MAX_PEOPLE} people max for now. You can still watch in Normal mode.
            </span>
          )}
          <form className="cw2-seat-search" onSubmit={(e) => {
            e.preventDefault();
            const m = seatQuery.trim().toUpperCase().match(/^([A-G])(\d{1,2})$/);
            if (m) apiRef.current?.previewSeat('ABCDEFG'.indexOf(m[1]) * SEAT_X.length + Math.min(11, Math.max(1, +m[2])) - 1);
          }}>
            <input value={seatQuery} onChange={(e) => setSeatQuery(e.target.value)}
              placeholder="Seat ID — try D6" aria-label="Seat ID" data-testid="cowatch-seat-search" />
            <button type="submit">Go</button>
          </form>
          <div className="cw2-seat-map" role="group" aria-label="Seat map">
            {Array.from({ length: ROWS }, (_, r) => ROWS - 1 - r).map((r) => (
              <div key={r} className="cw2-seat-map-row">
                <span className="cw2-seat-map-rowlabel">{'ABCDEFG'[r]}</span>
                {SEAT_X.map((_, i) => {
                  const idx = r * SEAT_X.length + i;
                  const occ = occupiedList.includes(idx);
                  return (
                    <button key={i} type="button" disabled={occ}
                      data-testid={`cowatch-map-seat-${'ABCDEFG'[r]}${i + 1}`}
                      className={`cw2-map-seat ${selected === idx ? 'sel' : ''} ${occ ? 'occ' : ''} ${groupSeats.includes(idx) ? 'group' : ''}`}
                      aria-label={`Row ${'ABCDEFG'[r]} Seat ${i + 1}${occ ? ' occupied' : ''}`}
                      onClick={() => apiRef.current?.previewSeat(idx)} />
                  );
                })}
              </div>
            ))}
            <div className="cw2-seat-map-screen"><span>SCREEN</span></div>
          </div>
          <div className="cw2-seat-legend">
            <span><i className="avail" /> Available</span>
            <span><i className="occ" /> Occupied</span>
            <span><i className="sel" /> Your seat</span>
          </div>
          <div className="cw2-seat-quick" role="group" aria-label="Quick seat">
            {[['front', 'Front seat'], ['middle', 'Middle seat'], ['back', 'Back seat']].map(([id, label]) => (
              <button key={id} type="button" data-testid={`cowatch-seat-${id}`}
                className={seat === id ? 'on' : ''} aria-pressed={seat === id}
                onClick={() => { onSeatPick?.(id); apiRef.current?.sitPreset(id); }}>{label}</button>
            ))}
          </div>
          <button type="button" className="cw2-ambience" data-testid="cowatch-ambience" aria-pressed={ambience}
            onClick={() => { const next = !ambience; setAmbience(next); if (next) setTimeout(startAmbience, 0); else stopAmbience(); }}>
            {ambience ? '♪ Hall ambience on' : '♪ Hall ambience off'}
          </button>
          <button type="button" className="cw2-seat-panel-collapse" aria-label="Hide seat selection"
            onClick={() => setPanelOpen(false)}>−</button>
        </aside>
      ) : (
        <button type="button" className="cw2-seat-panel-open" data-testid="cowatch-seat-panel-open"
          onClick={() => setPanelOpen(true)}>← Back to seat selection</button>
      )}
      {portraitPhone && !rotateDismissed && (
        <div className="cw2-rotate-prompt" data-testid="cowatch-rotate-prompt" role="dialog" aria-label="Rotate for Theater">
          <span className="cw2-rotate-phone" aria-hidden="true" />
          <b>Rotate for Theater</b>
          <span>The big screen, seats and friends fit in landscape.</span>
          <button type="button" data-testid="cowatch-rotate-landscape" onClick={goLandscape}>
            Fullscreen landscape
          </button>
          <button type="button" className="ghost" data-testid="cowatch-rotate-dismiss"
            onClick={() => setRotateDismissed(true)}>Continue portrait</button>
        </div>
      )}
      <div className={`cw2-cine-bars ${mode === 'sitting' ? 'on' : ''}`} aria-hidden="true"><span /><span /></div>
      <div className="cw2-theater-vignette" aria-hidden="true" />
      <TheaterGroupFaces self={participants?.self || { name: selfName, avatarConfig }}
        peers={participants?.peers || []} multiplayer={Boolean(participants?.multiplayer)} />
      <div className="cw2-theater-crosshair" aria-hidden="true" />
      <div className="cw2-theater-joystick" data-testid="cowatch-theater-joystick" aria-hidden="true">
        <span />
      </div>
      <div className="cw2-theater-hud" data-testid="cowatch-theater-hud">
        <span className="cw2-theater-hud-label">
                      {mode === 'seated' || mode === 'sitting' || mode === 'preview'
            ? <Armchair size={14} strokeWidth={1.5} /> : <Footprints size={14} strokeWidth={1.5} />}
          {hudText}
        </span>
        {(mode === 'seated' || mode === 'preview') && (
          <button type="button" data-testid="cowatch-theater-stand"
            onClick={() => apiRef.current?.standUp()}>Stand up</button>
        )}
        {mode === 'seated' && (
          <button type="button" data-testid="cowatch-theater-recline" aria-pressed={reclined}
            onClick={() => setReclined((v) => !v)}>{reclined ? 'Sit up' : 'Recline'}</button>
        )}
        {mode === 'preview' && (
          <button type="button" data-testid="cowatch-theater-reserve"
            onClick={() => apiRef.current?.reserveSeat()}>Reserve — start movie</button>
        )}
        {mode === 'walk' && phase === 'lobby' && (
          <button type="button" data-testid="cowatch-theater-counter"
            onClick={() => setCounterOpen((v) => !v)}>
            <Popcorn size={13} strokeWidth={1.5} /> Shop
          </button>
        )}
        {mode === 'walk' && phase !== 'lobby' && (
          <button type="button" data-testid="cowatch-theater-door"
            onClick={() => apiRef.current?.toDoor()}>
            <DoorOpen size={13} strokeWidth={1.5} /> Lobby
          </button>
        )}
      </div>
      <div className="cw2-theater-enhance" role="group" aria-label="Picture enhance">
        <Sparkles size={13} strokeWidth={1.5} />
        {Object.keys(ENHANCE).map((id) => (
          <button key={id} type="button" data-testid={`cowatch-enhance-${id}`}
            className={enhance === id ? 'on' : ''} aria-pressed={enhance === id}
            onClick={() => { setEnhance(id); localStorage.setItem('cw-enhance', id); }}>
            {id === 'off' ? 'Original' : id[0].toUpperCase() + id.slice(1)}
          </button>
        ))}
      </div>
      <span className="cw2-seat-label">
        {phase === 'lobby' ? 'Screen 1 lobby' : phase === 'tunnel' ? 'Tunnel' : mode === 'seated' ? seatLabel : `${seat} seat`}
        {' · theatrical sound'}{lightsDim ? ' · lights dim' : ''}{peerCount ? ` · ${Math.min(THEATER_MAX_PEOPLE, peerCount + 1)}/${THEATER_MAX_PEOPLE} inside` : ''}
        {worn.length ? ` · wearing ${worn.join(' + ')}` : ''}
      </span>
    </div>
  );
}
