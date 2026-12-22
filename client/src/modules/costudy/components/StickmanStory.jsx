import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AGE_DOORS, CAREERS, ROAD, heroStage, loadStory, saveStory } from '../data/storyPath.js';
import { getTreeDone, markTreeDone, nodeState } from '../data/treePath.js';
import { LOCAL_BUILDINGS } from '../data/localCatalog.js';
import StudyTree from './StudyTree';
import './StickmanStory.css';

/* Stickman story: age door → parents → dream → wallet → career → road.
   Cream paper, black line, less text, animation carries it. */

function Stick({ x = 0, y = 0, s = 1, pose = 'stand', flip = false, stage = 'bag', className = '' }) {
  const leg = pose === 'walk'
    ? <><path className="ss-leg-a" d="M0 34 L-11 56" /><path className="ss-leg-b" d="M0 34 L11 56" /></>
    : pose === 'sit'
      ? <path d="M0 34 L16 36 L16 54" />
      : <path d="M0 34 L-9 56 M0 34 L9 56" />;
  const arms = pose === 'wave' ? <path d="M0 12 L-14 24 M0 12 L15 -4" />
    : pose === 'type' ? <path d="M0 12 L15 22 M0 12 L13 27" />
    : pose === 'hold' ? <path d="M0 12 L14 20 M0 12 L-13 22" />
    : <path d="M0 12 L-13 26 M0 12 L13 26" />;
  return (
    <g className={`ss-stick ${className}`} transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <circle cx="0" cy="-8" r="11" />
      <circle cx="-3.5" cy="-10" r="1.4" className="ss-fill" /><circle cx="3.5" cy="-10" r="1.4" className="ss-fill" />
      <path d="M-4 -3 Q0 1 4 -3" />
      {stage === 'cap' && <path d="M-11 -13 Q0 -24 11 -13 L18 -11" />}
      {(stage === 'glasses' || stage === 'tie' || stage === 'founder') &&
        <><circle cx="-4" cy="-9" r="4.5" /><circle cx="4" cy="-9" r="4.5" /><path d="M-.5 -9 L.5 -9" /></>}
      <path d="M0 3 L0 34" />{arms}{leg}
      {stage === 'bag' && <rect x="-19" y="8" width="12" height="18" rx="4" className="ss-bag" />}
      {(stage === 'tie' || stage === 'founder') && <path d="M0 6 L-3 12 L0 24 L3 12 Z" className="ss-tie" />}
    </g>
  );
}

function Scene({ kind, age }) {
  const kid = age === 'kid' || age === 'teen';
  return (
    <svg className="ss-scene" viewBox="0 0 640 340" role="img" aria-label={kind}>
      <path className="ss-ground" d="M20 300 Q320 286 620 300" />
      {kind === 'parents' && <>
        <path className="ss-house" d="M70 300 L70 170 L160 105 L250 170 L250 300 M125 300 L125 225 L180 225 L180 300" />
        <Stick x={330} y={225} s={1.25} pose="wave" stage="none" />
        <Stick x={395} y={232} s={1.15} pose="hold" stage="none" />
        <rect x="404" y="238" width="34" height="22" rx="3" className="ss-fees" />
        <text x="421" y="254" className="ss-svgtext">₹</text>
        <g className="ss-walker"><Stick x={0} y={0} s={kid ? 0.95 : 1.15} pose="walk" /></g>
        <path className="ss-heart" d="M362 150 c-8-14-30-6-30 8 0 12 16 18 30 30 14-12 30-18 30-30 0-14-22-22-30-8z" />
      </>}
      {kind === 'bed' && <>
        <path className="ss-bed" d="M120 280 L520 280 L520 240 L120 240 Z M120 240 L120 195 L175 195 L175 240" />
        <rect x="132" y="218" width="70" height="24" rx="10" className="ss-pillow" />
        <g transform="translate(215 232)"><circle r="12" /><path d="M-4 -2 Q0 2 4 -2" /></g>
        <path d="M227 238 L400 244 M300 242 L345 272 M345 244 L385 270" className="ss-stickline" />
        <text x="430" y="120" className="ss-zzz">z z Z</text>
        <g className="ss-thought">
          <circle cx="330" cy="95" r="52" /><circle cx="272" cy="140" r="16" /><circle cx="248" cy="168" r="9" />
          <text x="330" y="88" className="ss-svgtext big">₹ ₹ ₹</text>
          <text x="330" y="116" className="ss-svgtext">rich?</text>
        </g>
      </>}
      {kind === 'search' && <>
        <g className="ss-searchbar">
          <rect x="90" y="90" width="460" height="64" rx="32" />
          <circle cx="135" cy="122" r="13" /><path d="M145 132 L160 147" />
          <text x="180" y="131" className="ss-typing">how to become successful…</text>
        </g>
        <Stick x={320} y={215} s={1.3} pose="stand" stage="cap" />
        <path className="ss-spark" d="M215 210 l4 12 12 4 -12 4 -4 12 -4-12 -12-4 12-4z M430 195 l3 10 10 3 -10 3 -3 10 -3-10 -10-3 10-3z" />
      </>}
      {kind === 'computer' && <>
        <path className="ss-desk" d="M250 268 L470 268 M275 268 L275 300 M445 268 L445 300" />
        <rect x="330" y="150" width="130" height="92" rx="8" className="ss-screen" />
        <path d="M395 242 L395 268 M365 268 L425 268" />
        <text x="395" y="190" className="ss-svgtext code">&lt;html&gt;</text>
        <text x="395" y="218" className="ss-svgtext code">hello world</text>
        <Stick x={285} y={205} s={1.25} pose="sit" stage="cap" />
        <path className="ss-chair" d="M258 240 L258 300 M258 262 L292 262" />
        <g className="ss-thought"><circle cx="520" cy="95" r="44" />
          <text x="520" y="90" className="ss-svgtext">my own</text>
          <text x="520" y="114" className="ss-svgtext">business ★</text></g>
      </>}
      {kind === 'wallet' && <>
        <Stick x={255} y={220} s={1.25} pose="hold" stage="none" />
        <Stick x={395} y={228} s={1.15} pose="hold" stage="cap" />
        <g className="ss-coin"><circle cx="325" cy="215" r="17" /><text x="325" y="222" className="ss-svgtext">₹</text></g>
        <path className="ss-heart" d="M325 130 c-8-14-30-6-30 8 0 12 16 18 30 30 14-12 30-18 30-30 0-14-22-22-30-8z" />
      </>}
    </svg>
  );
}

const SCENES = [
  { kind: 'parents', kid: 'Amma, Nanna… fees kattaru. “Nuvvu chaduvuko.” ❤️', big: 'Parents paid the fees. “You just study.” ❤️' },
  { kind: 'bed', kid: 'Night. Small bed. Big dream — rich avvali.', big: 'Night. Small bed. Big dream — become rich.' },
  { kind: 'search', kid: '“how to make money…”', big: '“how to become successful…”' },
  { kind: 'computer', kid: 'First code. Character begins. 💻', big: 'First code. Character development begins. 💻' },
  { kind: 'wallet', kid: 'Amma gave ₹100. Wallet unlocked 👛', big: 'Mom gave ₹100. Wallet unlocked 👛' },
];

export default function StickmanStory({ onSelectBuilding, onOpenCity, onOpenRoom }) {
  const saved = useMemo(loadStory, []);
  const [stage, setStage] = useState(saved.career === 'cse' ? 'road' : 'age');
  const [age, setAge] = useState(saved.age || 'college');
  const [scene, setScene] = useState(0);
  const [done, setDone] = useState(() => getTreeDone());
  const [wallet, setWallet] = useState(saved.wallet ?? 0);
  const [owned, setOwned] = useState(() => new Set(saved.owned || []));
  const [stuck, setStuck] = useState(saved.stuck || {});
  const [sel, setSel] = useState(null);
  const [careerPeek, setCareerPeek] = useState(null);
  const [ending, setEnding] = useState(saved.ending || null);
  const [toast, setToast] = useState('');
  const roadRef = useRef(null);

  const hero = heroStage(done.size);
  const current = ROAD.find((n) => nodeState(n, done) === 'open');
  const pct = Math.round((done.size / ROAD.length) * 100);

  useEffect(() => {
    if (stage !== 'story') return undefined;
    const t = setTimeout(() => setScene((s) => Math.min(s + 1, SCENES.length - 1)), 3400);
    return () => clearTimeout(t);
  }, [stage, scene]);

  useEffect(() => {
    if (stage === 'road') roadRef.current?.querySelector('[data-current="1"]')
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [stage]);

  const say = (msg) => { setToast(msg); setTimeout(() => setToast(''), 2600); };
  const persist = (patch) => saveStory(patch);

  const pickAge = (a) => { setAge(a.id); persist({ age: a.id }); setScene(0); setStage('story'); };
  const finishStory = () => {
    if (wallet === 0 && !saved.momPaid) { setWallet(100); persist({ wallet: 100, momPaid: true }); }
    setStage('career');
  };
  const pickCareer = (c) => {
    if (!c.open) { setCareerPeek(c); return; }
    persist({ career: 'cse' }); setStage('road');
  };
  const buy = (node) => {
    if (wallet < node.cost) { say(`Need ₹${node.cost - wallet} more — finish a lesson, earn ₹100`); return; }
    const w = wallet - node.cost; const o = new Set(owned); o.add(node.id);
    setWallet(w); setOwned(o); persist({ wallet: w, owned: [...o] });
    say(`${node.label.replace('\n', ' ')} unlocked 🔓`);
  };
  const complete = (node) => {
    const next = markTreeDone(node.id); setDone(new Set(next));
    const w = wallet + node.earn; setWallet(w); persist({ wallet: w });
    say(`+₹${node.earn} earned 👛 — ${heroStage(next.size).label}`);
    setSel(null);
  };
  const openLesson = (node) => {
    const b = LOCAL_BUILDINGS.find((x) => x.slug === node.building);
    if (b) onSelectBuilding?.(b); else say('Lesson chapters coming — mark learnt when ready');
  };

  const walletChip = (
    <div className="ss-wallet" data-testid="costudy-wallet" title="Game money — earn by finishing, spend to unlock courses">
      <span>👛</span><b>₹{wallet}</b><small>{hero.label}</small>
    </div>
  );

  if (stage === 'tree') {
    return (
      <div className="ss-wrap">
        <div className="ss-topbar">{walletChip}
          <button className="ss-chip" onClick={() => setStage('road')}>🛣️ back to road</button></div>
        <StudyTree initialStage="tree" onSelectBuilding={onSelectBuilding}
          onOpenCity={onOpenCity} onOpenRoom={onOpenRoom} />
      </div>
    );
  }

  if (stage === 'age') {
    return (
      <div className="ss-paper" data-testid="costudy-age">
        <h1 className="ss-title">Your age?</h1>
        <p className="ss-sub">pick a door — your story starts 🚪</p>
        <div className="ss-doors">
          {AGE_DOORS.map((a) => (
            <button key={a.id} type="button" className="ss-door" style={{ '--c': a.color }}
              onClick={() => pickAge(a)}>
              <span className="ss-door-frame"><span className="ss-knob" /></span>
              <b>{a.age}</b><span>{a.label}</span><small>{a.line}</small>
            </button>
          ))}
        </div>
        {saved.career === 'cse' && (
          <button className="ss-chip ss-continue" onClick={() => setStage('road')}>
            ▶ continue road · {pct}% · ₹{wallet}
          </button>
        )}
      </div>
    );
  }

  if (stage === 'story') {
    const sc = SCENES[scene];
    const last = scene === SCENES.length - 1;
    return (
      <div className="ss-paper ss-story" data-testid="costudy-story"
        onClick={() => (last ? finishStory() : setScene(scene + 1))}>
        <div className="ss-topbar">
          <span className="ss-wallet"><span>👛</span><b>₹{scene === SCENES.length - 1 ? 100 : 0}</b></span>
          <button className="ss-chip" onClick={(e) => { e.stopPropagation(); finishStory(); }}>skip ⏭</button>
        </div>
        <div key={scene} className="ss-scene-wrap">
          <Scene kind={sc.kind} age={age} />
          <p className="ss-caption">{age === 'kid' || age === 'teen' ? sc.kid : sc.big}</p>
        </div>
        <div className="ss-dots">{SCENES.map((_, i) => <i key={i} className={i === scene ? 'on' : ''} />)}</div>
        <p className="ss-tap">{last ? 'tap — choose your career →' : 'tap →'}</p>
      </div>
    );
  }

  if (stage === 'career') {
    return (
      <div className="ss-paper" data-testid="costudy-career">
        <div className="ss-topbar">{walletChip}
          <button className="ss-chip" onClick={() => { setScene(0); setStage('story'); }}>↺ story</button></div>
        <h1 className="ss-title">Choose your fate</h1>
        <p className="ss-sub">one door. one road. 🛣️</p>
        <div className="ss-doors ss-careers">
          {CAREERS.map((c) => (
            <button key={c.id} type="button" className="ss-door" style={{ '--c': c.color }}
              onClick={() => pickCareer(c)}>
              <span className="ss-door-frame"><span className="ss-knob" /></span>
              <b>{c.label}</b><small>{c.sub}</small>
              {!c.open && <em>road growing 🌱</em>}
            </button>
          ))}
        </div>
        {careerPeek && (
          <div className="ss-card" role="dialog" aria-label={careerPeek.label}>
            <button className="ss-x" onClick={() => setCareerPeek(null)} aria-label="Close">✕</button>
            <h2>{careerPeek.label} road</h2>
            <p className="ss-peek">{careerPeek.road.join('  →  ')}</p>
            <p>Story + lessons for this road are growing. CSE road is fully open now.</p>
            <button className="ss-go" onClick={() => pickCareer(CAREERS[0])}>▶ walk CSE road</button>
          </div>
        )}
        {toast && <div className="ss-toast">{toast}</div>}
      </div>
    );
  }

  // ── ROAD ──
  const selState = sel ? nodeState(sel, done) : null;
  const selOwned = sel && (sel.cost === 0 || owned.has(sel.id) || selState === 'done');
  return (
    <div className="ss-paper" data-testid="costudy-road">
      <div className="ss-topbar ss-roadbar">
        {walletChip}
        <span className="ss-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${pct}%` }} /><b>{done.size}/{ROAD.length} · {pct}%</b>
        </span>
        <button className="ss-chip" onClick={() => setStage('tree')}>🌳 tree</button>
        <button className="ss-chip" onClick={onOpenRoom}>📹 friend</button>
        <button className="ss-chip" onClick={() => setStage('age')}>↺ story</button>
      </div>
      <p className="ss-sub ss-roadsub">
        {current ? <>next: <b>{current.label.replace('\n', ' ')}</b> — finish, earn ₹100, buy the next course</>
          : 'road complete ★ choose your ending below'}
      </p>

      <div className="ss-road" ref={roadRef}>
        <svg className="ss-roadline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M50 0 C15 12 85 24 50 36 C15 48 85 60 50 72 C15 84 85 92 50 100" />
        </svg>
        {ROAD.map((n, i) => {
          const st = nodeState(n, done);
          const isCurrent = current?.id === n.id;
          const lockedBuy = st === 'open' && n.cost > 0 && !owned.has(n.id);
          return (
            <div key={n.id} className={`ss-step ${i % 2 ? 'right' : 'left'}`} data-current={isCurrent ? 1 : undefined}>
              {isCurrent && (
                <svg className="ss-hero" viewBox="-30 -30 60 95" aria-hidden="true">
                  <Stick x={0} y={0} s={1} pose="walk" stage={hero.id} />
                </svg>
              )}
              <button type="button" data-node={n.id} data-state={st}
                className={`ss-node ss-${st}${lockedBuy ? ' ss-buyable' : ''}${sel?.id === n.id ? ' sel' : ''}`}
                onClick={() => setSel(n)} aria-label={`${n.label.replace('\n', ' ')} — ${st}`}>
                <span>{st === 'done' ? '✓' : st === 'locked' ? '🔒' : lockedBuy ? `₹${n.cost}` : '●'}</span>
                {n.label.split('\n').map((l) => <b key={l}>{l}</b>)}
                <small>{n.step}</small>
              </button>
            </div>
          );
        })}

        <div className="ss-ending">
          <h2>{done.has('jobready') ? 'You made it ★' : 'At the end of the road…'}</h2>
          <div className="ss-doors ss-enddoors">
            <button type="button" className={`ss-door${ending === 'job' ? ' picked' : ''}`}
              style={{ '--c': '#6bcb77' }} disabled={!done.has('jobready')}
              onClick={() => { setEnding('job'); persist({ ending: 'job' }); say('Placed! Amma, Nanna — proud moment ❤️'); }}>
              <span className="ss-door-frame"><span className="ss-knob" /></span>
              <b>💼 Job</b><small>company · salary · proud parents</small>
            </button>
            <button type="button" className={`ss-door${ending === 'startup' ? ' picked' : ''}`}
              style={{ '--c': '#ff9f45' }} disabled={!done.has('jobready')}
              onClick={() => { setEnding('startup'); persist({ ending: 'startup' }); say('Founder mode — your own product, every tech you learnt 🚀'); }}>
              <span className="ss-door-frame"><span className="ss-knob" /></span>
              <b>🚀 Startup</b><small>own product · own boss</small>
            </button>
          </div>
          {!done.has('jobready') && <p className="ss-sub">finish the road to open these doors 🔒</p>}
          {ending && done.has('jobready') && (
            <p className="ss-caption">{ending === 'job'
              ? 'First salary. Parents smile. Story complete ❤️'
              : 'You built it with every tech on this road. No shortcuts. 🚀'}</p>
          )}
        </div>
      </div>

      {sel && (
        <div className="ss-card" role="dialog" aria-label={sel.label.replace('\n', ' ')}>
          <button className="ss-x" onClick={() => setSel(null)} aria-label="Close">✕</button>
          <h2>{sel.label.replace('\n', ' ')}</h2>
          <p>{sel.learn}</p>
          <p className="ss-layman">💡 {sel.layman}</p>
          <div className="ss-reality">
            <span>reality check · demand</span>
            <span className="ss-demand">{[1, 2, 3, 4, 5].map((d) =>
              <i key={d} className={d <= sel.demand ? 'on' : ''} />)}</span>
            <span>{sel.chapters} chapters · {sel.projects} projects · {sel.diff} practice</span>
          </div>
          {selState === 'locked' && (
            <p className="ss-lock">🔒 first finish: {sel.needs.filter((x) => !done.has(x))
              .map((x) => ROAD.find((r) => r.id === x)?.label.replace('\n', ' ')).join(' + ')}</p>
          )}
          {selState === 'open' && !selOwned && (
            <button className="ss-go" onClick={() => buy(sel)}>
              👛 buy course — ₹{sel.cost} (you have ₹{wallet})
            </button>
          )}
          {selState !== 'locked' && selOwned && <>
            {sel.building && <button className="ss-go" onClick={() => openLesson(sel)}>▶ start lesson</button>}
            {selState !== 'done'
              ? <button className="ss-go alt" onClick={() => complete(sel)}>✓ learnt it — earn ₹{sel.earn}</button>
              : <p className="ss-lock">✓ done — next door unlocked</p>}
            <button className="ss-stuck" onClick={() => {
              const s = { ...stuck, [sel.id]: (stuck[sel.id] || 0) + 1 };
              setStuck(s); persist({ stuck: s });
              say(s[sel.id] > 2 ? 'Struggle tracked — revise previous node, then retry 💪'
                : 'Stuck noted. Small step: re-read chapter 1.');
            }}>😖 stuck{stuck[sel.id] ? ` ×${stuck[sel.id]}` : ''}</button>
          </>}
        </div>
      )}
      {toast && <div className="ss-toast" role="status">{toast}</div>}
    </div>
  );
}
