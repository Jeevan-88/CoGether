/** Together Overlay quality-tier / feather / fallback tests (pure, no DOM). */
const path = require('path');
const { pathToFileURL } = require('url');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}

(async () => {
  const cam = (f) => pathToFileURL(path.join(__dirname, '..', 'client/src/modules/coplay/camera', f)).href;
  const q = await import(cam('overlayQuality.js'));
  const layout = await import(cam('togetherLayout.js'));
  const gl = await import(cam('glFeatherCompositor.js'));
  const { selectTier, downgradeTier, nextTierOnFrameStats, resolveRenderer, tierParams, collectHints } = q;

  // Tier selection
  check('capable desktop + WebGL2 -> gpu-high',
    selectTier({ webgl2: true, hardwareConcurrency: 8, deviceMemoryGB: 8 }) === 'gpu-high');
  check('low-core phone + WebGL2 -> gpu-low',
    selectTier({ webgl2: true, hardwareConcurrency: 4, deviceMemoryGB: 4, isMobile: true }) === 'gpu-low');
  check('2GB RAM + WebGL2 -> gpu-low',
    selectTier({ webgl2: true, hardwareConcurrency: 8, deviceMemoryGB: 2 }) === 'gpu-low');
  check('no WebGL2 mid device -> canvas2d',
    selectTier({ webgl2: false, hardwareConcurrency: 4, deviceMemoryGB: 4 }) === 'canvas2d');
  check('very weak device -> pip even with WebGL2',
    selectTier({ webgl2: true, hardwareConcurrency: 2, deviceMemoryGB: 2 }) === 'pip');
  check('very weak device no WebGL2 -> pip',
    selectTier({ webgl2: false, hardwareConcurrency: 2, deviceMemoryGB: 1 }) === 'pip');
  check('save-data low-core mobile -> pip',
    selectTier({ webgl2: true, hardwareConcurrency: 4, deviceMemoryGB: 4, isMobile: true, saveData: true }) === 'pip');
  check('unknown hints default mid-range, not punished',
    selectTier({ webgl2: true }) === 'gpu-high' && selectTier({}) === 'canvas2d');
  check('huge stage on mobile -> gpu-low',
    selectTier({ webgl2: true, hardwareConcurrency: 8, deviceMemoryGB: 8, isMobile: true, stagePixels: 2560 * 1440 }) === 'gpu-low');

  // Feather params: monotonic softening with tier, temporal alpha in (0,1]
  check('gpu-high feathers wider than gpu-low',
    tierParams('gpu-high').featherPx > tierParams('gpu-low').featherPx && tierParams('gpu-low').featherPx > 0);
  check('canvas2d/pip have no GPU feather',
    tierParams('canvas2d').featherPx === 0 && tierParams('pip').featherPx === 0);
  check('temporal alpha valid + stronger smoothing on gpu-high',
    tierParams('gpu-high').temporalAlpha < tierParams('gpu-low').temporalAlpha &&
    tierParams('gpu-low').temporalAlpha <= 1 && tierParams('gpu-high').temporalAlpha > 0);
  check('threshold window ordered',
    ['gpu-high', 'gpu-low'].every((t) => tierParams(t).thresholdLow < tierParams(t).thresholdHigh));

  // Fallback resolution
  check('GL failure drops gpu tiers to canvas2d, keeps feather off',
    resolveRenderer('gpu-high', { glFailed: true }).tier === 'canvas2d' &&
    resolveRenderer('gpu-low', { glFailed: true }).renderer === 'canvas2d' &&
    resolveRenderer('gpu-high', { glFailed: true }).featherPx === 0);
  check('healthy gpu tier resolves to webgl2 renderer',
    resolveRenderer('gpu-high').renderer === 'webgl2' && resolveRenderer('gpu-low').renderer === 'webgl2');
  check('pip resolves to pip renderer, no shadows/rim',
    resolveRenderer('pip').renderer === 'pip' && !resolveRenderer('pip').shadows && !resolveRenderer('pip').rimGlow);
  check('unknown tier resolves safely to canvas2d',
    resolveRenderer('ultra-9000').tier === 'canvas2d');

  // Watchdog: downgrade chain, warm-up, floor, never upgrades
  check('downgrade chain gpu-high->gpu-low->canvas2d->pip->null',
    downgradeTier('gpu-high') === 'gpu-low' && downgradeTier('gpu-low') === 'canvas2d' &&
    downgradeTier('canvas2d') === 'pip' && downgradeTier('pip') === null);
  check('watchdog ignores warm-up samples',
    nextTierOnFrameStats('gpu-high', 40, 10) === 'gpu-high');
  check('watchdog downgrades on sustained slow execution',
    nextTierOnFrameStats('gpu-high', 20, 200) === 'gpu-low' &&
    nextTierOnFrameStats('canvas2d', 20, 200) === 'pip');
  check('watchdog floors at pip and never upgrades fast frames',
    nextTierOnFrameStats('pip', 40, 200) === 'pip' &&
    nextTierOnFrameStats('gpu-low', 2, 500) === 'gpu-low');

  // Layout invariants unchanged across tiers (seats ~0.36/0.64, mirror both)
  const stage = { width: 1280, height: 720 };
  const left = layout.computePlacement({
    bounds: { minX: 100, maxX: 300, minY: 80, maxY: 380 },
    videoWidth: 640, videoHeight: 480, stage, seat: 'left',
  });
  const right = layout.computePlacement({
    bounds: { minX: 100, maxX: 300, minY: 80, maxY: 380 },
    videoWidth: 640, videoHeight: 480, stage, seat: 'right',
  });
  check('canonical seats remain 0.36/0.64',
    Math.abs(left.seatCenterX - 1280 * 0.36) < 0.01 && Math.abs(right.seatCenterX - 1280 * 0.64) < 0.01);
  check('mirror-both holds for every seat',
    ['left', 'right', 'center', 'extra-1'].every((s) => layout.orientationFor(s).mirrorX === true));

  // Hints collection
  const hints = collectHints(
    { userAgent: 'Mozilla/5.0 (Linux; Android 13)', hardwareConcurrency: 4, deviceMemory: 3, connection: { saveData: true } },
    { webgl2: true, stagePixels: 921600 },
  );
  check('collectHints reads mobile/saveData/cores/memory',
    hints.isMobile && hints.saveData && hints.hardwareConcurrency === 4 && hints.deviceMemoryGB === 3 && hints.webgl2);

  // Shader sanity: feather taps, temporal blend, mirror, premultiply
  const { TEMPORAL_FRAG, COMPOSITE_FRAG } = gl._shaders;
  check('temporal shader blends prev+current mask with mirror',
    TEMPORAL_FRAG.includes('uPrev') && TEMPORAL_FRAG.includes('uAlpha') && TEMPORAL_FRAG.includes('uMirror'));
  check('composite shader feathers via tap ring + smoothstep + premultiply',
    COMPOSITE_FRAG.includes('uFeatherPx') && COMPOSITE_FRAG.includes('smoothstep') &&
    COMPOSITE_FRAG.includes('rgb * a'));

  console.log(`\nTogether overlay quality: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
