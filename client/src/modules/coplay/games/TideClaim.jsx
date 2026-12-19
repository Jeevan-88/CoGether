import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createTideBoard, tideLegalMoves, tideApply, tideCounts, tideResult,
  tideAiMove, mulberry32, hourlySeed, TIDE,
} from './wave3Logic.js';
import { postGameSync } from './builtinGames.js';
import { waveBtn, waveShell, waveHud } from './wave3Shared.jsx';

/**
 * Tide Claim — original CoPlay strategy board game.
 * Place a golden disc so it sandwiches rival discs in a straight line;
 * everything between flips to your colour. Most discs when neither side
 * can move wins. The computer hunts corners — don't hand them over.
 * Legal moves glow. Score syncs to your room partner.
 */

export default function TideClaim({ currentUsername = 'You' }) {
  const [board, setBoard] = useState(createTideBoard);
  const [turn, setTurn] = useState(1);
  const [notice, setNotice] = useState('');
  const [tally, setTally] = useState({ wins: 0, draws: 0, losses: 0 });
  const countedRef = useRef(false);
  const result = useMemo(() => tideResult(board), [board]);
  const counts = tideCounts(board);
  const myMoves = useMemo(
    () => (turn === 1 && !result ? tideLegalMoves(board, 1) : new Map()),
    [board, turn, result]
  );
  const score = tally.wins * 300 + tally.draws * 100 + counts[1] * 10;

  useEffect(() => {
    postGameSync({
      score,
      ...(result ? { over: true, won: result.winner === 1 } : {}),
    });
  }, [score, result]);

  useEffect(() => {
    if (!result || countedRef.current) return;
    countedRef.current = true;
    setTally((t) => ({
      wins: t.wins + (result.winner === 1 ? 1 : 0),
      draws: t.draws + (result.winner === 'draw' ? 1 : 0),
      losses: t.losses + (result.winner === 2 ? 1 : 0),
    }));
  }, [result]);

  // Advance the turn, auto-passing a side with no legal move.
  const advance = (nextBoard, nextTurn) => {
    if (tideResult(nextBoard)) { setBoard(nextBoard); return; }
    if (tideLegalMoves(nextBoard, nextTurn).size === 0) {
      setNotice(nextTurn === 1
        ? 'No legal move for you — turn passes to the computer'
        : 'Computer has no legal move — your turn again');
      setBoard(nextBoard);
      setTurn(nextTurn === 1 ? 2 : 1);
      return;
    }
    setNotice('');
    setBoard(nextBoard);
    setTurn(nextTurn);
  };

  useEffect(() => {
    if (result || turn !== 2) return undefined;
    const t = setTimeout(() => {
      const rng = mulberry32(hourlySeed() + board.filter(Boolean).length * 97);
      const move = tideAiMove(board, 2, rng);
      if (move < 0) { advance(board, 1); return; }
      const applied = tideApply(board, move, 2);
      if (applied) advance(applied.board, 1);
    }, 560);
    return () => clearTimeout(t);
    // advance closes over current state setters only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, board, result]);

  const play = (index) => {
    if (result || turn !== 1) return;
    const applied = tideApply(board, index, 1);
    if (!applied) return;
    advance(applied.board, 2);
  };

  const reset = () => {
    setBoard(createTideBoard());
    setTurn(1);
    setNotice('');
    countedRef.current = false;
  };

  const status = result
    ? result.winner === 'draw'
      ? `Draw — ${counts[1]} discs each`
      : result.winner === 1
        ? `${currentUsername} claims the tide ${counts[1]}–${counts[2]}! 🎉`
        : `Computer claims the tide ${counts[2]}–${counts[1]}`
    : notice || (turn === 1 ? 'Your move — tap a glowing cell' : 'Computer is thinking…');

  return (
    <div style={waveShell('#0b3b3a')}>
      <div style={waveHud}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>🌊 Tide Claim</span>
        <span>🟡 You <b style={{ color: '#FFE500', fontSize: 20 }}>{counts[1]}</b></span>
        <span>🔴 Computer <b style={{ color: '#F87171', fontSize: 20 }}>{counts[2]}</b></span>
        <span style={{ opacity: 0.85 }}>Score {score}</span>
      </div>
      <div style={{ fontSize: 15, fontWeight: 700, textAlign: 'center' }} aria-live="polite">
        {status}
      </div>

      <div
        role="grid" aria-label="Tide Claim board"
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${TIDE.size}, min(13.5vw, 62px))`,
          gap: 5, padding: 12, borderRadius: 20,
          background: 'linear-gradient(160deg,#0e4f4a,#072e2c)',
          border: '1px solid rgba(255,255,255,0.16)',
          boxShadow: '0 18px 44px rgba(0,0,0,0.5)',
        }}
      >
        {board.map((cell, i) => {
          const legal = myMoves.has(i);
          return (
            <button
              key={i} type="button" role="gridcell"
              aria-label={cell === 1 ? 'Your disc' : cell === 2
                ? 'Computer disc' : legal ? `Legal move, flips ${myMoves.get(i).length}` : 'Empty cell'}
              onClick={() => play(i)}
              style={{
                aspectRatio: '1', borderRadius: 12, padding: 0,
                border: legal
                  ? '2px solid rgba(255,229,0,0.9)' : '1px solid rgba(255,255,255,0.12)',
                background: 'rgba(0,0,0,0.28)',
                cursor: legal ? 'pointer' : 'default',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              {cell !== 0 ? (
                <span style={{
                  width: '78%', height: '78%', borderRadius: '50%',
                  background: cell === 1
                    ? 'radial-gradient(circle at 35% 30%, #FFF3B0, #FFD60A 55%, #D9A400)'
                    : 'radial-gradient(circle at 35% 30%, #FF9D9D, #E3262E 55%, #9B171C)',
                  boxShadow: 'inset 0 -3px 7px rgba(0,0,0,0.35), 0 2px 6px rgba(0,0,0,0.4)',
                  transition: 'background 240ms ease',
                }} />
              ) : legal ? (
                <span style={{
                  width: '30%', height: '30%', borderRadius: '50%',
                  background: 'rgba(255,229,0,0.55)',
                }} />
              ) : null}
            </button>
          );
        })}
      </div>

      <div style={{ fontSize: 13, opacity: 0.9 }}>
        Wins {tally.wins} · Draws {tally.draws} · Losses {tally.losses}
      </div>
      <button type="button" style={waveBtn} onClick={reset}>
        {result ? 'Rematch' : 'Reset board'}
      </button>
      <div style={{ fontSize: 12, opacity: 0.7 }}>
        Sandwich rival discs in a line to flip them · corners are gold
      </div>
    </div>
  );
}
