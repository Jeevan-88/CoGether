/**
 * CoGether Cinema Sync Companion — Background Service Worker
 *
 * Synchronizes playback *state* (play / pause / seek / position) between
 * a CoWatch party room and this browser's streaming tab, where each
 * viewer watches on their own authorized account. It never fetches,
 * proxies, or decrypts media and does not bypass DRM.
 *
 * Server contract (server/routes/cowatch.js):
 *   GET  {serverUrl}/api/v1/cowatch/rooms/{roomCode}/extension-sync
 *   POST {serverUrl}/api/v1/cowatch/rooms/{roomCode}/extension-sync
 *        { action: 'PLAY'|'PAUSE'|'SEEK'|'POSITION', positionSeconds, playbackRate }
 * Both require the user's scoped CoWatch extension token (cgext_…,
 * minted in CoWatch, hashed at rest server-side, expiring and
 * revocable) as `Authorization: Bearer <token>` (header only, never
 * in the URL) and room membership; HOST_ONLY rooms only apply the
 * host's controls. The token is accepted only by these endpoints —
 * it is not an account access token.
 *
 * The token is stored in chrome.storage.local on this device only.
 * Treat it like a password until it expires or you revoke it in
 * CoWatch.
 */

const POLL_INTERVAL_MS = 2000;
const STORAGE_KEY = 'cogetherSyncConfig';

let config = null; // { serverUrl, extensionToken, roomCode }
let pollTimer = null;
let status = 'disconnected'; // disconnected | connected | error
let lastSequence = -1;
let lastRemoteApply = { at: 0, positionSeconds: null };

function normalizeServerUrl(raw) {
  const value = String(raw || '').trim().replace(/\/+$/, '');
  let url;
  try {
    url = new URL(value);
  } catch (_e) {
    return null;
  }
  const isLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalhost)) {
    return null; // never send the extension token over plaintext HTTP
  }
  return url.origin;
}

function syncUrl() {
  return `${config.serverUrl}/api/v1/cowatch/rooms/${encodeURIComponent(config.roomCode)}/extension-sync`;
}

async function apiRequest(method, body) {
  const res = await fetch(syncUrl(), {
    method,
    headers: {
      Authorization: `Bearer ${config.extensionToken}`,
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function setStatus(next, detail) {
  status = next;
  broadcastToPopup({ status: next, room: config?.roomCode || null, detail: detail || null });
  notifyActiveTab({
    action: 'SYNC_STATUS',
    connected: next === 'connected',
    room: config?.roomCode || null
  });
}

function applyRemoteState(state) {
  if (!state) return;
  lastSequence = Math.max(lastSequence, Number(state.sequenceNumber) || 0);
  lastRemoteApply = { at: Date.now(), positionSeconds: state.positionSeconds };
  notifyActiveTab({
    action: 'EXEC_SYNC',
    playing: Boolean(state.playing),
    positionSeconds: state.positionSeconds,
    playbackRate: state.playbackRate,
    serverTimeMs: state.serverTimeMs
  });
}

async function pollOnce() {
  if (!config) return;
  try {
    const { status: httpStatus, data } = await apiRequest('GET');
    if (httpStatus === 200 && data.success) {
      if (status !== 'connected') setStatus('connected');
      // The content script no-ops when already in sync, so applying
      // every poll also corrects drift for late joiners.
      applyRemoteState(data.state);
    } else if (httpStatus === 401 || httpStatus === 403 || httpStatus === 404) {
      setStatus('error', data.message || data.error || `HTTP ${httpStatus}`);
      stopPolling();
    }
    // 429 / 5xx / network blips: keep polling, next tick retries.
  } catch (_e) {
    // Offline or server down: keep polling quietly.
  }
}

function startPolling() {
  stopPolling();
  pollOnce();
  pollTimer = setInterval(pollOnce, POLL_INTERVAL_MS);
}

function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

async function connectToRoom({ roomCode, serverUrl, extensionToken, accessToken }) {
  const stored = (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY] || {};
  const next = {
    roomCode: String(roomCode || stored.roomCode || '').trim(),
    serverUrl: normalizeServerUrl(serverUrl || stored.serverUrl || 'http://localhost:3001'),
    // accessToken is the pre-Sprint-3 storage field; migrate on read.
    extensionToken: String(extensionToken || accessToken || stored.extensionToken || stored.accessToken || '').trim()
  };
  if (!next.roomCode || !next.serverUrl || !next.extensionToken) {
    setStatus('error', 'Room code, an https (or localhost) server URL, and your extension token are required');
    return { success: false, error: 'MISSING_CONFIG' };
  }
  config = next;
  lastSequence = -1;
  await chrome.storage.local.set({ [STORAGE_KEY]: config });
  startPolling();
  return { success: true, roomCode: config.roomCode };
}

function disconnectRoom() {
  stopPolling();
  const room = config?.roomCode || null;
  config = null;
  status = 'disconnected';
  broadcastToPopup({ status: 'disconnected', room });
  notifyActiveTab({ action: 'SYNC_STATUS', connected: false });
}

// Local tab played/paused/seeked: post it; the server decides whether
// this user may control the room and answers with authoritative state.
async function broadcastMediaEvent(eventType, time, playbackRate) {
  if (!config) return;
  const action = String(eventType || '').toUpperCase();
  if (!['PLAY', 'PAUSE', 'SEEK', 'POSITION'].includes(action)) return;
  // Suppress the echo of a state we just applied from the room.
  if (
    Date.now() - lastRemoteApply.at < 1200
    && lastRemoteApply.positionSeconds !== null
    && Math.abs(Number(time) - lastRemoteApply.positionSeconds) < 2
  ) {
    return;
  }
  try {
    const { status: httpStatus, data } = await apiRequest('POST', {
      action,
      positionSeconds: Number(time),
      playbackRate: Number(playbackRate) || undefined
    });
    if (httpStatus === 200 && data.success) {
      if (data.applied === false && data.state) applyRemoteState(data.state);
      else if (data.state) lastSequence = Math.max(lastSequence, Number(data.state.sequenceNumber) || 0);
    } else if (httpStatus === 403 && data.state) {
      // HOST_ONLY room and we are not the host: snap back to room state.
      applyRemoteState(data.state);
    }
  } catch (_e) {
    // Next poll resynchronizes us.
  }
}

function notifyActiveTab(message) {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs && tabs[0] && tabs[0].id) {
      chrome.tabs.sendMessage(tabs[0].id, message).catch(() => {
        // Tab might not be a matching streaming tab, which is normal.
      });
    }
  });
}

function broadcastToPopup(data) {
  chrome.runtime.sendMessage({ from: 'background', ...data }).catch(() => {});
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'JOIN_ROOM') {
    connectToRoom(request).then(sendResponse);
  } else if (request.action === 'LEAVE_ROOM') {
    disconnectRoom();
    sendResponse({ success: true });
  } else if (request.action === 'GET_STATUS') {
    sendResponse({
      isConnected: status === 'connected',
      status,
      roomCode: config?.roomCode || null
    });
  } else if (request.action === 'MEDIA_EVENT') {
    broadcastMediaEvent(request.event, request.time, request.playbackRate);
    sendResponse({ received: true });
  }
  return true;
});
