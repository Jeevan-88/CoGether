/**
 * CoWatch authoritative playback state (pure, unit-testable).
 *
 * A watch room stores an anchor: (current_time_seconds, server_time_ms,
 * playback_state, playback_rate). The authoritative position "now" is
 * reconstructed from that anchor so a late joiner (or the browser
 * extension polling over HTTP) lands at the same instant as everyone
 * else instead of at the stale anchor position:
 *
 *   playing: position = anchor + max(0, nowMs - anchorMs) / 1000 * rate
 *   paused:  position = anchor
 *
 * Clock rules:
 * - A future anchor (clock skew / bad write) never moves position backwards.
 * - Missing/invalid anchor time or rate falls back to the anchor position
 *   at rate 1 rather than producing NaN.
 * - Position is clamped to [0, durationSeconds] when duration is known,
 *   and to a sane 24h ceiling otherwise.
 */

const MAX_POSITION_SECONDS = 24 * 60 * 60;
const MIN_PLAYBACK_RATE = 0.25;
const MAX_PLAYBACK_RATE = 4;
const EXTENSION_ACTIONS = ['PLAY', 'PAUSE', 'SEEK', 'POSITION'];

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function clampPosition(position, durationSeconds) {
  let p = Math.max(0, position);
  const duration = toFiniteNumber(durationSeconds);
  if (duration !== null && duration > 0) p = Math.min(p, duration);
  return Math.min(p, MAX_POSITION_SECONDS);
}

function normalizeRate(rate) {
  const r = toFiniteNumber(rate);
  if (r === null || r <= 0) return 1;
  return Math.min(MAX_PLAYBACK_RATE, Math.max(MIN_PLAYBACK_RATE, r));
}

/**
 * Build the authoritative state for a room row (snake_case DB fields,
 * as returned by cowatchRoomService.getWatchRoomByCode).
 * nowMs is injectable for tests.
 */
function computeAuthoritativeState(room, nowMs = Date.now()) {
  const anchorPosition = clampPosition(
    toFiniteNumber(room?.current_time_seconds) ?? 0,
    room?.content_duration
  );
  const anchorServerTimeMs = toFiniteNumber(room?.server_time_ms);
  const playbackRate = normalizeRate(room?.playback_rate);
  const playing = String(room?.playback_state || 'PAUSED').toUpperCase() === 'PLAYING';

  let positionSeconds = anchorPosition;
  if (playing && anchorServerTimeMs !== null) {
    const elapsedSeconds = Math.max(0, nowMs - anchorServerTimeMs) / 1000;
    positionSeconds = clampPosition(
      anchorPosition + elapsedSeconds * playbackRate,
      room?.content_duration
    );
  }

  return {
    roomCode: room?.room_code || room?.room_id || null,
    contentId: room?.content_id || null,
    title: room?.content_title || room?.title || null,
    playbackState: playing ? 'PLAYING' : 'PAUSED',
    playing,
    // Position a client should seek to right now.
    positionSeconds,
    currentPosition: positionSeconds,
    // Anchor the position was computed from (for client-side extrapolation).
    anchorPositionSeconds: anchorPosition,
    anchorServerTimeMs,
    serverTimeMs: nowMs,
    playbackRate,
    sequenceNumber: toFiniteNumber(room?.sequence_number) ?? 0,
    controlPolicy: room?.control_policy || 'HOST_ONLY',
    isLocked: Boolean(room?.is_locked),
    durationSeconds: toFiniteNumber(room?.content_duration)
  };
}

/** Role is always derived server-side; body-supplied roles are ignored. */
function deriveRoomRole(room, userId) {
  if (!room || !userId) return null;
  if (room.host_user_id && room.host_user_id === userId) return 'HOST';
  const members = Array.isArray(room.members) ? room.members : [];
  if (members.some((m) => m && m.user_id === userId)) return 'MEMBER';
  return null;
}

function canControlPlayback(room, userId) {
  const role = deriveRoomRole(room, userId);
  if (!role) return false;
  if (role === 'HOST') return true;
  return String(room?.control_policy || 'HOST_ONLY').toUpperCase() === 'EVERYONE';
}

/**
 * Validate an extension-sync POST body.
 * Returns { valid, error?, value? } where value is the normalized command:
 * { action, positionSeconds, playbackRate|null, playing|null, sequenceNumber|null }
 */
function validateExtensionSyncPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'INVALID_BODY', message: 'Request body must be a JSON object' };
  }

  const action = String(body.action || '').trim().toUpperCase();
  if (!EXTENSION_ACTIONS.includes(action)) {
    return {
      valid: false,
      error: 'INVALID_ACTION',
      message: `action must be one of ${EXTENSION_ACTIONS.join(', ')}`
    };
  }

  const positionSeconds = toFiniteNumber(body.positionSeconds ?? body.position ?? body.time);
  if (positionSeconds === null || positionSeconds < 0 || positionSeconds > MAX_POSITION_SECONDS) {
    return {
      valid: false,
      error: 'INVALID_POSITION',
      message: `positionSeconds must be a number between 0 and ${MAX_POSITION_SECONDS}`
    };
  }

  let playbackRate = null;
  if (body.playbackRate !== undefined && body.playbackRate !== null) {
    const rate = toFiniteNumber(body.playbackRate);
    if (rate === null || rate < MIN_PLAYBACK_RATE || rate > MAX_PLAYBACK_RATE) {
      return {
        valid: false,
        error: 'INVALID_PLAYBACK_RATE',
        message: `playbackRate must be between ${MIN_PLAYBACK_RATE} and ${MAX_PLAYBACK_RATE}`
      };
    }
    playbackRate = rate;
  }

  let playing = null;
  if (body.playing !== undefined && body.playing !== null) {
    if (typeof body.playing !== 'boolean') {
      return { valid: false, error: 'INVALID_PLAYING', message: 'playing must be a boolean' };
    }
    playing = body.playing;
  }

  let sequenceNumber = null;
  if (body.sequenceNumber !== undefined && body.sequenceNumber !== null) {
    const seq = toFiniteNumber(body.sequenceNumber);
    if (seq === null || !Number.isInteger(seq) || seq < 0) {
      return {
        valid: false,
        error: 'INVALID_SEQUENCE',
        message: 'sequenceNumber must be a non-negative integer'
      };
    }
    sequenceNumber = seq;
  }

  return {
    valid: true,
    value: { action, positionSeconds, playbackRate, playing, sequenceNumber }
  };
}

module.exports = {
  MAX_POSITION_SECONDS,
  MIN_PLAYBACK_RATE,
  MAX_PLAYBACK_RATE,
  EXTENSION_ACTIONS,
  computeAuthoritativeState,
  deriveRoomRole,
  canControlPlayback,
  validateExtensionSyncPayload,
  clampPosition,
  normalizeRate
};
