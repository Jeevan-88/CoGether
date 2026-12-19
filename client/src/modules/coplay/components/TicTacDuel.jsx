import React, { useEffect, useMemo, useState } from 'react';

/**
 * TicTacDuel — original built-in Tic Tac Toe for CoPlay rooms.
 * The catalog marked 'ttt' playable but it had no embedded game, so its
 * room showed GAME UNAVAILABLE. This renders in-room (solo vs AI or
 * two players on one screen) and reports score/board to GameShell via
 * the same COPLAY_GAME_SYNC postMessage the embedded iframes use.
 */

const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function winnerOf(board) {
  for (const [a, b, c] of LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { mark: board[a], line: [a, b, c] };
    }
  }
  return board.every(Boolean) ? { mark: 'draw', line: [] } : null;
}

function aiMove(board) {
  const empty = board.map((v, i) => (v ? null : i)).filter((i) => i !== null);
  const find = (mark) => empty.find((i) => {
    const next = [...board];
    next[i] = mark;
    return winnerOf(next)?.mark === mark;
  });
  return find('O') ?? find('X') ?? (board[4] ? undefined : 4) ??
    empty[Math.floor(Math.random() * empty.length)];
}

export default function TicTacDuel({ currentUsername = 'You' }) {
  const [board, setBoard] = useState(Array(9).fill(null));
  const [vsAi, setVsAi] = useState(true);
  const [turn, setTurn] = useState('X');
  const [wins, setWins] = useState(0);
  const [losses, setLosses] = useState(0);
  const [draws, setDraws] = useState(0);
  const result = useMemo(() => winnerOf(board), [board]);

  // Report to GameShell (score sync to partner / split arena).
  useEffect(() => {
    window.postMessage(
      { type: 'COPLAY_GAME_SYNC', payload: { score: wins * 100 + draws * 10, board } },
      window.location.origin
    );
  }, [wins, draws, board]);

  useEffect(() => {
    if (!result) return;
    if (result.mark === 'X') setWins((w) => w + 1);
    else if (result.mark === 'O') setLosses((l) => l + 1);
    else setDraws((d) => d + 1);
    // Count each finished board once; board identity changes per move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.mark, board]);

  useEffect(() => {
    if (!vsAi || result || turn !== 'O') return;
    const t = setTimeout(() => {
      const i = aiMove(board);
      if (i === undefined) return;
      const next = [...board];
      next[i] = 'O';
      setBoard(next);
      setTurn('X');
    }, 420);
    return () => clearTimeout(t);
  }, [vsAi, result, turn, board]);

  const play = (i) => {
    if (board[i] || result || (vsAi && turn === 'O')) return;
    const next = [...board];
    next[i] = turn;
    setBoard(next);
    setTurn(turn === 'X' ? 'O' : 'X');
  };

  const reset = () => {
    setBoard(Array(9).fill(null));
    setTurn('X');
  };

  const status = result
    ? result.mark === 'draw'
      ? 'Draw — nobody blinked'
      : result.mark === 'X'
        ? `${currentUsername} wins!`
        : vsAi ? 'Computer wins' : 'Player O wins!'
    : vsAi
      ? turn === 'X' ? 'Your move' : 'Computer thinking…'
      : `Player ${turn} to move`;

  const btn = {
    border: '1px solid rgba(255,229,0,0.45)', background: 'rgba(20,20,30,0.85)',
    color: '#fff', borderRadius: 999, padding: '6px 14px', fontWeight: 700,
    fontSize: 12, cursor: 'pointer',
  };

  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 320, display: 'flex',
      flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: 14, background: 'radial-gradient(circle at 50% 30%, #1d1d2b, #07070a)',
      color: '#fff', fontFamily: 'Barlow, sans-serif', padding: 16, boxSizing: 'border-box',
    }}>
      <div style={{ fontWeight: 800, letterSpacing: 1, fontSize: 15 }}>{status}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, min(18vw, 92px))', gap: 8 }}>
        {board.map((cell, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Cell ${i + 1}${cell ? `, ${cell}` : ''}`}
            onClick={() => play(i)}
            style={{
              aspectRatio: '1', borderRadius: 14, fontSize: 40, fontWeight: 900,
              cursor: cell || result ? 'default' : 'pointer',
              border: result?.line.includes(i) ? '2px solid #FFE500' : '1px solid rgba(255,255,255,0.18)',
              background: result?.line.includes(i) ? 'rgba(255,229,0,0.18)' : 'rgba(255,255,255,0.06)',
              color: cell === 'X' ? '#FFE500' : '#E3262E',
            }}
          >
            {cell || ''}
          </button>
        ))}
      </div>
      <div style={{ fontSize: 13, opacity: 0.85 }}>
        Wins {wins} · Draws {draws} · Losses {losses}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        <button type="button" style={btn} onClick={reset}>{result ? 'Rematch' : 'Reset board'}</button>
        <button
          type="button"
          style={btn}
          onClick={() => { setVsAi(!vsAi); reset(); }}
        >
          {vsAi ? '2 players (same screen)' : 'Play vs computer'}
        </button>
      </div>
    </div>
  );
}
