import React, { useEffect, useRef, useState } from 'react';
import {
  createMosaicBoard, mosaicSlide, mosaicIsSolved, mosaicHomeCount,
  mosaicScore, hourlySeed, MOSAIC,
} from './wave3Logic.js';
import { postGameSync, isTypingTarget } from './builtinGames.js';
import { waveBtn, waveShell, waveHud, useBestScore } from './wave3Shared.jsx';

/**
 * Mosaic Slide — original CoPlay sliding puzzle.
 * Slide the numbered mosaic tiles into order 1–8 with the blank last.
 * Fewer moves and a faster solve score more. The scramble is seeded
 * hourly (and always solvable), so the room races the identical puzzle.
 * Tap a tile next to the blank, or use arrow keys / WASD.
 */

const TILE_BG = [
  '', '#FFD60A', '#F87171', '#38BDF8', '#34D399',
  '#C084FC', '#F9A8D4', '#FDBA74', '#7DD3FC',
];

export default function MosaicSlide() {
  const [board, setBoard] = useState(() => createMosaicBoard(hourlySeed()));
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [started, setStarted] = useState(false);
  const [best, recordBest] = useBestScore('cogether_best_mosaic-slide');
  const solved = mosaicIsSolved(board) && moves > 0;
  const home = mosaicHomeCount(board);
  const score = mosaicScore(moves, seconds, solved, home);
  const solvedRef = useRef(false);

  useEffect(() => {
    if (!started || solved) return undefined;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [started, solved]);

  useEffect(() => { postGameSync({ score }); }, [score]);

  useEffect(() => {
    if (solved && !solvedRef.current) {
      solvedRef.current = true;
      recordBest(score);
      postGameSync({ score, over: true, won: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solved]);

  const slide = (index) => {
    if (solved) return;
    const next = mosaicSlide(board, index);
    if (!next) return;
    setStarted(true);
    setBoard(next);
    setMoves((m) => m + 1);
  };

  // Arrow keys slide the tile on that side of the blank into it.
  useEffect(() => {
    const onKey = (e) => {
      if (isTypingTarget(e)) return;
      const blank = board.indexOf(0);
      const s = MOSAIC.size;
      const r = Math.floor(blank / s), c = blank % s;
      const key = e.key.toLowerCase();
      let target = null;
      if ((key === 'arrowup' || key === 'w') && r < s - 1) target = blank + s;
      else if ((key === 'arrowdown' || key === 's') && r > 0) target = blank - s;
      else if ((key === 'arrowleft' || key === 'a') && c < s - 1) target = blank + 1;
      else if ((key === 'arrowright' || key === 'd') && c > 0) target = blank - 1;
      if (target !== null) { e.preventDefault(); slide(target); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // slide closes over current board/moves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, solved]);

  const restart = () => {
    setBoard(createMosaicBoard(hourlySeed() + Math.floor(Math.random() * 100000)));
    setMoves(0);
    setSeconds(0);
    setStarted(false);
    solvedRef.current = false;
    postGameSync({ score: 0 });
  };

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  return (
    <div style={waveShell('#123524')}>
      <div style={waveHud}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>🧩 Mosaic Slide</span>
        <span>Moves <b style={{ color: '#FFE500', fontSize: 20 }}>{moves}</b></span>
        <span>Time <b style={{ fontSize: 20 }}>{mm}:{ss}</b></span>
        <span>In place <b style={{ color: '#34D399', fontSize: 20 }}>{home}/8</b></span>
        <span style={{ opacity: 0.85 }}>Best {best.toLocaleString()}</span>
      </div>

      <div
        role="grid" aria-label="Mosaic Slide board"
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${MOSAIC.size}, min(24vw, 104px))`,
          gap: 8, padding: 12, borderRadius: 20,
          background: 'rgba(255,255,255,0.06)',
          border: '1px solid rgba(255,255,255,0.14)',
        }}
      >
        {board.map((tile, i) => (
          <button
            key={i} type="button" role="gridcell"
            aria-label={tile === 0 ? 'Blank space' : `Tile ${tile}`}
            onClick={() => slide(i)}
            style={{
              aspectRatio: '1', borderRadius: 16, padding: 0,
              border: tile !== 0 && tile === i + 1
                ? '3px solid #34D399' : '1px solid rgba(255,255,255,0.25)',
              background: tile === 0
                ? 'rgba(0,0,0,0.35)'
                : `linear-gradient(145deg, ${TILE_BG[tile]}, rgba(0,0,0,0.28))`,
              color: '#14101f', fontSize: 'min(9vw, 40px)', fontWeight: 900,
              cursor: tile === 0 ? 'default' : 'pointer',
              boxShadow: tile === 0 ? 'inset 0 3px 10px rgba(0,0,0,0.7)' : '0 6px 16px rgba(0,0,0,0.35)',
              fontFamily: 'Barlow, sans-serif',
            }}
          >
            {tile === 0 ? '' : tile}
          </button>
        ))}
      </div>

      <div style={{ minHeight: 22, fontSize: 14, textAlign: 'center' }} aria-live="polite">
        {solved
          ? `Mosaic complete in ${moves} moves and ${mm}:${ss} — ${score.toLocaleString()} points 🎉`
          : 'Slide tiles into order 1–8, blank last. Green border = home.'}
      </div>
      <button type="button" style={waveBtn} onClick={restart}>
        {solved ? 'New scramble' : 'Rescramble'}
      </button>
      <div style={{ fontSize: 12, opacity: 0.7 }}>
        Same hourly scramble for everyone in the room · tap a tile or use arrow keys
      </div>
    </div>
  );
}
