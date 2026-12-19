import React, { useEffect, useState } from 'react';
import {
  createLetterState, letterRound, letterEntryWord, letterPick, letterUndo,
  letterSubmit, letterSkip, hourlySeed, LETTER,
} from './wave4Logic.js';
import { postGameSync } from './builtinGames.js';
import { waveBtn, useBestScore } from './wave3Shared.jsx';

/**
 * Letter Lantern — original anagram game under a string of glowing
 * lanterns. Eight seeded words, tap the letter tiles in order, read
 * the clue, protect your streak. Three wrong tries reveal the word.
 * The word set is seeded hourly, so the room unscrambles together.
 */

const LANTERNS = [
  { left: '4%', top: 6, size: 54, hue: 8, delay: '0s' },
  { left: '18%', top: 26, size: 40, hue: 36, delay: '0.7s' },
  { left: '80%', top: 10, size: 58, hue: 350, delay: '0.3s' },
  { left: '93%', top: 34, size: 38, hue: 44, delay: '1.1s' },
  { left: '64%', top: 2, size: 34, hue: 18, delay: '0.5s' },
  { left: '34%', top: 0, size: 30, hue: 48, delay: '0.9s' },
];

function Lantern({ left, top, size, hue, delay }) {
  return (
    <div aria-hidden="true" style={{
      position: 'absolute', left, top, width: size, pointerEvents: 'none',
      animation: `letterLanternSway 4.6s ease-in-out ${delay} infinite alternate`,
      transformOrigin: '50% -30px',
    }}>
      <div style={{
        width: 2, height: 34, margin: '0 auto',
        background: 'linear-gradient(180deg, rgba(255,255,255,0), rgba(255,220,170,0.7))',
      }} />
      <div style={{
        width: size * 0.44, height: 7, margin: '0 auto', borderRadius: 3,
        background: 'linear-gradient(180deg,#5a3418,#2e1a0a)',
      }} />
      <div style={{
        width: size, height: size * 0.82, borderRadius: '50%',
        background: `radial-gradient(circle at 50% 42%, hsl(${hue} 100% 88%) 0%, hsl(${hue} 96% 64%) 42%, hsl(${hue} 88% 44%) 78%, hsl(${hue} 80% 32%) 100%)`,
        boxShadow: `0 0 ${size * 0.9}px hsl(${hue} 96% 58% / 0.75), inset 0 -8px 16px rgba(120,40,0,0.45)`,
        position: 'relative', overflow: 'hidden',
      }}>
        {[18, 36, 50, 64, 82].map((p) => (
          <div key={p} style={{
            position: 'absolute', top: 0, bottom: 0, left: `${p}%`, width: 2,
            background: 'rgba(120,45,5,0.4)',
            transform: `translateX(-50%) scaleX(${p === 50 ? 1 : 1.6})`,
          }} />
        ))}
      </div>
      <div style={{
        width: size * 0.4, height: 6, margin: '0 auto', borderRadius: 3,
        background: 'linear-gradient(180deg,#2e1a0a,#5a3418)',
      }} />
      <div style={{
        width: 3, height: 16, margin: '0 auto',
        background: `linear-gradient(180deg, hsl(${hue} 90% 55%), transparent)`,
      }} />
    </div>
  );
}

export default function LetterLantern() {
  const [state, setState] = useState(() => createLetterState(hourlySeed()));
  const [, setTick] = useState(0);
  const [message, setMessage] = useState('Tap the tiles to spell the word');
  const [best, recordBest] = useBestScore('cogether_best_letter-lantern');
  const round = letterRound(state);
  const entry = letterEntryWord(state);

  useEffect(() => { postGameSync({ score: state.score }); }, [state.score]);

  const refresh = () => setTick((v) => v + 1);

  const finishIfOver = () => {
    if (state.over) {
      recordBest(state.score);
      postGameSync({ score: state.score, over: true, won: state.won });
      setMessage(state.won
        ? `All lanterns lit — ${state.solved}/${LETTER.rounds} words solved.`
        : `The lanterns dim — ${state.solved}/${LETTER.rounds} words solved.`);
    }
  };

  const pick = (i) => {
    if (letterPick(state, i)) {
      setMessage('Tap the tiles to spell the word');
      refresh();
    }
  };

  const submit = () => {
    const events = letterSubmit(state);
    if (!events.length) return;
    if (events.includes('correct')) {
      setMessage(state.over ? '' : `Lit! Next lantern — round ${state.round + 1} of ${LETTER.rounds}.`);
    } else if (events.includes('revealed')) {
      setMessage(`The word was ${round.word}. Tap Next to carry on.`);
    } else if (events.includes('wrong')) {
      setMessage(`Not quite — ${LETTER.maxWrong - state.wrong} ${LETTER.maxWrong - state.wrong === 1 ? 'try' : 'tries'} left for this lantern.`);
    }
    finishIfOver();
    refresh();
  };

  const skip = () => {
    if (state.revealed) {
      const events = letterSubmit(state); // advances past revealed round
      if (events.includes('round')) setMessage('A fresh lantern swings into view.');
      finishIfOver();
    } else if (letterSkip(state).length) {
      setMessage(`The word was ${round.word}. Tap Next to carry on.`);
    }
    refresh();
  };

  const restart = () => {
    setState(createLetterState(hourlySeed()));
    setMessage('Tap the tiles to spell the word');
    postGameSync({ score: 0 });
  };

  const tileStyle = (used) => ({
    width: 52, height: 60, borderRadius: 14, padding: 0,
    border: '1px solid rgba(255,214,140,0.65)',
    background: used
      ? 'linear-gradient(180deg, rgba(70,52,30,0.55), rgba(40,30,18,0.55))'
      : 'radial-gradient(circle at 50% 30%, #fff3cf 0%, #ffc95e 48%, #e07f1f 100%)',
    color: used ? 'rgba(255,235,200,0.35)' : '#4a2405',
    fontSize: 26, fontWeight: 900, cursor: used ? 'default' : 'pointer',
    fontFamily: 'Barlow, sans-serif',
    boxShadow: used ? 'none' : '0 8px 20px rgba(255,160,50,0.4), inset 0 2px 3px rgba(255,255,255,0.8)',
    transform: used ? 'scale(0.94)' : 'none',
    transition: 'transform 0.12s ease, background 0.12s ease',
  });

  return (
    <div style={{
      position: 'relative', width: '100%', height: '100%', minHeight: 440,
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', gap: 13, padding: '54px 16px 18px',
      boxSizing: 'border-box', color: '#fff', fontFamily: 'Barlow, sans-serif',
      background: 'radial-gradient(circle at 50% -10%, #43306e 0%, #1d1438 46%, #0b0720 100%)',
      overflow: 'hidden',
    }}>
      <style>{`@keyframes letterLanternSway {
        from { transform: rotate(-2.4deg); }
        to { transform: rotate(2.4deg); }
      }`}</style>
      {LANTERNS.map((l, i) => <Lantern key={i} {...l} />)}

      <div style={{
        display: 'flex', gap: 18, alignItems: 'baseline', flexWrap: 'wrap',
        justifyContent: 'center', fontSize: 14, zIndex: 1,
      }}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>
          Letter <span style={{ color: '#FFC95E' }}>Lantern</span>
        </span>
        <span>Round <b style={{ color: '#FFC95E', fontSize: 18 }}>
          {Math.min(state.round + 1, LETTER.rounds)}/{LETTER.rounds}</b></span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 18 }}>{state.score.toLocaleString()}</b></span>
        <span>Streak <b style={{ color: '#7DD3FC', fontSize: 18 }}>×{state.streak}</b></span>
        <span style={{ opacity: 0.85 }}>Best {Math.max(best, state.score).toLocaleString()}</span>
      </div>

      {!state.over ? (
        <>
          <div style={{
            zIndex: 1, textAlign: 'center', padding: '10px 22px', borderRadius: 16,
            background: 'linear-gradient(180deg, rgba(255,214,140,0.16), rgba(255,160,60,0.07))',
            border: '1px solid rgba(255,214,140,0.4)',
            boxShadow: '0 10px 30px rgba(0,0,0,0.4)',
          }}>
            <div style={{ fontSize: 12, letterSpacing: 2, opacity: 0.8, fontWeight: 800 }}>CLUE</div>
            <div style={{ fontSize: 18, fontWeight: 800 }}>{round.clue}</div>
          </div>

          <div
            aria-label={`Your spelling: ${entry || 'empty'}`}
            style={{ display: 'flex', gap: 7, zIndex: 1, minHeight: 58 }}
          >
            {round.word.split('').map((_, i) => {
              const ch = state.revealed ? round.word[i] : entry[i];
              return (
                <span key={i} style={{
                  width: 44, height: 54, borderRadius: 12,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 25, fontWeight: 900,
                  color: state.revealed ? '#7DD3FC' : '#fff8e6',
                  background: ch
                    ? 'linear-gradient(180deg, rgba(255,201,94,0.4), rgba(224,127,31,0.28))'
                    : 'rgba(0,0,0,0.35)',
                  border: i === entry.length && !state.revealed
                    ? '2px solid #FFE500' : '1px solid rgba(255,255,255,0.28)',
                  boxShadow: ch ? '0 6px 16px rgba(255,160,50,0.3)' : 'none',
                }}>
                  {ch || ''}
                </span>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', justifyContent: 'center', zIndex: 1 }}>
            {round.tiles.map((ch, i) => (
              <button
                key={i} type="button" aria-label={`Letter ${ch}`}
                disabled={state.entry.includes(i) || state.revealed}
                onClick={() => pick(i)}
                style={tileStyle(state.entry.includes(i))}
              >
                {ch}
              </button>
            ))}
          </div>

          <div aria-live="polite" style={{ minHeight: 22, fontSize: 14.5, textAlign: 'center', zIndex: 1 }}>
            {message}
          </div>

          <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', justifyContent: 'center', zIndex: 1 }}>
            <button
              type="button" style={waveBtn}
              onClick={() => { if (letterUndo(state)) refresh(); }}
            >
              Undo
            </button>
            {state.revealed ? (
              <button type="button" style={waveBtn} onClick={skip}>Next lantern</button>
            ) : (
              <>
                <button
                  type="button"
                  style={{ ...waveBtn, opacity: entry.length === round.word.length ? 1 : 0.45 }}
                  onClick={submit}
                >
                  Light it
                </button>
                <button type="button" style={waveBtn} onClick={skip}>Reveal</button>
              </>
            )}
          </div>
        </>
      ) : (
        <div style={{
          zIndex: 1, display: 'flex', flexDirection: 'column',
          alignItems: 'center', gap: 12, textAlign: 'center',
        }}>
          <div style={{ fontSize: 24, fontWeight: 900 }}>{message}</div>
          <div style={{ fontSize: 15, opacity: 0.9 }}>
            Score {state.score.toLocaleString()} · best streak ×{state.bestStreak}
          </div>
          <button type="button" style={waveBtn} onClick={restart}>
            Light the lanterns again
          </button>
        </div>
      )}
      <div style={{ fontSize: 12, opacity: 0.7, zIndex: 1 }}>
        Same hourly words for everyone in the room
      </div>
    </div>
  );
}
