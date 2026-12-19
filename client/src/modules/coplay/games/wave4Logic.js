/**
 * Pure game logic for CoPlay's Sprint 4 original built-in games.
 * No DOM, no React, no Three.js — unit-tested in
 * test/coplay_wave4_games.test.js and reused by the components.
 * All names, art direction and content are original CoGether creations;
 * mechanics are generic genre conventions. Hourly seeds (passed in by
 * components) mean room partners face the identical course / encounters /
 * words / orb spawns, so duels are decided by skill.
 */
import { mulberry32 } from './gameLogic.js';
import { hourlySeed } from './wave3Logic.js';

export { mulberry32, hourlySeed };

/* ------------------------------------------------------------------ */
/* Metro Rush — flagship 3-lane endless runner (rendered in Three.js)  */
/* Obstacles: 'barrier' jump it, 'gantry' slide under, 'train' dodge   */
/* it (or ride its roof via a 'ramp'), coins on lines / arcs / roofs.  */
/* ------------------------------------------------------------------ */

export const METRO = {
  lanes: 3,
  laneWidth: 2.2,
  startSpeed: 13,        // world units / second
  maxSpeed: 32,
  accel: 0.32,           // speed gained per second
  jumpVelocity: 10,
  rampVelocity: 13,
  gravity: 24,
  slideTime: 0.65,
  laneChangeTime: 0.15,
  hearts: 3,
  coinPoints: 25,
  trainHeight: 2.2,
  viewAhead: 95,         // spawn horizon (world units)
};

export function createMetroState(seed = 1) {
  const state = {
    rng: mulberry32(seed),
    seed,
    lane: 1,             // target lane 0..2
    lanePos: 1,          // animated lane position (float)
    y: 0,                // height above track
    vy: 0,
    grounded: true,
    onRoof: false,
    sliding: 0,          // seconds of slide remaining
    speed: METRO.startSpeed,
    distance: 0,
    coins: 0,
    hearts: METRO.hearts,
    invulnerable: 0,
    obstacles: [],       // {lane, z, type, length, passed, hit}
    pickups: [],         // {lane, z, y, taken}
    nextSpawnZ: 46,
    over: false,
    crashed: 0,
  };
  metroSpawnAhead(state);
  return state;
}

function metroCoinLine(state, lane, z, count, y) {
  for (let i = 0; i < count; i++) {
    state.pickups.push({ lane, z: z + i * 2.2, y, taken: false });
  }
}

/**
 * Spawn one pattern at nextSpawnZ and advance the cursor. Every pattern
 * leaves at least one survivable line: trains block one lane, double
 * barriers leave a free lane, gantries can always be slid under.
 */
function metroSpawnPattern(state) {
  const rng = state.rng;
  const z = state.nextSpawnZ;
  const roll = rng();
  let span = 0;
  if (roll < 0.30) {
    // Train on one lane, sometimes with a ramp + roof coins.
    const lane = (rng() * 3) | 0;
    const length = 16 + rng() * 12;
    const withRamp = rng() < 0.55;
    if (withRamp) {
      state.obstacles.push({ lane, z: z - 7, type: 'ramp', length: 3, passed: false, hit: false });
      metroCoinLine(state, lane, z + 3, 5, METRO.trainHeight + 0.9);
    } else if (rng() < 0.6) {
      metroCoinLine(state, (lane + 1 + ((rng() * 2) | 0)) % 3, z + 2, 6, 0.9);
    }
    state.obstacles.push({ lane, z, type: 'train', length, passed: false, hit: false });
    span = length;
  } else if (roll < 0.55) {
    // Barrier(s): one or two lanes, always a free lane.
    const free = (rng() * 3) | 0;
    const double = rng() < 0.5;
    for (let lane = 0; lane < 3; lane++) {
      if (lane === free) continue;
      if (!double && lane !== (free + 1) % 3) continue;
      state.obstacles.push({ lane, z, type: 'barrier', length: 0.6, passed: false, hit: false });
    }
    if (rng() < 0.5) metroCoinLine(state, free, z - 4, 5, 0.9);
  } else if (roll < 0.75) {
    // Gantry row: slide under (one or two lanes blocked overhead).
    const free = (rng() * 3) | 0;
    for (let lane = 0; lane < 3; lane++) {
      if (lane === free && rng() < 0.7) continue;
      state.obstacles.push({ lane, z, type: 'gantry', length: 0.6, passed: false, hit: false });
    }
  } else {
    // Coin arc over a lone barrier — jump through the coins.
    const lane = (rng() * 3) | 0;
    state.obstacles.push({ lane, z, type: 'barrier', length: 0.6, passed: false, hit: false });
    const heights = [0.9, 1.5, 1.9, 1.5, 0.9];
    heights.forEach((y, i) => {
      state.pickups.push({ lane, z: z - 4.4 + i * 2.2, y, taken: false });
    });
  }
  // Gap grows with speed so reaction time stays fair.
  const gap = 15 + rng() * 9 + state.speed * 0.35;
  state.nextSpawnZ = z + span + gap;
}

function metroSpawnAhead(state) {
  while (state.nextSpawnZ < state.distance + METRO.viewAhead) {
    metroSpawnPattern(state);
  }
}

export function metroScore(state) {
  return Math.floor(state.distance * 2) + state.coins * METRO.coinPoints;
}

/** Player input. action: 'left' | 'right' | 'jump' | 'slide'. */
export function metroInput(state, action) {
  if (state.over) return;
  if (action === 'left') state.lane = Math.max(0, state.lane - 1);
  else if (action === 'right') state.lane = Math.min(2, state.lane + 1);
  else if (action === 'jump') {
    if (state.grounded) {
      state.vy = METRO.jumpVelocity;
      state.grounded = false;
      state.sliding = 0;
    }
  } else if (action === 'slide') {
    if (!state.grounded) state.vy = Math.min(state.vy, -16); // slam down
    state.sliding = METRO.slideTime;
  }
}

function metroCrash(state, obstacle, events) {
  obstacle.hit = true;
  if (state.invulnerable > 0) return;
  state.hearts -= 1;
  state.crashed += 1;
  state.invulnerable = 1.4;
  state.speed = Math.max(METRO.startSpeed, state.speed * 0.62);
  events.push('crash');
  if (state.hearts <= 0) {
    state.over = true;
    events.push('over');
  }
}

/**
 * Advance by dt seconds. Returns events:
 * 'coin' | 'crash' | 'ramp' | 'land' | 'over'.
 */
export function stepMetro(state, dt) {
  const events = [];
  if (state.over || dt <= 0) return events;
  dt = Math.min(dt, 0.05);
  state.speed = Math.min(METRO.maxSpeed, state.speed + METRO.accel * dt);
  state.distance += state.speed * dt;
  state.invulnerable = Math.max(0, state.invulnerable - dt);
  state.sliding = Math.max(0, state.sliding - dt);

  // Lane animation toward the target lane.
  const laneDelta = state.lane - state.lanePos;
  const laneStep = dt / METRO.laneChangeTime;
  state.lanePos += Math.max(-laneStep, Math.min(laneStep, laneDelta));

  // Roof support: a train under the player whose roof we are level with.
  const nearLane = Math.round(state.lanePos);
  let groundY = 0;
  for (const o of state.obstacles) {
    if (o.type !== 'train' || o.lane !== nearLane) continue;
    if (state.distance >= o.z && state.distance <= o.z + o.length
      && state.y >= METRO.trainHeight - 0.25) {
      groundY = METRO.trainHeight;
    }
  }
  state.onRoof = groundY > 0 && state.grounded;

  // Vertical physics.
  if (!state.grounded || state.y > groundY) {
    state.grounded = false;
    state.vy -= METRO.gravity * dt;
    state.y += state.vy * dt;
    if (state.y <= groundY) {
      state.y = groundY;
      state.vy = 0;
      state.grounded = true;
      events.push('land');
    }
  } else {
    state.y = groundY;
  }

  // Obstacle interactions at the player's z.
  for (const o of state.obstacles) {
    if (o.passed) continue;
    const dz = o.z - state.distance;
    if (o.type === 'train') {
      if (state.distance > o.z + o.length) { o.passed = true; continue; }
      if (o.lane === nearLane && Math.abs(state.lanePos - o.lane) < 0.55
        && state.distance >= o.z - 0.4 && state.distance <= o.z + o.length
        && state.y < METRO.trainHeight - 0.25 && !o.hit) {
        metroCrash(state, o, events);
        // Shove the player to a neighbouring lane so the run can continue.
        state.lane = o.lane === 1 ? (state.lanePos < 1 ? 0 : 2) : 1;
      }
      continue;
    }
    if (dz < -1.2) { o.passed = true; continue; }
    if (Math.abs(dz) > 0.45 || o.lane !== nearLane
      || Math.abs(state.lanePos - o.lane) >= 0.55) continue;
    if (o.type === 'ramp') {
      o.passed = true;
      if (state.grounded && state.y < 0.3) {
        state.vy = METRO.rampVelocity;
        state.grounded = false;
        state.sliding = 0;
        events.push('ramp');
      }
    } else if (o.type === 'barrier') {
      o.passed = true;
      if (state.y < 0.85) metroCrash(state, o, events);
    } else if (o.type === 'gantry') {
      o.passed = true;
      if (state.sliding <= 0 && state.y < METRO.trainHeight) {
        metroCrash(state, o, events);
      }
    }
    if (state.over) break;
  }

  // Coins.
  for (const p of state.pickups) {
    if (p.taken) continue;
    if (Math.abs(p.z - state.distance) < 0.7 && p.lane === nearLane
      && Math.abs(state.lanePos - p.lane) < 0.6
      && Math.abs((state.y + 0.9) - p.y) < 1.05) {
      p.taken = true;
      state.coins += 1;
      events.push('coin');
    }
  }

  // Recycle behind, spawn ahead — identical course for the room.
  const cutoff = state.distance - 14;
  state.obstacles = state.obstacles.filter((o) => o.z + (o.length || 0) > cutoff);
  state.pickups = state.pickups.filter((p) => !p.taken && p.z > cutoff);
  metroSpawnAhead(state);
  return events;
}

/* ------------------------------------------------------------------ */
/* Ember Vale — RPG-lite: five seeded encounters, one Ashen Warden     */
/* ------------------------------------------------------------------ */

export const EMBER = {
  stages: 5,
  playerHp: 64,
  startEnergy: 30,
  maxEnergy: 100,
  potions: 3,
  potionHeal: 24,
  heavyCost: 40,
  winScore: 1500,
};

const EMBER_FOES = [
  { name: 'Cinder Imp', glyph: 'imp', hp: 22, atk: [4, 7] },
  { name: 'Thornback Boar', glyph: 'boar', hp: 30, atk: [4, 8] },
  { name: 'Mist Wraith', glyph: 'wraith', hp: 26, atk: [5, 9] },
  { name: 'Ember Golem', glyph: 'golem', hp: 38, atk: [5, 8] },
  { name: 'Night Herald', glyph: 'herald', hp: 28, atk: [6, 10] },
  { name: 'Rust Hound', glyph: 'hound', hp: 24, atk: [5, 8] },
  { name: 'Vale Serpent', glyph: 'serpent', hp: 32, atk: [5, 9] },
  { name: 'Ash Acolyte', glyph: 'acolyte', hp: 26, atk: [6, 9] },
];
export const EMBER_BOSS = { name: 'The Ashen Warden', glyph: 'warden', hp: 80, atk: [7, 12] };

export function createEmberState(seed = 1) {
  const rng = mulberry32(seed);
  // Seeded shuffle of the roster; the Warden always waits at stage 5.
  const roster = [...EMBER_FOES];
  for (let i = roster.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    [roster[i], roster[j]] = [roster[j], roster[i]];
  }
  const foes = roster.slice(0, EMBER.stages - 1).map((f, i) => ({
    ...f,
    maxHp: f.hp + i * 6,
    hp: f.hp + i * 6,
    atk: [f.atk[0] + 2 + ((i / 2) | 0), f.atk[1] + 2 + ((i / 2) | 0)],
  }));
  foes.push({ ...EMBER_BOSS, maxHp: EMBER_BOSS.hp });
  return {
    rng,
    foes,
    stage: 0,
    hp: EMBER.playerHp,
    maxHp: EMBER.playerHp,
    energy: EMBER.startEnergy,
    potions: EMBER.potions,
    guarding: false,
    score: 0,
    turns: 0,
    over: false,
    won: false,
    log: [`${foes[0].name} blocks the vale path.`],
  };
}

export function emberFoe(state) {
  return state.foes[Math.min(state.stage, EMBER.stages - 1)];
}

function emberRoll(state, lo, hi) {
  return lo + ((state.rng() * (hi - lo + 1)) | 0);
}

/**
 * Take a turn. action: 'strike' | 'heavy' | 'guard' | 'potion'.
 * Returns events: 'hit' | 'heavy' | 'guard' | 'potion' | 'hurt' |
 * 'stage' (foe defeated, next) | 'won' | 'lost'. Invalid actions
 * (heavy without energy, potion with none left) return [] untouched.
 */
export function emberAct(state, action) {
  if (state.over) return [];
  const foe = emberFoe(state);
  const events = [];
  state.guarding = false;

  if (action === 'strike') {
    const dmg = emberRoll(state, 8, 13);
    foe.hp -= dmg;
    state.energy = Math.min(EMBER.maxEnergy, state.energy + 14);
    state.log = [`You strike ${foe.name} for ${dmg}.`];
    events.push('hit');
  } else if (action === 'heavy') {
    if (state.energy < EMBER.heavyCost) return [];
    state.energy -= EMBER.heavyCost;
    const dmg = emberRoll(state, 17, 25);
    foe.hp -= dmg;
    state.log = [`Emberfall! ${foe.name} takes ${dmg}.`];
    events.push('heavy');
  } else if (action === 'guard') {
    state.guarding = true;
    state.energy = Math.min(EMBER.maxEnergy, state.energy + 22);
    state.log = ['You raise your guard and gather ember.'];
    events.push('guard');
  } else if (action === 'potion') {
    if (state.potions <= 0) return [];
    state.potions -= 1;
    const healed = Math.min(EMBER.potionHeal, state.maxHp - state.hp);
    state.hp += healed;
    state.log = [`You drink a vale tonic (+${healed} HP).`];
    events.push('potion');
  } else {
    return [];
  }
  state.turns += 1;

  if (foe.hp <= 0) {
    foe.hp = 0;
    const stageScore = 200 + state.stage * 60;
    state.score += stageScore;
    if (state.stage >= EMBER.stages - 1) {
      state.over = true;
      state.won = true;
      state.score += state.hp * 5 + state.potions * 40;
      state.log.push('The Ashen Warden crumbles. Ember Vale breathes again.');
      events.push('won');
    } else {
      state.stage += 1;
      state.hp = Math.min(state.maxHp, state.hp + 9);
      state.energy = Math.min(EMBER.maxEnergy, state.energy + 20);
      state.log.push(`${foe.name} falls (+${stageScore}). `
        + `${emberFoe(state).name} approaches…`);
      events.push('stage');
    }
    return events;
  }

  // Foe answers.
  let dmg = emberRoll(state, foe.atk[0], foe.atk[1]);
  if (state.guarding) dmg = Math.max(1, Math.floor(dmg / 2));
  state.hp -= dmg;
  state.log.push(`${foe.name} hits you for ${dmg}${state.guarding ? ' (guarded)' : ''}.`);
  events.push('hurt');
  if (state.hp <= 0) {
    state.hp = 0;
    state.over = true;
    state.log.push('The vale goes dark… this time.');
    events.push('lost');
  }
  return events;
}

/* ------------------------------------------------------------------ */
/* Harbour Stack — timing: drop swinging crates, build the tower       */
/* ------------------------------------------------------------------ */

export const STACK = {
  width: 100,          // playfield units
  baseWidth: 46,
  target: 15,          // crates to win
  perfectWindow: 1.6,  // |offset| within this snaps flush
  perfectBonus: 50,
  cratePoints: 100,
};

export function createStackState(seed = 1) {
  const state = {
    rng: mulberry32(seed),
    stack: [{ x: (STACK.width - STACK.baseWidth) / 2, w: STACK.baseWidth }],
    current: null,     // {x, w, dir, speed}
    placed: 0,
    perfects: 0,
    score: 0,
    over: false,
    won: false,
    lastDrop: null,    // {x, w, perfect, trimmed} for render flash
  };
  stackNext(state);
  return state;
}

function stackNext(state) {
  const top = state.stack[state.stack.length - 1];
  const fromLeft = state.rng() < 0.5;
  state.current = {
    x: fromLeft ? 0 : STACK.width - top.w,
    w: top.w,
    dir: fromLeft ? 1 : -1,
    speed: 26 + state.placed * 2.4,   // units / second, ramps up
  };
}

/** Swing the crane crate. Ping-pongs inside the playfield. */
export function stepStack(state, dt) {
  if (state.over || !state.current || dt <= 0) return;
  dt = Math.min(dt, 0.05);
  const c = state.current;
  c.x += c.dir * c.speed * dt;
  if (c.x <= 0) { c.x = 0; c.dir = 1; }
  if (c.x >= STACK.width - c.w) { c.x = STACK.width - c.w; c.dir = -1; }
}

/**
 * Drop the crate. Overhang is trimmed away; a clean miss ends the run.
 * Returns events: 'placed' | 'perfect' | 'miss' | 'won' | 'over'.
 */
export function dropStack(state) {
  if (state.over || !state.current) return [];
  const top = state.stack[state.stack.length - 1];
  const c = state.current;
  const offset = c.x - top.x;

  if (Math.abs(offset) <= STACK.perfectWindow) {
    const w = Math.min(STACK.baseWidth, top.w + 2); // perfect regrows a touch
    const x = Math.max(0, Math.min(STACK.width - w, top.x - (w - top.w) / 2));
    state.stack.push({ x, w });
    state.placed += 1;
    state.perfects += 1;
    state.score += STACK.cratePoints + STACK.perfectBonus;
    state.lastDrop = { x, w, perfect: true, trimmed: 0 };
    if (state.placed >= STACK.target) {
      state.over = true;
      state.won = true;
      state.score += 500;
      state.current = null;
      return ['perfect', 'won'];
    }
    stackNext(state);
    return ['perfect'];
  }

  const overlapLeft = Math.max(c.x, top.x);
  const overlapRight = Math.min(c.x + c.w, top.x + top.w);
  const overlap = overlapRight - overlapLeft;
  if (overlap <= 0) {
    state.over = true;
    state.lastDrop = { x: c.x, w: c.w, perfect: false, trimmed: c.w };
    state.current = null;
    return ['miss', 'over'];
  }
  state.stack.push({ x: overlapLeft, w: overlap });
  state.placed += 1;
  state.score += STACK.cratePoints + Math.round(overlap);
  state.lastDrop = { x: overlapLeft, w: overlap, perfect: false, trimmed: c.w - overlap };
  if (state.placed >= STACK.target) {
    state.over = true;
    state.won = true;
    state.score += 500;
    state.current = null;
    return ['placed', 'won'];
  }
  stackNext(state);
  return ['placed'];
}

/* ------------------------------------------------------------------ */
/* Letter Lantern — anagram rounds under glowing lanterns              */
/* ------------------------------------------------------------------ */

export const LETTER = { rounds: 8, maxWrong: 3, winSolved: 6 };

export const LETTER_WORDS = [
  ['COMPASS', 'It always points you home'],
  ['MONSOON', 'Season of generous rain'],
  ['FESTIVAL', 'Lights, music and crowds'],
  ['JOURNEY', 'The long way there'],
  ['BICYCLE', 'Two wheels, your own power'],
  ['RAINBOW', 'Colour after the rain'],
  ['HARVEST', 'Bringing the crop home'],
  ['VILLAGE', 'Smaller than a town'],
  ['DIAMOND', 'The hardest sparkle'],
  ['LANTERN', 'A carried pocket of light'],
  ['HARBOR', 'Where boats rest safely'],
  ['MELODY', 'A tune you can hum'],
  ['PUZZLE', 'Pieces waiting for order'],
  ['VOYAGER', 'One who travels far'],
  ['CASCADE', 'Water tumbling down'],
  ['BREEZE', 'A gentle moving air'],
  ['ORCHARD', 'Rows of fruit trees'],
  ['SUMMIT', 'The very top of the climb'],
  ['TIDEWAY', 'The path the sea takes'],
  ['EMBER', 'The last glow of a fire'],
  ['WILLOW', 'A tree that weeps green'],
  ['MARBLE', 'Stone with rivers inside'],
  ['SAPPHIRE', 'A deep blue gem'],
  ['TWILIGHT', 'Between day and night'],
];

function scrambleWord(rng, word) {
  const letters = word.split('');
  for (let attempt = 0; attempt < 24; attempt++) {
    const shuffled = [...letters];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (shuffled.join('') !== word) return shuffled;
  }
  return [...letters.slice(1), letters[0]];
}

export function createLetterState(seed = 1) {
  const rng = mulberry32(seed);
  const bank = [...LETTER_WORDS];
  for (let i = bank.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    [bank[i], bank[j]] = [bank[j], bank[i]];
  }
  const rounds = bank.slice(0, LETTER.rounds).map(([word, clue]) => ({
    word, clue, tiles: scrambleWord(rng, word),
  }));
  return {
    rounds,
    round: 0,
    entry: [],         // tile indices in tap order
    wrong: 0,          // wrong submits this round
    solved: 0,
    streak: 0,
    bestStreak: 0,
    score: 0,
    over: false,
    won: false,
    revealed: false,   // answer shown after maxWrong / skip
  };
}

export function letterRound(state) {
  return state.rounds[Math.min(state.round, LETTER.rounds - 1)];
}

export function letterEntryWord(state) {
  const { tiles } = letterRound(state);
  return state.entry.map((i) => tiles[i]).join('');
}

/** Tap a tile. Returns true if accepted. */
export function letterPick(state, tileIndex) {
  if (state.over || state.revealed) return false;
  const { tiles } = letterRound(state);
  if (!Number.isInteger(tileIndex) || tileIndex < 0 || tileIndex >= tiles.length) return false;
  if (state.entry.includes(tileIndex)) return false;
  state.entry.push(tileIndex);
  return true;
}

export function letterUndo(state) {
  if (state.over || state.revealed || !state.entry.length) return false;
  state.entry.pop();
  return true;
}

function letterAdvance(state, events) {
  if (state.round >= LETTER.rounds - 1) {
    state.over = true;
    state.won = state.solved >= LETTER.winSolved;
    events.push(state.won ? 'won' : 'over');
    return events;
  }
  state.round += 1;
  state.entry = [];
  state.wrong = 0;
  state.revealed = false;
  events.push('round');
  return events;
}

/**
 * Submit the entry. Events: 'correct' | 'wrong' | 'revealed' |
 * 'round' | 'won' | 'over'. Incomplete entries return [].
 */
export function letterSubmit(state) {
  if (state.over) return [];
  if (state.revealed) return letterAdvance(state, []);
  const { word } = letterRound(state);
  if (state.entry.length !== word.length) return [];
  if (letterEntryWord(state) === word) {
    state.solved += 1;
    state.streak += 1;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.score += 100 + word.length * 20 + (state.streak - 1) * 25
      - state.wrong * 15;
    return letterAdvance(state, ['correct']);
  }
  state.wrong += 1;
  state.streak = 0;
  state.entry = [];
  if (state.wrong >= LETTER.maxWrong) {
    state.revealed = true;
    return ['wrong', 'revealed'];
  }
  return ['wrong'];
}

/** Give up this round: answer revealed, no points. */
export function letterSkip(state) {
  if (state.over || state.revealed) return [];
  state.streak = 0;
  state.revealed = true;
  return ['revealed'];
}

/* ------------------------------------------------------------------ */
/* Serpent Trail — grid serpent chasing ember orbs                     */
/* ------------------------------------------------------------------ */

export const SERPENT = {
  size: 16,
  startLength: 3,
  winLength: 20,
  orbPoints: 50,
  goldenEvery: 5,
  goldenPoints: 150,
};

const SERPENT_DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

function serpentSpawnOrb(state) {
  const occupied = new Set(state.snake.map((s) => s.y * SERPENT.size + s.x));
  const free = [];
  for (let i = 0; i < SERPENT.size * SERPENT.size; i++) {
    if (!occupied.has(i)) free.push(i);
  }
  if (!free.length) { state.orb = null; return; }
  const cell = free[(state.rng() * free.length) | 0];
  state.orb = {
    x: cell % SERPENT.size,
    y: Math.floor(cell / SERPENT.size),
    golden: (state.orbsEaten + 1) % SERPENT.goldenEvery === 0,
  };
}

export function createSerpentState(seed = 1) {
  const mid = Math.floor(SERPENT.size / 2);
  const state = {
    rng: mulberry32(seed),
    snake: Array.from({ length: SERPENT.startLength }, (_, i) => ({ x: mid - i, y: mid })),
    dir: 'right',
    queuedDir: null,
    orb: null,
    orbsEaten: 0,
    score: 0,
    ticks: 0,
    over: false,
    won: false,
  };
  serpentSpawnOrb(state);
  return state;
}

/** Queue a turn. Reversing into your own neck is ignored. */
export function serpentTurn(state, dir) {
  if (state.over || !SERPENT_DIRS[dir]) return false;
  const current = SERPENT_DIRS[state.queuedDir || state.dir];
  const next = SERPENT_DIRS[dir];
  if (next.x === -current.x && next.y === -current.y) return false;
  state.queuedDir = dir;
  return true;
}

/**
 * One grid tick. Events: 'move' | 'eat' | 'golden' | 'crash' | 'won'.
 */
export function stepSerpent(state) {
  if (state.over) return [];
  if (state.queuedDir) {
    state.dir = state.queuedDir;
    state.queuedDir = null;
  }
  const d = SERPENT_DIRS[state.dir];
  const head = { x: state.snake[0].x + d.x, y: state.snake[0].y + d.y };
  state.ticks += 1;

  const eating = state.orb && head.x === state.orb.x && head.y === state.orb.y;
  // The tail cell frees up this tick unless we are growing.
  const body = eating ? state.snake : state.snake.slice(0, -1);
  if (head.x < 0 || head.y < 0 || head.x >= SERPENT.size || head.y >= SERPENT.size
    || body.some((s) => s.x === head.x && s.y === head.y)) {
    state.over = true;
    return ['crash', 'over'];
  }

  state.snake.unshift(head);
  if (!eating) {
    state.snake.pop();
    return ['move'];
  }
  const golden = state.orb.golden;
  state.orbsEaten += 1;
  state.score += golden ? SERPENT.goldenPoints : SERPENT.orbPoints;
  if (state.snake.length >= SERPENT.winLength) {
    state.over = true;
    state.won = true;
    state.score += 500;
    state.orb = null;
    return [golden ? 'golden' : 'eat', 'won'];
  }
  serpentSpawnOrb(state);
  return [golden ? 'golden' : 'eat'];
}
