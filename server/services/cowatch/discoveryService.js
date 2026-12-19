/**
 * CoWatch Unified Discovery & Catalog Service
 * Aggregates discovery sources behind one consistent backend API. Every
 * item passes rightsGate.gateDiscoveryItem before it leaves the server:
 * only rights-cleared titles expose a playable source; licensed or
 * rights-unverified titles are metadata-only (gated: true).
 *   1. Verified Free Feature Films (Internet Archive H.264 MP4s + Cloudflare R2 delivery + Blender Open Movies)
 *   2. Commercial-Safe Series Metadata (TVmaze REST API — CC BY-SA 4.0)
 *   3. Anime Artwork & Official Free Channels (AniList GraphQL + Muse Asia / Ani-One / official embeds)
 *   4. YouTube Data API v3 Channels & Live RSS/oEmbed Fallback (Telugu, Hindi, English, Anime, Music, Tech, Sports, Live TV)
 *   5. Optional dev-only TMDB adapter (strictly gated behind process.env.ENABLE_TMDB === 'true')
 */

const fs = require('node:fs');
const path = require('node:path');
const { r2Service } = require('../r2Service');
const { gateDiscoveryItem } = require('./rightsGate');

const CACHE_TTL_MS = 25 * 60 * 1000;

let movieCatalogJson = [];
try {
  movieCatalogJson = require('../../data/movieCatalog.json');
} catch (_e) {
  movieCatalogJson = [];
}

// Verified official YouTube channels resolved from @handles
const OFFICIAL_YT_CHANNELS = [
  { channelId: 'UC0wNSTMWIL3qaorLx0jie6A', author: 'Ani-One Asia', subCategory: 'Official Anime', category: 'Anime', language: 'Japanese', genre: 'Anime' },
  { channelId: 'UCSu5-R871s0w0r8q2jZ8u1Q', author: 'Ani-One India', subCategory: 'Official Anime', category: 'Anime', language: 'Japanese', genre: 'Anime' },
  { channelId: 'UCyoXW-Dse7fURq30EWl_CUA', author: 'Goldmines Telefilms', subCategory: 'Hindi Cinema', category: 'Free Movies', language: 'Hindi', genre: 'Action' },
  { channelId: 'UCX_uPA_dGf7wXjuMEaSKLJA', author: 'Aditya Movies', subCategory: 'Telugu Cinema', category: 'Free Movies', language: 'Telugu', genre: 'Action' },
  { channelId: 'UCiJfiEg1FImWsVuEu0L8X6Q', author: 'Geetha Arts', subCategory: 'Telugu Cinema', category: 'Free Movies', language: 'Telugu', genre: 'Drama' },
  { channelId: 'UC7sDT8jZ76VLV1u__krUutA', author: 'DUST', subCategory: 'Sci-Fi', category: 'Free Movies', language: 'English', genre: 'Sci-Fi' },
  { channelId: 'UCz75RVbH8q2jdBJ4SnwuZZQ', author: 'Blender Studio', subCategory: 'Free Movies', category: 'Free Movies', language: 'English', genre: 'Sci-Fi' },
  { channelId: 'UCblfuW_4rakIf2h6aqANefA', author: 'Red Bull', subCategory: 'Sports', category: 'Sports', language: 'English', genre: 'Sports' },
  { channelId: 'UCHnyfMqiRRG1u-2MsSQLbXA', author: 'Veritasium', subCategory: 'Documentaries', category: 'YouTube', language: 'English', genre: 'Science' },
  { channelId: 'UC8butISFwT-Wl7EV0hUK0BQ', author: 'freeCodeCamp.org', subCategory: 'Tech & Dev', category: 'YouTube', language: 'English', genre: 'Tech' },
  { channelId: 'UCSJ4gkVC6NrvII8umztf0Ow', author: 'Lofi Girl', subCategory: 'Music & Lo-Fi', category: 'YouTube', language: 'English', genre: 'Music' }
];

const LOCAL_PD_POSTERS = {
  night_of_the_living_dead_ipod: '/assets/posters/night_of_the_living_dead.jpg',
  The_House_On_Haunted_Hill: '/assets/posters/house_on_haunted_hill.jpg',
  TheGeneral: '/assets/posters/the_general.png',
  ThePhantomOfTheOpera_364: '/assets/posters/phantom_of_the_opera.jpg',
  TheTerror: '/assets/posters/the_terror.png',
  his_girl_friday: '/assets/posters/his_girl_friday.jpg',
  Detour_66: '/assets/posters/detour.jpg',
  love_island: '/assets/posters/love_island.jpg',
  TheCameramansRevenge: '/assets/posters/cameramans_revenge.jpg'
};

// Curated discovery ledger. Only VERIFIED_YOUTUBE_EMBEDS ids (rightsGate.js)
// carry a playable source; every other title is gated metadata only
// (ytId/poster null, gated: true) so search still finds it with an honest
// unavailable state and no source can leak. Do not add a ytId here without
// first verifying rights and adding it to the rightsGate allowlist.
const CURATED_YOUTUBE_STREAMS = [
  {
    id: 'gated-bhaag-milkha-bhaag-full-hindi-movie',
    ytId: null,
    gated: true,
    rightsStatus: 'RIGHTS_UNVERIFIED',
    title: 'Bhaag Milkha Bhaag (Full Hindi Movie)',
    author: 'Hindi Cinema HD',
    category: 'Free Movies',
    subCategory: 'Hindi Cinema',
    genre: 'Drama',
    language: 'Hindi',
    runtime: '2h 10m',
    rating: '8.7',
    poster: null,
    description: 'Licensed title — no verified free in-room source yet. Watch with your own provider account, the CoGether Extension, or screen share.'
  },
  {
    id: 'gated-bedardi-full-hindi-action-movie',
    ytId: null,
    gated: true,
    rightsStatus: 'RIGHTS_UNVERIFIED',
    title: 'Bedardi (Full Hindi Action Movie)',
    author: 'Hindi Cinema HD',
    category: 'Free Movies',
    subCategory: 'Hindi Cinema',
    genre: 'Action',
    language: 'Hindi',
    runtime: '2h 10m',
    rating: '8.0',
    poster: null,
    description: 'Licensed title — no verified free in-room source yet. Watch with your own provider account, the CoGether Extension, or screen share.'
  },
  {
    id: 'gated-amigos-full-hindi-dubbed-action-movie',
    ytId: null,
    gated: true,
    rightsStatus: 'RIGHTS_UNVERIFIED',
    title: 'Amigos (Full Hindi Dubbed Action Movie)',
    author: 'Hindi Dubbed Cinema',
    category: 'Free Movies',
    subCategory: 'Hindi Cinema',
    genre: 'Thriller',
    language: 'Hindi',
    runtime: '1h 35m',
    rating: '8.0',
    poster: null,
    description: 'Licensed title — no verified free in-room source yet. Watch with your own provider account, the CoGether Extension, or screen share.'
  },
  {
    id: 'gated-aditya-369-full-length-telugu-movie-4k',
    ytId: null,
    gated: true,
    rightsStatus: 'RIGHTS_UNVERIFIED',
    title: 'Aditya 369 — Full Length Telugu Movie (4K)',
    author: 'Telugu Classics 4K',
    category: 'Free Movies',
    subCategory: 'Telugu Cinema',
    genre: 'Sci-Fi',
    language: 'Telugu',
    runtime: '2h 17m',
    rating: '8.8',
    poster: null,
    description: 'Licensed title — no verified free in-room source yet. Watch with your own provider account, the CoGether Extension, or screen share.'
  },
  {
    id: 'yt-wBGpeINkeI8',
    ytId: 'wBGpeINkeI8',
    title: 'Amigos Telugu Feature · Aditya Movies',
    author: 'Aditya Movies',
    category: 'Free Movies',
    subCategory: 'Telugu Cinema',
    genre: 'Thriller',
    language: 'Telugu',
    runtime: 'Feature Mix',
    rating: '8.0',
    poster: 'https://i.ytimg.com/vi/wBGpeINkeI8/maxresdefault.jpg',
    description: 'Official Aditya Movies Telugu feature presentation.'
  },
  {
    id: 'gated-bhairavakona-action-feature-telugu',
    ytId: null,
    gated: true,
    rightsStatus: 'RIGHTS_UNVERIFIED',
    title: 'Bhairavakona Action Feature (Telugu)',
    author: 'Telugu Cinema HD',
    category: 'Free Movies',
    subCategory: 'Telugu Cinema',
    genre: 'Thriller',
    language: 'Telugu',
    runtime: '2h 12m',
    rating: '8.1',
    poster: null,
    description: 'Licensed title — no verified free in-room source yet. Watch with your own provider account, the CoGether Extension, or screen share.'
  },
  {
    id: 'gated-unearthed-full-hollywood-sci-fi-horror-movie',
    ytId: null,
    gated: true,
    rightsStatus: 'RIGHTS_UNVERIFIED',
    title: 'Unearthed (Full Hollywood Sci-Fi Horror Movie)',
    author: 'Free Hollywood Movies',
    category: 'Free Movies',
    subCategory: 'Horror',
    genre: 'Horror',
    language: 'English',
    runtime: '1h 41m',
    rating: '7.9',
    poster: null,
    description: 'Licensed title — no verified free in-room source yet. Watch with your own provider account, the CoGether Extension, or screen share.'
  },
  {
    id: 'gated-the-haunting-full-hollywood-horror-movie',
    ytId: null,
    gated: true,
    rightsStatus: 'RIGHTS_UNVERIFIED',
    title: 'The Haunting (Full Hollywood Horror Movie)',
    author: 'Free Hollywood Movies',
    category: 'Free Movies',
    subCategory: 'Horror',
    genre: 'Horror',
    language: 'English',
    runtime: '1h 33m',
    rating: '8.0',
    poster: null,
    description: 'Licensed title — no verified free in-room source yet. Watch with your own provider account, the CoGether Extension, or screen share.'
  },
  {
    id: 'gated-9-windows-full-psychological-thriller-movie',
    ytId: null,
    gated: true,
    rightsStatus: 'RIGHTS_UNVERIFIED',
    title: '9 Windows (Full Psychological Thriller Movie)',
    author: 'Free English Cinema',
    category: 'Free Movies',
    subCategory: 'Thriller',
    genre: 'Thriller',
    language: 'English',
    runtime: '1h 29m',
    rating: '8.1',
    poster: null,
    description: 'Licensed title — no verified free in-room source yet. Watch with your own provider account, the CoGether Extension, or screen share.'
  },
  {
    id: 'gated-attack-on-titan-part-1-guren-no-yumiya-feature',
    ytId: null,
    gated: true,
    rightsStatus: 'RIGHTS_UNVERIFIED',
    title: 'Attack on Titan Part 1: Guren no Yumiya Feature',
    author: 'Anime Manga Official',
    category: 'Anime',
    subCategory: 'Official Anime',
    genre: 'Action',
    language: 'Japanese',
    runtime: '1h 59m',
    rating: '9.1',
    poster: null,
    description: 'Licensed title — no verified free in-room source yet. Watch with your own provider account, the CoGether Extension, or screen share.'
  },
  {
    id: 'gated-akira-1988-remastered-feature',
    ytId: null,
    gated: true,
    rightsStatus: 'RIGHTS_UNVERIFIED',
    title: 'Akira (1988 Remastered Feature)',
    author: 'Anime Manga Official',
    category: 'Anime',
    subCategory: 'Official Anime',
    genre: 'Sci-Fi',
    language: 'Japanese',
    runtime: '2h 04m',
    rating: '8.8',
    poster: null,
    description: 'Licensed title — no verified free in-room source yet. Watch with your own provider account, the CoGether Extension, or screen share.'
  },
  {
    id: 'gated-ramayana-the-legend-of-prince-rama',
    ytId: null,
    gated: true,
    rightsStatus: 'RIGHTS_UNVERIFIED',
    title: 'Ramayana: The Legend of Prince Rama',
    author: 'Cinema Anime India',
    category: 'Anime',
    subCategory: 'Official Anime',
    genre: 'Fantasy',
    language: 'Hindi',
    runtime: '2h 15m',
    rating: '9.3',
    poster: null,
    description: 'Licensed title — no verified free in-room source yet. Watch with your own provider account, the CoGether Extension, or screen share.'
  },
  {
    id: 'yt-kSfgo_VS4U4',
    ytId: 'kSfgo_VS4U4',
    title: 'KonoSuba Season 1 Ep 1 (EN Sub · Ani-One Official)',
    author: 'Ani-One Asia',
    category: 'Anime',
    subCategory: 'Official Anime',
    genre: 'Comedy',
    language: 'Japanese',
    runtime: '24m · Eng Sub',
    rating: '8.6',
    poster: 'https://i.ytimg.com/vi/kSfgo_VS4U4/maxresdefault.jpg',
    description: 'Official licensed English-subtitled episode from Ani-One Asia.'
  },
  {
    id: 'yt-c-DZ_QlEjMs',
    ytId: 'c-DZ_QlEjMs',
    title: 'Haikyu!! OVA 1: Lev Appears! (Ani-One Official)',
    author: 'Ani-One Asia',
    category: 'Anime',
    subCategory: 'Official Anime',
    genre: 'Sports',
    language: 'Japanese',
    runtime: '24m · Eng Sub',
    rating: '8.8',
    poster: 'https://i.ytimg.com/vi/c-DZ_QlEjMs/maxresdefault.jpg',
    description: 'Official licensed Haikyu!! OVA from Ani-One.'
  },
  {
    id: 'yt-WzXvV-XkbfY',
    ytId: 'WzXvV-XkbfY',
    title: 'MAO Episode 1 (EN Sub · Ani-One India)',
    author: 'Ani-One India',
    category: 'Anime',
    subCategory: 'Official Anime',
    genre: 'Action',
    language: 'Japanese',
    runtime: '24m · Eng Sub',
    rating: '8.4',
    poster: 'https://i.ytimg.com/vi/WzXvV-XkbfY/maxresdefault.jpg',
    description: 'Official licensed supernatural action anime from Ani-One India.'
  },
  {
    id: 'yt-c3CCCvgg0sk',
    ytId: 'c3CCCvgg0sk',
    title: 'Awake | 4K Sci-Fi Film · DUST',
    author: 'DUST',
    category: 'Free Movies',
    subCategory: 'Sci-Fi',
    genre: 'Sci-Fi',
    language: 'English',
    runtime: 'Sci-Fi Film',
    rating: '8.5',
    poster: 'https://i.ytimg.com/vi/c3CCCvgg0sk/maxresdefault.jpg',
    description: 'High-production original sci-fi short feature from DUST.'
  },
  {
    id: 'yt-R6MlUcmOul8',
    ytId: 'R6MlUcmOul8',
    title: 'Tears of Steel — 4K Sci-Fi Open Movie',
    author: 'Blender Foundation',
    category: 'Free Movies',
    subCategory: 'Sci-Fi',
    genre: 'Sci-Fi',
    language: 'English',
    runtime: '12m · 4K CC-BY',
    rating: '8.4',
    poster: 'https://i.ytimg.com/vi/R6MlUcmOul8/maxresdefault.jpg',
    description: 'Open-source live-action VFX sci-fi film set in futuristic Amsterdam.'
  },
  {
    id: 'yt-WhWc3b3KhnY',
    ytId: 'WhWc3b3KhnY',
    title: 'Spring — 4K CGI Open Film',
    author: 'Blender Studio',
    category: 'Free Movies',
    subCategory: 'Free Movies',
    genre: 'Fantasy',
    language: 'English',
    runtime: '8m · 4K CC-BY',
    rating: '8.8',
    poster: 'https://i.ytimg.com/vi/WhWc3b3KhnY/maxresdefault.jpg',
    description: '4K Blender Studio open-license animated fantasy film.'
  },
  {
    id: 'yt-UXqq0ZvbOnk',
    ytId: 'UXqq0ZvbOnk',
    title: 'CHARGE — 4K Cyberpunk Open Film',
    author: 'Blender Studio',
    category: 'Free Movies',
    subCategory: 'Sci-Fi',
    genre: 'Action',
    language: 'English',
    runtime: '4m · 4K CC-BY',
    rating: '8.9',
    poster: 'https://i.ytimg.com/vi/UXqq0ZvbOnk/maxresdefault.jpg',
    description: 'Photorealistic open-license sci-fi action film by Blender Studio.'
  },
  {
    id: 'yt-4xDzrJKXOOY',
    ytId: '4xDzrJKXOOY',
    title: 'Synthwave Radio — Chill & Gaming Beats',
    author: 'Lofi Girl',
    category: 'YouTube',
    subCategory: 'Music & Lo-Fi',
    genre: 'Music',
    language: 'English',
    runtime: '24/7 Live',
    rating: '9.5',
    poster: 'https://i.ytimg.com/vi/4xDzrJKXOOY/maxresdefault.jpg',
    description: 'Retro synthwave radio live broadcast playable directly in browser.'
  },
  {
    id: 'yt-lTRiuFIWV54',
    ytId: 'lTRiuFIWV54',
    title: '1 A.M Study Session — Lofi Beats',
    author: 'Lofi Girl',
    category: 'YouTube',
    subCategory: 'Music & Lo-Fi',
    genre: 'Music',
    language: 'English',
    runtime: '1h+ Mix',
    rating: '9.7',
    poster: 'https://i.ytimg.com/vi/lTRiuFIWV54/maxresdefault.jpg',
    description: 'Relaxing study beats mix verified for synchronized background playback.'
  },
  {
    id: 'yt-8mAITcNt710',
    ytId: '8mAITcNt710',
    title: 'Harvard CS50 — Full Computer Science Course',
    author: 'freeCodeCamp.org',
    category: 'YouTube',
    subCategory: 'Tech & Dev',
    genre: 'Tech',
    language: 'English',
    runtime: '25h Course',
    rating: '9.7',
    poster: 'https://i.ytimg.com/vi/8mAITcNt710/maxresdefault.jpg',
    description: 'Watch & study Harvard CS50 together with synced video + WebRTC cam.'
  },
  {
    id: 'yt-WbM7GP7QoEM',
    ytId: 'WbM7GP7QoEM',
    title: 'Scientists Said This Wave Was Impossible | Veritasium',
    author: 'Veritasium',
    category: 'YouTube',
    subCategory: 'Documentaries',
    genre: 'Science',
    language: 'English',
    runtime: '24m · Doc',
    rating: '9.2',
    poster: 'https://i.ytimg.com/vi/WbM7GP7QoEM/maxresdefault.jpg',
    description: 'High-production physics & ocean engineering documentary.'
  },
  {
    id: 'yt-4A4bQSm5BFY',
    ytId: '4A4bQSm5BFY',
    title: 'Red Bull Extreme Sports & Action Showcase',
    author: 'Red Bull',
    category: 'Sports',
    subCategory: 'Sports',
    genre: 'Sports',
    language: 'English',
    runtime: 'Action Feature',
    rating: '9.0',
    poster: 'https://i.ytimg.com/vi/4A4bQSm5BFY/maxresdefault.jpg',
    description: 'High-octane Red Bull extreme sports film.'
  }
];

function stripHtml(text) {
  return String(text || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

function normalizeArchiveMovies() {
  return (Array.isArray(movieCatalogJson) ? movieCatalogJson : [])
    .filter((m) => m.playableStatus === 'verified_playable' && m.mediaUrl)
    .map((m) => {
      const delivery = r2Service.resolveMediaDelivery(m);
      const genres = (m.genres || []).filter((g) => g !== 'All Movies' && g !== 'Free to Watch');
      const primaryGenre = genres[0] || 'Classic';
      const localPoster = m.sourceItemIdentifier ? LOCAL_PD_POSTERS[m.sourceItemIdentifier] : null;
      const betterThumb = localPoster || (m.sourceItemIdentifier
        ? `https://archive.org/services/img/${m.sourceItemIdentifier}`
        : m.posterUrl);
      return {
        id: m.id || `archive-${m.slug}`,
        title: m.title,
        year: String(m.year || ''),
        runtime: m.runtime || 'Feature',
        rating: '8.2',
        language: m.language || 'English',
        category: 'Free Movies',
        subCategory: primaryGenre,
        genre: primaryGenre,
        genres,
        poster: betterThumb || m.posterUrl,
        backdrop: betterThumb || m.posterUrl,
        description: m.synopsis || '',
        providerKey: 'archive',
        providerName: delivery?.deliveryType === 'R2_HOSTED' ? 'CoWatch R2 Cinema' : 'Public Domain Cinema',
        sourceType: 'PUBLIC_DOMAIN',
        playbackMode: 'NATIVE_PLAYER',
        streamUrl: delivery?.url || m.mediaUrl,
        free: true,
        attribution: 'Internet Archive Public Domain'
      };
    });
}

/**
 * Sanitize external source error details before surfacing in public API status.
 */
function formatSourceFallbackError(err, defaultLabel = 'unavailable') {
  const msg = String(err?.message || '');
  return /^HTTP \d{3}$/.test(msg) ? msg : defaultLabel;
}

class CoWatchDiscoveryService {
  constructor() {
    this.cache = {
      fetchedAt: 0,
      series: [],
      animeMeta: [],
      youtubeLive: [],
      tmdbItems: [],
      sourceStatus: {
        tvmaze: 'pending',
        anilist: 'pending',
        archive: 'verified',
        youtubeApi: process.env.YOUTUBE_API_KEY ? 'configured' : 'rss_oembed_fallback',
        tmdb: (process.env.ENABLE_TMDB === 'true' && process.env.TMDB_READ_TOKEN) ? 'dev_enabled' : 'disabled_commercial_safe',
        r2Configured: Boolean(process.env.R2_BUCKET_NAME || process.env.R2_BUCKET)
      }
    };
    this.refreshPromise = null;
  }

  async _fetchJson(url, opts = {}) {
    const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(9000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async fetchTVmazeSeries() {
    const shows = await this._fetchJson('https://api.tvmaze.com/shows?page=0');
    const items = shows
      .filter((s) => s.image?.original && (s.rating?.average || 0) >= 7.6)
      .sort((a, b) => (b.rating?.average || 0) - (a.rating?.average || 0))
      .slice(0, 32)
      .map((s) => ({
        id: `tvmaze-${s.id}`,
        title: s.name,
        year: (s.premiered || '').slice(0, 4) || 'Series',
        runtime: s.runtime ? `${s.runtime}m ep` : 'Series',
        rating: String(s.rating?.average || '8.0'),
        language: s.language || 'English',
        category: 'Series',
        subCategory: (s.genres && s.genres[0]) || 'Drama',
        genre: (s.genres && s.genres[0]) || 'Drama',
        genres: s.genres || ['Drama'],
        poster: s.image.original,
        backdrop: s.image.original,
        description: stripHtml(s.summary),
        providerKey: s.webChannel?.name?.toLowerCase().includes('netflix')
          ? 'netflix'
          : s.webChannel?.name?.toLowerCase().includes('amazon')
            ? 'primevideo'
            : 'appletv',
        providerName: s.network?.name || s.webChannel?.name || 'TV Series',
        sourceType: 'EXTERNAL_PROVIDER',
        playbackMode: 'EXTERNAL_PROVIDER',
        externalUrl: s.officialSite || s.url,
        free: false,
        attribution: 'Metadata & Artwork via TVmaze (CC BY-SA 4.0)'
      }));
    this.cache.sourceStatus.tvmaze = `ok (${items.length} shows)`;
    return items;
  }

  async fetchAniListAnime() {
    const query = `
      query {
        Page(page: 1, perPage: 24) {
          media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
            id
            format
            episodes
            duration
            averageScore
            seasonYear
            genres
            description(asHtml: false)
            title { english romaji }
            coverImage { extraLarge }
            bannerImage
            siteUrl
          }
        }
      }
    `;
    const json = await this._fetchJson('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query })
    });
    const list = (json?.data?.Page?.media || [])
      .filter((m) => m.coverImage?.extraLarge)
      .map((m) => ({
        id: `anilist-${m.id}`,
        title: m.title?.english || m.title?.romaji,
        year: String(m.seasonYear || 'Anime'),
        runtime: m.duration ? `${m.duration}m` : (m.episodes ? `${m.episodes} eps` : 'Anime'),
        rating: m.averageScore ? (m.averageScore / 10).toFixed(1) : '8.4',
        language: 'Japanese',
        category: 'Anime',
        subCategory: (m.genres && m.genres[0]) || 'Anime',
        genre: (m.genres && m.genres[0]) || 'Anime',
        genres: m.genres || ['Anime'],
        poster: m.coverImage.extraLarge,
        backdrop: m.bannerImage || m.coverImage.extraLarge,
        description: stripHtml(m.description).slice(0, 280),
        providerKey: 'crunchyroll',
        providerName: 'Crunchyroll / AniList',
        sourceType: 'EXTERNAL_PROVIDER',
        playbackMode: 'EXTERNAL_PROVIDER',
        externalUrl: `https://www.crunchyroll.com/search?q=${encodeURIComponent(m.title?.english || m.title?.romaji || '')}`,
        free: false,
        attribution: 'Artwork via AniList GraphQL'
      }));
    this.cache.sourceStatus.anilist = `ok (${list.length} titles)`;
    return list;
  }

  async fetchYouTubeCatalog() {
    const apiKey = process.env.YOUTUBE_API_KEY;
    const collected = [];

    if (apiKey) {
      try {
        // Use YouTube Data API v3 on key regional movie & official anime channels
        const queries = [
          { q: 'full hindi movie official shemaroo OR rajshri', subCategory: 'Hindi Cinema', category: 'Free Movies', language: 'Hindi', genre: 'Drama' },
          { q: 'full telugu movie official aditya OR geetha arts', subCategory: 'Telugu Cinema', category: 'Free Movies', language: 'Telugu', genre: 'Action' },
          { q: 'Muse Asia full anime episode', subCategory: 'Official Anime', category: 'Anime', language: 'Japanese', genre: 'Anime' },
          { q: 'Formula 1 highlights official', subCategory: 'Sports', category: 'Sports', language: 'English', genre: 'Sports' }
        ];
        for (const spec of queries) {
          const params = new URLSearchParams({
            part: 'snippet',
            q: spec.q,
            type: 'video',
            videoEmbeddable: 'true',
            maxResults: '5',
            key: apiKey
          });
          const data = await this._fetchJson(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`);
          for (const item of data.items || []) {
            const vid = item.id?.videoId;
            if (!vid) continue;
            collected.push({
              id: `ytapi-${vid}`,
              ytId: vid,
              title: stripHtml(item.snippet?.title),
              author: item.snippet?.channelTitle || 'YouTube',
              category: spec.category,
              subCategory: spec.subCategory,
              genre: spec.genre,
              genres: [spec.genre],
              language: spec.language,
              runtime: 'YouTube Stream',
              rating: '8.7',
              poster: item.snippet?.thumbnails?.high?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              backdrop: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
              description: stripHtml(item.snippet?.description),
              providerKey: 'youtube',
              providerName: item.snippet?.channelTitle || 'YouTube',
              sourceType: 'YOUTUBE',
              playbackMode: 'YOUTUBE_PLAYER',
              streamUrl: `https://www.youtube.com/watch?v=${vid}`,
              externalUrl: `https://www.youtube.com/watch?v=${vid}`,
              free: true,
              attribution: 'YouTube Data API v3 (rights unverified until allowlisted)'
            });
          }
        }
        this.cache.sourceStatus.youtubeApi = `live_v3_ok (${collected.length} videos)`;
      } catch (err) {
        this.cache.sourceStatus.youtubeApi = `v3_fallback (${formatSourceFallbackError(err)})`;
      }
    }

    // Merge curated verified baseline entries cleanly (de-duplicating ytId)
    const seenIds = new Set(collected.map((i) => i.ytId));
    for (const c of CURATED_YOUTUBE_STREAMS) {
      if (seenIds.has(c.ytId)) continue;
      seenIds.add(c.ytId);
      collected.push({
        ...c,
        genres: [c.genre],
        backdrop: c.poster,
        providerKey: 'youtube',
        providerName: c.author || 'YouTube',
        sourceType: 'YOUTUBE',
        playbackMode: 'YOUTUBE_PLAYER',
        streamUrl: c.ytId ? `https://www.youtube.com/watch?v=${c.ytId}` : null,
        externalUrl: c.ytId ? `https://www.youtube.com/watch?v=${c.ytId}` : null,
        free: !c.gated,
        attribution: c.gated ? 'Rights not verified — playable source withheld' : 'Verified YouTube embed (rights ledger)'
      });
    }
    return collected;
  }

  async refreshIfStale(force = false) {
    const now = Date.now();
    if (!force && this.cache.fetchedAt > 0 && (now - this.cache.fetchedAt) < CACHE_TTL_MS) {
      return this.cache;
    }
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      const [seriesRes, animeRes, ytRes] = await Promise.allSettled([
        this.fetchTVmazeSeries(),
        this.fetchAniListAnime(),
        this.fetchYouTubeCatalog()
      ]);

      if (seriesRes.status === 'fulfilled') this.cache.series = seriesRes.value;
      else this.cache.sourceStatus.tvmaze = `fallback (${formatSourceFallbackError(seriesRes.reason, 'offline')})`;

      if (animeRes.status === 'fulfilled') this.cache.animeMeta = animeRes.value;
      else this.cache.sourceStatus.anilist = `fallback (${formatSourceFallbackError(animeRes.reason, 'offline')})`;

      if (ytRes.status === 'fulfilled') this.cache.youtubeLive = ytRes.value;

      this.cache.fetchedAt = Date.now();
      this.refreshPromise = null;
      return this.cache;
    })();

    return this.refreshPromise;
  }

  async getDiscoveryPayload({ category, subCategory, language, q } = {}) {
    await this.refreshIfStale(false);

    const archiveMovies = normalizeArchiveMovies();
    const ytItems = this.cache.youtubeLive.length > 0
      ? this.cache.youtubeLive
      : CURATED_YOUTUBE_STREAMS.map((c) => ({
          ...c,
          genres: [c.genre],
          backdrop: c.poster,
          providerKey: 'youtube',
          providerName: c.author,
          sourceType: 'YOUTUBE',
          playbackMode: 'YOUTUBE_PLAYER',
          streamUrl: c.ytId ? `https://www.youtube.com/watch?v=${c.ytId}` : null,
          externalUrl: c.ytId ? `https://www.youtube.com/watch?v=${c.ytId}` : null,
          free: !c.gated
        }));

    // Merge all items into a single clean catalog array, then apply
    // rights gating to every row: licensed/unverified titles keep their
    // metadata but lose every playable source (streamUrl/ytId/poster id).
    const allItems = [
      ...ytItems,
      ...archiveMovies,
      ...this.cache.animeMeta,
      ...this.cache.series
    ].map((item) => gateDiscoveryItem(item));

    let filtered = allItems;
    if (category && category !== 'All' && category !== 'Home') {
      const catLower = category.toLowerCase();
      if (catLower === 'youtube') {
        filtered = filtered.filter((it) => it.sourceType === 'YOUTUBE' || it.category === 'YouTube');
      } else if (catLower === 'movies') {
        filtered = filtered.filter((it) => it.category === 'Free Movies' || it.category === 'Movies');
      } else {
        filtered = filtered.filter((it) => (it.category || '').toLowerCase() === catLower);
      }
    }

    if (subCategory && subCategory !== 'All') {
      const subLower = subCategory.toLowerCase();
      filtered = filtered.filter(
        (it) =>
          (it.subCategory || '').toLowerCase() === subLower ||
          (it.genre || '').toLowerCase() === subLower ||
          (it.genres || []).some((g) => g.toLowerCase() === subLower)
      );
    }

    if (language && language !== 'All' && language !== 'All Languages') {
      const langLower = language.toLowerCase();
      filtered = filtered.filter((it) => (it.language || '').toLowerCase().includes(langLower));
    }

    if (q && q.trim()) {
      const query = q.trim().toLowerCase();
      filtered = filtered.filter(
        (it) =>
          (it.title || '').toLowerCase().includes(query) ||
          (it.providerName || '').toLowerCase().includes(query) ||
          (it.genre || '').toLowerCase().includes(query) ||
          (it.language || '').toLowerCase().includes(query)
      );
    }

    const r2Health = await r2Service.checkHealth().catch(() => ({ ready: false, status: 'UNKNOWN' }));

    return {
      success: true,
      total: filtered.length,
      playableCount: filtered.filter((it) => it.playableInRoom).length,
      gatedCount: filtered.filter((it) => it.gated).length,
      sources: {
        ...this.cache.sourceStatus,
        archiveCount: archiveMovies.length,
        r2Status: r2Health.status,
        r2PublicReady: Boolean(r2Health.ready && r2Health.publicBaseUrlSet)
      },
      categories: ['Free Movies', 'Series', 'Anime', 'YouTube', 'Sports', 'Live TV'],
      youtubeSubCategories: [
        'All', 'Free Movies', 'Official Anime', 'Hindi Cinema', 'Telugu Cinema',
        'Music & Lo-Fi', 'Tech & Dev', 'Documentaries', 'Sports', 'Live TV'
      ],
      languages: ['All Languages', 'English', 'Hindi', 'Telugu', 'Japanese'],
      items: filtered
    };
  }
}

const discoveryService = new CoWatchDiscoveryService();

module.exports = {
  discoveryService,
  OFFICIAL_YT_CHANNELS,
  CURATED_YOUTUBE_STREAMS
};
