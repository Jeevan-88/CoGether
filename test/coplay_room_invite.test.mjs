/**
 * CoPlay room invite + chat merge unit tests.
 * Run: node test/coplay_room_invite.test.mjs
 */
import assert from 'node:assert';
import {
  generateRoomCode,
  buildInviteLink,
  parseRoomCodeInput,
  mergeChatMessages,
  normalizeChatMessage
} from '../client/src/modules/coplay/roomInvite.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`  PASS ${name}`);
}

check('room codes are unguessable-shaped and unique', () => {
  const codes = new Set(Array.from({ length: 200 }, () => generateRoomCode()));
  assert.strictEqual(codes.size, 200);
  for (const c of codes) assert.match(c, /^duel-[A-Z2-9]{8}$/);
});

check('invite link is a /room/<code> deep link with game', () => {
  const link = buildInviteLink({ origin: 'https://www.cogether.tech/', roomId: 'duel-K7QX2M9P', gameId: 'metro-rush' });
  assert.strictEqual(link, 'https://www.cogether.tech/room/duel-K7QX2M9P?mode=coplay&game=metro-rush');
});

check('parseRoomCodeInput accepts link, legacy link, and bare code (case preserved)', () => {
  assert.deepStrictEqual(
    parseRoomCodeInput('https://www.cogether.tech/room/duel-K7QX2M9P?mode=coplay&game=2048'),
    { roomId: 'duel-K7QX2M9P', gameId: '2048' }
  );
  assert.deepStrictEqual(
    parseRoomCodeInput('https://www.cogether.tech?service=games&room=duel-AbC123'),
    { roomId: 'duel-AbC123', gameId: null }
  );
  assert.deepStrictEqual(parseRoomCodeInput('  duel-K7QX2M9P '), { roomId: 'duel-K7QX2M9P', gameId: null });
  assert.strictEqual(parseRoomCodeInput(''), null);
  assert.strictEqual(parseRoomCodeInput('not a code!!'), null);
});

check('normalizeChatMessage maps server senderName/sentAt', () => {
  const m = normalizeChatMessage({
    id: 'msg-1', senderId: 's1', senderName: 'Asha', text: 'hi',
    sentAt: '2026-12-19T17:00:00.000Z', timestamp: '10:30 PM'
  });
  assert.strictEqual(m.sender, 'Asha');
  assert.ok(m.time.length > 0);
});

check('mergeChatMessages dedupes optimistic copy on server echo and orders', () => {
  const local = [{
    id: 'c-1', clientMsgId: 'c-1', sender: 'You', text: 'hello',
    sentAt: '2026-12-19T17:00:01.000Z', isLocal: true
  }];
  const server = [
    { id: 'msg-0', senderName: 'Asha', text: 'earlier', sentAt: '2026-12-19T17:00:00.000Z' },
    { id: 'msg-1', clientMsgId: 'c-1', senderName: 'You', text: 'hello', sentAt: '2026-12-19T17:00:01.000Z' },
    { id: 'msg-1', clientMsgId: 'c-1', senderName: 'You', text: 'hello', sentAt: '2026-12-19T17:00:01.000Z' }
  ];
  const merged = mergeChatMessages(local, server);
  assert.deepStrictEqual(merged.map((m) => m.text), ['earlier', 'hello']);
});

check('mergeChatMessages keeps undelivered offline message visible', () => {
  const merged = mergeChatMessages(
    [{ id: 'c-9', clientMsgId: 'c-9', sender: 'You', text: 'anyone?', undelivered: true, isLocal: true }],
    []
  );
  assert.strictEqual(merged.length, 1);
  assert.strictEqual(merged[0].undelivered, true);
});

console.log(`\ncoplay_room_invite: ${passed} passed`);
