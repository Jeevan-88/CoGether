// CoWatch playback-rights + search helpers (pure, unit-testable).
//
// Canonical rights source is movieCatalog.js: 20 `verified_playable`
// public-domain titles with Archive.org MP4s and 20
// `requires_licensed_direct_source` titles with NO licensed in-room source.
// Hub/discovery rows sometimes carry a stray YouTube id for a licensed
// title; that must never make it "free" or launchable in a room, and a
// verified title must always play its canonical catalog URL (never a
// silently substituted/wrong video).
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
  if (ytId) {
    return {
      status: 'youtube',
      playableInRoom: true,
      streamUrl: `https://www.youtube.com/watch?v=${ytId}`,
      ytId,
      catalogEntry: entry,
      label: 'Free · YouTube'
    };
  }

  if (item?.trailerYtId || item?.trailerUrl) {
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
      platformName || item?.p || ''
    ].join(' ')
  );
  return q.split(' ').every((token) => haystack.includes(token));
}

export function searchItems(items, query, platformNames = {}) {
  return (items || []).filter((item) =>
    matchesSearch(item, query, platformNames[item?.p] || '')
  );
}
