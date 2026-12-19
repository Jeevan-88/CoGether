/** CoPlay detail + play modes: 1 big image, Solo / Play together
 *  (Together vs Multiplayer choice), type label, mode into room route. */
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const detail = read('client/src/modules/coplay/components/AppleGameDetail.jsx');
const detailCss = read('client/src/modules/coplay/components/AppleGameDetail.css');
const hub = read('client/src/modules/coplay/CoPlayGamesHub.jsx');
let p = 0, f = 0; const t = (n, c) => { c ? p++ : (f++, console.log('FAIL', n)); };

// Detail page: exactly one hero image, no thumbnail row / excess sections.
t('one hero image', (detail.match(/<img/g) || []).length === 1 && detail.includes('game-detail-hero'));
t('no 4-thumbnail row', !detail.includes('game-detail-thumbs') && !detailCss.includes('game-detail-thumbs'));
t('no cinematic/editorial excess', !/apple-cinematic|apple-editorial|howToPlay|features/.test(detail));
t('small description (first sentence)', detail.includes("split(/(?<=[.!?])\\s/)[0]"));
t('game type label', detail.includes('game-detail-type') && detail.includes('getGameTypeLabel(game)'));

// Buttons pass solo | together | multiplayer; Play together opens the choice.
t('Solo button passes solo', detail.includes('data-play-mode="solo"') && detail.includes('launch(PlayMode.SOLO)'));
t('Play together button', detail.includes('Play together') && detail.includes('aria-expanded={showRoomChoice}'));
t('Together choice', detail.includes('data-play-mode="together"') && detail.includes('launch(PlayMode.TOGETHER)'));
t('Multiplayer choice', detail.includes('data-play-mode="multiplayer"') && detail.includes('launch(PlayMode.MULTIPLAYER)'));
t('mode passed to hub', detail.includes('onLaunchPlay(game, playMode)'));

// Hub: mode into room route query, invite room code preserved.
t('hub normalizes mode', hub.includes('const playMode = normalizePlayMode(mode)'));
t('hub room url with play', hub.includes('buildCoPlayRoomUrl(arenaRoomCode, gameId, playMode)'));
t('hub reads ?play= on invite load', hub.includes("get('play')"));
t('hub passes initialPlayMode to player', hub.includes('initialPlayMode={arenaPlayMode}'));
t('solo maps to SINGLE_PLAYER', hub.includes("arenaPlayMode === PlayMode.SOLO ? 'SINGLE_PLAYER' : 'CHALLENGE'"));
t('capability stamped on featured games', hub.includes('Object.assign(game, GAME_PLAY_MODES[game.id])'));

(async () => {
  const schema = await import(path.join(root, 'client/src/modules/coplay/gameSchema.js'));
  const featured = hub.match(/FEATURED_GAME_IDS = \[([^\]]+)\]/)[1]
    .match(/'([^']+)'/g).map((s) => s.slice(1, -1));
  t('exactly 7 quality games', featured.length === 7);
  for (const id of featured) {
    const cap = schema.GAME_PLAY_MODES[id];
    t(`${id} has mode capability`, Boolean(cap));
    t(`${id} offers solo+together+multiplayer`,
      cap && ['solo', 'together', 'multiplayer'].every((m) => cap.playModes.includes(m)));
    t(`${id} type label`, ['Single-player', 'Together', 'Multiplayer'].includes(schema.getGameTypeLabel(id)));
  }
  t('normalize legacy numeric', schema.normalizePlayMode(1) === 'solo'
    && schema.normalizePlayMode(2) === 'together' && schema.normalizePlayMode(3) === 'multiplayer');
  t('normalize junk falls back', schema.normalizePlayMode('bogus') === 'solo');
  t('room url shape', schema.buildCoPlayRoomUrl('duel-ABC', 'metro-rush', 'multiplayer')
    === '/room/duel-ABC?mode=coplay&game=metro-rush&play=multiplayer');
  t('room url solo', schema.buildCoPlayRoomUrl('duel-ABC', 'pen-fight-3d', 'solo')
    === '/room/duel-ABC?mode=coplay&game=pen-fight-3d&play=solo');
  // Owner cleanup: detail fits screen, leaderboard/invite popups white,
  // featured games seeded (no leaderboard 404), join entry visible.
  const lb = read('client/src/modules/coplay/components/LeaderboardModal.jsx');
  const lbCss = read('client/src/modules/coplay/components/LeaderboardModal.css');
  const hubSrc = hub;
  const seed = read('packages/database/migrations/025_coplay_featured_games.sql');
  t('detail hero compact full-bleed', /height:min\(46vh,430px\)/.test(detailCss)
    && /border:0/.test(detailCss) && /scale\(1.14\)/.test(detailCss));
  t('leaderboard honest local fallback, no raw HTTP', /loadSoloProgress/.test(lb)
    && /Your best on this device/.test(lb) && !/ShieldAlert/.test(lb));
  t('leaderboard white/yellow/red Fredoka', /background:#fff/.test(lbCss)
    && /#ffe500/.test(lbCss) && /#c8102e/.test(lbCss) && /Fredoka/.test(lbCss));
  t('featured games seeded for leaderboard', ['metro-rush','pen-fight-3d','penguin-knockout',
    'seven-stones','lantern-dash','monsoon-circuit','kindred-elements'].every((id) => seed.includes(id)));
  t('no dead duplicate invite modal', !fs.existsSync(path.join(root, 'client/src/modules/coplay/components/PlayWithFriendModal.jsx')));
  t('hub join link/code entry', /hub-join-input/.test(hubSrc) && /parseInviteLink/.test(hubSrc));
  console.log(`coplay_modes_detail: ${p} passed, ${f} failed`);
  process.exit(f ? 1 : 0);
})();
