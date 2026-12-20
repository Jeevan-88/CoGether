const assert = require('assert');
const fs = require('fs');
(async () => {
  const { ORIGINALS, EPISODES, EP_SECONDS, beatAt } = await import('../client/src/modules/cowatch/originalsSeries.js');
  let n = 0; const ok = (c, m) => { assert(c, m); n++; };
  ok(EPISODES.length === 10, 'Season 1 = 10 episodes');
  ok(ORIGINALS.title === 'Aakhri Message', 'realistic human serial primary');
  ok(EPISODES.every((e, i) => e.n === i + 1 && e.title && e.cliff && e.genre && e.scene), 'ordered, cliffhanger+genre+scene each');
  ok(new Set(EPISODES.map((e) => e.genre.split(' ')[0])).size >= 6, 'full drama genre mix');
  ok(EPISODES.every((e) => e.beats.length === 5), '5 beats each');
  ok(EPISODES.every((e) => e.beats.every((b) => b.speaker && ['hi','en','te','ta'].every((l) => b[l] && b[l].length > 3))), 'Hindi+EN+TE+TA dialogue every beat');
  ok(new Set(EPISODES.flatMap((e) => e.beats.map((b) => b.speaker))).size >= 3, 'human cast Aanya/Arjun/Maa');
  ok(EPISODES.every((e) => fs.existsSync('client/public' + e.scene)), 'photoreal scene files exist');
  ok(!JSON.stringify(EPISODES).match(/Sticku|Milo|stickman|cat story/i), 'no animal/stick shapes');
  ok(EP_SECONDS === 50 && beatAt(0) === 0 && beatAt(49) === 4, '50s episodes, beat timing');
  console.log(`cowatch_originals ${n}/${n} PASS (10 human drama episodes, 50 beats x4 languages)`);
})().catch((e) => { console.error(e); process.exit(1); });
