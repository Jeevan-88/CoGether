/**
 * Pen Fight 3D — pure game logic (no three.js, no DOM), so it can be
 * unit-tested in Node (test/pen_fight.test.js) and rendered by
 * PenFight3D.jsx. Physics-lite: each pen is a capsule (a line segment
 * with a radius) sliding on a tabletop plane (x = left/right,
 * z = toward/away from the camera). Friction bleeds linear + angular
 * velocity, pen-vs-pen contact resolves as an impulse with restitution
 * and torque from the contact offset, and a pen whose centre crosses
 * the table edge falls — knocking the rival off wins the round.
 * Best of five rounds (first to three).
 */

export const PEN = {
  tableHalfW: 5, // x extent of the tabletop
  tableHalfD: 3.2, // z extent of the tabletop
  penLen: 2.2,
  penR: 0.17,
  maxShotSpeed: 13.5, // world units / second at full power
  minShotSpeed: 1.6, // below this a release is treated as a cancel
  friction: 2.1, // linear deceleration, units / s^2 (plus viscous drag)
  drag: 0.55, // viscous damping coefficient, 1/s
  spinFriction: 3.2, // angular deceleration, rad / s^2
  spinDrag: 0.9,
  restitution: 0.72,
  stopSpeed: 0.09, // below this a pen is considered settled
  stopSpin: 0.12,
  winRounds: 3, // best of five
  settleGrace: 1.1, // seconds to let the survivor settle after a fall
};

/** Deterministic RNG (mulberry32) so tests and AI are reproducible. */
export function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makePen(id, x, z, angle) {
  return {
    id, x, z, angle,
    vx: 0, vz: 0, w: 0, // linear + angular velocity
    off: false, // centre has crossed the table edge (falling)
  };
}

/** Fresh match. `starter` shoots first in round 1. */
export function createPenFightState(seed = 1) {
  const state = {
    rng: mulberry32(seed),
    pens: {
      player: makePen('player', -2.6, 1.15, -0.35),
      opponent: makePen('opponent', 2.6, -1.15, Math.PI - 0.35),
    },
    turn: 'player', // whose shot it is: 'player' | 'opponent'
    shooter: null, // who took the shot currently rolling
    phase: 'aim', // 'aim' | 'rolling' | 'roundEnd' | 'over'
    wins: { player: 0, opponent: 0 },
    round: 1,
    shots: 0,
    hits: 0,
    lastRoundWinner: null,
    message: 'Your shot — pull back and release!',
    offTimer: 0,
  };
  return state;
}

/** Put both pens back on the desk for the next round. Loser shoots first. */
export function resetRound(state, starter) {
  const j = () => (state.rng() - 0.5) * 0.5;
  state.pens.player = makePen('player', -2.6 + j(), 1.15 + j() * 0.6, -0.35 + j() * 0.5);
  state.pens.opponent = makePen('opponent', 2.6 + j(), -1.15 + j() * 0.6, Math.PI - 0.35 + j() * 0.5);
  state.turn = starter || state.turn;
  state.shooter = null;
  state.phase = 'aim';
  state.offTimer = 0;
  state.message = state.turn === 'player'
    ? 'Your shot — pull back and release!'
    : 'Rival is lining up a flick…';
  return state;
}

export const other = (id) => (id === 'player' ? 'opponent' : 'player');

/** Endpoints of a pen's centre segment. */
export function penEndpoints(pen) {
  const hx = Math.cos(pen.angle) * (PEN.penLen / 2);
  const hz = Math.sin(pen.angle) * (PEN.penLen / 2);
  return [
    { x: pen.x - hx, z: pen.z - hz },
    { x: pen.x + hx, z: pen.z + hz },
  ];
}

/** A pen falls once its centre leaves the tabletop. */
export function isOffTable(pen) {
  return Math.abs(pen.x) > PEN.tableHalfW || Math.abs(pen.z) > PEN.tableHalfD;
}

export function penSpeed(pen) {
  return Math.hypot(pen.vx, pen.vz);
}

export function isSettled(pen) {
  return pen.off || (penSpeed(pen) < PEN.stopSpeed && Math.abs(pen.w) < PEN.stopSpin);
}

/**
 * Map a pull-back drag (world units, already converted from pixels by
 * the component) to a shot velocity: slingshot style, so the pen flies
 * opposite the drag. Returns null for a too-short drag (cancel).
 * `maxDrag` is the drag length that means full power.
 */
export function flickToVelocity(dragX, dragZ, maxDrag = 3.2) {
  const len = Math.hypot(dragX, dragZ);
  if (len < 0.12) return null;
  const power = Math.min(1, len / maxDrag);
  // Ease so gentle drags stay gentle and full power needs a real pull.
  const speed = PEN.maxShotSpeed * Math.pow(power, 1.15);
  if (speed < PEN.minShotSpeed) return null;
  return { vx: (-dragX / len) * speed, vz: (-dragZ / len) * speed, power };
}

/**
 * Take a shot for whoever's turn it is. Adds a little spin when the
 * flick direction is off the pen's own axis, like a real finger flick.
 * Returns true if the shot was accepted.
 */
export function applyShot(state, vx, vz) {
  if (state.phase !== 'aim') return false;
  const pen = state.pens[state.turn];
  if (pen.off) return false;
  const speed = Math.hypot(vx, vz);
  if (speed < PEN.minShotSpeed) return false;
  const capped = Math.min(speed, PEN.maxShotSpeed) / speed;
  pen.vx = vx * capped;
  pen.vz = vz * capped;
  const axisX = Math.cos(pen.angle);
  const axisZ = Math.sin(pen.angle);
  const cross = axisX * (vz / speed) - axisZ * (vx / speed);
  pen.w += cross * speed * 0.22;
  state.shooter = state.turn;
  state.phase = 'rolling';
  state.shots += 1;
  state.offTimer = 0;
  state.message = state.turn === 'player' ? 'Flick!' : 'Rival flicks!';
  return true;
}

/** Bleed velocity for one pen over dt (Coulomb friction + viscous drag). */
export function applyFriction(pen, dt) {
  const speed = penSpeed(pen);
  if (speed > 0) {
    const next = Math.max(0, speed - PEN.friction * dt) * Math.exp(-PEN.drag * dt);
    const scale = next < PEN.stopSpeed * 0.6 ? 0 : next / speed;
    pen.vx *= scale;
    pen.vz *= scale;
  }
  if (pen.w !== 0) {
    const next = Math.max(0, Math.abs(pen.w) - PEN.spinFriction * dt)
      * Math.exp(-PEN.spinDrag * dt);
    pen.w = next < PEN.stopSpin * 0.6 ? 0 : Math.sign(pen.w) * next;
  }
}

/** Closest points between two segments; returns {dist, ax, az, bx, bz}. */
export function segmentClosest(p1, p2, p3, p4) {
  const d1x = p2.x - p1.x; const d1z = p2.z - p1.z;
  const d2x = p4.x - p3.x; const d2z = p4.z - p3.z;
  const rx = p1.x - p3.x; const rz = p1.z - p3.z;
  const a = d1x * d1x + d1z * d1z;
  const e = d2x * d2x + d2z * d2z;
  const f = d2x * rx + d2z * rz;
  let s; let t;
  if (a <= 1e-9 && e <= 1e-9) { s = 0; t = 0; } else if (a <= 1e-9) {
    s = 0; t = Math.max(0, Math.min(1, f / e));
  } else {
    const c = d1x * rx + d1z * rz;
    if (e <= 1e-9) {
      t = 0; s = Math.max(0, Math.min(1, -c / a));
    } else {
      const b = d1x * d2x + d1z * d2z;
      const denom = a * e - b * b;
      // Parallel pens touch along their length: use the midpoint so
      // the impulse does not invent torque from an endpoint contact.
      s = denom > 1e-9 ? Math.max(0, Math.min(1, (b * f - c * e) / denom)) : 0.5;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -c / a)); } else if (t > 1) {
        t = 1; s = Math.max(0, Math.min(1, (b - c) / a));
      }
    }
  }
  const ax = p1.x + d1x * s; const az = p1.z + d1z * s;
  const bx = p3.x + d2x * t; const bz = p3.z + d2z * t;
  return { dist: Math.hypot(ax - bx, az - bz), ax, az, bx, bz };
}

/**
 * Resolve pen-vs-pen contact as an impulse at the closest points.
 * Equal masses; inertia of a rod (mL^2/12) turns off-centre hits into
 * spin. Returns the impact strength (0 when not touching / separating).
 */
export function collidePens(a, b) {
  if (a.off || b.off) return 0;
  const [a1, a2] = penEndpoints(a);
  const [b1, b2] = penEndpoints(b);
  const hit = segmentClosest(a1, a2, b1, b2);
  const minDist = PEN.penR * 2;
  if (hit.dist >= minDist) return 0;

  let nx = hit.bx - hit.ax;
  let nz = hit.bz - hit.az;
  if (hit.dist < 1e-6) { // dead-centre overlap: push apart sideways
    nx = b.x - a.x; nz = b.z - a.z;
    const d = Math.hypot(nx, nz) || 1;
    nx /= d; nz /= d;
  } else {
    nx /= hit.dist; nz /= hit.dist;
  }

  // Positional separation so pens never sink into each other.
  const push = (minDist - hit.dist) / 2 + 0.001;
  a.x -= nx * push; a.z -= nz * push;
  b.x += nx * push; b.z += nz * push;

  // Contact offsets from each centre, and point velocities (v + w x r).
  const rax = hit.ax - a.x; const raz = hit.az - a.z;
  const rbx = hit.bx - b.x; const rbz = hit.bz - b.z;
  const vax = a.vx - a.w * raz; const vaz = a.vz + a.w * rax;
  const vbx = b.vx - b.w * rbz; const vbz = b.vz + b.w * rbx;
  const relN = (vbx - vax) * nx + (vbz - vaz) * nz;
  if (relN >= 0) return 0; // already separating

  const inertia = (PEN.penLen * PEN.penLen) / 12; // per unit mass
  const raCrossN = rax * nz - raz * nx;
  const rbCrossN = rbx * nz - rbz * nx;
  const denom = 2 + (raCrossN * raCrossN + rbCrossN * rbCrossN) / inertia;
  const impulse = (-(1 + PEN.restitution) * relN) / denom;

  a.vx -= impulse * nx; a.vz -= impulse * nz;
  b.vx += impulse * nx; b.vz += impulse * nz;
  a.w -= (impulse * raCrossN) / inertia;
  b.w += (impulse * rbCrossN) / inertia;
  return Math.abs(relN);
}

function resolveRound(state, events) {
  const shooter = state.shooter || state.turn;
  const rival = other(shooter);
  const shooterOff = state.pens[shooter].off;
  const rivalOff = state.pens[rival].off;
  // Knock the rival off to win; falling yourself (or both falling —
  // too much power!) hands the round to the rival.
  const winner = rivalOff && !shooterOff ? shooter : rival;
  state.wins[winner] += 1;
  state.lastRoundWinner = winner;
  events.push(`round:${winner}`);
  if (state.wins[winner] >= PEN.winRounds) {
    state.phase = 'over';
    state.message = winner === 'player'
      ? 'You win the match — desk champion!'
      : 'Rival wins the match. Rematch?';
    events.push(`over:${winner}`);
  } else {
    state.phase = 'roundEnd';
    state.message = winner === 'player'
      ? 'Knockout! You take the round.'
      : 'Your pen took the fall — rival takes the round.';
  }
  return winner;
}

/**
 * Advance the rolling physics by dt seconds (sub-stepped so fast pens
 * cannot tunnel through each other). Returns event strings:
 * 'hit:<strength>', 'off:player' / 'off:opponent', 'turn:<id>',
 * 'round:<id>', 'over:<id>'.
 */
export function stepPhysics(state, dt) {
  const events = [];
  if (state.phase !== 'rolling') return events;
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    for (const pen of [state.pens.player, state.pens.opponent]) {
      if (pen.off) continue;
      pen.x += pen.vx * h;
      pen.z += pen.vz * h;
      pen.angle += pen.w * h;
      applyFriction(pen, h);
      if (isOffTable(pen)) {
        pen.off = true;
        events.push(`off:${pen.id}`);
      }
    }
    const impact = collidePens(state.pens.player, state.pens.opponent);
    if (impact > 0.35) {
      state.hits += 1;
      events.push(`hit:${impact.toFixed(2)}`);
    }
  }

  const anyOff = state.pens.player.off || state.pens.opponent.off;
  const bothSettled = isSettled(state.pens.player) && isSettled(state.pens.opponent);
  if (anyOff) {
    state.offTimer += dt;
    if (bothSettled || state.offTimer >= PEN.settleGrace) resolveRound(state, events);
  } else if (bothSettled) {
    state.turn = other(state.shooter || state.turn);
    state.shooter = null;
    state.phase = 'aim';
    state.message = state.turn === 'player'
      ? 'Your shot — pull back and release!'
      : 'Rival is lining up a flick…';
    events.push(`turn:${state.turn}`);
  }
  return events;
}

/** Score reported to the room: 100 per round won, 10 per solid hit. */
export function penFightScore(state) {
  return state.wins.player * 100 + state.hits * 10;
}

/**
 * AI shot for the opponent: aim at the player's pen with an error that
 * shrinks as the match goes on, power sized to reach and shove — but
 * capped when the rival pen is near an edge so it rarely suicides.
 */
export function aiShot(state) {
  const me = state.pens.opponent;
  const target = state.pens.player;
  const rng = state.rng;
  const dx = target.x - me.x;
  const dz = target.z - me.z;
  const dist = Math.hypot(dx, dz) || 1;
  const skill = Math.min(1, 0.45 + state.round * 0.12); // sharpens per round
  const aimError = (rng() - 0.5) * 0.55 * (1 - skill) + (rng() - 0.5) * 0.08;
  const baseAngle = Math.atan2(dz, dx) + aimError;
  // Speed to arrive with shove left over, given friction over `dist`.
  const arrive = 3.4 + rng() * 2.6 * skill;
  let speed = Math.sqrt(arrive * arrive + 2 * PEN.friction * dist) * Math.exp(PEN.drag * dist * 0.12);
  // Edge caution: if the follow-through line leaves the desk quickly,
  // pull power back (the rival still makes mistakes at low skill).
  const edgeDist = Math.min(
    (PEN.tableHalfW - Math.abs(me.x)) / Math.max(0.2, Math.abs(Math.cos(baseAngle))),
    (PEN.tableHalfD - Math.abs(me.z)) / Math.max(0.2, Math.abs(Math.sin(baseAngle))),
  );
  if (edgeDist < dist + 1.6) speed *= 0.72 + rng() * 0.2;
  speed = Math.max(PEN.minShotSpeed + 0.4, Math.min(PEN.maxShotSpeed * 0.92, speed));
  return { vx: Math.cos(baseAngle) * speed, vz: Math.sin(baseAngle) * speed };
}
