/**
 * CoPlay room modes: solo / together / multiplayer.
 * Unit: mode parsing, invite link play+seed, same-seed derivation,
 * rotation codes, solo progress, score comparison.
 * Source guards: solo hides chat/camera, together splits side by
 * side, multiplayer rotate + friends wiring, URL preserves play=.
 * Run: node test/coplay_room_modes.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log(`  PASS ${name}`); }

(async () => {
  const invite = await import(pathToFileURL(
    path.join(root, 'client/src/modules/coplay/roomInvite.js')).href);
  const {
    parsePlayMode, buildInviteLink, parseInviteLink, seedFromRoom,
    rotateRoomCode, compareScores, loadSoloProgress, saveSoloProgress
  } = invite;

  check('play mode from URL; invite/legacy default together', () => {
    assert.strictEqual(parsePlayMode('?play=solo'), 'solo');
    assert.strictEqual(parsePlayMode('?play=together'), 'together');
    assert.strictEqual(parsePlayMode('?play=multiplayer'), 'multiplayer');
    assert.strictEqual(parsePlayMode('', { hasInvite: true }), 'together');
    assert.strictEqual(parsePlayMode('?play=bogus', { hasInvite: true }), 'together');
    assert.strictEqual(parsePlayMode('https://x.test/room/duel-ABC?play=solo'), 'solo');
  });

  check('invite link carries play + seed; legacy link shape unchanged', () => {
    assert.strictEqual(
      buildInviteLink({ origin: 'https://www.cogether.tech', roomId: 'duel-K7QX2M9P', gameId: '2048' }),
      'https://www.cogether.tech/room/duel-K7QX2M9P?mode=coplay&game=2048');
    const link = buildInviteLink({
      origin: 'https://www.cogether.tech', roomId: 'duel-K7QX2M9P',
      gameId: '2048', play: 'multiplayer', seed: 'abc123'
    });
    assert.strictEqual(link,
      'https://www.cogether.tech/room/duel-K7QX2M9P?mode=coplay&game=2048&play=multiplayer&seed=abc123');
    assert.deepStrictEqual(parseInviteLink(link), {
      roomId: 'duel-K7QX2M9P', gameId: '2048', play: 'multiplayer', seed: 'abc123'
    });
  });

  check('same room code gives both players the same seed', () => {
    assert.strictEqual(seedFromRoom('duel-K7QX2M9P'), seedFromRoom('duel-K7QX2M9P'));
    assert.notStrictEqual(seedFromRoom('duel-K7QX2M9P'), seedFromRoom('duel-OTHER123'));
    // Invite without explicit seed still derives the shared seed.
    assert.strictEqual(
      parseInviteLink('https://x.test/room/duel-K7QX2M9P?mode=coplay&game=2048').seed,
      seedFromRoom('duel-K7QX2M9P'));
  });

  check('rotation produces a fresh unguessable code', () => {
    const codes = new Set(Array.from({ length: 100 }, () => rotateRoomCode()));
    assert.strictEqual(codes.size, 100);
    for (const c of codes) assert.match(c, /^duel-[A-Z2-9]{8}$/);
  });

  check('score comparison for the leader banner', () => {
    assert.strictEqual(compareScores(10, 5), 'ahead');
    assert.strictEqual(compareScores(5, 10), 'behind');
    assert.strictEqual(compareScores(5, 5), 'tied');
    assert.strictEqual(compareScores(5, null), null);
  });

  check('solo progress persists best/last/plays', () => {
    const store = new Map();
    const storage = {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v)
    };
    assert.deepStrictEqual(loadSoloProgress(storage, '2048'),
      { best: 0, last: 0, plays: 0, updatedAt: null });
    saveSoloProgress(storage, '2048', { score: 120 });
    const done = saveSoloProgress(storage, '2048', { score: 80, finished: true });
    assert.strictEqual(done.best, 120);
    assert.strictEqual(done.last, 80);
    assert.strictEqual(done.plays, 1);
    assert.strictEqual(loadSoloProgress(storage, '2048').best, 120);
    assert.strictEqual(loadSoloProgress(null, '2048').best, 0); // no storage, no crash
  });

  const shell = read('client/src/modules/coplay/components/GameShell.jsx');
  const roomBar = read('client/src/modules/coplay/components/RoomBar.jsx');
  const arena = read('client/src/modules/coplay/components/GameSplitArena.jsx');
  const player = read('client/src/modules/coplay/components/GamePlayer.jsx');
  const server = read('server/server.js');

  check('solo: no chat rail, room bar, or camera/mic UI; leaderboard + progress', () => {
    assert.match(shell, /isSolo \? \(/); // solo bar instead of RoomBar
    assert.match(shell, /!isFullscreen && !isSolo/); // no social rail/chat
    assert.match(shell, /isCameraOverlayVisible && !isSolo/);
    assert.match(shell, /mode=\{playMode\}\s*\n\s*hidden=\{isSolo\}/);
    // Header is back+title only; cam/mic live once, below chat (rail,
    // which solo never mounts) — no duplicate toggles anywhere.
    const header = read('client/src/modules/coplay/components/GameHeader.jsx');
    const rail = read('client/src/modules/coplay/components/GameSocialRail.jsx');
    assert.doesNotMatch(header, /Race 2|Race 3|Invite friend|Mic off|Cam off/);
    assert.doesNotMatch(roomBar, /toggle-screen-share|room-bar-controls/);
    assert.doesNotMatch(rail, /party-room-panel|Copy code|Copy invite link|Enable mic|Enable cam/);
    assert.match(rail, /data-testid="chat-camera-row"/);
    assert.match(rail, /data-testid="camera-options-arrow"/);
    assert.strictEqual((shell.match(/onToggleCamera=/g) || []).length, 1);
    assert.strictEqual((shell.match(/onToggleMic=/g) || []).length, 1);
    assert.doesNotMatch(shell, /toggleScreenShare/);
    assert.match(shell, /data-testid="solo-leaderboard"/);
    assert.match(shell, /saveSoloProgress\(window\.localStorage/);
  });

  check('together: split panes, live score sync, leader banner, waiting pane', () => {
    assert.match(shell, /isSplitArena=\{!isSolo\}/);
    assert.match(shell, /sendChallengeBoardSync/);
    assert.match(shell, /sendChallengeScore/);
    assert.doesNotMatch(shell, /webrtc\.sendScore|webrtc\.peerScores/); // dead API gone
    assert.match(arena, /data-testid="leader-banner"/);
    assert.match(arena, /data-testid="waiting-pane"/);
    assert.match(arena, /leads by|You lead by|Tied/);
  });

  check('multiplayer: private room, rotate (server+fallback), friends panel', () => {
    assert.match(shell, /createPrivateRoom\(normalizedGame\.id, \{ maxCapacity: 4 \}\)/);
    assert.match(shell, /\/api\/v1\/coplay\/rooms\/\$\{encodeURIComponent\(roomId\)\}\/rotate/);
    assert.match(shell, /rotateRoomCode\(\)/);
    assert.match(server, /app\.post\('\/api\/v1\/coplay\/rooms\/:code\/rotate', authenticateToken/);
    assert.match(server, /host_user_id = \$3/); // host-only rotation
    assert.match(roomBar, /data-testid="rotate-invite"/);
    assert.match(roomBar, /data-testid="friends-panel"/);
    assert.match(roomBar, /friend-send-request/);
    assert.match(roomBar, /friend-accept/);
    assert.match(roomBar, /friend-remove/);
    assert.match(shell, /onSendRequest: sendFriendRequest/);
    assert.match(shell, /onRespond: respondFriendRequest/);
    assert.match(shell, /onRemove: removeFriend/);
  });

  check('URL preserves play= and GamePlayer forwards initialPlayMode', () => {
    assert.match(shell, /&play=\$\{playMode\}&seed=/);
    assert.match(shell, /initialPlayMode/);
    assert.match(player, /initialPlayMode = null/);
    assert.match(player, /initialPlayMode=\{initialPlayMode\}/);
    assert.match(shell, /buildInviteLink\(\{ roomId, gameId: normalizedGame\?\.id, play:/);
  });

  console.log(`\ncoplay_room_modes: ${passed} checks passed`);
})().catch((err) => { console.error(err); process.exit(1); });
