/**
 * Pure game logic for Seven Stones Lagori — an original CoGether take on
 * the traditional Indian street game (pithu / lagori / satoliya): knock
 * the stack of seven flat stones down with a thrown ball, then restack
 * all seven, biggest first, while the fielder hurls the ball at you.
 * No DOM, no React — unit-tested in test/seven_stones.test.js.
 * Hourly seeds (passed in by the component) mean room partners face the
 * same wind and scatter, so duels are decided by skill.
 */
import { mulberry32 } from './gameLogic.js';

export const LAGORI = {
  width: 720,
  height: 450,
  groundY: 378,
  gravity: 900,
  stones: 7,
  stoneH: 13,
  // Flat slabs, biggest (bottom, id 0) to smallest (top, id 6).
  stoneWidths: [88, 80, 72, 64, 56, 48, 40],
  handX: 152,
  handY: 300,
  ballR: 11,
  fielderX: 676,
  minAngle: 6,
  maxAngle: 72,
  minPower: 0.15,
  knockNeeded: 3, // stones that must topple to start the rebuild
  hearts: 3,
  championRounds: 5, // clear this many rounds to "win" the run
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Escalation curve: farther stack, less time, faster/sharper fielder. */
export function roundConfig(round) {
  const r = Math.max(1, round);
  return {
    stackX: Math.min(566, 504 + (r - 1) * 12),
    time: Math.max(26, 46 - (r - 1) * 3),
    fielderInterval: Math.max(1.45, 2.7 - (r - 1) * 0.18),
    fielderSpeed: Math.min(625, 432 + (r - 1) * 28),
    aimError: Math.max(6, 44 - (r - 1) * 5),
    windMag: r === 1 ? 0 : Math.min(80, 16 + (r - 1) * 11),
    attempts: 3,
  };
}

function stackedStone(state, id) {
  return {
    id,
    w: LAGORI.stoneWidths[id],
    h: LAGORI.stoneH,
    x: state.stackX + (id % 2 === 0 ? -1.5 : 1.5),
    y: LAGORI.groundY - LAGORI.stoneH / 2 - id * (LAGORI.stoneH + 1),
    vx: 0, vy: 0, angle: 0, va: 0,
    state: 'stacked',
  };
}

function say(state, text, secs = 2.2) {
  state.message = text;
  state.messageTime = secs;
}

function spawnFx(state, x, y, count, colors, speed = 130, grav = 320, size = 4) {
  for (let i = 0; i < count; i++) {
    const a = state.rng() * Math.PI * 2;
    const v = speed * (0.3 + state.rng() * 0.9);
    state.fx.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - speed * 0.45,
      life: 0, maxLife: 0.45 + state.rng() * 0.6,
      color: colors[i % colors.length],
      size: size * (0.6 + state.rng() * 0.9),
      grav,
    });
  }
  if (state.fx.length > 220) state.fx.splice(0, state.fx.length - 220);
}

function resetRound(state) {
  const cfg = roundConfig(state.round);
  state.cfg = cfg;
  state.stackX = cfg.stackX;
  state.wind = cfg.windMag === 0
    ? 0
    : (state.rng() < 0.5 ? -1 : 1) * cfg.windMag * (0.55 + state.rng() * 0.45);
  state.phase = 'aim';
  state.phaseTime = 0;
  state.attempts = cfg.attempts;
  state.aim = { angle: 26, power: 0.6 };
  state.ball = {
    x: LAGORI.handX, y: LAGORI.handY, vx: 0, vy: 0,
    r: LAGORI.ballR, active: false, spin: 0, trail: [],
  };
  state.fielderBall = {
    x: LAGORI.fielderX - 22, y: LAGORI.groundY - 78, vx: 0, vy: 0,
    r: LAGORI.ballR, active: false, spin: 0, trail: [],
  };
  state.fielder = { x: LAGORI.fielderX, mode: 'idle', timer: 1.7 };
  state.player = {
    x: 118, y: LAGORI.groundY, vy: 0, grounded: true, dir: 1,
    duck: false, duckTimer: 0, runPhase: 0, moving: false,
    targetX: null, intent: null, carrying: null, stun: 0, invuln: 0,
  };
  state.stones = [];
  for (let id = 0; id < LAGORI.stones; id++) state.stones.push(stackedStone(state, id));
  state.placed = 0;
  state.knocked = 0;
  state.timeLeft = cfg.time;
  state.shake = 0;
  state.pending = null;
}

export function createLagoriState(seed = 1) {
  const state = {
    seed,
    rng: mulberry32(seed),
    round: 1,
    cleared: 0,
    score: 0,
    hearts: LAGORI.hearts,
    over: false,
    won: false,
    message: '',
    messageTime: 0,
    fx: [],
    time: 0,
  };
  resetRound(state);
  say(state, 'Pull back and release to throw!', 3);
  return state;
}

/** Slingshot aim: drag away from the target, release to launch. */
export function aimFromDrag(px, py) {
  const dx = LAGORI.handX - px;
  const dy = LAGORI.handY - py;
  const dist = Math.hypot(dx, dy);
  if (dist < 18) return null;
  const angle = clamp((Math.atan2(-dy, dx) * 180) / Math.PI, LAGORI.minAngle, LAGORI.maxAngle);
  const power = clamp(dist / 190, LAGORI.minPower, 1);
  return { angle, power };
}

export function adjustAim(state, dAngle, dPower) {
  state.aim.angle = clamp(state.aim.angle + dAngle, LAGORI.minAngle, LAGORI.maxAngle);
  state.aim.power = clamp(state.aim.power + dPower, LAGORI.minPower, 1);
  return state.aim;
}

export function launchVelocity(angle, power) {
  const speed = 345 + clamp(power, 0, 1) * 485;
  const rad = (angle * Math.PI) / 180;
  return { vx: Math.cos(rad) * speed, vy: -Math.sin(rad) * speed, speed };
}

/** Dotted preview arc (first stretch of flight, wind included). */
export function trajectoryPoints(state, count = 16, dt = 0.055) {
  const { vx, vy } = launchVelocity(state.aim.angle, state.aim.power);
  let x = LAGORI.handX;
  let y = LAGORI.handY;
  let cvx = vx;
  let cvy = vy;
  const pts = [];
  for (let i = 0; i < count; i++) {
    cvx += state.wind * dt;
    cvy += LAGORI.gravity * dt;
    x += cvx * dt;
    y += cvy * dt;
    if (y > LAGORI.groundY - LAGORI.ballR) break;
    pts.push({ x, y });
  }
  return pts;
}

export function throwBall(state) {
  if (state.phase !== 'aim' || state.over) return [];
  const { vx, vy } = launchVelocity(state.aim.angle, state.aim.power);
  state.ball = {
    x: LAGORI.handX, y: LAGORI.handY, vx, vy,
    r: LAGORI.ballR, active: true, spin: 0, trail: [],
  };
  state.phase = 'flight';
  state.phaseTime = 0;
  state.hitDone = false;
  return ['throw'];
}

/** The next stone that must be restacked (biggest remaining), or null. */
export function neededStone(state) {
  if (state.player.carrying !== null) return null;
  return state.stones.find((s) => s.state === 'loose') || null;
}

function topple(state, fromId, ballVx) {
  for (const s of state.stones) {
    if (s.id < fromId || s.state !== 'stacked') continue;
    const lift = s.id - fromId;
    s.state = 'falling';
    s.vx = ballVx * 0.34 + lift * 22 + (state.rng() - 0.35) * 110;
    s.vy = -(55 + state.rng() * 115 + lift * 16);
    s.va = (state.rng() - 0.5) * 7 + ballVx * 0.004;
  }
}

function resolveFailedThrow(state, events, reason) {
  state.attempts -= 1;
  if (state.attempts > 0) {
    state.phase = 'aim';
    state.phaseTime = 0;
    state.ball.active = false;
    state.stones = state.stones.map((s) => stackedStone(state, s.id));
    say(state, reason === 'weak'
      ? `Only ${state.knocked} fell — topple ${LAGORI.knockNeeded}+! ${state.attempts} throws left.`
      : `Missed! ${state.attempts} throws left.`, 2.4);
    events.push(reason === 'weak' ? 'weak' : 'miss');
  } else {
    events.push(reason === 'weak' ? 'weak' : 'miss');
    loseHeart(state, events, 'Out of throws!');
  }
}

function loseHeart(state, events, why) {
  state.hearts -= 1;
  state.shake = Math.max(state.shake, 0.45);
  if (state.hearts <= 0) {
    state.hearts = 0;
    state.over = true;
    state.won = state.cleared >= LAGORI.championRounds;
    state.phase = 'over';
    state.phaseTime = 0;
    say(state, state.won ? 'Lagori champion!' : 'Game over — the street wins this time.', 4);
    events.push('over');
  } else {
    state.phase = 'roundEnd';
    state.phaseTime = 0;
    state.pending = 'retry';
    say(state, `${why} ${state.hearts} ${state.hearts === 1 ? 'heart' : 'hearts'} left — try again!`, 2.6);
    events.push('round-fail');
  }
}

function winRound(state, events) {
  const bonus = Math.round(
    (500 + state.timeLeft * 15 + state.attempts * 100) * (1 + (state.round - 1) * 0.25),
  );
  state.score += bonus;
  state.cleared += 1;
  state.won = state.cleared >= LAGORI.championRounds;
  state.phase = 'roundEnd';
  state.phaseTime = 0;
  state.pending = 'next';
  state.fielderBall.active = false;
  let heartNote = '';
  if (state.cleared % 2 === 0 && state.hearts < LAGORI.hearts) {
    state.hearts += 1;
    heartNote = ' +1 heart!';
  }
  say(state, `LAGORI! Round ${state.round} cleared +${bonus}${heartNote}`, 2.8);
  spawnFx(state, state.stackX, LAGORI.groundY - 130, 46,
    ['#FFE500', '#FF8A3D', '#7DD3FC', '#7CFC9A', '#FF7AB6'], 230, 300, 5);
  events.push('round-win');
}

function stepStones(state, dt, events) {
  for (const s of state.stones) {
    if (s.state !== 'falling') continue;
    s.vy += LAGORI.gravity * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.va * dt;
    if (s.x < 246) { s.x = 246; s.vx = Math.abs(s.vx) * 0.5; }
    if (s.x > 648) { s.x = 648; s.vx = -Math.abs(s.vx) * 0.5; }
    const floor = LAGORI.groundY - s.h / 2;
    if (s.y >= floor) {
      s.y = floor;
      if (Math.abs(s.vy) > 105) {
        s.vy = -s.vy * 0.32;
        s.vx *= 0.62;
        s.va *= 0.45;
        spawnFx(state, s.x, LAGORI.groundY - 2, 5, ['#d8c49a', '#b89b6d'], 70, 260, 3);
        events.push('stone-bounce');
      } else {
        s.vy = 0;
        s.vx = 0;
        s.va = 0;
        s.angle = Math.round(s.angle / Math.PI) * Math.PI;
        s.state = 'loose';
      }
    }
  }
}

/** Spread settled stones so every one is reachable and tappable. */
function spreadLooseStones(state) {
  const loose = state.stones.filter((s) => s.state === 'loose')
    .sort((a, b) => a.x - b.x);
  for (let i = 1; i < loose.length; i++) {
    if (loose[i].x - loose[i - 1].x < 47) loose[i].x = loose[i - 1].x + 47;
  }
  const overflow = loose.length && loose[loose.length - 1].x > 646
    ? loose[loose.length - 1].x - 646 : 0;
  if (overflow > 0) for (const s of loose) s.x -= overflow;
  for (const s of loose) {
    s.x = clamp(s.x, 246, 646);
    // Slight depth rows so wide slabs overlap like scattered stones,
    // not a neat caterpillar.
    s.y = LAGORI.groundY - s.h / 2 + ((s.id % 3) - 1) * 8;
    s.angle = 0;
  }
}

function stepBall(state, ball, dt, wind, events, isFielder) {
  if (!ball.active) return;
  ball.vx += wind * dt;
  ball.vy += LAGORI.gravity * (isFielder ? 0.62 : 1) * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += ball.vx * dt * 0.05;
  ball.trail.push({ x: ball.x, y: ball.y });
  if (ball.trail.length > 14) ball.trail.shift();
  const floor = LAGORI.groundY - ball.r;
  if (ball.y >= floor && ball.vy > 0) {
    ball.y = floor;
    if (ball.vy > 130) {
      ball.vy = -ball.vy * 0.46;
      ball.vx *= 0.74;
      spawnFx(state, ball.x, LAGORI.groundY - 2, 4, ['#d8c49a', '#c9b183'], 60, 240, 3);
      events.push('bounce');
    } else {
      ball.vy = 0;
      ball.vx *= Math.max(0, 1 - dt * 3.2); // roll to a stop
    }
  }
}

function checkStackHit(state, events) {
  const ball = state.ball;
  if (!ball.active || state.hitDone) return;
  for (const s of state.stones) {
    if (s.state !== 'stacked') continue;
    // Circle vs axis-aligned slab (stacked stones are unrotated).
    const cx = clamp(ball.x, s.x - s.w / 2, s.x + s.w / 2);
    const cy = clamp(ball.y, s.y - s.h / 2, s.y + s.h / 2);
    if (Math.hypot(ball.x - cx, ball.y - cy) > ball.r) continue;
    state.hitDone = true;
    const impact = Math.hypot(ball.vx, ball.vy);
    const propagate = impact > 610 ? 2 : impact > 440 ? 1 : 0;
    const fromId = Math.max(0, s.id - propagate);
    state.knocked = LAGORI.stones - fromId;
    topple(state, fromId, ball.vx);
    ball.vx = -Math.abs(ball.vx) * 0.22;
    ball.vy = -Math.abs(ball.vy) * 0.3 - 70;
    state.shake = Math.max(state.shake, 0.55);
    spawnFx(state, s.x, s.y, 16, ['#FFE500', '#FF8A3D', '#ffffff'], 170, 300, 4);
    events.push('hit-stack');
    if (state.knocked >= LAGORI.knockNeeded) {
      // The whole street scrambles in — remaining stones come down too,
      // and now all seven must be restacked.
      for (const rest of state.stones) {
        if (rest.state !== 'stacked') continue;
        rest.state = 'falling';
        rest.vx = -(34 + state.rng() * 70);
        rest.vy = -(30 + state.rng() * 60);
        rest.va = (state.rng() - 0.5) * 5;
      }
      state.score += state.knocked * 25 * state.round;
      state.phase = 'scatter';
      state.phaseTime = 0;
      say(state, `${state.knocked} stones down! Restack all 7, biggest first!`, 2.6);
      events.push('scatter');
    } else {
      state.phase = 'weak';
      state.phaseTime = 0;
    }
    return;
  }
}

function pickup(state, events) {
  const need = neededStone(state);
  if (!need) return false;
  if (Math.abs(state.player.x - need.x) > 84) return false;
  need.state = 'carried';
  state.player.carrying = need.id;
  state.player.targetX = null;
  state.player.intent = null;
  say(state, state.placed === 6 ? 'Last stone — get it home!' : 'Got it! Carry it to the chalk circle!', 1.4);
  events.push('pickup');
  return true;
}

function place(state, events) {
  const p = state.player;
  if (p.carrying === null) return false;
  if (Math.abs(p.x - state.stackX) > 86) return false;
  const s = state.stones[p.carrying];
  const slot = stackedStone(state, s.id);
  s.x = slot.x;
  s.y = slot.y;
  s.angle = 0;
  s.vx = 0; s.vy = 0; s.va = 0;
  s.state = 'placed';
  p.carrying = null;
  p.targetX = null;
  p.intent = null;
  state.placed += 1;
  state.score += 40 * state.round;
  spawnFx(state, s.x, s.y - 8, 10, ['#7CFC9A', '#FFE500', '#ffffff'], 110, 260, 3.5);
  events.push('place');
  if (state.placed >= LAGORI.stones) winRound(state, events);
  else say(state, `${state.placed}/7 stacked!`, 1.1);
  return true;
}

/** Tap/click during rebuild: stone = fetch it, circle = place, else run there. */
export function tapAt(state, x, y) {
  const events = [];
  if (state.phase !== 'rebuild' || state.over) return events;
  const p = state.player;
  if (p.stun > 0) return events;
  if (p.carrying !== null && Math.abs(x - state.stackX) < 100 && y > 170) {
    if (!place(state, events)) {
      p.targetX = state.stackX - 14;
      p.intent = 'place';
    }
    return events;
  }
  let nearest = null;
  let bestDist = 56;
  for (const s of state.stones) {
    if (s.state !== 'loose') continue;
    const d = Math.hypot(s.x - x, (s.y - 6) - y);
    if (d < bestDist) { bestDist = d; nearest = s; }
  }
  if (nearest) {
    const need = neededStone(state);
    if (p.carrying !== null) {
      say(state, 'Hands full — stack this one first!', 1.4);
      events.push('wrong-stone');
    } else if (need && nearest.id === need.id) {
      if (!pickup(state, events)) {
        p.targetX = nearest.x;
        p.intent = 'pickup';
      }
    } else {
      say(state, 'Biggest first — grab the glowing stone!', 1.6);
      state.shake = Math.max(state.shake, 0.18);
      events.push('wrong-stone');
    }
    return events;
  }
  p.targetX = clamp(x, 64, 656);
  p.intent = null;
  return events;
}

/** Space / action button: throw, or pick up / place, context permitting. */
export function pressAction(state) {
  const events = [];
  if (state.over) return events;
  if (state.phase === 'aim') return throwBall(state);
  if (state.phase !== 'rebuild' || state.player.stun > 0) return events;
  const p = state.player;
  if (p.carrying !== null) {
    if (!place(state, events)) {
      p.targetX = state.stackX - 14;
      p.intent = 'place';
    }
  } else {
    const need = neededStone(state);
    if (need && !pickup(state, events)) {
      p.targetX = need.x;
      p.intent = 'pickup';
    }
  }
  return events;
}

export function jumpPlayer(state) {
  const p = state.player;
  if (state.phase !== 'rebuild' || !p.grounded || p.stun > 0) return [];
  p.vy = -430;
  p.grounded = false;
  return ['jump'];
}

export function duckPlayer(state) {
  if (state.phase !== 'rebuild') return;
  state.player.duckTimer = 0.5;
}

function fielderThrow(state, events) {
  const p = state.player;
  const fromX = state.fielder.x - 24;
  const fromY = LAGORI.groundY - 82;
  const speed = state.cfg.fielderSpeed;
  const dist = Math.max(60, fromX - p.x);
  const T = dist / speed;
  // Lead the runner a little more each round; error shrinks as rounds climb.
  const lead = clamp(0.35 + state.round * 0.07, 0.35, 0.85);
  const moveDir = p.moving ? p.dir : 0;
  const err = (state.rng() * 2 - 1) * state.cfg.aimError;
  const targetX = p.x + moveDir * 265 * T * lead + err;
  const targetY = p.y - 54; // torso height: duck or jump to slip it
  state.fielderBall = {
    x: fromX, y: fromY,
    vx: (targetX - fromX) / T,
    vy: (targetY - fromY - 0.5 * LAGORI.gravity * 0.62 * T * T) / T,
    r: LAGORI.ballR, active: true, spin: 0, trail: [],
  };
  state.fielder.mode = 'recover';
  state.fielder.timer = state.cfg.fielderInterval;
  events.push('fielder-throw');
}

function stepRebuild(state, dt, input, events) {
  const p = state.player;
  state.timeLeft -= dt;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    loseHeart(state, events, "Time's up!");
    return;
  }

  // --- player movement ---
  p.stun = Math.max(0, p.stun - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.duckTimer = Math.max(0, p.duckTimer - dt);
  p.duck = Boolean(input.duck) || p.duckTimer > 0;
  let vx = 0;
  if (p.stun <= 0) {
    if (input.left || input.right) {
      vx = (input.right ? 265 : 0) - (input.left ? 265 : 0);
      p.targetX = null;
      p.intent = null;
    } else if (p.targetX !== null) {
      const dx = p.targetX - p.x;
      if (Math.abs(dx) < 7) {
        const intent = p.intent;
        p.targetX = null;
        p.intent = null;
        if (intent === 'pickup') pickup(state, events);
        else if (intent === 'place') place(state, events);
      } else {
        vx = Math.sign(dx) * 265;
      }
    }
  }
  p.moving = vx !== 0;
  if (vx !== 0) {
    p.dir = Math.sign(vx);
    p.x = clamp(p.x + vx * dt, 56, 664);
    p.runPhase += dt * 11;
  }
  if (!p.grounded) {
    p.vy += LAGORI.gravity * dt;
    p.y += p.vy * dt;
    if (p.y >= LAGORI.groundY) {
      p.y = LAGORI.groundY;
      p.vy = 0;
      p.grounded = true;
      spawnFx(state, p.x, LAGORI.groundY - 2, 4, ['#d8c49a'], 55, 220, 3);
    }
  }
  if (p.carrying !== null) {
    const s = state.stones[p.carrying];
    s.x = p.x;
    s.y = p.y - (p.duck ? 92 : 122);
    s.angle = Math.sin(state.time * 6) * 0.05;
  }

  // --- fielder AI ---
  const f = state.fielder;
  f.timer -= dt;
  if (f.mode === 'idle' && f.timer <= 0 && !state.fielderBall.active) {
    f.mode = 'windup';
    f.timer = 0.55;
    events.push('fielder-windup');
  } else if (f.mode === 'windup' && f.timer <= 0) {
    fielderThrow(state, events);
  } else if (f.mode === 'recover' && f.timer <= 0) {
    f.mode = 'idle';
    f.timer = 0.25 + state.rng() * 0.4;
  }
  stepBall(state, state.fielderBall, dt, 0, events, true);
  const fb = state.fielderBall;
  if (fb.active) {
    const height = p.duck ? 60 : 100;
    const hit = p.invuln <= 0
      && Math.abs(fb.x - p.x) < 25
      && fb.y > p.y - height
      && fb.y < p.y - 6;
    if (hit) {
      fb.vx = Math.abs(fb.vx) * 0.35;
      fb.vy = -240;
      p.stun = 0.9;
      p.invuln = 1.7;
      p.targetX = null;
      p.intent = null;
      state.shake = Math.max(state.shake, 0.6);
      spawnFx(state, p.x, p.y - 60, 14, ['#FF5A5A', '#FFE500', '#ffffff'], 150, 300, 4);
      events.push('player-hit');
      if (p.carrying !== null) {
        const s = state.stones[p.carrying];
        s.state = 'falling';
        s.x = clamp(p.x + 34, 252, 646);
        s.y = LAGORI.groundY - 40;
        s.vx = 40;
        s.vy = 0;
        s.va = 2.4;
        p.carrying = null;
      }
      state.hearts -= 1;
      if (state.hearts <= 0) {
        state.hearts = 0;
        state.over = true;
        state.won = state.cleared >= LAGORI.championRounds;
        state.phase = 'over';
        state.phaseTime = 0;
        say(state, state.won ? 'Lagori champion!' : 'Tagged out — game over!', 4);
        events.push('over');
      } else {
        say(state, `Tagged! ${state.hearts} ${state.hearts === 1 ? 'heart' : 'hearts'} left — keep stacking!`, 2);
      }
    } else if (fb.x < -30 || fb.x > LAGORI.width + 30
      || (fb.y >= LAGORI.groundY - fb.r && Math.abs(fb.vx) < 26 && fb.vy === 0)) {
      fb.active = false;
      if (f.mode === 'recover') f.timer = Math.min(f.timer, 0.5);
    }
  }
  stepStones(state, dt, events); // a dropped carried stone settles
}

function stepOnce(state, dt, input, events) {
  state.time += dt;
  state.phaseTime += dt;
  state.messageTime = Math.max(0, state.messageTime - dt);
  state.shake = Math.max(0, state.shake - dt * 1.6);
  for (let i = state.fx.length - 1; i >= 0; i--) {
    const p = state.fx[i];
    p.life += dt;
    if (p.life >= p.maxLife) { state.fx.splice(i, 1); continue; }
    p.vy += p.grav * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  if (state.over) return;

  if (state.phase === 'flight' || state.phase === 'weak' || state.phase === 'scatter') {
    stepBall(state, state.ball, dt, state.wind, events, false);
    stepStones(state, dt, events);
  }
  if (state.phase === 'flight') {
    checkStackHit(state, events);
    const b = state.ball;
    const settled = b.y >= LAGORI.groundY - b.r - 1 && Math.abs(b.vx) < 30 && b.vy === 0;
    if (state.phase === 'flight'
      && (settled || b.x > LAGORI.width + 40 || b.x < -40 || state.phaseTime > 4.5)) {
      resolveFailedThrow(state, events, 'miss');
    }
  } else if (state.phase === 'weak') {
    if (state.phaseTime > 1.15) resolveFailedThrow(state, events, 'weak');
  } else if (state.phase === 'scatter') {
    const allLoose = state.stones.every((s) => s.state === 'loose');
    if (allLoose || state.phaseTime > 2.3) {
      for (const s of state.stones) {
        if (s.state === 'falling') { s.state = 'loose'; s.vx = 0; s.vy = 0; }
      }
      spreadLooseStones(state);
      state.ball.active = false;
      state.phase = 'rebuild';
      state.phaseTime = 0;
      state.timeLeft = state.cfg.time;
      state.player.x = 238;
      state.player.dir = 1;
      state.fielder.mode = 'idle';
      state.fielder.timer = 1.7;
      say(state, 'Restack all 7 — watch the fielder!', 2.2);
      events.push('rebuild');
    }
  } else if (state.phase === 'rebuild') {
    stepRebuild(state, dt, input, events);
  } else if (state.phase === 'roundEnd') {
    stepStones(state, dt, events);
    if (state.phaseTime > 2.3) {
      const pending = state.pending;
      if (pending === 'next') state.round += 1;
      resetRound(state);
      say(state, pending === 'next'
        ? `Round ${state.round} — farther stack, sharper fielder!`
        : `Round ${state.round} again — you have got this!`, 2.4);
      events.push('round-start');
    }
  }
}

/**
 * Advance the game. input: {left, right, duck} held-state booleans.
 * Returns event strings for sound / sync hooks.
 */
export function stepLagori(state, dt, input = {}) {
  const events = [];
  if (!state || dt <= 0) return events;
  const chunks = Math.max(1, Math.ceil(dt / (1 / 60)));
  const sub = dt / chunks;
  for (let i = 0; i < chunks; i++) stepOnce(state, sub, input, events);
  return events;
}

export function lagoriShareText(state) {
  return `Seven Stones Lagori on CoGether — ${state.cleared} round${state.cleared === 1 ? '' : 's'} cleared, score ${state.score.toLocaleString()}${state.won ? ' — Lagori champion!' : ''} Knock the stack, restack all 7, dodge the fielder!`;
}
