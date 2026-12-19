/** Pen Fight 3D: pure physics/turn logic + component wiring checks.
 * Pure Node, no browser, no network. */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}

/** Step physics until the shot settles / round resolves (max ~12 s). */
function runUntilSettled(logic, state) {
  const events = [];
  for (let i = 0; i < 12 * 60 && state.phase === 'rolling'; i++) {
    events.push(...logic.stepPhysics(state, 1 / 60));
  }
  return events;
}

(async () => {
  const root = path.join(__dirname, '..');
  const logic = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/games/penFightLogic.js')).href);
  const { PEN } = logic;

  /* ---------------- flick mapping ---------------- */
  {
    check('flick: tiny drag cancels (null)', logic.flickToVelocity(0.05, 0.02) === null);
    const shot = logic.flickToVelocity(0, 3.2); // pull straight down (toward camera)
    check('flick: slingshot fires opposite the drag at full power',
      shot && shot.vz < -PEN.maxShotSpeed * 0.99 && Math.abs(shot.vx) < 1e-9
      && shot.power === 1);
    const gentle = logic.flickToVelocity(-0.8, 0);
    check('flick: gentle pull = gentle shot, direction preserved',
      gentle && gentle.vx > 0 && gentle.vx < PEN.maxShotSpeed * 0.4 && gentle.power < 0.3);
    const over = logic.flickToVelocity(9, 9);
    check('flick: over-pull is capped at max speed',
      over && Math.hypot(over.vx, over.vz) <= PEN.maxShotSpeed + 1e-9);
  }

  /* ---------------- friction ---------------- */
  {
    const pen = { id: 'player', x: 0, z: 0, angle: 0, vx: 6, vz: 0, w: 4, off: false };
    let prev = logic.penSpeed(pen);
    let monotonic = true;
    for (let i = 0; i < 600 && logic.penSpeed(pen) > 0; i++) {
      logic.applyFriction(pen, 1 / 60);
      if (logic.penSpeed(pen) > prev + 1e-9) monotonic = false;
      prev = logic.penSpeed(pen);
    }
    check('friction: pen decelerates monotonically to a full stop',
      monotonic && pen.vx === 0 && pen.w === 0);
  }

  /* ---------------- collision impulse ---------------- */
  {
    // Head-on: moving pen hits a stationary one, momentum transfers.
    const a = { id: 'player', x: -0.3, z: 0, angle: Math.PI / 2, vx: 5, vz: 0, w: 0, off: false };
    const b = { id: 'opponent', x: 0, z: 0, angle: Math.PI / 2, vx: 0, vz: 0, w: 0, off: false };
    const impact = logic.collidePens(a, b);
    check('collision: impact reported, target launched, attacker slowed',
      impact > 4 && b.vx > 3.5 && a.vx < 1.5);
    check('collision: pens separated to at least one diameter',
      Math.abs(b.x - a.x) >= PEN.penR * 2 - 0.01);

    // Off-centre hit spins the target.
    const c = { id: 'player', x: -0.3, z: 0.85, angle: Math.PI / 2, vx: 5, vz: 0, w: 0, off: false };
    const d = { id: 'opponent', x: 0, z: 0, angle: Math.PI / 2, vx: 0, vz: 0, w: 0, off: false };
    logic.collidePens(c, d);
    check('collision: off-centre hit imparts spin', Math.abs(d.w) > 0.5);

    // Far apart / separating: no impulse.
    const e = { id: 'player', x: -3, z: 0, angle: 0, vx: 5, vz: 0, w: 0, off: false };
    const f = { id: 'opponent', x: 3, z: 0, angle: 0, vx: 0, vz: 0, w: 0, off: false };
    check('collision: distant pens do not interact',
      logic.collidePens(e, f) === 0 && f.vx === 0);
  }

  /* ---------------- table edge ---------------- */
  {
    check('edge: centre inside the desk is safe',
      !logic.isOffTable({ x: PEN.tableHalfW - 0.01, z: 0 }));
    check('edge: centre past any edge falls',
      logic.isOffTable({ x: PEN.tableHalfW + 0.01, z: 0 })
      && logic.isOffTable({ x: 0, z: -PEN.tableHalfD - 0.01 }));
  }

  /* ---------------- turns, rounds, match ---------------- */
  {
    const st = logic.createPenFightState(42);
    check('match: starts on player aim, best of five (first to 3)',
      st.phase === 'aim' && st.turn === 'player' && PEN.winRounds === 3);
    check('match: weak shot rejected', logic.applyShot(st, 0.5, 0) === false
      && st.phase === 'aim');

    // A soft shot that stays on the desk hands the turn over.
    check('turn: legal shot accepted', logic.applyShot(st, 2.2, -0.6) === true);
    check('turn: cannot shoot again while rolling',
      logic.applyShot(st, 5, 0) === false);
    const events = runUntilSettled(logic, st);
    check('turn: settled shot passes turn to opponent',
      st.phase === 'aim' && st.turn === 'opponent'
      && events.includes('turn:opponent'));
  }
  {
    // Knock the rival off: line the pens up and blast through.
    const st = logic.createPenFightState(7);
    st.pens.player = { id: 'player', x: 2.2, z: 0, angle: 0, vx: 0, vz: 0, w: 0, off: false };
    st.pens.opponent = { id: 'opponent', x: 3.6, z: 0, angle: 0, vx: 0, vz: 0, w: 0, off: false };
    logic.applyShot(st, 9, 0);
    const events = runUntilSettled(logic, st);
    check('round: knocking rival off wins the round',
      events.includes('off:opponent') && events.includes('round:player')
      && st.wins.player === 1 && st.phase === 'roundEnd');
    check('score: round win + hits reported for room sync',
      logic.penFightScore(st) >= 100);
  }
  {
    // Suicide flick: shooter flies off alone, rival takes the round.
    const st = logic.createPenFightState(9);
    st.pens.player = { id: 'player', x: 3.4, z: 0, angle: 0, vx: 0, vz: 0, w: 0, off: false };
    st.pens.opponent = { id: 'opponent', x: -3, z: -2, angle: 0, vx: 0, vz: 0, w: 0, off: false };
    logic.applyShot(st, PEN.maxShotSpeed, 0);
    const events = runUntilSettled(logic, st);
    check('round: falling off yourself loses the round',
      events.includes('off:player') && events.includes('round:opponent')
      && st.wins.opponent === 1);
  }
  {
    // Both pens fall (reckless power): shooter loses the round.
    const st = logic.createPenFightState(11);
    st.pens.player = { id: 'player', x: 4.55, z: 0, angle: Math.PI / 2, vx: 0, vz: 0, w: 0, off: false };
    st.pens.opponent = { id: 'opponent', x: 4.85, z: 0.25, angle: Math.PI / 2, vx: 0, vz: 0, w: 0, off: false };
    logic.applyShot(st, PEN.maxShotSpeed, 0);
    const events = runUntilSettled(logic, st);
    check('round: both pens off = shooter loses',
      st.pens.player.off && st.pens.opponent.off
      && events.includes('round:opponent'));
  }
  {
    // Match point: third round win ends the match.
    const st = logic.createPenFightState(13);
    st.wins.player = 2;
    st.pens.player = { id: 'player', x: 2.2, z: 0, angle: 0, vx: 0, vz: 0, w: 0, off: false };
    st.pens.opponent = { id: 'opponent', x: 3.6, z: 0, angle: 0, vx: 0, vz: 0, w: 0, off: false };
    logic.applyShot(st, 9, 0);
    const events = runUntilSettled(logic, st);
    check('match: third round win ends the match (over:player)',
      st.phase === 'over' && events.includes('over:player') && st.wins.player === 3);

    // Reset puts both pens back on the desk for a fresh round.
    const st2 = logic.createPenFightState(15);
    st2.pens.player.off = true;
    logic.resetRound(st2, 'opponent');
    check('round: reset restores pens and sets the starter',
      !st2.pens.player.off && !st2.pens.opponent.off
      && st2.phase === 'aim' && st2.turn === 'opponent'
      && !logic.isOffTable(st2.pens.player) && !logic.isOffTable(st2.pens.opponent));
  }

  /* ---------------- AI opponent ---------------- */
  {
    // AI always produces a legal, capped shot roughly toward the player.
    let legal = true;
    let aimed = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const st = logic.createPenFightState(seed * 31);
      st.turn = 'opponent';
      st.round = 1 + (seed % 5);
      const shot = logic.aiShot(st);
      const speed = Math.hypot(shot.vx, shot.vz);
      if (speed < PEN.minShotSpeed || speed > PEN.maxShotSpeed) legal = false;
      const toPlayer = Math.atan2(
        st.pens.player.z - st.pens.opponent.z,
        st.pens.player.x - st.pens.opponent.x,
      );
      let diff = Math.abs(Math.atan2(shot.vz, shot.vx) - toPlayer);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < 0.45) aimed++;
    }
    check('ai: shots are always legal and power-capped', legal);
    check('ai: usually aims at the player pen', aimed >= 50);

    // A full AI turn through the real physics settles back to the player
    // (or ends the round) — never hangs in 'rolling'.
    const st = logic.createPenFightState(123);
    st.turn = 'opponent';
    const shot = logic.aiShot(st);
    check('ai: shot accepted on its turn', logic.applyShot(st, shot.vx, shot.vz) === true);
    runUntilSettled(logic, st);
    check('ai: turn resolves (aim/roundEnd/over, never stuck rolling)',
      st.phase !== 'rolling');
  }

  /* ---------------- component wiring ---------------- */
  {
    const src = fs.readFileSync(path.join(
      root, 'client/src/modules/coplay/games/PenFight3D.jsx'), 'utf8');
    check('component: three.js like MetroRush, logic + sync imports',
      src.includes("import * as THREE from 'three'")
      && src.includes("from './penFightLogic.js'")
      && src.includes("from './builtinGames.js'")
      && src.includes('postGameSync'));
    check('component: pointer aim covers mouse + touch, no external assets',
      src.includes('pointerdown') && src.includes('pointermove')
      && src.includes('pointerup') && src.includes('touchAction')
      && !/https?:\/\//.test(src));
    check('component: resize handling + renderer cleanup on unmount',
      src.includes('ResizeObserver') && src.includes('cancelAnimationFrame')
      && src.includes('renderer.dispose()') && src.includes('geometry.dispose()'));
    check('component: score HUD, best-of-5 pips, restart',
      src.includes('best of 5') && src.includes('Restart')
      && src.includes('Play again'));
  }

  console.log(`\npen_fight: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
