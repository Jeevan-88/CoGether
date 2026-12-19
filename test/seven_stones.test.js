/** Seven Stones Lagori: pure-logic tests (aim/throw physics, topple,
 * rebuild restack, fielder hits, timer, escalation) + component wiring.
 * Pure Node, no browser, no network. */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}

const step = (L, s, secs, input) => {
  const events = [];
  const n = Math.round(secs * 60);
  for (let i = 0; i < n; i++) events.push(...L.stepLagori(s, 1 / 60, input));
  return events;
};

(async () => {
  const root = path.join(__dirname, '..');
  const L = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/games/sevenStonesLogic.js')).href);
  const { LAGORI } = L;

  /* ---------------- setup & escalation ---------------- */
  {
    const s = L.createLagoriState(42);
    check('setup: 7 stones stacked biggest-to-smallest',
      s.stones.length === 7
      && s.stones.every((st, i) => st.state === 'stacked' && st.id === i)
      && s.stones.every((st, i) => i === 0 || st.w < s.stones[i - 1].w)
      && s.stones[6].y < s.stones[0].y);
    check('setup: round 1 calm, 3 hearts, 3 throws, aim phase',
      s.phase === 'aim' && s.wind === 0 && s.hearts === 3 && s.attempts === 3);

    const c1 = L.roundConfig(1);
    const c3 = L.roundConfig(3);
    const c9 = L.roundConfig(9);
    check('escalation: stack farther, less time, faster/sharper fielder, wind rises',
      c3.stackX > c1.stackX && c9.stackX >= c3.stackX
      && c3.time < c1.time && c9.time >= 26
      && c3.fielderSpeed > c1.fielderSpeed
      && c3.fielderInterval < c1.fielderInterval
      && c3.aimError < c1.aimError
      && c1.windMag === 0 && c3.windMag > 0 && c9.windMag > c3.windMag);
    const windy = L.createLagoriState(7);
    windy.round = 4;
    // force a re-roll of round setup via a fresh state on round 4 path:
    const s4 = L.createLagoriState(7);
    s4.round = 4;
    check('escalation: later rounds carry wind in config',
      L.roundConfig(4).windMag > 0 && windy.cfg.windMag === 0);
  }

  /* ---------------- aiming helpers ---------------- */
  {
    check('aim: tiny drag is no aim', L.aimFromDrag(LAGORI.handX - 4, LAGORI.handY + 4) === null);
    const pulled = L.aimFromDrag(LAGORI.handX - 120, LAGORI.handY + 80);
    check('aim: pull back-left aims up-right with power',
      pulled && pulled.angle > 25 && pulled.angle < 45 && pulled.power > 0.6);
    const maxed = L.aimFromDrag(LAGORI.handX - 400, LAGORI.handY + 400);
    check('aim: angle and power clamp',
      maxed.angle <= LAGORI.maxAngle && maxed.power === 1);
    const s = L.createLagoriState(1);
    L.adjustAim(s, 500, 500);
    check('aim: keyboard adjust clamps too',
      s.aim.angle === LAGORI.maxAngle && s.aim.power === 1);

    const v = L.launchVelocity(30, 0.6);
    check('launch: velocity points right and up, faster with power',
      v.vx > 0 && v.vy < 0
      && L.launchVelocity(30, 1).speed > L.launchVelocity(30, 0.2).speed);

    const calm = L.createLagoriState(3);
    const ptsCalm = L.trajectoryPoints(calm);
    const blown = L.createLagoriState(3);
    blown.wind = 70;
    const ptsWind = L.trajectoryPoints(blown);
    check('trajectory: preview arc rises then falls, wind bends it',
      ptsCalm.length >= 8
      && Math.min(...ptsCalm.map((p) => p.y)) < LAGORI.handY - 30
      && ptsWind[ptsWind.length - 1].x > ptsCalm[ptsCalm.length - 1].x);
  }

  /* ---------------- throw outcomes ---------------- */
  {
    // Default aim topples enough to start the rebuild (first-throw win).
    const s = L.createLagoriState(42);
    const events = [...L.throwBall(s), ...step(L, s, 4)];
    check('throw: default aim knocks 3+ and reaches rebuild',
      events.includes('throw') && events.includes('hit-stack')
      && events.includes('scatter') && events.includes('rebuild')
      && s.phase === 'rebuild' && s.knocked >= LAGORI.knockNeeded);
    check('rebuild: all 7 stones loose, spread and reachable',
      s.stones.every((st) => st.state === 'loose')
      && s.stones.every((st) => st.x >= 246 && st.x <= 652)
      && new Set(s.stones.map((st) => Math.round(st.x / 20))).size >= 5);
    check('rebuild: biggest stone is needed first',
      L.neededStone(s).id === 0 && s.placed === 0 && s.timeLeft > 40);
    check('score: knock points banked', s.score >= s.knocked * 25);
  }
  {
    // A feeble lob misses / barely clips: attempt is spent, stack resets.
    const s = L.createLagoriState(42);
    s.aim = { angle: 68, power: 0.18 };
    L.throwBall(s);
    step(L, s, 5);
    check('throw: weak lob spends an attempt and re-aims',
      s.phase === 'aim' && s.attempts === 2
      && s.stones.every((st) => st.state === 'stacked'));
    // Burn the remaining throws: a heart is lost, round retries.
    for (let i = 0; i < 2; i++) {
      s.aim = { angle: 68, power: 0.18 };
      L.throwBall(s);
      step(L, s, 5);
      step(L, s, 3); // roundEnd -> retry
    }
    check('throw: out of throws costs a heart and retries the round',
      s.hearts === 2 && s.phase === 'aim' && s.round === 1 && s.attempts === 3);
  }

  /* ---------------- full rebuild loop ---------------- */
  {
    const s = L.createLagoriState(42);
    L.throwBall(s);
    step(L, s, 4);
    check('rebuild loop: starts in rebuild', s.phase === 'rebuild');

    // Wrong stone first: refused with a hint.
    const wrong = s.stones[5];
    const wrongEvents = L.tapAt(s, wrong.x, wrong.y - 6);
    check('rebuild: smaller stone refused, biggest first',
      wrongEvents.includes('wrong-stone') && s.player.carrying === null);

    // Tap needed stone (auto-run + pickup), tap circle (auto-run + place),
    // seven times. Keep the fielder from interfering in this drill.
    let guard = 0;
    while (s.phase === 'rebuild' && guard++ < 40) {
      s.fielder.timer = 999;
      s.fielder.mode = 'idle';
      s.timeLeft = Math.max(s.timeLeft, 30);
      const placedBefore = s.placed;
      const carryingBefore = s.player.carrying;
      if (s.player.carrying === null) {
        const need = L.neededStone(s);
        L.tapAt(s, need.x, need.y - 6);
      } else {
        L.tapAt(s, s.stackX, LAGORI.groundY - 40);
      }
      // Step in small slices until the fetch/place lands (not past the
      // round-end banner into the next round).
      for (let i = 0; i < 240 && s.phase === 'rebuild'
        && s.placed === placedBefore && s.player.carrying === carryingBefore; i++) {
        s.fielder.timer = 999;
        L.stepLagori(s, 1 / 60);
      }
    }
    check('rebuild: all 7 restacked wins the round',
      s.placed === 7 && s.cleared === 1 && s.phase === 'roundEnd'
      && s.stones.every((st) => st.state === 'placed'));
    const scoreAfterWin = s.score;
    check('rebuild: win banks time/attempt bonus', scoreAfterWin > 700);
    step(L, s, 3);
    check('rounds: next round starts harder (farther stack, wind)',
      s.round === 2 && s.phase === 'aim'
      && s.stackX > L.roundConfig(1).stackX && s.wind !== 0);
  }

  /* ---------------- fielder, dodge, timer, game over ---------------- */
  {
    const s = L.createLagoriState(42);
    L.throwBall(s);
    step(L, s, 4);
    // Fielder winds up and throws on schedule.
    s.fielder.mode = 'idle';
    s.fielderBall.active = false;
    s.fielder.timer = 0.01;
    const ev = step(L, s, 1.2);
    check('fielder: windup telegraph then throw',
      ev.includes('fielder-windup') && ev.includes('fielder-throw'));

    // A ball arriving at torso height tags the player and drops the stone.
    const need = L.neededStone(s);
    need.state = 'carried';
    s.player.carrying = need.id;
    s.player.invuln = 0;
    s.player.stun = 0;
    s.fielderBall = {
      x: s.player.x + 8, y: s.player.y - 54, vx: -60, vy: 0,
      r: LAGORI.ballR, active: true, spin: 0, trail: [],
    };
    const heartsBefore = s.hearts;
    const hitEv = step(L, s, 0.2);
    check('fielder: torso hit costs a heart and drops the carried stone',
      hitEv.includes('player-hit') && s.hearts === heartsBefore - 1
      && s.player.carrying === null && s.player.stun > 0);

    // Ducking slips the same ball overhead.
    const d = L.createLagoriState(42);
    L.throwBall(d);
    step(L, d, 4);
    d.player.invuln = 0;
    d.fielder.timer = 999;
    d.fielderBall = {
      x: d.player.x + 60, y: d.player.y - 84, vx: -320, vy: -40,
      r: LAGORI.ballR, active: true, spin: 0, trail: [],
    };
    const duckEv = step(L, d, 0.5, { duck: true });
    check('dodge: ducking slips the fielder ball overhead',
      !duckEv.includes('player-hit') && d.hearts === 3 && d.player.duck);

    // Manual run input moves and cancels auto-run.
    const x0 = d.player.x;
    step(L, d, 0.5, { right: true });
    check('dodge: held run input moves the player', d.player.x > x0 + 80);
    check('dodge: jump leaves the ground', (() => {
      const j = L.jumpPlayer(d);
      step(L, d, 0.15);
      return j.includes('jump') && d.player.y < LAGORI.groundY;
    })());

    // Timer expiry costs a heart; last heart ends the run.
    const t = L.createLagoriState(42);
    L.throwBall(t);
    step(L, t, 4);
    t.timeLeft = 0.05;
    const timeEv = step(L, t, 0.3);
    check('timer: expiry costs a heart',
      timeEv.includes('round-fail') && t.hearts === 2);
    const g = L.createLagoriState(42);
    L.throwBall(g);
    step(L, g, 4);
    g.hearts = 1;
    g.timeLeft = 0.05;
    const overEv = step(L, g, 0.3);
    check('game over: last heart ends the run, not yet champion',
      overEv.includes('over') && g.over && g.phase === 'over' && !g.won);
    check('share: text carries rounds and score',
      /Seven Stones Lagori/.test(L.lagoriShareText(g))
      && L.lagoriShareText(g).includes(String(g.score.toLocaleString())));
  }

  /* ---------------- component wiring ---------------- */
  {
    const src = fs.readFileSync(path.join(
      root, 'client/src/modules/coplay/games/SevenStones.jsx'), 'utf8');
    check('component: syncs score via postGameSync from builtinGames',
      src.includes("from './builtinGames.js'") && src.includes('postGameSync'));
    check('component: canvas scene, drag aim, tap rebuild, dodge buttons',
      src.includes('<canvas') && src.includes('aimFromDrag')
      && src.includes('tapAt') && src.includes('holdBtn')
      && src.includes('trajectoryPoints'));
    check('component: cleanup cancels rAF and removes key listeners',
      src.includes('cancelAnimationFrame(raf)')
      && src.includes("removeEventListener('keydown'")
      && src.includes("removeEventListener('keyup'"));
    check('component: hourly seed, sound, share, restart',
      src.includes('hourlySeed') && src.includes('sfx.')
      && src.includes('copyResult') && src.includes('Restart'));
  }

  console.log(`\nseven_stones: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
