// CoWatch rights/search regression tests. Run: node --test client/src/modules/cowatch/cowatchPlayback.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOVIE_CATALOG } from './movieCatalog.js';
import { resolvePlayback, matchesSearch, searchItems, normalizeTitle, isVerifiedYouTubeId, verifiedTrailerUrl, VERIFIED_YOUTUBE_EMBEDS } from './cowatchPlayback.js';

test('catalog is 20 verified playable + 20 licensed, no licensed media URLs', () => {
  assert.equal(MOVIE_CATALOG.length, 40);
  const verified = MOVIE_CATALOG.filter((m) => m.playableStatus === 'verified_playable');
  const licensed = MOVIE_CATALOG.filter((m) => m.playableStatus === 'requires_licensed_direct_source');
  assert.equal(verified.length, 20);
  assert.equal(licensed.length, 20);
  for (const m of verified) assert.match(m.mediaUrl, /^https:\/\/archive\.org\/download\/.+\.mp4/);
  for (const m of licensed) {
    assert.equal(m.mediaUrl, null);
    assert.ok(!/youtube\.com\/watch/.test(m.sourcePageUrl || ''), `${m.title} sourcePageUrl leaks a video id`);
  }
});

test('licensed titles never play in-room, even with a stray YouTube id', () => {
  for (const item of [
    { t: 'Akira', p: 'youtube', free: true, ytId: 'YvfWrC5prvU', stream: 'https://www.youtube.com/watch?v=YvfWrC5prvU' },
    { t: 'Attack on Titan Part 1: Guren no Yumiya', p: 'youtube', free: true, ytId: 'AHT772bRkMY' },
    { t: 'Ramayana: The Legend of Prince Rama', p: 'youtube', free: true, ytId: 'qv9z4rp375U' },
    { t: 'Akira Anime Feature', p: 'youtube', ytId: 'YvfWrC5prvU' }
  ]) {
    const r = resolvePlayback(item);
    assert.equal(r.status, 'licensed', item.t);
    assert.equal(r.playableInRoom, false, item.t);
    assert.equal(r.streamUrl, null, item.t);
  }
});

test('verified titles play canonical catalog URL, never a substituted one', () => {
  const r = resolvePlayback({ t: 'Night of the Living Dead', stream: 'https://example.com/wrong.mp4' });
  assert.equal(r.status, 'verified');
  assert.equal(r.streamUrl, 'https://archive.org/download/night_of_the_living_dead_ipod/night_of_the_living_dead.mp4');
  const bare = resolvePlayback({ t: 'sherlock holmes and the secret weapon' });
  assert.equal(bare.playableInRoom, true);
  assert.match(bare.streamUrl, /archive\.org/);
});

test('only allowlisted YouTube embeds play; unverified ids are gated (default-deny)', () => {
  assert.equal(resolvePlayback({ t: 'Tears of Steel', ytId: 'R6MlUcmOul8' }).status, 'youtube');
  assert.equal(Object.keys(VERIFIED_YOUTUBE_EMBEDS).length, 13);
  assert.equal(isVerifiedYouTubeId('R6MlUcmOul8'), true);
  // Unverified full-movie uploads never play and never substitute a video.
  for (const item of [
    { t: 'Bhaag Milkha Bhaag (Full Hindi Movie)', p: 'youtube', free: true, ytId: 'DoI_m5BmpuM' },
    { t: 'Aditya 369', p: 'youtube', free: true, stream: 'https://www.youtube.com/watch?v=bklpgXjeWkQ' },
    { t: 'Some Upload', p: 'youtube', ytId: 'AAAAAAAAAAA' },
    { t: 'Bhaag Milkha Bhaag (Full Hindi Movie)', p: 'youtube', gated: true, free: false }
  ]) {
    const r = resolvePlayback(item);
    assert.equal(r.status, 'unavailable', item.t);
    assert.equal(r.playableInRoom, false, item.t);
    assert.equal(r.streamUrl, null, item.t);
    assert.equal(r.ytId, null, item.t);
    assert.match(r.label, /no in-room source yet/, item.t);
  }
  // Unverified trailers are gated too; provider rows stay external.
  assert.equal(verifiedTrailerUrl({ trailerYtId: 'zSWdZVtXT7E' }), null);
  assert.equal(verifiedTrailerUrl({ trailerYtId: 'R6MlUcmOul8' }), 'https://www.youtube.com/watch?v=R6MlUcmOul8');
  assert.equal(resolvePlayback({ t: 'Interstellar', p: 'primevideo', trailerYtId: 'zSWdZVtXT7E' }).playableInRoom, false);
  assert.equal(resolvePlayback({ t: 'Inside Out 2', p: 'appletv' }).playableInRoom, false);
  assert.equal(resolvePlayback({}).playableInRoom, false);
  assert.equal(resolvePlayback(null).playableInRoom, false);
});

test('gated titles remain findable by typing their name', () => {
  const items = [
    { t: 'Bhaag Milkha Bhaag (Full Hindi Movie)', p: 'youtube', gated: true, language: 'Hindi' },
    { t: 'Akira', p: 'youtube', gated: true, language: 'Japanese' },
    { t: 'Night of the Living Dead', p: 'tubi', free: true, language: 'English' }
  ];
  assert.deepEqual(searchItems(items, 'bhaag milkha').map((i) => i.t), ['Bhaag Milkha Bhaag (Full Hindi Movie)']);
  assert.deepEqual(searchItems(items, 'AKIRA').map((i) => i.t), ['Akira']);
  assert.equal(resolvePlayback(searchItems(items, 'akira')[0]).status, 'licensed');
});

test('search is case/diacritic-insensitive, partial, multi-word, trimmed, null-safe', () => {
  const items = [
    { t: 'House on Haunted Hill', language: 'English' },
    { t: 'Shōgun', language: 'Japanese' },
    { t: 'Night of the Living Dead', language: 'English' },
    { language: 'Hindi' },
    null
  ];
  assert.deepEqual(searchItems(items, '  HAUNTED house ').map((i) => i.t), ['House on Haunted Hill']);
  assert.deepEqual(searchItems(items, 'shogun').map((i) => i.t), ['Shōgun']);
  assert.deepEqual(searchItems(items, 'living').map((i) => i.t), ['Night of the Living Dead']);
  assert.equal(matchesSearch({ t: 'Akira' }, ''), true);
  assert.equal(matchesSearch(null, 'akira'), false);
  assert.equal(normalizeTitle('SPY × FAMILY CODE: White'), 'spy family code white');
});

test('rights regression: zero ytId/stream leakage for every gated title', () => {
  const strayId = 'ZZZZZZZZZZZ';
  const licensed = MOVIE_CATALOG.filter((m) => m.playableStatus !== 'verified_playable');
  assert.equal(licensed.length, 20);
  for (const m of licensed) {
    // Even if a discovery/hub row smuggles in a stray upload id, a
    // stream URL and a trailer id, nothing playable may come back.
    const r = resolvePlayback({
      t: m.title, p: 'youtube', free: true, gated: true,
      ytId: strayId,
      stream: `https://www.youtube.com/watch?v=${strayId}`,
      videoStreamUrl: `https://www.youtube.com/embed/${strayId}`,
      trailerYtId: strayId,
      trailerUrl: `https://youtu.be/${strayId}`
    });
    assert.equal(r.playableInRoom, false, m.title);
    assert.equal(r.ytId, null, m.title);
    assert.equal(r.streamUrl, null, m.title);
    assert.ok(!JSON.stringify(r).includes(strayId), `${m.title} leaks stray ytId`);
    assert.equal(verifiedTrailerUrl({ trailerYtId: strayId }), null, m.title);
  }
  // Unverified non-catalog uploads: same zero-leakage rule.
  const r = resolvePlayback({ t: 'Random Upload', p: 'youtube', ytId: strayId, gated: true });
  assert.equal(r.ytId, null);
  assert.ok(!JSON.stringify(r).includes(strayId));
});

test('search polish: year tokens, ranking, empty query/result states', () => {
  const items = [
    { t: 'House on Haunted Hill', y: '1959 · 1h 15m', language: 'English' },
    { t: 'Night of the Living Dead', y: '1968 · 1h 36m', language: 'English' },
    { t: 'Night', y: '2020', language: 'Hindi' },
    { t: 'The Night Manager', y: '2016', language: 'English' }
  ];
  assert.deepEqual(searchItems(items, 'night 1968').map((i) => i.t),
    ['Night of the Living Dead']);
  // Exact title ranks before prefix/contains matches.
  assert.deepEqual(searchItems(items, 'night').map((i) => i.t),
    ['Night', 'Night of the Living Dead', 'The Night Manager']);
  // Token order does not matter; punctuation/diacritics normalise.
  assert.deepEqual(searchItems(items, 'dead, living!').map((i) => i.t),
    ['Night of the Living Dead']);
  // Empty states: blank query = everything, no match = [].
  assert.equal(searchItems(items, '   ').length, items.length);
  assert.deepEqual(searchItems(items, 'zzzz-nothing'), []);
  assert.deepEqual(searchItems(null, 'night'), []);
  assert.deepEqual(searchItems(undefined, ''), []);
});
