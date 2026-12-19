// CoWatch rights/search regression tests. Run: node --test client/src/modules/cowatch/cowatchPlayback.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOVIE_CATALOG } from './movieCatalog.js';
import { resolvePlayback, matchesSearch, searchItems, normalizeTitle } from './cowatchPlayback.js';

test('catalog is 20 verified playable + 20 licensed, no licensed media URLs', () => {
  assert.equal(MOVIE_CATALOG.length, 40);
  const verified = MOVIE_CATALOG.filter((m) => m.playableStatus === 'verified_playable');
  const licensed = MOVIE_CATALOG.filter((m) => m.playableStatus === 'requires_licensed_direct_source');
  assert.equal(verified.length, 20);
  assert.equal(licensed.length, 20);
  for (const m of verified) assert.match(m.mediaUrl, /^https:\/\/archive\.org\/download\/.+\.mp4/);
  for (const m of licensed) assert.equal(m.mediaUrl, null);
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

test('non-catalog YouTube/archive rows play; trailer-only and provider rows do not', () => {
  assert.equal(resolvePlayback({ t: 'Tears of Steel', ytId: 'R6MlUcmOul8' }).status, 'youtube');
  assert.equal(resolvePlayback({ t: 'Interstellar', p: 'primevideo', trailerYtId: 'zSWdZVtXT7E' }).playableInRoom, false);
  assert.equal(resolvePlayback({ t: 'Inside Out 2', p: 'appletv' }).playableInRoom, false);
  assert.equal(resolvePlayback({}).playableInRoom, false);
  assert.equal(resolvePlayback(null).playableInRoom, false);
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
