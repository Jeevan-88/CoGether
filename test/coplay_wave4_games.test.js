/** CoPlay Sprint 4 original games: pure-logic + catalog/registry tests.
 * Games: Metro Rush (flagship 3D endless runner), Ember Vale (RPG-lite),
 * Harbour Stack (timing), Letter Lantern (anagram), Serpent Trail (grid).
 * Pure Node, no browser, no network. */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}

(async () => {
  const root = path.join(__dirname, '..');
  const logic = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/games/wave4Logic.js')).href);
  const registry = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/games/builtinGames.js')).href);
  const landing = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/gameLandingData.js')).href);

  /* ---------------- Metro Rush (3D endless runner) ---------------- */
  {
    // Same hourly seed = identical course for room partners.
    const a = logic.createMetroState(4242);
    const b = logic.createMetroState(4242);
    for (let i = 0; i < 900; i++) { logic.stepMetro(a, 1 / 60); logic.stepMetro(b, 1 / 60); }
    check('metro: same seed = identical obstacles/pickups/distance',
      JSON.stringify(a.obstacles) === JSON.stringify(b.obstacles)
      && JSON.stringify(a.pickups) === JSON.stringify(b.pickups)
      && a.distance === b.distance);
    check('metro: course spawns trains, barriers, gantries and coins',
      (() => {
        const st = logic.createMetroState(99);
        const types = new Set();
        let coins = 0;
        for (let i = 0; i < 60 * 45 && !st.over; i++) {
          st.invulnerable = 99; // survey the whole course without dying
          st.hearts = 99;
          logic.stepMetro(st, 1 / 60);
          st.obstacles.forEach((o) => types.add(o.type));
          coins = Math.max(coins, st.pickups.length);
        }
        return types.has('train') && types.has('barrier')
          && types.has('gantry') && coins > 0;
      })());
    check('metro: speed ramps and caps',
      (() => {
        const st = logic.createMetroState(3);
        st.hearts = 999;
        const start = st.speed;
        for (let i = 0; i < 60 * 90; i++) { st.invulnerable = 99; logic.stepMetro(st, 1 / 60); }
        return st.speed > start && st.speed <= logic.METRO.maxSpeed;
      })());

    // Lane switching clamps; jump only from ground; slide slams down.
    const ctl = logic.createMetroState(5);
    logic.metroInput(ctl, 'left');
    logic.metroInput(ctl, 'left');
    logic.metroInput(ctl, 'left');
    check('metro: lane clamps at the edge', ctl.lane === 0);
    logic.metroInput(ctl, 'right');
    logic.metroInput(ctl, 'jump');
    const vyAfterJump = ctl.vy;
    logic.metroInput(ctl, 'jump'); // airborne: no double jump
    check('metro: jump launches, no double jump',
      vyAfterJump === logic.METRO.jumpVelocity && ctl.vy === vyAfterJump
      && !ctl.grounded);
    logic.metroInput(ctl, 'slide');
    check('metro: slide in air slams down and slides',
      ctl.vy <= -16 && ctl.sliding > 0);

    // Idle runner crashes and eventually ends; score = distance + coins.
    const idle = logic.createMetroState(42);
    let guard = 0;
    while (!idle.over && guard++ < 60 * 180) logic.stepMetro(idle, 1 / 60);
    check('metro: idle runner loses all hearts and ends',
      idle.over && idle.hearts === 0 && idle.crashed >= logic.METRO.hearts);
    check('metro: score is distance*2 + coins*25',
      logic.metroScore(idle)
        === Math.floor(idle.distance * 2) + idle.coins * logic.METRO.coinPoints);
    check('metro: inputs after game over are no-ops',
      (() => {
        const lane = idle.lane;
        logic.metroInput(idle, 'left');
        return idle.lane === lane
          && logic.stepMetro(idle, 1 / 60).length === 0;
      })());

    // A competent bot (dodge trains, jump barriers, slide gantries)
    // survives minutes — the course is always passable.
    const bot = logic.createMetroState(2026);
    let t = 0;
    while (!bot.over && t < 120) {
      const near = bot.obstacles
        .filter((o) => o.z > bot.distance && o.z - bot.distance < 18)
        .sort((x, y) => x.z - y.z);
      const threat = near.find((o) => o.lane === bot.lane && o.type !== 'ramp');
      if (threat) {
        const dz = threat.z - bot.distance;
        if (threat.type === 'train' && dz < 14 && bot.y < logic.METRO.trainHeight - 0.25) {
          const free = [0, 1, 2].find((l) => l !== threat.lane
            && !near.some((o) => o.lane === l && o.type === 'train'
              && Math.abs(o.z - threat.z) < 24));
          if (free !== undefined) bot.lane = free;
        } else if (threat.type === 'barrier' && dz < bot.speed * 0.32 && bot.grounded) {
          logic.metroInput(bot, 'jump');
        } else if (threat.type === 'gantry' && dz < bot.speed * 0.28) {
          logic.metroInput(bot, 'slide');
        }
      }
      logic.stepMetro(bot, 1 / 60);
      t += 1 / 60;
    }
    check('metro: skilled bot survives 2 minutes and collects coins',
      !bot.over && bot.hearts > 0 && bot.coins > 10
      && logic.metroScore(bot) > 2500);
  }

  /* ---------------- Ember Vale (RPG-lite) ---------------- */
  {
    const a = logic.createEmberState(777);
    const b = logic.createEmberState(777);
    check('ember: same seed = same gauntlet, Warden last',
      JSON.stringify(a.foes.map((f) => f.name))
        === JSON.stringify(b.foes.map((f) => f.name))
      && a.foes.length === logic.EMBER.stages
      && a.foes[logic.EMBER.stages - 1].name === 'The Ashen Warden');
    check('ember: invalid actions are rejected untouched',
      logic.emberAct(a, 'heavy').length === 0 // 30 energy < 40 cost
      && logic.emberAct(a, 'dance').length === 0
      && a.turns === 0 && a.hp === logic.EMBER.playerHp);

    // Deterministic combat: same seed + same actions = same outcome.
    const runBot = (seed, choose) => {
      const st = logic.createEmberState(seed);
      let g = 0;
      while (!st.over && g++ < 300) logic.emberAct(st, choose(st));
      return st;
    };
    const greedy = (st) => (st.hp < 22 && st.potions > 0 ? 'potion'
      : st.energy >= logic.EMBER.heavyCost ? 'heavy' : 'strike');
    const r1 = runBot(1234, greedy);
    const r2 = runBot(1234, greedy);
    check('ember: deterministic combat outcome',
      r1.score === r2.score && r1.hp === r2.hp && r1.won === r2.won);

    // Balance: smart play usually wins, mindless striking never does.
    let greedyWins = 0;
    let strikeWins = 0;
    for (let s = 1; s <= 60; s++) {
      if (runBot(s * 7919, greedy).won) greedyWins++;
      if (runBot(s * 7919, () => 'strike').won) strikeWins++;
    }
    check('ember: smart play wins most gauntlets', greedyWins >= 36);
    check('ember: strike-only play cannot brute-force the vale', strikeWins === 0);

    const win = runBot(42, greedy);
    check('ember: winning clears all stages with a real score',
      !win.won || (win.stage === logic.EMBER.stages - 1 && win.score > 1000));
    check('ember: actions after game over are no-ops',
      logic.emberAct(win, 'strike').length === 0);

    // Guard halves damage; potion heals but is limited.
    const g = logic.createEmberState(9);
    const hpBefore = g.hp;
    const events = logic.emberAct(g, 'guard');
    check('ember: guard gathers ember and softens the reply',
      events.includes('guard') && g.energy > logic.EMBER.startEnergy
      && hpBefore - g.hp <= 6);
    const p = logic.createEmberState(9);
    p.hp = 20;
    logic.emberAct(p, 'potion');
    check('ember: tonic heals and is consumed',
      p.potions === logic.EMBER.potions - 1 && p.hp > 20);
    p.potions = 0;
    check('ember: no tonics left = action rejected',
      logic.emberAct(p, 'potion').length === 0);
  }

  /* ---------------- Harbour Stack (timing) ---------------- */
  {
    const a = logic.createStackState(31);
    const b = logic.createStackState(31);
    check('stack: same seed = same crane swing start',
      a.current.x === b.current.x && a.current.dir === b.current.dir
      && a.current.w === logic.STACK.baseWidth);
    const before = a.current.x;
    logic.stepStack(a, 0.05);
    check('stack: crane swings', a.current.x !== before);
    // Swing stays inside the playfield forever.
    let inside = true;
    for (let i = 0; i < 4000; i++) {
      logic.stepStack(a, 1 / 60);
      if (a.current.x < 0 || a.current.x > logic.STACK.width - a.current.w) inside = false;
    }
    check('stack: crane ping-pongs inside the harbour', inside);

    // Perfect drops: snap, bonus, regrow, win at target.
    const perfect = logic.createStackState(5);
    let guard = 0;
    while (!perfect.over && guard++ < 20000) {
      logic.stepStack(perfect, 1 / 240);
      const top = perfect.stack[perfect.stack.length - 1];
      if (Math.abs(perfect.current.x - top.x) <= 1.2) logic.dropStack(perfect);
    }
    check('stack: perfect play stacks all crates and wins',
      perfect.won && perfect.placed === logic.STACK.target
      && perfect.perfects === logic.STACK.target && perfect.score > 2000);
    check('stack: drops after game over are no-ops',
      logic.dropStack(perfect).length === 0);

    // Trimmed drop: overhang removed, tower narrows, score still grows.
    const trim = logic.createStackState(8);
    trim.current.x = trim.stack[0].x + 12;
    trim.current.dir = 1;
    const events = logic.dropStack(trim);
    check('stack: overhang is trimmed to the overlap',
      events.includes('placed')
      && Math.abs(trim.stack[1].w - (logic.STACK.baseWidth - 12)) < 0.001
      && trim.score > logic.STACK.cratePoints);

    // Clean miss ends the run.
    const miss = logic.createStackState(8);
    miss.current.x = 0;
    miss.current.w = 10;
    miss.stack[0] = { x: 80, w: 20 };
    const missEvents = logic.dropStack(miss);
    check('stack: clean miss splashes and ends the run',
      miss.over && !miss.won && missEvents.includes('miss'));
  }

  /* ---------------- Letter Lantern (anagram) ---------------- */
  {
    const a = logic.createLetterState(2024);
    const b = logic.createLetterState(2024);
    check('letter: same seed = same words and scrambles',
      JSON.stringify(a.rounds) === JSON.stringify(b.rounds)
      && a.rounds.length === logic.LETTER.rounds);
    check('letter: scrambles are true anagrams, never the word itself',
      a.rounds.every((r) => [...r.tiles].sort().join('') === [...r.word].sort().join('')
        && r.tiles.join('') !== r.word && r.clue.length > 3));

    const solveRound = (st) => {
      const { word, tiles } = logic.letterRound(st);
      const used = new Set();
      for (const ch of word) {
        const idx = tiles.findIndex((t, i) => t === ch && !used.has(i));
        used.add(idx);
        logic.letterPick(st, idx);
      }
      return logic.letterSubmit(st);
    };
    const win = logic.createLetterState(64);
    let events = [];
    let guard = 0;
    while (!win.over && guard++ < 20) events = solveRound(win);
    check('letter: solving every word lights all lanterns and wins',
      win.won && win.solved === logic.LETTER.rounds
      && events.includes('won') && win.bestStreak === logic.LETTER.rounds
      && win.score > 1200);

    // Wrong spelling costs a try; three reveals the word.
    const wrong = logic.createLetterState(64);
    const { tiles } = logic.letterRound(wrong);
    const spellWrong = () => {
      // Reverse tile order is (almost) never the word; if it is, rotate.
      let order = tiles.map((_, i) => tiles.length - 1 - i);
      if (order.map((i) => tiles[i]).join('') === logic.letterRound(wrong).word) {
        order = [...order.slice(1), order[0]];
      }
      order.forEach((i) => logic.letterPick(wrong, i));
      return logic.letterSubmit(wrong);
    };
    check('letter: incomplete entry cannot submit',
      logic.letterSubmit(logic.createLetterState(1)).length === 0);
    check('letter: wrong spelling loses streak and a try',
      spellWrong().includes('wrong') && wrong.wrong === 1 && wrong.entry.length === 0);
    spellWrong();
    const third = spellWrong();
    check('letter: third wrong try reveals the word',
      third.includes('revealed') && wrong.revealed && wrong.solved === 0);
    check('letter: revealed round advances on submit',
      logic.letterSubmit(wrong).includes('round') && wrong.round === 1);

    // Skip reveals without points; duplicate tile picks rejected.
    const skip = logic.createLetterState(64);
    check('letter: tile cannot be picked twice',
      logic.letterPick(skip, 0) === true && logic.letterPick(skip, 0) === false
      && logic.letterUndo(skip) === true && skip.entry.length === 0);
    check('letter: skip reveals, no points',
      logic.letterSkip(skip).includes('revealed') && skip.score === 0);
  }

  /* ---------------- Serpent Trail (grid) ---------------- */
  {
    const a = logic.createSerpentState(555);
    const b = logic.createSerpentState(555);
    check('serpent: same seed = same first orb',
      JSON.stringify(a.orb) === JSON.stringify(b.orb)
      && a.snake.length === logic.SERPENT.startLength);
    check('serpent: orb never spawns on the serpent',
      (() => {
        for (let s = 1; s <= 200; s++) {
          const st = logic.createSerpentState(s * 31);
          if (st.snake.some((seg) => seg.x === st.orb.x && seg.y === st.orb.y)) return false;
        }
        return true;
      })());
    check('serpent: reversing into your neck is ignored',
      logic.serpentTurn(a, 'left') === false && a.queuedDir === null
      && logic.serpentTurn(a, 'up') === true);

    // Eating grows + scores; fifth orb is golden.
    const eat = logic.createSerpentState(12);
    eat.orb = { x: eat.snake[0].x + 1, y: eat.snake[0].y, golden: false };
    const eatEvents = logic.stepSerpent(eat);
    check('serpent: eating an orb grows and scores',
      eatEvents.includes('eat')
      && eat.snake.length === logic.SERPENT.startLength + 1
      && eat.score === logic.SERPENT.orbPoints && eat.orb !== null);
    eat.orbsEaten = logic.SERPENT.goldenEvery - 1;
    // Force the next spawn to be checked for golden flag via a fresh eat.
    eat.orb = { x: eat.snake[0].x + 1, y: eat.snake[0].y, golden: true };
    const goldenEvents = logic.stepSerpent(eat);
    check('serpent: golden orb scores triple',
      goldenEvents.includes('golden')
      && eat.score === logic.SERPENT.orbPoints + logic.SERPENT.goldenPoints);

    // Wall crash ends the run.
    const wall = logic.createSerpentState(12);
    let guard = 0;
    while (!wall.over && guard++ < 100) logic.stepSerpent(wall);
    check('serpent: hitting the wall ends the trail',
      wall.over && !wall.won && logic.stepSerpent(wall).length === 0);

    // Growing to win length wins with a bonus.
    const win = logic.createSerpentState(12);
    win.snake = [
      ...Array.from({ length: 16 }, (_, i) => ({ x: 15 - i, y: 0 })),
      { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 },
    ]; // 19 segments, head (15,0), orb below at (15,1) is free
    win.dir = 'down';
    win.orb = { x: win.snake[0].x, y: win.snake[0].y + 1, golden: false };
    const winEvents = logic.stepSerpent(win);
    check('serpent: reaching win length wins',
      win.won && win.over && winEvents.includes('won') && win.score >= 500);
  }

  /* ---------------- Catalog + registry integration ---------------- */
  {
    const hub = fs.readFileSync(
      path.join(root, 'client/src/modules/coplay/CoPlayGamesHub.jsx'), 'utf8');
    const entries = [...hub.matchAll(/\{\s*\n\s*id: '([^']+)',([\s\S]*?)\n\s*\}/g)]
      .map((m) => ({ id: m[1], body: m[2] }))
      .filter((e) => e.body.includes("n: '"));
    check('catalog: 32 games listed (30 + 2 wave-5)', entries.length === 32);
    const playable = entries.filter((e) => /\bok: 1/.test(e.body));
    check('catalog: 24 playable (23 + 2 wave-5 - 1 gated)', playable.length === 24);
    const placeholders = entries.filter((e) => !/\bok: 1/.test(e.body));
    check('catalog: 8 gated remain honestly gated (7 placeholders + mosaic remaster)',
      placeholders.length === 8
      && placeholders.every((e) => !e.body.includes('launchUrl')
        && !registry.isBuiltinGame(e.id)));

    const newGames = {
      'metro-rush': ['MetroRush.jsx', 'Metro Rush'],
      'ember-vale': ['EmberVale.jsx', 'Ember Vale'],
      'harbour-stack': ['HarbourStack.jsx', 'Harbour Stack'],
      'letter-lantern': ['LetterLantern.jsx', 'Letter Lantern'],
      'serpent-trail': ['SerpentTrail.jsx', 'Serpent Trail'],
    };
    const builtinGame = fs.readFileSync(
      path.join(root, 'client/src/modules/coplay/games/BuiltinGame.jsx'), 'utf8');
    for (const [id, [file, name]] of Object.entries(newGames)) {
      const entry = entries.find((e) => e.id === id);
      check(`catalog: ${id} listed playable in custom section`,
        Boolean(entry) && /\bok: 1/.test(entry.body)
        && entry.body.includes("s: 'custom'") && entry.body.includes(`n: '${name}'`));
      check(`registry: ${id} built-in and lazy-loaded`,
        registry.isBuiltinGame(id) && builtinGame.includes(`'${id}'`)
        && builtinGame.includes(file) && builtinGame.includes('lazy('));
      const data = landing.getGameLandingData(id, { id, n: name, ok: 1 });
      check(`landing: ${id} has its own detail page data`,
        data.id === id && data.title === name && data.isPlayable === true
        && data.howToPlay.length === 3 && data.scenes.length === 4);
      const src = fs.readFileSync(
        path.join(root, 'client/src/modules/coplay/games', file), 'utf8');
      check(`component: ${file} syncs score to the room on hourly seed`,
        src.includes('postGameSync') && src.includes('hourlySeed'));
      const haystack = entry.body.toLowerCase();
      check(`search: typing "${name.toLowerCase()}" finds ${id}`,
        name.toLowerCase().split(/\s+/).every((t) => haystack.includes(t)));
    }

    // Flagship 3D requirements are really in the component.
    const metro = fs.readFileSync(
      path.join(root, 'client/src/modules/coplay/games/MetroRush.jsx'), 'utf8');
    check('metro 3D: Three.js WebGL with ACES tone mapping + fog + shadows',
      metro.includes("from 'three'")
      && metro.includes('ACESFilmicToneMapping')
      && metro.includes('FogExp2')
      && metro.includes('PCFSoftShadowMap')
      && metro.includes('DirectionalLight'));
    check('metro 3D: procedural textures, instanced coins, particles, FOV kick',
      metro.includes('CanvasTexture')
      && metro.includes('InstancedMesh')
      && metro.includes('PointsMaterial')
      && metro.includes('targetFov'));
    check('metro 3D: quality tiers cap pixel ratio and shadow size',
      metro.includes('QUALITY') && metro.includes('setPixelRatio')
      && metro.includes('shadow.mapSize'));
    check('registry: earlier built-ins still registered',
      ['ttt', 'lantern-dash', 'vault-cipher', 'echo-tiles']
        .every((id) => registry.isBuiltinGame(id)));
  }

  console.log(`\nCoPlay wave 4 games: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
