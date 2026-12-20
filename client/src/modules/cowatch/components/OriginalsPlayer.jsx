import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX, ChevronRight, Music } from 'lucide-react';
import { EPISODES, EP_SECONDS, beatAt, clipFor, emotionAt, voiceProfile, EMOTION_GRADE, EMOTION_SPEED } from '../originalsSeries.js';

// Aakhri Message — complete animated-video serial player.
// Real generated motion clips (same cast/clothes as the stills): speaking lip
// movement, expression shifts, rain/garland/monitor motion, camera push-in.
// Per dialogue beat: emotion direction drives voice pitch/pace/volume,
// colour grade, clip speed, camera focal point (speaker close-up), karaoke
// caption word highlight, and a soft dramatic score. Still = poster/fallback.
const VOICE_LANG = { hi: 'hi-IN', en: 'en-IN', te: 'te-IN', ta: 'ta-IN' };
// Speaker focal points (%) per scene composition for close-up framing.
const FOCAL = {
  wedding: { Aanya: [34, 40], Arjun: [47, 30], Maa: [84, 40] },
  rain: { Aanya: [32, 44], Arjun: [68, 40], Maa: [50, 40] },
  haveli: { Aanya: [20, 42], Arjun: [86, 34], Maa: [55, 46] },
  hospital: { Aanya: [80, 58], Arjun: [62, 30], Maa: [28, 52] },
};
const sceneKey = (ep) => (ep.scene.match(/scene-(\w+)\./) || [])[1] || 'wedding';
// D-minor serial score chords per emotion mood (WebAudio pad, very soft).
const CHORDS = { dark: [146.83, 174.61, 220], warm: [174.61, 220, 261.63], tense: [138.59, 174.61, 207.65] };
const moodOf = (e) => (['love', 'comedy', 'forgiveness'].includes(e) ? 'warm' : ['shock', 'fear', 'mystery', 'revenge'].includes(e) ? 'tense' : 'dark');

export default function OriginalsPlayer({ epIndex, lang, onNext, onClose }) {
  const ep = EPISODES[epIndex];
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [voice, setVoice] = useState(true);
  const [score, setScore] = useState(true);
  const [clipOk, setClipOk] = useState(true);
  const tRef = useRef(0);
  const videoRef = useRef(null);
  const audioRef = useRef(null);
  const beat = beatAt(t);
  const ended = t >= EP_SECONDS - 0.05;
  const line = ep.beats[beat];
  const emotion = emotionAt(epIndex, beat);
  const text = line[lang] || line.hi;
  const words = text.split(/\s+/);
  const beatProg = Math.min(1, Math.max(0, (t - beat * 10) / 10));
  const activeWord = Math.min(words.length - 1, Math.floor(beatProg * words.length));

  useEffect(() => { tRef.current = 0; setT(0); setPlaying(true); setClipOk(true); }, [epIndex]);
  useEffect(() => {
    if (!playing || ended) return;
    let raf; let last = performance.now();
    const tick = (now) => {
      tRef.current = Math.min(EP_SECONDS, tRef.current + (now - last) / 1000);
      last = now; setT(tRef.current);
      if (tRef.current >= EP_SECONDS) { setPlaying(false); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, ended, epIndex]);

  // Motion clip follows play state + emotion speed (slow-mo grief/shock).
  useEffect(() => {
    const v = videoRef.current; if (!v) return;
    v.playbackRate = EMOTION_SPEED[emotion] || 1;
    if (playing && !ended) v.play().catch(() => {}); else v.pause();
  }, [playing, ended, emotion, epIndex, clipOk]);

  // Emotional dubbing voice: best device voice for language, clause-by-clause
  // with dramatic pauses, pitch/pace/volume from speaker + emotion.
  useEffect(() => {
    if (!voice || !playing || ended || !window.speechSynthesis) return;
    const prof = voiceProfile(line.speaker, emotion);
    const voices = window.speechSynthesis.getVoices();
    const want = VOICE_LANG[lang] || 'hi-IN';
    const pick = voices.find((v) => v.lang === want) || voices.find((v) => v.lang?.startsWith(want.slice(0, 2)));
    const clauses = text.split(/(?<=[।.!?…—])\s*/).filter(Boolean);
    window.speechSynthesis.cancel();
    clauses.forEach((c) => {
      const u = new SpeechSynthesisUtterance(c);
      u.lang = want; if (pick) u.voice = pick;
      u.pitch = prof.pitch; u.rate = prof.rate; u.volume = prof.volume;
      window.speechSynthesis.speak(u);
    });
  }, [beat, voice, lang, epIndex]); // eslint-disable-line
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  // Soft dramatic score pad, chord mood follows emotion.
  useEffect(() => {
    if (!score || !playing || ended) return;
    try {
      audioRef.current = audioRef.current || new (window.AudioContext || window.webkitAudioContext)();
      const ctx = audioRef.current; ctx.resume().catch(() => {});
      const gain = ctx.createGain(); gain.gain.value = 0;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 900;
      gain.connect(filter); filter.connect(ctx.destination);
      const oscs = CHORDS[moodOf(emotion)].map((f) => {
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(gain); o.start(); return o;
      });
      gain.gain.linearRampToValueAtTime(0.035, ctx.currentTime + 1.2);
      gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 9.6);
      const stop = setTimeout(() => oscs.forEach((o) => { try { o.stop(); } catch { /* done */ } }), 10000);
      return () => { clearTimeout(stop); gain.gain.cancelScheduledValues(ctx.currentTime); gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.4); setTimeout(() => oscs.forEach((o) => { try { o.stop(); } catch { /* done */ } }), 500); };
    } catch { return undefined; }
  }, [beat, score, playing, ended, epIndex]); // eslint-disable-line

  const seek = (v) => { tRef.current = Number(v); setT(Number(v)); window.speechSynthesis?.cancel(); };
  const [fx, fy] = (FOCAL[sceneKey(ep)] || FOCAL.wedding)[line.speaker] || [50, 40];
  const intensity = ['shock', 'anger', 'revenge'].includes(emotion) ? 0.16 : 0.09;
  const scale = 1.14 + beatProg * intensity + Math.sin(t * 0.7) * 0.008; // push-in + handheld sway
  const swayX = Math.sin(t * 0.55) * 0.6; const swayY = Math.cos(t * 0.42) * 0.5;
  const grade = EMOTION_GRADE[emotion] || 'none';

  return (
    <div className="cws-orig-player">
      <div className="cws-orig-stage" data-testid="originals-stage" onClick={() => !ended && setPlaying(!playing)}>
        <div className="cws-orig-cam" key={`${epIndex}-${beat}`}
          style={{ transform: `scale(${scale}) translate(${swayX}%, ${swayY}%)`, transformOrigin: `${fx}% ${fy}%`, filter: grade }}>
          <img src={ep.scene} alt={`${ep.title} scene`} draggable="false" />
          {clipOk && (
            <video ref={videoRef} className="cws-orig-clip" data-testid="originals-clip"
              src={clipFor(ep.scene)} poster={ep.scene} autoPlay muted loop playsInline
              onError={() => setClipOk(false)} />
          )}
        </div>
        <div className="cws-orig-vignette" />
        <div className="cws-orig-grain" />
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
        <em>{line.speaker} · {emotion}</em>
        <span className="cws-orig-words">{words.map((w, i) => (
          <span key={i} className={i === activeWord && playing ? 'say' : i < activeWord ? 'said' : ''}>{w} </span>))}</span>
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
        <button aria-label="Dramatic score" className={score ? 'on' : ''} onClick={() => setScore(!score)}><Music size={17} /></button>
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
