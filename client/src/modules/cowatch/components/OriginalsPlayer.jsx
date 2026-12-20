import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX, ChevronRight } from 'lucide-react';
import { EPISODES, EP_SECONDS, beatAt } from '../originalsSeries.js';

// Realistic human serial player: photoreal scene stills, slow cinematic
// push-in / pan per dialogue beat (serial close-up feel), Hindi-first
// captions + device dubbing voice in selected language.
const VOICE_LANG = { hi: 'hi-IN', en: 'en-IN', te: 'te-IN', ta: 'ta-IN' };
// beat camera moves: scale + focal point (close-ups alternate speakers)
const CAM = [
  { s: 1.12, x: 50, y: 38 }, { s: 1.34, x: 32, y: 34 }, { s: 1.38, x: 70, y: 34 },
  { s: 1.28, x: 50, y: 30 }, { s: 1.52, x: 50, y: 36 },
];
export default function OriginalsPlayer({ epIndex, lang, onNext, onClose }) {
  const ep = EPISODES[epIndex];
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [voice, setVoice] = useState(true);
  const tRef = useRef(0);
  const beat = beatAt(t);
  const ended = t >= EP_SECONDS - 0.05;
  const line = ep.beats[beat];

  useEffect(() => { tRef.current = 0; setT(0); setPlaying(true); }, [epIndex]);
  useEffect(() => {
    if (!playing || ended) return;
    const id = setInterval(() => {
      tRef.current = Math.min(EP_SECONDS, tRef.current + 0.1);
      setT(tRef.current);
      if (tRef.current >= EP_SECONDS) setPlaying(false);
    }, 100);
    return () => clearInterval(id);
  }, [playing, ended, epIndex]);
  useEffect(() => { // Hindi dubbing voice (device voice, honest)
    if (!voice || !playing || ended) return;
    const u = new SpeechSynthesisUtterance(line[lang] || line.hi);
    u.lang = VOICE_LANG[lang] || 'hi-IN'; u.rate = 0.96; u.pitch = line.speaker === 'Arjun' ? 0.85 : 1.08;
    window.speechSynthesis?.cancel(); window.speechSynthesis?.speak(u);
  }, [beat, voice, lang, epIndex]); // eslint-disable-line
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const seek = (v) => { tRef.current = Number(v); setT(Number(v)); };
  const cam = CAM[beat];
  const beatProg = (t - beat * 10) / 10;
  const scale = cam.s + beatProg * 0.07;
  return (
    <div className="cws-orig-player">
      <div className="cws-orig-stage" data-testid="originals-stage" onClick={() => !ended && setPlaying(!playing)}>
        <img src={ep.scene} alt={`${ep.title} scene`} draggable="false"
          style={{ transform: `scale(${scale})`, transformOrigin: `${cam.x}% ${cam.y}%` }} />
        <div className="cws-orig-vignette" />
        {ep.scene.includes('rain') && <div className="cws-orig-rain" />}
      </div>
      <div className="cws-orig-segments">{ep.beats.map((_, i) => (
        <span key={i} className={i < beat ? 'done' : i === beat ? 'now' : ''}>
          <i style={{ width: i === beat ? `${beatProg * 100}%` : undefined }} /></span>))}</div>
      <div className="cws-orig-top">
        <span>COGETHER ORIGINAL · EP {ep.n}/10 · {ep.genre.toUpperCase()}</span><b>{ep.title}</b>
      </div>
      {!playing && !ended && <div className="cws-orig-bigplay"><Play size={44} /></div>}
      <div className="cws-orig-caption" key={`${epIndex}-${beat}-${lang}`}>
        <em>{line.speaker}</em>{line[lang] || line.hi}
      </div>
      {ended && <div className="cws-orig-end"><span>CLIFFHANGER</span><b>{ep.cliff}</b>
        {epIndex < 9
          ? <button className="cws-red" onClick={onNext}>Next episode <ChevronRight size={16} /></button>
          : <button className="cws-red" onClick={onClose}>Season 2 soon — back to Shorts</button>}</div>}
      <div className="cws-orig-controls">
        <button aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (ended) seek(0); setPlaying(!playing); }}>{playing ? <Pause size={19} /> : <Play size={19} />}</button>
        <button aria-label="Restart" onClick={() => { seek(0); setPlaying(true); }}><RotateCcw size={17} /></button>
        <input aria-label="Seek" type="range" min="0" max={EP_SECONDS} step="0.1" value={t} onChange={(e) => seek(e.target.value)} />
        <span>{Math.floor(t)}s</span>
        <button aria-label="Dubbing voice" className={voice ? 'on' : ''} onClick={() => { setVoice(!voice); if (voice) window.speechSynthesis?.cancel(); }}>
          {voice ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
      </div>
    </div>
  );
}
export function EpisodeThumb({ ep }) {
  return (
    <span className="cws-orig-thumbwrap">
      <img src={ep.scene} alt={`Episode ${ep.n} ${ep.title}`} className="cws-orig-thumb" loading="lazy" />
      <b className="cws-orig-epno">EP {ep.n}</b>
    </span>
  );
}
