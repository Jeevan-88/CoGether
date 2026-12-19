import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createEchoState, echoPress, hourlySeed, ECHO } from './wave3Logic.js';
import { postGameSync } from './builtinGames.js';
import { waveBtn, waveShell, waveHud, useBestScore } from './wave3Shared.jsx';
import { copyResult, isMuted, shakeEl, sfx, toggleMuted, muteBtnStyle } from './juice.jsx';

/**
 * Echo Tiles — original CoPlay memory game.
 * Watch the tiles light up, then repeat the sequence. Each round adds a
 * tile; three mistakes end the run. The sequence is seeded hourly, so
 * everyone in the room echoes the identical pattern.
 */

const TILES = [
  { bg: 'linear-gradient(145deg,#FFD60A,#F59E0B)', glyph: '◆', name: 'amber diamond' },
  { bg: 'linear-gradient(145deg,#F87171,#C11E25)', glyph: '●', name: 'ruby circle' },
  { bg: 'linear-gradient(145deg,#38BDF8,#2563EB)', glyph: '▲', name: 'sapphire triangle' },
  { bg: 'linear-gradient(145deg,#34D399,#059669)', glyph: '■', name: 'emerald square' },
  { bg: 'linear-gradient(145deg,#C084FC,#7C3AED)', glyph: '✦', name: 'violet star' },
  { bg: 'linear-gradient(145deg,#F9A8D4,#DB2777)', glyph: '♥', name: 'pink heart' },
];

export default function EchoTiles() {
  const stateRef = useRef(null);
  if (!stateRef.current) stateRef.current = createEchoState(hourlySeed());
  const [phase, setPhase] = useState('idle'); // idle | watch | input | over
  const [lit, setLit] = useState(null);
  const [pressed, setPressed] = useState(null);
  const [, setTick] = useState(0);
  const [message, setMessage] = useState('Watch the tiles, then echo them back');
  const [best, recordBest] = useBestScore('cogether_best_echo-tiles');
  const [copied, setCopied] = useState(false);
  const [mutedUi, setMutedUi] = useState(isMuted());
  const boardRef = useRef(null);
  const timersRef = useRef([]);
  const state = stateRef.current;

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };
  useEffect(() => clearTimers, []);
  useEffect(() => { postGameSync({ score: state.score }); }, [state.score]);

  const playSequence = useCallback(() => {
    clearTimers();
    setPhase('watch');
    setMessage('Watch…');
    const seq = stateRef.current.sequence;
    const stepMs = Math.max(340, 620 - stateRef.current.round * 28);
    seq.forEach((tile, i) => {
      timersRef.current.push(setTimeout(() => { setLit(tile); sfx.blip(tile); }, 450 + i * stepMs));
      timersRef.current.push(setTimeout(() => setLit(null), 450 + i * stepMs + stepMs * 0.62));
    });
    timersRef.current.push(setTimeout(() => {
      setPhase('input');
      setMessage(`Your turn — echo ${seq.length} tiles`);
    }, 450 + seq.length * stepMs + 120));
  }, []);

  const start = () => {
    stateRef.current = createEchoState(hourlySeed());
    setTick((t) => t + 1);
    postGameSync({ score: 0 });
    playSequence();
  };

  const press = (tile) => {
    if (phase !== 'input') return;
    setPressed(tile);
    sfx.blip(tile);
    setTimeout(() => setPressed(null), 180);
    const events = echoPress(state, tile);
    setTick((t) => t + 1);
    if (events.includes('won')) {
      sfx.fanfare();
      setPhase('over');
      setMessage(`Perfect echo! You cleared all ${ECHO.maxRounds} rounds 🎉`);
      recordBest(state.score);
      postGameSync({ score: state.score, over: true, won: true });
    } else if (events.includes('over')) {
      sfx.buzz();
      shakeEl(boardRef.current);
      setPhase('over');
      setMessage(`Out of lives in round ${state.round} — the tiles keep their secret`);
      recordBest(state.score);
      postGameSync({ score: state.score, over: true, won: false });
    } else if (events.includes('wrong')) {
      sfx.buzz();
      shakeEl(boardRef.current);
      setMessage(`Wrong tile — ${state.lives} ${state.lives === 1 ? 'life' : 'lives'} left. Watch again`);
      timersRef.current.push(setTimeout(playSequence, 900));
      setPhase('watch');
    } else if (events.includes('round')) {
      sfx.chime(state.round);
      setMessage(`Round ${state.round} — one tile longer`);
      timersRef.current.push(setTimeout(playSequence, 800));
      setPhase('watch');
    } else {
      setMessage(`Good — ${state.sequence.length - state.inputIndex} to go`);
    }
  };

  return (
    <div style={waveShell('#241145')}>
      <div style={waveHud}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>🔔 Echo Tiles</span>
        <span>Round <b style={{ color: '#FFE500', fontSize: 20 }}>{state.round}/{ECHO.maxRounds}</b></span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 20 }}>{state.score.toLocaleString()}</b></span>
        <span aria-label={`${state.lives} lives left`}>{'♥'.repeat(state.lives)}{'♡'.repeat(ECHO.lives - state.lives)}</span>
        <span style={{ opacity: 0.85 }}>Best {best.toLocaleString()}</span>
        <button type="button" style={muteBtnStyle} onClick={() => setMutedUi(toggleMuted())}>
          {mutedUi ? 'Sound off' : 'Sound on'}
        </button>
      </div>

      <div
        ref={boardRef}
        role="grid" aria-label="Echo Tiles board"
        style={{
          display: 'grid', gridTemplateColumns: 'repeat(3, min(22vw, 104px))',
          gap: 10, padding: 12, borderRadius: 20,
          background: 'rgba(255,255,255,0.06)',
          border: '1px solid rgba(255,255,255,0.14)',
        }}
      >
        {TILES.map((tile, i) => {
          const active = lit === i || pressed === i;
          return (
            <button
              key={tile.name} type="button" role="gridcell"
              aria-label={tile.name}
              onClick={() => press(i)}
              disabled={phase !== 'input'}
              style={{
                aspectRatio: '1.25', borderRadius: 16, padding: 0,
                border: active ? '3px solid #fff' : '1px solid rgba(255,255,255,0.25)',
                background: tile.bg, color: 'rgba(255,255,255,0.95)',
                fontSize: 'min(7vw, 34px)', fontWeight: 900,
                cursor: phase === 'input' ? 'pointer' : 'default',
                opacity: active ? 1 : 0.45,
                transform: active ? 'scale(1.07)' : 'scale(1)',
                boxShadow: active ? '0 0 34px rgba(255,229,0,0.55)' : 'none',
                transition: 'opacity 140ms ease, transform 140ms ease, box-shadow 140ms ease',
                textShadow: '0 1px 3px rgba(0,0,0,0.45)',
              }}
            >
              {tile.glyph}
            </button>
          );
        })}
      </div>

      <div style={{ minHeight: 22, fontSize: 14, textAlign: 'center' }} aria-live="polite">
        {message}
      </div>
      {(phase === 'idle' || phase === 'over') && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" style={waveBtn} onClick={start}>
            {phase === 'over' ? 'Echo again' : 'Start echoing'}
          </button>
          {phase === 'over' && (
            <button
              type="button"
              style={waveBtn}
              onClick={async () => {
                const ok = await copyResult(
                  `Echo Tiles on CoGether: reached round ${state.round}/${ECHO.maxRounds} for ${state.score.toLocaleString()} points. Echo that.`
                );
                setCopied(ok);
                setTimeout(() => setCopied(false), 2200);
              }}
            >
              {copied ? 'Copied!' : 'Copy result'}
            </button>
          )}
        </div>
      )}
      <div style={{ fontSize: 12, opacity: 0.7 }}>
        Same hourly sequence for everyone in the room · clear {ECHO.maxRounds} rounds to win
      </div>
    </div>
  );
}
