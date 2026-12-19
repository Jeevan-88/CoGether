import React, { useEffect, useRef, useState } from 'react';
import {
  createCometState, stepComet, cometTap, hourlySeed, COMET,
} from './wave3Logic.js';
import { postGameSync } from './builtinGames.js';
import { waveBtn, waveShell, waveHud, useBestScore } from './wave3Shared.jsx';
import { ParticleBurst, copyResult, isMuted, sfx, toggleMuted, muteBtnStyle } from './juice.jsx';

/**
 * Comet Catch — original CoPlay reaction game.
 * Comets flare up across the night sky and burn out fast. Tap them before
 * they fade: quicker taps and longer combos score more. 45 seconds, and
 * the comet shower is seeded hourly so room partners chase the same sky.
 */

export default function CometCatch() {
  const stateRef = useRef(null);
  if (!stateRef.current) stateRef.current = createCometState(hourlySeed());
  const [phase, setPhase] = useState('idle'); // idle | playing | over
  const [, setTick] = useState(0);
  const [best, recordBest] = useBestScore('cogether_best_comet-catch');
  const [bursts, setBursts] = useState([]);
  const [copied, setCopied] = useState(false);
  const [mutedUi, setMutedUi] = useState(isMuted());
  const state = stateRef.current;
  const timeLeft = Math.max(0, Math.ceil(COMET.duration - state.time));

  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const id = setInterval(() => {
      const events = stepComet(stateRef.current, 0.05);
      setTick((t) => t + 1);
      if (events.includes('expired')) sfx.thud();
      if (events.includes('over')) {
        if (stateRef.current.score >= 2500) sfx.fanfare(); else sfx.chime(2);
        setPhase('over');
        recordBest(stateRef.current.score);
        postGameSync({
          score: stateRef.current.score, over: true,
          won: stateRef.current.score >= 2500,
        });
      }
    }, 50);
    return () => clearInterval(id);
    // recordBest is stable enough for this interval's lifetime
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => { postGameSync({ score: state.score }); }, [state.score]);

  const start = () => {
    stateRef.current = createCometState(hourlySeed());
    setTick((t) => t + 1);
    postGameSync({ score: 0 });
    setPhase('playing');
  };

  const tap = (target) => {
    if (phase !== 'playing') return;
    const gained = cometTap(state, target.id);
    if (gained > 0) {
      sfx.pop(state.combo);
      const burstId = `${target.id}-${Date.now()}`;
      setBursts((b) => [...b.slice(-5), { id: burstId, x: target.x, y: target.y }]);
    }
    setTick((t) => t + 1);
  };

  const share = async () => {
    const ok = await copyResult(
      `Comet Catch on CoGether: ${state.score.toLocaleString()} points, ${state.hits} comets, best combo x${state.bestCombo}. Beat my sky?`
    );
    setCopied(ok);
    setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div style={waveShell('#0d2149')}>
      <div style={waveHud}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>☄️ Comet Catch</span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 20 }}>{state.score.toLocaleString()}</b></span>
        <span>Time <b style={{ color: timeLeft <= 10 && phase === 'playing' ? '#F87171' : '#fff', fontSize: 20 }}>{timeLeft}s</b></span>
        <span>Combo <b style={{ color: '#7DD3FC', fontSize: 20 }}>×{state.combo}</b></span>
        <span style={{ opacity: 0.85 }}>Best {best.toLocaleString()}</span>
        <button type="button" style={muteBtnStyle} onClick={() => setMutedUi(toggleMuted())}>
          {mutedUi ? 'Sound off' : 'Sound on'}
        </button>
      </div>

      <div
        aria-label="Comet Catch sky"
        style={{
          position: 'relative', width: 'min(92vw, 560px)', height: 'min(52vh, 340px)',
          minHeight: 240, borderRadius: 20, overflow: 'hidden',
          background: 'radial-gradient(circle at 78% 16%, rgba(255,243,176,0.20), transparent 26%), linear-gradient(180deg,#0a1836,#05070f)',
          border: '1px solid rgba(255,255,255,0.16)',
          boxShadow: 'inset 0 0 60px rgba(0,0,0,0.55)',
          touchAction: 'manipulation',
        }}
      >
        {phase === 'playing' && state.targets.map((t) => {
          const remaining = Math.max(0, 1 - (state.time - t.born) / t.life);
          const size = 34 + remaining * 34;
          return (
            <button
              key={t.id} type="button"
              aria-label="Catch this comet"
              onPointerDown={(e) => { e.preventDefault(); tap(t); }}
              style={{
                position: 'absolute', left: `${t.x}%`, top: `${t.y}%`,
                width: size, height: size, borderRadius: '50%',
                transform: 'translate(-50%, -50%)', padding: 0, cursor: 'pointer',
                border: '2px solid rgba(255,255,255,0.85)',
                background: 'radial-gradient(circle at 38% 34%, #FFF7CC, #FFD60A 45%, #F97316 78%, rgba(249,115,22,0.15))',
                boxShadow: `0 0 ${14 + remaining * 26}px rgba(255,183,3,0.8)`,
                opacity: 0.35 + remaining * 0.65,
              }}
            />
          );
        })}
        {bursts.map((b) => (
          <span key={b.id} style={{ position: 'absolute', left: `${b.x}%`, top: `${b.y}%`, width: 1, height: 1 }}>
            <ParticleBurst
              burstKey={b.id}
              colors={['#FFF7CC', '#FFD60A', '#F97316', '#7DD3FC']}
              count={16}
              onDone={() => setBursts((all) => all.filter((x) => x.id !== b.id))}
            />
          </span>
        ))}
        {phase !== 'playing' && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 12, padding: 20,
            textAlign: 'center',
          }}>
            <div style={{ fontSize: 16, maxWidth: 380, lineHeight: 1.45 }}>
              {phase === 'over'
                ? `Time! You caught ${state.hits} comets (best combo ×${state.bestCombo}) for ${state.score.toLocaleString()} points.`
                : `Comets burn out in about a second. Tap them fast — speed and combos multiply your score. ${COMET.duration} seconds on the clock.`}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <button type="button" style={waveBtn} onClick={start}>
                {phase === 'over' ? 'Catch again' : 'Start catching'}
              </button>
              {phase === 'over' && (
                <button type="button" style={waveBtn} onClick={share}>
                  {copied ? 'Copied!' : 'Copy result'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div style={{ fontSize: 12, opacity: 0.7 }}>
        Same hourly comet shower for everyone in the room · 2,500 points wins the duel
      </div>
    </div>
  );
}
