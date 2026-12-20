const assert = require('assert'); const fs = require('fs');
const hub = fs.readFileSync('client/src/modules/cowatch/CoWatchCinemaHub.jsx', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const { CARTOON_SERIES, CARTOON_UNAVAILABLE, CARTOON_EPISODE_COUNT, POKEMON_OFFICIAL_ALTERNATES, cartoonEpisodeMovie } =
    await import('../client/src/modules/cowatch/cartoonCatalog.js');
  ok(CARTOON_SERIES.length >= 20, '20+ cartoon series');
  ok(CARTOON_EPISODE_COUNT >= 200, '200+ official cartoon episodes');
  const langs = new Set(CARTOON_SERIES.flatMap((s) => s.seasons.map((x) => x.lang)));
  for (const l of ['English', 'Hindi', 'Telugu']) ok(langs.has(l), `${l} cartoons`);
  for (const name of ['Peppa Pig', 'Kris Roll No. 21', 'Pink Panther', 'Mr Bean Animated', 'Chhota Bheem', 'Ben 10'])
    ok(CARTOON_SERIES.some((s) => s.name === name), name);
  ok(CARTOON_UNAVAILABLE.some((u) => u.name === 'Doraemon') && CARTOON_UNAVAILABLE.some((u) => u.name.includes('Shin-chan')),
    'Doraemon/Shinchan honest unavailable, not pirated');
  const ids = CARTOON_SERIES.flatMap((s) => s.seasons.flatMap((x) => x.episodes.map((e) => e[0])));
  ok(ids.every((id) => /^[\w-]{11}$/.test(id)), 'valid youtube ids');
  ok(new Set(ids).size === ids.length, 'unique episode ids');
  ok(POKEMON_OFFICIAL_ALTERNATES.length >= 5, 'official Pokemon channel alternates');
  const m = cartoonEpisodeMovie(CARTOON_SERIES[0], CARTOON_SERIES[0].seasons[0], CARTOON_SERIES[0].seasons[0].episodes[0], 0);
  ok(m.poster.includes('maxresdefault') && m.types.includes('Cartoon'), 'HD poster movie shape');
  // UI: no Pokemon top button; Cartoon list -> Pokemon oval -> seasons oval
  ok(!hub.includes('cowatch-topnav-pokemon') && !hub.includes('cowatch-nav-pokemon'), 'no Pokemon top/sidebar button');
  ok(hub.includes('cowatch-topnav-cartoon') && hub.includes('cartoon-pokemon'), 'Cartoon nav + Pokemon oval inside');
  ok(hub.includes('pokemon-season-') && hub.includes('cartoon-season-'), 'season ovals inside series');
  console.log(`cowatch_cartoons ${n}/${n}`);
})().catch((e) => { console.error(e); process.exit(1); });
