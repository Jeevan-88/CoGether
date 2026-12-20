import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, Lock, Play } from 'lucide-react';
import { buildSerials, trialState, partLocked, SHORTS_LANGUAGES, TRIAL_DAYS } from '../shortsSeries.js';
import { ORIGINALS, EPISODES } from '../originalsSeries.js';
import OriginalsPlayer, { EpisodeThumb } from './OriginalsPlayer.jsx';
import './ShortsFeed.css';

// Insta-scroll Shorts: story serials Part 1..N, cliffhanger next-next,
// 7-day free trial then Keypass ₹49 lock (honest: payment not live yet),
// Telugu roasting behind an 18+ age gate, dubbing language selector.
export default function ShortsFeed({ shorts, onExit, onWatch }) {
  const serials = useMemo(() => buildSerials(shorts), [shorts]);
  const [openId, setOpenId] = useState(null);
  const [origEp, setOrigEp] = useState(null); // null | 'season' | episode index
  const [lang, setLang] = useState('hi');
  const [ageOk, setAgeOk] = useState(() => sessionStorage.getItem('cw-shorts-18') === '1');
  const [watched, setWatched] = useState(() => { try { return JSON.parse(localStorage.getItem('cw-shorts-watched') || '[]'); } catch { return []; } });
  const [trialStart] = useState(() => {
    if (new URLSearchParams(window.location.search).get('shortsTrial') === 'expired') return Date.now() - 8 * 86400000;
    let s = Number(localStorage.getItem('cw-shorts-trial-start') || 0);
    if (!s) { s = Date.now(); localStorage.setItem('cw-shorts-trial-start', String(s)); }
    return s;
  });
  const trial = trialState(trialStart);
  const feedRef = useRef(null);
  const open = serials.find((s) => s.id === openId);
  const langNote = SHORTS_LANGUAGES.find((l) => l.code === lang)?.note;
  const markWatched = (id) => setWatched((w) => { const n = w.includes(id) ? w : [...w, id]; localStorage.setItem('cw-shorts-watched', JSON.stringify(n)); return n; });
  const nextPart = (i) => feedRef.current?.children[i + 1]?.scrollIntoView({ behavior: 'smooth' });

  const langSelect = (
    <label className="cws-lang"><select aria-label="Dubbing language" value={lang} onChange={(e) => setLang(e.target.value)}>
      {SHORTS_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select><ChevronDown size={14} /></label>);

  if (typeof origEp === 'number') {
    const ep = EPISODES[origEp];
    const locked = partLocked(ep.n, trial);
    return (
      <div className="cws">
        <button className="cws-exit" onClick={() => setOrigEp('season')}><ArrowLeft size={16} /> {ORIGINALS.title}</button>
        {langSelect}
        {locked
          ? <div className="cws-gate"><Lock size={30} /><h2>Episode {ep.n} is locked</h2>
              <p>Your {TRIAL_DAYS}-day free trial ended. Keypass ₹49 unlocks the full season.</p>
              <button className="cws-red" disabled>Keypass ₹49 — payment opening soon</button>
              <span className="cws-dim">Episode 1–2 stay free. No fake checkout.</span></div>
          : <OriginalsPlayer epIndex={origEp} lang={lang}
              onNext={() => { markWatched(`orig-${ep.n}`); setOrigEp(origEp + 1); }}
              onClose={() => { markWatched(`orig-${ep.n}`); setOrigEp('season'); }} />}
      </div>);
  }

  if (origEp === 'season') return (
    <div className="cws cws-home">
      <button className="cws-exit" onClick={() => setOrigEp(null)}><ArrowLeft size={16} /> Shorts</button>
      {langSelect}
      <header className="cws-head"><span className="cws-trial">COGETHER ORIGINAL · OUR OWN CREATION</span>
        <h1>{ORIGINALS.title}</h1><p>{ORIGINALS.season} — {ORIGINALS.hook}</p>
        <p className="cws-dim">Realistic human drama · romance, family, thriller, comedy, wedding, revenge · 10 episodes · Hindi dialogue, captions + dubbing in Hindi / Telugu / Tamil / English · cliffhanger har episode mein.</p></header>
      <div className="cws-grid">{EPISODES.map((ep, i) => (
        <button key={ep.n} className="cws-card" onClick={() => setOrigEp(i)}>
          <EpisodeThumb ep={ep} />
          <span className="cws-cardcopy"><b>Ep {ep.n} · {ep.title}</b>
            <span>{ep.genre}</span><span>{ep.cliff}</span>
            <span className="cws-play">{partLocked(ep.n, trial) ? <><Lock size={14} /> Keypass</> : <><Play size={14} /> Watch</>}
              {watched.includes(`orig-${ep.n}`) && <> · <Check size={13} /> watched</>}</span></span>
        </button>))}</div>
    </div>
  );

  if (open?.adult && !ageOk) return (
    <div className="cws"><button className="cws-exit" onClick={() => setOpenId(null)}><ArrowLeft size={16} /> Shorts</button>
      <div className="cws-gate"><span className="cws-18">18+</span><h2>{open.title}</h2>
        <p>Telugu roasting with adult language (boothulu). No hate, no targeting real people. Confirm you are 18 or older.</p>
        <button className="cws-red" onClick={() => { sessionStorage.setItem('cw-shorts-18', '1'); setAgeOk(true); }}>I am 18+ — enter</button>
        <button className="cws-ghost" onClick={() => setOpenId(null)}>Go back</button></div></div>
  );

  if (open) return (
    <div className="cws">
      <button className="cws-exit" onClick={() => setOpenId(null)}><ArrowLeft size={16} /> {open.title}</button>
      <label className="cws-lang"><select aria-label="Dubbing language" value={lang} onChange={(e) => setLang(e.target.value)}>
        {SHORTS_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select><ChevronDown size={14} /></label>
      {open.comingSoon
        ? <div className="cws-gate"><span className="cws-18">18+</span><h2>Telugu Roast Room</h2>
            <p>Roast serial parts are being licensed from Telugu creators — Part 1 drops here soon. Adult language, age-gated, no hate.</p>
            <p className="cws-dim">Creators: earn per view when the creator lane opens. Views payout is not live yet — nothing fake promised.</p></div>
        : <div className="cws-feed" ref={feedRef}>{open.parts.map((m, i) => {
            const locked = partLocked(m.part, trial);
            return <section key={m.id} className="cws-part">
              {locked
                ? <div className="cws-locked"><img src={m.thumb} alt="" /><div className="cws-lockbox">
                    <Lock size={26} /><b>Part {m.part} is locked</b>
                    <span>Your {TRIAL_DAYS}-day free trial ended. Keypass ₹49 unlocks every part.</span>
                    <button className="cws-red" disabled>Keypass ₹49 — payment opening soon</button>
                    <span className="cws-dim">Part 1–2 stay free. No fake checkout.</span></div></div>
                : <iframe title={`${open.title} Part ${m.part}`} allow="autoplay; encrypted-media" allowFullScreen loading="lazy"
                    onLoad={() => markWatched(m.id)}
                    src={`https://www.youtube-nocookie.com/embed/${m.youtubeId}?autoplay=0&mute=1&loop=1&playlist=${m.youtubeId}&controls=0&modestbranding=1&rel=0&playsinline=1&vq=hd1080&cc_load_policy=1&hl=${lang}`} />}
              <div className="cws-copy">
                <span className="cws-partno">PART {m.part} / {open.parts.length}{watched.includes(m.id) && <> · <Check size={13} /> watched</>}</span>
                <b>{m.title}</b><span className="cws-hook">{m.hook}</span>
                <span className="cws-dim">{m.channel} · {langNote}</span>
                <div className="cws-actions">
                  {i < open.parts.length - 1 && <button className="cws-red" onClick={() => nextPart(i)}>Next part →</button>}
                  {!locked && <button className="cws-ghost" onClick={() => onWatch(m)}>Watch with friend</button>}
                </div>
              </div></section>;
          })}</div>}
    </div>
  );

  return (
    <div className="cws cws-home">
      <button className="cws-exit" onClick={onExit}><ArrowLeft size={16} /> CoWatch</button>
      <header className="cws-head"><h1>Shorts Serials</h1>
        <p>AI story parts with cliffhangers — next, next, next.</p>
        <span className="cws-trial">{trial.active
          ? `${TRIAL_DAYS}-day free trial · ${trial.daysLeft} day${trial.daysLeft === 1 ? '' : 's'} left · then Keypass ₹49`
          : 'Free trial ended · Part 1–2 free · Keypass ₹49 unlocks all (payment opening soon)'}</span>
        <span className="cws-dim">Creators earn per view — payout lane opening soon, not live yet.</span></header>
      <div className="cws-grid">
        <button className="cws-card cws-orig-card" onClick={() => setOrigEp('season')}>
          <EpisodeThumb ep={EPISODES[0]} />
          <span className="cws-cardcopy"><b>{ORIGINALS.title}</b>
            <span>{ORIGINALS.tag}</span><span>{ORIGINALS.season} · 10 episodes · {ORIGINALS.hook}</span>
            <span className="cws-play"><Play size={14} /> Start Episode 1</span></span>
        </button>
        {serials.map((s) => (
        <button key={s.id} className="cws-card" onClick={() => setOpenId(s.id)}>
          {s.thumb ? <img src={s.thumb} alt="" loading="lazy" /> : <span className="cws-nothumb">18+</span>}
          <span className="cws-cardcopy"><b>{s.title}</b>
            <span>{s.tag}{s.adult ? ' · 18+' : ''}</span>
            <span>{s.comingSoon ? 'Coming soon' : `${s.parts.length} parts · Part 1 free`}</span>
            <span className="cws-play"><Play size={14} /> {s.comingSoon ? 'Preview' : 'Start Part 1'}</span></span>
        </button>))}</div>
    </div>
  );
}
