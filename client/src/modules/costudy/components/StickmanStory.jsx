import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AGE_DOORS, ROAD, heroStage, loadStory, saveStory } from '../data/storyPath.js';
import { MEGA_CAREERS, SUBJECT_COUNT } from '../data/megaCatalog.js';
import MegaRoad from './MegaRoad';
import CinematicStory from './CinematicStory';
import CityExplore from './CityExplore';
import { getTreeDone, markTreeDone, nodeState } from '../data/treePath.js';
import { LOCAL_BUILDINGS } from '../data/localCatalog.js';
import StudyTree from './StudyTree';
import './StickmanStory.css';

/* Age -> story -> career -> road. Roadmap only: learn anywhere,
   self-mark done, earn game coins, unlock the next step. */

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

export default function StickmanStory({ onSelectBuilding, onOpenCity, onOpenRoom }) {
  const saved = useMemo(loadStory, []);
  const [career, setCareer] = useState(() => MEGA_CAREERS.find((c) => c.id === saved.career) || null);
  const [stage, setStage] = useState(saved.career === 'cse' ? 'road' : saved.career ? 'megaroad' : 'age');
  const [age, setAge] = useState(saved.age || 'college');
  const [done, setDone] = useState(() => getTreeDone());
  const [wallet, setWallet] = useState(saved.wallet ?? 0);
  const [owned, setOwned] = useState(() => new Set(saved.owned || []));
  const [stuck, setStuck] = useState(saved.stuck || {});
  const [sel, setSel] = useState(null);
    const [ending, setEnding] = useState(saved.ending || null);
  const [toast, setToast] = useState('');
  const roadRef = useRef(null);

  const hero = heroStage(done.size);
  const current = ROAD.find((n) => nodeState(n, done) === 'open');
  const pct = Math.round((done.size / ROAD.length) * 100);

  useEffect(() => {
    if (stage === 'road') roadRef.current?.querySelector('[data-current="1"]')
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [stage]);

  const say = (msg) => { setToast(msg); setTimeout(() => setToast(''), 2600); };
  const persist = (patch) => saveStory(patch);

  const pickAge = (a) => { setAge(a.id); persist({ age: a.id }); setStage('story'); };
  const finishStory = () => {
    if (wallet === 0 && !saved.momPaid) { setWallet(100); persist({ wallet: 100, momPaid: true }); }
    setStage('career');
  };
  const pickCareer = (c) => {
    setCareer(c); persist({ career: c.id });
    setStage(c.id === 'cse' ? 'road' : 'megaroad');
  };
  const buy = (node) => {
    if (wallet < node.cost) { say(`Need ${node.cost - wallet} more coins — self-mark a step first`); return; }
    const w = wallet - node.cost; const o = new Set(owned); o.add(node.id);
    setWallet(w); setOwned(o); persist({ wallet: w, owned: [...o] });
    say(`${node.label.replace('\n', ' ')} unlocked`);
  };
  const complete = (node) => {
    const next = markTreeDone(node.id); setDone(new Set(next));
    const w = wallet + node.earn; setWallet(w); persist({ wallet: w });
    say(`+${node.earn} coins — self-marked`);
    setSel(null);
  };
  const openLesson = (node) => {
    const b = LOCAL_BUILDINGS.find((x) => x.slug === node.building);
    if (b) onSelectBuilding?.(b); else say('No lesson here yet — learn anywhere, then self-mark');
  };

  const walletChip = (
    <div className="ss-wallet" data-testid="costudy-wallet" title="Game coins only — self-mark to earn, unlock steps to spend">
      <span>coins</span><b>{wallet}</b><small>{hero.label}</small>
    </div>
  );

  if (stage === 'tree') {
    return (
      <div className="ss-wrap">
        <div className="ss-topbar">{walletChip}
          <button className="ss-chip" onClick={() => setStage('road')}>Road</button></div>
        <StudyTree initialStage="tree" onSelectBuilding={onSelectBuilding}
          onOpenCity={onOpenCity} onOpenRoom={onOpenRoom} />
      </div>
    );
  }

  if (stage === 'age') {
    return (
      <div className="ss-paper" data-testid="costudy-age">
        <h1 className="ss-title">Your age?</h1>
        <p className="ss-sub">Why: start at your level. How: pick a door.</p>
        <div className="ss-doors">
          {AGE_DOORS.map((a) => (
            <button key={a.id} type="button" className="ss-door" onClick={() => pickAge(a)}>
              <span className="ss-door-frame"><span className="ss-knob" /></span>
              <b>{a.age}</b><span>{a.label}</span>
            </button>
          ))}
        </div>
        <button className="ss-chip" onClick={() => setStage('city')}>City</button>
        {saved.career === 'cse' && (
          <button className="ss-chip ss-continue" onClick={() => setStage('road')}>
            Continue · {pct}% · {wallet} coins
          </button>
        )}
      </div>
    );
  }

  if (stage === 'story') {
    return createPortal(<CinematicStory age={age} onDone={finishStory} />, document.body);
  }

  if (stage === 'city') {
    const goDistrict = (id) => {
      if (id === 'bedroom') setStage('story');
      else if (id === 'school') setStage('tree');
      else if (id === 'university') setStage('career');
      else if (id === 'tech') pickCareer(MEGA_CAREERS.find((c) => c.id === 'cse'));
      else if (id === 'hotel') pickCareer(MEGA_CAREERS.find((c) => c.id === 'hotel-management'));
      else if (id === 'employment' || id === 'road') setStage(career && career.id !== 'cse' ? 'megaroad' : 'road');
      else setStage('career');
    };
    return createPortal(
      <CityExplore wallet={wallet} heroLabel={hero.label} progressPct={pct}
        canEnd={done.has('jobready')} onDistrict={goDistrict}
        onBack={() => setStage(career ? (career.id === 'cse' ? 'road' : 'megaroad') : 'age')} />,
      document.body);
  }

  if (stage === 'megaroad' && career) {
    return <MegaRoad career={career} wallet={wallet}
      onWallet={(w) => { setWallet(w); persist({ wallet: w }); }}
      onBack={() => setStage('career')} onOpenRoom={onOpenRoom} />;
  }

  if (stage === 'career') {
    return (
      <div className="ss-paper" data-testid="costudy-career">
        <div className="ss-topbar">{walletChip}
          <button className="ss-chip" onClick={() => setStage('city')}>City</button>
          <button className="ss-chip" onClick={() => setStage('story')}>Story</button></div>
        <h1 className="ss-title">Pick a career</h1>
        <p className="ss-sub">Why: one clear road. How: pick 1 of {MEGA_CAREERS.length} doors · {SUBJECT_COUNT} subjects.</p>
        <div className="ss-doors ss-careers">
          {MEGA_CAREERS.map((c) => (
            <button key={c.id} type="button" className="ss-door" data-career={c.id}
              onClick={() => pickCareer(c)}>
              <span className="ss-door-frame"><span className="ss-knob" /></span>
              <b>{c.label}</b><small>{c.sub}</small>
              <em>{c.subjects.length} subjects</em>
            </button>
          ))}
        </div>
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
        <button className="ss-chip" onClick={() => setStage('city')}>City</button>
        <button className="ss-chip" onClick={() => setStage('career')}>Careers</button>
        <button className="ss-chip" onClick={() => setStage('tree')}>Tree</button>
        <button className="ss-chip" onClick={onOpenRoom}>Friend</button>
        <button className="ss-chip" onClick={() => setStage('age')}>Story</button>
      </div>
      <p className="ss-sub ss-roadsub">
        {current ? <>Why: finish in order. How: next — <b>{current.label.replace('\n', ' ')}</b>, self-mark, earn coins.</>
          : 'Road done. How: pick your endgame below.'}
      </p>
      <div className="ss-milestones" aria-label="Milestones">
        {[25, 50, 75, 100].map((m) => (
          <span key={m} className={pct >= m ? 'on' : ''}>{m === 100 ? 'Endgame' : `${m}%`}</span>
        ))}
      </div>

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
                <span>{st === 'done' ? '✓' : st === 'locked' ? '—' : lockedBuy ? n.cost : '●'}</span>
                {n.label.split('\n').map((l) => <b key={l}>{l}</b>)}
                <small>{n.step}</small>
              </button>
            </div>
          );
        })}

        <div className="ss-ending">
          <h2>Endgame</h2>
          <div className="ss-doors ss-enddoors">
            <button type="button" className={`ss-door${ending === 'job' ? ' picked' : ''}`}
              disabled={!done.has('jobready')}
              onClick={() => { setEnding('job'); persist({ ending: 'job' }); say('Goal picked: job'); }}>
              <span className="ss-door-frame"><span className="ss-knob" /></span>
              <b>Job</b><small>goal: work for a company</small>
            </button>
            <button type="button" className={`ss-door${ending === 'startup' ? ' picked' : ''}`}
              disabled={!done.has('jobready')}
              onClick={() => { setEnding('startup'); persist({ ending: 'startup' }); say('Goal picked: startup'); }}>
              <span className="ss-door-frame"><span className="ss-knob" /></span>
              <b>Startup</b><small>goal: build your own</small>
            </button>
          </div>
          {!done.has('jobready') && <p className="ss-sub">Why: earn the choice. How: finish the road first.</p>}
          {ending && done.has('jobready') && (
            <p className="ss-caption">Goal saved. No promise — your work decides.</p>
          )}
        </div>
      </div>

      {sel && (
        <div className="ss-card" role="dialog" aria-label={sel.label.replace('\n', ' ')}>
          <button className="ss-x" onClick={() => setSel(null)} aria-label="Close">×</button>
          <h2>{sel.label.replace('\n', ' ')}</h2>
          <p className="ss-why"><b>Why:</b> {sel.layman}</p>
          <p className="ss-how"><b>How:</b> {sel.learn} Make 1 small project, then self-mark.</p>
          {selState === 'locked' && (
            <p className="ss-lock">First: {sel.needs.filter((x) => !done.has(x))
              .map((x) => ROAD.find((r) => r.id === x)?.label.replace('\n', ' ')).join(' + ')}</p>
          )}
          {selState === 'open' && !selOwned && (
            <button className="ss-go" onClick={() => buy(sel)}>
              Unlock step — {sel.cost} coins (you have {wallet})
            </button>
          )}
          {selState !== 'locked' && selOwned && <>
            {sel.building && <button className="ss-go" onClick={() => openLesson(sel)}>Open lesson room</button>}
            {selState !== 'done'
              ? <button className="ss-go alt" onClick={() => complete(sel)}>Self-mark done — +{sel.earn} coins</button>
              : <p className="ss-lock">Done — next step open</p>}
            <button className="ss-stuck" onClick={() => {
              const s = { ...stuck, [sel.id]: (stuck[sel.id] || 0) + 1 };
              setStuck(s); persist({ stuck: s });
              say(s[sel.id] > 2 ? 'Noted. Revisit the previous step.'
                : 'Noted. Retry one small part.');
            }}>Stuck{stuck[sel.id] ? ` ×${stuck[sel.id]}` : ''}</button>
          </>}
        </div>
      )}
      {toast && <div className="ss-toast" role="status">{toast}</div>}
    </div>
  );
}
