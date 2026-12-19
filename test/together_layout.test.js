/** Together Overlay layout math tests (pure, no DOM). */
const path = require('path');
const { pathToFileURL } = require('url');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}

(async () => {
  const mod = await import(pathToFileURL(path.join(__dirname, '..', 'client/src/modules/coplay/camera/togetherLayout.js')).href);
  const { assignSeats, orientationFor, computePlacement } = mod;

  const seats = assignSeats(['user-b', 'user-a']);
  check('canonical seats stable regardless of join order', seats['user-a'] === 'left' && seats['user-b'] === 'right');
  check('both seats mirrored for toward-partner gestures', orientationFor('left').mirrorX && orientationFor('right').mirrorX);

  const stage = { width: 1280, height: 720 };
  // Person sitting left-of-frame and small (far from camera)
  const p1 = computePlacement({
    bounds: { minX: 100, maxX: 300, minY: 80, maxY: 380 },
    videoWidth: 640, videoHeight: 480, stage, seat: 'left',
  });
  // Person centred and large (close to camera)
  const p2 = computePlacement({
    bounds: { minX: 170, maxX: 470, minY: 20, maxY: 470 },
    videoWidth: 640, videoHeight: 480, stage, seat: 'right',
  });
  const personH1 = 300 * p1.scale, personH2 = 450 * p2.scale;
  check('person heights equalised across distances', Math.abs(personH1 - personH2) < 1);
  check('person height is 78% of stage', Math.abs(personH1 - 720 * 0.78) < 1);
  check('crop stays inside video frame', p1.crop.x >= 0 && p1.crop.y >= 0 &&
    p1.crop.x + p1.crop.width <= 640 && p1.crop.y + p1.crop.height <= 480);
  check('left seat centre left of right seat centre', p1.seatCenterX < p2.seatCenterX);
  check('seats close enough to touch (centres < 40% stage apart)', (p2.seatCenterX - p1.seatCenterX) < stage.width * 0.4);

  // Eye-lines align on one row despite different framing/distances
  const eyeY = (p, bounds) => p.dest.y + (bounds.minY + (bounds.maxY - bounds.minY) * 0.12 - p.crop.y) * p.scale;
  check('eye-lines aligned across distances',
    Math.abs(eyeY(p1, { minY: 80, maxY: 380 }) - eyeY(p2, { minY: 20, maxY: 470 })) < 1);
  check('eye-line at 34% of stage height', Math.abs(eyeY(p1, { minY: 80, maxY: 380 }) - 720 * 0.34) < 1);
  check('single participant centred', assignSeats(['solo']).solo === 'center');
  check('extra seats also mirrored', orientationFor('extra-1').mirrorX === true);
  // Mirrored-bounds placement (what MergeCompositor feeds computePlacement):
  // person on the right of their raw frame appears left-of-centre in the
  // mirrored crop, and the dest still centres them on their seat.
  const pm = computePlacement({
    bounds: { minX: 640 - 560, maxX: 640 - 360, minY: 60, maxY: 420 },
    videoWidth: 640, videoHeight: 480, stage, seat: 'right',
  });
  const personCenterDest = pm.dest.x + (180 - pm.crop.x) * pm.scale;
  check('mirrored bounds still centre person on seat', Math.abs(personCenterDest - pm.seatCenterX) < 1);

  console.log(`\nTogether layout: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
