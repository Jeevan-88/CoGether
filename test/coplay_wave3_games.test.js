/** CoPlay Sprint 3 original games: pure-logic + catalog/registry tests.
 * Games: Echo Tiles (memory), Comet Catch (reaction), Mosaic Slide
 * (sliding puzzle), Tide Claim (strategy), Vault Cipher (deduction).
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
    path.join(root, 'client/src/modules/coplay/games/wave3Logic.js')).href);
  const registry = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/games/builtinGames.js')).href);
  const landing = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/gameLandingData.js')).href);

  /* ---------------- Echo Tiles (memory) ---------------- */
  {
    const a = logic.createEchoState(42);
    const b = logic.createEchoState(42);
    check('echo: same seed = same starting sequence',
      JSON.stringify(a.sequence) === JSON.stringify(b.sequence)
      && a.sequence.length === logic.ECHO.startLength
      && a.sequence.every((t) => t >= 0 && t < logic.ECHO.tiles));

    // Perfect play through all rounds wins.
    const win = logic.createEchoState(7);
    let events = [];
    let guard = 0;
    while (!win.over && guard++ < 500) {
      events = logic.echoPress(win, win.sequence[win.inputIndex]);
    }
    check('echo: perfect echo clears all rounds and wins',
      win.won && win.over && events.includes('won')
      && win.round === logic.ECHO.maxRounds);
    check('echo: winning score is substantial', win.score > 2000);
    check('echo: presses after game over are no-ops',
      logic.echoPress(win, 0).length === 0);

    // Wrong presses cost lives; three end the run.
    const lose = logic.createEchoState(9);
    const wrongTile = (lose.sequence[0] + 1) % logic.ECHO.tiles;
    check('echo: wrong tile costs a life and resets input',
      logic.echoPress(lose, wrongTile).includes('wrong')
      && lose.lives === logic.ECHO.lives - 1 && lose.inputIndex === 0);
    logic.echoPress(lose, wrongTile);
    const last = logic.echoPress(lose, wrongTile);
    check('echo: three mistakes end the run',
      lose.over && !lose.won && last.includes('over') && lose.lives === 0);

    // Completing a round grows the sequence by one.
    const grow = logic.createEchoState(3);
    const before = grow.sequence.length;
    for (const tile of [...grow.sequence]) logic.echoPress(grow, tile);
    check('echo: round complete grows sequence and advances round',
      grow.sequence.length === before + 1 && grow.round === 2 && grow.score > 0);
  }

  /* ---------------- Comet Catch (reaction) ---------------- */
  {
    const a = logic.createCometState(123);
    const b = logic.createCometState(123);
    for (let i = 0; i < 200; i++) { logic.stepComet(a, 0.05); logic.stepComet(b, 0.05); }
    check('comet: same seed = same comet shower',
      JSON.stringify(a.targets) === JSON.stringify(b.targets)
      && a.expired === b.expired && a.time === b.time);
    check('comet: comets spawn inside the arena',
      a.targets.every((t) => t.x >= 0 && t.x <= 100 && t.y >= 0 && t.y <= 100));

    // Tap scoring: instant tap beats a late tap; combo adds points.
    const fast = logic.createCometState(5);
    while (!fast.targets.length) logic.stepComet(fast, 0.05);
    const fastGain = logic.cometTap(fast, fast.targets[0].id);
    check('comet: fast tap scores base + speed points',
      fastGain > logic.COMET.basePoints + 50 && fast.hits === 1 && fast.combo === 1);
    check('comet: tapping a missing comet scores nothing',
      logic.cometTap(fast, 99999) === 0 && fast.combo === 1);

    // Untapped comets expire and reset the combo.
    const idle = logic.createCometState(5);
    idle.combo = 4;
    let sawExpired = false;
    for (let i = 0; i < 200 && !sawExpired; i++) {
      sawExpired = logic.stepComet(idle, 0.05).includes('expired');
    }
    check('comet: expired comets reset the combo',
      sawExpired && idle.expired > 0 && idle.combo === 0);

    // Round ends at the duration cap.
    const end = logic.createCometState(5);
    let overEvents = [];
    for (let i = 0; i < 2000 && !end.over; i++) overEvents = logic.stepComet(end, 0.05);
    check('comet: round ends at 45s with targets cleared',
      end.over && end.time === logic.COMET.duration
      && end.targets.length === 0 && overEvents.includes('over'));
  }

  /* ---------------- Mosaic Slide (sliding puzzle) ---------------- */
  {
    const board = logic.createMosaicBoard(2026);
    check('mosaic: scramble is a permutation of 0-8, not solved',
      [...board].sort().join('') === '012345678' && !logic.mosaicIsSolved(board));
    check('mosaic: same seed = same scramble for the room',
      JSON.stringify(board) === JSON.stringify(logic.createMosaicBoard(2026)));
    // 3x3 solvability: inversion count of tiles (blank ignored) is even.
    const inversions = (bd) => {
      const tiles = bd.filter(Boolean);
      let n = 0;
      for (let i = 0; i < tiles.length; i++) {
        for (let j = i + 1; j < tiles.length; j++) if (tiles[i] > tiles[j]) n++;
      }
      return n;
    };
    check('mosaic: scrambles are always solvable (even inversions)',
      [1, 2, 3, 42, 777, 31337].every(
        (seed) => inversions(logic.createMosaicBoard(seed)) % 2 === 0));

    const solved = logic.mosaicSolvedBoard();
    check('mosaic: solved board detected, 8 tiles home',
      logic.mosaicIsSolved(solved) && logic.mosaicHomeCount(solved) === 8);
    // Only neighbours of the blank can slide.
    const movable = logic.mosaicMovable(solved); // blank bottom-right
    check('mosaic: only blank neighbours can slide',
      movable.length === 2 && logic.mosaicSlide(solved, 0) === null);
    const slid = logic.mosaicSlide(solved, movable[0]);
    check('mosaic: slide swaps tile into blank without mutating input',
      slid[8] === solved[movable[0]] && slid[movable[0]] === 0
      && logic.mosaicIsSolved(solved));
    check('mosaic: sliding back re-solves',
      logic.mosaicIsSolved(logic.mosaicSlide(slid, 8)));
    check('mosaic: fewer moves/time scores more when solved',
      logic.mosaicScore(30, 60, true) > logic.mosaicScore(80, 300, true)
      && logic.mosaicScore(80, 300, true) >= 600);
    check('mosaic: live score rewards tiles home',
      logic.mosaicScore(10, 30, false, 6) > logic.mosaicScore(10, 30, false, 2));
  }

  /* ---------------- Tide Claim (strategy) ---------------- */
  {
    const board = logic.createTideBoard();
    check('tide: opening board has 2 discs each',
      logic.tideCounts(board)[1] === 2 && logic.tideCounts(board)[2] === 2);
    const moves = logic.tideLegalMoves(board, 1);
    check('tide: opening player has 4 legal moves, each flipping 1',
      moves.size === 4 && [...moves.values()].every((f) => f.length === 1));
    check('tide: illegal move rejected',
      logic.tideApply(board, 0, 1) === null && logic.tideApply(board, 14, 1) === null);

    const [firstMove] = moves.keys();
    const applied = logic.tideApply(board, firstMove, 1);
    check('tide: move places disc and flips the sandwiched rival',
      applied.board[firstMove] === 1
      && logic.tideCounts(applied.board)[1] === 4
      && logic.tideCounts(applied.board)[2] === 1
      && logic.tideCounts(board)[1] === 2); // input untouched
    check('tide: game not over after opening move',
      logic.tideResult(applied.board) === null);

    // AI takes a corner when offered one.
    const cornerBoard = Array(36).fill(0);
    cornerBoard[1] = 1; cornerBoard[2] = 2; // AI (2) can play index 0
    cornerBoard[7] = 1; cornerBoard[14] = 2;
    check('tide: AI claims an available corner',
      logic.tideAiMove(cornerBoard, 2, () => 0) === 0);
    check('tide: AI passes when it has no move',
      logic.tideAiMove(Array(36).fill(1), 2, () => 0) === -1);

    // Full board resolves to the majority; AI self-play terminates.
    const full = Array(36).fill(1); full[0] = 2;
    check('tide: full board majority wins',
      logic.tideResult(full).winner === 1);
    let b = logic.createTideBoard();
    let turn = 1, guard = 0;
    while (!logic.tideResult(b) && guard++ < 100) {
      const move = logic.tideAiMove(b, turn, logic.mulberry32(guard * 17 + turn));
      if (move >= 0) b = logic.tideApply(b, move, turn).board;
      turn = turn === 1 ? 2 : 1;
    }
    const result = logic.tideResult(b);
    check('tide: AI self-play game completes with a result',
      Boolean(result) && result.counts[1] + result.counts[2] > 20);
  }

  /* ---------------- Vault Cipher (deduction) ---------------- */
  {
    check('vault: same seed = same code for the room',
      JSON.stringify(logic.createVaultCode(99))
      === JSON.stringify(logic.createVaultCode(99)));
    check('vault: code is 4 digits in 1-6',
      logic.createVaultCode(99).length === 4
      && logic.createVaultCode(99).every((d) => d >= 1 && d <= 6));
    check('vault: exact guess pegs',
      JSON.stringify(logic.vaultEvaluate([1, 2, 3, 4], [1, 2, 3, 4]))
      === JSON.stringify({ exact: 4, present: 0 }));
    check('vault: all misplaced pegs',
      JSON.stringify(logic.vaultEvaluate([1, 2, 3, 4], [4, 3, 2, 1]))
      === JSON.stringify({ exact: 0, present: 4 }));
    check('vault: repeated digits counted once each',
      JSON.stringify(logic.vaultEvaluate([1, 1, 2, 3], [1, 2, 2, 2]))
      === JSON.stringify({ exact: 2, present: 0 }));
    check('vault: no overlap pegs',
      JSON.stringify(logic.vaultEvaluate([1, 1, 1, 1], [2, 2, 2, 2]))
      === JSON.stringify({ exact: 0, present: 0 }));

    const win = logic.createVaultState(11);
    const fb = logic.vaultGuess(win, [...win.code]);
    check('vault: guessing the code wins immediately',
      fb.exact === 4 && win.won && win.over && logic.vaultScore(win) >= 1000);

    const lose = logic.createVaultState(11);
    const wrong = lose.code.map((d) => (d % 6) + 1);
    for (let i = 0; i < logic.VAULT.maxAttempts; i++) logic.vaultGuess(lose, wrong);
    check('vault: eight wrong tries lock the vault',
      lose.over && !lose.won && lose.attempts.length === 8);
    check('vault: guesses after game over rejected',
      logic.vaultGuess(lose, wrong) === null);
    check('vault: invalid guesses rejected without using a try',
      logic.vaultGuess(logic.createVaultState(1), [1, 2, 3]) === null
      && logic.vaultGuess(logic.createVaultState(1), [0, 2, 3, 4]) === null
      && logic.vaultGuess(logic.createVaultState(1), [1, 2, 3, 7]) === null);
    const slowWin = logic.createVaultState(11);
    logic.vaultGuess(slowWin, wrong);
    logic.vaultGuess(slowWin, [...slowWin.code]);
    check('vault: faster crack scores more than slower crack',
      logic.vaultScore(win) > logic.vaultScore(slowWin));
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

    // mosaic-slide gated in Sprint 4 quality audit (remastering) —
    // its logic tests above stay; catalog/registry checks moved to
    // test/coplay_wave5_games.test.js gating assertions.
    const newGames = {
      'echo-tiles': ['EchoTiles.jsx', 'Echo Tiles'],
      'comet-catch': ['CometCatch.jsx', 'Comet Catch'],
      'tide-claim': ['TideClaim.jsx', 'Tide Claim'],
      'vault-cipher': ['VaultCipher.jsx', 'Vault Cipher'],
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
        && builtinGame.includes(file));
      const data = landing.getGameLandingData(id, { id, n: name, ok: 1 });
      check(`landing: ${id} has its own detail page data`,
        data.id === id && data.title === name && data.isPlayable === true
        && data.howToPlay.length === 3);
      const src = fs.readFileSync(
        path.join(root, 'client/src/modules/coplay/games', file), 'utf8');
      check(`component: ${file} syncs score to the room`,
        src.includes('postGameSync'));
      // Search-by-typing: every word of the name appears in the entry the
      // hub's token search scans (name/description/id/categories).
      const haystack = entry.body.toLowerCase();
      check(`search: typing "${name.toLowerCase()}" finds ${id}`,
        name.toLowerCase().split(/\s+/).every((t) => haystack.includes(t)));
    }
    check('registry: earlier built-ins still registered',
      ['ttt', 'lantern-dash', 'monsoon-circuit', 'prism-pop',
        'last-lighthouse', 'quad-line'].every((id) => registry.isBuiltinGame(id)));
  }

  console.log(`\nCoPlay wave 3 games: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
