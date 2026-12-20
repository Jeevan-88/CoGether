// Pure helpers for theater multiplayer faces.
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
