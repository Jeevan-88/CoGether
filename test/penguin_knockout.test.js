/** Penguin Knockout: pure physics / AI / match logic.
 * Pure Node, no browser, no network. */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

(async () => {
  const root = path.join(__dirname, '..');
  const logic = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/games/penguinKnockoutLogic.js')).href);
  const {
    PENGUIN, createPenguinMatch, restartPenguinMatch, startPenguinRound,
    stepPenguin, applyDash, collidePenguins, arenaRadiusAt,
    normalizeInput, penguinAiInput, alivePenguins,
  } = logic;

  /* ---------------- roster / setup ---------------- */
  {
    const s = createPenguinMatch(42);
    check('roster: 1 player + 5 named AI with scarves',
      s.penguins.length === 6
      && s.penguins[0].isPlayer
      && s.penguins.slice(1).every((p) => !p.isPlayer && p.name && p.scarf)
      && new Set(s.penguins.map((p) => p.name)).size === 6);
    check('spawn: everyone on the ring, inside the floe, alive',
      s.penguins.every((p) => p.alive
        && Math.abs(Math.hypot(p.x, p.y) - PENGUIN.spawnR) < 0.001
        && Math.hypot(p.x, p.y) < PENGUIN.arenaR));
    const a = createPenguinMatch(7);
    const b = createPenguinMatch(7);
    check('seeded: same seed = same spawns and AI skill',
      JSON.stringify(a.penguins.map((p) => [p.x, p.y, p.skill]))
      === JSON.stringify(b.penguins.map((p) => [p.x, p.y, p.skill])));
  }

  /* ---------------- pure helpers ---------------- */
  {
    check('normalizeInput caps magnitude at 1, keeps analog below',
      near(Math.hypot(...Object.values(normalizeInput(3, 4)).slice(0, 2)), 1)
      && normalizeInput(0.3, 0).x === 0.3
      && normalizeInput(0, 0).mag === 0);
    check('arena: full size through grace, melts, floors at minR',
      arenaRadiusAt(0) === PENGUIN.arenaR
      && arenaRadiusAt(PENGUIN.grace) === PENGUIN.arenaR
      && arenaRadiusAt(PENGUIN.grace + 20) < PENGUIN.arenaR
      && arenaRadiusAt(10000) === PENGUIN.minR);
    let mono = true;
    for (let t = 0; t < 200; t += 2) {
      if (arenaRadiusAt(t + 2) > arenaRadiusAt(t)) mono = false;
    }
    check('arena: radius never grows back', mono);
  }

  /* ---------------- dash ---------------- */
  {
    const s = createPenguinMatch(1);
    const p = s.penguins[0];
    p.vx = 0; p.vy = 0;
    check('dash: impulse in stick direction, cooldown starts',
      applyDash(p, 1, 0) === true
      && near(p.vx, PENGUIN.dashImpulse)
      && p.dashCd === PENGUIN.dashCooldown && p.dashT > 0);
    check('dash: blocked during cooldown',
      applyDash(p, 1, 0) === false);
    p.dashCd = 0; p.vx = 0; p.vy = 0; p.face = Math.PI / 2;
    check('dash: centred stick dashes along facing',
      applyDash(p, 0, 0) === true && p.vy > 300 && Math.abs(p.vx) < 1);
  }

  /* ---------------- collisions ---------------- */
  {
    const s = createPenguinMatch(2);
    const [a, b] = s.penguins;
    a.x = -20; a.y = 0; a.vx = 200; a.vy = 0; a.dashT = 0;
    b.x = 20; b.y = 0; b.vx = -200; b.vy = 0; b.dashT = 0;
    const impact = collidePenguins(a, b);
    check('bump: head-on penguins separate and bounce apart',
      impact > 300 && a.vx < 0 && b.vx > 0
      && Math.hypot(b.x - a.x, b.y - a.y) >= a.r + b.r - 0.001);
    check('bump: no contact = no impact',
      collidePenguins(a, b) === 0);
    // Dashing attacker deals bonus knockback and takes KO credit.
    a.x = -20; a.y = 0; a.vx = 300; a.vy = 0; a.dashT = 0.2;
    b.x = 20; b.y = 0; b.vx = 0; b.vy = 0; b.dashT = 0; b.lastHitBy = -1;
    collidePenguins(a, b);
    check('bump: dash shove launches victim, credits attacker',
      b.vx > 380 && b.lastHitBy === a.id && b.hitTimer > 0 && a.vx < 300);
    check('bump: fallen penguins do not collide',
      (() => { b.alive = false; b.x = a.x; return collidePenguins(a, b) === 0; })());
  }

  /* ---------------- slippery movement ---------------- */
  {
    const s = createPenguinMatch(3);
    restartPenguinMatch(s);
    // Burn the countdown.
    for (let i = 0; i < 200 && s.phase === 'countdown'; i++) stepPenguin(s, 1 / 60, {});
    check('countdown ends in playing + go event path', s.phase === 'playing');
    const p = s.penguins[0];
    p.x = 0; p.y = 0; p.vx = 0; p.vy = 0;
    for (let i = 0; i < 30; i++) stepPenguin(s, 1 / 60, { x: 1, y: 0 });
    const speedAfterPush = Math.hypot(p.vx, p.vy);
    const xAfterPush = p.x;
    for (let i = 0; i < 30; i++) stepPenguin(s, 1 / 60, { x: 0, y: 0 });
    check('ice is slippery: still gliding 0.5s after letting go',
      speedAfterPush > 120 && p.x > xAfterPush + 25 && Math.hypot(p.vx, p.vy) > 40);
    check('survival score ticks up while alive', s.score > 0);
  }

  /* ---------------- AI ---------------- */
  {
    const s = createPenguinMatch(4);
    restartPenguinMatch(s);
    s.phase = 'playing';
    const ai = s.penguins[1];
    // Park the AI near the rim flying outward: it must steer home.
    ai.x = s.arenaR * 0.85; ai.y = 0; ai.vx = 220; ai.vy = 0; ai.dashCd = 5;
    const save = penguinAiInput(s, ai, 1 / 60);
    check('ai: edge panic steers back toward centre', save.x < -0.5);
    ai.dashCd = 0;
    const saveDash = penguinAiInput(s, ai, 1 / 60);
    check('ai: dashes home when about to fly off', saveDash.dash === true && saveDash.x < 0);
    // Safe in the middle: it hunts a rival instead of idling.
    ai.x = 0; ai.y = 0; ai.vx = 0; ai.vy = 0; ai.aiThink = 0;
    s.penguins.forEach((p, i) => { if (i > 1) { p.x = 240; p.y = 240; } });
    s.penguins[2].x = 130; s.penguins[2].y = 0;
    const hunt = penguinAiInput(s, ai, 1 / 60);
    check('ai: hunts the nearest rival', hunt.x > 0.3);
  }

  /* ---------------- KO / round / match flow ---------------- */
  {
    const s = createPenguinMatch(5);
    restartPenguinMatch(s);
    s.phase = 'playing';
    // Dunk everyone except the player; credit one KO to the player.
    s.penguins[1].x = s.arenaR + 80; s.penguins[1].y = 0;
    s.penguins[1].lastHitBy = 0; s.penguins[1].hitTimer = 3;
    for (let i = 2; i < 6; i++) { s.penguins[i].x = s.arenaR + 90; s.penguins[i].y = i * 10; }
    const scoreBefore = s.score;
    const events = stepPenguin(s, 1 / 60, {});
    check('ko: over the edge = out, credited KO pays out',
      events.filter((e) => e.type === 'ko').length === 5
      && s.penguins[0].kos === 1
      && s.score >= scoreBefore + PENGUIN.koPoints);
    check('round: last penguin standing wins + bonus',
      s.phase === 'roundOver' && s.winnerId === 0 && s.penguins[0].wins === 1
      && events.some((e) => e.type === 'roundWin' && e.id === 0)
      && s.score >= scoreBefore + PENGUIN.koPoints + PENGUIN.roundWinBonus);
    // Round-over pause auto-starts the next round with everyone back.
    for (let i = 0; i < 400 && s.phase === 'roundOver'; i++) stepPenguin(s, 1 / 60, {});
    check('round: next round auto-starts, floe restored, all alive',
      s.round === 2 && s.phase === 'countdown'
      && alivePenguins(s).length === 6 && s.arenaR === PENGUIN.arenaR);
    // Two more round wins = match.
    s.penguins[0].wins = PENGUIN.winsToMatch - 1;
    s.phase = 'playing';
    for (let i = 1; i < 6; i++) { s.penguins[i].x = s.arenaR + 90; s.penguins[i].y = 0; }
    const endEvents = stepPenguin(s, 1 / 60, {});
    check('match: reaching winsToMatch crowns the champion',
      s.phase === 'matchOver' && s.championId === 0
      && endEvents.some((e) => e.type === 'matchWin' && e.id === 0));
    restartPenguinMatch(s);
    check('restart: wins/score/KOs wiped, round 1 countdown',
      s.round === 1 && s.score === 0 && s.phase === 'countdown'
      && s.penguins.every((p) => p.wins === 0 && p.kos === 0 && p.alive));
  }

  /* ---------------- timeout ---------------- */
  {
    const s = createPenguinMatch(6);
    restartPenguinMatch(s);
    s.phase = 'playing';
    s.elapsed = PENGUIN.roundTime - 0.01;
    s.penguins.forEach((p, i) => { p.x = i === 3 ? 5 : 90; p.y = i * 8; p.vx = 0; p.vy = 0; });
    stepPenguin(s, 1 / 60, {});
    check('timeout: closest to centre takes the round',
      s.winnerId === 3 && (s.phase === 'roundOver' || s.phase === 'matchOver'));
  }

  /* ---------------- full AI match simulation ---------------- */
  {
    // Idle player, five AI: a champion must emerge, nobody NaNs, and
    // rounds must actually end (no stalemate on the floe).
    const s = createPenguinMatch(2026);
    restartPenguinMatch(s);
    let t = 0;
    let kos = 0;
    while (s.phase !== 'matchOver' && t < 900) {
      const ev = stepPenguin(s, 1 / 60, { x: 0, y: 0, dash: false });
      kos += ev.filter((e) => e.type === 'ko').length;
      t += 1 / 60;
    }
    check('sim: AI match finishes with a champion and real KOs',
      s.phase === 'matchOver' && s.championId >= 0 && kos >= 10 && t < 900);
    check('sim: no NaN positions/velocities after a full match',
      s.penguins.every((p) => [p.x, p.y, p.vx, p.vy].every(Number.isFinite)));
    check('sim: champion really has winsToMatch round wins',
      s.penguins[s.championId].wins >= PENGUIN.winsToMatch);
  }

  /* ---------------- component wiring (source checks) ---------------- */
  {
    const src = fs.readFileSync(path.join(
      root, 'client/src/modules/coplay/games/PenguinKnockout.jsx'), 'utf8');
    check('component: postGameSync from builtinGames, no external assets',
      src.includes("from './builtinGames.js'")
      && src.includes('postGameSync')
      && !/https?:\/\//.test(src)
      && !src.includes('<img'));
    check('component: keyboard + dash + drag + cleanup present',
      src.includes('keydown') && src.includes('removeEventListener')
      && src.includes('cancelAnimationFrame')
      && src.includes('onPointerDown') && src.includes('DASH'));
  }

  console.log(`\npenguin_knockout: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
