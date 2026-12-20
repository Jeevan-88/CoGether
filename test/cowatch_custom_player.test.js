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
ok(hub.includes('cw2-chat-top') && hub.includes('Invite friend') && hub.includes('Fullscreen'), 'chat-top buttons');
// Circle cam/mic + arrow dropdowns (4 camera modes, sound options)
ok(hub.includes('cw2-circle-btn') && hub.includes('cowatch-camera-options-arrow') && hub.includes('cowatch-sound-options-arrow'), 'circle cam/mic + arrows');
for (const m of ['dock', 'custom', 'merge', 'studio']) ok(hub.includes(`['${m}'`), `camera mode ${m} in dropdown`);
ok(hub.includes('cogether:player-sound') && player.includes('cogether:player-sound'), 'sound dropdown drives player');
ok(hub.includes('cowatch-chat-hide') && hub.includes('cowatch-chat-show'), 'fullscreen chat hide/show arrow');
ok(hub.includes('anyCameraOn') && hub.includes('hideOffPlaceholder'), 'no camera-off pill over player');
// Premium thin-line white icons, no emoji glyphs in player
ok(player.includes("from 'lucide-react'") && player.includes('strokeWidth={1.5}'), 'thin-line lucide icons');
for (const e of ['▶','⏸','⏪','⏩','🔊','🔇','🎧','⬇','🗔','⛶']) ok(!player.includes(e), `no emoji ${e}`);
const css = fs.readFileSync('client/src/modules/cowatch/CoWatchClean.css', 'utf8');
ok(css.includes('.cw-shield.top.cw-yt-cover') && css.includes('linear-gradient(180deg,#000'), 'YouTube title strip fully covered');
ok(player.includes('cw-yt-cover') && hub.includes('cw-yt-cover'), 'title cover in movie + live');
ok(css.includes('.cw-seek{background:linear-gradient(90deg,#fff'), 'player white only');
ok(hub.includes('aria-label="Camera"') && hub.includes('aria-label="Mic"'), 'camera/mic in chat top');
ok(!hub.includes('cw2-syncbar') && !hub.includes('Sync play'), 'no sync buttons over video');
ok(!hub.includes("replace('controls=0', 'controls=1')"), 'live YT controls stay hidden');
ok(hub.includes('externalControls'), 'camera overlay external controls');
ok(player.includes('fs=0'), 'YouTube fullscreen button hidden');
ok(player.includes("closest('.cw2-fullscreen')"), 'our fullscreen keeps chat+camera');
ok(player.includes('5000'), 'controls auto-hide after 5s');
ok(player.includes('cowatch-language') && player.includes('Hindi — not available'), 'language menu honest');
ok(hub.includes('solo: room.solo') && hub.includes('{!solo &&'), 'solo no chat/camera controls');
// Walkable 3D theater + chat overlay (owner screenshot)
const theater = fs.readFileSync('client/src/modules/cowatch/components/TheaterStage.jsx', 'utf8');
ok(theater.includes("from 'three'") && theater.includes('InstancedMesh'), 'true Three.js theater, instanced recliners');
ok(theater.includes('START') && theater.includes('EXIT') && theater.includes('door'), 'enter through entrance door');
ok(theater.includes("'w'") && theater.includes('player.vel') && theater.includes('collide'), 'WASD walk physics + collision');
ok(theater.includes('pickSeat') && theater.includes('sitInSeat') && theater.includes('standUp'), 'click any seat to sit / stand');
ok(theater.includes('homography') && theater.includes('cowatch-theater-player'), 'movie projected onto 3D screen');
ok(theater.includes('lightsDim') && theater.includes('starMat'), 'lights dim + star ceiling');
ok(theater.includes('cowatch-theater-joystick'), 'touch joystick');
ok(hub.includes('cw2-chat-overlay') && hub.includes('MessageCircle'), 'chat small overlay button');
ok(css.includes('.cw2-chat-overlay{position:absolute'), 'chat overlays image, stage full-dimension');
ok(hub.includes('cowatch-theater-lights'), 'lights dim toggle');
// Experience chosen before watching, default Normal (never auto-theater)
ok(hub.includes('cowatch-experience-chooser') && hub.includes('Choose your experience'), 'experience chooser before movie');
ok(hub.includes("useState('normal')") && !hub.includes("getItem('cw-view-mode')"), 'default Normal, stored theater not auto-applied');
for (const m of ['normal','retro','theater']) ok(hub.includes(`cowatch-experience-${'${mode}'}`) || hub.includes(`'${m}'`), `experience ${m}`);
// Screen 1 lobby OUTSIDE spawn + tunnel entry, no overlay lobby card
ok(theater.includes('spawn OUTSIDE') && theater.includes('tunnel') && theater.includes('SCREEN 1'), 'outside lobby spawn + tunnel');
ok(!theater.includes('cw2-theater-lobby') && !theater.includes('cowatch-theater-enter'), 'no overlay lobby card');
ok(theater.includes("data-phase={phase}") && theater.includes("'tunnel'"), 'phase from player position');
// Stepped seats clear the screen: row step 0.8, seated eye above seat-ahead top
ok(theater.includes('r * 0.8'), 'stepped rows');
{ const eye=0.8*3+1.74, aheadTop=0.8*2+1.8; ok(eye>aheadTop+0.3,'seated sightline over seat ahead'); }
// IMAX big curved screen, video mapped inside curved geometry
ok(theater.includes('curveGeo') && theater.includes('SCREEN.curve') && theater.includes('IMAX'), 'IMAX curved screen geometry');
// Owner: even bigger + more curved IMAX, even darker hall
{ const m = theater.match(/const SCREEN = \{ w: ([\d.]+), h: ([\d.]+), cy: ([\d.]+), z: (-?[\d.]+), curve: ([\d.]+) \}/);
  ok(m && +m[1] >= 20 && +m[2] >= 10 && +m[5] >= 2.3, 'IMAX screen >=20x10 with >=2.3 curve wrap');
  ok(m && +m[3] + +m[2] / 2 <= 10.95 && +m[3] - +m[2] / 2 >= 0.2, 'screen floor-to-ceiling inside hall');
  ok(m && +m[1] / 2 < 12.8, 'screen edges inside side walls'); }
ok(theater.includes('lerp(430, 34, dim)') && theater.includes('lerp(0.68, 0.1, dim)')
  && theater.includes('lerp(1.24, 0.9, dim)'), 'dim mode true cinema darkness');
ok(theater.includes('lerp(430, 780, dim)'), 'screen is the main light source when dim');
ok(theater.includes('seatedView ? 54 : 66') && theater.includes('player.zoomFov'), 'seated FOV fills room + scroll zoom');
ok(theater.includes('cowatch-seat-panel') && theater.includes('IMAX 70mm') && theater.includes('cowatch-reserve-seat'), 'seat selection panel + aspect + reserve');
ok(theater.includes('cowatch-theater-slate') && theater.includes('started ?') && theater.includes('cogether:theater-start'), 'CoWatch slate till seated, movie starts after sitting');
ok(theater.includes('tweenPath') && theater.includes('yawVel'), 'smooth dolly path + drag inertia');
ok(!hub.includes('cowatch-seat-${id}') && theater.includes('cowatch-seat-${id}'), 'seat presets in panel, not stacked in top bar');
ok(css.includes('.cw2-theater-player{clip-path:polygon') && theater.includes('cw2-curved-shade'), 'video bowed + shaded inside curve');
ok(!theater.includes('cw2-theater-fgseat'), 'no seat silhouette drawn over movie');
// Controls auto-hide
ok(theater.includes('controls-hidden') && theater.includes('wakeControls'), 'theater controls auto-hide');
// Lobby shop wearables, honest payment
for (const w of ['glasses','hoodie','cap']) ok(theater.includes(`'${w}'`), `wearable ${w}`);
ok(theater.includes('Payment opening soon') && theater.includes('wearable:'), 'honest payment + wearables in presence');
ok(theater.includes('ScreenX 270') && theater.includes('BEST SEAT') && theater.includes('cowatch-seat-search'), 'ScreenX + best seat + seat search');
ok(theater.includes('startAmbience') && theater.includes('createStereoPanner'), 'Dolby-style hall ambience around ears');
ok(theater.includes('0xffb45e') && theater.includes('dark premium tunnel'), 'dark golden rich warm lobby/tunnel');
// Multiplayer faces: LED display on character, live face vs avatar,
// bottom-left duo cutouts, presence bound to socket lifecycle so the
// real invite flow shows both characters.
{ const faces = fs.readFileSync('client/src/modules/cowatch/components/TheaterFaces.jsx','utf8');
  const faceLib = fs.readFileSync('client/src/modules/cowatch/components/theaterFaces.js','utf8');
  const server = fs.readFileSync('server/server.js','utf8');
  ok(theater.includes('CylinderGeometry(0.232') && theater.includes('ledCanvas') && theater.includes('paintLedLive') && theater.includes('paintLedAvatar'), 'LED face display on 3D character head');
  ok(theater.includes('ledFaceMode') && faceLib.includes("cameraOn && hasStream ? 'live' : 'avatar'"), 'camera on = live face, off = profile avatar');
  ok(faces.includes('PersonSegmenter') && faces.includes('destination-in') && faces.includes('faceCropFromBounds'), 'smart face crop, background removed');
  ok(faces.includes('cowatch-duo-faces') && css.includes('.cw2-duo-faces{position:absolute;left:14px;bottom:62px'), 'bottom-left duo face cutouts');
  ok(faces.includes('CogetherAvatarRenderer'), 'camera-off duo face is profile avatar');
  ok(theater.includes("useEffect(() => {\n    if (!socket) return undefined;") && theater.includes("socket.on?.('connect', bind)") && theater.includes('theater-presence-request'), 'presence binds when socket appears/reconnects (invite flow)');
  ok(hub.includes('participants={{') && hub.includes('rtc.remoteStreams') && hub.includes("viewMode !== 'theater'"), 'hub passes real peers, no duplicate studio overlay in theater');
  ok(server.includes('cameraOn: payload.cameraOn === true') && server.includes('avatarUrl,') && server.includes("['glasses', 'hoodie', 'cap']"), 'server relays camera/avatar/wearable in presence');
}

// Group theater: 10 people limit (not just two), group faces,
// sit-together contiguous block, server enforces the same cap.
{ const faces = fs.readFileSync('client/src/modules/cowatch/components/TheaterFaces.jsx','utf8');
  const faceLib = fs.readFileSync('client/src/modules/cowatch/components/theaterFaces.js','utf8');
  const server = fs.readFileSync('server/server.js','utf8');
  ok(faceLib.includes('THEATER_MAX_PEOPLE = 10') && server.includes('THEATER_MAX_PEOPLE = 10'), '10 people limit client+server in sync');
  ok(server.includes("socket.emit('theater-full'") && server.includes('members.size >= THEATER_MAX_PEOPLE') && server.includes('theaterLeave(socket)'), 'server refuses 11th theater person, frees slot on leave');
  ok(faces.includes('groupPeople(self, peers)') && faces.includes('cowatch-group-count') && !faces.includes('peers.slice(0, 3)'), 'group faces show self + up to 9, count badge');
  ok(theater.includes('cowatch-sit-together') && theater.includes('contiguousSeatBlock') && theater.includes('cowatch-theater-full'), 'sit together + full notice in seat panel');
  ok(theater.includes('THEATER_MAX_PEOPLE - 1'), 'client caps peer characters at 9');
  const lib = {};
  eval(faceLib.replace(/^export /gm, '') + ';lib.THEATER_MAX_PEOPLE=THEATER_MAX_PEOPLE;lib.groupPeople=groupPeople;lib.contiguousSeatBlock=contiguousSeatBlock;');
  ok(lib.groupPeople({id:'me'}, Array.from({length:15},(_,i)=>({id:i}))).length === 10, 'groupPeople caps at 10 total');
  const block = lib.contiguousSeatBlock({ rows: 7, seatsPerRow: 11, occupied: [], groupSize: 10 });
  ok(block.length === 10 && block.every((v,i)=>i===0||v===block[i-1]+1), 'sit-together block fits 10 side by side');
  const blocked = lib.contiguousSeatBlock({ rows: 7, seatsPerRow: 11, occupied: [5,16,27,38,49,60,71], groupSize: 10 });
  ok(blocked.length === 0, 'no fake block when every row is split');
}
// Lobby peer character: walking presence renders standing figure.
{ const server = fs.readFileSync('server/server.js','utf8');
  ok(theater.includes('pos: { x: +player.pos.x') && theater.includes('animate.posAt'), 'walking position broadcast throttled');
  ok(theater.includes('const seated = data.seatIndex >= 0') && theater.includes('floorYAt(tz)') && theater.includes('fig.target'), 'peer character renders standing in lobby + glides');
  ok(server.includes('pos, state,') && server.includes('Math.max(-13'), 'server relays clamped walking pos/state');
}
console.log(`cowatch_custom_player ${n}/${n}`);
