import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  createRaceState, stepRace, raceLap, racePosition, raceScore,
  trackPointAt, TRACK_POINTS, RACE,
} from './gameLogic.js';
import { postGameSync, isTypingTarget } from './builtinGames.js';

/**
 * Monsoon Circuit — original CoPlay top-down racing.
 * Three laps of a rain-slick circuit against five AI rivals. Wet tarmac,
 * puddles, and grass that punishes shortcuts. Arrow keys / WASD to drive,
 * on-screen pedals and steering on touch. AI field seeded hourly so room
 * partners face the same rivals.
 */

const W = 960, H = 540;
const BEST_KEY = 'cogether_best_monsoon-circuit';
const hourlySeed = () => Math.floor(Date.now() / 3600000) * 2246822519 % 2147483647;

function drawCar(ctx, x, y, angle, color, isPlayer, label) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(2, 4, 24, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14141c'; // wheels
  for (const [wx, wy] of [[13, -13], [13, 9], [-15, -13], [-15, 9]]) {
    ctx.fillRect(wx, wy, 10, 5);
  }
  ctx.fillStyle = color; // body
  ctx.beginPath();
  ctx.roundRect(-23, -12, 46, 24, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; // racing stripe
  ctx.fillRect(-23, -3, 46, 6);
  ctx.fillStyle = '#101828'; // cockpit
  ctx.beginPath(); ctx.roundRect(-6, -8, 16, 16, 5); ctx.fill();
  ctx.fillStyle = color; // spoiler
  ctx.fillRect(-26, -14, 6, 28);
  if (isPlayer) {
    ctx.strokeStyle = '#FFE500'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(-26, -15, 52, 30, 9); ctx.stroke();
  }
  ctx.restore();
  if (label) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '700 12px Barlow, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y - 24);
  }
}

function drawScene(ctx, s, time) {
  const p = s.player;
  // Camera looks slightly ahead of the car.
  const camX = p.x + Math.cos(p.angle) * 46;
  const camY = p.y + Math.sin(p.angle) * 46;
  ctx.save();
  ctx.translate(W / 2 - camX, H / 2 - camY);

  // Wet grass
  ctx.fillStyle = '#1d4034';
  ctx.fillRect(camX - W / 2 - 60, camY - H / 2 - 60, W + 120, H + 120);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 60; i++) {
    const gx = ((i * 173.3) % 900) - 450;
    const gy = ((i * 291.7) % 700) - 350;
    ctx.beginPath(); ctx.ellipse(gx, gy, 46, 16, i, 0, Math.PI * 2); ctx.fill();
  }
  // Puddles
  ctx.fillStyle = 'rgba(150,200,255,0.28)';
  for (let i = 0; i < 26; i++) {
    const gx = ((i * 211.9) % 860) - 430;
    const gy = ((i * 157.3) % 640) - 320;
    ctx.beginPath(); ctx.ellipse(gx, gy, 30, 10, i * 0.7, 0, Math.PI * 2); ctx.fill();
  }

  const path = () => {
    ctx.beginPath();
    TRACK_POINTS.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
  };
  // Kerbs, then tarmac, then centre dashes
  ctx.lineJoin = 'round';
  path(); ctx.strokeStyle = '#E3262E'; ctx.lineWidth = RACE.trackWidth + 14; ctx.stroke();
  path(); ctx.strokeStyle = '#f5f5f7'; ctx.lineWidth = RACE.trackWidth + 6;
  ctx.setLineDash([26, 26]); ctx.stroke(); ctx.setLineDash([]);
  path(); ctx.strokeStyle = '#2e3444'; ctx.lineWidth = RACE.trackWidth; ctx.stroke();
  path(); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
  ctx.setLineDash([18, 22]); ctx.stroke(); ctx.setLineDash([]);
  // Wet sheen
  path(); ctx.strokeStyle = 'rgba(160,210,255,0.10)'; ctx.lineWidth = RACE.trackWidth * 0.55; ctx.stroke();

  // Start/finish chequers
  const start = trackPointAt(0, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
      ctx.fillRect(-8 + r * 4, -RACE.trackWidth / 2 + c * (RACE.trackWidth / 8),
        4, RACE.trackWidth / 8);
    }
  }
  ctx.restore();

  // AI rivals, then player on top
  for (const a of s.ai) {
    const pos = trackPointAt(a.progress, a.lateral + Math.sin(a.wobble) * 5);
    drawCar(ctx, pos.x, pos.y, pos.angle, a.color, false, a.name);
  }
  drawCar(ctx, p.x, p.y, p.angle, '#FFE500', true, null);
  // Spray behind player at speed
  if (Math.abs(p.speed) > 90) {
    ctx.fillStyle = 'rgba(200,230,255,0.5)';
    for (let i = 0; i < 10; i++) {
      const back = 26 + i * 7 + Math.sin(time * 30 + i) * 4;
      const spread = Math.sin(i * 2.4 + time * 18) * (6 + i * 1.6);
      ctx.beginPath();
      ctx.arc(
        p.x - Math.cos(p.angle) * back - Math.sin(p.angle) * spread,
        p.y - Math.sin(p.angle) * back + Math.cos(p.angle) * spread,
        3.4, 0, Math.PI * 2
      );
      ctx.fill();
    }
  }
  ctx.restore();

  // Rain streaks (screen space)
  ctx.strokeStyle = 'rgba(190,220,255,0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 70; i++) {
    const x = (i * 97.3 + time * 260) % (W + 60) - 30;
    const y = (i * 61.7 + time * 640) % (H + 40) - 20;
    ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 15);
  }
  ctx.stroke();
  // Vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(4,10,16,0.5)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

const btn = {
  border: '1px solid rgba(255,229,0,0.5)', background: 'rgba(10,18,24,0.88)',
  color: '#fff', borderRadius: 999, padding: '9px 20px', fontWeight: 800,
  fontSize: 14, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
};
const pedal = {
  ...btn, width: 64, height: 64, padding: 0, fontSize: 13, borderRadius: 18,
  touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
};

const fmtTime = (t) => (t === null || t === undefined)
  ? '—'
  : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor((t % 1) * 10)}`;

export default function MonsoonCircuit({ currentUsername = 'You' }) {
  const canvasRef = useRef(null);
  const stateRef = useRef(createRaceState(hourlySeed()));
  const keysRef = useRef({ up: false, down: false, left: false, right: false });
  const phaseRef = useRef('ready'); // ready | countdown | racing | paused | finished
  const [phase, setPhaseState] = useState('ready');
  const [count, setCount] = useState(3);
  const [hud, setHud] = useState({ lap: 1, pos: 6, speed: 0, time: 0, bestLap: null, offTrack: false });
  const [result, setResult] = useState(null);
  const [best, setBest] = useState(() => {
    try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
  });
  const syncAtRef = useRef(0);

  const setPhase = (p) => { phaseRef.current = p; setPhaseState(p); };

  const start = useCallback(() => {
    stateRef.current = createRaceState(hourlySeed());
    setResult(null);
    setCount(3);
    setPhase('countdown');
    postGameSync({ score: 0 });
  }, []);

  useEffect(() => {
    if (phase !== 'countdown') return undefined;
    if (count === 0) {
      const t = setTimeout(() => setPhase('racing'), 450);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setCount((c) => c - 1), 750);
    return () => clearTimeout(t);
  }, [phase, count]);

  useEffect(() => {
    const keyMap = {
      ArrowUp: 'up', w: 'up', W: 'up',
      ArrowDown: 'down', s: 'down', S: 'down',
      ArrowLeft: 'left', a: 'left', A: 'left',
      ArrowRight: 'right', d: 'right', D: 'right',
    };
    const down = (e) => {
      if (isTypingTarget(e)) return;
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (phaseRef.current === 'racing') setPhase('paused');
        else if (phaseRef.current === 'paused') setPhase('racing');
        return;
      }
      const k = keyMap[e.key];
      if (k) { e.preventDefault(); keysRef.current[k] = true; }
      if (e.key === ' ' && (phaseRef.current === 'ready' || phaseRef.current === 'finished')) {
        e.preventDefault(); start();
      }
    };
    const up = (e) => {
      const k = keyMap[e.key];
      if (k) keysRef.current[k] = false;
    };
    const blur = () => { keysRef.current = { up: false, down: false, left: false, right: false }; };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [start]);

  useEffect(() => {
    let raf;
    let last = performance.now();
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (phaseRef.current === 'racing') {
        const events = stepRace(s, keysRef.current, dt);
        setHud({
          lap: raceLap(s), pos: racePosition(s),
          speed: Math.round(Math.abs(s.player.speed) * 0.9),
          time: s.time, bestLap: s.player.bestLap, offTrack: s.player.offTrack,
        });
        if (now - syncAtRef.current > 500) {
          syncAtRef.current = now;
          postGameSync({ score: raceScore(s) });
        }
        if (events.includes('finished')) {
          const pos = racePosition(s);
          const score = raceScore(s);
          setResult({ pos, time: s.player.finishTime, bestLap: s.player.bestLap, score });
          setPhase('finished');
          postGameSync({ score, over: true, won: pos === 1 });
          setBest((prev) => {
            const next = Math.max(prev, score);
            try { localStorage.setItem(BEST_KEY, String(next)); } catch { /* ignore */ }
            return next;
          });
        }
      }
      const canvas = canvasRef.current;
      if (canvas) drawScene(canvas.getContext('2d'), s, now / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const hold = (key) => ({
    onPointerDown: (e) => { e.preventDefault(); keysRef.current[key] = true; },
    onPointerUp: () => { keysRef.current[key] = false; },
    onPointerLeave: () => { keysRef.current[key] = false; },
    onPointerCancel: () => { keysRef.current[key] = false; },
  });

  return (
    <div style={{
      position: 'relative', width: '100%', height: '100%', minHeight: 320,
      background: '#12291f', color: '#fff', fontFamily: 'Barlow, sans-serif',
      overflow: 'hidden',
    }}>
      <canvas ref={canvasRef} width={W} height={H}
        style={{ width: '100%', height: '100%', display: 'block' }}
        aria-label="Monsoon Circuit game canvas" />
      <div style={{
        position: 'absolute', top: 10, left: 14, right: 14, display: 'flex',
        justifyContent: 'space-between', alignItems: 'flex-start',
        textShadow: '0 2px 8px rgba(0,0,0,0.85)', pointerEvents: 'none',
      }}>
        <div>
          <div style={{ fontSize: 11, letterSpacing: 2, opacity: 0.85 }}>
            LAP {hud.lap}/{RACE.laps} · POSITION
          </div>
          <div style={{ fontSize: 34, fontWeight: 900, lineHeight: 1 }}>
            P{hud.pos}<span style={{ fontSize: 16, opacity: 0.8 }}> / {RACE.aiCount + 1}</span>
          </div>
          <div style={{ fontSize: 12, opacity: 0.92 }}>
            {fmtTime(hud.time)} · best lap {fmtTime(hud.bestLap)}
            {hud.offTrack && phase === 'racing' ? ' · ⚠ OFF TRACK' : ''}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 30, fontWeight: 900, lineHeight: 1 }}>{hud.speed}</div>
          <div style={{ fontSize: 11, letterSpacing: 2, opacity: 0.85 }}>KM/H</div>
          <div style={{ fontSize: 12, opacity: 0.9 }}>Best score {best.toLocaleString()}</div>
        </div>
      </div>

      {phase === 'countdown' && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center',
          justifyContent: 'center', pointerEvents: 'none',
        }}>
          <div style={{
            fontSize: 110, fontWeight: 900, color: count === 0 ? '#34D399' : '#FFE500',
            textShadow: '0 6px 30px rgba(0,0,0,0.8)',
          }}>
            {count === 0 ? 'GO!' : count}
          </div>
        </div>
      )}

      {(phase === 'ready' || phase === 'paused' || phase === 'finished') && (
        <div style={{
          position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center',
          background: 'rgba(4,12,10,0.58)', padding: 20,
        }}>
          <div style={{ fontSize: 34, fontWeight: 900 }}>
            {phase === 'ready' && '🌧️ Monsoon Circuit'}
            {phase === 'paused' && 'Paused'}
            {phase === 'finished' && result && (result.pos === 1 ? '🏆 You win the Monsoon Cup!' : `Finished P${result.pos}`)}
          </div>
          <p style={{ margin: 0, maxWidth: 480, opacity: 0.94, fontSize: 15 }}>
            {phase === 'finished' && result
              ? `${currentUsername} · time ${fmtTime(result.time)} · best lap ${fmtTime(result.bestLap)} · score ${result.score.toLocaleString()}`
              : 'Three laps, five rivals, one very wet circuit. ↑ accelerate · ↓ brake/reverse · ← → steer. Grass and puddles are slow — keep it on the tarmac.'}
          </p>
          <button type="button" style={{ ...btn, background: '#FFE500', color: '#1D1D1F', border: 'none' }}
            onClick={() => (phase === 'paused' ? setPhase('racing') : start())}>
            {phase === 'ready' ? 'Start race' : phase === 'paused' ? 'Resume' : 'Race again'}
          </button>
        </div>
      )}

      <div style={{
        position: 'absolute', bottom: 12, left: 12, right: 12, display: 'flex',
        justifyContent: 'space-between', pointerEvents: 'none',
      }}>
        <div style={{ display: 'flex', gap: 10, pointerEvents: 'auto' }}>
          <button type="button" style={pedal} aria-label="Steer left" {...hold('left')}>◀</button>
          <button type="button" style={pedal} aria-label="Steer right" {...hold('right')}>▶</button>
        </div>
        <div style={{ display: 'flex', gap: 10, pointerEvents: 'auto' }}>
          <button type="button" style={pedal} aria-label="Brake" {...hold('down')}>BRAKE</button>
          <button type="button" style={{ ...pedal, background: 'rgba(52,211,153,0.85)', color: '#06281a' }}
            aria-label="Accelerate" {...hold('up')}>GAS</button>
        </div>
      </div>
    </div>
  );
}
