// Pure helpers for theater multiplayer faces.
// Group watch for now: 10 people total in the theater (you + 9).
// Server enforces the same limit on the presence relay.
export const THEATER_MAX_PEOPLE = 10;

// Self first, then peers, never more than the theater limit.
export const groupPeople = (self, peers = [], limit = THEATER_MAX_PEOPLE) =>
  [self, ...(Array.isArray(peers) ? peers : [])].filter(Boolean).slice(0, Math.max(1, limit));

// Best contiguous block of free seats for the whole group to sit
// together: centre-most, middle rows preferred. Returns seat
// indices, or [] when no row can fit the group side by side.
export function contiguousSeatBlock({ rows = 7, seatsPerRow = 11, occupied = [], groupSize = 1 } = {}) {
  const taken = new Set(occupied);
  const size = Math.max(1, Math.min(groupSize, THEATER_MAX_PEOPLE, seatsPerRow));
  let best = null;
  for (let r = 0; r < rows; r++) {
    for (let start = 0; start + size <= seatsPerRow; start++) {
      const block = Array.from({ length: size }, (_, i) => r * seatsPerRow + start + i);
      if (block.some((idx) => taken.has(idx))) continue;
      const centre = start + (size - 1) / 2;
      const score = Math.abs(centre - (seatsPerRow - 1) / 2) * 2 + Math.abs(r - (rows - 1) / 2);
      if (!best || score < best.score) best = { block, score };
    }
  }
  return best ? best.block : [];
}

// LED rule: camera on + live stream = real face; otherwise the
// profile avatar is the face. Never a blank/black head.
export const ledFaceMode = (cameraOn, hasStream) => (cameraOn && hasStream ? 'live' : 'avatar');

// Only same-origin paths or https URLs may ride presence as an avatar.
export const sanitizeAvatarUrl = (url) => {
  if (typeof url !== 'string' || url.length > 512) return null;
  if (/^\/[A-Za-z0-9/_.\-~%]+$/.test(url)) return url;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? url : null;
  } catch { return null; }
};

// Face crop from person-segmentation bounds: head + shoulders only,
// no body, no room. bounds are in mask pixels; video may differ.
export function faceCropFromBounds(bounds, videoW, videoH, maskW, maskH) {
  if (!videoW || !videoH) return null;
  if (!bounds?.detected || !maskW || !maskH) {
    // No person found: centre face-sized crop (smart fallback).
    const s = Math.min(videoW, videoH) * 0.62;
    return { x: (videoW - s) / 2, y: videoH * 0.06, w: s, h: s };
  }
  const sx = videoW / maskW; const sy = videoH / maskH;
  const personH = Math.max(1, (bounds.maxY - bounds.minY) * sy);
  const personW = Math.max(1, (bounds.maxX - bounds.minX) * sx);
  // Head is roughly the top 42% of the visible person; widen a touch
  // so hair/ears stay in frame, keep it square for the LED circle.
  const size = Math.min(Math.max(personH * 0.52, personW * 0.9), videoW, videoH);
  const cx = bounds.centerX * sx;
  const top = bounds.minY * sy - size * 0.08;
  return {
    x: Math.min(Math.max(cx - size / 2, 0), Math.max(0, videoW - size)),
    y: Math.min(Math.max(top, 0), Math.max(0, videoH - size)),
    w: size, h: size,
  };
}

// Smooth crop movement so the face does not jitter frame to frame.
export const smoothCrop = (prev, next, alpha = 0.35) => {
  if (!prev || !next) return next;
  return {
    x: prev.x + (next.x - prev.x) * alpha,
    y: prev.y + (next.y - prev.y) * alpha,
    w: prev.w + (next.w - prev.w) * alpha,
    h: prev.h + (next.h - prev.h) * alpha,
  };
};
