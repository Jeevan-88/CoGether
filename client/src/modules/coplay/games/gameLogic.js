/**
 * Pure game logic for CoPlay's original built-in games.
 * No DOM, no React — every function here is unit-tested in
 * test/coplay_new_games.test.js and reused by the canvas/DOM components.
 * All games are original CoGether creations (mechanics are generic genre
 * conventions; art, names and content are ours).
 */

/** Deterministic seeded RNG (mulberry32) so room partners can share a course. */
export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* Lantern Dash — 3-lane endless runner (2.5D)                         */
/* Obstacles: 'low' = jump it, 'high' = slide under, 'block' = dodge.  */
/* ------------------------------------------------------------------ */

export const RUNNER = {
  lanes: 3,
  startSpeed: 14,        // world units / second
  maxSpeed: 34,
  accel: 0.35,           // speed gained per second
  jumpVelocity: 8.6,
  gravity: 24,
  slideTime: 0.62,
  laneChangeTime: 0.16,
  hearts: 3,
  lanternPoints: 25,
};

export function createRunnerState(seed = 1) {
  return {
    rng: mulberry32(seed),
    seed,
    lane: 1,             // target lane 0..2
    lanePos: 1,          // animated lane position (float)
    y: 0,                // jump height
    vy: 0,
    sliding: 0,          // seconds of slide remaining
    speed: RUNNER.startSpeed,
    distance: 0,
    lanterns: 0,
    hearts: RUNNER.hearts,
    invulnerable: 0,
    obstacles: [],       // {lane, z, type, passed}
    pickups: [],         // {lane, z, taken}
    nextSpawnZ: 42,
    over: false,
    crashed: 0,          // total obstacle hits (for tests/telemetry)
  };
}

export function runnerScore(state) {
  return Math.floor(state.distance) + state.lanterns * RUNNER.lanternPoints;
}

/** action: 'left' | 'right' | 'jump' | 'slide' */
export function runnerInput(state, action) {
  if (state.over) return state;
  if (action === 'left') state.lane = Math.max(0, state.lane - 1);
  else if (action === 'right') state.lane = Math.min(RUNNER.lanes - 1, state.lane + 1);
  else if (action === 'jump') {
    if (state.y === 0) { state.vy = RUNNER.jumpVelocity; state.sliding = 0; }
  } else if (action === 'slide') {
    state.sliding = RUNNER.slideTime;
    if (state.y > 0) state.vy = Math.min(state.vy, -14); // slam down into slide
  }
  return state;
}

function spawnRunnerRow(state) {
  const rng = state.rng;
  const z = state.nextSpawnZ;
  // Difficulty: more blocked lanes as speed rises, but never all three with
  // 'block' (undodgeable) and never a row with no survivable answer.
  const intensity = Math.min(1, (state.speed - RUNNER.startSpeed) /
    (RUNNER.maxSpeed - RUNNER.startSpeed));
  const roll = rng();
  const types = ['low', 'high', 'block'];
  const shuffled = [0, 1, 2].sort(() => rng() - 0.5);
  let blocked = 1;
  if (roll < 0.25 + intensity * 0.45) blocked = 2;
  const chosen = shuffled.slice(0, blocked);
  for (const lane of chosen) {
    state.obstacles.push({ lane, z, type: types[(rng() * 3) | 0], passed: false });
  }
  // Lantern trail in a free lane (or over a jumpable obstacle).
  if (rng() < 0.72) {
    const free = [0, 1, 2].filter((l) => !chosen.includes(l));
    const lane = free.length ? free[(rng() * free.length) | 0] : chosen[0];
    const n = 3 + ((rng() * 3) | 0);
    for (let i = 0; i < n; i++) {
      state.pickups.push({ lane, z: z + i * 2.2, taken: false });
    }
  }
  // Gap shrinks with speed but always leaves reaction room.
  const gap = Math.max(13, 24 - intensity * 8) + rng() * 7;
  state.nextSpawnZ = z + gap;
}

/** Advance the runner by dt seconds. Returns events that happened. */
export function stepRunner(state, dt) {
  const events = [];
  if (state.over || dt <= 0) return events;
  dt = Math.min(dt, 0.05);

  state.speed = Math.min(RUNNER.maxSpeed, state.speed + RUNNER.accel * dt);
  state.distance += state.speed * dt;
  if (state.invulnerable > 0) state.invulnerable -= dt;
  if (state.sliding > 0) state.sliding -= dt;

  // Lane animation (fast, slightly eased by linear clamp).
  const laneStep = dt / RUNNER.laneChangeTime;
  if (state.lanePos < state.lane) state.lanePos = Math.min(state.lane, state.lanePos + laneStep);
  else if (state.lanePos > state.lane) state.lanePos = Math.max(state.lane, state.lanePos - laneStep);

  // Jump physics.
  if (state.y > 0 || state.vy > 0) {
    state.y += state.vy * dt;
    state.vy -= RUNNER.gravity * dt;
    if (state.y <= 0) { state.y = 0; state.vy = 0; events.push('land'); }
  }

  while (state.nextSpawnZ < state.distance + 130) spawnRunnerRow(state);

  const playerLane = Math.round(state.lanePos);
  for (const ob of state.obstacles) {
    if (ob.passed || ob.z > state.distance + 0.6) continue;
    if (ob.z < state.distance - 0.6) { ob.passed = true; continue; }
    ob.passed = true;
    if (ob.lane !== playerLane) { events.push('dodged'); continue; }
    const cleared =
      (ob.type === 'low' && state.y > 0.85) ||
      (ob.type === 'high' && state.sliding > 0);
    if (cleared) { events.push('cleared'); continue; }
    if (state.invulnerable > 0) continue;
    state.hearts -= 1;
    state.crashed += 1;
    state.invulnerable = 1.4;
    state.speed = Math.max(RUNNER.startSpeed, state.speed * 0.62);
    events.push('hit');
    if (state.hearts <= 0) { state.over = true; events.push('over'); }
  }
  for (const p of state.pickups) {
    if (p.taken || p.z > state.distance + 0.7) continue;
    if (p.z >= state.distance - 0.7 && p.lane === playerLane && state.y < 1.6) {
      p.taken = true;
      state.lanterns += 1;
      events.push('lantern');
    }
  }
  // Cull behind the player.
  state.obstacles = state.obstacles.filter((o) => o.z > state.distance - 6);
  state.pickups = state.pickups.filter((p) => !p.taken && p.z > state.distance - 6);
  return events;
}

/* ------------------------------------------------------------------ */
/* Monsoon Circuit — top-down circuit racing vs AI                     */
/* ------------------------------------------------------------------ */

const TRACK_CONTROL = [
  [0, -150], [130, -165], [225, -105], [240, -10], [165, 55],
  [185, 140], [95, 185], [-20, 150], [-120, 185], [-215, 120],
  [-195, 15], [-250, -70], [-170, -140], [-75, -120],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export const TRACK_POINTS = (() => {
  const pts = [];
  const n = TRACK_CONTROL.length;
  const per = 16;
  for (let i = 0; i < n; i++) {
    const p0 = TRACK_CONTROL[(i - 1 + n) % n];
    const p1 = TRACK_CONTROL[i];
    const p2 = TRACK_CONTROL[(i + 1) % n];
    const p3 = TRACK_CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) pts.push(catmullRom(p0, p1, p2, p3, j / per));
  }
  return pts; // 224 points, closed loop
})();

export const RACE = {
  trackWidth: 74,
  laps: 3,
  maxSpeed: 235,       // px/s on tarmac
  offTrackMax: 95,
  accel: 190,
  brake: 300,
  reverseMax: 60,
  steerRate: 2.55,     // rad/s at full lock (scaled by speed)
  aiCount: 5,
};

/** Nearest centreline sample index + distance for a world position. */
export function nearestTrackPoint(x, y, hint = -1) {
  const pts = TRACK_POINTS;
  const n = pts.length;
  let best = 0, bestD = Infinity;
  const scan = (i) => {
    const dx = pts[i][0] - x, dy = pts[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  };
  if (hint >= 0) {
    for (let k = -28; k <= 28; k++) scan(((hint + k) % n + n) % n);
  } else {
    for (let i = 0; i < n; i++) scan(i);
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

export function trackPointAt(progress, lateral = 0) {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const i = ((Math.floor(progress) % n) + n) % n;
  const next = pts[(i + 1) % n];
  const prev = pts[(i - 1 + n) % n];
  let tx = next[0] - prev[0], ty = next[1] - prev[1];
  const len = Math.hypot(tx, ty) || 1;
  tx /= len; ty /= len;
  // Normal (perpendicular) for lateral offset.
  return {
    x: pts[i][0] + (-ty) * lateral,
    y: pts[i][1] + tx * lateral,
    angle: Math.atan2(ty, tx),
  };
}

const AI_NAMES = ['Meera', 'Kabir', 'Anaya', 'Rohan', 'Isha'];
const AI_COLORS = ['#38BDF8', '#A78BFA', '#34D399', '#F472B6', '#FBBF24'];

export function createRaceState(seed = 7) {
  const rng = mulberry32(seed);
  const start = trackPointAt(0, 14);
  const ai = [];
  for (let i = 0; i < RACE.aiCount; i++) {
    ai.push({
      name: AI_NAMES[i],
      color: AI_COLORS[i],
      progress: -4 - i * 3.2,          // grid slots behind the line
      lateral: (i % 2 === 0 ? -15 : 15) + (rng() - 0.5) * 6,
      skill: 0.83 + rng() * 0.12,      // fraction of reference pace
      wobble: rng() * Math.PI * 2,
      finished: false,
      finishTime: null,
    });
  }
  return {
    rng,
    time: 0,
    player: {
      x: start.x, y: start.y, angle: start.angle, speed: 0,
      trackIndex: 0, progress: 0, offTrack: false,
      finished: false, finishTime: null, bestLap: null, lapStart: 0,
    },
    ai,
    over: false,
  };
}

export function raceLap(state) {
  const n = TRACK_POINTS.length;
  return Math.min(RACE.laps, Math.floor(Math.max(0, state.player.progress) / n) + 1);
}

/** 1-based race position of the player. */
export function racePosition(state) {
  const p = state.player.progress;
  return 1 + state.ai.filter((a) => a.progress > p).length;
}

/** Score reported to the room: progress-weighted, position bonus at finish. */
export function raceScore(state) {
  const base = Math.max(0, Math.floor(state.player.progress * 4));
  if (!state.player.finished) return base;
  const posBonus = (RACE.aiCount + 1 - racePosition(state)) * 500;
  const timeBonus = Math.max(0, 3000 - Math.floor(state.player.finishTime * 10));
  return base + posBonus + timeBonus;
}

/**
 * input: {up, down, left, right} booleans.
 * Returns events: 'lap', 'finished', 'offtrack' (edge), 'bump'.
 */
export function stepRace(state, input, dt) {
  const events = [];
  if (state.over || dt <= 0) return events;
  dt = Math.min(dt, 0.05);
  state.time += dt;
  const p = state.player;
  const n = TRACK_POINTS.length;

  if (!p.finished) {
    const near = nearestTrackPoint(p.x, p.y, p.trackIndex);
    const wasOff = p.offTrack;
    p.offTrack = near.distance > RACE.trackWidth / 2;
    if (p.offTrack && !wasOff) events.push('offtrack');
    const cap = p.offTrack ? RACE.offTrackMax : RACE.maxSpeed;

    if (input.up) p.speed += RACE.accel * dt * (p.speed < 0 ? 2.2 : 1);
    else if (input.down) p.speed -= (p.speed > 4 ? RACE.brake : RACE.accel * 0.55) * dt;
    else p.speed -= p.speed * 0.55 * dt; // rolling drag
    if (p.offTrack && p.speed > cap) p.speed = Math.max(cap, p.speed - 260 * dt);
    p.speed = Math.max(-RACE.reverseMax, Math.min(RACE.maxSpeed, p.speed));

    const steer = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    if (steer !== 0 && Math.abs(p.speed) > 2) {
      const grip = Math.min(1, Math.abs(p.speed) / 90);
      p.angle += steer * RACE.steerRate * grip * dt * Math.sign(p.speed);
      p.speed -= Math.abs(p.speed) * 0.12 * dt; // scrub in corners
    }
    p.x += Math.cos(p.angle) * p.speed * dt;
    p.y += Math.sin(p.angle) * p.speed * dt;

    // Progress unwrap relative to previous centreline index.
    const after = nearestTrackPoint(p.x, p.y, near.index);
    let delta = after.index - p.trackIndex;
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    const prevLap = Math.floor(Math.max(0, p.progress) / n);
    p.progress += delta;
    p.trackIndex = after.index;
    const newLap = Math.floor(Math.max(0, p.progress) / n);
    if (newLap > prevLap) {
      const lapTime = state.time - p.lapStart;
      if (prevLap > 0 || p.progress > n) {
        if (p.bestLap === null || lapTime < p.bestLap) p.bestLap = lapTime;
      }
      p.lapStart = state.time;
      if (newLap >= RACE.laps) {
        p.finished = true;
        p.finishTime = state.time;
        events.push('finished');
      } else {
        events.push('lap');
      }
    }
  } else {
    p.speed = Math.max(0, p.speed - 120 * dt);
    p.x += Math.cos(p.angle) * p.speed * dt;
    p.y += Math.sin(p.angle) * p.speed * dt;
  }

  // AI: follow centreline; pace eases in curvature, mild rubber-banding.
  for (const a of state.ai) {
    if (a.finished) continue;
    const ahead = trackPointAt(a.progress + 14, 0);
    const here = trackPointAt(a.progress, 0);
    let bend = Math.abs(ahead.angle - here.angle);
    if (bend > Math.PI) bend = 2 * Math.PI - bend;
    const cornerFactor = Math.max(0.55, 1 - bend * 1.15);
    const gap = a.progress - p.progress;
    const rubber = gap > 90 ? 0.94 : gap < -90 ? 1.05 : 1;
    // Reference pace in centreline samples/sec (~7.5 px per sample).
    const pace = 25.6 * a.skill * cornerFactor * rubber;
    a.progress += pace * dt;
    a.wobble += dt * 0.7;
    if (a.progress >= RACE.laps * n) {
      a.finished = true;
      a.finishTime = state.time;
    }
    // Simple bump: AI car overlapping the player slows both slightly.
    const pos = trackPointAt(a.progress, a.lateral + Math.sin(a.wobble) * 5);
    const dx = pos.x - p.x, dy = pos.y - p.y;
    if (!p.finished && dx * dx + dy * dy < 26 * 26 && Math.abs(p.speed) > 30) {
      p.speed *= 0.86;
      events.push('bump');
    }
  }

  if (p.finished && state.ai.every((a) => a.finished || a.progress < p.progress - n)) {
    state.over = true;
  }
  return events;
}

/* ------------------------------------------------------------------ */
/* Prism Pop — match-3 puzzle                                          */
/* ------------------------------------------------------------------ */

export const PRISM = { size: 6, colors: 5, moves: 24, pointsPerTile: 40 };

function randomTile(rng) { return (rng() * PRISM.colors) | 0; }

export function findMatches(board) {
  const s = PRISM.size;
  const matched = new Set();
  for (let r = 0; r < s; r++) {
    for (let c = 0; c < s; c++) {
      const v = board[r * s + c];
      if (v === null || v === undefined) continue;
      if (c + 2 < s && board[r * s + c + 1] === v && board[r * s + c + 2] === v) {
        matched.add(r * s + c); matched.add(r * s + c + 1); matched.add(r * s + c + 2);
      }
      if (r + 2 < s && board[(r + 1) * s + c] === v && board[(r + 2) * s + c] === v) {
        matched.add(r * s + c); matched.add((r + 1) * s + c); matched.add((r + 2) * s + c);
      }
    }
  }
  return matched;
}

export function hasPossibleMove(board) {
  const s = PRISM.size;
  const trySwap = (a, b) => {
    const copy = [...board];
    [copy[a], copy[b]] = [copy[b], copy[a]];
    return findMatches(copy).size > 0;
  };
  for (let r = 0; r < s; r++) {
    for (let c = 0; c < s; c++) {
      const i = r * s + c;
      if (c + 1 < s && trySwap(i, i + 1)) return true;
      if (r + 1 < s && trySwap(i, i + s)) return true;
    }
  }
  return false;
}

export function createPrismBoard(rng) {
  const s = PRISM.size;
  for (let attempt = 0; attempt < 200; attempt++) {
    const board = Array.from({ length: s * s }, () => randomTile(rng));
    if (findMatches(board).size === 0 && hasPossibleMove(board)) return board;
  }
  // Practically unreachable; deterministic fallback pattern.
  return Array.from({ length: s * s }, (_, i) => (i + Math.floor(i / s)) % PRISM.colors);
}

/**
 * Attempt a swap. On success resolves all cascades (gravity + refill).
 * Returns {ok, board, gained, cascades, cleared} — input board untouched.
 */
export function prismSwap(board, a, b, rng) {
  const s = PRISM.size;
  const adjacent = Math.abs(a - b) === s ||
    (Math.abs(a - b) === 1 && Math.floor(a / s) === Math.floor(b / s));
  if (!adjacent || a < 0 || b < 0 || a >= s * s || b >= s * s) {
    return { ok: false, board, gained: 0, cascades: 0, cleared: 0 };
  }
  let next = [...board];
  [next[a], next[b]] = [next[b], next[a]];
  if (findMatches(next).size === 0) {
    return { ok: false, board, gained: 0, cascades: 0, cleared: 0 };
  }
  let gained = 0, cascades = 0, cleared = 0;
  for (;;) {
    const matched = findMatches(next);
    if (matched.size === 0) break;
    cascades += 1;
    cleared += matched.size;
    gained += matched.size * PRISM.pointsPerTile * cascades;
    for (const i of matched) next[i] = null;
    // Gravity per column, then refill from the top.
    for (let c = 0; c < s; c++) {
      const column = [];
      for (let r = s - 1; r >= 0; r--) {
        if (next[r * s + c] !== null) column.push(next[r * s + c]);
      }
      for (let r = s - 1; r >= 0; r--) {
        next[r * s + c] = column.length ? column.shift() : randomTile(rng);
      }
    }
  }
  if (!hasPossibleMove(next)) next = createPrismBoard(rng); // fresh shuffle
  return { ok: true, board: next, gained, cascades, cleared };
}

/* ------------------------------------------------------------------ */
/* Quad Line — connect four vs AI or same-screen 2P                    */
/* ------------------------------------------------------------------ */

export const QUAD = { cols: 7, rows: 6 };

export function createQuadBoard() {
  return Array(QUAD.cols * QUAD.rows).fill(0); // 0 empty, 1 / 2 players
}

export function quadDrop(board, col, player) {
  if (col < 0 || col >= QUAD.cols) return null;
  for (let r = QUAD.rows - 1; r >= 0; r--) {
    const i = r * QUAD.cols + col;
    if (board[i] === 0) {
      const next = [...board];
      next[i] = player;
      return { board: next, index: i };
    }
  }
  return null; // column full
}

export function quadWinner(board) {
  const { cols, rows } = QUAD;
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = board[r * cols + c];
      if (!v) continue;
      for (const [dc, dr] of dirs) {
        const cells = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const rr = r + dr * k, cc = c + dc * k;
          if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) break;
          if (board[rr * cols + cc] !== v) break;
          cells.push([rr, cc]);
        }
        if (cells.length === 4) {
          return { player: v, cells: cells.map(([rr, cc]) => rr * cols + cc) };
        }
      }
    }
  }
  return board.every(Boolean) ? { player: 'draw', cells: [] } : null;
}

function quadWindowScore(window, player) {
  const foe = player === 1 ? 2 : 1;
  const mine = window.filter((v) => v === player).length;
  const theirs = window.filter((v) => v === foe).length;
  const empty = window.filter((v) => v === 0).length;
  if (mine === 4) return 100000;
  if (theirs === 4) return -100000;
  if (mine === 3 && empty === 1) return 120;
  if (theirs === 3 && empty === 1) return -140; // block slightly favoured
  if (mine === 2 && empty === 2) return 18;
  if (theirs === 2 && empty === 2) return -14;
  return 0;
}

export function quadEvaluate(board, player) {
  const { cols, rows } = QUAD;
  let score = 0;
  const center = Math.floor(cols / 2);
  for (let r = 0; r < rows; r++) {
    if (board[r * cols + center] === player) score += 6;
  }
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      for (const [dc, dr] of dirs) {
        const window = [];
        for (let k = 0; k < 4; k++) {
          const rr = r + dr * k, cc = c + dc * k;
          if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) { window.length = 0; break; }
          window.push(board[rr * cols + cc]);
        }
        if (window.length === 4) score += quadWindowScore(window, player);
      }
    }
  }
  return score;
}

/** AI column choice: immediate win > block > best 2-ply heuristic. */
export function quadAiColumn(board, player = 2, rng = Math.random) {
  const valid = [];
  for (let c = 0; c < QUAD.cols; c++) if (quadDrop(board, c, player)) valid.push(c);
  if (!valid.length) return -1;
  const foe = player === 1 ? 2 : 1;
  for (const c of valid) {
    if (quadWinner(quadDrop(board, c, player).board)?.player === player) return c;
  }
  for (const c of valid) {
    if (quadWinner(quadDrop(board, c, foe).board)?.player === foe) return c;
  }
  let best = -Infinity;
  let bestCols = [];
  for (const c of valid) {
    const after = quadDrop(board, c, player).board;
    // Opponent's best reply.
    let worstReply = Infinity;
    for (let oc = 0; oc < QUAD.cols; oc++) {
      const reply = quadDrop(after, oc, foe);
      if (!reply) continue;
      const s = quadEvaluate(reply.board, player);
      if (s < worstReply) worstReply = s;
    }
    const score = worstReply === Infinity ? quadEvaluate(after, player) : worstReply;
    if (score > best + 0.001) { best = score; bestCols = [c]; }
    else if (Math.abs(score - best) <= 0.001) bestCols.push(c);
  }
  return bestCols[(rng() * bestCols.length) | 0];
}
