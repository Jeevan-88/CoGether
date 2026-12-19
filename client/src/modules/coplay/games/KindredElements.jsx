import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ELEMENTS, ELEMENT_LIST, PRIMAL_IDS, createKindredState, kindredCombine,
  kindredHint, kindredProgress, kindredShareText, hourlySeed, KINDRED,
} from './wave5Logic.js';
import { postGameSync } from './builtinGames.js';
import { waveBtn, waveShell, waveHud, useBestScore } from './wave3Shared.jsx';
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

/** Layered SVG motif per element family — drawn art, no emoji. */
function Motif({ motif, hue }) {
  const c = `hsl(${hue} 92% 78%)`;
  const d = `hsl(${hue} 80% 46%)`;
  const paths = {
    flame: <path d="M50 12 C62 34 76 44 76 64 a26 26 0 1 1 -52 0 C24 46 40 34 50 12Z" fill={c} stroke={d} strokeWidth="4" />,
    drop: <path d="M50 10 C60 32 76 46 76 64 a26 26 0 1 1 -52 0 C24 46 40 32 50 10Z" fill={c} stroke={d} strokeWidth="4" />,
    rock: <polygon points="22,74 34,34 58,22 80,44 74,76" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
    wind: <g fill="none" stroke={c} strokeWidth="7" strokeLinecap="round"><path d="M16 38 H62 a12 12 0 1 0 -12 -12" /><path d="M10 58 H74 a12 12 0 1 1 -12 12" /></g>,
    cloud: <g fill={c} stroke={d} strokeWidth="4"><circle cx="38" cy="60" r="18" /><circle cx="60" cy="48" r="22" /><rect x="24" y="56" width="56" height="20" rx="10" /></g>,
    spark: <polygon points="50,8 60,40 92,50 60,60 50,92 40,60 8,50 40,40" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
    bolt: <polygon points="56,6 26,56 46,56 40,94 76,40 54,40" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
    dots: <g fill={c} stroke={d} strokeWidth="3"><circle cx="32" cy="36" r="11" /><circle cx="64" cy="30" r="8" /><circle cx="52" cy="60" r="13" /><circle cx="28" cy="70" r="7" /><circle cx="74" cy="68" r="9" /></g>,
    gem: <polygon points="50,14 82,42 50,88 18,42" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
    wave: <g fill="none" stroke={c} strokeWidth="8" strokeLinecap="round"><path d="M8 40 Q26 22 44 40 T80 40 T116 40" transform="scale(0.82)" /><path d="M8 68 Q26 50 44 68 T80 68 T116 68" transform="scale(0.82)" /></g>,
    leaf: <path d="M78 16 C40 20 20 44 22 82 C60 80 80 54 78 16Z" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
    arc: <g fill="none" strokeWidth="9" strokeLinecap="round"><path d="M14 82 A42 42 0 0 1 86 82" stroke="#F87171" /><path d="M26 82 A30 30 0 0 1 74 82" stroke="#FFD60A" /><path d="M38 82 A18 18 0 0 1 62 82" stroke="#38BDF8" /></g>,
    house: <g fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round"><polygon points="50,14 86,48 74,48 74,84 26,84 26,48 14,48" /><rect x="43" y="60" width="15" height="24" fill={d} /></g>,
    sun: <g stroke={c} strokeWidth="7" strokeLinecap="round"><circle cx="50" cy="50" r="20" fill={c} stroke={d} strokeWidth="4" />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return <line key={a} x1={50 + Math.cos(r) * 28} y1={50 + Math.sin(r) * 28} x2={50 + Math.cos(r) * 40} y2={50 + Math.sin(r) * 40} />; })}</g>,
    moon: <path d="M68 12 A40 40 0 1 0 68 88 A32 32 0 1 1 68 12Z" fill={c} stroke={d} strokeWidth="4" strokeLinejoin="round" />,
  };
  return <svg viewBox="0 0 100 100" width="44" height="44" aria-hidden="true">{paths[motif] || paths.spark}</svg>;
}

function ElementOrb({ el, selected, isGoal, isNew, onTap }) {
  return (
    <button
      type="button"
      onClick={() => onTap(el.id)}
      aria-label={`${el.name}${isGoal ? ', hourly goal' : ''}`}
      style={{
        position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center',
        gap: 2, padding: '10px 4px 8px', borderRadius: 18, cursor: 'pointer',
        border: selected ? '3px solid #FFE500' : '1px solid rgba(255,255,255,0.22)',
        background: `radial-gradient(circle at 50% 32%, hsl(${el.hue} 85% 52% / 0.95), hsl(${el.hue} 80% 26% / 0.95) 72%)`,
        boxShadow: selected
          ? '0 0 26px rgba(255,229,0,0.65)'
          : `0 6px 18px hsl(${el.hue} 80% 20% / 0.55), inset 0 1px 0 rgba(255,255,255,0.35)`,
        color: '#fff', fontFamily: 'Barlow, sans-serif',
        transform: selected ? 'scale(1.07)' : 'scale(1)',
        transition: 'transform 140ms ease, box-shadow 140ms ease',
      }}
    >
      <Motif motif={el.motif} hue={el.hue} />
      <span style={{ fontWeight: 800, fontSize: 13, textShadow: '0 1px 3px rgba(0,0,0,0.6)' }}>{el.name}</span>
      <span style={{ fontSize: 10, opacity: 0.85 }}>{el.tier === 0 ? 'primal' : `tier ${el.tier}`}</span>
      {isGoal && (
        <span style={{
          position: 'absolute', top: -8, right: -6, background: '#FFE500', color: '#1D1D1F',
          fontSize: 10, fontWeight: 900, borderRadius: 999, padding: '2px 8px',
        }}>GOAL</span>
      )}
      {isNew && (
        <span style={{
          position: 'absolute', top: -8, left: -6, background: '#34D399', color: '#06281B',
          fontSize: 10, fontWeight: 900, borderRadius: 999, padding: '2px 8px',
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
    <div style={{ ...waveShell('#1d1438'), justifyContent: 'flex-start', overflowY: 'auto' }}>
      <div style={waveHud}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>Kindred Elements</span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 20 }}>{state.score.toLocaleString()}</b></span>
        <span>Found <b style={{ color: '#7DD3FC', fontSize: 20 }}>{progress.found}/{progress.total}</b></span>
        <span style={{ opacity: 0.85 }}>Best {best.toLocaleString()}</span>
        <button type="button" style={muteBtnStyle} onClick={() => setMutedUi(toggleMuted())}>
          {mutedUi ? 'Sound off' : 'Sound on'}
        </button>
      </div>

      <div style={{ width: 'min(94vw, 640px)' }}>
        <div style={{ height: 10, borderRadius: 999, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
          <div style={{
            height: '100%', width: `${progress.pct}%`, borderRadius: 999,
            background: 'linear-gradient(90deg,#FF8A3D,#FFE500,#34D399)',
            transition: 'width 500ms ease',
          }} />
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 10, fontSize: 13 }}>
          <span style={{ opacity: 0.85 }}>Hourly Kindred goals:</span>
          {state.goals.map((id) => (
            <span key={id} style={{
              border: '1px solid rgba(255,229,0,0.55)', borderRadius: 999, padding: '2px 10px',
              background: state.goalsDone.includes(id) ? 'rgba(52,211,153,0.3)' : 'rgba(255,229,0,0.1)',
              fontWeight: 800,
            }}>
              {state.goalsDone.includes(id) ? '✓ ' : ''}{ELEMENTS[id].name}
            </span>
          ))}
        </div>
      </div>

      <div
        ref={trayRef}
        style={{
          position: 'relative', width: 'min(94vw, 640px)', minHeight: 64,
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14,
          borderRadius: 20, padding: '12px 16px', textAlign: 'center',
          background: 'radial-gradient(circle at 50% 0%, rgba(255,180,84,0.22), rgba(255,255,255,0.05))',
          border: '1px solid rgba(255,255,255,0.16)',
        }}
      >
        {burst > 0 && <ParticleBurst key={burst} burstKey={burst} onDone={() => setBurst(0)} />}
        <div style={{ fontSize: 15, lineHeight: 1.45 }} aria-live="polite">
          {picked.length === 1
            ? <><b>{ELEMENTS[picked[0]].name}</b> + … tap a second element (or itself)</>
            : message}
        </div>
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search your collection…"
        aria-label="Search your collection"
        style={{
          width: 'min(94vw, 640px)', boxSizing: 'border-box', borderRadius: 999,
          border: '1px solid rgba(255,255,255,0.3)', background: 'rgba(10,8,24,0.85)',
          color: '#fff', padding: '9px 16px', fontFamily: 'Barlow, sans-serif', fontSize: 14,
        }}
      />

      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))',
        gap: 10, width: 'min(94vw, 640px)', paddingBottom: 4,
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
        {owned.length === 0 && <div style={{ opacity: 0.75, padding: 16 }}>Nothing matches “{search}” yet — go discover it.</div>}
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
        <button type="button" style={waveBtn} onClick={hint}>Hint (−{KINDRED.hintCost})</button>
        <button type="button" style={waveBtn} onClick={share}>{copied ? 'Copied!' : 'Copy result'}</button>
      </div>
      <div style={{ fontSize: 12, opacity: 0.7, textAlign: 'center' }}>
        Collection saves on this device · same three hourly goals for everyone in the room · discoveries sync live
      </div>
    </div>
  );
}
