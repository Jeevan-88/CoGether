import React, { useMemo, useRef, useState } from 'react';
import { MEGA_SUBJECTS, SUBJECT_COUNT, subjectsForCareer } from '../data/megaCatalog.js';
import { loadStory, saveStory } from '../data/storyPath.js';
import './MegaRoad.css';

/* Career roadmap only: learn anywhere, self-mark done, earn game
 coins, unlock the next step. No lessons sold, no stats claimed. */
export default function MegaRoad({ career, wallet, onWallet, onBack, onOpenRoom }) {
 const subjects = useMemo(() => subjectsForCareer(career.id), [career.id]);
 const saved = useMemo(loadStory, []);
 const [done, setDone] = useState(() => new Set(saved.megaDone || []));
 const [owned, setOwned] = useState(() => new Set(saved.megaOwned || []));
 const [sel, setSel] = useState(null);
 const [query, setQuery] = useState('');
 const [toast, setToast] = useState('');
 const roadRef = useRef(null);

 const doneHere = subjects.filter((s) => done.has(s.id)).length;
 const pct = subjects.length ? Math.round((doneHere / subjects.length) * 100) : 0;
 const stateOf = (s, i) => done.has(s.id) ? 'done'
 : i === 0 || done.has(subjects[i - 1].id) ? 'open' : 'locked';
 const current = subjects.find((s, i) => stateOf(s, i) === 'open');
 const say = (m) => { setToast(m); setTimeout(() => setToast(''), 2600); };

 const buy = (s) => {
 if (wallet < s.cost) { say(`Need ${s.cost - wallet} more coins — self-mark a step first`); return; }
 const o = new Set(owned); o.add(s.id); setOwned(o);
 onWallet(wallet - s.cost); saveStory({ megaOwned: [...o] });
 say(`${s.title} unlocked`);
 };
 const complete = (s) => {
 const d = new Set(done); d.add(s.id); setDone(d);
 onWallet(wallet + s.earn); saveStory({ megaDone: [...d] });
 say(`+${s.earn} coins — self-marked`);
 setSel(null);
 };

 const q = query.trim().toLowerCase();
 const results = q ? MEGA_SUBJECTS.filter((s) =>
 s.title.toLowerCase().includes(q) || s.career.includes(q)).slice(0, 24) : [];

 const selIdx = sel ? subjects.findIndex((s) => s.id === sel.id) : -1;
 const selState = sel ? stateOf(sel, selIdx) : null;
 const selOwned = sel && (sel.cost === 0 || owned.has(sel.id) || selState === 'done');

 return (
 <div className="ss-paper" data-testid="costudy-megaroad">
 <div className="ss-topbar ss-roadbar">
 <span className="ss-wallet" data-testid="costudy-wallet" title="Game coins only — self-mark to earn, unlock steps to spend"><span>coins</span><b>{wallet}</b><small>{career.label}</small></span>
 <span className="ss-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
 <i style={{ width: `${pct}%` }} /><b>{doneHere}/{subjects.length} · {pct}%</b>
 </span>
 <button className="ss-chip" onClick={onBack}>Careers</button>
 <button className="ss-chip" onClick={onOpenRoom}>Friend</button>
 </div>
 <h1 className="ss-title">{career.label} road</h1>
 <p className="ss-sub">
 Why: see the full path. How: {subjects.length} steps here · {SUBJECT_COUNT} subjects total ·
 {current ? <>next — <b>{current.title}</b>, self-mark each step.</> : 'pick your endgame below.'}
 </p>
 <div className="mr-milestones" aria-label="Milestones">
 {[25, 50, 75, 100].map((m) => (
 <span key={m} className={pct >= m ? 'on' : ''}>{m === 100 ? 'Endgame' : `${m}%`}</span>
 ))}
 </div>

 <div className="mr-search">
 <input value={query} onChange={(e) => setQuery(e.target.value)}
 placeholder={`Search ${SUBJECT_COUNT} subjects`}
 aria-label="Search all subjects" />
 {q && (
 <div className="mr-results">
 {results.length === 0 && <span>No match yet</span>}
 {results.map((s) => (
 <span key={s.id} className="mr-result">
 <b>{s.title}</b><small>{s.career} · step {s.step} · {s.level}</small>
 </span>
 ))}
 </div>
 )}
 </div>

 <div className="ss-road" ref={roadRef}>
 <svg className="ss-roadline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
 <path d="M50 0 C15 12 85 24 50 36 C15 48 85 60 50 72 C15 84 85 92 50 100" />
 </svg>
 {subjects.map((s, i) => {
 const st = stateOf(s, i);
 const lockedBuy = st === 'open' && s.cost > 0 && !owned.has(s.id);
 return (
 <div key={s.id} className={`ss-step ${i % 2 ? 'right' : 'left'}`}>
 {current?.id === s.id && <svg className="mr-hero" viewBox="-30 -30 60 95" aria-hidden="true"><circle cx="0" cy="-8" r="11"/><path d="M0 3 L0 34 M0 12 L-13 26 M0 12 L13 26 M0 34 L-11 56 M0 34 L11 56"/></svg>}
 <button type="button" data-subject={s.id} data-state={st}
 className={`ss-node ss-${st}${lockedBuy ? ' ss-buyable' : ''}${sel?.id === s.id ? ' sel' : ''} mr-node`}
 onClick={() => setSel(s)} aria-label={`${s.title} — ${st}`}>
 <span>{st === 'done' ? '✓' : st === 'locked' ? '—' : lockedBuy ? s.cost : '●'}</span>
 <b>{s.title}</b>
 <small>{s.step} · {s.level}</small>
 </button>
 </div>
 );
 })}
 <div className="ss-ending">
 <h2>Endgame</h2>
 <p className="ss-sub">Why: choose a direction. How: at 100%, pick job, startup, or higher study. Goal only — no promise.</p>
 </div>
 </div>

 {sel && (
 <div className="ss-card" role="dialog" aria-label={sel.title}>
 <button className="ss-x" onClick={() => setSel(null)} aria-label="Close">×</button>
 <h2>{sel.title}</h2>
 <p className="ss-why"><b>Why:</b> {sel.layman}</p>
 <p className="ss-how"><b>How:</b> learn anywhere, make 1 small project, then self-mark.</p>
 {selState === 'locked' && (
 <p className="ss-lock">First: {subjects[selIdx - 1]?.title}</p>
 )}
 {selState === 'open' && !selOwned && (
 <button className="ss-go" onClick={() => buy(sel)}>
Unlock step — {sel.cost} coins (you have {wallet})
 </button>
 )}
 {selState !== 'locked' && selOwned && (selState !== 'done'
 ? <button className="ss-go alt" onClick={() => complete(sel)}>Self-mark done — +{sel.earn} coins</button>
 : <p className="ss-lock">Done — next step open</p>)}
 </div>
 )}
 {toast && <div className="ss-toast" role="status">{toast}</div>}
 </div>
 );
}
