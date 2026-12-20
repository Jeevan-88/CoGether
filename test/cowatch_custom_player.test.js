const assert = require('assert'); const fs = require('fs');
const player = fs.readFileSync('client/src/modules/cowatch/components/CoWatchPlayer.jsx', 'utf8');
const hub = fs.readFileSync('client/src/modules/cowatch/CoWatchCinemaHub.jsx', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// YouTube chrome hidden as far as embed allows + shields
for (const p of ['controls=0', 'modestbranding=1', 'rel=0', 'disablekb=1', 'iv_load_policy=3', 'fs=0', 'cc_load_policy=0', 'enablejsapi=1'])
  ok(player.includes(p), `playerVar ${p}`);
ok(player.includes('cw-shield top') && player.includes('cw-shield bottom'), 'top/bottom shields');
ok(player.includes('youtube-nocookie.com'), 'nocookie embed');
// Own premium controls
for (const c of ['aria-label="Seek"', 'aria-label="Volume"', 'aria-label="Captions"',
  'aria-label="Playback speed"', 'aria-label="Quality"', 'aria-label="Spatial audio"',
  'aria-label="Picture in picture"', 'aria-label="Fullscreen"', 'Back 10 seconds'])
  ok(player.includes(c), c);
ok(player.includes('setPlaybackRate') && player.includes('setPlaybackQuality'), 'speed+quality API');
ok(player.includes("setOption?.('captions'"), 'captions via player API');
ok(player.includes('createStereoPanner'), 'spatial WebAudio pan');
ok(player.includes('requestPictureInPicture'), 'PiP');
// Download only where rights allow, honest disabled otherwise
ok(player.includes('downloadableUrl') && player.includes('public domain'), 'download rights gate');
ok(player.includes("Download not allowed by rights holder"), 'honest disabled download');
// Sync play/pause/seek to friend
ok(player.includes("onSync?.('play'") && player.includes("onSync?.('pause'") && player.includes("onSync?.('seek'"), 'sync emit');
ok(hub.includes('playerRef.current?.applySync'), 'sync apply');
ok(hub.includes('<CoWatchPlayer'), 'player used for every movie');
// Buttons in chat top, none over video
ok(hub.includes('cw2-chat-top') && hub.includes('Invite friend') && hub.includes('⛶ Fullscreen'), 'chat-top buttons');
ok(hub.includes('aria-label="Camera"') && hub.includes('aria-label="Mic"'), 'camera/mic in chat top');
ok(!hub.includes('cw2-syncbar') && !hub.includes('Sync play'), 'no sync buttons over video');
ok(!hub.includes("replace('controls=0', 'controls=1')"), 'live YT controls stay hidden');
ok(hub.includes('externalControls'), 'camera overlay external controls');
console.log(`cowatch_custom_player ${n}/${n}`);
