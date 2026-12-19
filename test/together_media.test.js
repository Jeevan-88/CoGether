/** Together Overlay media budget + spatial audio tests (pure, no DOM). */
const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');

let passed = 0, failed = 0;
function check(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => { passed++; console.log(`  PASS ${name}`); })
    .catch((err) => { failed++; console.log(`  FAIL ${name} — ${err.message}`); });
}

(async () => {
  const mod = await import(
    pathToFileURL(path.join(__dirname, '..', 'client/src/modules/coplay/camera/togetherMedia.js')).href
  );
  const { BITRATE_CAPS_BPS, mediaConstraints, senderParamsFor, applyBitrateCap, panForSeat, createSpatialAudio } = mod;

  await check('bitrate caps: video 800k, audio 32k, screen 1.5M', () => {
    assert.strictEqual(BITRATE_CAPS_BPS.video, 800_000);
    assert.strictEqual(BITRATE_CAPS_BPS.audio, 32_000);
    assert.strictEqual(BITRATE_CAPS_BPS.screen, 1_500_000);
  });

  await check('capture constraints cap 720p / 30fps, voice processing on', () => {
    const c = mediaConstraints();
    assert.strictEqual(c.video.width.max, 1280);
    assert.strictEqual(c.video.height.max, 720);
    assert.strictEqual(c.video.frameRate.ideal, 24);
    assert.strictEqual(c.video.frameRate.max, 30);
    assert.strictEqual(c.audio.echoCancellation, true);
    assert.strictEqual(mediaConstraints({ video: false }).video, false);
    assert.strictEqual(mediaConstraints({ audio: false }).audio, false);
  });

  await check('sender params per kind; screen raises cap', () => {
    assert.deepStrictEqual(senderParamsFor('audio'), { maxBitrate: 32_000 });
    assert.strictEqual(senderParamsFor('video').maxBitrate, 800_000);
    assert.strictEqual(senderParamsFor('video').maxFramerate, 24);
    assert.strictEqual(senderParamsFor('video', { screen: true }).maxBitrate, 1_500_000);
    assert.deepStrictEqual(senderParamsFor('data'), {});
  });

  await check('applyBitrateCap sets encodings on a sender', async () => {
    let applied = null;
    const sender = {
      getParameters: () => ({ encodings: [{ rid: 'q' }] }),
      setParameters: async (p) => { applied = p; }
    };
    assert.strictEqual(await applyBitrateCap(sender, 'video'), true);
    assert.strictEqual(applied.encodings[0].maxBitrate, 800_000);
    assert.strictEqual(applied.encodings[0].maxFramerate, 24);
    assert.strictEqual(applied.encodings[0].rid, 'q');
  });

  await check('applyBitrateCap creates encodings when missing', async () => {
    let applied = null;
    const sender = {
      getParameters: () => ({}),
      setParameters: async (p) => { applied = p; }
    };
    assert.strictEqual(await applyBitrateCap(sender, 'audio'), true);
    assert.strictEqual(applied.encodings[0].maxBitrate, 32_000);
  });

  await check('applyBitrateCap never throws (bad sender / rejection)', async () => {
    assert.strictEqual(await applyBitrateCap(null, 'video'), false);
    assert.strictEqual(await applyBitrateCap({}, 'video'), false);
    const rejecting = {
      getParameters: () => ({ encodings: [{}] }),
      setParameters: async () => { throw new Error('InvalidState'); }
    };
    assert.strictEqual(await applyBitrateCap(rejecting, 'video'), false);
  });

  await check('pan follows canonical seat, never hard-panned', () => {
    assert.strictEqual(panForSeat('left'), -0.35);
    assert.strictEqual(panForSeat('right'), 0.35);
    assert.strictEqual(panForSeat('center'), 0);
    assert.strictEqual(panForSeat(undefined), 0);
    for (const seat of ['extra-1', 'extra-2', 'extra-9']) {
      assert.ok(Math.abs(panForSeat(seat)) <= 0.6, seat);
    }
    assert.ok(panForSeat('extra-1') < 0 && panForSeat('extra-2') > 0);
  });

  await check('createSpatialAudio wires source->panner->destination at seat pan', () => {
    const calls = [];
    class FakeCtx {
      constructor() { this.currentTime = 0; this.destination = 'dest'; }
      createMediaStreamSource() { return { connect: (n) => calls.push(['src->', n.kind]), disconnect() {} }; }
      createStereoPanner() {
        return { kind: 'panner', pan: { value: 0 }, connect: (n) => calls.push(['panner->', n]), disconnect() {} };
      }
      resume() { return Promise.resolve(); }
      close() { return Promise.resolve(); }
    }
    const stream = { getAudioTracks: () => [{}] };
    const spatial = createSpatialAudio(stream, 'right', FakeCtx);
    assert.ok(spatial);
    assert.deepStrictEqual(calls, [['src->', 'panner'], ['panner->', 'dest']]);
    spatial.setSeat('left'); // no setTargetAtTime on fake: direct value
    spatial.close();
  });

  await check('createSpatialAudio returns null without audio/support', () => {
    assert.strictEqual(createSpatialAudio({ getAudioTracks: () => [] }, 'left', class {}), null);
    assert.strictEqual(createSpatialAudio(null, 'left', class {}), null);
    class NoPanner { createMediaStreamSource() { return {}; } close() { return Promise.resolve(); } }
    assert.strictEqual(createSpatialAudio({ getAudioTracks: () => [{}] }, 'left', NoPanner), null);
  });

  console.log(`\nTogether media: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
