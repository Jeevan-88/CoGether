/**
 * Pure logic for CoPlay wave-5 concept games:
 *  - Kindred Elements: combine primal sparks to discover a whole world.
 *  - Rulebound: satisfy a gatekeeper whose rules pile up absurdly.
 * Original names, items, rules and copy. No DOM, no React — unit-tested
 * in test/coplay_wave5_games.test.js. Hourly seeds (passed in by the
 * components) give room partners the identical goals / rule order.
 */
import { mulberry32 } from './gameLogic.js';
import { hourlySeed } from './wave3Logic.js';

export { mulberry32, hourlySeed };

/* ================================================================== */
/* Kindred Elements — discovery / crafting                             */
/* ================================================================== */

/**
 * Each entry: [id, name, hue, motif, blurb, recipe?]
 * Primals have no recipe. Every other element is made from two earlier
 * elements, so the whole tree is reachable (proven in tests). Motifs are
 * drawn as layered SVG in the component — no emoji art.
 */
const RAW_ELEMENTS = [
  ['ember', 'Ember', 18, 'flame', 'A stubborn little coal that refuses to go out.'],
  ['rain', 'Rain', 205, 'drop', 'The sky, returning everything it borrowed.'],
  ['stone', 'Stone', 36, 'rock', 'Older than every argument. Wins most of them.'],
  ['breeze', 'Breeze', 160, 'wind', 'Air with somewhere to be.'],
  ['steam', 'Steam', 200, 'cloud', 'Rain that got ambitious.', ['ember', 'rain']],
  ['lava', 'Lava', 8, 'flame', 'Stone, but make it dramatic.', ['ember', 'stone']],
  ['flare', 'Flare', 42, 'spark', 'A brief, confident hello from the fire.', ['ember', 'breeze']],
  ['clay', 'Clay', 24, 'rock', 'Mud with a career plan.', ['rain', 'stone']],
  ['storm', 'Storm', 252, 'bolt', 'The sky clearing its throat, loudly.', ['rain', 'breeze']],
  ['sand', 'Sand', 46, 'dots', 'A beach that has not decided where yet.', ['stone', 'breeze']],
  ['cloud', 'Cloud', 210, 'cloud', 'A sheep that escaped upward.', ['steam', 'breeze']],
  ['geyser', 'Geyser', 190, 'drop', 'The earth sneezing on schedule.', ['steam', 'stone']],
  ['glass', 'Glass', 178, 'gem', 'Sand that survived a very hot meeting.', ['sand', 'ember']],
  ['brick', 'Brick', 14, 'rock', 'Clay, promoted.', ['clay', 'ember']],
  ['mud', 'Mud', 30, 'drop', 'Clay that gave up and relaxed.', ['clay', 'rain']],
  ['lightning', 'Lightning', 54, 'bolt', 'The sky signing its name, fast.', ['storm', 'flare']],
  ['dune', 'Dune', 40, 'wave', 'Sand, arranged by a perfectionist breeze.', ['sand', 'breeze']],
  ['obsidian', 'Obsidian', 268, 'gem', 'Lava that met rain and kept the receipt.', ['lava', 'rain']],
  ['ash', 'Ash', 0, 'dots', 'What the flare left behind.', ['flare', 'stone']],
  ['hail', 'Hail', 196, 'dots', 'Rain, arriving as punctuation.', ['storm', 'stone']],
  ['beach', 'Beach', 48, 'wave', 'Where sand and rain agree to share.', ['sand', 'rain']],
  ['mist', 'Mist', 220, 'cloud', 'A cloud that came down to visit.', ['steam', 'rain']],
  ['seed', 'Seed', 96, 'leaf', 'A whole forest, folded very small.', ['mud', 'breeze']],
  ['river', 'River', 202, 'wave', 'A cloud with a long commute.', ['cloud', 'stone']],
  ['rainbow', 'Rainbow', 320, 'arc', 'Light showing off after the argument.', ['cloud', 'flare']],
  ['volcano', 'Volcano', 6, 'rock', 'A mountain with a temper and a chimney.', ['lava', 'stone']],
  ['snow', 'Snow', 210, 'spark', 'Hail that learned to land softly.', ['hail', 'breeze']],
  ['swamp', 'Swamp', 120, 'leaf', 'Mud that started a neighbourhood.', ['mud', 'rain']],
  ['house', 'House', 28, 'house', 'Two bricks agreed, then everyone moved in.', ['brick', 'brick']],
  ['mirror', 'Mirror', 190, 'gem', 'Glass that learned to repeat you.', ['glass', 'obsidian']],
  ['pearl', 'Pearl', 330, 'gem', 'The beach keeping one secret shiny.', ['beach', 'rain']],
  ['sprout', 'Sprout', 110, 'leaf', 'A seed that believed the forecast.', ['seed', 'rain']],
  ['sun', 'Sun', 44, 'sun', 'Two flares, holding hands, forever.', ['flare', 'flare']],
  ['moon', 'Moon', 48, 'moon', 'A stone that borrowed some flare.', ['stone', 'flare']],
  ['star', 'Star', 52, 'spark', 'Lightning, frozen mid-signature.', ['lightning', 'obsidian']],
  ['sky', 'Sky', 208, 'cloud', 'Clouds, all the way up.', ['cloud', 'cloud']],
  ['island', 'Island', 150, 'wave', 'Stone that a river could not convince.', ['stone', 'river']],
  ['tree', 'Tree', 130, 'leaf', 'A sprout that reached for the cloud.', ['sprout', 'cloud']],
  ['flower', 'Flower', 340, 'leaf', 'A sprout dressed for the flare.', ['sprout', 'flare']],
  ['ocean', 'Ocean', 214, 'wave', 'Two rivers, finally not in a hurry.', ['river', 'river']],
  ['plank', 'Plank', 32, 'rock', 'A tree, flattened with intent.', ['tree', 'stone']],
  ['lantern', 'Lantern', 38, 'sun', 'Glass teaching a flare manners.', ['glass', 'flare']],
  ['campfire', 'Campfire', 22, 'flame', 'A tree telling ember its stories.', ['tree', 'ember']],
  ['garden', 'Garden', 140, 'leaf', 'Flowers, organised by optimism.', ['flower', 'flower']],
  ['boat', 'Boat', 200, 'wave', 'A plank that trusts the river.', ['plank', 'river']],
  ['kite', 'Kite', 350, 'arc', 'A plank that trusts the breeze instead.', ['plank', 'breeze']],
  ['tea', 'Tea', 90, 'drop', 'Steam that met a flower and calmed down.', ['steam', 'flower']],
  ['festival', 'Festival', 36, 'spark', 'Lanterns, plural, on purpose.', ['lantern', 'lantern']],
  ['hearthlight', 'Hearthlight', 34, 'house', 'A campfire that moved into a lantern. Home.', ['campfire', 'lantern']],
  ['dawn', 'Dawn', 26, 'sun', 'The sun and moon, shaking hands.', ['sun', 'moon']],
];

export const ELEMENTS = {};
export const ELEMENT_LIST = [];
const RECIPE_MAP = new Map();
for (const [id, name, hue, motif, blurb, recipe] of RAW_ELEMENTS) {
  const tier = recipe
    ? Math.max(ELEMENTS[recipe[0]].tier, ELEMENTS[recipe[1]].tier) + 1
    : 0;
  const el = { id, name, hue, motif, blurb, recipe: recipe || null, tier };
  ELEMENTS[id] = el;
  ELEMENT_LIST.push(el);
  if (recipe) RECIPE_MAP.set([...recipe].sort().join('+'), id);
}

export const PRIMAL_IDS = ELEMENT_LIST.filter((e) => e.tier === 0).map((e) => e.id);
export const KINDRED = { goalCount: 3, goalBonus: 150, hintCost: 25 };

/** Combine two element ids. Returns the resulting id, or null (a dud). */
export function combineElements(a, b) {
  if (!ELEMENTS[a] || !ELEMENTS[b]) return null;
  return RECIPE_MAP.get([a, b].sort().join('+')) || null;
}

export const discoveryPoints = (el) => 20 + el.tier * el.tier * 15;

/**
 * A Kindred session. `discovered` is the player's persistent collection
 * (component loads/saves it); score/goals are per-session so room
 * partners race the same hourly goals from a fair start.
 */
export function createKindredState(seed = 1, discovered = PRIMAL_IDS) {
  const rng = mulberry32(seed);
  const pool = ELEMENT_LIST.filter((e) => e.tier >= 3);
  const goals = [];
  const used = new Set();
  while (goals.length < KINDRED.goalCount) {
    const pick = pool[(rng() * pool.length) | 0];
    if (used.has(pick.id)) continue;
    used.add(pick.id);
    goals.push(pick.id);
  }
  return {
    seed,
    discovered: [...new Set([...PRIMAL_IDS, ...discovered.filter((id) => ELEMENTS[id])])],
    goals,
    goalsDone: [],
    score: 0,
    attempts: 0,
    duds: 0,
    newFinds: [],
    hintsUsed: 0,
  };
}

/**
 * Try a combination. Returns { result, isNew, points, goal } —
 * result null means nothing happened (yet).
 */
export function kindredCombine(state, a, b) {
  state.attempts += 1;
  const result = combineElements(a, b);
  if (!result) {
    state.duds += 1;
    return { result: null, isNew: false, points: 0, goal: false };
  }
  const isNew = !state.discovered.includes(result);
  let points = 0;
  let goal = false;
  if (isNew) {
    state.discovered.push(result);
    state.newFinds.push(result);
    points += discoveryPoints(ELEMENTS[result]);
  }
  if (state.goals.includes(result) && !state.goalsDone.includes(result)) {
    state.goalsDone.push(result);
    points += KINDRED.goalBonus;
    goal = true;
  }
  state.score += points;
  return { result, isNew, points, goal };
}

/**
 * A fair hint: an undiscovered element whose ingredients are both
 * already discovered (so it is makeable right now). Names one
 * ingredient and the result's tier, never the full recipe.
 */
export function kindredHint(state) {
  const have = new Set(state.discovered);
  const makeable = ELEMENT_LIST.filter((e) => e.recipe
    && !have.has(e.id)
    && have.has(e.recipe[0]) && have.has(e.recipe[1]));
  if (!makeable.length) return null;
  const target = makeable.sort((x, y) => x.tier - y.tier)[0];
  state.hintsUsed += 1;
  state.score = Math.max(0, state.score - KINDRED.hintCost);
  return {
    ingredient: target.recipe[0],
    tier: target.tier,
    text: `Try ${ELEMENTS[target.recipe[0]].name} with something you own — a tier ${target.tier} discovery is within reach.`,
  };
}

export const kindredProgress = (state) => ({
  found: state.discovered.length,
  total: ELEMENT_LIST.length,
  pct: Math.round((state.discovered.length / ELEMENT_LIST.length) * 100),
  complete: state.discovered.length >= ELEMENT_LIST.length,
  goalsComplete: state.goalsDone.length >= state.goals.length,
});

export function kindredShareText(state) {
  const p = kindredProgress(state);
  const rarest = [...state.discovered]
    .map((id) => ELEMENTS[id])
    .sort((a, b) => b.tier - a.tier)[0];
  return `Kindred Elements on CoGether: ${p.found}/${p.total} discovered (${p.pct}%), `
    + `${state.goalsDone.length}/${state.goals.length} hourly goals, rarest find: ${rarest.name}. `
    + 'Can you out-discover me?';
}

/* ================================================================== */
/* Rulebound — the gatekeeper whose rules pile up                      */
/* ================================================================== */

const COLOURS = ['pink', 'black', 'brown', 'gold', 'gray', 'grey', 'cyan', 'blue', 'red', 'green', 'purple', 'orange', 'white', 'yellow', 'violet', 'silver', 'maroon', 'olive', 'teal', 'navy'];
const ANIMALS = ['cat', 'dog', 'fox', 'owl', 'bear', 'wolf', 'lion', 'frog', 'goat', 'duck', 'crab', 'hawk', 'lynx', 'yak', 'emu', 'pig', 'cow', 'ant', 'bee', 'bat'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const PLANETS = ['mars', 'venus', 'pluto', 'earth', 'jupiter', 'saturn', 'mercury', 'neptune', 'uranus'];
const FRUITS = ['plum', 'fig', 'mango', 'kiwi', 'banana', 'apple', 'grape', 'pear', 'peach', 'melon', 'lemon', 'guava', 'papaya', 'cherry'];

const hasWord = (list) => (phrase) => {
  const words = phrase.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  return list.some((w) => words.includes(w));
};
const digitsOf = (phrase) => [...phrase].filter((c) => c >= '0' && c <= '9').map(Number);
const isPrime = (n) => n > 1 && Array.from({ length: n - 2 }, (_, i) => i + 2).every((d) => n % d !== 0);

/**
 * Rule pool in three absurdity tiers. Every rule is satisfiable
 * together with all the others (proven in tests with a witness phrase),
 * so the gate is always passable — just increasingly ridiculous.
 */
export const RULE_POOL = [
  // Tier A — reasonable requests
  { id: 'length8', tier: 0, text: () => 'Your phrase must be at least 8 characters long.', check: (p) => p.trim().length >= 8 },
  { id: 'digit', tier: 0, text: () => 'Include at least one digit. The gate counts.', check: (p) => digitsOf(p).length >= 1 },
  { id: 'colour', tier: 0, text: () => 'Mention a colour. Any colour. Surprise me.', check: hasWord(COLOURS) },
  { id: 'capital', tier: 0, text: () => 'Begin with a capital letter, like a civilised phrase.', check: (p) => /^[A-Z]/.test(p.trim()) },
  { id: 'space', tier: 0, text: () => 'Use at least two words. Lonely words are turned away.', check: (p) => p.trim().split(/\s+/).filter(Boolean).length >= 2 },
  // Tier B — the gatekeeper is enjoying this
  { id: 'animal', tier: 1, text: () => 'An animal must appear. It need not be awake.', check: hasWord(ANIMALS) },
  { id: 'bang', tier: 1, text: () => 'Include an exclamation mark! Enthusiasm is mandatory!', check: (p) => p.includes('!') },
  { id: 'month', tier: 1, text: () => 'Name a month. The gate is sentimental about calendars.', check: hasWord(MONTHS) },
  { id: 'upper2', tier: 1, text: () => 'At least two capital letters. Shout a little.', check: (p) => (p.match(/[A-Z]/g) || []).length >= 2 },
  { id: 'vowels5', tier: 1, text: () => 'At least five vowels. The gate hums along.', check: (p) => (p.toLowerCase().match(/[aeiou]/g) || []).length >= 5 },
  { id: 'fruit', tier: 1, text: () => 'Mention a fruit. The gate skipped lunch.', check: hasWord(FRUITS) },
  // Tier C — full absurdity
  { id: 'no-e', tier: 2, text: () => 'The letter E is banned. It knows what it did.', check: (p) => !/[eE]/.test(p) },
  { id: 'digit-sum', tier: 2, text: (ctx) => `Your digits must add up to exactly ${ctx.lucky}. No more, no less.`, check: (p, ctx) => digitsOf(p).reduce((s, d) => s + d, 0) === ctx.lucky },
  { id: 'planet', tier: 2, text: () => 'Name a planet. Pluto counts. The gate has opinions.', check: hasWord(PLANETS) },
  { id: 'double', tier: 2, text: () => 'Include a double letter, like the LL in llama.', check: (p) => /(.)\1/i.test(p.replace(/[^a-z]/gi, '')) },
  { id: 'us', tier: 2, text: () => 'The word "us" must appear. Nobody passes alone here.', check: hasWord(['us']) },
  { id: 'ends-digit', tier: 2, text: () => 'End with a digit. The gate likes a numbered exit.', check: (p) => /\d\s*$/.test(p.trim()) },
  { id: 'max34', tier: 2, text: () => 'No more than 34 characters. Brevity is the soul of gatekeeping.', check: (p) => p.trim().length <= 34 },
  { id: 'prime', tier: 2, text: () => 'The total length must be a prime number. Obviously.', check: (p) => isPrime(p.trim().length) },
];

export const RULEBOUND = { strikes: 3, baseTime: 60, minTime: 25, timeStep: 4 };

/** Seeded rule order: shuffled within tiers, tiers in escalating order. */
export function ruleOrder(seed = 1) {
  const rng = mulberry32(seed);
  const order = [];
  for (const tier of [0, 1, 2]) {
    const group = RULE_POOL.filter((r) => r.tier === tier);
    for (let i = group.length - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      [group[i], group[j]] = [group[j], group[i]];
    }
    order.push(...group);
  }
  return order;
}

export function createRuleboundState(seed = 1) {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  return {
    seed,
    ctx: { lucky: 10 + ((rng() * 9) | 0) }, // 10..18
    order: ruleOrder(seed),
    round: 0, // rules currently in force = round + 1
    strikes: 0,
    score: 0,
    over: false,
    won: false,
    timeLeft: RULEBOUND.baseTime,
  };
}

export const activeRules = (state) => state.order.slice(0, state.round + 1);
export const roundTime = (round) => Math.max(
  RULEBOUND.minTime, RULEBOUND.baseTime - round * RULEBOUND.timeStep
);

/** Live checklist: [{ rule, pass }] for the phrase as typed. */
export function evaluatePhrase(state, phrase) {
  return activeRules(state).map((rule) => ({
    rule,
    pass: Boolean(rule.check(phrase || '', state.ctx)),
  }));
}

/**
 * Submit the phrase for this round. All active rules pass → next rule
 * piles on (or victory when the pool is exhausted). Any failure costs
 * a strike; three strikes and the gate slams shut.
 */
export function ruleboundSubmit(state, phrase, secondsLeft = 0) {
  if (state.over) return { ok: false, events: [] };
  const results = evaluatePhrase(state, phrase);
  const failing = results.filter((r) => !r.pass);
  if (failing.length) {
    state.strikes += 1;
    const events = ['strike'];
    if (state.strikes >= RULEBOUND.strikes) {
      state.over = true;
      events.push('over');
    }
    return { ok: false, failing: failing.map((r) => r.rule.id), events };
  }
  const gained = 100 + state.round * 25 + Math.max(0, Math.round(secondsLeft)) * 2;
  state.score += gained;
  const events = ['pass'];
  if (state.round + 1 >= state.order.length) {
    state.over = true;
    state.won = true;
    state.score += 500;
    events.push('won');
  } else {
    state.round += 1;
    state.timeLeft = roundTime(state.round);
    events.push('next-rule');
  }
  return { ok: true, gained, events };
}

export function ruleboundShareText(state) {
  const survived = state.won ? state.order.length : state.round;
  return `Rulebound on CoGether: I satisfied ${survived} of the gatekeeper's `
    + `${state.order.length} absurd rules for ${state.score.toLocaleString()} points`
    + `${state.won ? ' and walked through the gate' : ' before it slammed shut'}. `
    + 'Think you can do better?';
}
