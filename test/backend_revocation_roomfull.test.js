/**
 * Backend verification regressions (Sprint 4 P0):
 *
 * 1. Access-token revocation: after logout (or refresh-reuse
 *    revocation) a still-unexpired access JWT must be rejected on
 *    /api/v1/auth/me, /api/v1/me and the Socket.IO handshake — not
 *    only when it expires 15 minutes later.
 * 2. ROOM_FULL rejection must not leave the rejected socket inside
 *    the broadcast room: it must receive no room chat and must not
 *    be able to inject room events (video-sync).
 * 3. Guest session response must not leak internal handles
 *    (dbPromise).
 *
 * Boots the real server in simulation mode (NODE_ENV=test, in-memory
 * DB/Redis fallbacks — both are fatal in staging/production) on a
 * scratch port. The same flows are verified against real
 * PostgreSQL+Redis in the Sprint 4 backend verification report.
 */
const { spawn } = require('child_process');
const path = require('path');
const { io } = require('socket.io-client');

const ROOT = path.resolve(__dirname, '..');
const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;
const stamp = Date.now().toString(36);
const email = `revocation-${stamp}@example.test`;
const PASSWORD = 'RevocationTest1!';

let pass = 0;
let fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${name} ${detail}`); }
  else { fail++; console.log(`FAIL ${name} ${detail}`); }
}

async function req(method, p, { body, token } = {}) {
  const res = await fetch(BASE + p, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, json };
}

function connect(token) {
  return new Promise((resolve) => {
    const s = io(BASE, { auth: { token }, transports: ['websocket'], reconnection: false, timeout: 5000 });
    s.on('connect', () => resolve({ s, ok: true }));
    s.on('connect_error', (e) => resolve({ s, ok: false, err: e.message }));
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const server = spawn(process.execPath, [path.join(ROOT, 'server', 'server.js')], {
    cwd: ROOT,
    stdio: 'ignore',
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'test',
      PORT: String(PORT),
      HOST: '127.0.0.1',
      REDIS_ENABLED: 'false',
      EMAIL_PROVIDER: 'console_test',
      AUTO_MIGRATE: 'false',
    },
  });
  try {
    let up = false;
    for (let i = 0; i < 40 && !up; i++) {
      try { up = (await fetch(`${BASE}/health/live`)).ok; } catch { await sleep(500); }
    }
    check('server boots (simulation mode)', up);
    if (!up) return;

    // --- Revocation ---
    let r = await req('POST', '/api/v1/auth/signup', { body: { name: 'Rev', email, password: PASSWORD } });
    check('signup', r.status === 201, `status=${r.status}`);
    r = await req('POST', '/api/v1/auth/login', { body: { email, password: PASSWORD } });
    check('login', r.status === 200 && !!r.json.accessToken, `status=${r.status}`);
    const { accessToken, refreshToken } = r.json;

    r = await req('GET', '/api/v1/auth/me', { token: accessToken });
    check('auth/me before logout', r.status === 200, `status=${r.status}`);

    r = await req('POST', '/api/v1/auth/logout', { body: { refreshToken } });
    check('logout', r.status === 200, `status=${r.status}`);

    r = await req('GET', '/api/v1/auth/me', { token: accessToken });
    check('auth/me after logout rejected', r.status === 401 && r.json.error === 'SESSION_REVOKED',
      `status=${r.status} err=${r.json?.error}`);
    r = await req('GET', '/api/v1/me', { token: accessToken });
    check('api/v1/me after logout rejected', r.status === 401, `status=${r.status}`);

    const sock = await connect(accessToken);
    check('socket handshake after logout rejected', !sock.ok && /SESSION_REVOKED/.test(sock.err || ''),
      `err=${sock.err}`);
    sock.s.close();

    // Fresh login still works (revocation is not a lockout).
    r = await req('POST', '/api/v1/auth/login', { body: { email, password: PASSWORD } });
    check('re-login after logout', r.status === 200, `status=${r.status}`);
    r = await req('GET', '/api/v1/auth/me', { token: r.json.accessToken });
    check('auth/me with fresh session', r.status === 200, `status=${r.status}`);

    // --- Guest response shape ---
    r = await req('POST', '/api/v1/auth/guest', { body: { displayName: 'Shape' } });
    check('guest mint has no dbPromise leak',
      r.status === 201 && !!r.json.token && !('dbPromise' in r.json),
      `status=${r.status} keys=${Object.keys(r.json || {}).join(',')}`);

    // --- ROOM_FULL isolation ---
    const room = `full-${stamp}`;
    const join = (s) => new Promise((res) => s.emit('join-room', { roomId: room }, res));
    const members = [];
    for (let i = 0; i < 50; i++) {
      const g = await req('POST', '/api/v1/auth/guest', { body: { displayName: `G${i}` } });
      const c = await connect(g.json.token);
      const ack = await join(c.s);
      if (!ack?.success) { check(`member ${i} joins`, false, JSON.stringify(ack)); break; }
      members.push(c.s);
    }
    check('50 members joined', members.length === 50, `members=${members.length}`);

    const g51 = await req('POST', '/api/v1/auth/guest', { body: { displayName: 'Late' } });
    const late = await connect(g51.json.token);
    const ack51 = await join(late.s);
    check('51st join rejected ROOM_FULL', ack51?.success === false && ack51.error === 'ROOM_FULL',
      `ack=${JSON.stringify(ack51)}`);

    let lateGotChat = null;
    let memberGotSync = null;
    late.s.once('chat-message', (m) => { lateGotChat = m.text; });
    members[0].once('video-sync', (m) => { memberGotSync = m; });
    members[1].emit('send-chat-message', { text: 'members only' });
    late.s.emit('video-sync', { action: 'play', injected: true });
    await sleep(1000);
    check('rejected socket receives no room chat', lateGotChat === null, `got=${lateGotChat}`);
    check('rejected socket cannot inject video-sync', memberGotSync === null,
      `got=${JSON.stringify(memberGotSync)}`);

    members.forEach((s) => s.close());
    late.s.close();
  } finally {
    server.kill('SIGTERM');
  }
  console.log(`\nTOTAL pass=${pass} fail=${fail}`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error('TEST_CRASH', e.message); process.exit(2); });
