import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DOORS, BTECH_BRANCHES, TREE_NODES, BRANCH_COLORS, getTreeDone, markTreeDone, nodeState } from '../data/treePath.js';
import { LOCAL_BUILDINGS } from '../data/localCatalog.js';
import './StudyTree.css';

/** Sketchy cartoon doors -> huge hand-drawn CSE tree. Less text, more benefit. */
export default function StudyTree({ onSelectBuilding, onOpenCity, onOpenRoom, initialStage = 'doors' }) {
  const [stage, setStage] = useState(initialStage); // doors | btech | tree
  const [done, setDone] = useState(() => getTreeDone());
  const [sel, setSel] = useState(null);
  const [zoom, setZoom] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? 1.7 : 1));
  const byId = useMemo(() => Object.fromEntries(TREE_NODES.map((n) => [n.id, n])), []);
  const pct = Math.round((done.size / TREE_NODES.length) * 100);
  const scrollRef = useRef(null);
  useEffect(() => { if (stage === 'tree' && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [stage]);
  const next = TREE_NODES.find((n) => nodeState(n, done) === 'open');

  const openLesson = (node) => {
    const b = LOCAL_BUILDINGS.find((x) => x.slug === node.building);
    if (b) onSelectBuilding?.(b);
  };

  if (stage !== 'tree') {
    const doors = stage === 'doors' ? DOORS : BTECH_BRANCHES;
    return (
      <div className="st-paper" data-testid="costudy-doors">
        <div className="st-hero">
          <div>
            <h1 className="st-title">{stage === 'doors' ? 'Pick your door' : 'B.Tech — pick branch'}</h1>
            <p className="st-sub">door → tree → job</p>
          </div>
          {next && (
            <button type="button" className="st-continue" onClick={() => setStage('tree')}>
              <small>▶ continue · {pct}% grown</small>
              <b>{next.label.replace('\n', ' ')}</b>
              <span>{next.learn} →</span>
            </button>
          )}
        </div>
        <div className="st-doors">
          {doors.map((d, i) => (
            <button key={d.id} type="button" disabled={!d.open}
              className={`st-door${d.open ? '' : ' st-door-soon'}`}
              style={{ '--c': d.color, transform: `rotate(${i % 2 ? 1.2 : -1.2}deg)` }}
              onClick={() => setStage(d.id === 'btech' ? 'btech' : 'tree')}>
              <span className="st-door-frame"><span className="st-knob" /></span>
              <b>{d.label}</b><small>{d.open ? d.sub : 'growing soon 🌱'}</small>
            </button>
          ))}
        </div>
        <div className="st-row">
          {stage === 'btech' && <button className="st-chip" onClick={() => setStage('doors')}>← doors</button>}
          <button className="st-chip" onClick={onOpenCity}>🏙️ city map</button>
          <button className="st-chip" onClick={onOpenRoom}>📹 study with friend</button>
        </div>
      </div>
    );
  }

  return (
    <div className="st-paper" data-testid="costudy-tree">
      <div className="st-tree-head">
        <button className="st-chip" onClick={() => setStage('doors')}>← doors</button>
        <h1 className="st-title">CSE Tree</h1>
        <span className="st-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${pct}%` }} /><b>{done.size}/{TREE_NODES.length} · {pct}%</b>
        </span>
        {next && <button className="st-chip st-next" onClick={() => setSel(next)}>▶ {next.label.replace('\n', ' ')}</button>}
        <button className="st-chip" onClick={onOpenRoom}>📹 friend</button>
        <span className="st-zoom" role="group" aria-label="Tree zoom">
          <button type="button" className={zoom === 1 ? 'on' : ''} onClick={() => setZoom(1)}>fit</button>
          <button type="button" className={zoom > 1 ? 'on' : ''} onClick={() => setZoom(1.7)}>zoom +</button>
        </span>
      </div>
      <div className="st-scroll" ref={scrollRef}>
        <div className="st-canvas" style={{ width: zoom === 1 ? undefined : `${zoom * 100}%` }}>
          <svg className="st-svg" viewBox="0 0 1240 980" aria-hidden="true">
            {/* trunk + roots, sketchy double-stroke */}
            <path className="st-trunk" d="M585 980 C600 800 590 650 605 480 C615 360 610 220 620 110" />
            <path className="st-trunk thin" d="M665 980 C650 800 660 650 640 480 C632 360 635 220 628 115" />
            <path className="st-root" d="M620 950 C520 960 430 975 330 980 M625 955 C730 965 820 975 930 980" />
            {TREE_NODES.flatMap((n) => n.needs.map((p) => {
              const a = byId[p]; if (!a) return null;
              const lit = done.has(p) && (done.has(n.id) || nodeState(n, done) === 'open');
              return <path key={`${p}-${n.id}`} className={`st-branch${lit ? ' lit' : ''}`}
                stroke={BRANCH_COLORS[n.branch]}
                d={`M${a.x} ${a.y} C ${a.x} ${(a.y + n.y) / 2}, ${n.x} ${(a.y + n.y) / 2}, ${n.x} ${n.y}`} />;
            }))}
            {/* doodle leaves / sun / birds */}
            <circle className="st-sun" cx="1120" cy="90" r="34" />
            <path className="st-doodle" d="M90 120 q14 -14 28 0 q14 -14 28 0 M180 80 q12 -12 24 0 q12 -12 24 0" />
            <path className="st-doodle" d="M60 940 q30 -26 60 0 q30 -26 60 0 M1040 945 q30 -26 60 0 q30 -26 60 0" />
          </svg>
          {TREE_NODES.map((n) => {
            const st = nodeState(n, done);
            return (
              <button key={n.id} type="button" data-node={n.id} data-state={st}
                className={`st-node st-${st}${sel?.id === n.id ? ' sel' : ''}`}
                style={{ left: `${(n.x / 1240) * 100}%`, top: `${(n.y / 980) * 100}%`, '--c': BRANCH_COLORS[n.branch] }}
                onClick={() => setSel(n)}
                aria-label={`${n.label.replace('\n', ' ')} — ${st}`}>
                <span>{st === 'done' ? '✓' : st === 'locked' ? '🔒' : '●'}</span>
                {n.label.split('\n').map((l) => <b key={l}>{l}</b>)}
              </button>
            );
          })}
        </div>
      </div>
      {sel && (
        <div className="st-card" role="dialog" aria-label={sel.label.replace('\n', ' ')}>
          <button className="st-x" onClick={() => setSel(null)} aria-label="Close">✕</button>
          <h2>{sel.label.replace('\n', ' ')}</h2>
          <p>{sel.learn}</p>
          {nodeState(sel, done) === 'locked'
            ? <p className="st-lock">🔒 first finish: {sel.needs.filter((x) => !done.has(x)).map((x) => byId[x].label.replace('\n', ' ')).join(' + ')}</p>
            : <>
              {sel.building && <button className="st-go" onClick={() => openLesson(sel)}>▶ start lesson</button>}
              {nodeState(sel, done) !== 'done'
                ? <button className="st-go alt" onClick={() => setDone(markTreeDone(sel.id))}>✓ learnt it — unlock next</button>
                : <p className="st-lock">✓ done — branch unlocked</p>}
            </>}
        </div>
      )}
    </div>
  );
}
