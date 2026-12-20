const assert = require('assert');
(async () => {
  const { EPISODES, EP_SECONDS, beatAt } = await import('../client/src/modules/cowatch/originalsSeries.js');
  let n = 0; const ok = (c, m) => { assert(c, m); n++; };
  ok(EPISODES.length === 10, 'Season 1 = 10 episodes');
  ok(EPISODES.every((e, i) => e.n === i + 1 && e.title && e.cliff && e.genre), 'ordered, cliffhanger+genre each');
  ok(EPISODES.every((e) => e.beats.length === 5), '5 beats each');
  ok(EPISODES.every((e) => e.beats.every((b) => ['en','te','hi','ta'].every((l) => b[l] && b[l].length > 3))), 'captions EN/TE/HI/TA every beat');
  ok(new Set(EPISODES.map((e) => e.guest)).size >= 3, 'animal variety dog/monkey/elephant+cat lead');
  ok(EP_SECONDS === 50 && beatAt(0) === 0 && beatAt(49) === 4, '50s episodes, beat timing');
  console.log(`cowatch_originals ${n}/${n} PASS (10 episodes, 50 beats x4 languages)`);
})().catch((e) => { console.error(e); process.exit(1); });
