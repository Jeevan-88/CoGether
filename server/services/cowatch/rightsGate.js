/**
 * CoWatch discovery/catalog rights gating (pure, unit-testable).
 *
 * Rule: a playable source (stream URL, YouTube id, provider content id)
 * is only exposed when the title is rights-cleared:
 *   1. 40-title movie catalog entry with playableStatus
 *      'verified_playable' (public domain, Archive.org MP4), or
 *   2. a YouTube id on the explicit VERIFIED_YOUTUBE_EMBEDS allowlist
 *      below (open-license or official-channel embed, basis recorded), or
 *   3. a DB content row whose license_status is a verified status AND
 *      embed_allowed is not false AND playback is not external-only.
 *
 * Everything else — licensed catalog titles (Akira, Attack on Titan, …),
 * unverified YouTube uploads of full movies, live YouTube API search
 * results whose rights were never checked — is returned as metadata
 * only: gated: true, playableInRoom: false, free: false, and every
 * field that could reveal the playable source is stripped, including
 * ids embedded in poster URLs (i.ytimg.com/vi/<id>/…) and item ids
 * of the form yt-<id>.
 *
 * A licensed catalog title match overrides every other signal: a stray
 * YouTube upload of a licensed title never becomes playable.
 */

const crypto = require('node:crypto');

let movieCatalog = [];
try {
  movieCatalog = require('../../data/movieCatalog.json');
} catch (_e) {
  movieCatalog = [];
}

/**
 * YouTube embeds cleared for in-room playback, with the basis for each.
 * Default is DENY: any id not listed here is gated until a human
 * verifies the uploader is the rights holder / official distributor
 * (or the work is open-license) and adds it with its basis.
 */
const VERIFIED_YOUTUBE_EMBEDS = {
  // Blender Studio open movies (CC-BY), uploaded by Blender Studio/Foundation.
  R6MlUcmOul8: 'OPEN_LICENSE_CC_BY',
  WhWc3b3KhnY: 'OPEN_LICENSE_CC_BY',
  UXqq0ZvbOnk: 'OPEN_LICENSE_CC_BY',
  // Official licensed anime distributor channels (Ani-One Asia / India).
  kSfgo_VS4U4: 'OFFICIAL_CHANNEL_EMBED',
  'c-DZ_QlEjMs': 'OFFICIAL_CHANNEL_EMBED',
  'WzXvV-XkbfY': 'OFFICIAL_CHANNEL_EMBED',
  // Official distributor channel (Aditya Movies, Telugu cinema).
  'wBGpeINkeI8': 'OFFICIAL_CHANNEL_EMBED',
  // Rights-holder channels uploading their own content.
  'c3CCCvgg0sk': 'OFFICIAL_CHANNEL_EMBED', // DUST original sci-fi
  '4xDzrJKXOOY': 'OFFICIAL_CHANNEL_EMBED', // Lofi Girl
  lTRiuFIWV54: 'OFFICIAL_CHANNEL_EMBED', // Lofi Girl
  '8mAITcNt710': 'OFFICIAL_CHANNEL_EMBED', // freeCodeCamp.org
  WbM7GP7QoEM: 'OFFICIAL_CHANNEL_EMBED', // Veritasium
  '4A4bQSm5BFY': 'OFFICIAL_CHANNEL_EMBED' // Red Bull
};

const VERIFIED_LICENSE_STATUSES = new Set([
  'LICENSE_VERIFIED',
  'PUBLIC_DOMAIN_VERIFIED',
  'OPEN_LICENSE_VERIFIED',
  'PROVIDER_AUTHORIZED'
]);

const YOUTUBE_ID_RE = /^[\w-]{11}$/;
const ARCHIVE_MP4_RE = /^https:\/\/archive\.org\/download\/[^/]+\/.+\.mp4(?:\?.*)?$/i;

function normalizeTitle(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip diacritics
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function findCatalogEntry(title, catalog = movieCatalog) {
  const a = normalizeTitle(title);
  if (!a) return null;
  let best = null;
  for (const entry of catalog || []) {
    const b = normalizeTitle(entry.title);
    if (b && (a === b || a.startsWith(`${b} `))) {
      if (!best || b.length > normalizeTitle(best.title).length) best = entry;
    }
  }
  return best;
}

function extractYouTubeId(urlOrId) {
  const raw = String(urlOrId || '').trim();
  if (YOUTUBE_ID_RE.test(raw)) return raw;
  const m = raw.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?[^#]*v=|embed\/|shorts\/|live\/))([\w-]{11})/);
  return m ? m[1] : null;
}

function isVerifiedYouTubeId(ytId) {
  return Boolean(ytId && Object.prototype.hasOwnProperty.call(VERIFIED_YOUTUBE_EMBEDS, ytId));
}

/** Deterministic opaque id so gated items keep a stable key without leaking the source id. */
function opaqueId(prefix, secret) {
  const hash = crypto.createHash('sha256').update(String(secret)).digest('hex').slice(0, 12);
  return `${prefix}-${hash}`;
}

const SOURCE_FIELDS = [
  'ytId', 'trailerYtId', 'trailerUrl', 'streamUrl', 'videoStreamUrl',
  'providerContentId', 'mediaUrl', 'mediaFileName'
];

function stripLeakingArtwork(item, ytId) {
  const out = { ...item };
  for (const field of ['poster', 'backdrop', 'thumbnail', 'posterUrl']) {
    const value = out[field];
    if (typeof value === 'string' && ytId && value.includes(ytId)) out[field] = null;
  }
  return out;
}

/**
 * Defense in depth for gated rows: null every source-bearing field and
 * scrub the withheld YouTube id out of any remaining string (descriptions
 * or attribution copied from an upstream API can embed it). A gated
 * payload must contain zero trace of the playable source.
 */
function stripGatedSources(item, ytId) {
  const out = stripLeakingArtwork(item, ytId);
  for (const field of SOURCE_FIELDS) {
    if (field in out) out[field] = null;
  }
  if (ytId) {
    for (const [key, value] of Object.entries(out)) {
      if (typeof value === 'string' && value.includes(ytId)) {
        out[key] = ['poster', 'backdrop', 'thumbnail', 'posterUrl', 'externalUrl', 'sourcePageUrl'].includes(key)
          ? null
          : value.split(ytId).join('[withheld]');
      }
    }
  }
  // Never claim a verified/official embed for a gated title.
  if (typeof out.attribution === 'string' && /verified|official.*embed/i.test(out.attribution)) {
    out.attribution = 'Rights not verified — playable source withheld';
  }
  return out;
}

/**
 * Gate one discovery item (shape produced by discoveryService).
 * Returns a new object; never mutates the input.
 */
function gateDiscoveryItem(item, catalog = movieCatalog) {
  if (!item || typeof item !== 'object') return item;
  const entry = findCatalogEntry(item.title, catalog);
  const ytId = extractYouTubeId(item.ytId) || extractYouTubeId(item.streamUrl) || extractYouTubeId(item.externalUrl);

  // Licensed catalog title: metadata only, whatever source was attached.
  if (entry && entry.playableStatus !== 'verified_playable') {
    const gated = stripGatedSources(item, ytId);
    return {
      ...gated,
      id: ytId ? opaqueId('gated', ytId) : gated.id,
      ytId: null,
      trailerYtId: null,
      trailerUrl: null,
      streamUrl: null,
      externalUrl: null,
      free: false,
      gated: true,
      playableInRoom: false,
      rightsStatus: 'LICENSED',
      gateReason: 'Licensed title — no free in-room source yet'
    };
  }

  // Verified public-domain catalog title: canonical catalog URL wins,
  // except server-generated archive rows (providerKey 'archive'), whose
  // streamUrl is the R2/Archive delivery URL derived from this entry.
  if (entry && entry.mediaUrl) {
    return {
      ...item,
      ytId: null,
      streamUrl: item.providerKey === 'archive' && item.streamUrl ? item.streamUrl : entry.mediaUrl,
      externalUrl: entry.sourcePageUrl || item.externalUrl || null,
      free: true,
      gated: false,
      playableInRoom: true,
      rightsStatus: 'PUBLIC_DOMAIN_VERIFIED'
    };
  }

  // Archive.org public-domain MP4 (discovery archive rows).
  if (item.streamUrl && ARCHIVE_MP4_RE.test(item.streamUrl)) {
    return { ...item, free: true, gated: false, playableInRoom: true, rightsStatus: 'PUBLIC_DOMAIN_VERIFIED' };
  }

  // YouTube: only allowlisted official/open-license embeds play in-room.
  if (ytId) {
    if (isVerifiedYouTubeId(ytId)) {
      return {
        ...item,
        ytId,
        streamUrl: `https://www.youtube.com/watch?v=${ytId}`,
        externalUrl: `https://www.youtube.com/watch?v=${ytId}`,
        free: true,
        gated: false,
        playableInRoom: true,
        rightsStatus: VERIFIED_YOUTUBE_EMBEDS[ytId]
      };
    }
    const gated = stripGatedSources(item, ytId);
    return {
      ...gated,
      id: opaqueId('gated', ytId),
      ytId: null,
      streamUrl: null,
      externalUrl: null,
      free: false,
      gated: true,
      playableInRoom: false,
      rightsStatus: 'RIGHTS_UNVERIFIED',
      gateReason: 'Rights not verified — playable source withheld'
    };
  }

  if (item.gated === true || item.rightsStatus === 'RIGHTS_UNVERIFIED') {
    const gated = stripGatedSources(item, ytId);
    return {
      ...gated,
      id: ytId ? opaqueId('gated', ytId) : gated.id,
      ytId: null,
      trailerYtId: null,
      trailerUrl: null,
      streamUrl: null,
      externalUrl: null,
      free: false,
      gated: true,
      playableInRoom: false,
      rightsStatus: item.rightsStatus || 'RIGHTS_UNVERIFIED',
      gateReason: item.gateReason || 'Rights not verified — playable source withheld'
    };
  }

  // External-provider metadata (TVmaze/AniList rows): no in-room source.
  // The provider page/search URL is metadata, not a playable source.
  return {
    ...stripGatedSources(item, ytId),
    streamUrl: null,
    free: false,
    gated: true,
    playableInRoom: false,
    rightsStatus: 'LICENSED_EXTERNAL',
    gateReason: 'Watch on provider with your own subscription'
  };
}

/** Gate one 40-title movie catalog entry (server/data/movieCatalog.json). */
function gateMovieCatalogEntry(movie) {
  if (!movie || typeof movie !== 'object') return movie;
  if (movie.playableStatus === 'verified_playable' && movie.mediaUrl) {
    return { ...movie, gated: false, playableInRoom: true, rightsStatus: 'PUBLIC_DOMAIN_VERIFIED' };
  }
  const ytId = extractYouTubeId(movie.sourcePageUrl) || extractYouTubeId(movie.mediaUrl);
  const gated = stripGatedSources(movie, ytId);
  return {
    ...gated,
    mediaUrl: null,
    mediaFileName: null,
    mediaVerified: false,
    // A watch URL to an unverified upload is a playable source; a channel
    // or rights-holder page is metadata and may stay.
    sourcePageUrl: ytId && !isVerifiedYouTubeId(ytId) ? null : gated.sourcePageUrl,
    sourceItemIdentifier:
      gated.sourceItemIdentifier && YOUTUBE_ID_RE.test(gated.sourceItemIdentifier)
        ? null
        : gated.sourceItemIdentifier,
    gated: true,
    playableInRoom: false,
    rightsStatus: 'REQUIRES_LICENSED_SOURCE',
    gateReason: 'Licensed title — no free in-room source yet'
  };
}

function isClearedContent({ title, licenseStatus, embedAllowed, playbackMode, hasSource }, catalog = movieCatalog) {
  const entry = findCatalogEntry(title, catalog);
  if (entry && entry.playableStatus !== 'verified_playable') return false;
  if (!VERIFIED_LICENSE_STATUSES.has(String(licenseStatus || '').toUpperCase())) return false;
  if (embedAllowed === false) return false;
  if (String(playbackMode || '').toUpperCase() === 'EXTERNAL_PROVIDER') return false;
  return Boolean(hasSource);
}

/** Gate a camelCase content record (contentRepository.mapContentRow output). */
function gateContentRecord(content, catalog = movieCatalog) {
  if (!content || typeof content !== 'object') return content;
  const cleared = isClearedContent({
    title: content.title,
    licenseStatus: content.licenseStatus,
    embedAllowed: content.embedAllowed,
    playbackMode: content.playbackMode,
    hasSource: content.videoStreamUrl || content.providerContentId
  }, catalog);
  if (cleared) {
    return { ...content, gated: false, playableInRoom: true, rightsStatus: content.licenseStatus };
  }
  const ytId = extractYouTubeId(content.externalUrl) || extractYouTubeId(content.videoStreamUrl)
    || extractYouTubeId(content.trailerUrl);
  return {
    ...stripGatedSources(content, ytId),
    videoStreamUrl: null,
    providerContentId: null,
    externalUrl: ytId && !isVerifiedYouTubeId(ytId) ? null : content.externalUrl,
    gated: true,
    playableInRoom: false,
    rightsStatus: content.licenseStatus || 'RIGHTS_UNVERIFIED',
    gateReason: 'No rights-cleared in-room source'
  };
}

/**
 * Gate snake_case DB fields on a room/favorite row in place on a copy:
 * video_stream_url / external_url are only kept for cleared content.
 * Rows without license fields (license_status undefined) are treated as
 * unverified and stripped — fail closed.
 */
function gateSnakeCaseSourceFields(row, catalog = movieCatalog) {
  if (!row || typeof row !== 'object') return row;
  const cleared = isClearedContent({
    title: row.content_title || row.title,
    licenseStatus: row.license_status ?? row.content_license_status,
    embedAllowed: row.embed_allowed ?? row.content_embed_allowed,
    playbackMode: row.content_playback_mode || row.playback_mode,
    hasSource: row.video_stream_url || row.provider_content_id
  }, catalog);
  if (cleared) return { ...row, gated: false, playableInRoom: true };
  const ytId = extractYouTubeId(row.external_url) || extractYouTubeId(row.video_stream_url);
  return {
    ...stripGatedSources(row, ytId),
    video_stream_url: null,
    provider_content_id: null,
    external_url: ytId && !isVerifiedYouTubeId(ytId) ? null : row.external_url,
    gated: true,
    playableInRoom: false
  };
}

const ROOM_MOVIE_FIELDS = [
  'id', 'title', 't', 'year', 'runtime', 'genre', 'language', 'category',
  'poster', 'backdrop', 'description', 'desc', 'sourceType', 'providerKey', 'providerName'
];

/**
 * Sanitize a client-supplied movie object before broadcasting it to a
 * watch room (cowatch:change-movie). Whitelisted metadata fields only;
 * a playable source is attached only when rights-cleared.
 */
function sanitizeRoomMovie(movie, catalog = movieCatalog) {
  if (!movie || typeof movie !== 'object' || Array.isArray(movie)) return null;
  const title = String(movie.title || movie.t || '').slice(0, 200);
  if (!title) return null;
  const meta = { title };
  for (const field of ROOM_MOVIE_FIELDS) {
    const value = movie[field];
    if (typeof value === 'string') meta[field] = value.slice(0, 500);
    else if (typeof value === 'number' && Number.isFinite(value)) meta[field] = value;
  }
  meta.title = title;

  const entry = findCatalogEntry(title, catalog);
  if (entry && entry.playableStatus === 'verified_playable' && entry.mediaUrl) {
    return { ...meta, streamUrl: entry.mediaUrl, ytId: null, gated: false, playableInRoom: true, rightsStatus: 'PUBLIC_DOMAIN_VERIFIED' };
  }
  const ytId = extractYouTubeId(movie.ytId) || extractYouTubeId(movie.streamUrl) || extractYouTubeId(movie.stream);
  if (!entry && ytId && isVerifiedYouTubeId(ytId)) {
    return {
      ...meta,
      streamUrl: `https://www.youtube.com/watch?v=${ytId}`,
      ytId,
      gated: false,
      playableInRoom: true,
      rightsStatus: VERIFIED_YOUTUBE_EMBEDS[ytId]
    };
  }
  const stream = movie.streamUrl || movie.stream;
  if (!entry && stream && ARCHIVE_MP4_RE.test(stream)) {
    return { ...meta, streamUrl: stream, ytId: null, gated: false, playableInRoom: true, rightsStatus: 'PUBLIC_DOMAIN_VERIFIED' };
  }
  const gated = stripGatedSources(meta, ytId);
  return {
    ...gated,
    streamUrl: null,
    ytId: null,
    gated: true,
    playableInRoom: false,
    rightsStatus: entry ? 'LICENSED' : 'RIGHTS_UNVERIFIED'
  };
}

module.exports = {
  VERIFIED_YOUTUBE_EMBEDS,
  VERIFIED_LICENSE_STATUSES,
  normalizeTitle,
  findCatalogEntry,
  extractYouTubeId,
  isVerifiedYouTubeId,
  gateDiscoveryItem,
  gateMovieCatalogEntry,
  gateContentRecord,
  gateSnakeCaseSourceFields,
  sanitizeRoomMovie
};
