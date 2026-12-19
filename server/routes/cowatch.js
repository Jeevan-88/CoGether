/**
 * CoWatch extension-sync + authoritative playback-state routes.
 *
 *   GET  /api/v1/cowatch/rooms/:code/playback-state
 *   GET  /api/v1/cowatch/rooms/:code/extension-sync   (poll)
 *   POST /api/v1/cowatch/rooms/:code/extension-sync   (play/pause/seek/position)
 *
 * The browser extension cannot hold a Socket.IO session from a streaming
 * tab, so it polls/posts here with the user's normal Bearer access token
 * (header only, never in the URL). Every request is authenticated and
 * room-authorized: only the room host or a joined member may read state,
 * and state changes additionally obey the room control policy
 * (HOST_ONLY rooms: only the host's play/pause/seek applies; a member's
 * POSITION heartbeat is accepted as a drift report and answered with the
 * authoritative state, but never moves the anchor).
 *
 * This only synchronizes playback *state* between each viewer's own
 * authorized player. It does not fetch, proxy, or decrypt any media and
 * does not bypass DRM.
 *
 * Dependencies are injectable so the router is testable without
 * PostgreSQL/Redis (see test/cowatch_extension_sync.test.js).
 */

const express = require('express');
const { logger } = require('../../packages/observability');
// Default dependencies are required lazily inside the factory so that
// importing this module (e.g. simulation tests with injected fakes)
// does not open database/Redis connections.
const {
  computeAuthoritativeState,
  deriveRoomRole,
  canControlPlayback,
  validateExtensionSyncPayload
} = require('../services/cowatch/playbackState');

const ROOM_CODE_RE = /^[A-Za-z0-9_-]{2,64}$/;
const POLL_RATE_LIMIT_PER_MIN = parseInt(process.env.COWATCH_EXTENSION_POLL_PER_MIN || '120', 10);
const POST_RATE_LIMIT_PER_MIN = parseInt(process.env.COWATCH_EXTENSION_POST_PER_MIN || '60', 10);

function createCowatchSyncRouter(deps = {}) {
  const roomService = deps.roomService || require('../../services/cowatch/roomService');
  const authenticateToken = deps.authenticateToken || require('../../packages/auth').authenticateToken;
  const consumeRateLimit = deps.consumeRateLimit
    || ((key, limit, windowSeconds) => require('../../packages/redis').redis.consumeRateLimit(key, limit, windowSeconds));
  const broadcast = deps.broadcast || (() => {});
  const now = deps.now || (() => Date.now());

  const router = express.Router();

  function fail(res, status, error, message) {
    return res.status(status).json({ success: false, error, message });
  }

  async function rateLimit(req, res, kind, limit) {
    try {
      const userId = req.user?.id || req.user?.sub || 'anon';
      const rl = await consumeRateLimit(
        `cowatch:extension-sync:${kind}:${userId}:${req.params.code}`,
        limit,
        60
      );
      if (rl && !rl.allowed) {
        fail(res, 429, 'RATE_LIMITED', 'Too many extension-sync requests, please retry later.');
        return false;
      }
    } catch (_e) {
      // Fail open like the global limiter: a limiter outage must not
      // take playback sync down. Auth + room checks still apply.
    }
    return true;
  }

  /**
   * Authenticate (401 without a valid access/guest token) and authorize
   * against the room (404 unknown room, 403 non-member). Returns
   * { room, userId, role } or null after responding.
   */
  async function authorizeRoomRequest(req, res) {
    const userId = req.user?.id || req.user?.sub;
    if (!userId) {
      fail(res, 401, 'UNAUTHORIZED', 'Authentication required');
      return null;
    }
    const code = String(req.params.code || '');
    if (!ROOM_CODE_RE.test(code)) {
      fail(res, 400, 'INVALID_ROOM_CODE', 'Room code is invalid');
      return null;
    }
    const room = await roomService.getWatchRoomByCode(code);
    if (!room) {
      fail(res, 404, 'ROOM_NOT_FOUND', 'Watch room not found');
      return null;
    }
    const role = deriveRoomRole(room, userId);
    if (!role) {
      fail(res, 403, 'NOT_ROOM_MEMBER', 'Join the watch room before syncing playback');
      return null;
    }
    return { room, userId, role };
  }

  function statePayload(room, userId, role) {
    return {
      ...computeAuthoritativeState(room, now()),
      role,
      canControl: canControlPlayback(room, userId)
    };
  }

  async function handleGetState(req, res) {
    try {
      if (!(await rateLimit(req, res, 'poll', POLL_RATE_LIMIT_PER_MIN))) return;
      const auth = await authorizeRoomRequest(req, res);
      if (!auth) return;
      return res.json({ success: true, state: statePayload(auth.room, auth.userId, auth.role) });
    } catch (err) {
      logger.error('Failed to serve CoWatch playback state', { error: err.message });
      return fail(res, 500, 'INTERNAL_ERROR', 'Failed to retrieve playback state');
    }
  }

  // Late joiners and the extension poll the same authoritative state.
  router.get('/rooms/:code/playback-state', authenticateToken, handleGetState);
  router.get('/rooms/:code/extension-sync', authenticateToken, handleGetState);

  router.post('/rooms/:code/extension-sync', authenticateToken, async (req, res) => {
    try {
      if (!(await rateLimit(req, res, 'post', POST_RATE_LIMIT_PER_MIN))) return;
      const auth = await authorizeRoomRequest(req, res);
      if (!auth) return;
      const { room, userId, role } = auth;

      const validation = validateExtensionSyncPayload(req.body);
      if (!validation.valid) {
        return fail(res, 400, validation.error, validation.message);
      }
      const { action, positionSeconds, playbackRate, playing, sequenceNumber } = validation.value;
      const current = computeAuthoritativeState(room, now());

      if (sequenceNumber !== null && sequenceNumber <= current.sequenceNumber) {
        return res.status(409).json({
          success: false,
          error: 'STALE_SEQUENCE',
          message: 'A newer playback state already exists',
          state: statePayload(room, userId, role)
        });
      }

      const isController = canControlPlayback(room, userId);
      if (!isController) {
        if (action !== 'POSITION') {
          return res.status(403).json({
            success: false,
            error: 'HOST_ONLY',
            message: 'Only the room host can control playback',
            state: statePayload(room, userId, role)
          });
        }
        // Member heartbeat: report drift, never move the anchor.
        return res.json({
          success: true,
          applied: false,
          action,
          driftSeconds: positionSeconds - current.positionSeconds,
          state: statePayload(room, userId, role)
        });
      }

      const nextPlaybackState =
        action === 'PLAY' ? 'PLAYING'
        : action === 'PAUSE' ? 'PAUSED'
        : playing === null ? current.playbackState
        : playing ? 'PLAYING' : 'PAUSED';

      const updated = await roomService.updatePlaybackState({
        roomCode: room.room_code || req.params.code,
        userId,
        playbackState: nextPlaybackState,
        position: positionSeconds,
        // Preserve the room rate when the extension does not send one.
        playbackRate: playbackRate === null ? undefined : playbackRate,
        sequenceNumber: sequenceNumber === null ? undefined : sequenceNumber
      });

      const updatedRoom = { ...room, ...(updated || {}) };
      const state = statePayload(updatedRoom, userId, role);

      // Keep in-room socket clients in step with extension-driven changes.
      try {
        broadcast(state.roomCode, {
          action,
          playbackState: state.playbackState,
          position: state.positionSeconds,
          playbackRate: state.playbackRate,
          serverTimeMs: state.serverTimeMs,
          sequenceNumber: state.sequenceNumber,
          triggeredBy: req.user?.displayName || req.user?.username || 'Extension',
          source: 'extension'
        });
      } catch (_e) { /* broadcast is best-effort; state is already stored */ }

      return res.json({ success: true, applied: true, action, state });
    } catch (err) {
      if (err && err.statusCode === 403) {
        return fail(res, 403, 'HOST_ONLY', 'Only the room host can control playback');
      }
      if (err && err.statusCode === 404) {
        return fail(res, 404, 'ROOM_NOT_FOUND', 'Watch room not found');
      }
      logger.error('Failed to apply CoWatch extension sync', { error: err.message });
      return fail(res, 500, 'INTERNAL_ERROR', 'Failed to apply playback sync');
    }
  });

  return router;
}

module.exports = { createCowatchSyncRouter };
