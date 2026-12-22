const express = require('express');
const http = require('http');
const cors = require('cors');
const { Server } = require('socket.io');

// Foundational Platform Packages
const { getConfig, getSanitizedConfig } = require('../packages/config');
const { logger, correlationMiddleware, metrics } = require('../packages/observability');
const { 
  authenticateToken, requireEntitlement, requireMember, createGuestSession, verifyToken, signToken,
  validateAndRotateSession, revokeSession, revokeAllUserSessions, getGoogleAuthUrl, exchangeCodeForTokens, validateGuestSession
} = require('../packages/auth');
const { db } = require('../packages/database');
const { redis } = require('../packages/redis');
const { validateGuestSessionInput } = require('../packages/contracts');
const { gameRepository } = require('../services/coplay/gameRepository');
const { gameSessionManager, SessionState } = require('../services/coplay/gameSessionManager');
const { favoriteService } = require('../services/coplay/favoriteService');
const { leaderboardService } = require('../services/coplay/leaderboardService');
const { getIceConfiguration, getIceConfigurationAsync } = require('../packages/webrtc');
const { userService, profileService, inviteService } = require('../services/identity');
const cowatchContentRepo = require('../services/cowatch/contentRepository');
const cowatchRoomService = require('../services/cowatch/roomService');
const { cityRepository } = require('../services/costudy/cityRepository');
const { learningRepository } = require('../services/costudy/learningRepository');
const { submissionService } = require('../services/costudy/submissionService');
const { interviewService } = require('../services/costudy/interviewService');
const { friendService, messagingService } = require('../services/social');
const { privateRoomService } = require('../services/coplay/privateRoomService');
const { r2Service } = require('./services/r2Service');
const { discoveryService } = require('./services/cowatch/discoveryService');
// CoWatch extension-sync / authoritative state / rights gating (see
// server/routes/cowatch.js, server/services/cowatch/{playbackState,rightsGate}.js)
const { createCowatchSyncRouter } = require('./routes/cowatch');
// CoShop /go/<slug> affiliate redirect + CoStudy progress (authenticated,
// own-user only) + CoStudy catalog seed (see server/routes/{coshop,costudy}.js,
// server/services/{coshop/goRedirect,costudy/seedCatalog}.js)
const { createCoshopGoRouter } = require('./routes/coshop');
const { createCostudyProgressRouter } = require('./routes/costudy');
const { seedCostudyCatalogOnBoot } = require('./services/costudy/seedCatalog');
const { computeAuthoritativeState, validateExtensionSyncPayload } = require('./services/cowatch/playbackState');
const { gateMovieCatalogEntry, sanitizeRoomMovie } = require('./services/cowatch/rightsGate');
let movieCatalogData = [];
try {
  movieCatalogData = require('./data/movieCatalog.json');
} catch (e) {
  movieCatalogData = [];
}

const path = require('path');

const app = express();
app.disable('x-powered-by');
// Only trust proxy headers when explicitly configured (e.g. 1 hop behind
// Render/Vercel). Default 0 = req.ip is the socket peer, XFF is ignored.
const trustProxyHops = parseInt(process.env.TRUST_PROXY_HOPS || '0', 10);
if (trustProxyHops > 0) app.set('trust proxy', trustProxyHops);

// Baseline API security headers. A full CSP belongs on the HTML-serving
// frontend (Vercel) because this process primarily serves JSON/WebSockets.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  // This process serves JSON/WebSockets/static uploads, never HTML apps.
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  if (process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Credentialed CORS must be an explicit allowlist of EXACT origins
// (auth audit §9/§12): no *.cogether.tech wildcard — a compromised or
// claimed subdomain must not become a credentialed origin — and no
// *.vercel.app either. Staging/preview origins are added explicitly via
// CLIENT_URL / ALLOWED_ORIGINS / CORS_ORIGIN (comma-separated exact
// origins; '*' entries are ignored, never honoured with credentials).
// Localhost is non-production only. Socket.IO reuses isOriginAllowed.
const isProdLikeEnv = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
const EXACT_ALLOWED_ORIGINS = new Set([
  'https://www.cogether.tech',
  'https://cogether.tech'
]);
const localhostOriginRegexes = isProdLikeEnv ? [] : [
  /^http:\/\/localhost:(?:3000|3001|5173|5174)$/,
  /^http:\/\/127\.0\.0\.1:(?:3000|3001|5173|5174)$/
];

function configuredExactOrigins() {
  const origins = new Set();
  for (const value of [process.env.CLIENT_URL, process.env.ALLOWED_ORIGINS, process.env.CORS_ORIGIN]) {
    if (!value) continue;
    for (const entry of String(value).split(',')) {
      const origin = entry.trim().replace(/\/+$/, '');
      if (origin && origin !== '*') origins.add(origin);
    }
  }
  return origins;
}

function isOriginAllowed(origin) {
  if (!origin) return true; // Non-browser / server-to-server / curl
  const normalized = String(origin).replace(/\/+$/, '');
  if (EXACT_ALLOWED_ORIGINS.has(normalized)) return true;
  if (configuredExactOrigins().has(normalized)) return true;
  return localhostOriginRegexes.some((re) => re.test(normalized));
}

app.use(cors({
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      callback(null, origin || true);
    } else {
      // Deny CORS without turning a cross-origin probe into a 500.
      callback(null, false);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'X-Correlation-ID', 'x-cogether-client']
}));

// Centralized refresh token cookie configuration
function getRefreshCookieOptions() {
  const cfg = getConfig();
  const isProdLike = process.env.NODE_ENV === 'production' || 
                     process.env.NODE_ENV === 'staging' || 
                     process.env.STAGING === 'true' || 
                     cfg.isProd ||
                     (process.env.DATABASE_URL && process.env.DATABASE_URL.includes('rds.amazonaws.com'));
  return {
    httpOnly: true,
    secure: isProdLike,
    sameSite: isProdLike ? 'none' : 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  };
}

// Capture raw body bytes only for the Razorpay webhook: its HMAC
// signature is computed over the exact bytes Razorpay sent.
app.use(express.json({
  limit: '10mb',
  verify: (req, _res, buf) => {
    if (req.originalUrl && req.originalUrl.split('?')[0] === '/api/v1/billing/keypass/webhook') {
      req.rawBody = buf;
    }
  },
}));
app.use('/uploads', express.static(path.join(__dirname, '../client/public/uploads')));

// Lightweight cookie parsing middleware
app.use((req, res, next) => {
  req.cookies = {};
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    cookieHeader.split(';').forEach((part) => {
      const eq = part.indexOf('=');
      const key = eq > -1 ? part.slice(0, eq).trim() : '';
      const val = eq > -1 ? part.slice(eq + 1).trim() : '';
      if (key && val) {
        try {
          req.cookies[key] = decodeURIComponent(val);
        } catch (e) {
          req.cookies[key] = val;
        }
      }
    });
  }
  next();
});

app.use(correlationMiddleware);

// Global API rate limiting (Redis-backed when available). Generous ceiling
// for normal use; tighter bucket for expensive/abusable POST endpoints.
// Health checks are exempt so platform probes never trip the limiter.
const GLOBAL_RATE_LIMIT = parseInt(process.env.RATE_LIMIT_GLOBAL_PER_MIN || '1200', 10);
const SENSITIVE_RATE_LIMIT = parseInt(process.env.RATE_LIMIT_SENSITIVE_PER_MIN || '120', 10);
const SENSITIVE_PATH = /^\/api\/(coshop\/(ai-assistant|click|admin)|v1\/(me\/avatar|telemetry))/;
app.use('/api', async (req, res, next) => {
  if (req.path.startsWith('/health')) return next();
  try {
    const ip = req.ip || 'unknown';
    const global = await redis.consumeRateLimit(`global:${ip}`, GLOBAL_RATE_LIMIT, 60);
    if (!global.allowed) {
      return res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests, please retry later.' } });
    }
    if (req.method === 'POST' && SENSITIVE_PATH.test(req.originalUrl.split('?')[0])) {
      const sensitive = await redis.consumeRateLimit(`sensitive:${ip}`, SENSITIVE_RATE_LIMIT, 60);
      if (!sensitive.allowed) {
        return res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests, please retry later.' } });
      }
    }
  } catch (_e) { /* fail open: limiter outage must not take the API down */ }
  return next();
});

const { authRouter } = require('./routes/auth');
const { billingRouter } = require('./routes/billing');
const { telemetryRouter } = require('./routes/telemetry');

// Malformed JSON request payload guard
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: 'INVALID_JSON',
      message: 'Request body must be valid JSON.'
    });
  }
  return next(err);
});

app.use('/api/v1/auth', authRouter);
app.use('/api/v1/billing', billingRouter);
app.use('/api/v1/telemetry', telemetryRouter);
// CoShop affiliate redirect (503 honest not-active until the single
// AMAZON_ASSOCIATE_TAG config value is set after affiliate approval).
app.use('/go', createCoshopGoRouter());
// CoStudy per-user progress; mounted before the inline CoStudy routes
// below, falls through for districts/buildings/roadmap/nodes reads.
app.use('/api/v1/costudy', createCostudyProgressRouter());


// CoPlay Game Catalog Synchronizer (Seeds PostgreSQL coplay.games table)
gameRepository.syncCatalogFromFeed().catch((err) => {
  logger.warn('Background game catalog sync notification:', { error: err.message });
});

// Games API Endpoint (Backed by PostgreSQL coplay.games with Redis cache)
app.get('/api/games', async (req, res) => {
  try {
    const result = await gameRepository.getGames(req.query);
    res.json({ success: true, ...result });
  } catch (err) {
    logger.error('Failed to query games repository', { error: err });
    res.status(500).json({ success: false, error: 'Failed to retrieve games catalog' });
  }
});

// Single Game API Endpoint
app.get('/api/games/:id', async (req, res) => {
  try {
    const game = await gameRepository.getGameById(req.params.id);
    if (!game) {
      return res.status(404).json({ success: false, error: 'GAME_NOT_FOUND', message: 'Game not found' });
    }
    res.json({ success: true, game });
  } catch (err) {
    logger.error('Failed to get game by id', { error: err });
    res.status(500).json({ success: false, error: 'Failed to retrieve game details' });
  }
});

// CoPlay Leaderboards API (Aggregated from coplay.scores and identity.profiles)
app.get('/api/v1/coplay/leaderboards/:gameId', async (req, res) => {
  const { gameId } = req.params;
  const { period = 'all_time', limit = 50 } = req.query;
  try {
    const result = await leaderboardService.getLeaderboard(gameId, { period, limit });
    res.json({ success: true, ...result });
  } catch (err) {
    if (err.message && err.message.includes('GAME_NOT_FOUND')) {
      return res.status(404).json({ error: { code: 'GAME_NOT_FOUND', message: err.message } });
    }
    if (err.message && err.message.includes('INVALID_GAME_ID')) {
      return res.status(400).json({ error: { code: 'INVALID_GAME_ID', message: err.message } });
    }
    logger.error('Failed to get leaderboard', { error: err.message });
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to retrieve leaderboard' } });
  }
});

// CoPlay Player Favorites APIs
app.get('/api/v1/coplay/favorites', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
  }
  try {
    const result = await favoriteService.getFavorites(userId);
    res.json({ success: true, ...result });
  } catch (err) {
    logger.error('Failed to get favorites', { error: err.message });
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to retrieve favorites' } });
  }
});

app.post('/api/v1/coplay/favorites/:gameId', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
  }
  const { gameId } = req.params;
  try {
    const result = await favoriteService.addFavorite(userId, gameId);
    res.json({ success: true, ...result });
  } catch (err) {
    if (err.message && err.message.includes('GAME_NOT_FOUND')) {
      return res.status(404).json({ error: { code: 'GAME_NOT_FOUND', message: err.message } });
    }
    if (err.message && err.message.includes('INVALID_GAME_ID')) {
      return res.status(400).json({ error: { code: 'INVALID_GAME_ID', message: err.message } });
    }
    logger.error('Failed to add favorite', { error: err.message });
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to add favorite' } });
  }
});

app.delete('/api/v1/coplay/favorites/:gameId', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
  }
  const { gameId } = req.params;
  try {
    const result = await favoriteService.removeFavorite(userId, gameId);
    res.json({ success: true, ...result });
  } catch (err) {
    if (err.message && err.message.includes('INVALID_GAME_ID')) {
      return res.status(400).json({ error: { code: 'INVALID_GAME_ID', message: err.message } });
    }
    logger.error('Failed to remove favorite', { error: err.message });
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Failed to remove favorite' } });
  }
});

// ══════════════════════════════════════════════════════════════════════
// CO-WATCH REST APIS (PHASE 3.0)
// ══════════════════════════════════════════════════════════════════════

// Cloudflare R2 Safe Health Check & Config Validation (Non-destructive)
app.get(['/api/v1/cowatch/r2/health', '/api/cowatch/r2/health'], async (req, res) => {
  try {
    const health = await r2Service.checkHealth();
    res.json({ success: true, ...health });
  } catch (err) {
    logger.error('Failed to check R2 health', { error: err.message });
    res.status(500).json({
      success: false,
      error: process.env.NODE_ENV === 'development' ? err.message : 'R2 health check failed'
    });
  }
});

// Unified CoWatch Live Discovery API (TVmaze + AniList + Internet Archive/R2 + YouTube API v3 / oEmbed)
app.get(['/api/v1/cowatch/discovery', '/api/cowatch/discovery'], async (req, res) => {
  try {
    const { category, subCategory, language, q } = req.query;
    const payload = await discoveryService.getDiscoveryPayload({
      category,
      subCategory,
      language,
      q
    });
    res.json(payload);
  } catch (err) {
    logger.error('Failed to serve CoWatch discovery catalog', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to load discovery catalog' });
  }
});

app.get(['/api/v1/cowatch/validate-apis', '/api/cowatch/validate-apis'], async (req, res) => {
  try {
    // Allow forced cache bypass only in explicit local development to protect external API quotas
    const forceRefresh = process.env.NODE_ENV === 'development' && req.query.refresh === 'true';
    await discoveryService.refreshIfStale(forceRefresh);
    const payload = await discoveryService.getDiscoveryPayload({});
    res.json({
      success: true,
      sources: payload.sources,
      totalItems: payload.total,
      categories: payload.categories
    });
  } catch (err) {
    logger.error('Failed to validate CoWatch discovery APIs', { error: err.message });
    res.status(500).json({
      success: false,
      error: process.env.NODE_ENV === 'development' ? err.message : 'API validation check failed'
    });
  }
});

// CoWatch 40-Title Verified Movie Catalog API
app.get(['/api/v1/cowatch/movies', '/api/cowatch/movies'], (req, res) => {
  try {
    const { genre, search, playableOnly } = req.query;
    let list = Array.isArray(movieCatalogData) ? [...movieCatalogData] : [];

    if (genre && genre !== 'All' && genre !== 'All Movies') {
      const gLower = genre.toLowerCase();
      list = list.filter(m => (m.genres || []).some(g => g.toLowerCase() === gLower));
    }

    if (playableOnly === 'true') {
      list = list.filter(m => m.playableStatus === 'verified_playable');
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(m => 
        (m.title && m.title.toLowerCase().includes(q)) ||
        (m.synopsis && m.synopsis.toLowerCase().includes(q)) ||
        (m.genres && m.genres.some(g => g.toLowerCase().includes(q)))
      );
    }

    res.json({
      success: true,
      total: list.length,
      catalogTotal: movieCatalogData.length,
      verifiedPlayableCount: movieCatalogData.filter(m => m.playableStatus === 'verified_playable').length,
      requiresLicensingCount: movieCatalogData.filter(m => m.playableStatus === 'requires_licensed_direct_source').length,
      // Rights gating: licensed titles are metadata-only (gated: true,
      // no media/source URLs); verified public-domain titles keep theirs.
      movies: list.map((m) => gateMovieCatalogEntry(m))
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get(['/api/v1/cowatch/movies/:id', '/api/cowatch/movies/:id'], (req, res) => {
  const { id } = req.params;
  const movie = movieCatalogData.find(m => m.id === id || m.slug === id);
  if (!movie) {
    return res.status(404).json({ success: false, error: 'Movie not found in catalog' });
  }
  const gatedMovie = gateMovieCatalogEntry(movie);
  const delivery = gatedMovie.playableInRoom
    ? r2Service.resolveMediaDelivery(movie)
    : { deliveryType: 'UNAVAILABLE', url: null, mimeType: null, rangeSupported: false, reason: 'requires_licensed_direct_source', gated: true };
  res.json({ success: true, movie: gatedMovie, delivery });
});

// 1. Content Catalog Query
app.get('/api/v1/cowatch/content', async (req, res) => {
  try {
    const { contentType, providerId, genre, verifiedOnly, search, featured, trending, limit, offset } = req.query;
    const result = await cowatchContentRepo.getAllContent({
      contentType,
      providerId,
      genre,
      verifiedOnly: verifiedOnly === 'true' || verifiedOnly === true,
      search,
      featured: featured !== undefined ? featured === 'true' : undefined,
      trending: trending !== undefined ? trending === 'true' : undefined,
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0
    });
    res.json({ success: true, ...result });
  } catch (err) {
    logger.error('Failed to retrieve CoWatch content', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve content catalog' });
  }
});

// 2. Single Content Details
app.get('/api/v1/cowatch/content/:id', async (req, res) => {
  try {
    const content = await cowatchContentRepo.getContentById(req.params.id);
    if (!content) {
      return res.status(404).json({ success: false, error: 'CONTENT_NOT_FOUND', message: 'Media content not found' });
    }
    res.json({ success: true, content });
  } catch (err) {
    logger.error('Failed to get CoWatch content by id', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve content details' });
  }
});

// 3. Providers Registry
app.get('/api/v1/cowatch/providers', async (req, res) => {
  try {
    const providers = await cowatchContentRepo.getAllProviders();
    res.json({ success: true, providers });
  } catch (err) {
    logger.error('Failed to get CoWatch providers', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve providers' });
  }
});

app.get('/api/v1/cowatch/providers/:id', async (req, res) => {
  try {
    const provider = await cowatchContentRepo.getProviderById(req.params.id);
    if (!provider) {
      return res.status(404).json({ success: false, error: 'PROVIDER_NOT_FOUND' });
    }
    res.json({ success: true, provider });
  } catch (err) {
    logger.error('Failed to get provider by id', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve provider' });
  }
});

// 4. Watch Rooms APIs
app.post('/api/v1/cowatch/rooms', authenticateToken, async (req, res) => {
  try {
    const { contentId, title, controlPolicy, playbackMode } = req.body || {};
    const hostUserId = req.user?.id || req.user?.sub;
    if (!hostUserId) return res.status(401).json({ success: false, error: 'UNAUTHORIZED' });

    const room = await cowatchRoomService.createWatchRoom({
      hostUserId,
      contentId,
      title,
      controlPolicy: controlPolicy || 'HOST_ONLY',
      playbackMode: playbackMode || 'NATIVE_PLAYER'
    });

    res.status(201).json({ success: true, room });
  } catch (err) {
    logger.error('Failed to create watch room', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to create watch room' });
  }
});

app.get('/api/v1/cowatch/rooms/:code', authenticateToken, async (req, res) => {
  try {
    if (!(req.user?.id || req.user?.sub)) return res.status(401).json({ success: false, error: 'UNAUTHORIZED' });
    const room = await cowatchRoomService.getWatchRoomByCode(req.params.code);
    if (!room) {
      return res.status(404).json({ success: false, error: 'ROOM_NOT_FOUND', message: 'Watch room not found' });
    }
    // Non-members get minimal room info, not the member list/host identity.
    const requesterId = req.user?.id || req.user?.sub;
    const isHost = room.host_user_id === requesterId;
    const isMember = Array.isArray(room.members) && room.members.some((m) => m.user_id === requesterId);
    if (!isHost && !isMember) {
      const { members, host_user_id, host_display_name, host_username, ...publicRoom } = room;
      return res.json({ success: true, room: publicRoom });
    }
    // Members get the authoritative playback state (position extrapolated
    // from the stored anchor) so late joiners sync immediately.
    res.json({ success: true, room, playback: computeAuthoritativeState(room) });
  } catch (err) {
    logger.error('Failed to get watch room', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve watch room' });
  }
});

app.post('/api/v1/cowatch/rooms/:code/join', authenticateToken, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?.sub;
    if (!userId) return res.status(401).json({ success: false, error: 'UNAUTHORIZED' });
    // Role and username are derived server-side, never from the body.
    const existing = await cowatchRoomService.getWatchRoomByCode(req.params.code);
    if (!existing) return res.status(404).json({ success: false, error: 'ROOM_NOT_FOUND' });
    const role = existing.host_user_id === userId ? 'HOST' : 'MEMBER';
    const room = await cowatchRoomService.joinWatchRoom({
      roomCode: req.params.code,
      userId,
      username: req.user?.displayName || req.user?.username || 'Viewer',
      role
    });
    // Late joiner: authoritative state computed from the anchor, so the
    // client seeks to where the room actually is, not the stale anchor.
    res.json({ success: true, room, playback: computeAuthoritativeState(room) });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({ success: false, error: err.message });
  }
});

app.post('/api/v1/cowatch/rooms/:code/leave', authenticateToken, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?.sub;
    if (!userId) return res.status(401).json({ success: false, error: 'UNAUTHORIZED' });
    await cowatchRoomService.leaveWatchRoom({ roomCode: req.params.code, userId });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4b. Extension-sync + authoritative playback state (late joiners poll
// GET .../playback-state; the browser extension polls/posts
// .../extension-sync). Authenticated + room-authorized in the router;
// extension-driven changes are bridged to in-room socket clients.
app.use('/api/v1/cowatch', createCowatchSyncRouter({
  broadcast: (roomCode, payload) => {
    if (roomCode) io.to(`cowatch:${roomCode}`).emit('cowatch:playback-update', payload);
  }
}));

// 5. Watch History APIs
app.get('/api/v1/cowatch/history', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED' } });
  }
  try {
    const history = await cowatchRoomService.getWatchHistory(userId);
    res.json({ success: true, history });
  } catch (err) {
    logger.error('Failed to get watch history', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve watch history' });
  }
});

app.post('/api/v1/cowatch/history', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED' } });
  }
  try {
    const { contentId, positionSeconds, durationSeconds, completed } = req.body;
    const entry = await cowatchRoomService.recordWatchHistory({
      userId,
      contentId,
      positionSeconds,
      durationSeconds,
      completed
    });
    res.json({ success: true, entry });
  } catch (err) {
    logger.error('Failed to record watch history', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to record watch history' });
  }
});

// 6. Favorites APIs
app.get('/api/v1/cowatch/favorites', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED' } });
  }
  try {
    const favorites = await cowatchRoomService.getFavorites(userId);
    res.json({ success: true, favorites });
  } catch (err) {
    logger.error('Failed to get CoWatch favorites', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve favorites' });
  }
});

app.post('/api/v1/cowatch/favorites/:contentId', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED' } });
  }
  try {
    const favorite = await cowatchRoomService.addFavorite({ userId, contentId: req.params.contentId });
    res.json({ success: true, favorite });
  } catch (err) {
    logger.error('Failed to add favorite', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to add favorite' });
  }
});

app.delete('/api/v1/cowatch/favorites/:contentId', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED' } });
  }
  try {
    await cowatchRoomService.removeFavorite({ userId, contentId: req.params.contentId });
    res.json({ success: true });
  } catch (err) {
    logger.error('Failed to remove favorite', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to remove favorite' });
  }
});
// ── CO-STUDY 2D LEARNING CITY & GAMIFIED CSE KNOWLEDGE WORLD ──

// 1. Get 15 Knowledge Districts
app.get('/api/v1/costudy/districts', async (req, res) => {
  try {
    const districts = await cityRepository.getDistricts();
    res.json({ success: true, districts });
  } catch (err) {
    logger.error('Failed to get districts:', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve districts' });
  }
});

// 2. Get Buildings (all or by district)
app.get('/api/v1/costudy/buildings', async (req, res) => {
  try {
    const buildings = await cityRepository.getBuildings(req.query.districtId);
    res.json({ success: true, buildings });
  } catch (err) {
    logger.error('Failed to get buildings:', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve buildings' });
  }
});

// 3. Get Building by ID / Slug
app.get('/api/v1/costudy/buildings/:id', async (req, res) => {
  try {
    const building = await cityRepository.getBuildingById(req.params.id);
    if (!building) {
      return res.status(404).json({ success: false, error: 'Building not found' });
    }
    res.json({ success: true, building });
  } catch (err) {
    logger.error('Failed to get building:', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve building' });
  }
});

// 4. Get Academic Campus Curriculum (Semesters 1-8)
app.get('/api/v1/costudy/curriculum', async (req, res) => {
  try {
    const degree = req.query.degree || 'B.Tech CSE';
    const curriculum = await cityRepository.getCurriculum(degree);
    res.json({ success: true, ...curriculum });
  } catch (err) {
    logger.error('Failed to get curriculum:', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve curriculum' });
  }
});

// 5. Get Subject Campus Roadmap & Nodes
app.get('/api/v1/costudy/subjects/:slug/roadmap', async (req, res) => {
  try {
    let userId = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = verifyToken(authHeader.split(' ')[1]);
        userId = decoded?.id || decoded?.sub;
      } catch (e) {}
    }
    const roadmap = await learningRepository.getSubjectRoadmap(req.params.slug, userId);
    if (!roadmap) {
      return res.status(404).json({ success: false, error: 'Subject not found' });
    }
    res.json({ success: true, ...roadmap });
  } catch (err) {
    logger.error('Failed to get subject roadmap:', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve roadmap' });
  }
});

// 6. Get Node Details, Lesson, and Problems
app.get('/api/v1/costudy/nodes/:id', async (req, res) => {
  try {
    let userId = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = verifyToken(authHeader.split(' ')[1]);
        userId = decoded?.id || decoded?.sub;
      } catch (e) {}
    }
    const details = await learningRepository.getNodeDetails(req.params.id, userId);
    if (!details) {
      return res.status(404).json({ success: false, error: 'Node not found' });
    }
    res.json({ success: true, ...details });
  } catch (err) {
    logger.error('Failed to get node details:', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve node details' });
  }
});

// 7. Submit Code Problem Solution for Evaluation
app.post('/api/v1/costudy/problems/:id/submit', async (req, res) => {
  try {
    let userId = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = verifyToken(authHeader.split(' ')[1]);
        userId = decoded?.id || decoded?.sub;
      } catch (e) {}
    }
    const { code } = req.body;
    if (!code) {
      return res.status(400).json({ success: false, error: 'Code submission cannot be empty' });
    }
    const result = await submissionService.evaluateSubmission({
      userId,
      problemId: req.params.id,
      code
    });
    res.json({ success: true, ...result });
  } catch (err) {
    logger.error('Problem submission error:', { error: err.message });
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({ success: false, error: err.message });
  }
});

// 8. Get Adaptive Viva Questions for Lesson
app.get('/api/v1/costudy/interview/:lessonId', async (req, res) => {
  try {
    const questions = await interviewService.getQuestionsForLesson(req.params.lessonId);
    res.json({ success: true, questions });
  } catch (err) {
    logger.error('Failed to get interview questions:', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to retrieve interview questions' });
  }
});

// 9. Evaluate Student AI Viva Answers
app.post('/api/v1/costudy/interview/evaluate', async (req, res) => {
  try {
    let userId = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = verifyToken(authHeader.split(' ')[1]);
        userId = decoded?.id || decoded?.sub;
      } catch (e) {}
    }
    const { subjectId, lessonId, answers } = req.body;
    if (!lessonId || !Array.isArray(answers)) {
      return res.status(400).json({ success: false, error: 'Invalid interview submission payload' });
    }
    const evaluation = await interviewService.evaluateInterview({
      userId,
      subjectId,
      lessonId,
      answers
    });
    res.json({ success: true, ...evaluation });
  } catch (err) {
    logger.error('Interview evaluation error:', { error: err.message });
    res.status(500).json({ success: false, error: 'Failed to evaluate interview' });
  }
});

// 10/11. Node completion + user progress: server/routes/costudy.js
// (authenticated, own-user only; the old anonymous inline handlers are gone).

// CoShop Massive Product Discovery & Social Shopping Engine
const SearchIndex = require('./coshop/engine/searchIndex');
const AIShoppingAssistant = require('./coshop/engine/aiShoppingAssistant');

const coshopIndex = new SearchIndex();
const coshopAI = new AIShoppingAssistant(coshopIndex);

// CoShop: Search & Filter Catalog
app.get('/api/coshop/products', (req, res) => {
  try {
    const results = coshopIndex.search(req.query);
    res.json(results);
  } catch (err) {
    console.error('CoShop search error:', err);
    res.status(500).json({ error: 'Search index query failure' });
  }
});

// CoShop: Get Product Detail with Multi-Store Offers
app.get('/api/coshop/products/:id', (req, res) => {
  const product = coshopIndex.getProductById(req.params.id);
  if (!product) {
    return res.status(404).json({ error: 'Product not found in CoShop catalog' });
  }
  res.json(product);
});

// CoShop: Dynamic Facets / Filters
app.get('/api/coshop/filters', (req, res) => {
  const allResults = coshopIndex.search({ limit: 1000 });
  res.json(allResults.facets);
});

// CoShop: AI Shopping Assistant Advisor
app.post('/api/coshop/ai-assistant', async (req, res) => {
  try {
    const { prompt, context } = req.body;
    const advice = await coshopAI.advise(prompt, context);
    res.json(advice);
  } catch (err) {
    console.error('CoShop AI error:', err);
    res.status(500).json({ error: 'AI Assistant processing error' });
  }
});

// CoShop: Curated Feeds (Trending, Best Value, Deals)
app.get('/api/coshop/recommendations', (req, res) => {
  const trending = coshopIndex.search({ sort: 'relevance', limit: 4 });
  const bestValue = coshopIndex.search({ sort: 'best_value', limit: 4 });
  const deals = coshopIndex.search({ minPrice: 500, maxPrice: 5000, sort: 'price_asc', limit: 4 });

  res.json({
    trending: trending.products,
    bestValue: bestValue.products,
    deals: deals.products
  });
});

// CoShop: Affiliate Click Tracker & Redirect Helper
app.post('/api/coshop/click', (req, res) => {
  const { productId, retailerId, targetUrl } = req.body;
  console.log(`[CoShop Analytics] Affiliate Click: product=${productId}, retailer=${retailerId}, time=${new Date().toISOString()}`);
  res.json({ status: 'ok', destinationUrl: targetUrl });
});

// ── CoShop Admin & Automated Ingestion Pipeline ──────────────────────────────


// CoShop admin endpoints mutate the catalog and fetch arbitrary product URLs,
// so they must never be public. There is no admin role in the schema yet;
// fail closed unless the authenticated non-guest user is explicitly
// allowlisted by ADMIN_USER_IDS or ADMIN_EMAILS (comma-separated).
function requireCoShopAdmin(req, res, next) {
  return authenticateToken(req, res, () => {
    if (!req.user || req.user.isGuest) {
      return res.status(401).json({ success: false, error: 'AUTHENTICATION_REQUIRED', message: 'Sign in with an admin account.' });
    }
    const allowedIds = (process.env.ADMIN_USER_IDS || '').split(',').map((v) => v.trim()).filter(Boolean);
    const allowedEmails = (process.env.ADMIN_EMAILS || '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean);
    const email = String(req.claims?.email || req.user.email || '').toLowerCase();
    if (!allowedIds.includes(String(req.user.id)) && !(email && allowedEmails.includes(email))) {
      return res.status(403).json({ success: false, error: 'ADMIN_ACCESS_REQUIRED', message: 'This account is not allowlisted for CoShop admin.' });
    }
    return next();
  });
}

function assertPublicHttpUrl(targetUrl) {
  let parsed;
  try { parsed = new URL(targetUrl); } catch (_e) { throw new Error('Invalid URL'); }
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Only http/https URLs are allowed');
  if (parsed.username || parsed.password) throw new Error('URLs with embedded credentials are not allowed');
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const blockedNames = ['localhost', 'metadata.google.internal'];
  if (blockedNames.includes(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('Local/internal URLs are not allowed');
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    const isPrivate =
      a === 0 || a === 10 || a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127);
    if (isPrivate) throw new Error('Private/link-local IP URLs are not allowed');
  }
  if (host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) {
    throw new Error('Private/link-local IP URLs are not allowed');
  }
  return parsed;
}

// Helper: Scrape product metadata from an external URL
async function scrapeProductMetadata(targetUrl) {
    const parsedUrl = assertPublicHttpUrl(targetUrl);
    const domain = parsedUrl.hostname.replace(/^www\./, '');
    let brandGuess = domain.split('.')[0];
    brandGuess = brandGuess.charAt(0).toUpperCase() + brandGuess.slice(1);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    let currentUrl = parsedUrl.toString();
    let res;
    for (let redirectCount = 0; redirectCount <= 3; redirectCount += 1) {
      assertPublicHttpUrl(currentUrl);
      res = await fetch(currentUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        },
        redirect: 'manual',
        signal: controller.signal
      });
      if (![301, 302, 303, 307, 308].includes(res.status)) break;
      const location = res.headers.get('location');
      if (!location) break;
      currentUrl = new URL(location, currentUrl).toString();
      if (redirectCount === 3) throw new Error('Too many redirects while scraping product URL');
    }
    clearTimeout(timeout);
    if (!res || !res.ok) throw new Error(`Product URL returned HTTP ${res ? res.status : 'unknown'}`);

    const html = await res.text();

    const getMeta = (prop) => {
      const match = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i'))
        || html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i'));
      return match ? match[1].trim() : '';
    };

    const ogTitle = getMeta('og:title') || getMeta('twitter:title');
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = ogTitle || (titleMatch ? titleMatch[1].trim() : 'Curated Product');

    const image = getMeta('og:image') || getMeta('twitter:image') || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&auto=format&fit=crop&q=80';
    const siteName = getMeta('og:site_name') || brandGuess;
    const description = getMeta('og:description') || getMeta('description') || 'Curated item from ' + siteName;

    let price = 0;
    const ogPrice = getMeta('product:price:amount') || getMeta('og:price:amount');
    if (ogPrice && !isNaN(Number(ogPrice))) {
      price = Math.round(Number(ogPrice));
    } else {
      const priceMatch = html.match(/(?:₹|Rs\.?|INR|\$)\s*([\d,]+(?:\.\d{2})?)/i);
      if (priceMatch) {
        price = Math.round(Number(priceMatch[1].replace(/,/g, '')));
      }
    }
    // Do not invent a price when the source page does not expose one;
    // 0 signals the admin must fill it in before publishing.
    if (!price || price <= 0) price = 0;

    const lower = (title + ' ' + targetUrl).toLowerCase();
    let category = 'Lifestyle';
    if (lower.includes('shoe') || lower.includes('sneaker') || lower.includes('heel') || lower.includes('boot')) category = 'Footwear';
    else if (lower.includes('shirt') || lower.includes('dress') || lower.includes('jacket') || lower.includes('hoodie') || lower.includes('pant')) category = 'Fashion';
    else if (lower.includes('phone') || lower.includes('watch') || lower.includes('laptop') || lower.includes('headphone') || lower.includes('earbud')) category = 'Electronics';
    else if (lower.includes('serum') || lower.includes('cream') || lower.includes('perfume') || lower.includes('lipstick')) category = 'Beauty';

    return {
      title,
      price,
      originalPrice: Math.round(price * 1.2),
      brand: siteName,
      category,
      images: [image],
      thumbnail: image,
      productUrl: targetUrl,
      description,
      retailerName: siteName
    };
}

// 1. Scrape Endpoint: Preview metadata from link
app.post('/api/coshop/admin/scrape', requireCoShopAdmin, async (req, res) => {
  const { url } = req.body || {};
  if (!url) {
    return res.status(400).json({ success: false, error: 'URL is required' });
  }
  try {
    const scraped = await scrapeProductMetadata(url);
    return res.json({ success: true, scraped });
  } catch (err) {
    return res.status(502).json({ success: false, error: 'SCRAPE_FAILED', message: err.message });
  }
});

// 2. Publish Endpoint: Ingest one or multiple products
app.post('/api/coshop/admin/publish', requireCoShopAdmin, async (req, res) => {
  try {
    const fs = require('fs');
    const path = require('path');
    const customPath = path.join(__dirname, 'data', 'custom_products.json');

    const body = req.body || {};
    const itemsToPublish = Array.isArray(body) ? body : (body.products || [body]);
    const addedProducts = [];

    let existingCustom = [];
    if (fs.existsSync(customPath)) {
      try { existingCustom = JSON.parse(fs.readFileSync(customPath, 'utf8')) || []; } catch (_e) {}
    }

    for (const item of itemsToPublish) {
      if (!item.title && item.url) {
        const scraped = await scrapeProductMetadata(item.url);
        Object.assign(item, scraped);
      }
      if (!item.id) {
        item.id = 'custom_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6);
      }
      if (!item.images || item.images.length === 0) {
        item.images = [item.thumbnail || item.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&auto=format&fit=crop&q=80'];
      }
      item.sourceTimestamp = Date.now();

      const normalized = coshopIndex.addCustomProduct(item);
      addedProducts.push(normalized);

      existingCustom = [item, ...existingCustom.filter(p => p.id !== item.id)];
    }

    fs.writeFileSync(customPath, JSON.stringify(existingCustom, null, 2), 'utf8');

    res.json({
      success: true,
      message: `Published ${addedProducts.length} product(s) successfully!`,
      count: addedProducts.length,
      products: addedProducts
    });
  } catch (err) {
    console.error('CoShop publish error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Get All Custom Products
app.get('/api/coshop/admin/products', requireCoShopAdmin, (req, res) => {
  const fs = require('fs');
  const path = require('path');
  const customPath = path.join(__dirname, 'data', 'custom_products.json');
  if (fs.existsSync(customPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(customPath, 'utf8'));
      return res.json({ success: true, count: data.length, products: data });
    } catch (_e) {}
  }
  res.json({ success: true, count: 0, products: [] });
});

// 4. Delete Custom Product
app.delete('/api/coshop/admin/products/:id', requireCoShopAdmin, (req, res) => {
  const fs = require('fs');
  const path = require('path');
  const customPath = path.join(__dirname, 'data', 'custom_products.json');
  const targetId = req.params.id;

  coshopIndex.removeCustomProduct(targetId);

  if (fs.existsSync(customPath)) {
    try {
      let data = JSON.parse(fs.readFileSync(customPath, 'utf8'));
      data = data.filter(p => p.id !== targetId);
      fs.writeFileSync(customPath, JSON.stringify(data, null, 2), 'utf8');
    } catch (_e) {}
  }

  res.json({ success: true, message: `Product ${targetId} removed from catalog.` });
});

// ── System Health & Kubernetes Probes ────────────────────────────────────────

// Legacy telemetry health check (backward compatible)
app.get('/health', async (_req, res) => {
  const dbHealth = await db.checkHealth();
  const redisHealth = await redis.checkHealth();
  res.json({
    status: 'ok',
    cachedGames: gameRepository._fallbackCache.length,
    coshopIndexed: coshopIndex.indexedProducts.length,
    database: dbHealth.mode,
    redis: redisHealth.mode,
    timestamp: new Date().toISOString()
  });
});

// Liveness probe (process is up and event loop is responsive)
app.get('/health/live', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// Readiness probe (checks database and redis dependencies)
app.get('/health/ready', async (_req, res) => {
  const dbHealth = await db.checkHealth();
  const redisHealth = await redis.checkHealth();
  const isReady = dbHealth.connected && redisHealth.connected;
  res.status(isReady ? 200 : 503).json({
    status: isReady ? 'ready' : 'degraded',
    checks: {
      database: dbHealth,
      redis: redisHealth
    },
    timestamp: new Date().toISOString()
  });
});

// Startup probe (verifies initialization completion)
app.get('/health/startup', (_req, res) => {
  res.status(200).json({
    status: 'started',
    initialized: true,
    timestamp: new Date().toISOString()
  });
});

// Prometheus metrics exposition endpoint
app.get('/metrics', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; version=0.0.4');
  res.send(metrics.toPrometheusFormat());
});

// ── Identity & Authentication Endpoints (/api/v1/auth) ───────────────────────

// Mint a guest session token
app.post('/api/v1/auth/guest', async (req, res) => {
  try {
    // Unlimited guest minting defeats per-user limits; cap per IP.
    const guestLimit = await redis.consumeRateLimit(
      `guest-mint:${req.ip || 'unknown'}`,
      parseInt(process.env.RATE_LIMIT_GUEST_PER_HOUR || '120', 10),
      3600
    );
    if (!guestLimit.allowed) {
      return res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many guest sessions from this network. Please sign in.' } });
    }
    const validation = validateGuestSessionInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: validation.error, requestId: req.id } });
    }
    const session = createGuestSession({ displayName: validation.data.displayName });
    if (session.dbPromise) {
      await session.dbPromise;
    }
    // dbPromise is an internal handle, not part of the API contract.
    const { dbPromise: _dbPromise, ...publicSession } = session;
    res.status(201).json(publicSession);
  } catch (err) {
    logger.error('Failed to create guest session in database', { error: err.message });
    res.status(500).json({ success: false, error: { code: 'GUEST_CREATION_FAILED', message: 'Unable to start guest session. Please try again.' } });
  }
});

// Check guest session status & remaining seconds
app.get('/api/v1/auth/guest/session', authenticateToken, async (req, res) => {
  if (!req.user?.isGuest) {
    return res.status(400).json({ error: { code: 'NOT_A_GUEST', message: 'Current session is not a guest session' } });
  }
  const validation = await validateGuestSession(req.user.id || req.user.sub);
  if (!validation.valid) {
    return res.status(401).json({ error: { code: validation.error || 'GUEST_SESSION_EXPIRED' } });
  }
  res.json({
    valid: true,
    guestId: req.user.id || req.user.sub,
    // validateGuestSession returns flat fields (no nested .session);
    // reading validation.session.* crashed the process for valid guests.
    displayName: validation.displayName,
    expiresAt: validation.expiresAt,
    remainingSeconds: validation.remainingSeconds
  });
});

// Validate an existing session token
app.post('/api/v1/auth/session', (req, res) => {
  const { token } = req.body || {};
  if (!token) {
    return res.status(400).json({ error: { code: 'MISSING_TOKEN', message: 'Token is required', requestId: req.id } });
  }
  const result = verifyToken(token);
  if (!result.valid) {
    return res.status(401).json({ valid: false, error: result.error });
  }
  res.json({ valid: true, claims: result.claims });
});

// Query configured social authentication providers
app.get('/api/v1/auth/providers', (_req, res) => {
  const googleInfo = getGoogleAuthUrl();
  res.status(200).json({
    success: true,
    providers: {
      google: Boolean(googleInfo?.configured),
      apple: Boolean(process.env.APPLE_CLIENT_ID && process.env.APPLE_TEAM_ID),
      telegram: Boolean(process.env.TELEGRAM_BOT_TOKEN)
    }
  });
});

// Check username availability & validity (with optional suggestions & current-user exclusion)
app.get('/api/v1/auth/check-username', async (req, res) => {
  try {
    const rawUsername = String(req.query.username || '').trim().replace(/^@+/, '');
    if (!rawUsername) {
      return res.status(400).json({ success: false, available: false, error: 'USERNAME_REQUIRED', message: 'Username is required.' });
    }

    let excludeUserId = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = verifyToken(authHeader.split(' ')[1]);
        if (decoded?.valid && decoded?.claims) {
          excludeUserId = decoded.claims.sub || decoded.claims.id || null;
        }
      } catch (_e) {}
    }

    const validation = profileService.validateUsername(rawUsername);
    if (!validation.valid) {
      return res.status(200).json({
        success: true,
        available: false,
        username: rawUsername,
        error: validation.error,
        message: validation.message || (
          validation.error === 'USERNAME_TOO_SHORT' ? 'Handle must be at least 3 characters.' :
          validation.error === 'USERNAME_TOO_LONG' ? 'Handle cannot exceed 30 characters.' :
          validation.error === 'USERNAME_INVALID_CHARS' ? 'Letters, numbers and underscores only.' :
          'Invalid handle.'
        ),
        suggestions: []
      });
    }

    const isAvailable = await profileService.isUsernameAvailable(validation.normalized, excludeUserId);
    const wantSuggestions = !isAvailable || req.query.suggest === 'true';
    const suggestions = wantSuggestions
      ? await profileService.generateUsernameSuggestions(validation.normalized, excludeUserId, 3)
      : [];

    return res.status(200).json({
      success: true,
      available: isAvailable,
      username: validation.cleanUsername,
      message: isAvailable ? 'Handle is available.' : 'Handle is already taken.',
      suggestions
    });
  } catch (err) {
    logger.error('Username check failure', { error: err.message });
    res.status(500).json({ success: false, available: false, error: 'CHECK_FAILED', message: 'Unable to check availability.' });
  }
});

// Request email OTP (passwordless signup or login)
app.post('/api/v1/auth/email/request-otp', async (req, res) => {
  try {
    const { email, purpose, loginChallenge } = req.body || {};
    const result = await userService.requestEmailOtp(email, purpose, loginChallenge);
    if (!result.success) {
      let status = 400;
      if (result.error === 'RESEND_TOO_FREQUENT' || result.error === 'RATE_LIMIT_EXCEEDED') {
        status = 429;
      } else if (result.error === 'PASSWORD_REQUIRED' || result.error === 'LOGIN_CHALLENGE_REQUIRED' || result.error === 'INVALID_CHALLENGE' || result.error === 'CHALLENGE_ALREADY_USED' || result.error === 'CHALLENGE_EXPIRED' || result.error === 'CHALLENGE_USER_MISMATCH') {
        status = 401;
      } else if (result.error === 'EMAIL_SERVICE_NOT_CONFIGURED' || result.error === 'EMAIL_DELIVERY_FAILED') {
        status = 503;
      }
      return res.status(status).json(result);
    }
    metrics.incrementCounter('cogether_auth_otp_requested_total', 1);
    res.status(200).json(result);
  } catch (err) {
    logger.error('Failed to process OTP request', { error: err.message });
    res.status(500).json({ success: false, error: 'OTP_REQUEST_FAILED', message: 'Unable to process verification code. Please try again.' });
  }
});

// Verify email OTP and establish authenticated session
app.post('/api/v1/auth/email/verify-otp', async (req, res) => {
  try {
    const { email, otp, password, username, displayName, firstName, lastName, avatarUrl, avatarConfig, preferences, purpose, loginChallenge } = req.body || {};
    const metadata = {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip || req.connection?.remoteAddress
    };

    const result = await userService.verifyEmailOtp(
      email,
      otp,
      { password, username, displayName, firstName, lastName, avatarUrl, avatarConfig, preferences, purpose, loginChallenge },
      metadata
    );

    if (!result.success) {
      const status = (result.error === 'MAX_ATTEMPTS_EXCEEDED') ? 429 
        : (result.error === 'LOGIN_CHALLENGE_REQUIRED' || result.error === 'INVALID_CHALLENGE' || result.error === 'CHALLENGE_ALREADY_USED' || result.error === 'CHALLENGE_EXPIRED' || result.error === 'CHALLENGE_USER_MISMATCH' || result.error === 'CHALLENGE_OTP_MISMATCH') ? 401 
        : 400;
      return res.status(status).json(result);
    }

    metrics.incrementCounter('cogether_auth_otp_verified_total', 1);

    if (result.mfaRequired) {
      return res.status(200).json(result);
    }

    // Set secure HTTP-only refresh cookie
    if (result.refreshToken) {
      res.cookie('cogether_refresh', result.refreshToken, getRefreshCookieOptions());
    }

    res.status(200).json(result);
  } catch (err) {
    logger.error('Failed to verify OTP', { error: err.message });
    res.status(500).json({ success: false, error: 'OTP_VERIFICATION_FAILED', message: 'Unable to verify passcode. Please try again.' });
  }
});

// Direct user registration with Argon2id hashing and database persistence
app.post('/api/v1/auth/register', async (req, res) => {
  try {
    const rateLimit = await redis.consumeRateLimit(`auth:register:ip:${req.ip}`, 20, 60);
    if (!rateLimit.allowed) {
      return res.status(429).json({
        success: false,
        error: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many registration attempts. Please slow down.'
      });
    }

    const { email, password, username, displayName, firstName, lastName, avatarUrl, avatarConfig, preferences, guestToken } = req.body || {};
    
    // If a guestToken was provided, validate it to associate guest preferences
    let guestPrefs = null;
    if (guestToken) {
      const guestVerification = verifyToken(guestToken);
      if (guestVerification.valid && guestVerification.decoded?.isGuest) {
        guestPrefs = { guestMigrated: true };
      }
    }

    const metadata = {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip || req.connection?.remoteAddress
    };

    const result = await userService.registerWithPassword({
      email,
      password,
      username,
      displayName,
      firstName,
      lastName,
      avatarUrl,
      avatarConfig,
      preferences: preferences || guestPrefs,
      metadata
    });

    if (!result.success) {
      const status = result.error === 'EMAIL_EXISTS' || result.error === 'EMAIL_ALREADY_EXISTS' || result.error === 'USERNAME_EXISTS' || result.error === 'USERNAME_ALREADY_TAKEN' ? 409 : 400;
      return res.status(status).json(result);
    }

    metrics.incrementCounter('cogether_auth_register_total', 1);

    if (result.refreshToken) {
      res.cookie('cogether_refresh', result.refreshToken, getRefreshCookieOptions());
    }

    res.status(201).json({ ...result, tokens: { accessToken: result.accessToken, refreshToken: result.refreshToken } });
  } catch (err) {
    logger.error('Registration failed', { error: err.message, stack: err.stack });
    res.status(500).json({ success: false, error: 'REGISTRATION_FAILED', message: 'Internal server error during registration' });
  }
});

// Email & password authentication with OWASP Argon2id & progressive abuse defense
app.post('/api/v1/auth/login', async (req, res) => {
  try {
    const rateLimit = await redis.consumeRateLimit(`auth:login:ip:${req.ip}`, 30, 60);
    if (!rateLimit.allowed) {
      return res.status(429).json({
        success: false,
        error: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many login attempts. Please slow down.'
      });
    }

    const { email, password, otp, loginChallenge } = req.body || {};
    const metadata = {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip || req.connection?.remoteAddress
    };

    const result = await userService.authenticateWithPassword({ email, password, otp, loginChallenge, metadata, requireOtp: true });

    if (!result.success) {
      const status = (result.error === 'ACCOUNT_TEMPORARILY_LOCKED' || result.error === 'RESEND_TOO_FREQUENT') ? 429 : 401;
      return res.status(status).json(result);
    }

    metrics.incrementCounter('cogether_auth_login_total', 1);

    if (result.mfaRequired) {
      return res.status(200).json(result);
    }

    if (result.otpRequired) {
      return res.status(200).json(result);
    }

    res.cookie('cogether_refresh', result.refreshToken, getRefreshCookieOptions());
    res.status(200).json(result);
  } catch (err) {
    logger.error('Password login failed', { error: err.message });
    res.status(500).json({ success: false, error: 'LOGIN_FAILED', message: 'Internal server error during login' });
  }
});

// Request password reset passcode (enumeration-safe)
app.post('/api/v1/auth/password/forgot', async (req, res) => {
  try {
    const rateLimit = await redis.consumeRateLimit(`auth:forgot:ip:${req.ip}`, 10, 60);
    if (!rateLimit.allowed) {
      return res.status(429).json({
        success: false,
        error: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many reset requests. Please wait a moment.'
      });
    }

    const { email } = req.body || {};
    const result = await userService.requestPasswordReset(email);
    res.status(200).json(result);
  } catch (err) {
    logger.error('Forgot password failed', { error: err.message });
    res.status(500).json({ success: false, error: 'FORGOT_PASSWORD_FAILED', message: 'Unable to process reset request.' });
  }
});

// Reset password with verified OTP
app.post('/api/v1/auth/password/reset', async (req, res) => {
  try {
    const rateLimit = await redis.consumeRateLimit(`auth:reset:ip:${req.ip}`, 10, 60);
    if (!rateLimit.allowed) {
      return res.status(429).json({
        success: false,
        error: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many reset attempts. Please wait.'
      });
    }

    const { email, otp, newPassword } = req.body || {};
    const result = await userService.resetPasswordWithOtp(email, otp, newPassword);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.status(200).json(result);
  } catch (err) {
    logger.error('Password reset failed', { error: err.message });
    res.status(500).json({ success: false, error: 'PASSWORD_RESET_FAILED', message: err.message });
  }
});

// Set or update password for authenticated user
app.post('/api/v1/auth/password/set', authenticateToken, requireMember, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?.sub;
    const { newPassword, currentPassword } = req.body || {};
    const result = await userService.setPassword(userId, newPassword, currentPassword);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.status(200).json(result);
  } catch (err) {
    logger.error('Set password error', { error: err.message });
    res.status(500).json({ success: false, error: 'SET_PASSWORD_FAILED', message: err.message });
  }
});

// Query MFA status for authenticated user
app.get('/api/v1/auth/mfa/status', authenticateToken, requireMember, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?.sub;
    const status = await userService.getMfaStatus(userId);
    res.status(200).json({ success: true, ...status });
  } catch (err) {
    logger.error('MFA status query failed', { error: err.message });
    res.status(500).json({ success: false, error: 'MFA_STATUS_FAILED', message: err.message });
  }
});

// Enroll MFA for authenticated user (returns secret, QR code data URL, recovery codes)
app.post('/api/v1/auth/mfa/enroll', authenticateToken, requireMember, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?.sub;
    if (!userId || req.user?.isGuest) return res.status(401).json({ success: false, error: 'UNAUTHORIZED' });
    const result = await userService.enrollMfa(userId);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.status(200).json(result);
  } catch (err) {
    logger.error('MFA enrollment error', { error: err.message });
    res.status(500).json({ success: false, error: 'MFA_ENROLL_FAILED', message: err.message });
  }
});

// Confirm MFA enrollment with TOTP passcode
app.post('/api/v1/auth/mfa/confirm', authenticateToken, requireMember, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?.sub;
    if (!userId || req.user?.isGuest) return res.status(401).json({ success: false, error: 'UNAUTHORIZED' });
    const confirmLimit = await redis.consumeRateLimit(`mfa-confirm:${userId}`, 10, 300);
    if (!confirmLimit.allowed) return res.status(429).json({ success: false, error: 'RATE_LIMITED' });
    const { code } = req.body || {};
    const result = await userService.confirmMfa(userId, code);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.status(200).json(result);
  } catch (err) {
    logger.error('MFA confirmation error', { error: err.message });
    res.status(500).json({ success: false, error: 'MFA_CONFIRM_FAILED', message: err.message });
  }
});

// Verify MFA login challenge (via TOTP code or single-use recovery code)
app.post('/api/v1/auth/mfa/verify', async (req, res) => {
  try {
    const { code, recoveryCode } = req.body || {};
    const mfaTicket = req.body?.mfaTicket || req.cookies?.cogether_mfa_ticket;
    // Brute-force guard: 6-digit TOTP + recovery codes must not be
    // guessable at unlimited rate within the ticket window.
    const verifyLimit = await redis.consumeRateLimit(`mfa-verify:${req.ip || 'unknown'}`, 10, 300);
    if (!verifyLimit.allowed) return res.status(429).json({ success: false, error: 'RATE_LIMITED', message: 'Too many MFA attempts. Try again later.' });
    const metadata = {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip || req.connection?.remoteAddress
    };

    const result = await userService.verifyMfaLogin(mfaTicket, { code, recoveryCode, metadata });

    if (!result.success) {
      return res.status(401).json(result);
    }

    res.cookie('cogether_refresh', result.refreshToken, getRefreshCookieOptions());
    res.status(200).json(result);
  } catch (err) {
    logger.error('MFA challenge verification error', { error: err.message });
    res.status(500).json({ success: false, error: 'MFA_VERIFY_FAILED', message: err.message });
  }
});

// Disable MFA for authenticated user
app.post('/api/v1/auth/mfa/disable', authenticateToken, requireMember, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?.sub;
    if (!userId || req.user?.isGuest) return res.status(401).json({ success: false, error: 'UNAUTHORIZED' });
    const disableLimit = await redis.consumeRateLimit(`mfa-disable:${userId}`, 10, 3600);
    if (!disableLimit.allowed) return res.status(429).json({ success: false, error: 'RATE_LIMITED' });
    const { password, code } = req.body || {};
    const result = await userService.disableMfa(userId, password || code);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.status(200).json(result);
  } catch (err) {
    logger.error('MFA disable error', { error: err.message });
    res.status(500).json({ success: false, error: 'MFA_DISABLE_FAILED', message: err.message });
  }
});

// NOTE: POST /api/v1/auth/refresh and POST /api/v1/auth/logout are handled
// solely by server/routes/auth.js (mounted above). Duplicate inline handlers
// that used to live here were unreachable (the router always responds and
// never calls next() for those paths) and were removed 2026-12-19; the
// router versions are the live contract. POST /api/v1/auth/login below is
// NOT dead: the router deliberately next()s into it for the strict OTP
// challenge flow (requireOtpChallenge / OTP-registered accounts).

// Google OAuth initiation. State + PKCE verifier + OIDC nonce are stored
// in short-lived HttpOnly cookies and validated on callback (login-CSRF /
// code-injection / ID-token replay defence, auth audit §5/§12); previously
// state was generated and never checked, and the nonce was never stored.
function oauthCookieOptions() {
  const isProdLike = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
  return {
    httpOnly: true,
    secure: isProdLike,
    sameSite: 'lax',
    path: '/api/v1/auth/google',
    maxAge: 10 * 60 * 1000
  };
}

app.get('/api/v1/auth/google', (req, res) => {
  const authUrlData = getGoogleAuthUrl();
  if (!authUrlData.configured) {
    return res.status(503).json({
      error: 'GOOGLE_OAUTH_NOT_CONFIGURED',
      message: authUrlData.error
    });
  }
  if (!authUrlData.nonce) {
    // Fail closed: never start a flow whose ID token we cannot bind to
    // this browser via the nonce.
    return res.status(503).json({ error: 'GOOGLE_OAUTH_NOT_CONFIGURED', message: 'Google OAuth nonce unavailable' });
  }
  res.cookie('cogether_oauth_state', authUrlData.state, oauthCookieOptions());
  res.cookie('cogether_oauth_verifier', authUrlData.codeVerifier, oauthCookieOptions());
  res.cookie('cogether_oauth_nonce', authUrlData.nonce, oauthCookieOptions());
  res.redirect(authUrlData.url);
});

// Google OAuth callback
app.get('/api/v1/auth/google/callback', async (req, res) => {
  const { code, state, error } = req.query;
  const expectedState = req.cookies?.cogether_oauth_state;
  const codeVerifier = req.cookies?.cogether_oauth_verifier;
  const expectedNonce = req.cookies?.cogether_oauth_nonce;
  // Single-use: clear all three on every exit path, success or failure.
  res.clearCookie('cogether_oauth_state', { path: '/api/v1/auth/google' });
  res.clearCookie('cogether_oauth_verifier', { path: '/api/v1/auth/google' });
  res.clearCookie('cogether_oauth_nonce', { path: '/api/v1/auth/google' });
  if (error) {
    return res.status(400).json({ error: 'GOOGLE_AUTH_FAILED', details: error });
  }
  if (!code) {
    return res.status(400).json({ error: 'CODE_REQUIRED' });
  }
  const stateOk = Boolean(
    state && expectedState && codeVerifier && expectedNonce &&
    state.length === expectedState.length &&
    require('crypto').timingSafeEqual(Buffer.from(state), Buffer.from(expectedState))
  );
  if (!stateOk) {
    return res.status(400).json({ error: 'OAUTH_STATE_MISMATCH' });
  }

  const exchange = await exchangeCodeForTokens(code, codeVerifier);
  if (!exchange.success) {
    return res.status(400).json({ error: 'TOKEN_EXCHANGE_FAILED', details: exchange.error });
  }

  // expectedNonce: verifyGoogleIdToken timing-safely rejects an ID token
  // whose nonce claim differs (or is absent) — fail closed on mismatch.
  const result = await userService.authenticateGoogle(exchange.tokens.id_token, {
    userAgent: req.headers['user-agent'],
    ipAddress: req.ip
  }, expectedNonce);

  if (!result.success) {
    return res.status(400).json(result);
  }

  const config = getConfig();
  const clientUrl = config.auth.clientUrl || 'http://localhost:5173';
  if (result.mfaRequired) {
    res.cookie('cogether_mfa_ticket', result.mfaTicket, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging',
      sameSite: 'lax',
      path: '/api/v1/auth',
      maxAge: 5 * 60 * 1000
    });
    return res.redirect(`${clientUrl}?auth=mfa`);
  }
  res.cookie('cogether_refresh', result.refreshToken, getRefreshCookieOptions());

  // Never put access tokens in redirect URLs (browser history, logs,
  // Referer leakage). The HttpOnly refresh cookie set above lets the SPA
  // restore the session via /api/v1/auth/refresh.
  res.redirect(`${clientUrl}?auth=success`);
});

// Verify Google ID token directly (client SPA or test harness)
app.post('/api/v1/auth/google/verify-token', async (req, res) => {
  try {
    const { idToken } = req.body || {};
    const metadata = {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip || req.connection?.remoteAddress
    };

    const result = await userService.authenticateGoogle(idToken, metadata);
    if (!result.success) {
      return res.status(400).json(result);
    }
    if (!result.mfaRequired) {
      res.cookie('cogether_refresh', result.refreshToken, getRefreshCookieOptions());
    }

    res.status(200).json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: 'GOOGLE_AUTH_FAILED', message: err.message });
  }
});

// Authenticated current user context
app.get('/api/v1/me', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated', requestId: req.id } });
  }

  // Handle guest sessions immediately without querying identity.sessions
  if (req.user?.isGuest) {
    return res.json({
      success: true,
      id: req.user.id,
      primaryEmail: null,
      status: 'guest',
      isGuest: true,
      profile: {
        username: req.user.username || 'guest',
        displayName: req.user.displayName || 'Guest',
        avatarConfig: null
      },
      preferences: {
        primaryInterest: 'all',
        interests: [],
        timezone: 'UTC',
        language: 'en'
      },
      entitlement: { tier: 'free' },
      guestExpiresAt: req.user.guestExpiresAt,
      remainingSeconds: req.user.remainingSeconds
    });
  }
const activeSession = await db.query(
    'SELECT id FROM identity.sessions WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > NOW() LIMIT 1',
    [userId]
  );
  if (activeSession.rows.length === 0) {
    return res.status(401).json({ error: { code: 'SESSION_REVOKED', message: 'Session has been revoked. Please log in again.' } });
  }

  const me = await userService.getMeContext(userId);
  if (!me) {
    return res.status(404).json({ error: { code: 'USER_NOT_FOUND', message: 'User profile not found in database', requestId: req.id } });
  }

  res.json({ success: true, ...me });
});

// NOTE: GET /api/v1/auth/me is handled solely by server/routes/auth.js
// (mounted above); an unreachable duplicate inline handler was removed
// 2026-12-19. GET /api/v1/me above is a different, live endpoint.

// Update profile details (username, display name, avatar, bio)
app.patch('/api/v1/me/profile', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated', requestId: req.id } });
  }

  try {
    const profile = await profileService.updateProfile(userId, req.body || {});
    let onboardingCompleted = undefined;
    if (req.body?.completeOnboarding === true) {
      await db.query(
        `UPDATE identity.users
         SET onboarding_completed = TRUE,
             name = COALESCE(name, $1),
             updated_at = NOW()
         WHERE id = $2`,
        [profile?.displayName || profile?.display_name || null, userId]
      ).catch(() => {});
      onboardingCompleted = true;
    }
    res.json({ success: true, profile, ...(onboardingCompleted !== undefined ? { onboardingCompleted } : {}) });
  } catch (err) {
    const status = err.message === 'USERNAME_ALREADY_TAKEN' ? 409 : 400;
    const messages = {
      USERNAME_IMMUTABLE: 'Your username is already set and cannot be changed. Everything else was kept — tap Confirm again to continue with your current username.',
      USERNAME_ALREADY_TAKEN: 'That username was just claimed by someone else. Please pick a new handle.',
      USERNAME_REQUIRED: 'Please choose a username.',
      USERNAME_TOO_SHORT: 'Username must be at least 3 characters.',
      USERNAME_TOO_LONG: 'Username cannot exceed 30 characters.',
      USERNAME_INVALID_CHARS: 'Letters, numbers and underscores only.',
      USERNAME_RESERVED: 'That handle is reserved. Please choose another.',
      PROFILE_NOT_FOUND: 'We could not find your profile. Please sign in again.'
    };
    res.status(status).json({
      success: false,
      error: err.message,
      message: messages[err.message] || 'Failed to save your profile. Please try again.'
    });
  }
});

// Upload and update avatar image
app.post('/api/v1/me/avatar', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated', requestId: req.id } });
  }

  const { image, mimeType } = req.body || {};
  if (!image) {
    return res.status(400).json({ success: false, error: 'IMAGE_REQUIRED', message: 'Image payload is required' });
  }

  try {
    const { storageService } = require('../services/storage/storageService');
    const upload = await storageService.uploadAvatar(userId, image, mimeType);
    if (!upload.success) {
      return res.status(400).json(upload);
    }

    const updated = await profileService.updateProfile(userId, { avatarUrl: upload.url });
    res.status(200).json({ success: true, avatarUrl: upload.url, profile: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: 'AVATAR_UPLOAD_FAILED', message: err.message });
  }
});

// Update user preferences (interests, timezone, language)
app.patch('/api/v1/me/preferences', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated', requestId: req.id } });
  }

  try {
    const preferences = await profileService.updatePreferences(userId, req.body || {});
    res.json({ success: true, preferences });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Create secure opaque invite token
app.post('/api/v1/invites', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated', requestId: req.id } });
  }

  try {
    const invite = await inviteService.createInvite(userId, req.body || {});
    res.status(201).json({ success: true, invite, ...invite });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Public invite preview (resolves real inviter profile from PostgreSQL)
app.get('/api/v1/invites/:token', async (req, res) => {
  try {
    const preview = await inviteService.getInvitePreview(req.params.token);
    if (!preview.valid) {
      const status = preview.error === 'INVITE_NOT_FOUND' ? 404 : 410;
      return res.status(status).json(preview);
    }
    res.status(200).json({ success: true, invite: preview, ...preview });
  } catch (err) {
    res.status(500).json({ valid: false, error: 'INVITE_QUERY_FAILED', message: err.message });
  }
});

// Redeem invite token and join destination
app.post('/api/v1/invites/:token/redeem', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated', requestId: req.id } });
  }

  try {
    const result = await inviteService.redeemInvite(req.params.token, userId);
    if (!result.success) {
      const status = result.error === 'INVITE_NOT_FOUND' ? 404 : 400;
      return res.status(status).json(result);
    }
    res.status(200).json({ redeemed: true, ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: 'REDEMPTION_FAILED', message: err.message });
  }
});

// Dynamic WebRTC ICE/TURN Configuration Endpoint
app.get('/api/v1/webrtc/ice-servers', authenticateToken, async (req, res) => {
  // TURN credentials cost money / enable relay abuse: authenticated users only,
  // and never trust a client-supplied x-user-id header.
  if (!req.user) {
    return res.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in to obtain ICE servers' } });
  }
  try {
    const userId = req.user.id || req.user.sub;
    const config = await getIceConfigurationAsync(process.env, { userId });
    res.json(config);
  } catch (err) {
    logger.error('Failed to resolve ICE configuration', { error: err.message });
    res.json(getIceConfiguration(process.env));
  }
});

// Centralized WebRTC & Media Lifecycle Telemetry
app.post('/api/v1/telemetry/webrtc', (req, res) => {
  const eventType = req.body?.eventType || req.body?.event;
  const { roomId, peerId, details, metrics: clientMetrics } = req.body || {};
  const allowedEvents = [
    'webrtc_peer_connection_created',
    'webrtc_connected',
    'webrtc_failed',
    'ice_gathering_failed',
    'ice_connection_failed',
    'camera_permission_denied',
    'mic_permission_denied'
  ];

  if (!eventType || !allowedEvents.includes(eventType)) {
    return res.status(400).json({ error: 'Invalid or missing WebRTC eventType' });
  }

  metrics.incrementCounter(`cogether_${eventType}_total`, 1, {
    roomId: roomId || 'unknown'
  });

  logger.info(`WebRTC Telemetry [${eventType}]`, {
    eventType,
    roomId,
    peerId,
    details: details ? String(details).substring(0, 200) : undefined,
    metrics: clientMetrics,
    service: 'cogether-webrtc',
    timestamp: new Date().toISOString()
  });

  res.status(200).json({ received: true, status: 'recorded', event: eventType });
});

// ==========================================
// CoGether Social, Friends & Presence Routes
// ==========================================

// Query friends list with real-time online presence status
app.get('/api/v1/social/friends', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  try {
    const friends = await friendService.getFriends(userId);
    const enriched = friends.map(f => ({
      ...f,
      online: onlineUsers.has(f.id) && onlineUsers.get(f.id).size > 0
    }));
    res.json({ success: true, friends: enriched });
  } catch (err) {
    logger.error('Failed to get friends', { error: err.message, userId });
    res.status(500).json({ success: false, error: err.message });
  }
});

// Query pending friend requests (both incoming and outgoing)
app.get('/api/v1/social/friends/requests', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  try {
    const requests = await friendService.getPendingRequests(userId);
    res.json({ success: true, ...requests });
  } catch (err) {
    logger.error('Failed to get friend requests', { error: err.message, userId });
    res.status(500).json({ success: false, error: err.message });
  }
});

// Search users by @username or display name
app.get('/api/v1/social/users/search', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  const q = req.query.q || '';
  try {
    const users = await friendService.searchUsers(q, userId);
    const enriched = users.map(u => ({
      ...u,
      online: onlineUsers.has(u.id) && onlineUsers.get(u.id).size > 0
    }));
    res.json({ success: true, users: enriched });
  } catch (err) {
    logger.error('Failed to search users', { error: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
});

// Send a friend request
app.post('/api/v1/social/friends/request', authenticateToken, requireMember, async (req, res) => {
  if (req.user?.isGuest) {
    return res.status(403).json({ error: { code: 'GUEST_RESTRICTED', message: 'Guests cannot send friend requests. Please create an account.' } });
  }
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const target = req.body?.target || req.body?.targetUsername || req.body?.targetUserId;

  try {
    const result = await friendService.sendFriendRequest(userId, target);
    if (!result.success) {
      return res.status(400).json(result);
    }
    // Realtime notification to recipient
    if (result.recipientId) {
      io.to(`user:${result.recipientId}`).emit('social:friend_request_received', {
        requester: {
          id: userId,
          username: req.user?.username || req.user?.displayName,
          displayName: req.user?.displayName || req.user?.username,
          avatarUrl: req.user?.avatarUrl
        },
        friendshipId: result.friendship?.id
      });
    }
    res.status(201).json(result);
  } catch (err) {
    logger.error('Failed to send friend request', { error: err.message, userId });
    res.status(500).json({ success: false, error: err.message });
  }
});

// Respond to a friend request (accept or reject)
app.post('/api/v1/social/friends/respond', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const requesterId = req.body?.requesterId || req.body?.targetUserId || req.body?.friendshipId;
  const action = req.body?.action;

  try {
    const result = await friendService.respondToFriendRequest(userId, requesterId, action);
    if (!result.success) {
      return res.status(400).json(result);
    }
    // Realtime notification on accept
    if (action === 'accept') {
      io.to(`user:${requesterId}`).emit('social:friend_request_accepted', {
        friend: {
          id: userId,
          username: req.user?.username || req.user?.displayName,
          displayName: req.user?.displayName || req.user?.username,
          avatarUrl: req.user?.avatarUrl
        }
      });
    }
    res.json(result);
  } catch (err) {
    logger.error('Failed to respond to friend request', { error: err.message, userId });
    res.status(500).json({ success: false, error: err.message });
  }
});

// Cancel an outgoing friend request
app.post('/api/v1/social/friends/cancel', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const { recipientId } = req.body || {};

  try {
    const result = await friendService.cancelFriendRequest(userId, recipientId);
    if (!result.success) {
      return res.status(400).json(result);
    }
    io.to(`user:${recipientId}`).emit('social:friend_request_cancelled', { requesterId: userId });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Remove a friend
app.delete('/api/v1/social/friends/:friendUserId', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  try {
    const result = await friendService.removeFriend(userId, req.params.friendUserId);
    if (result.success) {
      io.to(`user:${req.params.friendUserId}`).emit('social:friend_removed', { userId });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Block / unblock user
app.post('/api/v1/social/users/block', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const { targetUserId } = req.body || {};
  try {
    const result = await friendService.blockUser(userId, targetUserId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/v1/social/users/unblock', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const { targetUserId } = req.body || {};
  try {
    const result = await friendService.unblockUser(userId, targetUserId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Batch presence query
app.get('/api/v1/social/presence', authenticateToken, requireMember, (req, res) => {
  const userIds = req.query.userIds ? req.query.userIds.split(',') : [];
  const presence = {};
  for (const id of userIds) {
    presence[id] = onlineUsers.has(id) && onlineUsers.get(id).size > 0;
  }
  res.json({ success: true, presence });
});

// ==========================================
// CoPlay Private Rooms & Game Invitations
// ==========================================

// Create a private game room with cryptographic code
app.post('/api/v1/coplay/rooms/private', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const { gameId, options } = req.body || {};

  try {
    const room = await privateRoomService.createPrivateRoom(userId, gameId, options);
    res.status(201).json({ success: true, room });
  } catch (err) {
    logger.error('Failed to create private room', { error: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
});

// Rotate a private room's invite code (host only): the old link stops
// working and pending invitations for the room are cancelled.
app.post('/api/v1/coplay/rooms/:code/rotate', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const newCode = `DUEL-${require('crypto').randomBytes(5).toString('hex').toUpperCase()}`;
  try {
    const updated = await db.query(
      `UPDATE coplay.private_rooms
       SET room_code = $1, expires_at = NOW() + INTERVAL '4 hours'
       WHERE room_code = $2 AND host_user_id = $3 AND status <> 'closed'
       RETURNING id, room_code, game_id, host_user_id, status, max_capacity, expires_at`,
      [newCode, req.params.code, userId]
    );
    if (updated.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'ROOM_NOT_FOUND', message: 'Room not found or not yours.' });
    }
    await db.query(
      `UPDATE coplay.game_invitations SET status = 'canceled'
       WHERE room_id = $1 AND status = 'pending'`,
      [updated.rows[0].id]
    ).catch(() => {});
    res.json({ success: true, room: updated.rows[0], roomCode: updated.rows[0].room_code });
  } catch (err) {
    logger.error('Failed to rotate room invite', { error: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get room by code or UUID
app.get('/api/v1/coplay/rooms/:codeOrId', async (req, res) => {
  try {
    const room = await privateRoomService.getRoomByCodeOrId(req.params.codeOrId);
    if (!room) {
      return res.status(404).json({ success: false, error: 'ROOM_NOT_FOUND', message: 'Room not found or expired.' });
    }
    res.json({ success: true, room });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Send a game invitation to a friend
app.post('/api/v1/coplay/rooms/invite', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const { inviteeId, roomId, gameId } = req.body || {};

  try {
    const result = await privateRoomService.createGameInvitation(userId, inviteeId, roomId, gameId);
    if (!result.success) {
      return res.status(400).json(result);
    }
    // Realtime notification to invitee
    io.to(`user:${inviteeId}`).emit('coplay:invite_received', {
      invitation: result.invitation,
      room: result.room,
      inviter: {
        id: userId,
        username: req.user?.username || req.user?.displayName,
        displayName: req.user?.displayName || req.user?.username,
        avatarUrl: req.user?.avatarUrl
      }
    });
    res.status(201).json(result);
  } catch (err) {
    logger.error('Failed to create game invitation', { error: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
});

// Preview game invitation details
app.get('/api/v1/coplay/invitations/:token', async (req, res) => {
  try {
    const result = await privateRoomService.getInvitationDetails(req.params.token);
    if (!result.success) {
      const status = result.error === 'INVITATION_NOT_FOUND' ? 404 : 410;
      return res.status(status).json(result);
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Accept a game invitation
app.post('/api/v1/coplay/invitations/:token/accept', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  try {
    const result = await privateRoomService.acceptInvitation(req.params.token, userId);
    if (!result.success) {
      const statusCode = result.error === 'UNAUTHORIZED_INVITEE' ? 403 : 400;
      return res.status(statusCode).json(result);
    }
    // Realtime notification to inviter that the friend accepted
    if (result.invitation?.inviter_user_id) {
      io.to(`user:${result.invitation.inviter_user_id}`).emit('coplay:invite_accepted', {
        invitation: result.invitation,
        room: result.room,
        acceptedBy: {
          id: userId,
          username: req.user?.username || req.user?.displayName,
          displayName: req.user?.displayName || req.user?.username
        }
      });
    }
    res.json(result);
  } catch (err) {
    logger.error('Failed to accept game invitation', { error: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
});

// Reject a game invitation
app.post('/api/v1/coplay/invitations/:token/reject', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  try {
    const result = await privateRoomService.rejectInvitation(req.params.token, userId);
    if (!result.success) {
      return res.status(400).json(result);
    }
    if (result.invitation?.inviter_user_id) {
      io.to(`user:${result.invitation.inviter_user_id}`).emit('coplay:invite_rejected', {
        invitationId: result.invitation.id,
        rejectedBy: userId
      });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Cancel a game invitation
app.post('/api/v1/coplay/invitations/:id/cancel', authenticateToken, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  try {
    const result = await privateRoomService.cancelInvitation(req.params.id, userId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==========================================
// E2EE Direct Messaging & Key Directory
// ==========================================

// Register client ECDH P-256 public key (JWK)
app.post('/api/v1/social/keys', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const { keyId, publicKeyJwk } = req.body || {};

  try {
    const result = await messagingService.registerUserKey(userId, keyId, publicKeyJwk);
    res.status(result.success ? 200 : 400).json(result);
  } catch (err) {
    logger.error('Failed to register user public key', { error: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
});

// Retrieve friend's public key (JWK)
app.get('/api/v1/social/keys/:targetUserId', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  try {
    const result = await messagingService.getUserPublicKey(req.params.targetUserId);
    if (!result.success) {
      return res.status(404).json(result);
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Store & route end-to-end encrypted direct message (ciphertext + IV only)
app.post('/api/v1/social/messages', authenticateToken, requireMember, async (req, res) => {
  if (req.user?.isGuest) {
    return res.status(403).json({ error: { code: 'GUEST_RESTRICTED', message: 'Guests cannot send direct messages. Please create an account.' } });
  }
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });
  const recipientId = req.body?.recipientId || req.body?.recipientUserId;
  const { ciphertext, iv, senderKeyId, recipientKeyId } = req.body || {};

  try {
    const result = await messagingService.sendDirectMessage(userId, recipientId, {
      ciphertext,
      iv,
      senderKeyId,
      recipientKeyId
    });

    if (!result.success) {
      return res.status(400).json(result);
    }

    // Realtime Socket.IO delivery to recipient
    io.to(`user:${recipientId}`).emit('social:dm_received', {
      message: result.message
    });
    // Also notify sender for cross-tab / device synchronization
    io.to(`user:${userId}`).emit('social:dm_sent', {
      message: result.message
    });

    res.status(201).json(result);
  } catch (err) {
    logger.error('Failed to send encrypted message', { error: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
});

// Fetch direct message conversation history
app.get('/api/v1/social/messages/:friendUserId', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  try {
    const result = await messagingService.getConversation(userId, req.params.friendUserId, req.query);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Mark direct messages as read
app.post('/api/v1/social/messages/:friendUserId/read', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  try {
    const result = await messagingService.markMessagesRead(userId, req.params.friendUserId);
    if (result.success && result.markedCount > 0) {
      io.to(`user:${req.params.friendUserId}`).emit('social:dm_read', {
        readerId: userId,
        readAt: new Date().toISOString()
      });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get unread counts summary across all conversations
app.get('/api/v1/social/messages/unread/summary', authenticateToken, requireMember, async (req, res) => {
  const userId = req.user?.id || req.user?.sub;
  if (!userId) return res.status(401).json({ error: 'UNAUTHORIZED' });

  try {
    const result = await messagingService.getUnreadSummary(userId);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) return callback(null, true);
      return callback(new Error('Origin not allowed by Socket.IO CORS policy'));
    },
    methods: ['GET', 'POST'],
    credentials: true
  },
  // Cap socket payloads (SDP/board-sync are far below this) to limit abuse.
  maxHttpBufferSize: 512 * 1024
});

// Socket.IO Handshake Authentication Middleware
io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token ||
                (socket.handshake.headers?.authorization && socket.handshake.headers.authorization.replace(/^Bearer\s+/i, ''));

  if (!token) {
    logger.warn('Socket connection rejected: Missing authentication token', { socketId: socket.id });
    return next(new Error('AUTHENTICATION_REQUIRED: Missing session token'));
  }

  const result = verifyToken(token);
  if (!result.valid) {
    logger.warn('Socket connection rejected: Invalid authentication token', { socketId: socket.id, error: result.error });
    return next(new Error(`AUTHENTICATION_FAILED: ${result.error}`));
  }
  if (result.claims && result.claims.type === 'mfa_challenge') {
    return next(new Error('MFA_REQUIRED: Complete multi-factor authentication'));
  }
  if (result.claims && !['access', 'guest'].includes(result.claims.type || 'access')) {
    return next(new Error('AUTHENTICATION_FAILED: Invalid token type'));
  }
  // Revocation enforcement for member tokens (guests are expiry-checked
  // against their guest session): after logout / reuse-revocation a
  // still-unexpired access JWT must not open a socket. Fail closed.
  if (!result.claims.isGuest && (result.claims.type || 'access') === 'access') {
    const { hasActiveSession } = require('../packages/auth/sessionManager');
    const active = await hasActiveSession(result.claims.sub || result.claims.userId)
      .catch(() => false);
    if (!active) {
      return next(new Error('SESSION_REVOKED: Session has been revoked. Please log in again.'));
    }
  }

  socket.user = result.claims;
  socket.userId = result.claims.sub || result.claims.userId;
  socket.username = result.claims.username || result.claims.displayName || 'Guest';
  socket.displayName = result.claims.displayName || result.claims.username || 'Guest';
  next();
});

const rooms = new Map();
// Theater group watch: 10 people max per room for now (keep in sync
// with THEATER_MAX_PEOPLE in client theaterFaces.js). Presence
// registry: roomId -> Set of admitted socketIds.
const THEATER_MAX_PEOPLE = 10;
const theaterMembers = new Map();
const theaterLeave = (socket) => {
  if (!socket.roomId) return;
  const set = theaterMembers.get(socket.roomId);
  if (set) { set.delete(socket.id); if (!set.size) theaterMembers.delete(socket.roomId); }
};
const onlineUsers = new Map(); // userId -> Set of socketIds

io.on('connection', (socket) => {
  metrics.incrementCounter('cogether_socket_connect_total', 1);

  // Per-socket event flood guard: 300 events / 10s is far above legitimate
  // chat/signaling/score-sync rates.
  socket._eventWindow = [];
  socket.use((packet, next) => {
    const now = Date.now();
    socket._eventWindow = socket._eventWindow.filter((t) => now - t < 10000);
    if (socket._eventWindow.length >= 300) {
      return next(new Error('RATE_LIMITED'));
    }
    socket._eventWindow.push(now);
    return next();
  });

  // CoWatch events may only target the room this socket actually joined.
  socket._inCowatchRoom = (code) =>
    Boolean(code) && socket.cowatchRoom === code && socket.rooms.has(`cowatch:${code}`);

  // Authenticated user presence and personal room registration
  if (socket.userId) {
    socket.join(`user:${socket.userId}`);
    if (!onlineUsers.has(socket.userId)) {
      onlineUsers.set(socket.userId, new Set());
    }
    onlineUsers.get(socket.userId).add(socket.id);

    // Presence goes to accepted friends only, never broadcast globally
    // (global emit enabled user-ID enumeration by any guest socket).
    if (!socket.user?.isGuest) {
      db.query(
        `SELECT CASE WHEN user_id_1 = $1 THEN user_id_2 ELSE user_id_1 END AS friend_id
         FROM identity.friendships
         WHERE status = 'accepted' AND (user_id_1 = $1 OR user_id_2 = $1)`,
        [socket.userId]
      ).then((res) => {
        for (const row of res.rows) {
          io.to(`user:${row.friend_id}`).emit('social:user_presence', {
            userId: socket.userId, online: true, timestamp: Date.now()
          });
        }
      }).catch(() => {});
    }
  }

  socket.on('dm:typing', async ({ recipientId, isTyping } = {}) => {
    if (!socket.userId || !recipientId || socket.user?.isGuest) return;
    try {
      const u1 = socket.userId < recipientId ? socket.userId : recipientId;
      const u2 = socket.userId < recipientId ? recipientId : socket.userId;
      const res = await db.query(
        `SELECT 1 FROM identity.friendships WHERE user_id_1 = $1 AND user_id_2 = $2 AND status = 'accepted' LIMIT 1`,
        [u1, u2]
      );
      if (res.rows.length === 0) return;
    } catch (_e) { return; }
    io.to(`user:${recipientId}`).emit('social:dm_typing', {
      senderId: socket.userId,
      isTyping: !!isTyping
    });
  });

  function isPeerInRoom(targetSocketId) {
    if (!socket.roomId || !rooms.has(socket.roomId)) return false;
    return rooms.get(socket.roomId).members.has(targetSocketId);
  }

  socket.on('join-room', async (rawPayload, callback) => {
    const payload = typeof rawPayload === 'string' ? { roomId: rawPayload } : (rawPayload || {});
    const { roomId, username, micEnabled = true, cameraEnabled = true } = payload;

    if (!roomId || typeof roomId !== 'string' || roomId.trim().length < 2 || roomId.trim().length > 100) {
      if (typeof callback === 'function') callback({ success: false, error: 'INVALID_ROOM_ID' });
      return socket.emit('error', { code: 'INVALID_ROOM_ID', message: 'Room ID must be between 2 and 100 characters' });
    }

    const cleanRoomId = roomId.trim();
    // Reserved namespaces are server-assigned only: personal rooms,
    // CoWatch rooms (join via cowatch:join with membership checks), admin.
    if (/^(user:|cowatch:|admin:)/.test(cleanRoomId)) {
      if (typeof callback === 'function') callback({ success: false, error: 'ROOM_FORBIDDEN' });
      return socket.emit('error', { code: 'ROOM_FORBIDDEN', message: 'You cannot join another user\'s personal room' });
    }
    // Capacity check BEFORE joining the Socket.IO room or recording
    // socket.roomId: previously a ROOM_FULL-rejected socket stayed in
    // the broadcast room (receiving chat/presence) and could inject
    // room events guarded only by socket.roomId (e.g. video-sync).
    // Rejecting here also leaves the socket in its previous room.
    const existingRoom = rooms.get(cleanRoomId);
    if (existingRoom && existingRoom.members.size >= 50 &&
        !existingRoom.members.has(socket.id) &&
        !Array.from(existingRoom.members.values()).some((m) => m.userId === (socket.userId || socket.id))) {
      if (typeof callback === 'function') callback({ success: false, error: 'ROOM_FULL' });
      return socket.emit('error', { code: 'ROOM_FULL', message: 'Room is full' });
    }
    if (socket.roomId && socket.roomId !== cleanRoomId) {
      theaterLeave(socket);
      socket.leave(socket.roomId);
      const prev = rooms.get(socket.roomId);
      if (prev) {
        prev.members.delete(socket.id);
        redis.removeRoomMember(socket.roomId, socket.id).catch(() => {});
        socket.to(socket.roomId).emit('user-left', socket.id);
        if (prev.members.size === 0) rooms.delete(socket.roomId);
      }
    }
    socket.join(cleanRoomId);
    socket.roomId = cleanRoomId;
    if (socket.user && (socket.user.username || socket.user.displayName)) {
      socket.username = socket.user.username || socket.user.displayName;
      socket.displayName = socket.user.displayName || socket.user.username;
    } else if (username) {
      socket.username = username;
      socket.displayName = username;
    }

    if (!rooms.has(cleanRoomId)) {
      // chatHistory: in-memory, capped, per-room. Late joiners get recent
      // context; it is dropped with the room when the last member leaves
      // (not persisted to DB — room chat is ephemeral by design).
      rooms.set(cleanRoomId, { members: new Map(), hostUserId: socket.userId || socket.id, chatHistory: [] });
    }

    const room = rooms.get(cleanRoomId);

    // Purge any stale socket entry for this exact user (e.g. mobile reconnect)
    for (const [existingSocketId, memberInfo] of room.members.entries()) {
      if (memberInfo.userId === (socket.userId || socket.id) && existingSocketId !== socket.id) {
        logger.info('Purging stale socket for reconnecting user', { userId: socket.userId, oldSocketId: existingSocketId });
        room.members.delete(existingSocketId);
        redis.removeRoomMember(cleanRoomId, existingSocketId).catch(() => {});
        socket.to(cleanRoomId).emit('user-left', existingSocketId);
      }
    }

    const existingUsers = Array.from(room.members.entries()).map(([id, info]) => ({
      id,
      userId: info.userId,
      username: info.username,
      micEnabled: info.micEnabled,
      cameraEnabled: info.cameraEnabled
    }));

    room.members.set(socket.id, {
      userId: socket.userId || socket.id,
      username: socket.username,
      micEnabled,
      cameraEnabled
    });

    await redis.addRoomMember(cleanRoomId, socket.id, {
      socketId: socket.id,
      userId: socket.userId || socket.id,
      username: socket.username,
      micEnabled,
      cameraEnabled
    }).catch(() => {});

    metrics.incrementCounter('cogether_room_join_total', 1, { roomId: cleanRoomId });

    socket.emit('existing-users', existingUsers);
    socket.emit('all-users', existingUsers);
    socket.emit('chat-history', Array.isArray(room.chatHistory) ? room.chatHistory : []);
    socket.to(cleanRoomId).emit('user-joined', {
      id: socket.id,
      userId: socket.userId || socket.id,
      username: socket.username,
      micEnabled,
      cameraEnabled
    });

    if (typeof callback === 'function') {
      callback({ success: true, existingUsers, roomId: cleanRoomId });
    }
  });

  // Room-Authorized WebRTC Signaling Relays
  socket.on('offer', ({ to, offer }) => {
    if (!isPeerInRoom(to)) {
      logger.warn('Blocked unauthorized offer relay: Target not in same room', { from: socket.id, to, roomId: socket.roomId });
      return;
    }
    io.to(to).emit('offer', { from: socket.id, offer, username: socket.username });
  });

  socket.on('answer', ({ to, answer }) => {
    if (!isPeerInRoom(to)) {
      logger.warn('Blocked unauthorized answer relay: Target not in same room', { from: socket.id, to, roomId: socket.roomId });
      return;
    }
    io.to(to).emit('answer', { from: socket.id, answer });
  });

  socket.on('ice-candidate', ({ to, candidate }) => {
    if (!isPeerInRoom(to)) {
      logger.warn('Blocked unauthorized ICE relay: Target not in same room', { from: socket.id, to, roomId: socket.roomId });
      return;
    }
    io.to(to).emit('ice-candidate', { from: socket.id, candidate });
  });

  socket.on('toggle-media', ({ micEnabled, cameraEnabled }) => {
    if (socket.roomId && rooms.has(socket.roomId)) {
      const room = rooms.get(socket.roomId);
      if (room.members.has(socket.id)) {
        const info = room.members.get(socket.id);
        info.micEnabled = micEnabled;
        info.cameraEnabled = cameraEnabled;
      }
      socket.to(socket.roomId).emit('user-media-changed', {
        id: socket.id,
        micEnabled,
        cameraEnabled
      });
    }
  });

  socket.on('send-chat-message', ({ text, clientMsgId } = {}) => {
    if (!socket.roomId || !text || typeof text !== 'string' || !text.trim() || text.length > 1000) return;
    const room = rooms.get(socket.roomId);
    if (!room || !room.members.has(socket.id)) return;
    const now = new Date();
    const messagePayload = {
      id: `msg-${now.getTime().toString(36)}-${Math.random().toString(36).substring(2, 9)}`,
      // Echoed back so the sender can dedupe its optimistic local copy.
      clientMsgId: typeof clientMsgId === 'string' && clientMsgId.length <= 64 ? clientMsgId : null,
      senderId: socket.id,
      senderName: socket.username || 'Guest',
      text: text.trim(),
      sentAt: now.toISOString(),
      timestamp: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    if (!Array.isArray(room.chatHistory)) room.chatHistory = [];
    room.chatHistory.push(messagePayload);
    if (room.chatHistory.length > 50) room.chatHistory.splice(0, room.chatHistory.length - 50);
    io.to(socket.roomId).emit('chat-message', messagePayload);
  });

  // CoStudy Together — shared progress room. Either partner completing
  // a lesson relays to the room; late joiners union a state snapshot.
  // Payloads are sanitized: node ids / titles only, capped lists.
  socket.on('costudy:join', ({ roomCode } = {}) => {
    if (!roomCode || typeof roomCode !== 'string' || !/^[a-z0-9-]{4,32}$/i.test(roomCode)) return;
    if (socket.costudyRoom) socket.leave(`costudy:${socket.costudyRoom}`);
    socket.costudyRoom = roomCode.toLowerCase();
    socket.join(`costudy:${socket.costudyRoom}`);
    socket.to(`costudy:${socket.costudyRoom}`).emit('costudy:partner', {
      name: socket.displayName || socket.username || 'Partner', online: true
    });
    const size = io.sockets.adapter.rooms.get(`costudy:${socket.costudyRoom}`)?.size || 1;
    socket.emit('costudy:partner', { name: null, online: size > 1, count: size });
  });
  socket.on('costudy:progress', ({ nodeId, title } = {}) => {
    if (!socket.costudyRoom || typeof nodeId !== 'string' || !/^[a-z0-9_-]{1,80}$/i.test(nodeId)) return;
    socket.to(`costudy:${socket.costudyRoom}`).emit('costudy:progress', {
      nodeId, title: typeof title === 'string' ? title.slice(0, 120) : '',
      from: socket.displayName || socket.username || 'Partner'
    });
  });
  socket.on('costudy:state-request', () => {
    if (socket.costudyRoom) socket.to(`costudy:${socket.costudyRoom}`).emit('costudy:state-request', {});
  });
  socket.on('costudy:state', ({ completedNodeIds } = {}) => {
    if (!socket.costudyRoom || !Array.isArray(completedNodeIds)) return;
    const ids = completedNodeIds.filter((id) => typeof id === 'string' && /^[a-z0-9_-]{1,80}$/i.test(id)).slice(0, 500);
    socket.to(`costudy:${socket.costudyRoom}`).emit('costudy:state', {
      completedNodeIds: ids, from: socket.displayName || socket.username || 'Partner'
    });
  });

  // Co-Watch Synchronized Video Stream Control (Legacy Bridge)
  socket.on('video-sync', (payload) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('video-sync', {
      ...payload,
      senderId: socket.id,
      senderName: socket.username || 'Guest',
      timestamp: Date.now()
    });
  });

  // Co-Watch Real-Time Floating Reactions (Legacy Bridge)
  socket.on('video-reaction', (payload) => {
    if (!socket.roomId) return;
    io.to(socket.roomId).emit('video-reaction', {
      ...payload,
      id: Math.random().toString(36).substring(2, 9),
      senderId: socket.id,
      senderName: socket.username || 'Guest',
      timestamp: Date.now()
    });
  });

  // ── CO-WATCH AUTHORITATIVE SYNCHRONIZED STREAMING ENGINE (PHASE 3.0) ──
  socket.on('cowatch:join', async ({ roomCode }) => {
    if (!roomCode || typeof roomCode !== 'string' || roomCode.length > 64) return;
    let derivedRole = 'MEMBER';
    try {
      const room = await cowatchRoomService.getWatchRoomByCode(roomCode);
      if (room) {
        const isHost = room.host_user_id && socket.userId && room.host_user_id === socket.userId;
        const isMember = Array.isArray(room.members) &&
          room.members.some((m) => m.user_id && m.user_id === socket.userId);
        if (room.is_locked && !isHost && !isMember) {
          return socket.emit('cowatch:error', { code: 'ROOM_LOCKED', message: 'Watch room is locked by host' });
        }
        // Role is derived server-side; client-supplied role is ignored.
        derivedRole = isHost ? 'HOST' : 'MEMBER';
        socket.cowatchRoom = roomCode;
        socket.join(`cowatch:${roomCode}`);
        // Late joiner: position extrapolated from the stored anchor
        // (anchor + elapsed * rate while playing), not the stale anchor.
        const authoritative = computeAuthoritativeState(room);
        socket.emit('cowatch:room-state', {
          roomCode,
          contentId: room.content_id,
          title: authoritative.title,
          playbackState: authoritative.playbackState,
          playing: authoritative.playing,
          currentPosition: authoritative.positionSeconds,
          positionSeconds: authoritative.positionSeconds,
          anchorPositionSeconds: authoritative.anchorPositionSeconds,
          anchorServerTimeMs: authoritative.anchorServerTimeMs,
          playbackRate: authoritative.playbackRate,
          serverTimeMs: authoritative.serverTimeMs,
          sequenceNumber: authoritative.sequenceNumber,
          controlPolicy: room.control_policy,
          isLocked: room.is_locked,
          hostUserId: room.host_user_id
        });
      } else {
        // Ad-hoc room with no DB record (legacy client-created codes):
        // joining by code is the capability, role is always MEMBER.
        socket.cowatchRoom = roomCode;
        socket.join(`cowatch:${roomCode}`);
      }
    } catch (err) {
      logger.warn('Failed to load cowatch room state on join', { error: err.message });
      socket.cowatchRoom = roomCode;
      socket.join(`cowatch:${roomCode}`);
    }

    io.to(`cowatch:${roomCode}`).emit('cowatch:peer-joined', {
      peerId: socket.id,
      userId: socket.userId || socket.id,
      username: socket.username || 'Viewer',
      role: derivedRole,
      timestamp: Date.now()
    });
  });

  socket.on('cowatch:leave', ({ roomCode }) => {
    const code = roomCode || socket.cowatchRoom;
    if (!socket._inCowatchRoom(code)) return;
    socket.cowatchRoom = null;
    socket.leave(`cowatch:${code}`);
    io.to(`cowatch:${code}`).emit('cowatch:peer-left', {
      peerId: socket.id,
      userId: socket.userId || socket.id,
      timestamp: Date.now()
    });
  });

  socket.on('cowatch:sync-check', ({ roomCode, clientSendTime }) => {
    const code = roomCode || socket.cowatchRoom;
    if (!socket._inCowatchRoom(code)) return;
    socket.emit('cowatch:sync-ack', {
      roomCode: code,
      clientSendTime,
      serverTimeMs: Date.now()
    });
  });

  // Shared play/pause/seek handling: validate before touching the anchor
  // or broadcasting; host-only and validation failures never broadcast.
  // Ad-hoc rooms with no DB record (404) still relay, as before.
  async function handleCowatchControl(action, { roomCode, position, sequenceNumber } = {}) {
    const code = roomCode || socket.cowatchRoom;
    if (!socket._inCowatchRoom(code) || !code) return;
    const validation = validateExtensionSyncPayload({ action, positionSeconds: position, sequenceNumber });
    if (!validation.valid) {
      return socket.emit('cowatch:error', { code: validation.error, message: validation.message });
    }
    const { positionSeconds } = validation.value;
    let storedSequence = validation.value.sequenceNumber;
    try {
      const updated = await cowatchRoomService.updatePlaybackState({
        roomCode: code,
        userId: socket.userId,
        playbackState: action === 'PLAY' ? 'PLAYING' : action === 'PAUSE' ? 'PAUSED' : undefined,
        position: positionSeconds,
        sequenceNumber: validation.value.sequenceNumber === null ? undefined : validation.value.sequenceNumber
      });
      if (updated && updated.sequence_number !== undefined) {
        storedSequence = parseInt(updated.sequence_number, 10);
      }
    } catch (e) {
      if (e && e.statusCode === 403) {
        return socket.emit('cowatch:error', { code: 'HOST_ONLY', message: 'Only the room host can control playback' });
      }
      if (e && e.statusCode === 400) {
        return socket.emit('cowatch:error', { code: 'INVALID_PAYLOAD', message: e.message });
      }
      // 404 = ad-hoc room without a DB record: relay only, nothing stored.
    }
    io.to(`cowatch:${code}`).emit('cowatch:playback-update', {
      action,
      playbackState: action === 'PLAY' ? 'PLAYING' : action === 'PAUSE' ? 'PAUSED' : undefined,
      position: positionSeconds,
      serverTimeMs: Date.now(),
      sequenceNumber: storedSequence === null || storedSequence === undefined ? Date.now() : storedSequence,
      triggeredBy: socket.username || 'Host'
    });
  }

  socket.on('cowatch:play', (payload) => handleCowatchControl('PLAY', payload || {}));
  socket.on('cowatch:pause', (payload) => handleCowatchControl('PAUSE', payload || {}));
  socket.on('cowatch:seek', (payload) => handleCowatchControl('SEEK', payload || {}));

  socket.on('cowatch:rate-change', async ({ roomCode, playbackRate } = {}) => {
    const code = roomCode || socket.cowatchRoom;
    if (!socket._inCowatchRoom(code) || !code) return;
    const rate = Number(playbackRate);
    if (!Number.isFinite(rate) || rate < 0.25 || rate > 4) {
      return socket.emit('cowatch:error', { code: 'INVALID_PLAYBACK_RATE', message: 'playbackRate must be between 0.25 and 4' });
    }
    try {
      // Persist the new rate against the current authoritative position,
      // otherwise late-joiner extrapolation uses the stale rate.
      const room = await cowatchRoomService.getWatchRoomByCode(code);
      if (room) {
        const authoritative = computeAuthoritativeState(room);
        await cowatchRoomService.updatePlaybackState({
          roomCode: code,
          userId: socket.userId,
          position: authoritative.positionSeconds,
          playbackRate: rate
        });
      }
    } catch (e) {
      if (e && e.statusCode === 403) {
        return socket.emit('cowatch:error', { code: 'HOST_ONLY', message: 'Only the room host can control playback' });
      }
    }
    io.to(`cowatch:${code}`).emit('cowatch:playback-update', {
      action: 'RATE_CHANGE',
      playbackRate: rate,
      serverTimeMs: Date.now(),
      triggeredBy: socket.username || 'Host'
    });
  });

  socket.on('cowatch:change-movie', ({ roomCode, movie } = {}) => {
    const code = roomCode || socket.cowatchRoom;
    if (!socket._inCowatchRoom(code) || !code || !movie) return;
    // Rights gating: only whitelisted metadata is relayed, and a playable
    // source only when the title is rights-cleared.
    const sanitized = sanitizeRoomMovie(movie);
    if (!sanitized) {
      return socket.emit('cowatch:error', { code: 'INVALID_MOVIE', message: 'Movie title is required' });
    }
    io.to("cowatch:" + code).emit('cowatch:movie-changed', {
      movie: sanitized,
      triggeredBy: socket.username || 'Host',
      timestamp: Date.now()
    });
  });

  socket.on('cowatch:chat', ({ roomCode, text }) => {
    const code = roomCode || socket.cowatchRoom;
    if (!socket._inCowatchRoom(code) || !code || !text || !text.trim()) return;
    socket.to(`cowatch:${code}`).emit('cowatch:chat-message', {
      id: Math.random().toString(36).substring(2, 9),
      senderId: socket.userId || socket.id,
      senderName: socket.username || 'Friend',
      text: text.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
  });

  socket.on('cowatch:reaction', ({ roomCode, emoji }) => {
    const code = roomCode || socket.cowatchRoom;
    if (!socket._inCowatchRoom(code) || !code || !emoji) return;
    io.to(`cowatch:${code}`).emit('cowatch:floating-reaction', {
      id: Math.random().toString(36).substring(2, 9),
      senderId: socket.userId || socket.id,
      senderName: socket.username || 'Friend',
      emoji,
      timestamp: Date.now()
    });
  });

  socket.on('cowatch:screen-share-state', ({ roomCode, isSharing }) => {
    const code = roomCode || socket.cowatchRoom;
    if (!socket._inCowatchRoom(code) || !code) return;
    socket.to(`cowatch:${code}`).emit('cowatch:screen-share-change', {
      isSharing,
      sharerId: socket.userId || socket.id,
      sharerName: socket.username || 'Friend'
    });
  });

  // CoGether Challenge Mode Synchronization & Session Lifecycle
  socket.on('challenge-ready', async ({ ready, gameId = '2048' }) => {
    if (!socket.roomId) return;
    try {
      let session = await gameSessionManager.getSessionByRoom(socket.roomId);
      if (!session && ready) {
        session = await gameSessionManager.createSession({
          roomId: socket.roomId,
          gameId,
          hostUserId: socket.userId || socket.id,
          participants: [{ id: socket.userId || socket.id, username: socket.username }]
        });
      }
      if (session) {
        session = await gameSessionManager.setParticipantReady(session.sessionId, socket.userId || socket.id, ready);
        io.to(socket.roomId).emit('challenge-session-sync', session);
      }
    } catch (err) {
      logger.warn('Error in challenge-ready session update', { error: err.message });
    }

    socket.to(socket.roomId).emit('challenge-peer-ready', {
      peerId: socket.id,
      userId: socket.userId || socket.id,
      username: socket.username,
      ready
    });
  });

  socket.on('challenge-start', async ({ countdownSeconds = 3, gameId = '2048' }) => {
    if (!socket.roomId) return;
    try {
      let session = await gameSessionManager.getSessionByRoom(socket.roomId);
      if (!session) {
        session = await gameSessionManager.createSession({
          roomId: socket.roomId,
          gameId,
          hostUserId: socket.userId || socket.id,
          participants: [{ id: socket.userId || socket.id, username: socket.username }]
        });
      }
      if (session && (session.state === SessionState.WAITING || session.state === SessionState.READY)) {
        session = await gameSessionManager.transitionState(session.sessionId, SessionState.STARTING);
        io.to(socket.roomId).emit('challenge-session-sync', session);

        setTimeout(async () => {
          try {
            const current = await gameSessionManager.getSession(session.sessionId);
            if (current && current.state === SessionState.STARTING) {
              const running = await gameSessionManager.transitionState(current.sessionId, SessionState.RUNNING);
              io.to(socket.roomId).emit('challenge-session-sync', running);
            }
          } catch (e) {}
        }, countdownSeconds * 1000);
      }
    } catch (err) {
      logger.warn('Error in challenge-start transition', { error: err.message });
    }

    io.to(socket.roomId).emit('challenge-countdown-start', {
      countdownSeconds,
      timestamp: Date.now()
    });
  });

  socket.on('challenge-score', async ({ score, finalResult = false, metadata = {} }) => {
    if (!socket.roomId) return;
    try {
      const session = await gameSessionManager.getSessionByRoom(socket.roomId);
      if (session && (session.state === SessionState.RUNNING || session.state === SessionState.STARTING)) {
        const updated = await gameSessionManager.recordScore(
          session.sessionId,
          socket.userId || socket.id,
          score,
          finalResult,
          metadata
        );
        io.to(socket.roomId).emit('challenge-session-sync', updated);

        socket.to(socket.roomId).emit('challenge-peer-score', {
          peerId: socket.id,
          userId: socket.userId || socket.id,
          username: socket.username,
          score: updated.scores[socket.userId || socket.id] ?? score,
          finalResult
        });
      }
    } catch (err) {
      logger.warn('Error in challenge-score rejected invalid submission', { error: err.message });
    }
  });

  socket.on('challenge-board-sync', (payload) => {
    if (!socket.roomId || !payload || typeof payload !== 'object') return;
    const { board, score, gameId, state } = payload;
    socket.to(socket.roomId).emit('challenge-peer-board-sync', {
      board, score, gameId, state,
      peerId: socket.id,
      userId: socket.userId || socket.id,
      username: socket.username
    });
  });

  // Theater presence: seat + profile avatar, relayed only inside the room.
  // 10 people limit: the 11th person is told the theater is full and
  // their character is not relayed (they can still watch in Normal).
  socket.on('theater-presence', (payload) => {
    if (!socket.roomId || !payload || typeof payload !== 'object') return;
    if (payload.leaving === true) { // left Theater (e.g. Normal mode): free the slot
      theaterLeave(socket);
      socket.theaterSeat = -1;
      socket.to(socket.roomId).emit('theater-presence', { senderId: socket.id, seatIndex: -1 });
      return;
    }
    let members = theaterMembers.get(socket.roomId);
    if (!members) { members = new Set(); theaterMembers.set(socket.roomId, members); }
    if (!members.has(socket.id)) {
      if (members.size >= THEATER_MAX_PEOPLE) {
        socket.emit('theater-full', { limit: THEATER_MAX_PEOPLE, count: members.size });
        return;
      }
      members.add(socket.id);
      socket.emit('theater-admitted', { limit: THEATER_MAX_PEOPLE, count: members.size });
    }
    const seatIndex = Number.isInteger(payload.seatIndex) ? Math.max(-1, Math.min(200, payload.seatIndex)) : -1;
    const cfg = payload.avatarConfig && typeof payload.avatarConfig === 'object' ? payload.avatarConfig : null;
    const cleanCfg = cfg ? Object.fromEntries(Object.entries(cfg)
      .filter(([k, v]) => /^[a-zA-Z]{3,24}$/.test(k) && (typeof v === 'string' ? v.length <= 48 : v === null))
      .slice(0, 12)) : null;
    if (cleanCfg && Array.isArray(cfg.wearable)) {
      cleanCfg.wearable = cfg.wearable.filter((w) => ['glasses', 'hoodie', 'cap'].includes(w)).slice(0, 3);
    }
    const avatarUrl = typeof payload.avatarUrl === 'string' && payload.avatarUrl.length <= 512
      && (/^\/[A-Za-z0-9/_\-.~%]+$/.test(payload.avatarUrl) || /^https:\/\//.test(payload.avatarUrl))
      ? payload.avatarUrl : null;
    socket.theaterSeat = seatIndex;
    const rawPos = payload.pos && typeof payload.pos === 'object' ? payload.pos : null;
    const pos = rawPos && Number.isFinite(rawPos.x) && Number.isFinite(rawPos.z)
      ? { x: Math.max(-13, Math.min(13, rawPos.x)), z: Math.max(-11, Math.min(27, rawPos.z)),
          yaw: Number.isFinite(rawPos.yaw) ? Math.max(-7, Math.min(7, rawPos.yaw)) : 0 }
      : null;
    const state = ['walk', 'sitting', 'preview', 'seated'].includes(payload.state) ? payload.state : 'walk';
    socket.to(socket.roomId).emit('theater-presence', {
      senderId: socket.id, seatIndex, count: members.size, limit: THEATER_MAX_PEOPLE,
      name: String(socket.username || payload.name || 'Friend').slice(0, 40),
      avatarConfig: cleanCfg,
      avatarUrl,
      cameraOn: payload.cameraOn === true,
      pos, state,
      ...(Array.isArray(payload.groupSeats)
        ? { groupSeats: payload.groupSeats.filter((i) => Number.isInteger(i) && i >= 0 && i < 200).slice(0, THEATER_MAX_PEOPLE) }
        : {}),
    });
  });
  socket.on('theater-presence-request', () => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('theater-presence-request', { senderId: socket.id });
  });

  socket.on('camera-studio-positions', (payload) => {
    if (!socket.roomId || !payload || typeof payload !== 'object') return;
    socket.to(socket.roomId).emit('camera-studio-positions', { ...payload, username: socket.username });
  });

  socket.on('challenge-player-eliminated', async ({ score }) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('challenge-peer-eliminated', {
      peerId: socket.id,
      userId: socket.userId || socket.id,
      username: socket.username,
      score
    });
  });

  socket.on('challenge-player-won', async ({ score }) => {
    if (!socket.roomId) return;
    try {
      const session = await gameSessionManager.getSessionByRoom(socket.roomId);
      if (session && session.state !== SessionState.FINISHED && session.state !== SessionState.CLOSED) {
        await gameSessionManager.recordScore(session.sessionId, socket.userId || socket.id, score, true);
        const finished = await gameSessionManager.getSession(session.sessionId);
        io.to(socket.roomId).emit('challenge-session-sync', finished);
      }
    } catch (err) {
      logger.warn('Error in challenge-player-won', { error: err.message });
    }

    socket.to(socket.roomId).emit('challenge-peer-won', {
      peerId: socket.id,
      userId: socket.userId || socket.id,
      username: socket.username,
      score
    });
  });

  // ── CoShop Real-Time Shared Shopping Room Events ──
  socket.on('coshop-share-product', ({ product }) => {
    if (!socket.roomId || !product) return;
    socket.to(socket.roomId).emit('coshop-product-shared', {
      product,
      senderName: socket.username || 'Friend',
      senderId: socket.id,
      timestamp: Date.now()
    });
  });

  socket.on('coshop-reaction', ({ productId, emoji }) => {
    if (!socket.roomId) return;
    io.to(socket.roomId).emit('coshop-reaction-received', {
      id: Math.random().toString(36).substr(2, 9),
      productId,
      emoji,
      senderName: socket.username || 'Friend',
      senderId: socket.id,
      timestamp: Date.now()
    });
  });

  socket.on('coshop-wishlist-sync', ({ wishlist }) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('coshop-wishlist-updated', {
      wishlist,
      senderName: socket.username || 'Friend'
    });
  });

  socket.on('coshop-cart-sync', ({ cart }) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('coshop-cart-updated', {
      cart,
      senderName: socket.username || 'Friend'
    });
  });

  socket.on('coshop-budget-sync', ({ budget }) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('coshop-budget-updated', {
      budget,
      senderName: socket.username || 'Friend'
    });
  });

  socket.on('disconnect', () => {
    theaterLeave(socket);
    if (socket.roomId) socket.to(socket.roomId).emit('theater-presence-leave', { senderId: socket.id });
    metrics.incrementCounter('cogether_socket_disconnect_total', 1);

    if (socket.userId && onlineUsers.has(socket.userId)) {
      const userSockets = onlineUsers.get(socket.userId);
      userSockets.delete(socket.id);
      if (userSockets.size === 0) {
        onlineUsers.delete(socket.userId);
        io.emit('social:user_presence', {
          userId: socket.userId,
          online: false,
          timestamp: Date.now()
        });
      }
    }
    if (socket.roomId) {
      metrics.incrementCounter('cogether_room_leave_total', 1, { roomId: socket.roomId });
    }

    if (socket.roomId && rooms.has(socket.roomId)) {
      const room = rooms.get(socket.roomId);
      room.members.delete(socket.id);
      redis.removeRoomMember(socket.roomId, socket.id).catch(() => {});
      socket.to(socket.roomId).emit('user-left', socket.id);
      if (room.members.size === 0) rooms.delete(socket.roomId);
    }
  });
});

const PORT = process.env.PORT || 3001;
// Always return structured JSON on unmatched API routes instead of Express HTML 404
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'NOT_FOUND',
    message: `API endpoint ${req.method} ${req.originalUrl} does not exist.`
  });
});

// Global error-handling middleware (always returns JSON, never stack traces in prod)
app.use((err, req, res, _next) => {
  logger.error('Unhandled backend exception', { error: err?.message, path: req.originalUrl });
  const isProd = process.env.NODE_ENV === 'production';
  res.status(err?.status || 500).json({
    success: false,
    error: 'INTERNAL_SERVER_ERROR',
    message: isProd ? 'An unexpected server error occurred.' : (err?.message || 'Internal Server Error')
  });
});

// Apply pending migrations BEFORE accepting traffic. Previously the server
// listened first and migrated in the background, so requests could hit a
// half-migrated schema. In production/staging a migration failure is fatal;
// in development/test we log and continue (simulation fallback may apply).
(async () => {
  if (process.env.AUTO_MIGRATE !== 'false' && !db.isSimulated) {
    try {
      const { runMigrations } = require('../packages/database/migrator');
      await runMigrations();
    } catch (err) {
      const env = (process.env.NODE_ENV || 'development').toLowerCase();
      if (env === 'production' || env === 'staging') {
        logger.error('FATAL: database migration failed; refusing to start', { error: err?.message });
        process.exit(1);
      }
      logger.warn('Auto-migration on boot failed (continuing in dev/test)', { error: err?.message });
    }
  }
  // CoStudy catalog seed (9 courses / 26 lessons, idempotent upserts)
  // after migrations; no-op without a real DB, failure is non-fatal.
  await seedCostudyCatalogOnBoot(db).catch(() => {});
  server.listen(PORT, () => {
    logger.info(`CoGether Platform listening on port ${PORT}`, { env: process.env.NODE_ENV || 'development' });
    console.log(`⚡ WebRTC Signaling & Games Server listening on http://localhost:${PORT}`);
  });
})();
