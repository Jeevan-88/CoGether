/**
 * CoStudy per-user progress API (mounted at /api/v1/costudy):
 *
 *   GET  /progress              own progress only
 *   POST /nodes/:id/complete    record own node progress
 *
 * Replaces the old inline handlers in server.js, which silently wrote
 * progress for user 'anonymous' when no/invalid token was presented and
 * returned an empty success payload for unauthenticated reads. Now:
 *  - a valid non-guest access token is required (401 otherwise; guest
 *    sessions are ephemeral, their progress stays in local storage);
 *  - the user id always comes from the token — a userId in the query or
 *    body that does not match the token is rejected (403), never honoured;
 *  - payloads are validated (status enum, score/mastery 0..100);
 *  - unknown node ids surface as 404 (FK violation), not 500.
 *
 * Dependencies are injectable for simulation tests
 * (test/costudy_seed_progress.test.js), following routes/cowatch.js.
 * Rate limiting fails open like the global /api limiter.
 */

const express = require('express');
const { logger } = require('../../packages/observability');

const NODE_ID_RE = /^[a-z0-9_]{1,100}$/;
const ALLOWED_STATUSES = ['IN_PROGRESS', 'COMPLETED', 'MASTERED'];

function validateProgressBody(body) {
  if (body === undefined || body === null) body = {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'INVALID_BODY', message: 'Request body must be a JSON object.' };
  }
  const status = body.status === undefined ? 'COMPLETED' : body.status;
  if (!ALLOWED_STATUSES.includes(status)) {
    return { valid: false, error: 'INVALID_STATUS', message: `status must be one of ${ALLOWED_STATUSES.join(', ')}.` };
  }
  const score = body.score === undefined ? 100 : body.score;
  const masteryPct = body.masteryPct === undefined ? 100 : body.masteryPct;
  for (const [name, value] of [['score', score], ['masteryPct', masteryPct]]) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
      return { valid: false, error: 'INVALID_SCORE', message: `${name} must be a number between 0 and 100.` };
    }
  }
  return {
    valid: true,
    value: { status, score: Math.round(score), masteryPct: Math.round(masteryPct) }
  };
}

function createCostudyProgressRouter(deps = {}) {
  const env = deps.env || process.env;
  const authenticateToken = deps.authenticateToken
    || require('../../packages/auth').authenticateToken;
  const repository = deps.repository
    || require('../../services/costudy/learningRepository').learningRepository;
  const consumeRateLimit = deps.consumeRateLimit
    || ((key, limit, windowSeconds) => require('../../packages/redis').redis.consumeRateLimit(key, limit, windowSeconds));
  const getLimit = parseInt(env.COSTUDY_PROGRESS_GET_PER_MIN || '120', 10);
  const postLimit = parseInt(env.COSTUDY_PROGRESS_POST_PER_MIN || '60', 10);

  const router = express.Router();

  function fail(res, status, error, message) {
    return res.status(status).json({ success: false, error, message });
  }

  // Returns the token user id, or null after responding 401/403.
  function requireOwnUser(req, res, claimedUserId) {
    const userId = req.user?.id || req.user?.sub;
    if (!userId || req.user?.isGuest) {
      fail(res, 401, 'AUTHENTICATION_REQUIRED',
        'Sign in to sync CoStudy progress. Guest progress is kept on this device only.');
      return null;
    }
    if (claimedUserId !== undefined && claimedUserId !== null && String(claimedUserId) !== String(userId)) {
      fail(res, 403, 'OWNERSHIP_MISMATCH', 'You can only read or write your own progress.');
      return null;
    }
    return userId;
  }

  async function rateLimit(req, res, kind, limit, userId) {
    try {
      const rl = await consumeRateLimit(`costudy:progress:${kind}:${userId}`, limit, 60);
      if (rl && !rl.allowed) {
        fail(res, 429, 'RATE_LIMITED', 'Too many progress requests, please retry later.');
        return false;
      }
    } catch (_e) { /* fail open, like the global /api limiter */ }
    return true;
  }

  router.get('/progress', authenticateToken, async (req, res) => {
    try {
      const userId = requireOwnUser(req, res, req.query.userId);
      if (!userId) return;
      if (!(await rateLimit(req, res, 'get', getLimit, userId))) return;
      const progress = await repository.getUserCityProgress(userId);
      const completedNodes = progress?.completedNodes || [];
      const totalScore = Number(progress?.totalScore) || 0;
      return res.json({
        success: true,
        completedNodes,
        completedNodeIds: completedNodes
          .filter((n) => n.status === 'COMPLETED' || n.status === 'MASTERED')
          .map((n) => n.node_id),
        unlocks: progress?.unlocks || [],
        totalScore,
        progress: {
          xp: totalScore,
          level: 1 + Math.floor(totalScore / 200),
          streakDays: Number(progress?.streakDays) || 0
        }
      });
    } catch (err) {
      logger.error('Failed to get CoStudy progress', { error: err.message });
      return fail(res, 500, 'INTERNAL_ERROR', 'Failed to retrieve progress');
    }
  });

  router.post('/nodes/:id/complete', authenticateToken, async (req, res) => {
    try {
      const userId = requireOwnUser(req, res, req.body?.userId);
      if (!userId) return;
      const nodeId = String(req.params.id || '');
      if (!NODE_ID_RE.test(nodeId)) {
        return fail(res, 400, 'INVALID_NODE_ID', 'Node id is invalid.');
      }
      const validation = validateProgressBody(req.body);
      if (!validation.valid) return fail(res, 400, validation.error, validation.message);
      if (!(await rateLimit(req, res, 'post', postLimit, userId))) return;
      const record = await repository.recordNodeProgress(userId, nodeId, validation.value);
      return res.json({ success: true, progress: record });
    } catch (err) {
      if (err && err.code === '23503') { // FK: node_id not in costudy.learning_nodes
        return fail(res, 404, 'NODE_NOT_FOUND', 'This lesson node does not exist.');
      }
      logger.error('Failed to record CoStudy progress', { error: err.message });
      return fail(res, 500, 'INTERNAL_ERROR', 'Failed to record progress');
    }
  });

  return router;
}

module.exports = { createCostudyProgressRouter, validateProgressBody };
