/**
 * CoWatch extension-sync, late-joiner authoritative state, and
 * discovery/catalog rights gating (simulation: no PostgreSQL/Redis).
 *
 * Covers:
 * 1. Authoritative position math (anchor + elapsed * rate, paused,
 *    future anchor, duration clamp, invalid fields).
 * 2. Extension-sync router: 401 unauthenticated, 403 non-member,
 *    404 unknown room, validation, HOST_ONLY enforcement, member
 *    POSITION heartbeat (drift report, anchor unmoved), stale sequence,
 *    rate limiting, broadcast bridge, body-role ignored.
 * 3. Rights gating: licensed/unverified discovery items expose no
 *    playable source anywhere in the payload (incl. poster/id leaks),
 *    verified public-domain + allowlisted official embeds stay playable,
 *    movie catalog + DB content records + room movie sanitization.
 *
 * Run: node test/cowatch_extension_sync.test.js
 */
process.env.NODE_ENV = process.env.NODE_ENV || 'development';

const assert = require('assert');
const {
  computeAuthoritativeState,
  validateExtensionSyncPayload
} = require('../server/services/cowatch/playbackState');
const rightsGate = require('../server/services/cowatch/rightsGate');
const { createCowatchSyncRouter } = require('../server/routes/cowatch');
const { discoveryService, CURATED_YOUTUBE_STREAMS } = require('../server/services/cowatch/discoveryService');
const { mapContentRow } = require('../services/cowatch/contentRepository');
const movieCatalog = require('../server/data/movieCatalog.json');

let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log(`  PASS ${name}`); }
  catch (err) { failed++; console.log(`  FAIL ${name}: ${err.message}`); }
}

// ── In-memory room service with the same anchor semantics as the DB one ──
function makeRoomService(room) {
  const state = { room: JSON.parse(JSON.stringify(room)), updates: [] };
  return {
    state,
    async getWatchRoomByCode(code) {
      return code === state.room.room_code ? JSON.parse(JSON.stringify(state.room)) : null;
    },
    async updatePlaybackState({ playbackState, position, playbackRate, sequenceNumber }) {
      state.updates.push({ playbackState, position, playbackRate, sequenceNumber });
      if (playbackState) state.room.playback_state = playbackState;
      if (position !== undefined && position !== null) state.room.current_time_seconds = position;
      if (playbackRate !== undefined && playbackRate !== null) state.room.playback_rate = playbackRate;
      state.room.server_time_ms = 1_700_000_100_000;
      state.room.sequence_number = sequenceNumber !== undefined
        ? sequenceNumber
        : state.room.sequence_number + 1;
      return JSON.parse(JSON.stringify(state.room));
    }
  };
}

const BASE_ROOM = {
  room_code: 'CW-TESTROOM1',
  room_id: 'CW-TESTROOM1',
  title: 'Party',
  host_user_id: 'host-1',
  content_id: 'night-of-the-living-dead-1968',
  content_title: 'Night of the Living Dead',
  content_duration: 5760,
  control_policy: 'HOST_ONLY',
  playback_state: 'PLAYING',
  current_time_seconds: 100,
  playback_rate: 1.5,
  server_time_ms: 1_700_000_000_000,
  sequence_number: 7,
  is_locked: false,
  members: [
    { user_id: 'host-1', role: 'HOST' },
    { user_id: 'member-1', role: 'MEMBER' }
  ]
};
const NOW = 1_700_000_010_000; // 10s after the anchor

function invoke(router, method, urlPath, { body = {}, user = null } = {}) {
  return new Promise((resolve) => {
    const req = {
      method: method.toUpperCase(),
      url: urlPath,
      path: urlPath.split('?')[0],
      body,
      headers: {},
      cookies: {},
      ip: '127.0.0.1',
      testUser: user,
      get: () => undefined
    };
    let statusCode = 200;
    const res = {
      status(code) { statusCode = code; return res; },
      setHeader() { return res; },
      json(data) { resolve({ status: statusCode, body: data }); },
      send(data) { resolve({ status: statusCode, body: data }); }
    };
    router(req, res, () => resolve({ status: 404, body: { error: 'NO_ROUTE' } }));
  });
}

function makeRouter(roomOverrides = {}, opts = {}) {
  const roomService = makeRoomService({ ...BASE_ROOM, ...roomOverrides });
  const broadcasts = [];
  const router = createCowatchSyncRouter({
    roomService,
    authenticateToken: (req, res, next) => {
      req.user = req.testUser ? { id: req.testUser, sub: req.testUser, displayName: req.testUser } : null;
      next();
    },
    consumeRateLimit: opts.consumeRateLimit || (async () => ({ allowed: true })),
    broadcast: (code, payload) => broadcasts.push({ code, payload }),
    now: () => NOW
  });
  return { router, roomService, broadcasts };
}

(async () => {
  console.log('CoWatch extension-sync / authoritative state / rights gating suite');

  // ── 1. Authoritative position math ──
  await check('playing: position = anchor + elapsed * rate', () => {
    const s = computeAuthoritativeState(BASE_ROOM, NOW);
    assert.strictEqual(s.positionSeconds, 115); // 100 + 10s * 1.5
    assert.strictEqual(s.playing, true);
    assert.strictEqual(s.title, 'Night of the Living Dead');
    assert.strictEqual(s.anchorPositionSeconds, 100);
  });
  await check('paused: position stays at anchor regardless of elapsed', () => {
    const s = computeAuthoritativeState({ ...BASE_ROOM, playback_state: 'PAUSED' }, NOW + 3_600_000);
    assert.strictEqual(s.positionSeconds, 100);
    assert.strictEqual(s.playing, false);
  });
  await check('future anchor (clock skew) never moves position backwards', () => {
    const s = computeAuthoritativeState(BASE_ROOM, BASE_ROOM.server_time_ms - 60_000);
    assert.strictEqual(s.positionSeconds, 100);
  });
  await check('position clamps to duration and invalid fields fall back safely', () => {
    const s = computeAuthoritativeState(
      { ...BASE_ROOM, current_time_seconds: 5750, playback_rate: 'bogus', server_time_ms: 'x' },
      NOW + 10_000_000
    );
    assert.strictEqual(s.positionSeconds, 5750); // no anchor time -> no extrapolation
    assert.strictEqual(s.playbackRate, 1);
    const clamped = computeAuthoritativeState(BASE_ROOM, NOW + 100_000_000);
    assert.strictEqual(clamped.positionSeconds, 5760);
  });
  await check('payload validation rejects bad action/position/rate/sequence', () => {
    assert.strictEqual(validateExtensionSyncPayload({ action: 'JUMP', positionSeconds: 1 }).valid, false);
    assert.strictEqual(validateExtensionSyncPayload({ action: 'PLAY', positionSeconds: -1 }).valid, false);
    assert.strictEqual(validateExtensionSyncPayload({ action: 'PLAY', positionSeconds: 'x' }).valid, false);
    assert.strictEqual(validateExtensionSyncPayload({ action: 'PLAY', positionSeconds: 1, playbackRate: 99 }).valid, false);
    assert.strictEqual(validateExtensionSyncPayload({ action: 'PLAY', positionSeconds: 1, sequenceNumber: 1.5 }).valid, false);
    assert.strictEqual(validateExtensionSyncPayload({ action: 'seek', position: 42 }).valid, true);
  });

  // ── 2. Extension-sync router ──
  await check('GET playback-state: member gets extrapolated authoritative state', async () => {
    const { router } = makeRouter();
    const r = await invoke(router, 'GET', '/rooms/CW-TESTROOM1/playback-state', { user: 'member-1' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.state.positionSeconds, 115);
    assert.strictEqual(r.body.state.role, 'MEMBER');
    assert.strictEqual(r.body.state.canControl, false);
  });
  await check('unauthenticated requests are 401 on GET and POST', async () => {
    const { router } = makeRouter();
    assert.strictEqual((await invoke(router, 'GET', '/rooms/CW-TESTROOM1/extension-sync')).status, 401);
    assert.strictEqual((await invoke(router, 'POST', '/rooms/CW-TESTROOM1/extension-sync',
      { body: { action: 'PLAY', positionSeconds: 1 } })).status, 401);
  });
  await check('non-member is 403 and unknown room is 404 (body role ignored)', async () => {
    const { router } = makeRouter();
    const forbidden = await invoke(router, 'POST', '/rooms/CW-TESTROOM1/extension-sync',
      { user: 'outsider', body: { action: 'PLAY', positionSeconds: 1, role: 'HOST' } });
    assert.strictEqual(forbidden.status, 403);
    assert.strictEqual(forbidden.body.error, 'NOT_ROOM_MEMBER');
    const missing = await invoke(router, 'GET', '/rooms/CW-NOSUCHROOM/extension-sync', { user: 'host-1' });
    assert.strictEqual(missing.status, 404);
  });
  await check('host PLAY applies, preserves rate when omitted, broadcasts to room', async () => {
    const { router, roomService, broadcasts } = makeRouter({ playback_state: 'PAUSED' });
    const r = await invoke(router, 'POST', '/rooms/CW-TESTROOM1/extension-sync',
      { user: 'host-1', body: { action: 'PLAY', positionSeconds: 200 } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.applied, true);
    assert.strictEqual(roomService.state.room.playback_state, 'PLAYING');
    assert.strictEqual(roomService.state.room.current_time_seconds, 200);
    assert.strictEqual(roomService.state.room.playback_rate, 1.5); // not reset to 1
    assert.strictEqual(broadcasts.length, 1);
    assert.strictEqual(broadcasts[0].payload.action, 'PLAY');
    assert.strictEqual(broadcasts[0].payload.source, 'extension');
  });
  await check('member control in HOST_ONLY room is 403 with authoritative state', async () => {
    const { router, roomService } = makeRouter();
    const r = await invoke(router, 'POST', '/rooms/CW-TESTROOM1/extension-sync',
      { user: 'member-1', body: { action: 'PAUSE', positionSeconds: 5 } });
    assert.strictEqual(r.status, 403);
    assert.strictEqual(r.body.error, 'HOST_ONLY');
    assert.strictEqual(r.body.state.positionSeconds, 115);
    assert.strictEqual(roomService.state.updates.length, 0);
  });
  await check('member POSITION heartbeat reports drift without moving anchor', async () => {
    const { router, roomService } = makeRouter();
    const r = await invoke(router, 'POST', '/rooms/CW-TESTROOM1/extension-sync',
      { user: 'member-1', body: { action: 'POSITION', positionSeconds: 112 } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.applied, false);
    assert.strictEqual(r.body.driftSeconds, -3);
    assert.strictEqual(roomService.state.updates.length, 0);
  });
  await check('EVERYONE policy lets a member seek; stale sequence is 409', async () => {
    const { router } = makeRouter({ control_policy: 'EVERYONE' });
    const ok = await invoke(router, 'POST', '/rooms/CW-TESTROOM1/extension-sync',
      { user: 'member-1', body: { action: 'SEEK', positionSeconds: 300, sequenceNumber: 8 } });
    assert.strictEqual(ok.status, 200);
    assert.strictEqual(ok.body.applied, true);
    const stale = await invoke(router, 'POST', '/rooms/CW-TESTROOM1/extension-sync',
      { user: 'member-1', body: { action: 'SEEK', positionSeconds: 1, sequenceNumber: 8 } });
    assert.strictEqual(stale.status, 409);
    assert.strictEqual(stale.body.error, 'STALE_SEQUENCE');
  });
  await check('invalid payload is 400 and rate limit is 429', async () => {
    const { router } = makeRouter();
    const bad = await invoke(router, 'POST', '/rooms/CW-TESTROOM1/extension-sync',
      { user: 'host-1', body: { action: 'PLAY', positionSeconds: -5 } });
    assert.strictEqual(bad.status, 400);
    const { router: limited } = makeRouter({}, { consumeRateLimit: async () => ({ allowed: false }) });
    const rl = await invoke(limited, 'GET', '/rooms/CW-TESTROOM1/extension-sync', { user: 'host-1' });
    assert.strictEqual(rl.status, 429);
    assert.strictEqual(rl.body.error, 'RATE_LIMITED');
  });

  // ── 3. Rights gating ──
  await check('licensed catalog titles in discovery leak no playable source', () => {
    for (const title of ['Akira (1988 Remastered Feature)', 'Attack on Titan Part 1: Guren no Yumiya Feature', 'Ramayana: The Legend of Prince Rama']) {
      const curated = CURATED_YOUTUBE_STREAMS.find((c) => c.title === title);
      const item = rightsGate.gateDiscoveryItem({
        ...curated,
        streamUrl: `https://www.youtube.com/watch?v=${curated.ytId}`,
        externalUrl: `https://www.youtube.com/watch?v=${curated.ytId}`,
        free: true
      });
      assert.strictEqual(item.gated, true, title);
      assert.strictEqual(item.playableInRoom, false, title);
      assert.strictEqual(item.free, false, title);
      assert.ok(!JSON.stringify(item).includes(curated.ytId), `${title} leaks ytId`);
    }
  });
  await check('unverified full-movie YouTube uploads are gated; official embeds play', () => {
    const unverified = CURATED_YOUTUBE_STREAMS.find((c) => c.title.startsWith('Bhaag Milkha Bhaag'));
    const gated = rightsGate.gateDiscoveryItem({ ...unverified, free: true });
    assert.strictEqual(gated.gated, true);
    assert.strictEqual(gated.rightsStatus, 'RIGHTS_UNVERIFIED');
    assert.ok(!JSON.stringify(gated).includes(unverified.ytId));

    const official = CURATED_YOUTUBE_STREAMS.find((c) => c.title.startsWith('KonoSuba'));
    const playable = rightsGate.gateDiscoveryItem({ ...official, free: true });
    assert.strictEqual(playable.gated, false);
    assert.strictEqual(playable.playableInRoom, true);
    assert.strictEqual(playable.ytId, official.ytId);
  });
  await check('discovery payload: every gated item is source-free, archive titles playable', async () => {
    // Seed the cache so no network fetch happens in simulation.
    discoveryService.cache.fetchedAt = Date.now();
    discoveryService.cache.series = [];
    discoveryService.cache.animeMeta = [];
    discoveryService.cache.youtubeLive = CURATED_YOUTUBE_STREAMS.map((c) => ({
      ...c,
      genres: [c.genre],
      backdrop: c.poster,
      providerKey: 'youtube',
      providerName: c.author,
      sourceType: 'YOUTUBE',
      playbackMode: 'YOUTUBE_PLAYER',
      streamUrl: `https://www.youtube.com/watch?v=${c.ytId}`,
      externalUrl: `https://www.youtube.com/watch?v=${c.ytId}`,
      free: true
    }));
    const payload = await discoveryService.getDiscoveryPayload({});
    assert.ok(payload.total > 0);
    assert.strictEqual(payload.playableCount + payload.gatedCount, payload.total);
    for (const item of payload.items) {
      if (item.gated) {
        assert.strictEqual(item.streamUrl, null, item.title);
        assert.ok(!item.ytId, item.title);
        assert.strictEqual(item.free, false, item.title);
        assert.strictEqual(item.playableInRoom, false, item.title);
      } else {
        assert.ok(item.streamUrl, item.title);
        assert.strictEqual(item.playableInRoom, true, item.title);
      }
    }
    const archive = payload.items.filter((i) => i.providerKey === 'archive');
    assert.strictEqual(archive.length, 20);
    assert.ok(archive.every((i) => i.playableInRoom && i.streamUrl));
    const akira = payload.items.find((i) => i.title.startsWith('Akira'));
    assert.ok(akira && akira.gated && !JSON.stringify(akira).includes('YvfWrC5prvU'));
  });
  await check('movie catalog: 20 verified playable, 20 licensed gated without sources', () => {
    const gated = movieCatalog.map((m) => rightsGate.gateMovieCatalogEntry(m));
    assert.strictEqual(gated.filter((m) => m.playableInRoom).length, 20);
    assert.strictEqual(gated.filter((m) => m.gated).length, 20);
    const akira = gated.find((m) => m.title === 'Akira');
    assert.strictEqual(akira.mediaUrl, null);
    assert.ok(!JSON.stringify(akira).includes('YvfWrC5prvU'));
    const notld = gated.find((m) => m.title === 'Night of the Living Dead');
    assert.ok(notld.mediaUrl.includes('archive.org'));
  });
  await check('DB content records: verified+embed plays, external/unverified gated', () => {
    const pd = mapContentRow({
      id: 'x', title: 'Night of the Living Dead', license_status: 'PUBLIC_DOMAIN_VERIFIED',
      embed_allowed: true, playback_mode: 'NATIVE_PLAYER',
      video_stream_url: 'https://archive.org/download/x/x.mp4', external_url: 'https://archive.org/details/x'
    });
    assert.strictEqual(pd.playableInRoom, true);
    assert.ok(pd.videoStreamUrl);

    const netflix = mapContentRow({
      id: 'y', title: 'Stranger Things', license_status: 'PROVIDER_AUTHORIZED',
      embed_allowed: false, playback_mode: 'EXTERNAL_PROVIDER',
      video_stream_url: 'https://example.com/secret.mp4', external_url: 'https://www.netflix.com/title/1'
    });
    assert.strictEqual(netflix.gated, true);
    assert.strictEqual(netflix.videoStreamUrl, null);
    assert.strictEqual(netflix.externalUrl, 'https://www.netflix.com/title/1'); // provider page is metadata

    const unverified = mapContentRow({
      id: 'z', title: 'Some Movie', license_status: 'UNVERIFIED',
      embed_allowed: true, playback_mode: 'YOUTUBE_PLAYER',
      video_stream_url: 'DoI_m5BmpuM', external_url: 'https://www.youtube.com/watch?v=DoI_m5BmpuM'
    });
    assert.strictEqual(unverified.gated, true);
    assert.ok(!JSON.stringify(unverified).includes('DoI_m5BmpuM'));
  });
  await check('room movie sanitization strips licensed/unverified sources', () => {
    const licensed = rightsGate.sanitizeRoomMovie({
      title: 'Akira', ytId: 'YvfWrC5prvU', stream: 'https://www.youtube.com/watch?v=YvfWrC5prvU',
      poster: 'https://i.ytimg.com/vi/YvfWrC5prvU/maxresdefault.jpg', evil: 'x'.repeat(5000)
    });
    assert.strictEqual(licensed.gated, true);
    assert.ok(!JSON.stringify(licensed).includes('YvfWrC5prvU'));
    assert.strictEqual(licensed.evil, undefined);

    const verified = rightsGate.sanitizeRoomMovie({ title: 'Night of the Living Dead', ytId: 'YvfWrC5prvU' });
    assert.strictEqual(verified.playableInRoom, true);
    assert.ok(verified.streamUrl.includes('archive.org'));
    assert.strictEqual(verified.ytId, null);
  });

  console.log(`\nCoWatch extension-sync results: ${passed} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
})().catch((err) => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
