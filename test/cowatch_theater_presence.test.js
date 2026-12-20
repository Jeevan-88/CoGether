/**
 * Theater lobby peer-character presence: two clients join the same
 * room, walk in the lobby (seatIndex -1 + live pos), and each must
 * receive the other's walking position so the 3D character renders
 * in the lobby/tunnel/hall, not only when seated.
 * Spawns the real server on a scratch port (simulated DB/Redis).
 * Run: node test/cowatch_theater_presence.test.js
 */
const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
const { io } = require('socket.io-client');

const PORT = 3201;
const BASE = `http://127.0.0.1:${PORT}`;
const ROOM = `duel-THEATER${Date.now().toString(36).toUpperCase()}`;

const waitFor = (socket, event, timeoutMs = 8000) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), timeoutMs);
  socket.once(event, (payload) => { clearTimeout(t); resolve(payload); });
});

async function joinRoom(name) {
  const res = await fetch(`${BASE}/api/v1/auth/guest`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: name }),
  });
  assert.strictEqual(res.status, 201, `guest mint for ${name}`);
  const { token } = await res.json();
  const socket = io(BASE, { auth: { token }, reconnection: false, timeout: 8000 });
  await waitFor(socket, 'connect');
  const existingP = waitFor(socket, 'existing-users');
  socket.emit('join-room', { roomId: ROOM, username: name, micEnabled: false, cameraEnabled: false });
  await existingP;
  return socket;
}

(async () => {
  const server = spawn('node', [path.join(__dirname, '..', 'server', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), AUTO_MIGRATE: 'false', CORS_ORIGIN: 'http://127.0.0.1:4273' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let passed = 0;
  const check = (name) => { passed += 1; console.log(`  PASS ${name}`); };
  try {
    let up = false;
    for (let i = 0; i < 40 && !up; i += 1) {
      try { up = (await fetch(`${BASE}/metrics`)).ok; }
      catch { await new Promise((r) => setTimeout(r, 500)); }
    }
    assert.ok(up, 'server came up');

    const host = await joinRoom('HostAsha');
    const friend = await joinRoom('FriendRavi');

    // Friend walks in the lobby: seatIndex -1, live position.
    const hostSeesP = waitFor(host, 'theater-presence');
    friend.emit('theater-presence', {
      seatIndex: -1, name: 'FriendRavi', state: 'walk', cameraOn: false,
      pos: { x: -0.6, z: 24.6, yaw: 0.16 }, avatarConfig: { skinToneId: 'tan' },
    });
    const hostSees = await hostSeesP;
    assert.strictEqual(hostSees.seatIndex, -1);
    assert.deepStrictEqual(hostSees.pos, { x: -0.6, z: 24.6, yaw: 0.16 },
      'lobby walking position relayed (character renders standing)');
    assert.strictEqual(hostSees.state, 'walk');
    check('host receives friend lobby walking position');

    // Host walks through the tunnel; friend sees the move.
    const friendSeesP = waitFor(friend, 'theater-presence');
    host.emit('theater-presence', {
      seatIndex: -1, name: 'HostAsha', state: 'walk', cameraOn: true,
      pos: { x: -8.8, z: 15.4, yaw: 0 },
    });
    const friendSees = await friendSeesP;
    assert.deepStrictEqual(friendSees.pos, { x: -8.8, z: 15.4, yaw: 0 });
    assert.strictEqual(friendSees.cameraOn, true);
    check('friend receives host tunnel walking position');

    // Presence request: late entrant asks, host re-announces.
    const reqP = waitFor(host, 'theater-presence-request');
    friend.emit('theater-presence-request');
    await reqP;
    check('presence-request relayed for re-announce');

    // Out-of-bounds position is clamped, never trusted raw.
    const clampP = waitFor(host, 'theater-presence');
    friend.emit('theater-presence', { seatIndex: -1, pos: { x: 999, z: -999, yaw: 99 } });
    const clamped = await clampP;
    assert.deepStrictEqual(clamped.pos, { x: 13, z: -11, yaw: 7 });
    check('walking position clamped server-side');

    host.disconnect(); friend.disconnect();
    console.log(`cowatch_theater_presence ${passed}/${passed}`);
  } finally {
    server.kill('SIGTERM');
  }
})().catch((err) => { console.error(err); process.exit(1); });
