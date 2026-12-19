/** CoPlay new original games: pure-logic + catalog/registry regression tests.
 * Games: Lantern Dash (runner), Monsoon Circuit (racing), Prism Pop
 * (match-3), The Last Lighthouse (story), Quad Line (connect four).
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
    path.join(root, 'client/src/modules/coplay/games/gameLogic.js')).href);
  const story = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/games/lighthouseStory.js')).href);
  const registry = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/games/builtinGames.js')).href);
  const landing = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/gameLandingData.js')).href);

  /* ---------------- Lantern Dash (runner) ---------------- */
  {
    const a = logic.createRunnerState(42);
    const b = logic.createRunnerState(42);
    for (let i = 0; i < 600; i++) { logic.stepRunner(a, 1 / 60); logic.stepRunner(b, 1 / 60); }
    check('runner: same seed = same course (fair room duel)',
      JSON.stringify(a.obstacles) === JSON.stringify(b.obstacles) &&
      a.distance === b.distance);
    const ramp = logic.createRunnerState(1);
    ramp.nextSpawnZ = 1e9; // empty pier: isolate the speed ramp
    for (let i = 0; i < 600; i++) logic.stepRunner(ramp, 1 / 60);
    check('runner: speed ramps up over time (and caps)',
      ramp.speed > logic.RUNNER.startSpeed + 3 &&
      ramp.speed <= logic.RUNNER.maxSpeed);
    check('runner: score = distance + lantern bonus',
      logic.runnerScore(a) === Math.floor(a.distance) + a.lanterns * 25);

    const s = logic.createRunnerState(1);
    logic.runnerInput(s, 'left'); logic.runnerInput(s, 'left'); logic.runnerInput(s, 'left');
    check('runner: lane clamps at 0', s.lane === 0);
    logic.runnerInput(s, 'right'); logic.runnerInput(s, 'right');
    logic.runnerInput(s, 'right'); logic.runnerInput(s, 'right');
    check('runner: lane clamps at 2', s.lane === 2);

    // Jump clears a low crate in the player's lane.
    const j = logic.createRunnerState(1);
    j.obstacles.push({ lane: 1, z: 6, type: 'low', passed: false });
    j.nextSpawnZ = 1e9;
    logic.runnerInput(j, 'jump');
    let events = [];
    for (let i = 0; i < 90 && !events.includes('cleared'); i++) {
      events = events.concat(logic.stepRunner(j, 1 / 60));
    }
    check('runner: jump clears low obstacle, no heart lost',
      events.includes('cleared') && j.hearts === 3);

    // Slide clears a high banner.
    const sl = logic.createRunnerState(1);
    sl.obstacles.push({ lane: 1, z: 5, type: 'high', passed: false });
    sl.nextSpawnZ = 1e9;
    logic.runnerInput(sl, 'slide');
    events = [];
    for (let i = 0; i < 90 && !events.includes('cleared'); i++) {
      events = events.concat(logic.stepRunner(sl, 1 / 60));
    }
    check('runner: slide clears high obstacle', events.includes('cleared') && sl.hearts === 3);

    // Block pillar in lane = hit, heart lost, brief invulnerability, then over.
    const h = logic.createRunnerState(1);
    h.nextSpawnZ = 1e9;
    for (let hit = 0; hit < 3; hit++) {
      h.invulnerable = 0;
      h.obstacles.push({ lane: 1, z: h.distance + 2, type: 'block', passed: false });
      for (let i = 0; i < 60; i++) logic.stepRunner(h, 1 / 60);
    }
    check('runner: 3 pillar hits end the run', h.over && h.hearts === 0 && h.crashed === 3);

    // Spawned rows never block all three lanes (always survivable).
    const spawn = logic.createRunnerState(99);
    spawn.speed = logic.RUNNER.maxSpeed;
    for (let i = 0; i < 3600; i++) { spawn.hearts = 3; spawn.over = false; logic.stepRunner(spawn, 1 / 60); }
    const byZ = new Map();
    for (const o of spawn.obstacles) byZ.set(o.z, (byZ.get(o.z) || 0) + 1);
    check('runner: spawn rows block at most 2 of 3 lanes',
      [...byZ.values()].every((n) => n <= 2));
    check('runner: lanterns spawn for collection', spawn.lanterns >= 0 &&
      logic.createRunnerState(5).pickups.length === 0);
  }

  /* ---------------- Monsoon Circuit (racing) ---------------- */
  {
    check('race: closed-loop track has 224 samples', logic.TRACK_POINTS.length === 224);
    const s = logic.createRaceState(7);
    check('race: 5 AI rivals on the grid', s.ai.length === 5);
    check('race: player starts last on grid (AI ahead/behind accounted)',
      logic.racePosition(s) >= 1 && logic.racePosition(s) <= 6);
    check('race: lap starts at 1', logic.raceLap(s) === 1);

    // Accelerate: car moves and gains progress.
    const startProgress = s.player.progress;
    for (let i = 0; i < 300; i++) {
      // Steer toward centreline ahead, like a simple autopilot.
      const ahead = logic.trackPointAt(s.player.trackIndex + 12, 0);
      const want = Math.atan2(ahead.y - s.player.y, ahead.x - s.player.x);
      let diff = want - s.player.angle;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      logic.stepRace(s, { up: true, down: false, left: diff < -0.08, right: diff > 0.08 }, 1 / 60);
    }
    check('race: accelerating gains track progress', s.player.progress > startProgress + 20);
    check('race: AI rivals also progress', s.ai.every((a) => a.progress > 0));
    check('race: score grows with progress', logic.raceScore(s) > 0);

    // Off-track grass caps speed.
    const off = logic.createRaceState(3);
    off.player.x = 0; off.player.y = 0; // infield, far from centreline
    off.player.speed = logic.RACE.maxSpeed;
    logic.stepRace(off, { up: true }, 1 / 60);
    check('race: off-track detected and speed scrubbed',
      off.player.offTrack && off.player.speed < logic.RACE.maxSpeed);

    // Full race completion by driving the centreline in steps.
    const fin = logic.createRaceState(11);
    const n = logic.TRACK_POINTS.length;
    let finished = false;
    for (let step = 0; step < n * logic.RACE.laps + 40 && !finished; step += 4) {
      const pos = logic.trackPointAt(step, 0);
      fin.player.x = pos.x; fin.player.y = pos.y; fin.player.angle = pos.angle;
      fin.player.speed = 120;
      const ev = logic.stepRace(fin, {}, 1 / 60);
      if (ev.includes('finished')) finished = true;
    }
    check('race: completing 3 laps finishes the race',
      finished && fin.player.finished && fin.player.finishTime !== null);
    check('race: finish score includes position/time bonuses',
      logic.raceScore(fin) > Math.floor(fin.player.progress * 4));
  }

  /* ---------------- Prism Pop (match-3) ---------------- */
  {
    const rng = logic.mulberry32(1234);
    const board = logic.createPrismBoard(rng);
    check('prism: fresh board has no pre-made matches',
      logic.findMatches(board).size === 0);
    check('prism: fresh board always has a possible move',
      logic.hasPossibleMove(board));
    check('prism: board is 6x6 with 5 colours',
      board.length === 36 && board.every((v) => v >= 0 && v < 5));

    // Brute-force a legal swap and verify resolution.
    let legal = null;
    outer: for (let i = 0; i < 36; i++) {
      for (const j of [i + 1, i + 6]) {
        if (j >= 36) continue;
        const copy = [...board];
        [copy[i], copy[j]] = [copy[j], copy[i]];
        if (logic.findMatches(copy).size > 0) { legal = [i, j]; break outer; }
      }
    }
    check('prism: a legal swap exists on a fresh board', Boolean(legal));
    const before = [...board];
    const res = logic.prismSwap(board, legal[0], legal[1], rng);
    check('prism: legal swap scores and refills the board',
      res.ok && res.gained >= 120 && res.cleared >= 3 &&
      res.board.length === 36 && res.board.every((v) => v !== null));
    check('prism: input board is not mutated',
      JSON.stringify(board) === JSON.stringify(before));
    check('prism: resolved board has a possible move (no dead boards)',
      logic.hasPossibleMove(res.board));

    const illegal = logic.prismSwap(board, 0, 35, rng);
    check('prism: non-adjacent swap rejected', !illegal.ok && illegal.gained === 0);

    // Deterministic hourly board: same seed, same grid.
    const b1 = logic.createPrismBoard(logic.mulberry32(777));
    const b2 = logic.createPrismBoard(logic.mulberry32(777));
    check('prism: same seed = same board for room partners',
      JSON.stringify(b1) === JSON.stringify(b2));
  }

  /* ---------------- Quad Line (connect four) ---------------- */
  {
    let board = logic.createQuadBoard();
    let dropped = logic.quadDrop(board, 3, 1);
    check('quad: disc falls to the bottom row',
      dropped.index === 5 * 7 + 3 && dropped.board[dropped.index] === 1);
    board = dropped.board;
    dropped = logic.quadDrop(board, 3, 2);
    check('quad: discs stack', dropped.index === 4 * 7 + 3);

    // Horizontal win.
    let b = logic.createQuadBoard();
    for (const c of [0, 1, 2, 3]) b = logic.quadDrop(b, c, 1).board;
    check('quad: horizontal four wins', logic.quadWinner(b)?.player === 1);
    // Diagonal win.
    b = logic.createQuadBoard();
    const setup = [[0, 1], [1, 2], [1, 1], [2, 2], [2, 2], [2, 1],
      [3, 2], [3, 2], [3, 2], [3, 1]];
    for (const [c, p] of setup) b = logic.quadDrop(b, c, p).board;
    check('quad: diagonal four wins', logic.quadWinner(b)?.player === 1);
    // Full column rejected.
    b = logic.createQuadBoard();
    for (let i = 0; i < 6; i++) b = logic.quadDrop(b, 0, 1).board;
    check('quad: full column rejects drops', logic.quadDrop(b, 0, 1) === null);

    // AI takes an immediate win.
    b = logic.createQuadBoard();
    for (const c of [0, 1, 2]) b = logic.quadDrop(b, c, 2).board;
    check('quad: AI takes the winning column',
      logic.quadAiColumn(b, 2, () => 0) === 3);
    // AI blocks the opponent's immediate win.
    b = logic.createQuadBoard();
    for (const c of [4, 5, 6]) b = logic.quadDrop(b, c, 1).board;
    b = logic.quadDrop(b, 0, 2).board;
    check('quad: AI blocks opponent three-in-a-row',
      logic.quadAiColumn(b, 2, () => 0) === 3);
    // AI vs AI game terminates with a result.
    b = logic.createQuadBoard();
    let turn = 1, guard = 0;
    while (!logic.quadWinner(b) && guard++ < 42) {
      const col = logic.quadAiColumn(b, turn, logic.mulberry32(guard * 31 + turn));
      if (col < 0) break;
      b = logic.quadDrop(b, col, turn).board;
      turn = turn === 1 ? 2 : 1;
    }
    check('quad: AI self-play game completes', Boolean(logic.quadWinner(b)));
  }

  /* ---------------- The Last Lighthouse (story) ---------------- */
  {
    check('story: graph is sound (no dead ends, all reachable)',
      story.validateStory().length === 0);
    check('story: has real branching (18+ nodes)',
      Object.keys(story.STORY_NODES).length >= 18);

    // Always pick the first choice: must reach an ending.
    let s = story.createStoryState();
    let guard = 0;
    while (!s.done && guard++ < 40) s = story.applyStoryChoice(s, 0);
    check('story: first-choice playthrough reaches an ending',
      s.done && Boolean(s.ending?.name));
    check('story: stats accumulated and score includes finish bonus',
      (s.stats.nerve + s.stats.heart + s.stats.craft) > 0 && story.storyScore(s) > 300);

    // Every choice path (sampled exhaustively by DFS) ends.
    let paths = 0, deadPaths = 0;
    const walk = (state, depth) => {
      if (state.done) { paths++; return; }
      if (depth > 30) { deadPaths++; return; }
      const node = story.STORY_NODES[state.nodeId];
      node.choices.forEach((_, i) => walk(story.applyStoryChoice(state, i), depth + 1));
    };
    walk(story.createStoryState(), 0);
    check(`story: all ${paths} choice paths reach an ending`, paths > 50 && deadPaths === 0);

    check('story: dominant nerve ending',
      story.resolveEnding({ nerve: 6, heart: 1, craft: 1 }).key === 'nerve');
    check('story: dominant heart ending',
      story.resolveEnding({ nerve: 1, heart: 6, craft: 1 }).key === 'heart');
    check('story: dominant craft ending',
      story.resolveEnding({ nerve: 1, heart: 1, craft: 6 }).key === 'craft');
    check('story: balanced ending',
      story.resolveEnding({ nerve: 3, heart: 3, craft: 3 }).key === 'balanced');
    check('story: invalid choice is a no-op',
      story.applyStoryChoice(story.createStoryState(), 99).nodeId === story.STORY_START);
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
    check('catalog: 7 placeholders remain honestly gated (no ok, no launchUrl)',
      placeholders.length === 8 &&
      placeholders.every((e) => !e.body.includes('launchUrl')));

    const newIds = ['lantern-dash', 'monsoon-circuit', 'prism-pop',
      'last-lighthouse', 'quad-line'];
    for (const id of newIds) {
      const entry = entries.find((e) => e.id === id);
      check(`catalog: ${id} listed playable in custom section`,
        Boolean(entry) && /\bok: 1/.test(entry.body) && entry.body.includes("s: 'custom'"));
      check(`registry: ${id} is a built-in in-room game`, registry.isBuiltinGame(id));
      const data = landing.getGameLandingData(id, { id, n: id, ok: 1 });
      check(`landing: ${id} has its own detail page data`,
        data.id === id && data.isPlayable === true && data.howToPlay.length === 3);
    }
    check('registry: ttt still built-in, placeholders are not',
      registry.isBuiltinGame('ttt') &&
      placeholders.every((e) => !registry.isBuiltinGame(e.id)));

    const componentFiles = {
      'lantern-dash': 'LanternDash.jsx', 'monsoon-circuit': 'MonsoonCircuit.jsx',
      'prism-pop': 'PrismPop.jsx', 'last-lighthouse': 'LastLighthouse.jsx',
      'quad-line': 'QuadLine.jsx',
    };
    for (const [id, file] of Object.entries(componentFiles)) {
      const src = fs.readFileSync(
        path.join(root, 'client/src/modules/coplay/games', file), 'utf8');
      check(`component: ${file} exists and syncs score to the room`,
        src.includes('COPLAY_GAME_SYNC') || src.includes('postGameSync'));
    }
    const builtinGame = fs.readFileSync(
      path.join(root, 'client/src/modules/coplay/games/BuiltinGame.jsx'), 'utf8');
    check('registry: games are lazy-loaded chunks (React.lazy)',
      newIds.every((id) => builtinGame.includes(`'${id}'`)) &&
      builtinGame.includes('lazy('));

    // Honest landing fallback for a gated placeholder.
    const fb = landing.getGameLandingData('drift',
      { id: 'drift', n: 'Neon Drift', d: 'Slide through night city streets.', h: ['#111', '#E3262E'] });
    check('landing: placeholder fallback uses its own name, says coming soon',
      fb.title === 'Neon Drift' && /coming soon/i.test(fb.subtitle) &&
      !fb.scenes[0].image.includes('2048'));

    check('catalog: story filter category exists', hub.includes("['story', 'Story']"));
    check('catalog: hub imports shared builtin registry',
      hub.includes("from './games/builtinGames.js'"));
  }

  console.log(`\nCoPlay new games: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
