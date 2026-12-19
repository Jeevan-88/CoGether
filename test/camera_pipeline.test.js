/** Camera pipeline tests: acquireMedia fallback chain + error surfacing (pure, injected getUserMedia). */
const path = require('path');
const { pathToFileURL } = require('url');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}
const err = (name) => Object.assign(new Error(name), { name });
const fakeStream = (v, a) => ({
  getVideoTracks: () => (v ? [{}] : []),
  getAudioTracks: () => (a ? [{}] : []),
});

(async () => {
  const m = await import(pathToFileURL(
    path.join(__dirname, '..', 'client/src/modules/coplay/camera/togetherMedia.js')).href);
  const { acquireMedia, describeMediaError, mediaConstraints } = m;

  // Happy path: constraints carry the overlay budget (720p24, facing user)
  let seen = null;
  const ok = await acquireMedia(async (c) => { seen = c; return fakeStream(true, true); });
  check('video+audio acquired with overlay constraints',
    ok.stream && ok.video && ok.audio && !ok.error &&
    seen.video.width.ideal === 1280 && seen.video.frameRate.ideal === 24 &&
    seen.video.facingMode === 'user' && seen.audio.echoCancellation === true);

  // Mic denied must not block camera
  const micDenied = await acquireMedia(async (c) => {
    if (c.audio) throw err('NotAllowedError');
    return fakeStream(true, false);
  });
  check('mic denial falls back to camera-only', micDenied.stream && micDenied.video && !micDenied.audio);

  // Camera busy, mic fine -> audio-only (voice still works)
  const camBusy = await acquireMedia(async (c) => {
    if (c.video) throw err('NotReadableError');
    return fakeStream(false, true);
  });
  check('camera busy falls back to audio-only', camBusy.stream && !camBusy.video && camBusy.audio);

  // Everything denied -> actionable error, no stream
  const denied = await acquireMedia(async () => { throw err('NotAllowedError'); });
  check('full denial returns permission guidance',
    !denied.stream && /permission was blocked/.test(denied.error) && /Turn on camera/.test(denied.error));

  // Overconstrained -> plain {video:true} retry
  let calls = 0;
  const over = await acquireMedia(async (c) => {
    calls++;
    if (c.video && typeof c.video === 'object') throw err('OverconstrainedError');
    return fakeStream(true, true);
  });
  check('overconstrained retries with plain video constraint', over.stream && over.video && calls >= 2);

  // No mediaDevices (insecure context / old browser)
  const none = await acquireMedia(undefined);
  check('missing getUserMedia explains HTTPS/modern browser',
    !none.stream && /HTTPS/.test(none.error));

  // Video-only request never asks for mic
  let askedAudio = null;
  await acquireMedia(async (c) => { askedAudio = c.audio; return fakeStream(true, false); },
    { video: true, audio: false });
  check('video-only request does not request audio', askedAudio === false);

  check('error messages are specific per failure',
    /No camera was found/.test(describeMediaError(err('NotFoundError'))) &&
    /busy in another app/.test(describeMediaError(err('NotReadableError'))) &&
    /does not support/.test(describeMediaError(err('OverconstrainedError'))));

  console.log(`\nCamera pipeline: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
