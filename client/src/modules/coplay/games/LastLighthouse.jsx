import React, { useEffect, useMemo, useState } from 'react';
import {
  STORY_NODES, createStoryState, applyStoryChoice, storyScore,
} from './lighthouseStory.js';
import { postGameSync } from './builtinGames.js';

/**
 * The Last Lighthouse — original CoPlay story mini-game.
 * One stormy night keeping the light for a boat coming home. Choices shape
 * Nerve / Heart / Craft and decide which keeper you become by dawn.
 * Read together in a room: progress and score sync to your partner, so you
 * can compare endings.
 */

const STAT_META = [
  ['nerve', '🌊 Nerve', '#38BDF8'],
  ['heart', '❤️ Heart', '#F87171'],
  ['craft', '🔧 Craft', '#FFD60A'],
];

export default function LastLighthouse({ currentUsername = 'You' }) {
  const [state, setState] = useState(createStoryState);
  const node = STORY_NODES[state.nodeId];
  const score = useMemo(() => storyScore(state), [state]);

  useEffect(() => {
    postGameSync({
      score,
      ...(state.done ? { over: true, won: true } : {}),
    });
  }, [score, state.done]);

  const choose = (i) => setState((s) => applyStoryChoice(s, i));
  const restart = () => {
    setState(createStoryState());
    postGameSync({ score: 0 });
  };

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 340, overflowY: 'auto',
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      gap: 14, padding: '22px 18px', boxSizing: 'border-box', color: '#fff',
      background:
        'radial-gradient(ellipse 60% 34% at 50% -4%, rgba(255,213,79,0.32), transparent 70%),' +
        'linear-gradient(180deg, #101a3d 0%, #0a1029 55%, #060a1c 100%)',
      fontFamily: 'Barlow, sans-serif',
    }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 26 }} aria-hidden="true">🗼</div>
        <div style={{ fontSize: 12, letterSpacing: 3, opacity: 0.8 }}>
          THE LAST LIGHTHOUSE
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
        {STAT_META.map(([key, label, color]) => (
          <span
            key={key}
            style={{
              border: `1px solid ${color}66`, color,
              background: 'rgba(255,255,255,0.05)', borderRadius: 999,
              padding: '4px 12px', fontSize: 13, fontWeight: 800,
            }}
          >
            {label} {state.stats[key]}
          </span>
        ))}
        <span style={{
          border: '1px solid rgba(255,255,255,0.25)', borderRadius: 999,
          padding: '4px 12px', fontSize: 13, fontWeight: 700, opacity: 0.9,
        }}>
          Score {score}
        </span>
      </div>

      <article style={{ maxWidth: 620, width: '100%', textAlign: 'left' }}>
        <h2 style={{ margin: '4px 0 10px', fontSize: 24, fontWeight: 900 }}>
          {state.done && state.ending ? state.ending.name : node.title}
        </h2>
        <p style={{ margin: 0, fontSize: 16.5, lineHeight: 1.65, opacity: 0.96 }}>
          {state.done && state.ending ? state.ending.text : node.text}
        </p>
        {state.done && state.ending && (
          <p style={{ fontSize: 14, opacity: 0.85, lineHeight: 1.6 }}>
            {currentUsername}, your night: Nerve {state.stats.nerve} ·
            Heart {state.stats.heart} · Craft {state.stats.craft} ·
            final score {score}. Compare endings with your room partner —
            different choices, different keeper.
          </p>
        )}
      </article>

      {!state.done ? (
        <div style={{
          display: 'flex', flexDirection: 'column', gap: 10,
          width: '100%', maxWidth: 620,
        }}>
          {node.choices.map((choice, i) => (
            <button
              key={i} type="button" onClick={() => choose(i)}
              style={{
                textAlign: 'left', cursor: 'pointer',
                border: '1px solid rgba(255,229,0,0.4)',
                background: 'rgba(255,255,255,0.06)', color: '#fff',
                borderRadius: 14, padding: '13px 16px',
                fontFamily: 'Barlow, sans-serif',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,229,0,0.14)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
            >
              <span style={{ fontSize: 15.5, fontWeight: 800 }}>{choice.label}</span>
              {choice.hint && (
                <span style={{ display: 'block', fontSize: 13, opacity: 0.75, marginTop: 2 }}>
                  {choice.hint}
                </span>
              )}
            </button>
          ))}
        </div>
      ) : (
        <button
          type="button" onClick={restart}
          style={{
            border: 'none', background: '#FFE500', color: '#1D1D1F',
            borderRadius: 999, padding: '11px 26px', fontWeight: 900,
            fontSize: 15, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
          }}
        >
          Live the night again
        </button>
      )}

      <div style={{ fontSize: 12, opacity: 0.65, textAlign: 'center' }}>
        An original CoGether story · choices matter · four endings
      </div>
    </div>
  );
}
