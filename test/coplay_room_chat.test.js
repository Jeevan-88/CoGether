/**
 * CoPlay room socket tests: invite join (same room), chat broadcast with
 * sender name + clientMsgId echo, late-joiner history, history cap.
 * Spawns the real server on a scratch port (simulated DB/Redis).
 * Run: node test/coplay_room_chat.test.js
 */
const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
const { io } = require('socket.io-client');

const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;
const ROOM = `duel-TEST${Date.now().toString(36).toUpperCase()}`;

function waitFor(socket, event, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), timeoutMs);
    socket.once(event, (payload) => { clearTimeout(t); resolve(payload); });
  });
}

async function guestToken(name) {
  const res = await fetch(`${BASE}/api/v1/auth/guest`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: name })
  });
  assert.strictEqual(res.status, 201, `guest mint for ${name}`);
  const data = await res.json();
  return data.token;
}

async function joinRoom(name) {
  const token = await guestToken(name);
  const socket = io(BASE, { auth: { token }, reconnection: false, timeout: 8000 });
  await waitFor(socket, 'connect');
  const existingP = waitFor(socket, 'existing-users');
  const historyP = waitFor(socket, 'chat-history');
  socket.emit('join-room', { roomId: ROOM, username: name, micEnabled: false, cameraEnabled: false });
  const [existing, history] = await Promise.all([existingP, historyP]);
  return { socket, existing, history };
}

(async () => {
  const server = spawn('node', [path.join(__dirname, '..', 'server', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), AUTO_MIGRATE: 'false', CORS_ORIGIN: 'http://127.0.0.1:4273' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let passed = 0;
  const check = (name) => { passed += 1; console.log(`  PASS ${name}`); };
  try {
    // Wait for the server to accept guest mints.
    let up = false;
    for (let i = 0; i < 40 && !up; i += 1) {
      try {
        const r = await fetch(`${BASE}/metrics`);
        up = r.ok;
      } catch { await new Promise((r) => setTimeout(r, 500)); }
    }
    assert.ok(up, 'server came up');

    const host = await joinRoom('HostAsha');
    assert.deepStrictEqual(host.existing, []);
    assert.deepStrictEqual(host.history, []);
    check('host joins empty room, empty chat history');

    // Friend joins via the same room code (the invite-link target).
    const friendJoinedP = waitFor(host.socket, 'user-joined');
    const friend = await joinRoom('FriendRavi');
    const joined = await friendJoinedP;
    assert.strictEqual(joined.username, 'FriendRavi');
    assert.strictEqual(joined.micEnabled, false, 'mic off by default on join');
    assert.strictEqual(friend.existing.length, 1);
    assert.strictEqual(friend.existing[0].username, 'HostAsha');
    check('invite join lands friend in same room; both see each other');

    // Chat crosses, with sender name + clientMsgId echo for dedupe.
    const friendMsgP = waitFor(friend.socket, 'chat-message');
    const hostEchoP = waitFor(host.socket, 'chat-message');
    host.socket.emit('send-chat-message', { text: 'hello from host', clientMsgId: 'c-test-1' });
    const [friendMsg, hostEcho] = await Promise.all([friendMsgP, hostEchoP]);
    assert.strictEqual(friendMsg.text, 'hello from host');
    assert.strictEqual(friendMsg.senderName, 'HostAsha');
    assert.strictEqual(hostEcho.clientMsgId, 'c-test-1');
    assert.ok(friendMsg.sentAt, 'sentAt timestamp present');
    check('chat broadcast with sender name, timestamp, clientMsgId echo');

    // Late joiner receives history.
    const late = await joinRoom('LateMeera');
    assert.strictEqual(late.history.length, 1);
    assert.strictEqual(late.history[0].text, 'hello from host');
    assert.strictEqual(late.existing.length, 2);
    check('late joiner gets chat history + existing participants');

    // History cap: flood 55 more, a new joiner sees at most 50.
    for (let i = 0; i < 55; i += 1) {
      host.socket.emit('send-chat-message', { text: `flood ${i}`, clientMsgId: `c-flood-${i}` });
    }
    await new Promise((r) => setTimeout(r, 1200));
    const capped = await joinRoom('CapCheck');
    assert.strictEqual(capped.history.length, 50);
    assert.strictEqual(capped.history[capped.history.length - 1].text, 'flood 54');
    check('chat history capped at 50, newest kept');

    for (const s of [host.socket, friend.socket, late.socket, capped.socket]) s.close();
    console.log(`\ncoplay_room_chat: ${passed} passed`);
  } finally {
    server.kill('SIGTERM');
  }
})().catch((err) => {
  console.error('FAIL', err);
  process.exit(1);
});
