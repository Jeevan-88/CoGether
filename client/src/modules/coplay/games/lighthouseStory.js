/**
 * "The Last Lighthouse" — an original choice-based story mini-game written
 * for CoGether. One stormy night, one lamp, one small fishing boat coming
 * home. Choices shape three stats (Nerve, Heart, Craft) and steer the
 * night toward one of four endings.
 *
 * Node shape: { title, text, choices: [{label, hint?, effects, next}] }
 * Ending nodes: { title, text, ending: true, endingName }
 */

export const STORY_START = 'dusk';
export const STORY_STATS = ['nerve', 'heart', 'craft'];

export const STORY_NODES = {
  dusk: {
    title: 'Dusk on Gull Rock',
    text: 'The storm arrives an hour early. Old Keeper Tomas is down with a fever, the lamp room key is cold in your palm, and somewhere beyond the breakers your sister Mira is bringing the fishing boat home through rising seas. Tonight, the light is yours.',
    choices: [
      { label: 'Climb straight to the lamp room', hint: 'No time to waste', effects: { nerve: 1 }, next: 'lamp' },
      { label: 'Check on Tomas first', hint: 'He would do the same', effects: { heart: 1 }, next: 'tomas' },
      { label: 'Secure the yard and the fuel store', hint: 'Storms punish loose things', effects: { craft: 1 }, next: 'yard' },
    ],
  },
  tomas: {
    title: 'The Keeper’s Room',
    text: 'Tomas grips your wrist with surprising strength. "The lens," he rasps. "She drifts a degree east when the wind turns. Mind her, and mind the fog bell — Mira steers by its echo when the light blinds her." He presses his brass compass into your hand.',
    choices: [
      { label: 'Promise him the light will hold', effects: { heart: 1, nerve: 1 }, next: 'lamp' },
      { label: 'Ask how the lens drift is corrected', effects: { craft: 1 }, next: 'lamp' },
    ],
  },
  yard: {
    title: 'Battening Down',
    text: 'You lash the fuel cans, wedge the store door, and coil the spare rope where your hands can find it in the dark. A loose shutter tears free and cartwheels into the sea — better the shutter than the fuel.',
    choices: [
      { label: 'Head up to the lamp', effects: { craft: 1 }, next: 'lamp' },
    ],
  },
  lamp: {
    title: 'Lighting the Lamp',
    text: 'The lamp catches on the third strike. Light rolls out over black water in a slow, patient sweep. Through the glass you can see whitecaps marching toward the reef — and, far out, a tiny masthead light pitching in the swell. Mira.',
    choices: [
      { label: 'Trim the flame high and bright', hint: 'Seen from farther — burns faster', effects: { nerve: 1 }, next: 'drift' },
      { label: 'Keep the flame steady and economical', hint: 'The night is long', effects: { craft: 1 }, next: 'drift' },
      { label: 'Flash the family signal: two short, one long', hint: 'I see you. Come home.', effects: { heart: 1 }, next: 'signal' },
    ],
  },
  signal: {
    title: 'An Answer',
    text: 'For a long moment, nothing. Then the masthead light dips twice and holds — Mira’s reply. She knows you are on the lamp. Whatever happens tonight, she is not sailing toward a stranger’s light.',
    choices: [
      { label: 'Settle in for the long watch', effects: { heart: 1 }, next: 'drift' },
    ],
  },
  drift: {
    title: 'A Degree East',
    text: 'The wind veers, and exactly as Tomas warned, the great lens begins to drift — the beam creeping toward the safe channel’s edge, toward the reef. Correcting it means opening the housing to the storm and turning the brass wheel by hand.',
    choices: [
      { label: 'Open the housing and correct it now', hint: 'Wind, rain, and a wheel that bites', effects: { nerve: 2 }, next: 'wheel' },
      { label: 'Compensate with the fog bell instead', hint: 'Ring Mira around the reef by ear', effects: { craft: 1, heart: 1 }, next: 'bell' },
      { label: 'Wait — the wind may veer back', hint: 'A gamble with someone else’s boat', effects: {}, next: 'wait' },
    ],
  },
  wheel: {
    title: 'The Brass Wheel',
    text: 'Rain needles sideways through the open housing. The wheel resists, then gives with a shriek of metal. Your knuckles are bleeding and the flame gutters — but the beam swings back true over the channel.',
    choices: [
      { label: 'Shield the flame with your own coat', effects: { nerve: 1, heart: 1 }, next: 'gust' },
      { label: 'Close up fast and check the fuel', effects: { craft: 1 }, next: 'gust' },
    ],
  },
  bell: {
    title: 'Ringing the Fog Bell',
    text: 'You haul the bell rope in the old pattern: three slow tolls for the reef, silence for the channel. Out in the dark, Mira’s masthead light alters course — she heard you. But the lens is still drifting, and the beam is lying to every other boat on the coast.',
    choices: [
      { label: 'Now fix the lens, whatever it takes', effects: { nerve: 1, craft: 1 }, next: 'gust' },
      { label: 'Keep ringing until Mira is through', effects: { heart: 2 }, next: 'gust' },
    ],
  },
  wait: {
    title: 'The Gamble',
    text: 'The wind does not veer back. For eleven terrible minutes the beam points at the reef’s shoulder while Mira’s light pitches closer. When you finally throw the housing open, your hands are shaking too hard for the wheel’s fine teeth.',
    choices: [
      { label: 'Brace, breathe, and turn it anyway', effects: { nerve: 1 }, next: 'gust' },
      { label: 'Run for the bell and ring her wide', effects: { heart: 1 }, next: 'gust' },
    ],
  },
  gust: {
    title: 'The Great Gust',
    text: 'A gust like a falling wall hits Gull Rock. The tower sways. Below, something wooden screams and gives way — the store door, or the jetty. And the lamp flame, starved and battered, shrinks to a blue bead.',
    choices: [
      { label: 'Feed the flame from the reserve can', hint: 'If the fuel store held…', effects: { craft: 1 }, next: 'reserve' },
      { label: 'Cup the flame and coax it back by hand', effects: { nerve: 1, heart: 1 }, next: 'coax' },
      { label: 'Light the emergency flare on the gallery', hint: 'One minute of red fire', effects: { nerve: 2 }, next: 'flare' },
    ],
  },
  reserve: {
    title: 'The Reserve Can',
    text: 'Down the spiral stair in the dark, counting steps the way Tomas taught you. The store is flooded ankle-deep, but the lashed cans held. You haul one up on your shoulder, storm clawing at the tower door behind you.',
    choices: [
      { label: 'Refill and relight without pausing', effects: { craft: 1, nerve: 1 }, next: 'channel' },
    ],
  },
  coax: {
    title: 'A Blue Bead of Flame',
    text: 'You breathe with the flame the way you would with a frightened animal — slow, warm, patient. It steadies. It grows. Light spills out over the water again, and Mira’s masthead light answers with a dip of relief.',
    choices: [
      { label: 'Hold the watch, hands still trembling', effects: { heart: 1 }, next: 'channel' },
    ],
  },
  flare: {
    title: 'Red Fire',
    text: 'The flare blooms crimson over the gallery, turning rain to falling embers. For one minute Gull Rock is the brightest thing on the coast. Mira will have seen that. Every boat within ten miles will have seen that.',
    choices: [
      { label: 'Use the minute to save the lamp', effects: { nerve: 1, craft: 1 }, next: 'channel' },
    ],
  },
  channel: {
    title: 'The Channel',
    text: 'Mira is in the channel now, close enough that you can hear her engine between gusts. The reef teeth slide past her hull on both sides. One last decision: the beam, sweeping bright, will blind her at the jetty turn. Tomas’s words come back — she steers by the bell when the light blinds her.',
    choices: [
      { label: 'Dim the lamp and ring the bell home', hint: 'Trust her ears, and Tomas', effects: { heart: 1, craft: 1 }, next: 'homecoming' },
      { label: 'Keep the beam full on the jetty', hint: 'Light her all the way in', effects: { nerve: 1 }, next: 'homecoming' },
      { label: 'Run down to the jetty with a lantern', hint: 'Meet her at the water’s edge', effects: { nerve: 1, heart: 1 }, next: 'jetty' },
    ],
  },
  jetty: {
    title: 'The Jetty',
    text: 'The jetty planks are slick as glass and half the railing is gone. You plant your feet, raise the lantern high, and become the smallest lighthouse on the coast. Mira’s boat turns toward your light like a moth that knows the way.',
    choices: [
      { label: 'Catch her line as she comes alongside', effects: { nerve: 1, heart: 1 }, next: 'homecoming' },
    ],
  },
  homecoming: {
    title: 'Homecoming',
    text: 'The engine cuts. Rope creaks. Mira climbs the ladder soaked, furious, and laughing all at once. "Your light," she says, wringing out her sleeve. "I’d know it anywhere." Behind you both, the lamp turns on over a calming sea.',
    choices: [
      { label: 'See how the night remembers you', effects: {}, next: 'ending' },
    ],
  },
  ending: {
    title: 'Dawn',
    text: 'By dawn the storm is a story the gulls are already exaggerating. Tomas, fever broken, inspects the lamp room and grunts — the highest praise he owns. What kind of keeper were you, on your first night alone with the light?',
    choices: [
      { label: 'Face the dawn', effects: {}, next: 'verdict' },
    ],
  },
  verdict: {
    title: 'The Keeper You Became',
    text: '',
    ending: true,
    endingName: 'Verdict',
    choices: [],
  },
};

/** Ending text chosen by dominant stat; balanced nights get their own. */
export const STORY_ENDINGS = {
  nerve: {
    name: 'The Storm Keeper',
    text: 'They will say you climbed into the teeth of the gale and bent it. Tomas starts leaving you the lamp on rough nights without a word — which, from him, is a knighthood. Mira tells the story in every harbour bar on the coast, and it grows a little each time. You let it.',
  },
  heart: {
    name: 'The Keeper of People',
    text: 'Boats steer by your light, but people steer by you. Mira brings the catch in early on storm nights now, just to sit in the lamp room. Tomas’s compass stays in your pocket. Some lights guide ships; yours guides everyone home.',
  },
  craft: {
    name: 'The True Keeper',
    text: 'Every can lashed, every lens true, every bell rung in pattern. Tomas inspects your logbook, finds it immaculate, and quietly writes your name under his own in the keeper’s roll. The light has never burned steadier.',
  },
  balanced: {
    name: 'Keeper of Gull Rock',
    text: 'Nerve when it counted, heart when it mattered, craft when it saved you. That is the whole job, Tomas says, and you did all of it in one night. The lamp turns. The boats come home. So did you.',
  },
};

export function createStoryState() {
  return {
    nodeId: STORY_START,
    stats: { nerve: 0, heart: 0, craft: 0 },
    steps: 0,
    history: [],
    done: false,
    ending: null,
  };
}

export function storyScore(state) {
  const statTotal = STORY_STATS.reduce((sum, k) => sum + state.stats[k], 0);
  return state.steps * 40 + statTotal * 60 + (state.done ? 300 : 0);
}

/** Apply a choice index at the current node. Returns a NEW state. */
export function applyStoryChoice(state, choiceIndex) {
  const node = STORY_NODES[state.nodeId];
  if (!node || state.done || !node.choices[choiceIndex]) return state;
  const choice = node.choices[choiceIndex];
  const stats = { ...state.stats };
  for (const [k, v] of Object.entries(choice.effects || {})) {
    if (k in stats) stats[k] = Math.max(0, stats[k] + v);
  }
  const nextNode = STORY_NODES[choice.next];
  const done = Boolean(nextNode && nextNode.ending);
  const next = {
    nodeId: choice.next,
    stats,
    steps: state.steps + 1,
    history: [...state.history, { from: state.nodeId, label: choice.label }],
    done,
    ending: null,
  };
  if (done) next.ending = resolveEnding(stats);
  return next;
}

export function resolveEnding(stats) {
  const values = STORY_STATS.map((k) => stats[k]);
  const max = Math.max(...values);
  const leaders = STORY_STATS.filter((k) => stats[k] === max);
  const key = leaders.length === 1 && max >= 4 ? leaders[0] : 'balanced';
  return { key, ...STORY_ENDINGS[key] };
}

/** Structural validation used by tests: graph is sound and completable. */
export function validateStory() {
  const problems = [];
  for (const [id, node] of Object.entries(STORY_NODES)) {
    if (!node.title) problems.push(`${id}: missing title`);
    if (!node.ending && (!node.choices || node.choices.length === 0)) {
      problems.push(`${id}: dead end without ending flag`);
    }
    for (const choice of node.choices || []) {
      if (!STORY_NODES[choice.next]) problems.push(`${id}: choice -> missing node ${choice.next}`);
      for (const k of Object.keys(choice.effects || {})) {
        if (!STORY_STATS.includes(k)) problems.push(`${id}: unknown stat ${k}`);
      }
    }
  }
  // Reachability from start.
  const seen = new Set();
  const queue = [STORY_START];
  while (queue.length) {
    const id = queue.pop();
    if (seen.has(id) || !STORY_NODES[id]) continue;
    seen.add(id);
    for (const c of STORY_NODES[id].choices || []) queue.push(c.next);
  }
  for (const id of Object.keys(STORY_NODES)) {
    if (!seen.has(id)) problems.push(`${id}: unreachable from start`);
  }
  if (![...seen].some((id) => STORY_NODES[id].ending)) {
    problems.push('no ending reachable');
  }
  return problems;
}
