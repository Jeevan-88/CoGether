/**
 * cameraModes.js — pure layout logic for the shared camera overlay.
 * Modes: dock (curved dock) | custom (square tiles, free move) |
 *        merge (cutouts in a shared scene) | studio (transparent cutouts).
 * Kept dependency-free so test/camera_modes.test.js can import it in Node.
 */

export const CAMERA_MODES = ['dock', 'custom', 'merge', 'studio'];
export const STUDIO_SYNC_EVENT = 'camera-studio-positions';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const clamp01 = (v) => clamp(Number.isFinite(v) ? v : 0.5, 0, 1);

/** Simple S/M/L widths per mode. Height follows the mode aspect. */
export const SIZE_PRESETS = {
  dock:   { S: 300, M: 420, L: 560 },
  custom: { S: 150, M: 210, L: 290 }, // per square tile
  merge:  { S: 380, M: 520, L: 680 },
  studio: { S: 380, M: 520, L: 680 },
};

const ASPECT = { dock: 9 / 16, merge: 9 / 16, studio: 9 / 16, custom: 1 };

export function presetSize(mode, preset, viewport = { width: 1280, height: 800 }) {
  const table = SIZE_PRESETS[mode] || SIZE_PRESETS.dock;
  let width = table[preset] || table.M;
  width = Math.min(width, Math.max(180, viewport.width - 16));
  let height = Math.round(width * (ASPECT[mode] ?? 9 / 16));
  if (height > viewport.height - 16) {
    height = Math.max(140, viewport.height - 16);
    width = Math.round(height / (ASPECT[mode] ?? 9 / 16));
  }
  return { width: Math.round(width), height };
}

/** Keep a floating box fully on screen (8px margin). */
export function clampPosition(pos, size, viewport) {
  return {
    x: Math.round(clamp(pos.x, 8, Math.max(8, viewport.width - size.width - 8))),
    y: Math.round(clamp(pos.y, 8, Math.max(8, viewport.height - size.height - 8))),
  };
}

/**
 * Drag-resize from the bottom-right corner. Aspect is preserved so the
 * camera never stretches; works for every mode (custom tiles are square).
 */
export function resizeFromDrag(start, dx, dy, mode, viewport, pos = { x: 8, y: 8 }) {
  const aspect = ASPECT[mode] ?? 9 / 16;
  const minW = mode === 'custom' ? 110 : 240;
  const maxW = Math.max(minW, viewport.width - pos.x - 8);
  const maxH = Math.max(120, viewport.height - pos.y - 8);
  // Use the dominant axis so diagonal drags feel natural.
  const raw = Math.abs(dx) >= Math.abs(dy) ? start.width + dx : start.width + dy / aspect;
  let width = clamp(raw, minW, Math.min(maxW, maxH / aspect));
  return { width: Math.round(width), height: Math.round(width * aspect) };
}

/** Default bottom-row layout for Custom Move square tiles. */
export function defaultTileLayout(ids, viewport, tileSize) {
  const gap = 10;
  const total = ids.length * tileSize + Math.max(0, ids.length - 1) * gap;
  let x = Math.max(8, Math.round((viewport.width - total) / 2));
  const y = Math.max(8, viewport.height - tileSize - 16);
  const out = {};
  for (const id of ids) {
    out[id] = clampPosition({ x, y }, { width: tileSize, height: tileSize }, viewport);
    x += tileSize + gap;
  }
  return out;
}

/** Default side-by-side studio spots (normalized centres, 0..1). */
export function defaultStudioPositions(ids) {
  const out = {};
  const n = Math.max(1, ids.length);
  ids.forEach((id, i) => {
    out[id] = { x: n === 1 ? 0.5 : 0.32 + (0.36 * i) / Math.max(1, n - 1), y: 0.55, scale: 1 };
  });
  return out;
}

/**
 * Studio position sync payload. Positions are keyed by seat identity
 * (username) and normalized so different screen sizes agree.
 */
export function makeStudioSyncPayload(positions, from) {
  const clean = {};
  for (const [id, p] of Object.entries(positions || {})) {
    if (!p) continue;
    clean[String(id).slice(0, 64)] = {
      x: clamp01(p.x), y: clamp01(p.y),
      scale: clamp(Number.isFinite(p.scale) ? p.scale : 1, 0.4, 2.5),
    };
  }
  return { v: 1, from: String(from || '').slice(0, 64), positions: clean };
}

/** Validate an incoming payload; returns clean positions or null. */
export function parseStudioSyncPayload(payload, selfId) {
  if (!payload || payload.v !== 1 || typeof payload.positions !== 'object') return null;
  if (selfId && payload.from === selfId) return null; // own echo
  const entries = Object.entries(payload.positions).slice(0, 8);
  if (!entries.length) return null;
  const out = {};
  for (const [id, p] of entries) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    out[String(id).slice(0, 64)] = {
      x: clamp01(p.x), y: clamp01(p.y),
      scale: clamp(Number.isFinite(p.scale) ? p.scale : 1, 0.4, 2.5),
    };
  }
  return Object.keys(out).length ? out : null;
}

/**
 * Studio is a full-page layer (no box): S/M/L size the person as a
 * fraction of the page height instead of sizing a stage box.
 */
export const STUDIO_PERSON_HEIGHT = { S: 0.34, M: 0.46, L: 0.62 };
export function studioPersonHeightRatio(preset) {
  return STUDIO_PERSON_HEIGHT[preset] || STUDIO_PERSON_HEIGHT.M;
}

/**
 * Pick the studio cutout under a normalized page point. Centres carry
 * normalized w/h of the drawn person; a small pad makes grabbing easy.
 * Returns the centre entry or null (page stays clickable elsewhere).
 */
export function pickStudioPerson(centers, point, pad = 0.02) {
  let best = null;
  for (const c of centers || []) {
    if (!c || !Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
    const halfW = (Number.isFinite(c.w) ? c.w : 0.18) / 2 + pad;
    const halfH = (Number.isFinite(c.h) ? c.h : 0.4) / 2 + pad;
    const dx = Math.abs(point.x - c.x);
    const dy = Math.abs(point.y - c.y);
    if (dx > halfW || dy > halfH) continue;
    const score = (dx / halfW) ** 2 + (dy / halfH) ** 2;
    if (!best || score < best.score) best = { ...c, score };
  }
  return best;
}
