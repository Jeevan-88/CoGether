/**
 * Pure game logic for CoPlay's Sprint 3 original built-in games.
 * No DOM, no React — unit-tested in test/coplay_wave3_games.test.js and
 * reused by the components. All names, art direction and content are
 * original CoGether creations; mechanics are generic genre conventions.
 * Hourly seeds (passed in by components) mean room partners face the
 * identical sequence / board / code, so duels are decided by skill.
 */
import { mulberry32 } from './gameLogic.js';

export { mulberry32 };

/** Same hourly seed derivation the earlier built-ins use. */
export function hourlySeed(now = Date.now()) {
  return Math.floor(now / 3600000) * 3266489917 % 2147483647;
}

/* ------------------------------------------------------------------ */
/* Echo Tiles — memory: watch the sequence, repeat it back             */
/* ------------------------------------------------------------------ */

export const ECHO = { tiles: 6, startLength: 3, maxRounds: 10, lives: 3 };

export function createEchoState(seed = 1) {
  const rng = mulberry32(seed);
  const sequence = Array.from(
    { length: ECHO.startLength },
    () => (rng() * ECHO.tiles) | 0
  );
  return {
    rng, sequence, round: 1, inputIndex: 0,
    lives: ECHO.lives, score: 0, over: false, won: false,
  };
}

/**
 * Press a tile during the input phase. Returns events:
 * 'correct' | 'round' (sequence complete, next round queued) |
 * 'wrong' (life lost, replay same sequence) | 'over' | 'won'.
 */
export function echoPress(state, tile) {
  if (state.over) return [];
  if (tile !== state.sequence[state.inputIndex]) {
    state.lives -= 1;
    state.inputIndex = 0;
    if (state.lives <= 0) { state.over = true; return ['wrong', 'over']; }
    return ['wrong'];
  }
  state.score += 10;
  state.inputIndex += 1;
  if (state.inputIndex < state.sequence.length) return ['correct'];
  // Sequence complete.
  state.score += state.sequence.length * 50 + state.round * 25;
  if (state.round >= ECHO.maxRounds) {
    state.over = true;
    state.won = true;
    state.score += 500;
    return ['correct', 'won'];
  }
  state.round += 1;
  state.inputIndex = 0;
  state.sequence = [...state.sequence, (state.rng() * ECHO.tiles) | 0];
  return ['correct', 'round'];
}

/* ------------------------------------------------------------------ */
/* Comet Catch — reaction: tap comets before they burn out             */
/* ------------------------------------------------------------------ */

export const COMET = { duration: 45, basePoints: 50, speedPoints: 100 };

export function createCometState(seed = 1) {
  return {
    rng: mulberry32(seed), time: 0, targets: [], nextSpawn: 0.3,
    nextId: 1, score: 0, hits: 0, expired: 0, combo: 0,
    bestCombo: 0, over: false,
  };
}

function cometSpawnInterval(time) {
  // 1.05s early, tightening to 0.55s by the end of the round.
  return Math.max(0.55, 1.05 - (time / COMET.duration) * 0.5);
}
function cometLife(time) {
  // Comets burn out faster as the round goes on: 1.7s -> 1.05s.
  return Math.max(1.05, 1.7 - (time / COMET.duration) * 0.65);
}

/** Advance by dt seconds. Returns events: 'spawn' | 'expired' | 'over'. */
export function stepComet(state, dt) {
  const events = [];
  if (state.over || dt <= 0) return events;
  dt = Math.min(dt, 0.1);
  state.time += dt;
  if (state.time >= COMET.duration) {
    state.time = COMET.duration;
    state.over = true;
    state.targets = [];
    events.push('over');
    return events;
  }
  if (state.time >= state.nextSpawn) {
    state.targets.push({
      id: state.nextId++,
      x: 8 + state.rng() * 84,   // % of arena width
      y: 10 + state.rng() * 80,  // % of arena height
      born: state.time,
      life: cometLife(state.time),
    });
    state.nextSpawn = state.time + cometSpawnInterval(state.time);
    events.push('spawn');
  }
  const before = state.targets.length;
  state.targets = state.targets.filter((t) => state.time - t.born < t.life);
  if (state.targets.length < before) {
    state.expired += before - state.targets.length;
    state.combo = 0;
    events.push('expired');
  }
  return events;
}

/** Tap a comet by id. Faster taps and longer combos score more. */
export function cometTap(state, id) {
  if (state.over) return 0;
  const idx = state.targets.findIndex((t) => t.id === id);
  if (idx < 0) return 0;
  const [target] = state.targets.splice(idx, 1);
  const remaining = Math.max(0, 1 - (state.time - target.born) / target.life);
  const gained = COMET.basePoints
    + Math.round(COMET.speedPoints * remaining)
    + Math.min(state.combo, 20) * 5;
  state.score += gained;
  state.hits += 1;
  state.combo += 1;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  return gained;
}

/* ------------------------------------------------------------------ */
/* Mosaic Slide — 3x3 sliding puzzle, always solvable                  */
/* ------------------------------------------------------------------ */

export const MOSAIC = { size: 3, shuffleMoves: 90 };

export function mosaicSolvedBoard() {
  return [1, 2, 3, 4, 5, 6, 7, 8, 0];
}

export function mosaicIsSolved(board) {
  return board.every((v, i) => v === (i + 1) % 9);
}

/** Indices that can slide into the blank. */
export function mosaicMovable(board) {
  const s = MOSAIC.size;
  const blank = board.indexOf(0);
  const r = Math.floor(blank / s), c = blank % s;
  const out = [];
  if (r > 0) out.push(blank - s);
  if (r < s - 1) out.push(blank + s);
  if (c > 0) out.push(blank - 1);
  if (c < s - 1) out.push(blank + 1);
  return out;
}

/** Slide tile at index into the blank. Returns new board or null. */
export function mosaicSlide(board, index) {
  if (!mosaicMovable(board).includes(index)) return null;
  const next = [...board];
  const blank = next.indexOf(0);
  [next[blank], next[index]] = [next[index], next[blank]];
  return next;
}

/**
 * Shuffle by making random legal slides from the solved board, so the
 * result is always solvable. Same seed = same scramble for the room.
 */
export function createMosaicBoard(seed = 1) {
  const rng = mulberry32(seed);
  let board = mosaicSolvedBoard();
  let lastBlank = -1;
  for (let i = 0; i < MOSAIC.shuffleMoves; i++) {
    const options = mosaicMovable(board).filter((idx) => idx !== lastBlank);
    const pick = options[(rng() * options.length) | 0];
    lastBlank = board.indexOf(0);
    board = mosaicSlide(board, pick);
  }
  if (mosaicIsSolved(board)) board = mosaicSlide(board, mosaicMovable(board)[0]);
  return board;
}

/** Tiles already in their home cell (blank excluded). */
export function mosaicHomeCount(board) {
  return board.filter((v, i) => v !== 0 && v === i + 1).length;
}

export function mosaicScore(moves, seconds, solved, homeCount = 0) {
  if (!solved) return Math.max(0, homeCount * 50 - moves * 2);
  return Math.max(100, 2000 - moves * 12 - Math.floor(seconds) * 4) + 500;
}

/* ------------------------------------------------------------------ */
/* Tide Claim — 6x6 disc-flipping strategy vs AI                       */
/* ------------------------------------------------------------------ */

export const TIDE = { size: 6 };
const TIDE_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function createTideBoard() {
  const s = TIDE.size;
  const board = Array(s * s).fill(0);
  const mid = s / 2;
  board[(mid - 1) * s + (mid - 1)] = 2;
  board[(mid - 1) * s + mid] = 1;
  board[mid * s + (mid - 1)] = 1;
  board[mid * s + mid] = 2;
  return board;
}

/** Map of legal move index -> array of disc indices it would flip. */
export function tideLegalMoves(board, player) {
  const s = TIDE.size;
  const foe = player === 1 ? 2 : 1;
  const moves = new Map();
  for (let r = 0; r < s; r++) {
    for (let c = 0; c < s; c++) {
      const i = r * s + c;
      if (board[i] !== 0) continue;
      const flips = [];
      for (const [dc, dr] of TIDE_DIRS) {
        const line = [];
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < s && cc >= 0 && cc < s && board[rr * s + cc] === foe) {
          line.push(rr * s + cc);
          rr += dr; cc += dc;
        }
        if (line.length && rr >= 0 && rr < s && cc >= 0 && cc < s
          && board[rr * s + cc] === player) {
          flips.push(...line);
        }
      }
      if (flips.length) moves.set(i, flips);
    }
  }
  return moves;
}

/** Apply a move. Returns {board, flips} or null if illegal. */
export function tideApply(board, index, player) {
  const flips = tideLegalMoves(board, player).get(index);
  if (!flips) return null;
  const next = [...board];
  next[index] = player;
  for (const i of flips) next[i] = player;
  return { board: next, flips };
}

export function tideCounts(board) {
  return {
    1: board.filter((v) => v === 1).length,
    2: board.filter((v) => v === 2).length,
  };
}

/** null while playing; else {winner: 1|2|'draw', counts}. */
export function tideResult(board) {
  if (tideLegalMoves(board, 1).size || tideLegalMoves(board, 2).size) return null;
  const counts = tideCounts(board);
  const winner = counts[1] > counts[2] ? 1 : counts[2] > counts[1] ? 2 : 'draw';
  return { winner, counts };
}

// Positional weights: corners are gold, squares next to empty corners risky.
const TIDE_WEIGHTS = (() => {
  const s = TIDE.size;
  const w = Array(s * s).fill(0);
  for (let r = 0; r < s; r++) {
    for (let c = 0; c < s; c++) {
      const edgeR = r === 0 || r === s - 1;
      const edgeC = c === 0 || c === s - 1;
      if (edgeR && edgeC) w[r * s + c] = 60;
      else if (edgeR || edgeC) w[r * s + c] = 8;
    }
  }
  // Diagonally adjacent to corners.
  for (const i of [s + 1, s + (s - 2), (s - 2) * s + 1, (s - 2) * s + (s - 2)]) w[i] = -18;
  return w;
})();

/** AI move: flips + position, deterministic tie-break via rng. -1 = pass. */
export function tideAiMove(board, player = 2, rng = Math.random) {
  const moves = tideLegalMoves(board, player);
  if (!moves.size) return -1;
  let best = -Infinity;
  let bestMoves = [];
  for (const [index, flips] of moves) {
    const value = flips.length * 10 + TIDE_WEIGHTS[index];
    if (value > best + 0.001) { best = value; bestMoves = [index]; }
    else if (Math.abs(value - best) <= 0.001) bestMoves.push(index);
  }
  return bestMoves[(rng() * bestMoves.length) | 0];
}

/* ------------------------------------------------------------------ */
/* Vault Cipher — deduction: crack the 4-digit code in 8 tries         */
/* ------------------------------------------------------------------ */

export const VAULT = { length: 4, digits: 6, maxAttempts: 8 };

export function createVaultCode(seed = 1) {
  const rng = mulberry32(seed);
  return Array.from({ length: VAULT.length }, () => 1 + ((rng() * VAULT.digits) | 0));
}

export function createVaultState(seed = 1) {
  return { code: createVaultCode(seed), attempts: [], over: false, won: false };
}

/**
 * Feedback for a guess: exact = right digit, right place;
 * present = right digit, wrong place (each code digit counted once).
 */
export function vaultEvaluate(code, guess) {
  let exact = 0;
  const codeRest = [];
  const guessRest = [];
  for (let i = 0; i < code.length; i++) {
    if (guess[i] === code[i]) exact += 1;
    else { codeRest.push(code[i]); guessRest.push(guess[i]); }
  }
  let present = 0;
  for (const d of guessRest) {
    const idx = codeRest.indexOf(d);
    if (idx >= 0) { present += 1; codeRest.splice(idx, 1); }
  }
  return { exact, present };
}

/** Submit a guess (array of digits 1..6). Returns feedback or null. */
export function vaultGuess(state, guess) {
  if (state.over) return null;
  if (!Array.isArray(guess) || guess.length !== VAULT.length
    || guess.some((d) => !Number.isInteger(d) || d < 1 || d > VAULT.digits)) {
    return null;
  }
  const feedback = vaultEvaluate(state.code, guess);
  state.attempts.push({ guess: [...guess], ...feedback });
  if (feedback.exact === VAULT.length) { state.over = true; state.won = true; }
  else if (state.attempts.length >= VAULT.maxAttempts) state.over = true;
  return feedback;
}

export function vaultScore(state) {
  const exactTotal = state.attempts.reduce((sum, a) => sum + a.exact, 0);
  const presentTotal = state.attempts.reduce((sum, a) => sum + a.present, 0);
  let score = exactTotal * 25 + presentTotal * 10;
  if (state.won) score += 1000 - (state.attempts.length - 1) * 100;
  return score;
}
