// TMDB metadata/posters — code-ready, activates when VITE_TMDB_API_KEY is set
// (owner to add key later; never commit a key). Without a key this is a
// no-op and YouTube maxres thumbnails are used. Ads revenue: later phase,
// do not add ad SDKs until owner approves a network + policy review.
const KEY = import.meta.env.VITE_TMDB_API_KEY || '';
export const tmdbEnabled = Boolean(KEY);
const cache = new Map();
export async function tmdbPoster(title, year) {
  if (!KEY || !title) return null;
  const k = `${title}|${year || ''}`;
  if (cache.has(k)) return cache.get(k);
  try {
    const q = new URLSearchParams({ api_key: KEY, query: title.replace(/\s*\(.*\)\s*$/, '').replace(/\s+S\d+ Ep \d+.*$/, '') });
    if (year) q.set('year', year);
    const r = await fetch(`https://api.themoviedb.org/3/search/movie?${q}`);
    if (!r.ok) return null;
    const hit = (await r.json()).results?.[0];
    const url = hit?.poster_path ? `https://image.tmdb.org/t/p/w780${hit.poster_path}` : null;
    const meta = hit ? { poster: url, overview: hit.overview, rating: hit.vote_average } : null;
    cache.set(k, meta);
    return meta;
  } catch { return null; }
}
