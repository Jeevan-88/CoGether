/**
 * togetherLayout.js — pure layout/orientation math for the Together Overlay.
 *
 * No DOM, no React: unit-testable in Node. Wired into MergeCompositor (Wave 1);
 * see ~/workspace/cogether-together-overlay.md for the integration plan.
 *
 * Core illusion rules encoded here:
 * 1. Canonical seats: in a 2-person room one participant is LEFT, the other
 *    RIGHT, identical on both screens (decided by a stable id ordering, not
 *    by "me first"), so "my partner is on my right" is true for exactly one
 *    of them and both agree who sits where.
 * 2. Mirror BOTH feeds in the composite. Proof: A (left) leaning to A's
 *    right must move screen-right toward B; B (right) leaning to B's left
 *    must move screen-left toward A. Mirroring both feeds satisfies both
 *    directions on both screens; mirroring only the local feed (current
 *    MergeCompositor behaviour) makes the remote partner lean AWAY.
 *    Trade-off: text/logos on clothing appear reversed, as in a mirror.
 * 3. Frame from segmentation bounds, not the raw camera frame: crop around
 *    the person, scale so person height is a fixed fraction of stage
 *    height, and align eye-lines (head top + fixed offset) on one row.
 */

export function assignSeats(participantIds) {
  const sorted = [...participantIds].sort();
  const seats = {};
  sorted.forEach((id, i) => {
    seats[id] = sorted.length === 1 ? 'center' : i === 0 ? 'left' : i === 1 ? 'right' : `extra-${i - 1}`;
  });
  return seats;
}

export function orientationFor(seat) {
  // Every seat mirrored (left/right/center/extra): see rule 2 above.
  return { mirrorX: true };
}

/**
 * Compute source crop + destination rect for one participant.
 * bounds: {minX,maxX,minY,maxY} in video pixel space (segmentation bbox).
 * stage: {width,height}. opts: targetPersonHeightRatio (of stage height),
 * eyeLineRatio (eye row as fraction of stage height), seatCenterRatio.
 */
export function computePlacement({ bounds, videoWidth, videoHeight, stage, seat, opts = {} }) {
  const targetPersonH = stage.height * (opts.targetPersonHeightRatio ?? 0.78);
  const eyeLineY = stage.height * (opts.eyeLineRatio ?? 0.34);
  const seatCenterX = stage.width * (opts.seatCenterRatio ?? (seat === 'left' ? 0.36 : seat === 'right' ? 0.64 : 0.5));

  const bw = Math.max(1, bounds.maxX - bounds.minX);
  const bh = Math.max(1, bounds.maxY - bounds.minY);

  // Crop: person bbox plus padding (headroom above, shoulders at sides).
  const padX = bw * 0.35;
  const padTop = bh * 0.12;
  const padBottom = bh * 0.05;
  const crop = {
    x: Math.max(0, bounds.minX - padX),
    y: Math.max(0, bounds.minY - padTop),
    width: Math.min(videoWidth, bw + padX * 2),
    height: Math.min(videoHeight, bh + padTop + padBottom),
  };
  crop.width = Math.min(crop.width, videoWidth - crop.x);
  crop.height = Math.min(crop.height, videoHeight - crop.y);

  // Scale so the PERSON (not the frame) hits the target height.
  const scale = targetPersonH / bh;
  const destW = crop.width * scale;
  const destH = crop.height * scale;

  // Person centre-x inside crop -> align to seat centre.
  const personCenterInCrop = (bounds.minX + bw / 2 - crop.x) * scale;
  // Eyes sit ~12% of person height below head top.
  const eyeInCrop = (bounds.minY + bh * 0.12 - crop.y) * scale;

  return {
    crop,
    dest: {
      x: seatCenterX - personCenterInCrop,
      y: eyeLineY - eyeInCrop,
      width: destW,
      height: destH,
    },
    scale,
    seatCenterX,
    eyeLineY,
  };
}
