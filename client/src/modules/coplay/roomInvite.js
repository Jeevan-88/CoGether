/**
 * CoPlay room invite links (Discord-style deep links).
 *
 * Canonical invite:  /room/<code>?mode=coplay&game=<gameId>
 * Opening it lands a guest straight in the same game room (App parses
 * /room/<code>, CoPlayGamesHub opens the play view with that room id).
 * Legacy links (?service=games&room=<code>, ?room=<code>&mode=games)
 * are still parsed by navigationHistory / parseRoomCodeInput.
 */

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Unguessable room code, e.g. "duel-K7QX2M9P" (40 bits). */
export function generateRoomCode(prefix = 'duel') {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return `${prefix}-${Array.from(bytes, (b) => CODE_ALPHABET[b % 32]).join('')}`;
}

export function buildInviteLink({ origin, roomId, gameId } = {}) {
  const base = (origin || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  const params = new URLSearchParams({ mode: 'coplay' });
  if (gameId) params.set('game', gameId);
  return `${base}/room/${encodeURIComponent(roomId)}?${params.toString()}`;
}

/**
 * Accept a pasted invite link OR a bare room code in join-by-code inputs.
 * Returns { roomId, gameId } or null when nothing usable was pasted.
 */
export function parseRoomCodeInput(input) {
  if (!input || typeof input !== 'string') return null;
  const text = input.trim();
  if (!text) return null;

  // Full or partial URL forms.
  const roomPath = text.match(/\/room\/([^/?#\s]+)/i);
  if (roomPath) {
    let gameId = null;
    try {
      const url = new URL(text, 'http://placeholder.invalid');
      gameId = url.searchParams.get('game');
    } catch { /* keep null */ }
    return { roomId: decodeURIComponent(roomPath[1]), gameId };
  }
  if (/[?&]room=/.test(text)) {
    try {
      const url = new URL(text, 'http://placeholder.invalid');
      const roomId = url.searchParams.get('room');
      if (roomId) return { roomId, gameId: url.searchParams.get('game') };
    } catch { /* fall through */ }
  }

  // Bare code: keep the host's exact casing for duel-XXXX codes (socket
  // rooms are case-sensitive); only trim whitespace.
  if (/^[A-Za-z0-9][A-Za-z0-9_-]{1,99}$/.test(text)) {
    return { roomId: text, gameId: null };
  }
  return null;
}

/** Normalize a server chat payload into the rail's display shape. */
export function normalizeChatMessage(msg, selfSocketId = null) {
  if (!msg) return null;
  const ts = msg.sentAt || msg.timestamp;
  let time = msg.time || null;
  if (!time && ts) {
    const d = new Date(ts);
    time = Number.isNaN(d.getTime())
      ? String(ts)
      : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return {
    id: msg.id || msg.clientMsgId || `${msg.senderId || 'peer'}-${ts || ''}-${msg.text || ''}`,
    clientMsgId: msg.clientMsgId || null,
    senderId: msg.senderId || null,
    sender: msg.senderName || msg.sender || 'Guest',
    text: msg.text || '',
    time: time || 'now',
    timestamp: ts || null,
    isLocal: Boolean(msg.isLocal) || (selfSocketId && msg.senderId === selfSocketId),
    pending: Boolean(msg.pending),
    undelivered: Boolean(msg.undelivered)
  };
}

/**
 * Merge optimistic local messages with server messages, dropping the
 * optimistic copy once the server echo (same clientMsgId) arrives, and
 * keep everything in chronological order.
 */
export function mergeChatMessages(localMessages = [], serverMessages = [], selfSocketId = null) {
  const server = (serverMessages || []).map((m) => normalizeChatMessage(m, selfSocketId)).filter(Boolean);
  const echoedClientIds = new Set(server.map((m) => m.clientMsgId).filter(Boolean));
  const seenIds = new Set();
  const merged = [];
  for (const m of server) {
    if (seenIds.has(m.id)) continue;
    seenIds.add(m.id);
    merged.push(m);
  }
  for (const raw of localMessages || []) {
    const m = normalizeChatMessage(raw, selfSocketId);
    if (!m) continue;
    if (m.clientMsgId && echoedClientIds.has(m.clientMsgId)) continue;
    if (seenIds.has(m.id)) continue;
    seenIds.add(m.id);
    merged.push(m);
  }
  return merged.sort((a, b) => {
    const ta = a.timestamp ? new Date(a.timestamp).getTime() : NaN;
    const tb = b.timestamp ? new Date(b.timestamp).getTime() : NaN;
    if (!Number.isNaN(ta) && !Number.isNaN(tb)) return ta - tb;
    return 0;
  });
}
