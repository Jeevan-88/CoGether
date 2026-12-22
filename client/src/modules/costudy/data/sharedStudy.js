// Solo / Together study — shared progress that impacts both partners.
// Together mode joins a named socket room; a lesson either partner
// completes is relayed, merged into the other's completed set and
// counted toward both XP totals. Late joiners request a state
// snapshot and union it (never un-completes anything).
import { io } from 'socket.io-client';
import { getSignalingUrl } from '../../../core/signalingConfig.js';
import { getAccessToken, getLegacyGuestToken, setLegacyGuestToken } from '../../../core/tokenStore.js';

const MODE_KEY = 'costudy.mode.v1';
const ROOM_KEY = 'costudy.sharedRoom.v1';

export function loadStudyMode() {
  try {
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('studyRoom');
    if (invite && /^[a-z0-9-]{4,32}$/i.test(invite)) {
      localStorage.setItem(MODE_KEY, 'together');
      localStorage.setItem(ROOM_KEY, invite.toLowerCase());
      return { mode: 'together', room: invite.toLowerCase() };
    }
    return {
      mode: localStorage.getItem(MODE_KEY) === 'together' ? 'together' : 'solo',
      room: localStorage.getItem(ROOM_KEY) || ''
    };
  } catch { return { mode: 'solo', room: '' }; }
}

export function saveStudyMode(mode, room) {
  try {
    localStorage.setItem(MODE_KEY, mode);
    if (room) localStorage.setItem(ROOM_KEY, room);
  } catch { /* private mode */ }
}

export function newRoomCode() {
  const words = ['tree', 'leaf', 'root', 'star', 'moon', 'book', 'code', 'quiz'];
  const w = words[Math.floor(Math.random() * words.length)];
  return `${w}-${Math.random().toString(36).slice(2, 7)}`;
}

async function authToken(username) {
  let token = getAccessToken() || getLegacyGuestToken();
  if (token) return token;
  try {
    const res = await fetch(`${getSignalingUrl()}/api/v1/auth/guest`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: username || 'Guest' })
    });
    if (res.ok) {
      const data = await res.json();
      token = data.token;
      if (token) setLegacyGuestToken(token);
    }
  } catch { /* offline — caller shows disconnected */ }
  return token;
}

/**
 * Connect to the shared room. Handlers:
 *  onPartner({name, online}) · onProgress({nodeId,title,from}) ·
 *  onState({completedNodeIds, from}) · onStatus(connected:boolean)
 * Returns { emitProgress, emitState, disconnect }.
 */
export async function connectSharedStudy({ room, username, getCompleted, onPartner, onProgress, onState, onStatus }) {
  const token = await authToken(username);
  const socket = io(getSignalingUrl(), {
    auth: { token }, reconnectionAttempts: 10, reconnectionDelay: 1000, timeout: 10000
  });
  socket.on('connect', () => {
    onStatus?.(true);
    socket.emit('costudy:join', { roomCode: room });
    socket.emit('costudy:state-request', {});
  });
  socket.on('disconnect', () => onStatus?.(false));
  socket.on('connect_error', () => onStatus?.(false));
  socket.on('costudy:partner', (p) => onPartner?.(p));
  socket.on('costudy:progress', (p) => { if (p?.nodeId) onProgress?.(p); });
  socket.on('costudy:state-request', () => {
    socket.emit('costudy:state', { completedNodeIds: [...(getCompleted?.() || [])].slice(0, 500) });
  });
  socket.on('costudy:state', (p) => { if (Array.isArray(p?.completedNodeIds)) onState?.(p); });
  return {
    emitProgress: (nodeId, title) => socket.emit('costudy:progress', { nodeId, title: String(title || '').slice(0, 120) }),
    disconnect: () => socket.disconnect()
  };
}
