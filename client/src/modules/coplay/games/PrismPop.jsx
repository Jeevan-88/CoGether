import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createPrismBoard, prismSwap, mulberry32, PRISM,
} from './gameLogic.js';
import { postGameSync } from './builtinGames.js';

/**
 * Prism Pop — original CoPlay match-3 puzzle.
 * Swap neighbouring prisms to line up three or more. Cascades multiply.
 * 24 moves, hourly-seeded board so room partners solve the identical grid.
 * Click/tap two tiles, or drag/swipe a tile toward its neighbour.
 */

const GEMS = [
  { bg: 'linear-gradient(145deg,#FFD60A,#F59E0B)', shape: '◆', name: 'amber diamond' },
  { bg: 'linear-gradient(145deg,#F87171,#C11E25)', shape: '●', name: 'ruby circle' },
  { bg: 'linear-gradient(145deg,#38BDF8,#2563EB)', shape: '▲', name: 'sapphire triangle' },
  { bg: 'linear-gradient(145deg,#34D399,#059669)', shape: '■', name: 'emerald square' },
  { bg: 'linear-gradient(145deg,#C084FC,#7C3AED)', shape: '✦', name: 'violet star' },
];
const BEST_KEY = 'cogether_best_prism-pop';
const hourlySeed = () => Math.floor(Date.now() / 3600000) * 3266489917 % 2147483647;

const btn = {
  border: '1px solid rgba(255,229,0,0.5)', background: 'rgba(20,16,36,0.9)',
  color: '#fff', borderRadius: 999, padding: '8px 18px', fontWeight: 800,
  fontSize: 13, cursor: 'pointer', fontFamily: 'Barlow, sans-serif',
};

export default function PrismPop() {
  const rngRef = useRef(mulberry32(hourlySeed()));
  const [board, setBoard] = useState(() => createPrismBoard(rngRef.current));
  const [selected, setSelected] = useState(null);
  const [score, setScore] = useState(0);
  const [movesLeft, setMovesLeft] = useState(PRISM.moves);
  const [message, setMessage] = useState('Swap two neighbouring prisms to match 3+');
  const [shake, setShake] = useState(null);
  const [best, setBest] = useState(() => {
    try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
  });
  const dragRef = useRef(null);
  const over = movesLeft <= 0;

  const stars = useMemo(
    () => (score >= 6000 ? 3 : score >= 3800 ? 2 : score >= 1800 ? 1 : 0),
    [score]
  );

  useEffect(() => { postGameSync({ score }); }, [score]);

  const attemptSwap = (a, b) => {
    if (over) return;
    const result = prismSwap(board, a, b, rngRef.current);
    if (!result.ok) {
      setShake(b);
      setMessage('That swap makes no match — try another');
      setTimeout(() => setShake(null), 320);
      setSelected(null);
      return;
    }
    const nextScore = score + result.gained;
    const nextMoves = movesLeft - 1;
    setBoard(result.board);
    setScore(nextScore);
    setMovesLeft(nextMoves);
    setSelected(null);
    setMessage(
      result.cascades > 1
        ? `Cascade ×${result.cascades}! +${result.gained}`
        : `+${result.gained} · ${result.cleared} prisms popped`
    );
    if (nextMoves <= 0) {
      postGameSync({ score: nextScore, over: true, won: nextScore >= 3800 });
      setBest((prev) => {
        const next = Math.max(prev, nextScore);
        try { localStorage.setItem(BEST_KEY, String(next)); } catch { /* ignore */ }
        return next;
      });
    }
  };

  const onTile = (i) => {
    if (over) return;
    if (selected === null) { setSelected(i); return; }
    if (selected === i) { setSelected(null); return; }
    const s = PRISM.size;
    const adjacent = Math.abs(selected - i) === s ||
      (Math.abs(selected - i) === 1 && Math.floor(selected / s) === Math.floor(i / s));
    if (adjacent) attemptSwap(selected, i);
    else setSelected(i);
  };

  const onPointerDown = (i) => (e) => {
    dragRef.current = { i, x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (i) => (e) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.i !== i) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return; // plain tap handled by click
    const s = PRISM.size;
    let target = null;
    if (Math.abs(dx) > Math.abs(dy)) {
      const col = i % s;
      if (dx > 0 && col < s - 1) target = i + 1;
      if (dx < 0 && col > 0) target = i - 1;
    } else {
      if (dy > 0 && i + s < s * s) target = i + s;
      if (dy < 0 && i - s >= 0) target = i - s;
    }
    if (target !== null) attemptSwap(i, target);
  };

  const restart = () => {
    rngRef.current = mulberry32(hourlySeed() + Math.floor(Math.random() * 100000));
    setBoard(createPrismBoard(rngRef.current));
    setScore(0);
    setMovesLeft(PRISM.moves);
    setSelected(null);
    setMessage('Fresh board — good luck!');
    postGameSync({ score: 0 });
  };

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 340, display: 'flex',
      flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: 12, padding: 16, boxSizing: 'border-box', color: '#fff',
      background: 'radial-gradient(circle at 50% 20%, #2a1b4d, #0a0818)',
      fontFamily: 'Barlow, sans-serif',
    }}>
      <style>{`@keyframes prism-shake { 0%,100%{transform:translateX(0)} 25%{transform:translateX(-4px)} 75%{transform:translateX(4px)} }
        @keyframes prism-pop { 0%{transform:scale(0.6)} 60%{transform:scale(1.12)} 100%{transform:scale(1)} }`}</style>
      <div style={{
        display: 'flex', gap: 22, alignItems: 'baseline', flexWrap: 'wrap',
        justifyContent: 'center', textAlign: 'center',
      }}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>💎 Prism Pop</span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 20 }}>{score.toLocaleString()}</b></span>
        <span>Moves <b style={{ color: movesLeft <= 5 ? '#F87171' : '#fff', fontSize: 20 }}>{movesLeft}</b></span>
        <span style={{ opacity: 0.85 }}>Best {best.toLocaleString()}</span>
      </div>

      <div
        role="grid" aria-label="Prism Pop board"
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${PRISM.size}, min(11.5vw, 62px))`,
          gap: 6, padding: 10, borderRadius: 18,
          background: 'rgba(255,255,255,0.06)',
          border: '1px solid rgba(255,255,255,0.14)',
        }}
      >
        {board.map((tile, i) => {
          const gem = GEMS[tile];
          const isSel = selected === i;
          return (
            <button
              key={i} type="button" role="gridcell"
              aria-label={`${gem.name}${isSel ? ', selected' : ''}`}
              onClick={() => onTile(i)}
              onPointerDown={onPointerDown(i)}
              onPointerUp={onPointerUp(i)}
              style={{
                aspectRatio: '1', borderRadius: 14, border: isSel
                  ? '3px solid #FFE500' : '1px solid rgba(255,255,255,0.25)',
                background: gem.bg, color: 'rgba(255,255,255,0.95)',
                fontSize: 'min(5vw, 26px)', fontWeight: 900, cursor: 'pointer',
                transform: isSel ? 'scale(1.1)' : 'scale(1)',
                transition: 'transform 120ms ease',
                animation: shake === i
                  ? 'prism-shake 300ms ease'
                  : 'prism-pop 220ms ease',
                touchAction: 'none', padding: 0,
                textShadow: '0 1px 3px rgba(0,0,0,0.45)',
              }}
            >
              {gem.shape}
            </button>
          );
        })}
      </div>

      <div style={{ minHeight: 22, fontSize: 14, opacity: 0.94, textAlign: 'center' }}>
        {over
          ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} Final score ${score.toLocaleString()} — ${stars === 3 ? 'prism master!' : stars > 0 ? 'well played!' : 'the prisms win this round.'}`
          : message}
      </div>
      <button type="button" style={btn} onClick={restart}>
        {over ? 'Play again' : 'New board'}
      </button>
      <div style={{ fontSize: 12, opacity: 0.7 }}>
        Same hourly board for everyone in the room · cascades multiply your points
      </div>
    </div>
  );
}
