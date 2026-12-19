/** CoPlay Wave 1 regression tests: merge compositor wiring + catalog guards.
 * Pure Node with canvas/DOM stubs; no browser, no network. */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}

// --- Minimal canvas stubs -------------------------------------------------
const allCtxs = [];
function fakeCtx() {
  const ctx = {
    scaleCalls: [], drawCalls: [],
    save() {}, restore() {}, clearRect() {}, beginPath() {}, ellipse() {},
    fill() {}, stroke() {}, fillRect() {}, fillText() {}, roundRect() {},
    translate() {},
    scale(x, y) { ctx.scaleCalls.push([x, y]); },
    drawImage(...args) { ctx.drawCalls.push(args); },
    createLinearGradient() { return { addColorStop() {} }; },
  };
  allCtxs.push(ctx);
  return ctx;
}
function fakeCanvas(width = 640, height = 360) {
  const ctx = fakeCtx();
  return { width, height, getContext: () => ctx, ctx };
}
global.window = { Image: class { constructor() { this.complete = false; this.naturalWidth = 0; } } };
global.document = { createElement: () => fakeCanvas(0, 0) };

(async () => {
  const root = path.join(__dirname, '..');
  const { MergeCompositor } = await import(
    pathToFileURL(path.join(root, 'client/src/modules/coplay/camera/MergeCompositor.js')).href
  );

  const canvas = fakeCanvas(1280, 720);
  const comp = new MergeCompositor(canvas, {});
  const video = { readyState: 4, videoWidth: 640, videoHeight: 480 };
  const mask = { width: 640, height: 480 };
  // Local user 'zoe' joins first; partner 'amy' second. Canonical seats
  // must put amy LEFT and zoe RIGHT on BOTH screens (not "me first").
  comp.updateParticipant('local', {
    video, maskCanvas: mask, isLocal: true, name: 'zoe', seatKey: 'zoe',
    bounds: { detected: true, minX: 200, maxX: 440, minY: 40, maxY: 440 },
  });
  comp.updateParticipant('peer-1', {
    video, maskCanvas: mask, isLocal: false, name: 'amy', seatKey: 'amy',
    bounds: { detected: true, minX: 240, maxX: 400, minY: 120, maxY: 420 },
  });
  for (let i = 0; i < 30; i++) comp.render(); // settle opacity + dest lerp

  const zoe = comp.participants.get('local');
  const amy = comp.participants.get('peer-1');
  check('canonical seats: amy left, local zoe right', amy.seat === 'left' && zoe.seat === 'right');
  check('bounds placement active for both', Boolean(amy.currentDest && zoe.currentDest));
  const centre = (p) => p.currentDest.x + p.currentDest.width / 2;
  check('left person renders left of right person', centre(amy) < centre(zoe));
  check('seats near 0.36/0.64 of stage',
    Math.abs(centre(amy) - 1280 * 0.36) < 90 && Math.abs(centre(zoe) - 1280 * 0.64) < 90);
  // Mirror BOTH: each cutout buffer mirrors video + mask (2 scale(-1,1)
  // per participant per render).
  const mirrorScales = allCtxs.reduce(
    (n, c) => n + c.scaleCalls.filter(([x, y]) => x === -1 && y === 1).length, 0);
  check('both feeds mirrored (video+mask, both people)', mirrorScales >= 4);

  // Fallback: no bounds -> legacy placement, no crash, dest cleared.
  comp.updateParticipant('local', {
    video, maskCanvas: mask, isLocal: true, name: 'zoe', seatKey: 'zoe', bounds: null,
  });
  zoe.bounds = null; // updateParticipant keeps last bounds; force fallback path
  comp.render();
  check('missing bounds falls back without crash', zoe.currentDest === null);

  // --- Catalog guards -------------------------------------------------------
  const hub = fs.readFileSync(
    path.join(root, 'client/src/modules/coplay/CoPlayGamesHub.jsx'), 'utf8');
  const entries = [...hub.matchAll(/\{\s*\n\s*id: '([^']+)',([\s\S]*?)\n\s*\}/g)]
    .map((m) => ({ id: m[1], body: m[2] }))
    .filter((e) => e.body.includes("n: '"));
  check('catalog parsed (25 games)', entries.length === 25);
  const playable = entries.filter((e) => /\bok: 1/.test(e.body));
  check('18 playable games', playable.length === 18);
  for (const g of playable) {
    const url = g.body.match(/launchUrl: '([^']+)'/)?.[1];
    if (!url) {
      // Built-in in-room games: must be in the shared registry with a
      // lazy-loaded component (ttt + the 10 original built-ins).
      const registry = fs.readFileSync(
        path.join(root, 'client/src/modules/coplay/games/builtinGames.js'), 'utf8');
      const lazyRegistry = fs.readFileSync(
        path.join(root, 'client/src/modules/coplay/games/BuiltinGame.jsx'), 'utf8');
      check(`${g.id} playable via built-in component`,
        registry.includes(`'${g.id}'`) && lazyRegistry.includes(`'${g.id}'`));
    } else {
      const file = path.join(root, 'client/public', url.split('?')[0]);
      check(`${g.id} launchUrl exists on disk`, Boolean(url) && fs.existsSync(file));
    }
  }
  const placeholders = entries.filter((e) => !/\bok: 1/.test(e.body));
  check('placeholders have no launchUrl to open broken rooms',
    placeholders.every((e) => !e.body.includes('launchUrl')));
  check('launch guard + deep-link guard use isPlayableGame',
    hub.includes('isPlayableGame(g)') && hub.includes('isPlayableGame(game)'));
  check('search is tokenised over name/desc/id/categories',
    hub.includes('tokens.every') && hub.includes('isSearching'));

  console.log(`\nCoPlay merge+catalog: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => { console.error(err); process.exit(1); });
