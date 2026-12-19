/**
 * CoWatch e2e-style scenario tests (simulation: no PostgreSQL/Redis,
 * mutable clock): a full watch-party timeline — host plays, a late
 * joiner lands at the authoritative position, host seeks/pauses/resumes,
 * another late joiner syncs — plus the full extension-token lifecycle
 * (create -> use -> wrong-scope -> expired -> revoke -> non-member).
 *
 * Complements test/cowatch_extension_sync.test.js (unit/route cases).
 * Run: node test/cowatch_late_joiner_token_e2e.test.js
 */
process.env.NODE_ENV = process.env.NODE_ENV || 'development';

const assert = require('assert');
const { createCowatchSyncRouter } = require('../server/routes/cowatch');
const { createExtensionTokenService } = require('../server/services/cowatch/extensionTokenService');

let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log(`  PASS ${name}`); }
  catch (err) { failed++; console.log(`  FAIL ${name}: ${err.message}`); }
}

const T0 = 1_700_000_000_000;
const HOST = '11111111-1111-4111-8111-111111111111';
const MEMBER = '22222222-2222-4222-8222-222222222222';
const OUTSIDER = '44444444-4444-4444-8444-444444444444';

function makeWorld() {
  const clock = { value: T0 };
  const room = {
    room_code: 'CW-E2EROOM1', room_id: 'CW-E2EROOM1', title: 'Party',
    host_user_id: HOST, content_id: 'night-of-the-living-dead-1968',
    content_title: 'Night of the Living Dead', content_duration: 5760,
    control_policy: 'HOST_ONLY', playback_state: 'PAUSED',
    current_time_seconds: 0, playback_rate: 1, server_time_ms: T0,
    sequence_number: 0, is_locked: false,
    members: [{ user_id: HOST, role: 'HOST' }, { user_id: MEMBER, role: 'MEMBER' }]
  };
  const roomService = {
    room,
    async getWatchRoomByCode(code) {
      return code === room.room_code ? JSON.parse(JSON.stringify(room)) : null;
    },
    async updatePlaybackState({ playbackState, position, playbackRate, sequenceNumber }) {
      if (playbackState) room.playback_state = playbackState;
      if (position !== undefined && position !== null) room.current_time_seconds = position;
      if (playbackRate !== undefined && playbackRate !== null) room.playback_rate = playbackRate;
      room.server_time_ms = clock.value; // anchor stamped at write time
      room.sequence_number = sequenceNumber !== undefined ? sequenceNumber : room.sequence_number + 1;
      return JSON.parse(JSON.stringify(room));
    }
  };
  const rows = [];
  let seq = 0;
  const query = async (sql, params = []) => {
    if (/SELECT COUNT/.test(sql)) {
      return { rows: [{ count: rows.filter((r) => r.user_id === params[0] && !r.revoked_at
        && new Date(r.expires_at).getTime() > clock.value).length }] };
    }
    if (/INSERT INTO cowatch\.extension_tokens/.test(sql)) {
      seq += 1;
      const row = {
        id: `55555555-5555-4555-8555-${String(seq).padStart(12, '0')}`,
        user_id: params[0], token_hash: params[1], label: params[2], scope: params[3],
        created_at: new Date(clock.value).toISOString(), expires_at: params[4],
        last_used_at: null, revoked_at: null
      };
      rows.push(row);
      return { rows: [row] };
    }
    if (/WHERE token_hash/.test(sql)) return { rows: rows.filter((r) => r.token_hash === params[0]) };
    if (/SET last_used_at/.test(sql)) return { rows: [] };
    if (/SET revoked_at/.test(sql)) {
      const row = rows.find((r) => r.id === params[0] && r.user_id === params[1] && !r.revoked_at);
      if (!row) return { rows: [] };
      row.revoked_at = new Date(clock.value).toISOString();
      return { rows: [{ id: row.id }] };
    }
    if (/FROM cowatch\.extension_tokens/.test(sql)) {
      return { rows: rows.filter((r) => r.user_id === params[0]) };
    }
    throw new Error(`unexpected SQL in fake: ${sql.slice(0, 60)}`);
  };
  const broadcasts = [];
  const router = createCowatchSyncRouter({
    roomService,
    extensionTokenService: createExtensionTokenService({ query, now: () => clock.value }),
    authenticateToken: (req, _res, next) => {
      req.user = req.testUser ? { id: req.testUser, sub: req.testUser } : null;
      next();
    },
    consumeRateLimit: async () => ({ allowed: true }),
    broadcast: (code, payload) => broadcasts.push({ code, payload }),
    now: () => clock.value
  });
  const call = (method, urlPath, { user = null, body = {}, headers = {} } = {}) =>
    new Promise((resolve) => {
      const req = {
        method, url: urlPath, path: urlPath.split('?')[0], body, headers,
        cookies: {}, ip: '127.0.0.1', testUser: user, get: () => undefined
      };
      let status = 200;
      const res = {
        status(c) { status = c; return res; },
        setHeader() { return res; }, set() { return res; },
        json(data) { resolve({ status, body: data }); },
        send(data) { resolve({ status, body: data }); }
      };
      router(req, res, () => resolve({ status: 404, body: { error: 'NO_ROUTE' } }));
    });
  return { clock, room, rows, broadcasts, call };
}

(async () => {
  console.log('CoWatch late-joiner + extension-token e2e suite');
  const w = makeWorld();
  const state = async (user) =>
    (await w.call('GET', '/rooms/CW-E2EROOM1/playback-state', { user })).body.state;
  const sync = (user, body) =>
    w.call('POST', '/rooms/CW-E2EROOM1/extension-sync', { user, body });

  await check('timeline: play -> late joiner -> seek -> pause -> late joiner -> resume', async () => {
    // Host presses play at 10:00 into the film.
    let r = await sync(HOST, { action: 'PLAY', positionSeconds: 600, playbackRate: 1 });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.applied, true);

    // Two minutes later a member joins late: lands at 12:00, playing.
    w.clock.value = T0 + 120_000;
    let s = await state(MEMBER);
    assert.strictEqual(s.positionSeconds, 720);
    assert.strictEqual(s.playing, true);
    assert.strictEqual(s.role, 'MEMBER');
    assert.strictEqual(s.canControl, false);

    // Host seeks to 30:00; 30s later the member is at 30:30.
    r = await sync(HOST, { action: 'SEEK', positionSeconds: 1800 });
    assert.strictEqual(r.body.applied, true);
    w.clock.value += 30_000;
    s = await state(MEMBER);
    assert.strictEqual(s.positionSeconds, 1830);

    // Host pauses there. Ten minutes of wall-clock later a late joiner
    // still lands exactly at the pause point — no drift while paused.
    r = await sync(HOST, { action: 'PAUSE', positionSeconds: 1830 });
    assert.strictEqual(r.body.applied, true);
    w.clock.value += 600_000;
    s = await state(MEMBER);
    assert.strictEqual(s.positionSeconds, 1830);
    assert.strictEqual(s.playing, false);

    // Resume at 1.5x: 20s later the room is 30s further in.
    r = await sync(HOST, { action: 'PLAY', positionSeconds: 1830, playbackRate: 1.5 });
    assert.strictEqual(r.body.applied, true);
    w.clock.value += 20_000;
    s = await state(MEMBER);
    assert.strictEqual(s.positionSeconds, 1860);
    assert.strictEqual(s.playbackRate, 1.5);
    assert.ok(w.broadcasts.length >= 4, 'each host action broadcast to the room');
  });

  await check('drifted member heartbeat is answered with authoritative position', async () => {
    const s = await state(MEMBER);
    const r = await sync(MEMBER, { action: 'POSITION', positionSeconds: s.positionSeconds - 45 });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.applied, false);
    assert.strictEqual(r.body.driftSeconds, -45);
    assert.strictEqual(r.body.state.positionSeconds, s.positionSeconds);
    // Anchor unmoved by the heartbeat.
    assert.strictEqual((await state(HOST)).positionSeconds, s.positionSeconds);
  });

  await check('token lifecycle: create -> use -> wrong-scope -> restore -> revoke', async () => {
    const created = await w.call('POST', '/extension-tokens', { user: HOST, body: { label: 'Chrome' } });
    assert.strictEqual(created.status, 201);
    assert.match(created.body.token, /^cgext_/);
    const headers = { authorization: `Bearer ${created.body.token}` };

    const poll = await w.call('GET', '/rooms/CW-E2EROOM1/extension-sync', { headers });
    assert.strictEqual(poll.status, 200);
    assert.strictEqual(poll.body.state.role, 'HOST');
    assert.strictEqual(poll.body.state.positionSeconds, (await state(HOST)).positionSeconds);

    // Wrong scope (e.g. a token minted for another purpose / tampered
    // row) is rejected even though the hash matches.
    w.rows[0].scope = 'cowatch:read-only';
    const wrongScope = await w.call('GET', '/rooms/CW-E2EROOM1/extension-sync', { headers });
    assert.strictEqual(wrongScope.status, 401);
    assert.strictEqual(wrongScope.body.error, 'INVALID_EXTENSION_TOKEN');
    w.rows[0].scope = 'cowatch:extension-sync';
    assert.strictEqual(
      (await w.call('GET', '/rooms/CW-E2EROOM1/extension-sync', { headers })).status, 200);

    // The extension token itself can never manage tokens.
    assert.strictEqual((await w.call('POST', '/extension-tokens', { headers, body: {} })).status, 401);
    assert.strictEqual((await w.call('GET', '/extension-tokens', { headers })).status, 401);
    assert.strictEqual(
      (await w.call('DELETE', `/extension-tokens/${created.body.id}`, { headers })).status, 401);

    // Owner revokes: sync stops immediately.
    assert.strictEqual(
      (await w.call('DELETE', `/extension-tokens/${created.body.id}`, { user: HOST })).status, 200);
    assert.strictEqual(
      (await w.call('GET', '/rooms/CW-E2EROOM1/extension-sync', { headers })).status, 401);
  });

  await check('token expiry cuts off sync; non-member token is room-forbidden', async () => {
    const created = await w.call('POST', '/extension-tokens', { user: MEMBER, body: { ttlDays: 1 } });
    assert.strictEqual(created.status, 201);
    const headers = { authorization: `Bearer ${created.body.token}` };
    assert.strictEqual(
      (await w.call('GET', '/rooms/CW-E2EROOM1/extension-sync', { headers })).status, 200);
    w.clock.value += 2 * 24 * 60 * 60 * 1000; // past the 1-day TTL
    const expired = await w.call('GET', '/rooms/CW-E2EROOM1/extension-sync', { headers });
    assert.strictEqual(expired.status, 401);
    assert.strictEqual(expired.body.error, 'INVALID_EXTENSION_TOKEN');

    // A valid token for a user who never joined the room: 403, not 200.
    const outsider = await w.call('POST', '/extension-tokens', { user: OUTSIDER, body: {} });
    assert.strictEqual(outsider.status, 201);
    const forbidden = await w.call('GET', '/rooms/CW-E2EROOM1/extension-sync', {
      headers: { authorization: `Bearer ${outsider.body.token}` }
    });
    assert.strictEqual(forbidden.status, 403);
    assert.strictEqual(forbidden.body.error, 'NOT_ROOM_MEMBER');
  });

  console.log(`\nCoWatch late-joiner/token e2e: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
