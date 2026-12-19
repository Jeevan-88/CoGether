// CoWatch playback-rights + search helpers (pure, unit-testable).
//
// Canonical rights ledger (must agree with
// server/services/cowatch/rightsGate.js):
//   * movieCatalog.js: 20 `verified_playable` public-domain titles with
//     Archive.org MP4s and 20 `requires_licensed_direct_source` titles
//     with NO licensed in-room source.
//   * VERIFIED_YOUTUBE_EMBEDS below: the only YouTube ids that may be
//     embedded in the client bundle or played in-room (open-license or
//     official-channel embeds, basis recorded server-side).
// Default is DENY: any other YouTube id — a stray upload of a licensed
// title, an unverified full-movie upload, an unverified trailer id, or
// a live discovery result — is gated metadata only. It must never make
// a title "free" or launchable in a room, and a verified title must
// always play its canonical catalog URL (never a silently
// substituted/wrong video).
import { MOVIE_CATALOG } from './movieCatalog.js';

export function normalizeTitle(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip diacritics (Shogun with macron -> shogun)
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ') // drop "(Full Hindi Movie)" style suffixes
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function titleMatches(itemTitle, catalogTitle) {
  const a = normalizeTitle(itemTitle);
  const b = normalizeTitle(catalogTitle);
  if (!a || !b) return false;
  // Exact, or catalog title followed by extra words ("Akira Anime Feature").
  return a === b || a.startsWith(`${b} `);
}

export function findCatalogEntry(title, catalog = MOVIE_CATALOG) {
  // Prefer the longest matching catalog title so e.g. "Attack on Titan
  // Part 2 ..." cannot be claimed by a shorter prefix entry.
  let best = null;
  for (const entry of catalog || []) {
    if (titleMatches(title, entry.title)) {
      if (!best || normalizeTitle(entry.title).length > normalizeTitle(best.title).length) {
        best = entry;
      }
    }
  }
  return best;
}

const YOUTUBE_ID_RE = /^[\w-]{11}$/;
export function extractYouTubeId(urlOrId) {
  const raw = String(urlOrId || '').trim();
  if (YOUTUBE_ID_RE.test(raw)) return raw;
  const m = raw.match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

const ARCHIVE_MP4_RE = /^https:\/\/archive\.org\/download\/[^/]+\/.+\.mp4(?:\?.*)?$/i;

/**
 * YouTube embeds cleared for in-room playback. Mirror of
 * VERIFIED_YOUTUBE_EMBEDS in server/services/cowatch/rightsGate.js —
 * keep the two in sync (test/cowatch_rights_ledger.test.js enforces it).
 * Adding an id requires verifying the uploader is the rights holder /
 * official distributor (or the work is open-license) and recording the
 * basis in the server ledger.
 */
export const VERIFIED_YOUTUBE_EMBEDS = Object.freeze({
  R6MlUcmOul8: 'OPEN_LICENSE_CC_BY', // Blender Studio open movie
  WhWc3b3KhnY: 'OPEN_LICENSE_CC_BY', // Blender Studio open movie
  UXqq0ZvbOnk: 'OPEN_LICENSE_CC_BY', // Blender Studio open movie
  kSfgo_VS4U4: 'OFFICIAL_CHANNEL_EMBED', // Ani-One
  'c-DZ_QlEjMs': 'OFFICIAL_CHANNEL_EMBED', // Ani-One
  'WzXvV-XkbfY': 'OFFICIAL_CHANNEL_EMBED', // Ani-One
  wBGpeINkeI8: 'OFFICIAL_CHANNEL_EMBED', // Aditya Movies
  c3CCCvgg0sk: 'OFFICIAL_CHANNEL_EMBED', // DUST
  '4xDzrJKXOOY': 'OFFICIAL_CHANNEL_EMBED', // Lofi Girl
  lTRiuFIWV54: 'OFFICIAL_CHANNEL_EMBED', // Lofi Girl
  '8mAITcNt710': 'OFFICIAL_CHANNEL_EMBED', // freeCodeCamp.org
  WbM7GP7QoEM: 'OFFICIAL_CHANNEL_EMBED', // Veritasium
  '4A4bQSm5BFY': 'OFFICIAL_CHANNEL_EMBED' // Red Bull
});

export function isVerifiedYouTubeId(ytId) {
  return Boolean(ytId && Object.prototype.hasOwnProperty.call(VERIFIED_YOUTUBE_EMBEDS, ytId));
}

/** Verified trailer URL for an item, or null (unverified trailers are gated). */
export function verifiedTrailerUrl(item) {
  const trailerId = extractYouTubeId(item?.trailerYtId) || extractYouTubeId(item?.trailerUrl);
  return isVerifiedYouTubeId(trailerId) ? `https://www.youtube.com/watch?v=${trailerId}` : null;
}

/**
 * Resolve what (if anything) may play in-room for a hub/discovery item.
 * item shape: { t|title, p, free, stream, ytId, trailerYtId, sourceType, videoStreamUrl }
 * Returns { status, playableInRoom, streamUrl, ytId, catalogEntry, label }
 * status: 'verified' | 'licensed' | 'youtube' | 'external' | 'unavailable'
 */
export function resolvePlayback(item, catalog = MOVIE_CATALOG) {
  const title = item?.t || item?.title || '';
  const entry = findCatalogEntry(title, catalog);

  if (entry && entry.playableStatus !== 'verified_playable') {
    // Licensed title with no licensed direct source: never embed a stray
    // upload, never mark free. Trailer/setup flows stay available.
    return {
      status: 'licensed',
      playableInRoom: false,
      streamUrl: null,
      ytId: null,
      catalogEntry: entry,
      label: 'Licensed title — no free in-room source yet'
    };
  }

  if (entry && entry.mediaUrl) {
    return {
      status: 'verified',
      playableInRoom: true,
      streamUrl: entry.mediaUrl, // canonical URL wins over hub-row copies
      ytId: null,
      catalogEntry: entry,
      label: 'Free · Public domain'
    };
  }

  const stream = item?.stream || item?.videoStreamUrl || null;
  if (stream && ARCHIVE_MP4_RE.test(stream)) {
    return {
      status: 'verified',
      playableInRoom: true,
      streamUrl: stream,
      ytId: null,
      catalogEntry: entry,
      label: 'Free · Public domain'
    };
  }

  const ytId = extractYouTubeId(item?.ytId) || extractYouTubeId(stream);
  if (ytId && isVerifiedYouTubeId(ytId)) {
    return {
      status: 'youtube',
      playableInRoom: true,
      streamUrl: `https://www.youtube.com/watch?v=${ytId}`,
      ytId,
      catalogEntry: entry,
      label: 'Free · YouTube (verified embed)'
    };
  }

  if (ytId || (item?.gated && (item.p === 'youtube' || item.sourceType === 'YOUTUBE' || item.rightsStatus === 'RIGHTS_UNVERIFIED'))) {
    // Unverified YouTube source (or a server-gated row): honest
    // unavailable state, never a silent wrong-video fallback.
    return {
      status: 'unavailable',
      playableInRoom: false,
      streamUrl: null,
      ytId: null,
      catalogEntry: entry,
      label: 'Rights not verified — no in-room source yet'
    };
  }

  if (verifiedTrailerUrl(item)) {
    return {
      status: 'external',
      playableInRoom: false,
      streamUrl: null,
      ytId: null,
      catalogEntry: entry,
      label: 'Trailer only — watch on provider'
    };
  }

  return {
    status: item?.p ? 'external' : 'unavailable',
    playableInRoom: false,
    streamUrl: null,
    ytId: null,
    catalogEntry: entry,
    label: 'Watch on provider'
  };
}

/** Case/diacritic-insensitive, partial, multi-token search match. Null-safe. */
export function matchesSearch(item, query, platformName = '') {
  const q = normalizeTitle(query);
  if (!q) return true;
  const haystack = normalizeTitle(
    [
      item?.t || item?.title || '',
      item?.language || '',
      item?.subCategory || '',
      item?.genre || '',
      // Year/runtime line ("1968 · 1h 36m") so "night 1968" types work.
      item?.y || item?.year || '',
      platformName || item?.p || ''
    ].join(' ')
  );
  return q.split(' ').every((token) => haystack.includes(token));
}

/**
 * Tokenised search with relevance ranking: exact title first, then
 * title-prefix, then title-contains, then metadata-only matches.
 * Stable within a rank (original catalog order preserved). An empty
 * query returns the items unchanged; a query with no matches returns
 * [] so the UI can show its empty state.
 */
export function searchItems(items, query, platformNames = {}) {
  const list = items || [];
  const q = normalizeTitle(query);
  if (!q) return [...list];
  const rank = (item) => {
    const title = normalizeTitle(item?.t || item?.title || '');
    if (title === q) return 0;
    if (title.startsWith(`${q} `) || title.startsWith(q)) return 1;
    if (q.split(' ').every((token) => title.includes(token))) return 2;
    return 3;
  };
  return list
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => matchesSearch(item, query, platformNames[item?.p] || ''))
    .sort((a, b) => rank(a.item) - rank(b.item) || a.index - b.index)
    .map(({ item }) => item);
}
