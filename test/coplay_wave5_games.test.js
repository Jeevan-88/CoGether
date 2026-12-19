/** CoPlay Sprint 4 quality wave: Kindred Elements (discovery/crafting),
 * Rulebound (escalating rules), Mosaic Slide gating, juice retrofit.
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
    path.join(root, 'client/src/modules/coplay/games/wave5Logic.js')).href);
  const registry = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/games/builtinGames.js')).href);
  const landing = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/gameLandingData.js')).href);

  /* ---------------- Kindred Elements ---------------- */
  {
    check('kindred: 50 elements, 4 primals, max tier >= 6',
      logic.ELEMENT_LIST.length === 50
      && logic.PRIMAL_IDS.length === 4
      && Math.max(...logic.ELEMENT_LIST.map((e) => e.tier)) >= 6);

    // Every element reachable from primals by combining (BFS).
    const have = new Set(logic.PRIMAL_IDS);
    let grew = true;
    while (grew) {
      grew = false;
      for (const e of logic.ELEMENT_LIST) {
        if (e.recipe && !have.has(e.id) && have.has(e.recipe[0]) && have.has(e.recipe[1])) {
          have.add(e.id); grew = true;
        }
      }
    }
    check('kindred: whole discovery tree reachable from primals',
      have.size === logic.ELEMENT_LIST.length);

    check('kindred: hook combo works in both orders, dud is null',
      logic.combineElements('ember', 'rain') === 'steam'
      && logic.combineElements('rain', 'ember') === 'steam'
      && logic.combineElements('ember', 'ember') === null
      && logic.combineElements('brick', 'brick') === 'house');

    // Same hourly seed = same goals for room partners.
    const a = logic.createKindredState(777);
    const b = logic.createKindredState(777);
    check('kindred: same seed = same 3 hourly goals',
      JSON.stringify(a.goals) === JSON.stringify(b.goals)
      && a.goals.length === 3
      && a.goals.every((id) => logic.ELEMENTS[id].tier >= 3));

    // Scoring: new discovery pays, repeat pays nothing, dud counted.
    const st = logic.createKindredState(5);
    const first = logic.kindredCombine(st, 'ember', 'rain');
    const repeat = logic.kindredCombine(st, 'ember', 'rain');
    const dud = logic.kindredCombine(st, 'stone', 'stone');
    check('kindred: discovery scores, repeat/dud do not',
      first.isNew && first.points > 0 && st.score === first.points
      && !repeat.isNew && repeat.points === 0
      && dud.result === null && st.duds === 1
      && st.discovered.includes('steam'));

    // Goal bonus paid once when a goal is discovered.
    const g = logic.createKindredState(11);
    const goalEl = logic.ELEMENTS[g.goals[0]];
    g.discovered = [...new Set([...g.discovered, ...goalEl.recipe])];
    const before = g.score;
    const hit = logic.kindredCombine(g, goalEl.recipe[0], goalEl.recipe[1]);
    check('kindred: hourly goal pays bonus exactly once',
      hit.goal && hit.points >= logic.KINDRED.goalBonus
      && g.score === before + hit.points
      && !logic.kindredCombine(g, goalEl.recipe[0], goalEl.recipe[1]).goal);

    // Hint is always makeable from owned elements and costs points.
    const h = logic.createKindredState(3);
    h.score = 100;
    const hint = logic.kindredHint(h);
    check('kindred: hint names an owned ingredient, costs points',
      hint && h.discovered.includes(hint.ingredient)
      && h.score === 100 - logic.KINDRED.hintCost);

    // Persistent collection merges with primals; progress + share text.
    const p = logic.createKindredState(9, ['steam', 'not-a-real-element']);
    const prog = logic.kindredProgress(p);
    check('kindred: saved collection restored, junk filtered',
      p.discovered.includes('steam') && !p.discovered.includes('not-a-real-element')
      && prog.total === 50 && prog.found === 5);
    check('kindred: share text carries counts and rarest find',
      /Kindred Elements/.test(logic.kindredShareText(p))
      && logic.kindredShareText(p).includes('5/50'));
  }

  /* ---------------- Rulebound ---------------- */
  {
    check('rulebound: 19 rules across 3 escalating tiers',
      logic.RULE_POOL.length === 19
      && [0, 1, 2].every((t) => logic.RULE_POOL.some((r) => r.tier === t)));

    // Same seed = same order + lucky number; tiers never de-escalate.
    const a = logic.createRuleboundState(4242);
    const b = logic.createRuleboundState(4242);
    check('rulebound: same seed = same rule order and lucky number',
      JSON.stringify(a.order.map((r) => r.id)) === JSON.stringify(b.order.map((r) => r.id))
      && a.ctx.lucky === b.ctx.lucky
      && a.ctx.lucky >= 10 && a.ctx.lucky <= 18);
    check('rulebound: rule tiers escalate monotonically',
      a.order.every((r, i) => i === 0 || r.tier >= a.order[i - 1].tier));

    // All rules satisfiable at once (witness phrase, lucky 14).
    const witness = 'Pink Mars cat plum May us ll!77';
    check('rulebound: witness phrase satisfies every rule at once',
      witness.length === 31
      && logic.RULE_POOL.every((r) => r.check(witness, { lucky: 14 })));

    // Live checklist reflects the phrase.
    const st = logic.createRuleboundState(7);
    const empty = logic.evaluatePhrase(st, '');
    check('rulebound: checklist starts with 1 active rule, failing empty',
      empty.length === 1 && empty[0].pass === false);

    // Passing piles on the next rule and scores with time bonus.
    const rule0 = st.order[0];
    const phrases = {
      length8: 'a long enough phrase', digit: 'gate 7', colour: 'pink',
      capital: 'Hello', space: 'two words',
    };
    const out = logic.ruleboundSubmit(st, phrases[rule0.id], 30);
    check('rulebound: pass scores and piles on next rule',
      out.ok && out.gained >= 100 && st.round === 1
      && logic.activeRules(st).length === 2
      && st.timeLeft === logic.roundTime(1));

    // Failing costs a strike; three strikes end the run.
    const s2 = logic.createRuleboundState(7);
    logic.ruleboundSubmit(s2, 'x', 10);
    logic.ruleboundSubmit(s2, 'x', 10);
    const third = logic.ruleboundSubmit(s2, 'x', 10);
    check('rulebound: three strikes slam the gate',
      s2.strikes === 3 && s2.over && !s2.won && third.events.includes('over'));

    // Clearing the whole pool wins with bonus.
    const win = logic.createRuleboundState(99);
    win.ctx.lucky = 14;
    let last;
    for (let i = 0; i < win.order.length; i++) {
      last = logic.ruleboundSubmit(win, witness, 20);
    }
    check('rulebound: satisfying all 19 rules wins the gate',
      win.over && win.won && last.events.includes('won') && win.score > 3000);
    check('rulebound: clock shrinks as rules pile up',
      logic.roundTime(0) === 60 && logic.roundTime(18) === logic.RULEBOUND.minTime);
    check('rulebound: share text carries rules survived and score',
      /Rulebound/.test(logic.ruleboundShareText(win))
      && logic.ruleboundShareText(win).includes('19'));
  }

  /* ---------------- Catalog, gating, registry ---------------- */
  {
    const hub = fs.readFileSync(
      path.join(root, 'client/src/modules/coplay/CoPlayGamesHub.jsx'), 'utf8');
    const entries = [...hub.matchAll(/\{\s*\n\s*id: '([^']+)',([\s\S]*?)\n\s*\}/g)]
      .map((m) => ({ id: m[1], body: m[2] }))
      .filter((e) => e.body.includes("n: '"));
    check('catalog: 32 games listed (30 + 2 wave-5)', entries.length === 32);
    const playable = entries.filter((e) => /\bok: 1/.test(e.body));
    check('catalog: 24 playable (23 + 2 new − 1 gated)', playable.length === 24);
    const gated = entries.filter((e) => !/\bok: 1/.test(e.body));
    check('catalog: 8 gated, none with launchUrl or registry entry',
      gated.length === 8
      && gated.every((e) => !e.body.includes('launchUrl')
        && !registry.isBuiltinGame(e.id)));

    const mosaic = entries.find((e) => e.id === 'mosaic-slide');
    check('gating: mosaic-slide honestly remastering, not playable',
      Boolean(mosaic) && mosaic.body.includes('remaster: 1')
      && !/\bok: 1/.test(mosaic.body)
      && !registry.isBuiltinGame('mosaic-slide')
      && landing.getGameLandingData('mosaic-slide').isPlayable === false
      && hub.includes("'Remastering'"));

    const builtinGame = fs.readFileSync(
      path.join(root, 'client/src/modules/coplay/games/BuiltinGame.jsx'), 'utf8');
    const newGames = {
      'kindred-elements': ['KindredElements.jsx', 'Kindred Elements'],
      'rulebound': ['Rulebound.jsx', 'Rulebound'],
    };
    for (const [id, [file, name]] of Object.entries(newGames)) {
      const entry = entries.find((e) => e.id === id);
      check(`catalog: ${id} listed playable in custom section`,
        Boolean(entry) && /\bok: 1/.test(entry.body)
        && entry.body.includes("s: 'custom'") && entry.body.includes(`n: '${name}'`));
      check(`registry: ${id} built-in and lazy-loaded`,
        registry.isBuiltinGame(id) && builtinGame.includes(`'${id}'`)
        && builtinGame.includes(file) && builtinGame.includes('lazy('));
      const data = landing.getGameLandingData(id, { id, n: name, ok: 1 });
      check(`landing: ${id} has drawn-art detail page`,
        data.id === id && data.title === name && data.isPlayable === true
        && data.howToPlay.length === 3 && data.scenes.length === 4
        && data.scenes[0].image.startsWith('data:image/svg+xml'));
      const src = fs.readFileSync(
        path.join(root, 'client/src/modules/coplay/games', file), 'utf8');
      check(`component: ${file} syncs score, hourly seed, sound, share`,
        src.includes('postGameSync') && src.includes('hourlySeed')
        && src.includes('sfx.') && src.includes('copyResult'));
      const haystack = entry.body.toLowerCase();
      check(`search: typing "${name.toLowerCase()}" finds ${id}`,
        name.toLowerCase().split(/\s+/).every((t) => haystack.includes(t)));
    }

    // Juice retrofit landed on the two kept shallow-but-promising games.
    for (const file of ['CometCatch.jsx', 'EchoTiles.jsx']) {
      const src = fs.readFileSync(
        path.join(root, 'client/src/modules/coplay/games', file), 'utf8');
      check(`juice: ${file} has synth SFX + copyable result`,
        src.includes("from './juice.jsx'") && src.includes('sfx.')
        && src.includes('copyResult'));
    }
    const juice = fs.readFileSync(
      path.join(root, 'client/src/modules/coplay/games/juice.jsx'), 'utf8');
    check('juice: WebAudio synth, particles, persisted mute',
      juice.includes('AudioContext') && juice.includes('ParticleBurst')
      && juice.includes('cogether_muted'));
  }

  console.log(`\ncoplay_wave5_games: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
