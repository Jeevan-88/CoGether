/**
 * overlayQuality.js — pure performance-tier logic for the Together Overlay.
 *
 * No DOM, no React: unit-testable in Node (test/together_overlay_quality.test.js).
 * MergeCompositor feeds it device hints + observed frame times and renders
 * according to the returned tier. Layout/orientation math (togetherLayout.js)
 * is NOT touched by tiers: canonical seats (~0.36/0.64) and mirror-both hold
 * at every tier, including the PiP fallback.
 *
 * Tiers, best → cheapest:
 *  - 'gpu-high'  WebGL2 feathered mask (wide feather, temporal smoothing)
 *  - 'gpu-low'   WebGL2 feathered mask (narrow feather, lighter temporal)
 *  - 'canvas2d'  legacy Canvas2D destination-in cutout (Wave 1 path)
 *  - 'pip'       no segmentation composite: plain mirrored video tiles in
 *                the canonical seats (low-end phone graceful degradation)
 */

export const OVERLAY_TIERS = ['gpu-high', 'gpu-low', 'canvas2d', 'pip'];

/**
 * Feather / temporal parameters per tier.
 * featherPx: mask-edge feather radius in video pixels (shader taps).
 * temporalAlpha: weight of the CURRENT mask frame in the GPU temporal EMA
 *   (1 = no smoothing). MaskProcessor already smooths on CPU, so GPU alpha
 *   stays modest to avoid double-smoothing lag on fast leans.
 * thresholdLow/High: smoothstep window applied to the feathered alpha.
 */
export const TIER_PARAMS = {
  'gpu-high': { featherPx: 6, temporalAlpha: 0.65, thresholdLow: 0.08, thresholdHigh: 0.92, shadows: true, rimGlow: true },
  'gpu-low': { featherPx: 3, temporalAlpha: 0.8, thresholdLow: 0.1, thresholdHigh: 0.9, shadows: false, rimGlow: false },
  canvas2d: { featherPx: 0, temporalAlpha: 1, thresholdLow: 0, thresholdHigh: 1, shadows: true, rimGlow: true },
  pip: { featherPx: 0, temporalAlpha: 1, thresholdLow: 0, thresholdHigh: 1, shadows: false, rimGlow: false },
};

export function tierParams(tier) {
  return TIER_PARAMS[tier] || TIER_PARAMS.canvas2d;
}

export function isGpuTier(tier) {
  return tier === 'gpu-high' || tier === 'gpu-low';
}

/**
 * Pick the starting tier from device hints. All hints optional; unknown
 * values are treated as mid-range so a capable desktop is not punished for
 * a browser that hides deviceMemory/hardwareConcurrency.
 *
 * hints: { webgl2, hardwareConcurrency, deviceMemoryGB, isMobile,
 *          saveData, stagePixels }
 */
export function selectTier(hints = {}) {
  const cores = hints.hardwareConcurrency ?? 6;
  const memGB = hints.deviceMemoryGB ?? 4;
  const stagePixels = hints.stagePixels ?? 1280 * 720;

  // Very weak device: skip segmentation compositing entirely. A plain
  // mirrored tile that keeps up beats a cutout slideshow.
  if (cores <= 2 && memGB <= 2) return 'pip';
  if (hints.saveData && hints.isMobile && cores <= 4) return 'pip';

  if (!hints.webgl2) {
    // No WebGL2: Canvas2D cutout unless the device is clearly low-end.
    return cores <= 2 || memGB <= 1 ? 'pip' : 'canvas2d';
  }

  const lowEnd = cores <= 4 || memGB <= 2 || (hints.isMobile && stagePixels > 1920 * 1080);
  return lowEnd ? 'gpu-low' : 'gpu-high';
}

/** One step cheaper, or null when already at the floor. */
export function downgradeTier(tier) {
  const i = OVERLAY_TIERS.indexOf(tier);
  if (i < 0) return 'canvas2d';
  return i >= OVERLAY_TIERS.length - 1 ? null : OVERLAY_TIERS[i + 1];
}

/**
 * Frame-time watchdog (pure): given the current tier and an EMA of render
 * EXECUTION duration (not rAF interval — a 30Hz display must not trigger
 * this), decide whether to step down. Never steps up mid-session (avoids
 * oscillation); a fresh session re-runs selectTier. Sustained >14ms of
 * main-thread composite work leaves too little headroom for segmentation,
 * WebRTC and the game itself.
 */
export function nextTierOnFrameStats(tier, frameEmaMs, samples) {
  if (!Number.isFinite(frameEmaMs) || samples < 90) return tier; // warm-up
  if (frameEmaMs > 14) return downgradeTier(tier) || tier;
  return tier;
}

/**
 * Resolve the effective renderer for a tier given runtime failures.
 * glFailed: WebGL2 context creation/compile/context-loss failure.
 * Returns { tier, renderer: 'webgl2'|'canvas2d'|'pip', featherPx, temporalAlpha }
 */
export function resolveRenderer(tier, { glFailed = false } = {}) {
  let effective = OVERLAY_TIERS.includes(tier) ? tier : 'canvas2d';
  if (glFailed && isGpuTier(effective)) effective = 'canvas2d';
  const params = tierParams(effective);
  return {
    tier: effective,
    renderer: isGpuTier(effective) ? 'webgl2' : effective,
    featherPx: params.featherPx,
    temporalAlpha: params.temporalAlpha,
    thresholdLow: params.thresholdLow,
    thresholdHigh: params.thresholdHigh,
    shadows: params.shadows,
    rimGlow: params.rimGlow,
  };
}

/** Collect hints from a browser-like global (injectable for tests). */
export function collectHints(nav, { webgl2 = false, stagePixels } = {}) {
  const ua = (nav && nav.userAgent) || '';
  return {
    webgl2: Boolean(webgl2),
    hardwareConcurrency: nav?.hardwareConcurrency ?? undefined,
    deviceMemoryGB: nav?.deviceMemory ?? undefined,
    isMobile: /Android|iPhone|iPad|Mobile/i.test(ua),
    saveData: Boolean(nav?.connection?.saveData),
    stagePixels,
  };
}
