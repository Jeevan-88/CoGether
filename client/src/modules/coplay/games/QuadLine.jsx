import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createQuadBoard, quadDrop, quadWinner, quadAiColumn, QUAD,
} from './gameLogic.js';
import { postGameSync } from './builtinGames.js';

/**
 * Quad Line — original CoPlay connect-four.
 * Drop discs, line up four in any direction. Play the computer (it blocks,
 * it punishes, it plans two moves deep) or two players on one screen.
 * Score syncs to your room partner after every round.
 */

const btn = {
  border: '1px solid rgba(255,229,0,0.5)', background: 'rgba(14,18,34,0.9)',
  color: '#fff', borderRadius: 999, padding: '8px 18px', fontWeight: 800,
  fontSize: 13, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
};

export default function QuadLine({ currentUsername = 'You' }) {
  const [board, setBoard] = useState(createQuadBoard);
  const [turn, setTurn] = useState(1);
  const [vsAi, setVsAi] = useState(true);
  const [hoverCol, setHoverCol] = useState(null);
  const [lastDrop, setLastDrop] = useState(null);
  const [tally, setTally] = useState({ wins: 0, draws: 0, losses: 0 });
  const countedRef = useRef(false);
  const result = useMemo(() => quadWinner(board), [board]);

  const score = tally.wins * 200 + tally.draws * 50;
  useEffect(() => {
    postGameSync({
      score,
      ...(result && result.player === 1 ? { won: true } : {}),
      ...(result && result.player === 2 && vsAi ? { over: true } : {}),
    });
  }, [score, result, vsAi]);

  useEffect(() => {
    if (!result || countedRef.current) return;
    countedRef.current = true;
    setTally((t) => ({
      wins: t.wins + (result.player === 1 ? 1 : 0),
      draws: t.draws + (result.player === 'draw' ? 1 : 0),
      losses: t.losses + (result.player === 2 ? 1 : 0),
    }));
  }, [result]);

  useEffect(() => {
    if (!vsAi || result || turn !== 2) return undefined;
    const t = setTimeout(() => {
      const col = quadAiColumn(board, 2);
      if (col < 0) return;
      const dropped = quadDrop(board, col, 2);
      if (!dropped) return;
      setBoard(dropped.board);
      setLastDrop(dropped.index);
      setTurn(1);
    }, 480);
    return () => clearTimeout(t);
  }, [vsAi, result, turn, board]);

  const play = (col) => {
    if (result || (vsAi && turn === 2)) return;
    const dropped = quadDrop(board, col, turn);
    if (!dropped) return;
    setBoard(dropped.board);
    setLastDrop(dropped.index);
    setTurn(turn === 1 ? 2 : 1);
  };

  const reset = () => {
    setBoard(createQuadBoard());
    setTurn(1);
    setLastDrop(null);
    countedRef.current = false;
  };

  const status = result
    ? result.player === 'draw'
      ? 'Draw — the grid is full'
      : result.player === 1
        ? `${currentUsername} connects four! 🎉`
        : vsAi ? 'Computer connects four' : 'Player 2 connects four!'
    : vsAi
      ? turn === 1 ? 'Your move — pick a column' : 'Computer is thinking…'
      : `Player ${turn} to move`;

  const discColor = (v) => (v === 1
    ? 'radial-gradient(circle at 35% 30%, #FFF3B0, #FFD60A 55%, #D9A400)'
    : 'radial-gradient(circle at 35% 30%, #FF9D9D, #E3262E 55%, #9B171C)');

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 340, display: 'flex',
      flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: 12, padding: 16, boxSizing: 'border-box', color: '#fff',
      background: 'radial-gradient(circle at 50% 25%, #16224d, #070a18)',
      fontFamily: 'Barlow, sans-serif',
    }}>
      <style>{`@keyframes quad-drop { 0%{transform:translateY(-260%)} 70%{transform:translateY(4%)} 100%{transform:translateY(0)} }`}</style>
      <div style={{ fontSize: 17, fontWeight: 800, textAlign: 'center' }}>{status}</div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${QUAD.cols}, min(10.5vw, 56px))`,
          gap: 6, padding: 12, borderRadius: 18,
          background: 'linear-gradient(160deg,#1e2a5a,#101838)',
          border: '1px solid rgba(255,255,255,0.16)',
          boxShadow: '0 18px 44px rgba(0,0,0,0.5)',
        }}
        onMouseLeave={() => setHoverCol(null)}
      >
        {board.map((cell, i) => {
          const col = i % QUAD.cols;
          const isWinCell = result?.cells.includes(i);
          return (
            <button
              key={i} type="button"
              aria-label={`Column ${col + 1}${cell ? `, player ${cell} disc` : ', empty'}`}
              onClick={() => play(col)}
              onMouseEnter={() => setHoverCol(col)}
              style={{
                aspectRatio: '1', borderRadius: '50%', padding: 0,
                border: isWinCell
                  ? '3px solid #FFE500'
                  : '2px solid rgba(0,0,0,0.45)',
                background: cell
                  ? discColor(cell)
                  : hoverCol === col && !result
                    ? 'rgba(255,229,0,0.22)'
                    : 'radial-gradient(circle at 50% 42%, #0a0f26, #05071a)',
                cursor: result ? 'default' : 'pointer',
                boxShadow: cell
                  ? 'inset 0 -4px 8px rgba(0,0,0,0.35), 0 2px 6px rgba(0,0,0,0.4)'
                  : 'inset 0 3px 8px rgba(0,0,0,0.7)',
                animation: lastDrop === i ? 'quad-drop 320ms ease' : 'none',
              }}
            />
          );
        })}
      </div>

      <div style={{ fontSize: 13, opacity: 0.9 }}>
        Wins {tally.wins} · Draws {tally.draws} · Losses {tally.losses} · Score {score}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        <button type="button" style={btn} onClick={reset}>
          {result ? 'Rematch' : 'Reset board'}
        </button>
        <button
          type="button" style={btn}
          onClick={() => { setVsAi(!vsAi); reset(); }}
        >
          {vsAi ? '2 players (same screen)' : 'Play vs computer'}
        </button>
      </div>
      <div style={{ fontSize: 12, opacity: 0.7 }}>
        Tap any cell to drop a disc in that column · four in a row wins
      </div>
    </div>
  );
}
