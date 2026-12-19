import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ELEMENTS, ELEMENT_LIST, PRIMAL_IDS, createKindredState, kindredCombine,
  kindredHint, kindredProgress, kindredShareText, hourlySeed, KINDRED,
} from './wave5Logic.js';
import { postGameSync } from './builtinGames.js';
import { useBestScore } from './wave3Shared.jsx';
import { ParticleBurst, copyResult, isMuted, shakeEl, sfx, toggleMuted, muteBtnStyle } from './juice.jsx';

/**
 * Kindred Elements — original CoPlay discovery game.
 * Tap two elements to combine them; 50 discoveries hide in the tree,
 * from Steam to Dawn. The collection persists between visits, while
 * three hourly "Kindred goals" reset for everyone — room partners race
 * to discover the same three things first. Score syncs to the room.
 */

const STORE_KEY = 'cogether_kindred_collection';

function loadCollection() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((id) => ELEMENTS[id]) : [];
  } catch { return []; }
}

const FREDOKA = "'Fredoka','Barlow',sans-serif";
const INK = '#2f5d46';
const SOFT_INK = '#5c8271';

const pastelBtn = {
  border: '2px solid rgba(255,255,255,0.95)',
  background: 'linear-gradient(180deg,#ffffff,#dff2e4)',
  color: INK, borderRadius: 999, padding: '9px 20px', fontWeight: 600,
  fontSize: 14, cursor: 'pointer', fontFamily: FREDOKA,
  boxShadow: '0 7px 18px rgba(74,124,96,0.24), inset 0 1px 0 rgba(255,255,255,1)',
};
const statPill = {
  display: 'inline-flex', alignItems: 'center', gap: 7,
  background: 'rgba(255,255,255,0.82)', border: '2px solid rgba(255,255,255,0.95)',
  borderRadius: 999, padding: '5px 15px', color: SOFT_INK, fontWeight: 500,
  boxShadow: '0 6px 16px rgba(74,124,96,0.18), inset 0 1px 0 rgba(255,255,255,1)',
};

/** Layered SVG motif per element family — glossy drawn art, no emoji. */
function Motif({ motif, hue }) {
  const c = `hsl(${hue} 96% 94%)`;
  const m = `hsl(${hue} 88% 76%)`;
  const d = `hsl(${hue} 62% 42%)`;
  const paths = {
    flame: <path d="M50 12 C62 34 76 44 76 64 a26 26 0 1 1 -52 0 C24 46 40 34 50 12Z" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
    drop: <path d="M50 10 C60 32 76 46 76 64 a26 26 0 1 1 -52 0 C24 46 40 32 50 10Z" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
    rock: <polygon points="22,74 34,34 58,22 80,44 74,76" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
    wind: <g fill="none" stroke={c} strokeWidth="8" strokeLinecap="round"><path d="M16 38 H62 a12 12 0 1 0 -12 -12" /><path d="M10 58 H74 a12 12 0 1 1 -12 12" /></g>,
    cloud: <g fill={c} stroke={d} strokeWidth="4"><circle cx="38" cy="60" r="18" /><circle cx="60" cy="48" r="22" /><rect x="24" y="56" width="56" height="20" rx="10" /></g>,
    spark: <polygon points="50,8 60,40 92,50 60,60 50,92 40,60 8,50 40,40" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
    bolt: <polygon points="56,6 26,56 46,56 40,94 76,40 54,40" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
    dots: <g fill={c} stroke={d} strokeWidth="3"><circle cx="32" cy="36" r="11" /><circle cx="64" cy="30" r="8" /><circle cx="52" cy="60" r="13" /><circle cx="28" cy="70" r="7" /><circle cx="74" cy="68" r="9" /></g>,
    gem: <polygon points="50,14 82,42 50,88 18,42" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
    wave: <g fill="none" stroke={c} strokeWidth="9" strokeLinecap="round"><path d="M8 40 Q26 22 44 40 T80 40 T116 40" transform="scale(0.82)" /><path d="M8 68 Q26 50 44 68 T80 68 T116 68" transform="scale(0.82)" /></g>,
    leaf: <path d="M78 16 C40 20 20 44 22 82 C60 80 80 54 78 16Z" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
    arc: <g fill="none" strokeWidth="10" strokeLinecap="round"><path d="M14 82 A42 42 0 0 1 86 82" stroke="#f7a8a8" /><path d="M26 82 A30 30 0 0 1 74 82" stroke="#f9d976" /><path d="M38 82 A18 18 0 0 1 62 82" stroke="#8ec9ee" /></g>,
    house: <g fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round"><polygon points="50,14 86,48 74,48 74,84 26,84 26,48 14,48" /><rect x="43" y="60" width="15" height="24" rx="3" fill={m} /></g>,
    sun: <g stroke={c} strokeWidth="8" strokeLinecap="round"><circle cx="50" cy="50" r="20" fill={c} stroke={d} strokeWidth="4" />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return <line key={a} x1={50 + Math.cos(r) * 28} y1={50 + Math.sin(r) * 28} x2={50 + Math.cos(r) * 40} y2={50 + Math.sin(r) * 40} />; })}</g>,
    moon: <path d="M68 12 A40 40 0 1 0 68 88 A32 32 0 1 1 68 12Z" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
  };
  return (
    <svg viewBox="0 0 100 100" width="42" height="42" aria-hidden="true"
      style={{ filter: `drop-shadow(0 3px 4px hsl(${hue} 60% 38% / 0.4))` }}>
      {paths[motif] || paths.spark}
      <ellipse cx="38" cy="30" rx="13" ry="7" fill="rgba(255,255,255,0.55)" transform="rotate(-24 38 30)" />
    </svg>
  );
}

/** Cute elemental mascots from the cover: flame, drop, leaf-sprout, cloud. */
function Mascots() {
  const face = (x, y) => (
    <g key={`${x}-${y}`}>
      <circle cx={x - 6} cy={y} r="2.4" fill="#3c4a42" />
      <circle cx={x + 6} cy={y} r="2.4" fill="#3c4a42" />
      <path d={`M${x - 3.5} ${y + 4.5} Q${x} ${y + 8} ${x + 3.5} ${y + 4.5}`} fill="none" stroke="#3c4a42" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx={x - 12} cy={y + 5} rx="4.4" ry="2.8" fill="#ffb7c9" opacity="0.85" />
      <ellipse cx={x + 12} cy={y + 5} rx="4.4" ry="2.8" fill="#ffb7c9" opacity="0.85" />
    </g>
  );
  return (
    <svg viewBox="0 0 300 118" width="min(252px,58vw)" aria-hidden="true"
      style={{ display: 'block', filter: 'drop-shadow(0 10px 14px rgba(74,124,96,0.25))' }}>
      <defs>
        <radialGradient id="ke-flame" cx="38%" cy="30%"><stop offset="0%" stopColor="#fff0dd" /><stop offset="55%" stopColor="#ffc49a" /><stop offset="100%" stopColor="#ff9d76" /></radialGradient>
        <radialGradient id="ke-drop" cx="38%" cy="28%"><stop offset="0%" stopColor="#e8f7ff" /><stop offset="55%" stopColor="#a9dcf2" /><stop offset="100%" stopColor="#74bcd9" /></radialGradient>
        <radialGradient id="ke-leaf" cx="38%" cy="28%"><stop offset="0%" stopColor="#eef9e2" /><stop offset="55%" stopColor="#b7e6b0" /><stop offset="100%" stopColor="#7fc98a" /></radialGradient>
        <radialGradient id="ke-cloud" cx="38%" cy="28%"><stop offset="0%" stopColor="#ffffff" /><stop offset="100%" stopColor="#e3eef2" /></radialGradient>
        <radialGradient id="ke-canopy" cx="38%" cy="26%"><stop offset="0%" stopColor="#d9f2d9" /><stop offset="100%" stopColor="#93d3a4" /></radialGradient>
      </defs>
      {/* blossom tree */}
      <path d="M222 108 C224 84 220 66 210 50 M224 82 C236 68 246 60 256 54" fill="none" stroke="#b08968" strokeWidth="9" strokeLinecap="round" />
      <g fill="url(#ke-canopy)">
        <circle cx="196" cy="42" r="27" /><circle cx="230" cy="28" r="32" /><circle cx="262" cy="44" r="26" />
        <circle cx="214" cy="52" r="24" /><circle cx="248" cy="56" r="22" />
      </g>
      <g fill="#f6c6d8">
        <circle cx="204" cy="30" r="10" /><circle cx="252" cy="34" r="11" /><circle cx="230" cy="52" r="9" /><circle cx="270" cy="54" r="8" />
      </g>
      <g fill="#fff">
        <circle cx="218" cy="22" r="3.4" /><circle cx="244" cy="44" r="3" /><circle cx="196" cy="50" r="3" />
      </g>
      <g fill="#ffb7c9">
        <circle cx="238" cy="18" r="4.6" /><circle cx="262" cy="60" r="4.2" /><circle cx="210" cy="62" r="4" />
      </g>
      {/* flame */}
      <g className="ke-bob">
        <path d="M46 22 C58 42 72 52 72 74 a27 27 0 1 1 -54 0 C18 54 34 40 46 22Z" fill="url(#ke-flame)" />
        <ellipse cx="36" cy="52" rx="8" ry="13" fill="rgba(255,255,255,0.5)" transform="rotate(-18 36 52)" />
        {face(45, 72)}
      </g>
      {/* drop */}
      <g className="ke-bob ke-bob-2">
        <path d="M112 34 C122 54 136 66 136 84 a24 24 0 1 1 -48 0 C88 66 102 54 112 34Z" fill="url(#ke-drop)" />
        <ellipse cx="102" cy="70" rx="6.5" ry="11" fill="rgba(255,255,255,0.6)" transform="rotate(-18 102 70)" />
        {face(112, 84)}
      </g>
      {/* leaf sprout */}
      <g className="ke-bob ke-bob-3">
        <circle cx="168" cy="82" r="27" fill="url(#ke-leaf)" />
        <path d="M168 58 C182 40 202 38 208 40 C206 56 192 66 174 64Z" fill="#7fc98a" />
        <path d="M172 60 C184 50 196 44 205 42" fill="none" stroke="#4a7c60" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="156" cy="68" rx="8" ry="6" fill="rgba(255,255,255,0.5)" transform="rotate(-24 156 68)" />
        {face(168, 82)}
      </g>
      {/* cloud */}
      <g className="ke-bob ke-bob-4">
        <g fill="url(#ke-cloud)">
          <circle cx="238" cy="90" r="17" /><circle cx="258" cy="80" r="21" /><circle cx="278" cy="90" r="15" />
          <rect x="226" y="86" width="62" height="20" rx="10" />
        </g>
        <ellipse cx="246" cy="76" rx="10" ry="5" fill="rgba(255,255,255,0.85)" transform="rotate(-16 246 76)" />
        {face(257, 90)}
      </g>
      {/* ground flowers */}
      <g>
        {[[24, 108], [82, 112], [146, 110], [206, 112], [288, 108]].map(([x, y], i) => (
          <g key={x}>
            <circle cx={x} cy={y} r="3.6" fill={['#ffd6e7', '#fff3b0', '#ffffff', '#ffd6e7', '#fff3b0'][i]} />
            <circle cx={x} cy={y} r="1.5" fill="#f9c86e" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** Gentle drifting petals / sparkles behind the board. */
const PETALS = Array.from({ length: 22 }, (_, i) => ({
  left: `${(i * 43.7) % 100}%`,
  top: `${(i * 29.3) % 100}%`,
  size: 5 + (i % 4) * 2.5,
  delay: `${(i % 9) * 0.9}s`,
  dur: `${9 + (i % 5) * 2.4}s`,
  color: ['#f6c6d8', '#ffffff', '#ffe9a8', '#b7e6c8', '#a9dcf2'][i % 5],
  round: i % 3 !== 0,
}));

function ElementOrb({ el, selected, isGoal, isNew, onTap }) {
  return (
    <button
      type="button"
      onClick={() => onTap(el.id)}
      aria-label={`${el.name}${isGoal ? ', hourly goal' : ''}`}
      className={isNew ? 'ke-pop' : undefined}
      style={{
        position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center',
        gap: 3, padding: '12px 5px 10px', borderRadius: 24, cursor: 'pointer',
        border: selected ? '3px solid #2fae8f' : '2px solid rgba(255,255,255,0.95)',
        background: `linear-gradient(165deg, hsl(${el.hue} 92% 96%) 0%, hsl(${el.hue} 85% 87%) 55%, hsl(${el.hue} 78% 76%) 100%)`,
        boxShadow: selected
          ? `0 14px 30px hsl(${el.hue} 65% 45% / 0.42), 0 0 0 5px hsl(${el.hue} 85% 82% / 0.65), inset 0 1px 0 rgba(255,255,255,1)`
          : `0 9px 20px hsl(${el.hue} 55% 45% / 0.26), inset 0 1px 0 rgba(255,255,255,1), inset 0 -8px 14px hsl(${el.hue} 70% 62% / 0.28)`,
        color: INK, fontFamily: FREDOKA,
        transform: selected ? 'translateY(-4px) scale(1.07)' : 'scale(1)',
        transition: 'transform 160ms cubic-bezier(.34,1.56,.64,1), box-shadow 160ms ease',
      }}
    >
      <span style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 62, height: 62, borderRadius: '50%', position: 'relative',
        background: `radial-gradient(circle at 34% 26%, hsl(${el.hue} 96% 92%) 0%, hsl(${el.hue} 90% 74%) 42%, hsl(${el.hue} 78% 56%) 100%)`,
        boxShadow: `0 8px 16px hsl(${el.hue} 65% 42% / 0.38), inset 0 2px 3px rgba(255,255,255,0.95), inset 0 -7px 12px hsl(${el.hue} 70% 40% / 0.35)`,
        border: '2px solid rgba(255,255,255,0.85)',
      }}>
        <Motif motif={el.motif} hue={el.hue} />
        <span aria-hidden="true" style={{
          position: 'absolute', top: 5, left: 11, width: 20, height: 11,
          borderRadius: '50%', background: 'rgba(255,255,255,0.75)',
          transform: 'rotate(-24deg)', pointerEvents: 'none',
        }} />
      </span>
      <span style={{ fontWeight: 600, fontSize: 14.5, lineHeight: 1.1, color: `hsl(${el.hue} 45% 27%)` }}>{el.name}</span>
      <span style={{
        fontSize: 10, fontWeight: 600, letterSpacing: 0.6, color: `hsl(${el.hue} 42% 38%)`,
        background: 'rgba(255,255,255,0.72)', borderRadius: 999, padding: '1px 8px',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,1)',
      }}>{el.tier === 0 ? 'primal' : `tier ${el.tier}`}</span>
      {isGoal && (
        <span style={{
          position: 'absolute', top: -9, right: -6, color: '#7a5410',
          background: 'linear-gradient(180deg,#fff3b0,#f9d976)',
          fontSize: 10, fontWeight: 700, letterSpacing: 0.6, borderRadius: 999, padding: '3px 9px',
          border: '2px solid rgba(255,255,255,0.95)',
          boxShadow: '0 5px 12px rgba(190,140,30,0.35)',
        }}>GOAL</span>
      )}
      {isNew && (
        <span style={{
          position: 'absolute', top: -9, left: -6, color: '#14532d',
          background: 'linear-gradient(180deg,#c9f2d8,#8fe0b8)',
          fontSize: 10, fontWeight: 700, letterSpacing: 0.6, borderRadius: 999, padding: '3px 9px',
          border: '2px solid rgba(255,255,255,0.95)',
          boxShadow: '0 5px 12px rgba(47,174,143,0.38)',
        }}>NEW</span>
      )}
    </button>
  );
}

export default function KindredElements() {
  const stateRef = useRef(null);
  if (!stateRef.current) {
    stateRef.current = createKindredState(hourlySeed(), loadCollection());
  }
  const state = stateRef.current;
  const [picked, setPicked] = useState([]);
  const [message, setMessage] = useState('Tap two elements to combine them. Ember + Rain is a classic…');
  const [burst, setBurst] = useState(0);
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [mutedUi, setMutedUi] = useState(isMuted());
  const [, setTick] = useState(0);
  const [best, recordBest] = useBestScore('cogether_best_kindred-elements');
  const trayRef = useRef(null);

  const progress = kindredProgress(state);
  const owned = useMemo(() => {
    const list = state.discovered.map((id) => ELEMENTS[id]);
    const q = search.trim().toLowerCase();
    return list
      .filter((el) => !q || el.name.toLowerCase().includes(q))
      .sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, state.discovered.length]);

  useEffect(() => { postGameSync({ score: state.score }); }, [state.score]);

  const persist = () => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state.discovered)); } catch { /* ignore */ }
  };

  const tap = (id) => {
    sfx.blip(ELEMENTS[id].tier + 1);
    if (picked.length === 0) {
      setPicked([id]);
      return;
    }
    // Second tap combines — including the same element twice (brick+brick).
    const [a, b] = [picked[0], id];
    const out = kindredCombine(state, a, b);
    setPicked([]);
    setTick((t) => t + 1);
    if (!out.result) {
      sfx.buzz();
      shakeEl(trayRef.current);
      setMessage(`${ELEMENTS[a].name} + ${ELEMENTS[b].name}… nothing happens. Yet. (${state.duds} duds so far)`);
      return;
    }
    const el = ELEMENTS[out.result];
    if (out.isNew) {
      persist();
      recordBest(state.score);
      setBurst((n) => n + 1);
      sfx.chime(el.tier);
      if (out.goal) sfx.fanfare();
      setMessage(`Discovered ${el.name}! ${el.blurb} (+${out.points}${out.goal ? ', hourly goal!' : ''})`);
      postGameSync({
        score: state.score,
        board: `${state.discovered.length}/${ELEMENT_LIST.length} discovered · latest ${el.name}`,
        over: progress.goalsComplete || out.goal && state.goalsDone.length >= state.goals.length,
        won: state.goalsDone.length >= state.goals.length,
      });
    } else {
      sfx.pop(el.tier);
      setMessage(`${ELEMENTS[a].name} + ${ELEMENTS[b].name} = ${el.name} (already in your collection)`);
      if (out.goal) {
        setBurst((n) => n + 1);
        sfx.fanfare();
        setMessage(`Hourly goal complete: ${el.name}! (+${out.points})`);
      }
    }
  };

  const hint = () => {
    const h = kindredHint(state);
    setTick((t) => t + 1);
    if (!h) {
      setMessage('No makeable discoveries left with what you own — the tree is yours.');
      return;
    }
    sfx.whoosh();
    setMessage(`Hint (−${KINDRED.hintCost}): ${h.text}`);
  };

  const share = async () => {
    const ok = await copyResult(kindredShareText(state));
    setCopied(ok);
    setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div style={{
      position: 'relative', width: '100%', height: '100%', minHeight: 340,
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'flex-start', gap: 13, padding: 16, boxSizing: 'border-box',
      color: INK, fontFamily: FREDOKA, overflowY: 'auto', overflowX: 'hidden',
      background:
        'radial-gradient(circle at 12% 0%, rgba(255,214,231,0.75), rgba(255,214,231,0) 42%),'
        + 'radial-gradient(circle at 88% 6%, rgba(169,220,242,0.8), rgba(169,220,242,0) 46%),'
        + 'radial-gradient(circle at 50% 108%, rgba(167,227,186,0.9), rgba(167,227,186,0) 55%),'
        + 'linear-gradient(180deg,#fdf6ec 0%,#fdeedd 34%,#e4f4e4 72%,#d3ecd9 100%)',
    }}>
      <style>{`
        @keyframes ke-drift { 0% { transform: translate3d(0,0,0) rotate(0deg); opacity: .0; }
          12% { opacity: .85; } 88% { opacity: .7; }
          100% { transform: translate3d(-26px,54px,0) rotate(160deg); opacity: 0; } }
        @keyframes ke-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
        @keyframes ke-pop { 0% { transform: scale(.55); } 55% { transform: scale(1.13); } 100% { transform: scale(1); } }
        @keyframes ke-traypop { 0% { transform: scale(.97); } 55% { transform: scale(1.025); } 100% { transform: scale(1); } }
        .ke-petal { animation: ke-drift linear infinite; }
        .ke-bob { animation: ke-bob 3.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
        .ke-bob-2 { animation-delay: .55s; } .ke-bob-3 { animation-delay: 1.1s; } .ke-bob-4 { animation-delay: 1.65s; }
        .ke-pop { animation: ke-pop .55s cubic-bezier(.34,1.56,.64,1); }
        .ke-traypop { animation: ke-traypop .5s cubic-bezier(.34,1.56,.64,1); }
        @media (prefers-reduced-motion: reduce) {
          .ke-petal, .ke-bob, .ke-pop, .ke-traypop { animation: none; }
        }
      `}</style>

      {/* rolling hills + drifting petals, behind everything */}
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        <div style={{
          position: 'absolute', left: '-18%', bottom: -120, width: '75%', height: 240,
          borderRadius: '50%', background: 'radial-gradient(circle at 50% 0%, #cdeed3, #a7e3ba)',
          opacity: 0.75,
        }} />
        <div style={{
          position: 'absolute', right: '-22%', bottom: -150, width: '80%', height: 260,
          borderRadius: '50%', background: 'radial-gradient(circle at 50% 0%, #d8f2dc, #93d3a4)',
          opacity: 0.7,
        }} />
        {PETALS.map((pt, i) => (
          <span key={i} className="ke-petal" style={{
            position: 'absolute', left: pt.left, top: pt.top,
            width: pt.size, height: pt.round ? pt.size : pt.size * 0.62,
            borderRadius: pt.round ? '50%' : '80% 4px 80% 4px',
            background: pt.color, opacity: 0,
            boxShadow: '0 2px 6px rgba(74,124,96,0.22)',
            animationDelay: pt.delay, animationDuration: pt.dur,
          }} />
        ))}
      </div>

      <div style={{
        position: 'relative', zIndex: 1, width: 'min(94vw, 640px)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 13,
      }}>
        {/* header card with cover mascots */}
        <div style={{
          width: '100%', boxSizing: 'border-box', borderRadius: 30, padding: '16px 20px 10px',
          background: 'linear-gradient(160deg, rgba(255,255,255,0.92), rgba(255,248,238,0.78) 55%, rgba(227,244,231,0.85))',
          border: '2px solid rgba(255,255,255,0.98)',
          boxShadow: '0 18px 40px rgba(74,124,96,0.24), inset 0 1px 0 rgba(255,255,255,1)',
          backdropFilter: 'blur(7px)', WebkitBackdropFilter: 'blur(7px)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
        }}>
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 8, flexWrap: 'wrap', width: '100%',
          }}>
            <span style={{ fontSize: 30, fontWeight: 700, letterSpacing: 0.2, color: INK, lineHeight: 1.05 }}>
              Kindred Elements
            </span>
            <button type="button" style={{
              ...muteBtnStyle, ...pastelBtn, padding: '5px 14px', fontSize: 12.5,
            }} onClick={() => setMutedUi(toggleMuted())}>
              {mutedUi ? 'Sound off' : 'Sound on'}
            </button>
          </div>
          <Mascots />
          <div style={{
            display: 'flex', gap: 9, alignItems: 'center', flexWrap: 'wrap',
            justifyContent: 'center', fontSize: 14, paddingBottom: 6,
          }}>
            <span style={statPill}>Score <b style={{ color: '#c07a1e', fontSize: 19, fontWeight: 700 }}>{state.score.toLocaleString()}</b></span>
            <span style={statPill}>Found <b style={{ color: '#2b7f9e', fontSize: 19, fontWeight: 700 }}>{progress.found}/{progress.total}</b></span>
            <span style={statPill}>Best <b style={{ color: INK, fontSize: 16, fontWeight: 600 }}>{best.toLocaleString()}</b></span>
          </div>
        </div>

        <div style={{ width: '100%' }}>
          <div style={{
            height: 14, borderRadius: 999, background: 'rgba(255,255,255,0.85)',
            border: '2px solid rgba(255,255,255,0.98)', overflow: 'hidden',
            boxShadow: '0 6px 16px rgba(74,124,96,0.2), inset 0 2px 5px rgba(74,124,96,0.22)',
          }}>
            <div style={{
              height: '100%', width: `${progress.pct}%`, borderRadius: 999,
              background: 'linear-gradient(90deg,#ffc49a,#f9d976 38%,#8fe0b8 72%,#8ec9ee)',
              boxShadow: 'inset 0 2px 3px rgba(255,255,255,0.9)',
              transition: 'width 500ms cubic-bezier(.34,1.3,.64,1)',
            }} />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 11, fontSize: 13.5 }}>
            <span style={{ color: SOFT_INK, fontWeight: 500, alignSelf: 'center' }}>Hourly Kindred goals:</span>
            {state.goals.map((id) => (
              <span key={id} style={{
                border: '2px solid rgba(255,255,255,0.98)', borderRadius: 999, padding: '3px 13px',
                background: state.goalsDone.includes(id)
                  ? 'linear-gradient(180deg,#c9f2d8,#8fe0b8)'
                  : 'linear-gradient(180deg,#fff8dd,#ffeeb8)',
                color: state.goalsDone.includes(id) ? '#14532d' : '#7a5410',
                fontWeight: 600,
                boxShadow: '0 5px 13px rgba(74,124,96,0.2), inset 0 1px 0 rgba(255,255,255,1)',
              }}>
                {state.goalsDone.includes(id) ? '✓ ' : ''}{ELEMENTS[id].name}
              </span>
            ))}
          </div>
        </div>

        <div
          ref={trayRef}
          className={burst > 0 ? 'ke-traypop' : undefined}
          style={{
            position: 'relative', width: '100%', boxSizing: 'border-box', minHeight: 76,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14,
            borderRadius: 28, padding: '14px 18px', textAlign: 'center',
            background:
              'radial-gradient(circle at 50% -30%, rgba(255,233,168,0.85), rgba(255,233,168,0) 62%),'
              + 'linear-gradient(165deg, rgba(255,255,255,0.94), rgba(255,246,232,0.86))',
            border: '2px solid rgba(255,255,255,0.98)',
            boxShadow: '0 16px 36px rgba(74,124,96,0.24), inset 0 1px 0 rgba(255,255,255,1)',
            backdropFilter: 'blur(7px)', WebkitBackdropFilter: 'blur(7px)',
          }}
        >
          {burst > 0 && (
            <ParticleBurst
              key={burst} burstKey={burst} count={34}
              colors={['#ffc49a', '#f9d976', '#8fe0b8', '#8ec9ee', '#f6c6d8', '#ffffff']}
              onDone={() => setBurst(0)}
            />
          )}
          {picked.length === 1 ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }} aria-live="polite">
              <span style={{
                display: 'inline-flex', alignItems: 'center', gap: 8,
                background: `linear-gradient(165deg, hsl(${ELEMENTS[picked[0]].hue} 92% 95%), hsl(${ELEMENTS[picked[0]].hue} 82% 80%))`,
                border: '2px solid rgba(255,255,255,0.98)', borderRadius: 999,
                padding: '5px 16px 5px 8px', fontWeight: 600, fontSize: 16,
                color: `hsl(${ELEMENTS[picked[0]].hue} 45% 27%)`,
                boxShadow: `0 8px 18px hsl(${ELEMENTS[picked[0]].hue} 60% 45% / 0.32), inset 0 1px 0 rgba(255,255,255,1)`,
              }}>
                <span style={{
                  display: 'inline-flex', width: 34, height: 34, borderRadius: '50%',
                  alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
                  background: `radial-gradient(circle at 34% 26%, hsl(${ELEMENTS[picked[0]].hue} 96% 92%), hsl(${ELEMENTS[picked[0]].hue} 82% 62%))`,
                  boxShadow: 'inset 0 2px 3px rgba(255,255,255,0.95)',
                }}>
                  <span style={{ display: 'inline-flex', transform: 'scale(0.72)' }}>
                    <Motif motif={ELEMENTS[picked[0]].motif} hue={ELEMENTS[picked[0]].hue} />
                  </span>
                </span>
                {ELEMENTS[picked[0]].name}
              </span>
              <span style={{ fontSize: 22, fontWeight: 700, color: SOFT_INK }}>+</span>
              <span style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                width: 46, height: 46, borderRadius: '50%',
                border: '2.5px dashed #a7c9b4', background: 'rgba(255,255,255,0.65)',
                color: SOFT_INK, fontSize: 21, fontWeight: 700,
              }}>?</span>
              <span style={{ fontSize: 14, color: SOFT_INK, fontWeight: 500, textAlign: 'left' }}>
                tap a second element<br />(or itself)
              </span>
            </div>
          ) : (
            <div style={{ fontSize: 16, lineHeight: 1.5, fontWeight: 500, color: '#3d6b52' }} aria-live="polite">
              {message}
            </div>
          )}
        </div>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search your collection…"
          aria-label="Search your collection"
          style={{
            width: '100%', boxSizing: 'border-box', borderRadius: 999,
            border: '2px solid rgba(255,255,255,0.98)',
            background: 'rgba(255,255,255,0.9)',
            color: INK, padding: '11px 19px', fontFamily: FREDOKA, fontWeight: 500, fontSize: 15,
            outlineColor: '#8fe0b8',
            boxShadow: '0 9px 22px rgba(74,124,96,0.2), inset 0 2px 5px rgba(74,124,96,0.14)',
          }}
        />

        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))',
          gap: 12, width: '100%', paddingBottom: 4,
        }}>
          {owned.map((el) => (
            <ElementOrb
              key={el.id}
              el={el}
              selected={picked.includes(el.id)}
              isGoal={state.goals.includes(el.id) && !state.goalsDone.includes(el.id)}
              isNew={state.newFinds.includes(el.id)}
              onTap={tap}
            />
          ))}
          {owned.length === 0 && (
            <div style={{
              gridColumn: '1 / -1', color: SOFT_INK, fontWeight: 500, padding: 20, textAlign: 'center',
              background: 'rgba(255,255,255,0.75)', borderRadius: 24,
              border: '2px solid rgba(255,255,255,0.95)',
            }}>Nothing matches “{search}” yet — go discover it.</div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" style={{
            ...pastelBtn, color: '#ffffff', textShadow: '0 1px 2px rgba(20,83,45,0.4)',
            background: 'linear-gradient(180deg,#8fe0b8,#35b58a)',
          }} onClick={hint}>Hint (−{KINDRED.hintCost})</button>
          <button type="button" style={pastelBtn} onClick={share}>{copied ? 'Copied!' : 'Copy result'}</button>
        </div>
        <div style={{ fontSize: 12.5, color: SOFT_INK, fontWeight: 500, textAlign: 'center', paddingBottom: 6 }}>
          Collection saves on this device · same three hourly goals for everyone in the room · discoveries sync live
        </div>
      </div>
    </div>
  );
}
