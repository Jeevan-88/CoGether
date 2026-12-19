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

export const PLAY_MODES = ['solo', 'together', 'multiplayer'];

/**
 * Room mode from the URL: ?play=solo|together|multiplayer.
 * Invite links (and any link without an explicit mode) default to
 * 'together' so existing room/chat/invite behaviour is preserved;
 * solo is only entered when explicitly requested.
 */
export function parsePlayMode(search = '', { hasInvite = false } = {}) {
  let play = null;
  try {
    const qs = typeof search === 'string' && search.includes('://')
      ? new URL(search).search
      : search;
    play = new URLSearchParams(qs || '').get('play');
  } catch { play = null; }
  if (PLAY_MODES.includes(play)) return play;
  return 'together'; // invite default (hasInvite) and legacy default alike
}

/** Deterministic per-room seed: both players derive the same value
 *  from the room code, so each plays their own copy of the same game. */
export function seedFromRoom(roomId) {
  const text = String(roomId || 'cogether');
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Fresh code for link rotation; the old link no longer reaches the host. */
export function rotateRoomCode() {
  return generateRoomCode();
}

export function buildInviteLink({ origin, roomId, gameId, play = null, seed } = {}) {
  const base = (origin || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  const params = new URLSearchParams({ mode: 'coplay' });
  if (gameId) params.set('game', gameId);
  if (PLAY_MODES.includes(play) && play !== 'solo') params.set('play', play);
  if (seed) params.set('seed', seed);
  return `${base}/room/${encodeURIComponent(roomId)}?${params.toString()}`;
}

/** Full invite parse (room + game + mode + seed); parseRoomCodeInput
 *  keeps its original { roomId, gameId } shape for existing callers. */
export function parseInviteLink(input) {
  const base = parseRoomCodeInput(input);
  if (!base) return null;
  let play = 'together';
  let seed = null;
  try {
    const url = new URL(String(input), 'http://placeholder.invalid');
    play = parsePlayMode(url.search, { hasInvite: true });
    seed = url.searchParams.get('seed');
  } catch { /* bare code */ }
  return { ...base, play, seed: seed || seedFromRoom(base.roomId) };
}

/** Who is ahead right now: 'ahead' | 'behind' | 'tied' | null (no peer yet). */
export function compareScores(localScore, remoteScore) {
  if (typeof remoteScore !== 'number' || Number.isNaN(remoteScore)) return null;
  const local = typeof localScore === 'number' ? localScore : 0;
  if (local > remoteScore) return 'ahead';
  if (local < remoteScore) return 'behind';
  return 'tied';
}

const soloKey = (gameId) => `cogether:solo:${gameId || 'unknown'}`;

/** Solo progress in localStorage (no REST progress API exists yet;
 *  leaderboard reads are server-side, score writes go via socket). */
export function loadSoloProgress(storage, gameId) {
  try {
    const raw = storage?.getItem(soloKey(gameId));
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      return {
        best: Number(parsed.best) || 0,
        last: Number(parsed.last) || 0,
        plays: Number(parsed.plays) || 0,
        updatedAt: parsed.updatedAt || null
      };
    }
  } catch { /* corrupted/blocked storage */ }
  return { best: 0, last: 0, plays: 0, updatedAt: null };
}

export function saveSoloProgress(storage, gameId, { score = 0, finished = false } = {}) {
  const prev = loadSoloProgress(storage, gameId);
  const next = {
    best: Math.max(prev.best, Number(score) || 0),
    last: Number(score) || 0,
    plays: prev.plays + (finished ? 1 : 0),
    updatedAt: new Date().toISOString()
  };
  try { storage?.setItem(soloKey(gameId), JSON.stringify(next)); } catch { /* quota/private mode */ }
  return next;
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
