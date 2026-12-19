/**
 * Penguin Knockout — pure physics / AI / match logic.
 * No DOM, no React — unit-tested in test/penguin_knockout.test.js and
 * rendered by PenguinKnockout.jsx. Original CoGether creation: six
 * scarf-wearing penguins belly-bump on a shrinking ice floe, last one
 * dry wins the round, first to three round wins takes the match.
 *
 * World space: origin at the floe centre, units ≈ canvas pixels at
 * scale 1. The floe starts at radius 280 and melts to 105.
 */
import { mulberry32 } from './gameLogic.js';

export const PENGUIN = {
  count: 6,               // 1 player + 5 AI
  arenaR: 280,            // starting floe radius
  minR: 105,              // fully melted floe radius
  penguinR: 23,
  spawnR: 152,            // ring the penguins start on
  accel: 440,             // steering acceleration (units/s^2)
  friction: 1.05,         // exponential damping /s — properly slippery
  maxSpeed: 345,          // soft cap from steering alone
  hardSpeedCap: 760,      // absolute cap after bumps / dashes
  dashImpulse: 370,
  dashTime: 0.22,         // seconds a dash stays "hot" for knockback
  dashCooldown: 1.6,
  dashKnockback: 195,     // extra shove a dashing penguin deals
  restitution: 1.04,      // bouncy bellies
  grace: 10,              // seconds before the floe starts melting
  shrinkRate: 2.45,       // radius units / second once melting
  roundTime: 110,         // hard cap; closest to centre wins on timeout
  countdown: 2.4,
  roundOverPause: 3.0,
  winsToMatch: 3,
  koPoints: 150,
  roundWinBonus: 300,
  survivalPerSec: 2,
  hitCreditWindow: 4,     // seconds a bumper keeps KO credit
};

const ROSTER = [
  { name: 'You', scarf: '#FFC21F', body: '#2B3A55' },
  { name: 'Pebble', scarf: '#FF5D73', body: '#33415C' },
  { name: 'Miso', scarf: '#2DD4BF', body: '#26334D' },
  { name: 'Noodle', scarf: '#A78BFA', body: '#3A3358' },
  { name: 'Biscuit', scarf: '#FF8A3D', body: '#2E3B4E' },
  { name: 'Waddles', scarf: '#4ADE80', body: '#243447' },
];

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }

/** Normalise a steering vector, capping its magnitude at 1 (analog input). */
export function normalizeInput(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { x: 0, y: 0, mag: 0 };
  const m = Math.hypot(x, y);
  if (m <= 1) return { x, y, mag: m };
  return { x: x / m, y: y / m, mag: 1 };
}

/** Floe radius after `elapsed` seconds of a round. Pure. */
export function arenaRadiusAt(elapsed) {
  if (elapsed <= PENGUIN.grace) return PENGUIN.arenaR;
  return Math.max(
    PENGUIN.minR,
    PENGUIN.arenaR - (elapsed - PENGUIN.grace) * PENGUIN.shrinkRate,
  );
}

export function createPenguinMatch(seed = 1) {
  const state = {
    rng: mulberry32(seed),
    seed,
    phase: 'idle', // idle | countdown | playing | roundOver | matchOver
    phaseT: 0,
    round: 0,
    elapsed: 0,
    arenaR: PENGUIN.arenaR,
    score: 0,        // player score, accumulates across rounds
    winnerId: -1,    // round winner
    championId: -1,  // match winner
    penguins: ROSTER.map((r, i) => ({
      id: i,
      name: r.name,
      scarf: r.scarf,
      body: r.body,
      isPlayer: i === 0,
      x: 0, y: 0, vx: 0, vy: 0,
      r: PENGUIN.penguinR,
      face: 0,               // facing angle (radians)
      alive: true,
      fallT: 0,              // seconds since going over the edge
      dashCd: 0,
      dashT: 0,
      stunT: 0,              // dizzy after a huge bump
      lastHitBy: -1,
      hitTimer: 0,
      kos: 0,
      wins: 0,
      skill: 1,
      aiThink: 0,
      aiTargetId: -1,
      wobbleSeed: i * 1.618,
    })),
  };
  placePenguins(state);
  return state;
}

function placePenguins(state) {
  // Player starts at the bottom of the ring; AI spread around, with a
  // small seeded rotation so rematches don't feel identical.
  const offset = Math.PI / 2 + (state.rng() - 0.5) * 0.5;
  state.penguins.forEach((p, i) => {
    const a = offset + (i / PENGUIN.count) * Math.PI * 2;
    p.x = Math.cos(a) * PENGUIN.spawnR;
    p.y = Math.sin(a) * PENGUIN.spawnR;
    p.vx = 0; p.vy = 0;
    p.face = a + Math.PI; // face the centre
    p.alive = true;
    p.fallT = 0;
    // AI dashes stagger in so round starts are waddles, not launches.
    p.dashCd = p.isPlayer ? 0 : 0.9 + state.rng() * 1.6;
    p.dashT = 0; p.stunT = 0;
    p.lastHitBy = -1; p.hitTimer = 0;
    p.aiThink = state.rng() * 0.3;
    p.aiTargetId = -1;
    // AI skill spread keeps rounds unpredictable but beatable.
    p.skill = p.isPlayer ? 1 : 0.8 + state.rng() * 0.22;
  });
}

/** Begin the next round (or round 1). Keeps wins / score / KOs. */
export function startPenguinRound(state) {
  state.round += 1;
  state.elapsed = 0;
  state.arenaR = PENGUIN.arenaR;
  state.winnerId = -1;
  placePenguins(state);
  state.phase = 'countdown';
  state.phaseT = PENGUIN.countdown;
  return state;
}

/** Full match reset, then round 1. */
export function restartPenguinMatch(state) {
  state.round = 0;
  state.score = 0;
  state.championId = -1;
  state.penguins.forEach((p) => { p.wins = 0; p.kos = 0; });
  return startPenguinRound(state);
}

export function alivePenguins(state) {
  return state.penguins.filter((p) => p.alive);
}

/**
 * Fire a dash in direction (dx, dy). Returns true if it went off.
 * Direction falls back to facing when the stick is centred.
 */
export function applyDash(p, dx, dy) {
  if (!p.alive || p.dashCd > 0) return false;
  let { x, y, mag } = normalizeInput(dx, dy);
  if (mag < 0.15) { x = Math.cos(p.face); y = Math.sin(p.face); }
  p.vx += x * PENGUIN.dashImpulse;
  p.vy += y * PENGUIN.dashImpulse;
  p.face = Math.atan2(y, x);
  p.dashCd = PENGUIN.dashCooldown;
  p.dashT = PENGUIN.dashTime;
  capSpeed(p);
  return true;
}

function capSpeed(p) {
  const s = Math.hypot(p.vx, p.vy);
  if (s > PENGUIN.hardSpeedCap) {
    p.vx = (p.vx / s) * PENGUIN.hardSpeedCap;
    p.vy = (p.vy / s) * PENGUIN.hardSpeedCap;
  }
}

/**
 * Resolve one belly-bump between two penguins: positional separation,
 * elastic exchange along the contact normal, dash knockback bonus and
 * KO-credit bookkeeping. Returns impact strength (0 = no contact).
 */
export function collidePenguins(a, b) {
  if (!a.alive || !b.alive) return 0;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minD = a.r + b.r;
  const d = Math.hypot(dx, dy);
  if (d >= minD) return 0;
  const nx = d > 0.001 ? dx / d : 1;
  const ny = d > 0.001 ? dy / d : 0;
  const overlap = (minD - d) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;

  const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rvn >= 0) return 0; // already separating
  const j = (-(1 + PENGUIN.restitution) * rvn) / 2;
  a.vx -= j * nx; a.vy -= j * ny;
  b.vx += j * nx; b.vy += j * ny;

  let impact = -rvn;
  // A dashing penguin is a wrecking ball; the victim remembers who did it.
  if (a.dashT > 0 && b.dashT <= 0) {
    b.vx += nx * PENGUIN.dashKnockback;
    b.vy += ny * PENGUIN.dashKnockback;
    a.vx *= 0.55; a.vy *= 0.55;
    b.lastHitBy = a.id; b.hitTimer = PENGUIN.hitCreditWindow;
    impact += PENGUIN.dashKnockback * 0.7;
  } else if (b.dashT > 0 && a.dashT <= 0) {
    a.vx -= nx * PENGUIN.dashKnockback;
    a.vy -= ny * PENGUIN.dashKnockback;
    b.vx *= 0.55; b.vy *= 0.55;
    a.lastHitBy = b.id; a.hitTimer = PENGUIN.hitCreditWindow;
    impact += PENGUIN.dashKnockback * 0.7;
  } else {
    // Credit whoever was travelling faster into the bump.
    const aInto = a.vx * nx + a.vy * ny;
    const bInto = -(b.vx * nx + b.vy * ny);
    if (aInto > bInto + 30) { b.lastHitBy = a.id; b.hitTimer = PENGUIN.hitCreditWindow; }
    else if (bInto > aInto + 30) { a.lastHitBy = b.id; a.hitTimer = PENGUIN.hitCreditWindow; }
  }
  if (impact > 430) {
    // Huge hit leaves the slower penguin dizzy for a beat.
    const victim = Math.hypot(a.vx, a.vy) > Math.hypot(b.vx, b.vy) ? a : b;
    victim.stunT = Math.max(victim.stunT, 0.45);
  }
  capSpeed(a); capSpeed(b);
  return impact;
}

/**
 * AI steering for one penguin: hunt the nearest rival, aim at the spot
 * that shoves them off the floe, scramble back to centre when the edge
 * gets close, dash to finish or to save itself. Returns {x, y, dash}.
 */
export function penguinAiInput(state, p, dt) {
  const R = state.arenaR;
  const dc = Math.hypot(p.x, p.y);
  const edge = dc / Math.max(1, R); // 0 centre … 1 rim
  const outX = dc > 0.001 ? p.x / dc : 0;
  const outY = dc > 0.001 ? p.y / dc : 0;
  const outwardSpeed = p.vx * outX + p.vy * outY;

  p.aiThink -= dt;
  if (p.aiThink <= 0) {
    p.aiThink = 0.22 + state.rng() * 0.25;
    let best = null;
    let bestScore = Infinity;
    for (const o of state.penguins) {
      if (o === p || !o.alive) continue;
      // Prefer near rivals, especially ones already near the rim.
      const oEdge = Math.hypot(o.x, o.y) / Math.max(1, R);
      const score = dist(p.x, p.y, o.x, o.y) - oEdge * 130 + state.rng() * 60;
      if (score < bestScore) { bestScore = score; best = o; }
    }
    p.aiTargetId = best ? best.id : -1;
  }
  const target = state.penguins[p.aiTargetId];
  const hasTarget = target && target.alive;

  let gx = 0;
  let gy = 0;
  let dash = false;

  if (edge > 0.66 || (edge > 0.5 && outwardSpeed > 190)) {
    // Edge panic: head home and kill outward drift; dash to save itself.
    gx = -outX * 1.6 - p.vx / 320;
    gy = -outY * 1.6 - p.vy / 320;
    if (edge > 0.8 && outwardSpeed > 150 && p.dashCd <= 0) {
      dash = true;
      gx = -outX; gy = -outY; // dash straight home
    }
  } else if (hasTarget) {
    // Aim at the point just inside the rival so contact pushes them out.
    const tDc = Math.hypot(target.x, target.y) || 1;
    const aimX = target.x - (target.x / tDc) * p.r * 1.15;
    const aimY = target.y - (target.y / tDc) * p.r * 1.15;
    const dx = aimX - p.x;
    const dy = aimY - p.y;
    const d = Math.hypot(dx, dy) || 1;
    // Desired velocity toward the aim point, steering = velocity error.
    const want = PENGUIN.maxSpeed * 0.92 * p.skill;
    gx = ((dx / d) * want - p.vx) / 260;
    gy = ((dy / d) * want - p.vy) / 260;
    const tEdge = tDc / Math.max(1, R);
    const toTx = (target.x - p.x) / (dist(p.x, p.y, target.x, target.y) || 1);
    const toTy = (target.y - p.y) / (dist(p.x, p.y, target.x, target.y) || 1);
    const speed = Math.hypot(p.vx, p.vy);
    const aligned = speed > 40 && (p.vx / speed) * toTx + (p.vy / speed) * toTy > 0.5;
    if (
      p.dashCd <= 0 && edge < 0.78
      && dist(p.x, p.y, target.x, target.y) < 108
      && (aligned || speed < 90)
      && (tEdge > 0.42 || state.rng() < 0.012)
    ) dash = true;
    if (dash) { gx = toTx; gy = toTy; }
  } else {
    gx = -outX; gy = -outY;
  }

  // Mild separation so AI don't stack into one clump.
  for (const o of state.penguins) {
    if (o === p || !o.alive) continue;
    const d = dist(p.x, p.y, o.x, o.y);
    if (d > 0.001 && d < p.r * 2.4) {
      gx += ((p.x - o.x) / d) * 0.22;
      gy += ((p.y - o.y) / d) * 0.22;
    }
  }
  const n = normalizeInput(gx, gy);
  return { x: n.x, y: n.y, dash };
}

function integratePenguin(p, input, dt, accelScale = 1) {
  const n = normalizeInput(input.x, input.y);
  const stunScale = p.stunT > 0 ? 0.25 : 1;
  p.vx += n.x * PENGUIN.accel * accelScale * stunScale * dt;
  p.vy += n.y * PENGUIN.accel * accelScale * stunScale * dt;
  // Slippery ice: weak exponential friction, no instant stops.
  const damp = Math.exp(-PENGUIN.friction * dt);
  p.vx *= damp; p.vy *= damp;
  // Soft cap: steering alone can't exceed maxSpeed for long, but bumps can.
  const s = Math.hypot(p.vx, p.vy);
  if (s > PENGUIN.maxSpeed && p.dashT <= 0) {
    const excess = Math.exp(-2.2 * dt);
    const target = PENGUIN.maxSpeed + (s - PENGUIN.maxSpeed) * excess;
    p.vx = (p.vx / s) * target;
    p.vy = (p.vy / s) * target;
  }
  capSpeed(p);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (s > 26) p.face = Math.atan2(p.vy, p.vx);
  else if (n.mag > 0.2) p.face = Math.atan2(n.y, n.x);
}

function endRound(state, winner, events) {
  state.winnerId = winner ? winner.id : -1;
  if (winner) {
    winner.wins += 1;
    if (winner.isPlayer) state.score += PENGUIN.roundWinBonus;
    events.push({ type: 'roundWin', id: winner.id, round: state.round });
    if (winner.wins >= PENGUIN.winsToMatch) {
      state.championId = winner.id;
      state.phase = 'matchOver';
      events.push({ type: 'matchWin', id: winner.id });
      return;
    }
  }
  state.phase = 'roundOver';
  state.phaseT = PENGUIN.roundOverPause;
}

/**
 * Advance the match. `input` = {x, y, dash} for the player.
 * Returns an events array: dash / bump / ko / roundWin / matchWin.
 */
export function stepPenguin(state, dt, input = { x: 0, y: 0, dash: false }) {
  const events = [];
  if (!(dt > 0)) return events;
  const step = Math.min(dt, 0.05);

  // Falling penguins keep tumbling in every phase (splash animation).
  for (const p of state.penguins) {
    if (!p.alive && p.fallT > 0) {
      p.fallT += step;
      p.x += p.vx * step * Math.max(0, 1 - p.fallT);
      p.y += p.vy * step * Math.max(0, 1 - p.fallT);
    }
    p.dashCd = Math.max(0, p.dashCd - step);
    p.dashT = Math.max(0, p.dashT - step);
    p.stunT = Math.max(0, p.stunT - step);
    p.hitTimer = Math.max(0, p.hitTimer - step);
  }

  if (state.phase === 'countdown') {
    state.phaseT -= step;
    if (state.phaseT <= 0) {
      state.phase = 'playing';
      events.push({ type: 'go', round: state.round });
    }
    return events;
  }
  if (state.phase === 'roundOver') {
    state.phaseT -= step;
    if (state.phaseT <= 0) {
      startPenguinRound(state);
      events.push({ type: 'roundStart', round: state.round });
    }
    return events;
  }
  if (state.phase !== 'playing') return events;

  state.elapsed += step;
  state.arenaR = arenaRadiusAt(state.elapsed);

  const player = state.penguins[0];
  if (player.alive) {
    state.score += PENGUIN.survivalPerSec * step;
    if (input.dash && applyDash(player, input.x, input.y)) {
      events.push({ type: 'dash', id: 0, x: player.x, y: player.y });
    }
    integratePenguin(player, input, step, 1);
  }

  for (const p of state.penguins) {
    if (p.isPlayer || !p.alive) continue;
    const ai = penguinAiInput(state, p, step);
    if (ai.dash && applyDash(p, ai.x, ai.y)) {
      events.push({ type: 'dash', id: p.id, x: p.x, y: p.y });
    }
    integratePenguin(p, ai, step, p.skill);
  }

  // Belly-bumps (all pairs; six penguins so this is trivial).
  for (let i = 0; i < state.penguins.length; i++) {
    for (let j = i + 1; j < state.penguins.length; j++) {
      const a = state.penguins[i];
      const b = state.penguins[j];
      const impact = collidePenguins(a, b);
      if (impact > 95) {
        events.push({
          type: 'bump', a: a.id, b: b.id, impact,
          x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
        });
      }
    }
  }

  // Over the edge = in the drink.
  for (const p of state.penguins) {
    if (!p.alive) continue;
    if (Math.hypot(p.x, p.y) > state.arenaR + p.r * 0.3) {
      p.alive = false;
      p.fallT = 0.0001;
      const by = p.hitTimer > 0 && p.lastHitBy >= 0 && p.lastHitBy !== p.id
        ? state.penguins[p.lastHitBy] : null;
      if (by) {
        by.kos += 1;
        if (by.isPlayer) state.score += PENGUIN.koPoints;
      }
      events.push({ type: 'ko', id: p.id, byId: by ? by.id : -1, x: p.x, y: p.y });
    }
  }

  const alive = alivePenguins(state);
  if (alive.length <= 1) {
    endRound(state, alive[0] || null, events);
  } else if (state.elapsed >= PENGUIN.roundTime) {
    // Timeout: driest feet = closest to the centre wins the round.
    const winner = alive.reduce((best, p) => (
      Math.hypot(p.x, p.y) < Math.hypot(best.x, best.y) ? p : best
    ), alive[0]);
    events.push({ type: 'timeout', id: winner.id });
    endRound(state, winner, events);
  }
  return events;
}
