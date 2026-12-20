// CoWatch Live Channels — official rights-holder YouTube live streams only.
// youtubeId = current live broadcast, oEmbed-verified embeddable 2026-12-20
// (author checked = official channel). Live IDs rotate when a broadcast
// restarts: `handle` is the honest fallback (youtube.com/@handle/live).
// No pirated restreams, no DRM bypass.
export const LIVE_CHANNELS = [
  // News — Telugu
  { id: 'tv9-telugu', num: 1, name: 'TV9 Telugu', group: 'News', lang: 'Telugu', youtubeId: 'II_m28Bm-iM', handle: 'TV9TeluguLive', rights: 'Official TV9 Telugu Live YouTube' },
  { id: 'sakshi', num: 2, name: 'Sakshi TV', group: 'News', lang: 'Telugu', youtubeId: 'ocy5UgWokKQ', handle: 'SakshiTV', rights: 'Official Sakshi TV YouTube' },
  { id: 'etv-telangana', num: 3, name: 'ETV Telangana', group: 'News', lang: 'Telugu', youtubeId: 'TdeCnrUc7bo', handle: 'etvtelangana', rights: 'Official ETV Telangana YouTube' },
  // News — Hindi / English
  { id: 'aaj-tak', num: 4, name: 'Aaj Tak', group: 'News', lang: 'Hindi', youtubeId: 'Nq2wYlWFucg', handle: 'aajtak', rights: 'Official Aaj Tak YouTube' },
  { id: 'news18', num: 5, name: 'News18 India', group: 'News', lang: 'Hindi', youtubeId: 'mKdMsPaUpF0', handle: 'news18india', rights: 'Official News18 India YouTube' },
  { id: 'ndtv-india', num: 6, name: 'NDTV India', group: 'News', lang: 'Hindi', youtubeId: '4mlj5bVS-gA', handle: 'ndtvindia', rights: 'Official NDTV India YouTube' },
  { id: 'republic', num: 7, name: 'Republic World', group: 'News', lang: 'English', youtubeId: 'ZWclWn4PdRM', handle: 'RepublicWorld', rights: 'Official Republic World YouTube' },
  { id: 'sky-news', num: 8, name: 'Sky News', group: 'News', lang: 'English', youtubeId: '53SxFKpbKDE', handle: 'SkyNews', rights: 'Official Sky News YouTube' },
  // Sports
  { id: 'sports-tak', num: 9, name: 'Sports Tak', group: 'Sports', lang: 'Hindi', youtubeId: 'j2JRkHRRu1o', handle: 'SportsTak', rights: 'Official Sports Tak (Aaj Tak) YouTube' },
  // Cartoon / Kids — official 24/7 compilation stream. Pokemon/Beyblade have
  // no official 24/7 embeddable live (event streams only), so they live in
  // the Anime catalog as episodes, not fake "live" channels.
  { id: 'total-drama', num: 10, name: 'Total Drama', group: 'Cartoon', lang: 'English', youtubeId: 'M6jPwufjeq0', handle: 'TotalDramaOfficial', rights: 'Official Total Drama YouTube' },
  { id: 'popeye-live', num: 11, name: 'Popeye 24/7', group: 'Cartoon', lang: 'English', youtubeId: 'H3uNIvTive4', handle: 'popeyeandfriendsofficial', rights: 'Official Popeye and Friends YouTube' },
  // Music
  { id: 'lofi-girl', num: 12, name: 'Lofi Girl Radio', group: 'Music', lang: 'Music', youtubeId: 'inmtIsvuLQ0', handle: 'LofiGirl', rights: 'Official Lofi Girl YouTube' },
];
export const CHANNEL_GROUPS = ['News', 'Sports', 'Cartoon', 'Music'];
export const channelById = (id) => LIVE_CHANNELS.find((c) => c.id === id) || null;
export const liveEmbedUrl = (ch) =>
  `https://www.youtube-nocookie.com/embed/${ch.youtubeId}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&enablejsapi=1&playsinline=1`;
export const liveFallbackUrl = (ch) => `https://www.youtube.com/@${ch.handle}/live`;

// Proper display names: series title separate from episode tag, so cards,
// detail and the player show "Pink Panther" + "Season 1 · Episode 3"
// instead of the raw catalog string "Pink Panther S1 Ep 3".
export function parseTitle(title = '') {
  const season = (title.match(/\bS(\d+)\b/) || [])[1];
  const episode = (title.match(/\bEp (\d+)\b/) || [])[1];
  const marathon = /\bMarathon\b/i.test(title);
  const name = title
    .replace(/\s*\bS\d+\s+Ep \d+\b.*$/i, '')
    .replace(/\s*\bEp \d+\b.*$/i, '')
    .replace(/\s*\bMarathon\b.*$/i, '')
    .replace(/\s*\((Hindi|Telugu|Tamil|English)\)\s*$/i, '')
    .trim() || title;
  const episodeLabel = marathon ? 'Marathon'
    : episode ? `${season ? `Season ${season} · ` : ''}Episode ${episode}` : '';
  return { name, season: season ? Number(season) : null,
    episode: episode ? Number(episode) : null, marathon, episodeLabel };
}
export const displayName = (item) => parseTitle(item?.title).name;
export const fullDisplayTitle = (item) => {
  const p = parseTitle(item?.title);
  return p.episodeLabel ? `${p.name} — ${p.episodeLabel}` : p.name;
};

// Seasons/episodes for anime & series already in the legal catalog.
// Only verified episodes we actually have are listed — no invented episodes.
export function seriesOf(all, item) {
  if (!item || !item.types?.some((t) => t === 'Anime' || t === 'Series')) return null;
  const base = item.title.replace(/\s*(Ep \d+|S\d+ Ep \d+|Marathon).*$/i, '').trim();
  const eps = all.filter((m) => m.title.startsWith(base));
  const seasons = {};
  for (const ep of eps) {
    const s = (ep.title.match(/\bS(\d+)\b/) || [])[1] || '1';
    const n = (ep.title.match(/Ep (\d+)/) || [])[1];
    (seasons[s] ||= []).push({ ...ep, episode: n ? Number(n) : null,
      label: /Marathon/.test(ep.title) ? 'Marathon' : n ? `Episode ${n}` : ep.title });
  }
  for (const list of Object.values(seasons)) list.sort((a, b) => (a.episode || 0) - (b.episode || 0));
  return { title: base, seasons };
}
