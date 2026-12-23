import React, { useCallback, useEffect, useRef, useState } from 'react';
import './CityExplore.css';

/* CoStudy city — monochrome line city the stickman physically walks through.
   Cream paper, black line, white fill. No colour, no emojis, minimal text.
   Walk: arrow keys / hold the line buttons / tap a building to walk there,
   then the enter button appears (or double-click a building to enter). */

const DISTRICTS = [
  { id: 'bedroom', label: 'HOME', x: 8, h: 46 },
  { id: 'road', label: 'ROAD', x: 22, h: 40 },
  { id: 'school', label: 'SCHOOL', x: 36, h: 52 },
  { id: 'university', label: 'UNIVERSITY', x: 50, h: 56 },
  { id: 'tech', label: 'TECH', x: 65, h: 64 },
  { id: 'hotel', label: 'HOTEL', x: 79, h: 60 },
  { id: 'employment', label: 'EMPLOYMENT', x: 92, h: 52 },
];

const ASPECT = 1200 / 620; // stage viewBox ratio
const GROUND = 532 / 620; // hero feet, as a fraction of stage height
const STORE_KEY = 'costudy-city-x';
const clampX = (v) => Math.min(97, Math.max(3, v));

function loadX() {
  try {
    const v = parseFloat(window.localStorage.getItem(STORE_KEY));
    return Number.isFinite(v) ? clampX(v) : DISTRICTS[0].x;
  } catch { return DISTRICTS[0].x; }
}

const reducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/* ---------- scenery pieces (all black line / white fill) ---------- */

function Cloud({ x, y, s = 1, cls = '' }) {
  return (
    <g className={`ce-cloud ${cls}`} transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-46 12 Q-52 -8 -30 -10 Q-24 -30 0 -28 Q10 -44 30 -34 Q52 -36 50 -14 Q66 -6 54 12 Z" />
    </g>
  );
}

function Tree({ x, s = 1, cls = '' }) {
  return (
    <g className={`ce-tree ${cls}`} transform={`translate(${x} 520) scale(${s})`}>
      <path d="M0 0 L0 -34 M0 -20 L-12 -34 M0 -24 L12 -38" />
      <circle cx="0" cy="-56" r="26" />
      <circle cx="-20" cy="-40" r="16" />
      <circle cx="20" cy="-40" r="16" />
    </g>
  );
}

function Lamp({ x }) {
  return (
    <g className="ce-lamp" transform={`translate(${x} 520)`}>
      <path d="M0 0 L0 -96 Q0 -108 14 -108" />
      <circle className="ce-lamp-bulb" cx="20" cy="-104" r="8" />
      <path d="M-8 0 L8 0" />
    </g>
  );
}

function Windows({ x, y, cols, rows, dx = 30, dy = 38, w = 16, h = 20, lit = [] }) {
  const cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    cells.push(
      <rect key={i} x={x + c * dx} y={y + r * dy} width={w} height={h} rx="2"
        className={lit.includes(i) ? 'ce-win-lit' : 'ce-win'} />,
    );
  }
  return <g>{cells}</g>;
}

function Lock({ x, y, s = 1 }) {
  return (
    <g className="ce-lock" transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-13" y="-2" width="26" height="22" rx="4" />
      <path d="M-8 -2 L-8 -10 Q-8 -20 0 -20 Q8 -20 8 -10 L8 -2" />
      <circle cx="0" cy="7" r="3" className="ce-fill" />
      <path d="M0 9 L0 14" />
    </g>
  );
}

function Buildings({ canEnd }) {
  return (
    <g className="ce-buildings">
      {/* bedroom — home with a bed in the window */}
      <g>
        <path d="M34 520 L34 402 L96 348 L158 402 L158 520" className="ce-wall" />
        <path d="M22 408 L96 340 L170 408" className="ce-roof" />
        <path d="M132 372 L132 338 L150 338 L150 388" />
        <circle className="ce-smoke ce-smoke-a" cx="141" cy="326" r="6" />
        <circle className="ce-smoke ce-smoke-b" cx="141" cy="326" r="8" />
        <rect x="48" y="424" width="62" height="58" rx="4" className="ce-win" />
        <path d="M54 468 L54 448 M54 458 L104 458 L104 468 M54 468 L104 468" />
        <circle cx="64" cy="452" r="6" />
        <path d="M74 458 Q88 448 104 458" />
        <path d="M124 520 L124 462 Q124 450 136 450 Q148 450 148 462 L148 520" />
        <circle cx="142" cy="488" r="2.6" className="ce-fill" />
      </g>

      {/* road — signpost, bus stop, traffic light, crossing */}
      <g>
        <path d="M264 520 L264 392" />
        <path d="M264 402 L316 402 L328 414 L316 426 L264 426 Z" className="ce-wall" />
        <path d="M264 436 L216 436 L204 448 L216 460 L264 460 Z" className="ce-wall" />
        <path d="M196 520 L196 452 M244 520 L244 452 M188 452 L252 452" />
        <path d="M196 486 L244 486 M206 520 L206 500 L234 500 L234 520" />
        <path d="M318 520 L318 430" />
        <rect x="306" y="368" width="24" height="64" rx="8" className="ce-wall" />
        <circle cx="318" cy="382" r="6" className="ce-light-a" />
        <circle cx="318" cy="400" r="6" />
        <circle cx="318" cy="418" r="6" className="ce-light-b" />
        <path d="M222 540 L246 540 L242 612 L218 612 Z M262 540 L286 540 L282 612 L258 612 Z M302 540 L326 540 L322 612 L298 612 Z" className="ce-crossing" />
      </g>

      {/* school — flag, clock, windows */}
      <g>
        <rect x="364" y="392" width="136" height="128" className="ce-wall" />
        <path d="M352 392 L512 392 L432 344 Z" className="ce-roof" />
        <path d="M432 344 L432 306" />
        <path className="ce-flag" d="M432 306 L466 314 L432 324 Z" />
        <circle cx="432" cy="376" r="13" className="ce-win" />
        <path d="M432 376 L432 367 M432 376 L439 380" />
        <Windows x={382} y={412} cols={2} rows={2} dx={58} lit={[1]} />
        <path d="M416 520 L416 468 Q416 454 432 454 Q448 454 448 468 L448 520" />
        <circle cx="443" cy="490" r="2.6" className="ce-fill" />
      </g>

      {/* university — pediment and columns */}
      <g>
        <path d="M520 520 L680 520 M532 520 L532 506 L668 506 L668 520" />
        <path d="M524 400 L676 400 L600 348 Z" className="ce-roof" />
        <circle cx="600" cy="384" r="9" className="ce-win" />
        <path d="M524 400 L676 400 L676 414 L524 414 Z" className="ce-wall" />
        {[544, 576, 608, 640].map((x) => (
          <g key={x}><path d={`M${x} 414 L${x} 506 M${x + 14} 414 L${x + 14} 506`} />
            <path d={`M${x - 3} 414 L${x + 17} 414 M${x - 3} 506 L${x + 17} 506`} /></g>
        ))}
        <path d="M584 506 L584 452 Q584 438 600 438 Q616 438 616 452 L616 506" />
      </g>

      {/* tech — towers, antenna, blinking beacon */}
      <g>
        <rect x="712" y="330" width="62" height="190" className="ce-wall" />
        <rect x="782" y="272" width="72" height="248" className="ce-wall" />
        <rect x="862" y="368" width="52" height="152" className="ce-wall" />
        <path d="M818 272 L818 232" />
        <circle className="ce-beacon" cx="818" cy="226" r="5" />
        <Windows x={724} y={348} cols={2} rows={4} dx={26} dy={40} w={14} h={18} lit={[0, 5]} />
        <Windows x={796} y={292} cols={2} rows={5} dx={30} dy={42} w={16} h={20} lit={[2, 7]} />
        <Windows x={874} y={386} cols={1} rows={3} dy={40} w={16} h={18} lit={[1]} />
        <path d="M802 520 L802 478 L834 478 L834 520 M818 478 L818 520" />
      </g>

      {/* hotel — tall block, awning, lit windows */}
      <g>
        <rect x="892" y="300" width="112" height="220" className="ce-wall" />
        <path d="M882 300 L1014 300" className="ce-roof" />
        <Windows x={908} y={322} cols={3} rows={3} dx={32} dy={42} lit={[0, 4, 8]} />
        <path d="M920 452 L976 452 L986 478 L910 478 Z" className="ce-wall" />
        <path d="M934 454 L930 476 M948 454 L948 478 M962 454 L966 476" />
        <path d="M932 520 L932 478 L964 478 L964 520 M948 478 L948 520" />
        <circle cx="942" cy="500" r="2.4" className="ce-fill" />
        <circle cx="954" cy="500" r="2.4" className="ce-fill" />
      </g>

      {/* employment — job / startup doors, locked until the ending opens */}
      <g>
        <rect x="1032" y="372" width="144" height="148" className="ce-wall" />
        <path d="M1020 372 L1188 372" className="ce-roof" />
        <Windows x={1052} y={392} cols={4} rows={1} dx={32} w={16} h={20} lit={[1, 3]} />
        <path d="M1052 520 L1052 448 L1096 448 L1096 520" />
        <path d="M1112 520 L1112 448 L1156 448 L1156 520" />
        <text x="1074" y="440" className="ce-door-label">JOB</text>
        <text x="1134" y="440" className="ce-door-label">STARTUP</text>
        <circle cx="1089" cy="486" r="2.6" className="ce-fill" />
        <circle cx="1119" cy="486" r="2.6" className="ce-fill" />
        {!canEnd && (<><Lock x={1074} y={482} /><Lock x={1134} y={482} /></>)}
      </g>
    </g>
  );
}

function Scene({ canEnd }) {
  const dashes = Array.from({ length: 16 }, (_, i) => i * 96);
  const skyline = [40, 150, 300, 470, 640, 820, 980, 1100];
  return (
    <svg className="ce-svg" viewBox="0 0 1200 620" preserveAspectRatio="none" aria-hidden="true">
      {/* sun with slowly turning rays */}
      <g className="ce-sun" transform="translate(1086 92)">
        <g className="ce-sun-rays">
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d="M0 -52 L0 -68" transform={`rotate(${i * 45})`} />
          ))}
        </g>
        <circle r="38" className="ce-sun-face" />
        <circle cx="-12" cy="-6" r="3" className="ce-fill" />
        <circle cx="12" cy="-6" r="3" className="ce-fill" />
        <path d="M-12 8 Q0 18 12 8" />
      </g>
      <Cloud x={210} y={86} cls="ce-cloud-a" />
      <Cloud x={560} y={60} s={0.75} cls="ce-cloud-b" />
      <Cloud x={860} y={118} s={0.9} cls="ce-cloud-c" />
      <g className="ce-birds">
        <path d="M0 0 Q7 -7 14 0 Q21 -7 28 0" />
        <path d="M44 16 Q50 10 56 16 Q62 10 68 16" />
      </g>

      {/* far skyline, faint line only */}
      <g className="ce-skyline">
        {skyline.map((x, i) => (
          <rect key={x} x={x} y={520 - 150 - (i % 3) * 46} width="86"
            height={150 + (i % 3) * 46} />
        ))}
      </g>

      <Buildings canEnd={canEnd} />
      <Tree x={182} s={0.9} />
      <Tree x={342} cls="ce-tree-b" />
      <Tree x={702} s={0.85} />
      <Tree x={1022} s={0.8} cls="ce-tree-b" />
      <Lamp x={196} />
      <Lamp x={516} />
      <Lamp x={884} />

      {/* sidewalk + road */}
      <path d="M0 520 L1200 520" className="ce-ground" />
      <rect x="0" y="532" width="1200" height="88" className="ce-road" />
      <g className="ce-dashes">
        {dashes.map((x) => <rect key={x} x={x} y="570" width="52" height="7" rx="3.5" />)}
      </g>

      {/* little line car driving the road */}
      <g className="ce-car">
        <path d="M0 596 L6 578 Q8 570 18 569 L34 552 Q38 546 48 546 L84 546 Q94 546 100 553 L112 569 L126 572 Q134 574 134 584 L134 596" />
        <path d="M40 569 L50 554 L78 554 L92 569 Z M64 554 L64 569" />
        <circle cx="30" cy="596" r="11" className="ce-wheel" />
        <circle cx="104" cy="596" r="11" className="ce-wheel" />
        <circle cx="30" cy="596" r="3" className="ce-fill" />
        <circle cx="104" cy="596" r="3" className="ce-fill" />
      </g>
    </svg>
  );
}

/* ---------- the hero ---------- */

function Hero({ walking, facing }) {
  return (
    <svg className={`ce-hero-svg${walking ? ' is-walking' : ''}`} viewBox="0 0 80 120" aria-hidden="true">
      <g transform={`translate(40 0) scale(${facing} 1)`}>
        <g className="ce-hero-bob">
          <rect x="-26" y="46" width="15" height="24" rx="6" className="ce-hero-bag" />
          <path className="ce-limb ce-arm-back" d="M0 52 L-16 72" />
          <path className="ce-limb ce-leg-back" d="M0 80 L-13 112" />
          <path d="M0 42 L0 80" />
          <path className="ce-limb ce-leg-front" d="M0 80 L13 112" />
          <path className="ce-limb ce-arm-front" d="M0 52 L16 72" />
          <circle cx="0" cy="24" r="17" className="ce-hero-head" />
          <path d="M-17 18 Q0 2 17 18 L26 21" />
          <circle cx="-6" cy="23" r="2" className="ce-fill" />
          <circle cx="6" cy="23" r="2" className="ce-fill" />
          <path d="M-6 31 Q0 36 6 31" />
        </g>
      </g>
    </svg>
  );
}

/* ---------- main ---------- */

export default function CityExplore({
  wallet = 0, heroLabel = '', progressPct = 0,
  canEnd = false, onDistrict, onBack,
}) {
  const [x, setX] = useState(loadX);
  const [facing, setFacing] = useState(1);
  const [walking, setWalking] = useState(false);
  const [holding, setHolding] = useState(false);
  const [walkMs, setWalkMs] = useState(0);
  const [stage, setStage] = useState({ w: 1200, h: 620 });

  const wrapRef = useRef(null);
  const xRef = useRef(x);
  const rafRef = useRef(0);
  const timerRef = useRef(0);
  const holdRef = useRef(null); // { dir, since, fromX }

  const pct = Math.min(100, Math.max(0, Number(progressPct) || 0));
  const near = DISTRICTS.find((d) => Math.abs(d.x - x) <= 4.2) || null;
  const nearLocked = near?.id === 'employment' && !canEnd;

  /* fit the stage inside whatever space we get — never overflow */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const fit = () => {
      const { width, height } = el.getBoundingClientRect();
      const w = Math.max(280, Math.min(width, height * ASPECT));
      setStage({ w, h: w / ASPECT });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* persist where the hero stands */
  useEffect(() => {
    xRef.current = x;
    const t = setTimeout(() => {
      try { window.localStorage.setItem(STORE_KEY, String(Math.round(x * 10) / 10)); } catch { /* private mode */ }
    }, 150);
    return () => clearTimeout(t);
  }, [x]);

  const stopWalk = useCallback(() => {
    clearTimeout(timerRef.current);
    cancelAnimationFrame(rafRef.current);
    holdRef.current = null;
    setWalking(false);
    setHolding(false);
  }, []);

  useEffect(() => stopWalk, [stopWalk]);

  const walkTo = useCallback((target) => {
    const to = clampX(target);
    const dist = Math.abs(to - xRef.current);
    if (dist < 0.4) { setWalking(false); return; }
    setFacing(to > xRef.current ? 1 : -1);
    const ms = reducedMotion() ? 0 : Math.min(2600, Math.max(280, dist * 30));
    setWalkMs(ms);
    setHolding(false);
    setWalking(true);
    setX(to);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setWalking(false), ms + 30);
  }, []);

  /* hold-to-walk (keys + on-screen buttons); a short tap steps instead */
  const startHold = useCallback((dir) => {
    if (holdRef.current) return;
    clearTimeout(timerRef.current);
    holdRef.current = { dir, since: performance.now(), fromX: xRef.current };
    setFacing(dir);
    setHolding(true);
    setWalking(true);
    let last = performance.now();
    const step = (now) => {
      const hold = holdRef.current;
      if (!hold) return;
      const dt = Math.min(50, now - last) / 1000;
      last = now;
      setX((prev) => clampX(prev + hold.dir * 26 * dt));
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  }, []);

  const endHold = useCallback(() => {
    const hold = holdRef.current;
    if (!hold) return;
    const tapped = performance.now() - hold.since < 200
      && Math.abs(xRef.current - hold.fromX) < 1.6;
    stopWalk();
    if (tapped) walkTo(hold.fromX + hold.dir * 7);
  }, [stopWalk, walkTo]);

  const enter = useCallback((id) => {
    if (id === 'employment' && !canEnd) return;
    stopWalk();
    onDistrict?.(id);
  }, [canEnd, onDistrict, stopWalk]);

  useEffect(() => {
    const down = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (!e.repeat) startHold(e.key === 'ArrowLeft' ? -1 : 1);
      } else if (e.key === 'Enter' && near && !walking
        && !/BUTTON|INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) {
        enter(near.id);
      }
    };
    const up = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') endHold();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [startHold, endHold, enter, near, walking]);

  const heroW = Math.min(92, Math.max(44, stage.w * 0.075));
  const heroLeft = (x / 100) * stage.w;

  const holdProps = (dir) => ({
    onPointerDown: (e) => { e.preventDefault(); startHold(dir); },
    onPointerUp: endHold,
    onPointerLeave: endHold,
    onPointerCancel: endHold,
    onContextMenu: (e) => e.preventDefault(),
  });

  return (
    <div className="ce-root" data-testid="costudy-city">
      <div className="ce-progress" aria-hidden="true">
        <div className="ce-progress-fill" style={{ transform: `scaleX(${pct / 100})` }} />
      </div>

      <header className="ce-top">
        <button type="button" className="ce-line-btn" onClick={onBack} aria-label="Back">
          <span aria-hidden="true">←</span> back
        </button>
        <div className="ce-wallet" aria-label={`Wallet ${wallet} rupees`}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><path d="M8.5 8h7M8.5 11h7M9 8c4.5 0 4.5 5 0 5l5.5 4" />
          </svg>
          <b>{Number(wallet || 0).toLocaleString('en-IN')}</b>
        </div>
        <span className="ce-pct">{Math.round(pct)}%</span>
      </header>

      <div className="ce-wrap" ref={wrapRef}>
        <div className="ce-stage" style={{ width: stage.w, height: stage.h }}>
          <Scene canEnd={canEnd} />

          {DISTRICTS.map((d) => (
            <button
              key={d.id}
              type="button"
              data-district={d.id}
              className={`ce-district${near?.id === d.id ? ' is-near' : ''}`}
              style={{
                left: `${d.x}%`,
                height: `${d.h}%`,
                bottom: `${(1 - 520 / 620) * 100}%`,
              }}
              aria-label={`${d.label.toLowerCase()}${d.id === 'employment' && !canEnd ? ' (locked)' : ''}`}
              onClick={() => walkTo(d.x)}
              onDoubleClick={() => enter(d.id)}
            >
              <span className="ce-sign">
                {d.label}
                {d.id === 'employment' && !canEnd && (
                  <svg className="ce-sign-lock" viewBox="-16 -24 32 46" aria-hidden="true">
                    <rect x="-13" y="-2" width="26" height="22" rx="4" />
                    <path d="M-8 -2 L-8 -10 Q-8 -20 0 -20 Q8 -20 8 -10 L8 -2" />
                    <circle cx="0" cy="7" r="3" className="ce-fill" />
                  </svg>
                )}
              </span>
            </button>
          ))}

          <div
            className="ce-hero"
            style={{
              width: heroW,
              bottom: stage.h * (1 - GROUND),
              transform: `translateX(${heroLeft - heroW / 2}px)`,
              transitionDuration: holding ? '0ms' : `${walkMs}ms`,
            }}
          >
            {heroLabel && <span className="ce-hero-label">{heroLabel}</span>}
            <span className={`ce-hero-shadow${walking ? ' is-walking' : ''}`} aria-hidden="true" />
            <Hero walking={walking} facing={facing} />
          </div>

          {near && !walking && (
            <button
              type="button"
              data-testid="costudy-city-enter"
              className={`ce-enter${nearLocked ? ' is-locked' : ''}`}
              style={{ left: `${Math.min(86, Math.max(14, x))}%` }}
              disabled={nearLocked}
              onClick={() => enter(near.id)}
            >
              {nearLocked ? 'locked' : `enter ${near.label.toLowerCase()}`}
              {!nearLocked && <span aria-hidden="true"> →</span>}
            </button>
          )}
        </div>
      </div>

      <footer className="ce-controls">
        <button type="button" className="ce-walk-btn" aria-label="Walk left" {...holdProps(-1)}>
          <span aria-hidden="true">←</span>
        </button>
        <span className="ce-hint">walk · tap a building · double-tap to enter</span>
        <button type="button" className="ce-walk-btn" aria-label="Walk right" {...holdProps(1)}>
          <span aria-hidden="true">→</span>
        </button>
      </footer>
    </div>
  );
}
