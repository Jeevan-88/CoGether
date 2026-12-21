import React, { useMemo, useRef, useState, useEffect } from 'react';
import { ArrowLeft, Check, ChevronDown, Headphones, Lightbulb, Link2, Maximize, MessageCircle, Mic, MicOff, Video, VideoOff, Volume2, VolumeX, X } from 'lucide-react';
import { useAuth } from '../../core/AuthContext.jsx';
import { useWebRTC } from '../../core/useWebRTC.js';
import { getSignalingUrl } from '../../core/signalingConfig.js';
import { YOUTUBE_LEGAL, ytPoster, ytPosterFallback } from './legalCatalog.js';
import { EXPANSION } from './catalogExpansion.js';
import DraggableCameraOverlay from '../coplay/components/DraggableCameraOverlay.jsx';
import ExtensionTokenPanel from './components/ExtensionTokenPanel.jsx';
import CoWatchPlayer from './components/CoWatchPlayer.jsx';
import ShortsFeed from './components/ShortsFeed.jsx';
import TheaterStage from './components/TheaterStage.jsx';
import { LIVE_CHANNELS, CHANNEL_GROUPS, channelById, seriesOf, parseTitle, displayName, fullDisplayTitle, liveEmbedUrl, liveFallbackUrl } from './liveChannels.js';
import { tmdbPoster } from './tmdb.js';
import { POKEMON_SEASONS, POKEMON_UNAVAILABLE, pokemonEpisodeMovie } from './pokemonCatalog.js';
import { CARTOON_SERIES, CARTOON_UNAVAILABLE, CARTOON_EPISODE_COUNT, POKEMON_OFFICIAL_ALTERNATES, cartoonEpisodeMovie } from './cartoonCatalog.js';
import './CoWatchClean.css';

// Clean CoWatch: poster shelf only. Legal sources only — official
// rights-holder YouTube embeds + public-domain archive films. Licensed
const classify = (m) => {
  const episodic = /\bEp \d|Marathon|S\d Ep/.test(m.title);
  if (m.language === 'Anime') return { ...m, types: episodic ? ['Anime', 'Series'] : ['Anime'],
    lang: m.title.includes('(Hindi)') ? 'Hindi' : 'Japanese' };
  if (m.language === 'Short') return { ...m, types: ['Short'], lang: 'English' };
  if (m.language === 'Cartoon') return { ...m, types: ['Cartoon', 'Series'], lang: 'English' };
  if (m.language === 'Classics') return { ...m, types: ['Movie'], lang: 'English', classic: true };
  return { ...m, types: ['Movie'], lang: m.language };
};
// Top content only: public-domain classics have weak 180px archive thumbs,
// so they are excluded from the shelf until HD posters exist.
const seen = new Set();
const ALL = [...YOUTUBE_LEGAL, ...EXPANSION].filter((m) => !seen.has(m.youtubeId) && seen.add(m.youtubeId)).map((m) => classify({ ...m, poster: ytPoster(m.youtubeId) }));
const TYPES = ['All', 'Movie', 'Anime', 'Cartoon', 'Series', 'Short'];
const LANGS = ['All', ...new Set(ALL.map((m) => m.lang))];
const GENRES = ['All', ...new Set(ALL.flatMap((m) => m.genres))];
// Trending = newest + big official titles first (no fake ratings/views).
const TRENDING = ALL.filter((m) => m.types.includes('Movie') || m.types.includes('Anime')).sort((a, b) => b.year - a.year).slice(0, 8);
const ROWS = [
  ['Trending Now', TRENDING],
  ['Action', ALL.filter((m) => m.genres.includes('Action'))],
  ['Anime', ALL.filter((m) => m.types.includes('Anime'))],
  ['Cartoons', ALL.filter((m) => m.types.includes('Cartoon'))],
  ['Telugu', ALL.filter((m) => m.lang === 'Telugu')],
  ['Hindi', ALL.filter((m) => m.lang === 'Hindi' && !m.types.includes('Anime'))],
  ['Comedy', ALL.filter((m) => m.genres.includes('Comedy'))],
  ['Romance', ALL.filter((m) => m.genres.includes('Romance'))],
  ['Classics', ALL.filter((m) => m.classic)],
].filter(([, list]) => list.length >= 3);

// A row scrolls inside its own section only: vertical wheel over a row
// moves that row sideways and never scrolls the page / rows below it,
// until the row reaches its end in that direction.
function RowScroll({ children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0) return;
      const next = Math.min(max, Math.max(0, el.scrollLeft + e.deltaY));
      if (next === el.scrollLeft) return; // at the end: let the page scroll
      e.preventDefault();
      el.scrollLeft = next;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  return <div className="cw2-rowscroll" ref={ref}>{children}</div>;
}

export default function CoWatchCinemaHub({ onBackToHome, onOpenProfile, onOpenAuth }) {
  const { user, profile, accessToken } = useAuth();
  const name = profile?.displayName || profile?.username || (user && !user.isGuest ? 'Member' : 'Guest');
  const [lang, setLang] = useState('All');
  const [type, setType] = useState('All');
  const [hero, setHero] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [genre, setGenre] = useState('All');
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState(null);
  const [room, setRoom] = useState(null); // {movie, code, solo}
  const [live, setLive] = useState(null);
  const [shorts, setShorts] = useState(false);
  const [section, setSection] = useState('movies'); // movies | live (Retro/Theater are viewing modes in the player)
  const [viewMode, setViewMode] = useState('normal'); // default Normal: experience is chosen before every movie, never auto-theater
  const [pending, setPending] = useState(null); // {kind:'room'|'live', movie?, channel?, code, solo} awaiting experience choice
  const [seat, setSeat] = useState(() => localStorage.getItem('cw-seat') || 'middle'); // front | middle | back
  const [pokeSeason, setPokeSeason] = useState(null);
  const [cartoonSeries, setCartoonSeries] = useState(null); // null=list, 'pokemon', or series object
  const [cartoonSeason, setCartoonSeason] = useState(null);
  const [pokeAlt, setPokeAlt] = useState(false);
  const [watched, setWatched] = useState(() => { try { return JSON.parse(localStorage.getItem('cw-pokemon-watched') || '[]'); } catch { return []; } });
  const [tmdb, setTmdb] = useState(null); // {channel, code, solo}
  const [copied, setCopied] = useState(false);
  const [camMenu, setCamMenu] = useState(false);
  const [soundMenu, setSoundMenu] = useState(false);
  const [camModeState, setCamModeState] = useState('studio');
  const [chatHidden, setChatHidden] = useState(true); // chat is a small overlay button, never a column
  const [seenMsgs, setSeenMsgs] = useState(0);
  const [lightsDim, setLightsDim] = useState(() => localStorage.getItem('cw-theater-lights') !== 'bright');
  const [soloUi, setSoloUi] = useState(true); // solo top-left overlay, auto-hides when idle
  const soloTimer = useRef(null);
  const wakeSolo = () => { setSoloUi(true); clearTimeout(soloTimer.current); soloTimer.current = setTimeout(() => setSoloUi(false), window.matchMedia('(pointer: coarse)').matches ? 9000 : 3500); };
  const holdSolo = () => { clearTimeout(soloTimer.current); setSoloUi(true); };
  useEffect(() => () => clearTimeout(soloTimer.current), []);
  const [soundVol, setSoundVol] = useState(90);
  const [soundMuted, setSoundMuted] = useState(false);
  const [spatialOn, setSpatialOn] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [myList, setMyList] = useState(() => { try { return JSON.parse(localStorage.getItem('cw-mylist') || '[]'); } catch { return []; } });
  const [continueWatching, setContinueWatching] = useState(() => { try { return JSON.parse(localStorage.getItem('cw-continue') || '[]'); } catch { return []; } });
  useEffect(() => { const on = () => setScrolled(window.scrollY > 24); on(); window.addEventListener('scroll', on, { passive: true }); return () => window.removeEventListener('scroll', on); }, []);
  const toggleList = (id) => setMyList((l) => { const n = l.includes(id) ? l.filter((x) => x !== id) : [id, ...l]; localStorage.setItem('cw-mylist', JSON.stringify(n)); return n; });
  const [chatInput, setChatInput] = useState('');
  const playerRef = useRef(null);
  const suppressRef = useRef(0);

  const params = new URLSearchParams(window.location.search);
  const inviteRoom = params.get('room');
  const inviteMovie = params.get('movie');
  const inviteChannel = params.get('channel');
  const inviteView = params.get('view'); // legacy retro links open Live in Retro viewing mode

  const activeCode = room && !room.solo ? room.code : live && !live.solo ? live.code : null;
  const rtc = useWebRTC(activeCode ? `cowatch-${activeCode}` : null, name,
    import.meta.env.VITE_SIGNALING_URL || getSignalingUrl(), { autoStartMedia: false });

  // Invite link: land straight in the room.
  useEffect(() => {
    if (inviteRoom && inviteMovie && !room) {
      let movie = ALL.find((m) => m.id === inviteMovie);
      if (!movie) { // cartoon episode invite (not in main shelf)
        for (const series of CARTOON_SERIES) for (const season of series.seasons) {
          const i = season.episodes.findIndex(([id]) => `yt-${id}` === inviteMovie);
          if (i >= 0) movie = cartoonEpisodeMovie(series, season, season.episodes[i], i);
        }
      }
      if (movie) setPending({ kind: 'room', movie, code: inviteRoom.replace(/^cowatch-/, ''), solo: false });
    }
    if (inviteRoom && inviteChannel && !live) {
      const channel = channelById(inviteChannel);
      if (channel) setPending({ kind: 'live', channel, code: inviteRoom.replace(/^cowatch-/, ''), solo: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtering = lang !== 'All' || type !== 'All' || genre !== 'All' || q.trim() !== '';
  // Cartoon = list of cartoon series (oval cards). Pokémon is one oval in
  // that list; clicking it opens its seasons. No Pokémon top button.
  const cartoonQuery = q.trim().toLowerCase();
  const showCartoons = type === 'Cartoon' || CARTOON_SERIES.some((x) => x.name.toLowerCase().includes(cartoonQuery) && cartoonQuery.length > 2) || /pok[e\u00e9]mon/.test(cartoonQuery);
  const cartoonList = CARTOON_SERIES.filter((x) =>
    (lang === 'All' || x.langs.includes(lang)) &&
    (!cartoonQuery || type === 'Cartoon' && !cartoonQuery || x.name.toLowerCase().includes(cartoonQuery)));
  const showPokemonCard = (lang === 'All' || lang === 'English') && (!cartoonQuery || /pok[e\u00e9]mon/.test(cartoonQuery));
  const openCartoon = () => {
    setSection('movies'); setType('Cartoon'); setLang('All'); setGenre('All'); setQ('');
    setCartoonSeries(null); setCartoonSeason(null); setPokeSeason(null); setPokeAlt(false);
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  };
  const markWatched = (id) => { const next = [...new Set([...watched, id])]; setWatched(next); localStorage.setItem('cw-pokemon-watched', JSON.stringify(next)); };
  const items = useMemo(() => ALL.filter((m) =>
    (lang === 'All' || m.lang === lang) &&
    (type === 'All' || m.types.includes(type)) &&
    (genre === 'All' || m.genres.includes(genre)) &&
    m.title.toLowerCase().includes(q.toLowerCase())), [lang, type, genre, q]);
  useEffect(() => {
    if (heroPaused || filtering || detail || room) return;
    const t = setInterval(() => setHero((h) => (h + 1) % TRENDING.length), 5000);
    return () => clearInterval(t);
  }, [heroPaused, filtering, detail, room]);

  useEffect(() => { setTmdb(null); if (detail) tmdbPoster(detail.title, detail.year).then(setTmdb); }, [detail]);
  const openRoom = (movie, solo) => {
    setContinueWatching((l) => { const n = [movie.id, ...l.filter((x) => x !== movie.id)].slice(0, 12); localStorage.setItem('cw-continue', JSON.stringify(n)); return n; });
    const code = Math.random().toString(36).slice(2, 8);
    setDetail(null);
    setPending({ kind: 'room', movie, code, solo });
  };
  const inviteLink = room ? `${window.location.origin}/?mode=cowatch&room=${room.code}&movie=${room.movie.id}` : '';

  // Playback sync (play/pause/seek only — no media proxying, no DRM).
  const emit = (action, currentTime) => {
    if (room?.solo || Date.now() < suppressRef.current) return;
    rtc.sendVideoSync?.({ action, currentTime, isPlaying: action === 'play', url: room.movie.youtubeId || room.movie.streamUrl });
  };
  useEffect(() => {
    const p = rtc.videoSyncPayload;
    if (!p) return;
    if (p.action === 'channel' && live && !live.solo) {
      const ch = channelById(p.url);
      if (ch && ch.id !== live.channel.id) setLive({ ...live, channel: ch });
      return;
    }
    if (!room) return;
    suppressRef.current = Date.now() + 1200;
    playerRef.current?.applySync(p.action, p.currentTime || 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rtc.videoSyncPayload]);

  const openLive = (channel, solo) => {
    const code = Math.random().toString(36).slice(2, 8);
    setPending({ kind: 'live', channel, code, solo });
  };
  // Experience is chosen before watching, every time. Default is
  // Normal - nobody is dropped straight into the theater.
  // Theater is landscape-only on phones: entering it (a tap, so a
  // user gesture) tries fullscreen + landscape orientation lock.
  // Failure is fine — TheaterStage shows a rotate prompt in portrait.
  const tryLandscapeTheater = () => {
    if (!window.matchMedia('(orientation: portrait) and (pointer: coarse)').matches) return;
    (async () => {
      try {
        const el = document.querySelector('.cw2-fullscreen') || document.documentElement;
        if (!document.fullscreenElement) await el.requestFullscreen?.();
        await window.screen?.orientation?.lock?.('landscape');
      } catch { /* orientation lock unsupported (iOS) */ }
    })();
  };
  const startExperience = (mode) => {
    if (!pending) return;
    if (mode === 'theater') tryLandscapeTheater();
    setViewMode(mode); localStorage.removeItem('cw-view-mode');
    if (pending.kind === 'room') {
      setRoom({ movie: pending.movie, code: pending.code, solo: pending.solo });
      if (!pending.solo) window.history.pushState({}, '', `?mode=cowatch&room=${pending.code}&movie=${pending.movie.id}`);
    } else {
      setLive({ channel: pending.channel, code: pending.code, solo: pending.solo });
      if (!pending.solo) window.history.pushState({}, '', `?mode=cowatch&room=${pending.code}&channel=${pending.channel.id}&view=live`);
    }
    setPending(null); wakeSolo();
  };
  const chooseViewMode = (mode) => { if (mode === 'theater') tryLandscapeTheater(); setViewMode(mode); };
  const chooseSeat = (next) => {
    setSeat(next); localStorage.setItem('cw-seat', next);
    // Theatrical sound per seat: front = loud + wide spatial, back = softer.
    const conf = { front: { volume: 100, spatial: true }, middle: { volume: 85, spatial: true }, back: { volume: 62, spatial: false } }[next];
    setSoundVol(conf.volume); setSpatialOn(conf.spatial);
    window.dispatchEvent(new CustomEvent('cogether:player-sound', { detail: conf }));
    window.dispatchEvent(new CustomEvent('cogether:theater-seat', { detail: { tier: next } }));
  };
  const viewModePicker = (
    <div className="cw2-viewmodes" role="group" aria-label="Viewing mode">
      {[['normal', 'Normal'], ['retro', 'Retro TV'], ['theater', 'Theater 3D']].map(([mode, label]) => (
        <button key={mode} type="button" data-testid={`cowatch-view-${mode}`}
          className={viewMode === mode ? 'on' : ''} aria-pressed={viewMode === mode}
          onClick={() => chooseViewMode(mode)}>{label}</button>
      ))}
      {viewMode === 'theater' && (
        <span className="cw2-seats" role="group" aria-label="Theater options">
          <button type="button" data-testid="cowatch-theater-lights" aria-pressed={lightsDim}
            className={lightsDim ? 'on' : ''} title="Dim the theater lights"
            onClick={() => { const next = !lightsDim; setLightsDim(next); localStorage.setItem('cw-theater-lights', next ? 'dim' : 'bright'); }}>
            <Lightbulb size={13} strokeWidth={1.5} /> {lightsDim ? 'Lights dim' : 'Lights bright'}
          </button>
        </span>
      )}
    </div>
  );
  // Normal = fullscreen player. Retro = player on the CRT in the
  // nostalgic room photo. Theater = player on the cinema screen in an
  // ultra-realistic 3D theater; seat changes zoom/perspective + sound.
  const viewingStage = (content) => {
    if (viewMode === 'retro') return (
      <div className="cw2-viewstage retro" data-testid="cowatch-stage-retro">
        <img src="/cowatch/retro-room.webp" alt="1990s Indian living room with CRT TV" />
        <div className="cw2-view-screen retro-screen">{content}</div>
      </div>
    );
    if (viewMode === 'theater') return (
      <TheaterStage seat={seat} lightsDim={lightsDim} title={room ? fullDisplayTitle(room.movie) : live ? live.channel.name : 'Now Showing'}
        socket={activeCode ? rtc.socket : null} selfName={name}
        avatarConfig={profile?.avatarConfig || profile?.avatar_config || null}
        participants={{
          multiplayer: Boolean(activeCode),
          self: { name, stream: rtc.localStream, cameraOn: Boolean(rtc.cameraEnabled && rtc.localStream),
            micOn: Boolean(rtc.micEnabled && rtc.localStream),
            avatarUrl: profile?.avatarUrl || profile?.avatar_url || null,
            avatarConfig: profile?.avatarConfig || profile?.avatar_config || null },
          peers: Object.entries(rtc.remoteStreams || {}).map(([id, peer]) => ({
            id, name: peer?.username || 'Friend', stream: peer?.stream,
            cameraOn: Boolean(peer?.cameraEnabled && peer?.stream),
            micOn: Boolean(peer?.micEnabled),
          })),
        }}
        onSeatPick={(tier) => { if (tier !== seat) chooseSeat(tier); }}>{content}</TheaterStage>
    );
    return content;
  };
  const switchChannel = (channel) => {
    setLive((l) => (l ? { ...l, channel } : l));
    if (live && !live.solo) rtc.sendVideoSync?.({ action: 'channel', url: channel.id, currentTime: 0, isPlaying: true });
  };
  // Chat panel carries every room button at its top — Invite,
  // Fullscreen, and CoPlay-style circle Camera / Mic icons, each with
  // a small arrow below it opening its options dropdown — so nothing
  // floats over the video.
  const anyCameraOn = Boolean((rtc.cameraEnabled && rtc.localStream)
    || Object.values(rtc.remoteStreams || {}).some((peer) => peer?.cameraEnabled));
  const camMode = (mode) => { setCamModeState(mode); window.dispatchEvent(new CustomEvent('cogether:camera-options', { detail: { mode } })); };
  const camSize = (preset) => window.dispatchEvent(new CustomEvent('cogether:camera-options', { detail: { preset } }));
  const playerSound = (detail) => window.dispatchEvent(new CustomEvent('cogether:player-sound', { detail }));
  const roomButtons = ({ backLabel, onBack, title, sub, invite, extra, solo }) => (
    <div className="cw2-chat-top">
      <div className="cw2-chat-title">
        <button className="cw2-btn ghost cw2-back-btn" onClick={onBack} aria-label={backLabel.replace(/^← /, 'Back to ')}>
          <ArrowLeft size={15} strokeWidth={1.5} />{backLabel.replace(/^← /, '')}
        </button>
        <b>{title}</b>
      </div>
      {sub && <span className="cw2-chat-sub">{sub}</span>}
      <div className="cw2-chat-actions">
        {invite && (
          <button className="cw2-btn ghost cw2-invite-btn" aria-label={copied ? 'Link copied' : 'Invite friend'} onClick={async () => {
            // Mobile <-> PC: share sheet on phones (WhatsApp etc.),
            // clipboard on desktop; the link opens the same room anywhere.
            try {
              if (navigator.share) await navigator.share({ title: 'CoWatch together', text: 'Join my CoWatch room', url: invite });
              else await navigator.clipboard?.writeText(invite);
              setCopied(true);
            } catch { /* share sheet dismissed */ }
          }}>
            {copied ? <Check size={14} strokeWidth={1.5} /> : <Link2 size={14} strokeWidth={1.5} />}
            {copied ? 'Link copied' : 'Invite friend'}
          </button>
        )}
        <button className="cw2-btn ghost cw2-invite-btn" aria-label="Fullscreen"
          onClick={async () => {
            try {
              await document.querySelector('.cw2-fullscreen')?.requestFullscreen?.();
              // Phones: fill the display in landscape for movie/theater.
              await window.screen?.orientation?.lock?.('landscape').catch(() => {});
            } catch { /* fullscreen unavailable (e.g. iPhone Safari) */ }
          }}>
          <Maximize size={14} strokeWidth={1.5} />Fullscreen
        </button>
        {extra}
      </div>
      {!solo && <div className="cw2-av-row">
        <span className="cw2-live-state">{rtc.connected ? '● Live' : '○ Connecting…'}</span>
        <span className="cw2-av-cluster">
          <button type="button" data-testid="cowatch-toggle-camera"
            className={`cw2-circle-btn ${rtc.cameraEnabled && rtc.localStream ? 'is-on' : ''}`}
            aria-label="Camera" aria-pressed={Boolean(rtc.cameraEnabled && rtc.localStream)}
            title={rtc.cameraEnabled && rtc.localStream ? 'Turn camera off' : 'Turn camera on'}
            onClick={() => (rtc.localStream ? rtc.toggleCamera?.() : rtc.startMedia?.())}>
            {rtc.cameraEnabled && rtc.localStream
              ? <Video size={17} strokeWidth={1.5} /> : <VideoOff size={17} strokeWidth={1.5} />}
          </button>
          <button type="button" className="cw2-av-arrow" data-testid="cowatch-camera-options-arrow"
            aria-label="Camera options" aria-expanded={camMenu} title="Camera options"
            onClick={() => { setCamMenu((v) => !v); setSoundMenu(false); }}>
            <ChevronDown size={13} strokeWidth={1.5} />
          </button>
          {camMenu && (
            <span className="cw2-av-dropdown" role="group" aria-label="Camera modes">
              {[['dock', 'Dock'], ['custom', 'Move'], ['merge', 'Merge'], ['studio', 'Studio']].map(([mode, label]) => (
                <button key={mode} type="button" data-testid={`cowatch-camera-mode-${mode}`}
                  className={camModeState === mode ? 'is-active' : ''} aria-pressed={camModeState === mode}
                  onClick={() => camMode(mode)}>{label}</button>
              ))}
              <span className="cw2-av-dropdown-row">
                {['S', 'M', 'L'].map((size) => (
                  <button key={size} type="button" aria-label={`Camera size ${size}`}
                    onClick={() => camSize(size)}>{size}</button>
                ))}
              </span>
            </span>
          )}
        </span>
        <span className="cw2-av-cluster">
          <button type="button" data-testid="cowatch-toggle-mic"
            className={`cw2-circle-btn ${rtc.micEnabled && rtc.localStream ? 'is-on' : ''}`}
            aria-label="Mic" aria-pressed={Boolean(rtc.micEnabled && rtc.localStream)}
            title={rtc.micEnabled && rtc.localStream ? 'Mute microphone' : 'Unmute microphone'}
            onClick={() => (rtc.localStream ? rtc.toggleMic?.() : rtc.startMedia?.())}>
            {rtc.micEnabled && rtc.localStream
              ? <Mic size={17} strokeWidth={1.5} /> : <MicOff size={17} strokeWidth={1.5} />}
          </button>
          <button type="button" className="cw2-av-arrow" data-testid="cowatch-sound-options-arrow"
            aria-label="Sound options" aria-expanded={soundMenu} title="Sound options"
            onClick={() => { setSoundMenu((v) => !v); setCamMenu(false); }}>
            <ChevronDown size={13} strokeWidth={1.5} />
          </button>
          {soundMenu && (
            <span className="cw2-av-dropdown cw2-sound-dropdown" role="group" aria-label="Sound options">
              <span className="cw2-sound-row">
                <button type="button" aria-label={soundMuted ? 'Unmute movie sound' : 'Mute movie sound'}
                  aria-pressed={soundMuted}
                  onClick={() => { const next = !soundMuted; setSoundMuted(next); playerSound({ muted: next }); }}>
                  {soundMuted ? <VolumeX size={16} strokeWidth={1.5} /> : <Volume2 size={16} strokeWidth={1.5} />}
                </button>
                <input type="range" min="0" max="100" value={soundMuted ? 0 : soundVol}
                  aria-label="Movie volume"
                  onChange={(e) => { const v = Number(e.target.value); setSoundVol(v); setSoundMuted(v === 0); playerSound({ volume: v }); }} />
              </span>
              <button type="button" className={spatialOn ? 'is-active' : ''} aria-pressed={spatialOn}
                onClick={() => { const next = !spatialOn; setSpatialOn(next); playerSound({ spatial: next }); }}>
                <Headphones size={15} strokeWidth={1.5} /> Spatial audio
              </button>
              <button type="button" aria-pressed={Boolean(rtc.micEnabled && rtc.localStream)}
                onClick={() => (rtc.localStream ? rtc.toggleMic?.() : rtc.startMedia?.())}>
                {rtc.micEnabled && rtc.localStream
                  ? <Mic size={15} strokeWidth={1.5} /> : <MicOff size={15} strokeWidth={1.5} />}
                {rtc.micEnabled && rtc.localStream ? ' Mic on' : ' Mic off'}
              </button>
            </span>
          )}
        </span>
      </div>}
    </div>
  );
  // Small auto-hide overlay bar (solo + together): stage underneath is
  // always full-dimension; nothing here ever resizes the screen.
  const overlayBar = (header, extra = null, testId = 'cowatch-room-bar') => (
    <div className={`cw2-solo-bar ${soloUi ? 'show' : 'hide'}`} data-testid={testId}
      onMouseEnter={holdSolo} onMouseLeave={wakeSolo} onFocus={holdSolo} onBlur={wakeSolo}>
      {header}{viewModePicker}{extra}
    </div>
  );
  const soloBar = (header, extra = null) => overlayBar(header, extra, 'cowatch-solo-bar');
  const unread = Math.max(0, (rtc.chatMessages || []).length - seenMsgs);
  const chatPanel = () => (chatHidden ? (
    <button type="button" className="cw2-chat-show" data-testid="cowatch-chat-show"
      aria-label="Show chat" title="Show chat"
      onClick={() => { setChatHidden(false); setSeenMsgs((rtc.chatMessages || []).length); }}>
      <MessageCircle size={16} strokeWidth={1.5} /> Chat
      {unread > 0 && <em className="cw2-chat-badge">{unread}</em>}
    </button>
  ) : (
    <div className="cw2-chat cw2-chat-overlay">
      <div className="cw2-chat-head">
        <b className="cw2-chat-label">Chat</b>
        <span className="cw2-live-state">{rtc.connected ? '● Live' : '○ Connecting…'}</span>
        <button type="button" className="cw2-chat-hide" data-testid="cowatch-chat-hide"
          aria-label="Hide chat" title="Hide chat"
          onClick={() => { setChatHidden(true); setSeenMsgs((rtc.chatMessages || []).length); }}>
          <X size={15} strokeWidth={1.5} />
        </button>
      </div>
      <div className="cw2-msgs">
        {(rtc.chatMessages || []).map((msg, i) => (
          <p key={msg.id || i}><b>{msg.username || msg.sender || 'Friend'}:</b> {msg.text || msg.message}</p>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); if (chatInput.trim()) { rtc.sendChatMessage?.(chatInput.trim()); setChatInput(''); } }}>
        <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Message…" />
        <button className="cw2-btn" type="submit">Send</button>
      </form>
    </div>
  ));
  // No overlay (and no camera-off pill over the player) until a camera
  // is actually on — mic-only / camera-off shows nothing over the film.
  const cameraOverlay = anyCameraOn && viewMode !== 'theater' && ( // theater has its own duo face cutouts
    <DraggableCameraOverlay initialMode="studio" externalControls localStream={rtc.localStream}
      remoteStreams={rtc.remoteStreams} currentUsername={name}
      micEnabled={rtc.micEnabled} cameraEnabled={rtc.cameraEnabled}
      onToggleMic={rtc.toggleMic} onToggleCamera={rtc.toggleCamera}
      mediaError={rtc.mediaError} mediaState={rtc.mediaState}
      onRequestCamera={() => rtc.startMedia?.()} socket={rtc.socket} hideOffPlaceholder />
  );

  if (pending) {
    const title = pending.kind === 'room' ? fullDisplayTitle(pending.movie) : pending.channel.name;
    const poster = pending.kind === 'room' ? pending.movie.poster : null;
    const options = [
      ['normal', 'Normal', 'Full screen, just the movie', poster],
      ['retro', 'Retro TV', 'Old CRT room, nostalgic', '/cowatch/retro-room.webp'],
      ['theater', 'Theater 3D', 'Lobby, tunnel, pick your seat', '/cowatch/theater-room.webp'],
    ];
    return (
      <div className="cw2 cw2-experience" data-testid="cowatch-experience-chooser">
        {poster && <img className="cw2-experience-bg" src={poster} alt="" onError={ytPosterFallback} />}
        <div className="cw2-experience-shade" />
        <div className="cw2-experience-box">
          <span className="cw2-experience-kicker">{pending.solo ? 'Solo' : 'Watch together'}</span>
          <h1>{title}</h1>
          <p>Choose your experience</p>
          <div className="cw2-experience-grid">
            {options.map(([mode, label, sub, img]) => (
              <button key={mode} type="button" className="cw2-experience-card"
                data-testid={`cowatch-experience-${mode}`}
                onClick={() => startExperience(mode)}>
                {img ? <img src={img} alt="" onError={ytPosterFallback} /> : <span className="cw2-experience-blank" />}
                <b>{label}</b><span>{sub}</span>
              </button>
            ))}
          </div>
          <button type="button" className="cw2-btn ghost" onClick={() => setPending(null)}>Back</button>
        </div>
      </div>
    );
  }

  if (live) {
    const liveInvite = `${window.location.origin}/?mode=cowatch&room=${live.code}&channel=${live.channel.id}&view=live`;
    const header = roomButtons({
      backLabel: '← Live TV', onBack: () => { setLive(null); setSection('live'); },
      title: `CH ${live.channel.num} · ${live.channel.name}`,
      sub: `🔴 LIVE · ${live.channel.group} · ${live.channel.lang} · ${live.channel.rights}`,
      invite: live.solo ? null : liveInvite, solo: live.solo,
    });
    const channelList = (
      <div className="cw2-chat-channels" role="menu" aria-label="Live channels">
        {LIVE_CHANNELS.map((c) => (
          <button key={c.id} className={c.id === live.channel.id ? 'on' : ''} onClick={() => switchChannel(c)}>
            <em>{c.num}</em>{c.name}<i>● LIVE</i></button>
        ))}
        <p>Not starting? <a href={liveFallbackUrl(live.channel)} target="_blank" rel="noreferrer">open current live on YouTube</a></p>
      </div>
    );
    const livePlayer = (
      <div className="cw2-live-frame">
        <iframe key={live.channel.id} title={live.channel.name}
          allow="autoplay; encrypted-media; fullscreen" allowFullScreen
          src={liveEmbedUrl(live.channel)} />
        <div className="cw-shield top cw-yt-cover" aria-hidden="true" />
        <div className="cw-shield bottom cw-yt-cover" aria-hidden="true" />
      </div>
    );
    return (
      <div className="cw2 cw2-fullscreen" onMouseMove={wakeSolo} onTouchStart={wakeSolo}>
        <div className="cw2-full-stage">
          {viewingStage(livePlayer)}
        </div>
        {live.solo ? soloBar(header, channelList) : overlayBar(header, channelList)}
        {!live.solo && chatPanel()}
        {!live.solo && cameraOverlay}
      </div>
    );
  }
  if (room) {
    const m = room.movie;
    const parsed = parseTitle(m.title);
    const header = roomButtons({
      backLabel: '← Movies', onBack: () => setRoom(null),
      title: `${parsed.name}${parsed.episodeLabel ? ` · ${parsed.episodeLabel}` : ''}`,
      sub: `${fullDisplayTitle(m)} · ${m.rights}`,
      invite: room.solo ? null : inviteLink, solo: room.solo,
    });
    return (
      <div className="cw2 cw2-fullscreen" onMouseMove={wakeSolo} onTouchStart={wakeSolo}>
        <div className="cw2-room solo">
          <div className="cw2-stage">
            {viewingStage(<CoWatchPlayer ref={playerRef} movie={m} title={fullDisplayTitle(m)}
              onSync={room.solo ? undefined : emit} />)}
          </div>
        </div>
        {room.solo ? soloBar(header) : overlayBar(header)}
        {!room.solo && chatPanel()}
        {!room.solo && cameraOverlay}
      </div>
    );
  }

  if (shorts) {
    const list = ALL.filter((m) => m.types.includes('Short')).sort((a, b) => (b.vertical || 0) - (a.vertical || 0));
    return <ShortsFeed shorts={list} onExit={() => setShorts(false)}
      onWatch={(m) => { setShorts(false); openRoom(m, false); }} />;
  }
  if (detail) {
    return (
      <div className="cw2"><div className="cw2-main"><div className="cw2-detail">
        <button className="cw2-btn ghost" onClick={() => setDetail(null)}>← All movies</button>
        <h1 style={{ margin: '14px 0 4px' }}>{displayName(detail)}</h1>
        <p style={{ color: '#bbb', marginTop: 0 }}>{parseTitle(detail.title).episodeLabel && <>{parseTitle(detail.title).episodeLabel} · </>}{detail.year} · {detail.types.join(' / ')} · {detail.lang} · {detail.genres.join(', ')}</p>
        <img src={tmdb?.poster || detail.poster} alt={fullDisplayTitle(detail)} onError={ytPosterFallback} />
        {(tmdb?.overview || detail.synopsis) && <p>{tmdb?.overview || detail.synopsis}</p>}
        <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
          <button className="cw2-btn red" onClick={() => openRoom(detail, false)}>Watch with friend</button>
          <button className="cw2-btn" onClick={() => openRoom(detail, true)}>Solo</button>
        </div>
        <p style={{ color: '#aaa', fontSize: 13 }}>{detail.rights} · free</p>
        {(() => { const ser = seriesOf(ALL, detail); return ser && (
          <div className="cw2-eps"><h2>{ser.title} — Seasons & Episodes</h2>
            {Object.entries(ser.seasons).map(([sNum, eps]) => (
              <div key={sNum}><h3>Season {sNum}</h3><div className="cw2-epgrid">
                {eps.map((ep, i) => (
                  <button key={ep.id} className="cw2-ep" onClick={() => setDetail(ep)}>
                    <img src={ep.poster} alt={ep.title} loading="lazy" onError={ytPosterFallback} />
                    <div><span className="cw2-epnum">{ep.episode || i + 1}</span><b>{ep.label}</b><span>{displayName(ep)} · {ep.lang}</span></div>
                  </button>
                ))}
              </div></div>
            ))}
          </div>); })()}
      </div></div></div>
    );
  }

  const count = (fn) => ALL.filter(fn).length;
  const card = (m) => (
    <article key={m.id} className="cw2-card" onClick={() => setDetail(m)}>
      <img src={m.poster} alt={m.title} loading="lazy" onError={ytPosterFallback} />
      <div className="cw2-card-meta"><b>{displayName(m)}</b><span>{parseTitle(m.title).episodeLabel || `${m.year} · ${m.types[0]}`} · {m.lang}</span><span className="cw2-chip">FREE</span></div>
      <div className="cw2-card-preview">
        <b>{fullDisplayTitle(m)}</b><span>{m.year} · {m.lang} · {m.genres.join(' · ')}</span>
        <div className="cw2-card-actions">
          <button aria-label={`Watch ${m.title} with friend`} onClick={(e) => { e.stopPropagation(); openRoom(m, false); }}>▶</button>
          <button aria-label={`${myList.includes(m.id) ? 'Remove' : 'Add'} ${m.title} ${myList.includes(m.id) ? 'from' : 'to'} My List`} onClick={(e) => { e.stopPropagation(); toggleList(m.id); }}>{myList.includes(m.id) ? '✓' : '+'}</button>
          <button aria-label={`More info ${m.title}`} onClick={(e) => { e.stopPropagation(); setDetail(m); }}>⌄</button>
        </div>
      </div>
    </article>
  );
  const top10 = TRENDING.concat(ALL.filter((m) => !TRENDING.includes(m))).slice(0, 10);
  const continueList = continueWatching.map((id) => ALL.find((m) => m.id === id)).filter(Boolean);
  const myListMovies = myList.map((id) => ALL.find((m) => m.id === id)).filter(Boolean);
  const heroMovie = TRENDING[hero % TRENDING.length];
  return (
    <div className="cw2">
      <aside className="cw2-side">
        <div className="cw2-logo">Co<b>Watch</b></div>
        <div className="cw2-side-group">
          <h4>SECTIONS</h4>
          <button className={`cw2-cat ${section === 'movies' ? 'on' : ''}`} onClick={() => setSection('movies')}>🎬 Movies & Series</button>
          <button className={`cw2-cat ${section === 'live' ? 'on' : ''}`} onClick={() => setSection('live')}>🔴 Live TV<em>{LIVE_CHANNELS.length}</em></button>
          <button className="cw2-cat" onClick={() => setShorts(true)}>▶ Shorts</button>
          <button className={`cw2-cat ${type === 'Cartoon' && section === 'movies' ? 'on' : ''}`} data-testid="cowatch-nav-cartoon" onClick={openCartoon}>🧸 Cartoon<em>{CARTOON_SERIES.length + 1}</em></button>
        </div>
        <div className="cw2-side-group">
          <h4>CHANNELS</h4>
          {CHANNEL_GROUPS.map((g) => (
            <button key={g} className={`cw2-cat ${section === 'live' ? 'on' : ''}`} onClick={() => setSection('live')}>
              Live · {g}<em>{LIVE_CHANNELS.filter((c) => c.group === g).length}</em></button>
          ))}
        </div>
        {section === 'movies' && <>
        <div className="cw2-side-group">
          <h4>TYPE</h4>
          {TYPES.map((t) => <button key={t} className={`cw2-cat ${type === t ? 'on' : ''}`} onClick={() => { setType(t); setCartoonSeries(null); setCartoonSeason(null); setPokeSeason(null); setPokeAlt(false); }}>{t === 'All' ? 'All Types' : t}<em>{t === 'All' ? ALL.length : count((m) => m.types.includes(t))}</em></button>)}
        </div>
        <div className="cw2-side-group">
          <h4>LANGUAGE</h4>
          {LANGS.map((l) => <button key={l} className={`cw2-cat ${lang === l ? 'on' : ''}`} onClick={() => setLang(l)}>{l === 'All' ? 'All Languages' : l}<em>{l === 'All' ? ALL.length : count((m) => m.lang === l)}</em></button>)}
        </div>
        <div className="cw2-side-group">
          <h4>GENRE</h4>
          {GENRES.map((g) => <button key={g} className={`cw2-cat ${genre === g ? 'on' : ''}`} onClick={() => setGenre(g)}>{g === 'All' ? 'All Genres' : g}<em>{g === 'All' ? ALL.length : count((m) => m.genres.includes(g))}</em></button>)}
        </div>
        </>}
        {section !== 'movies' && (
        <div className="cw2-side-group">
          <h4>LIVE CHANNELS</h4>
          {LIVE_CHANNELS.map((c) => (
            <button key={c.id} className="cw2-cat" onClick={() => openLive(c, false)}>
              {c.num}. {c.name}<em>LIVE</em></button>
          ))}
        </div>
        )}
        <div className="cw2-side-group">
          <h4>YOU</h4>
          <button className="cw2-cat" onClick={onOpenProfile}>{name}</button>
          <button className="cw2-cat" onClick={onBackToHome}>← Home</button>
        </div>
      </aside>
      <main className="cw2-main">
        <div className={`cw2-top cw2-nav ${scrolled ? "scrolled" : ""}`}>
          <span className="cw2-nav-logo">Co<b>Watch</b></span>
          <input className="cw2-search" placeholder="Search movies, cartoons, anime…" value={q} onChange={(e) => setQ(e.target.value)} />
          <nav className="cw2-sections" aria-label="CoWatch sections">
            <button className={section === 'movies' ? 'on' : ''} onClick={() => setSection('movies')}>Movies</button>
            <button className={section === 'live' ? 'on' : ''} onClick={() => setSection('live')}>🔴 Live TV</button>
            <button onClick={() => setShorts(true)}>▶ Shorts</button>
            <button className={type === 'Cartoon' && section === 'movies' ? 'on' : ''} data-testid="cowatch-topnav-cartoon" onClick={openCartoon}>🧸 Cartoon</button>
          </nav>
        </div>
        {section === 'live' && (
          <section className="cw2-section-page" aria-label="Live TV">
            <h1><i className="cw2-live-dot" /> Live TV</h1>
            <p>Real channels, live now. Watch alone or invite a friend — fullscreen, with chat and camera.</p>
            {CHANNEL_GROUPS.map((g) => (
              <div key={g} className="cw2-live-group"><h2>{g}</h2>
                <div className="cw2-live-grid">
                  {LIVE_CHANNELS.filter((c) => c.group === g).map((c) => (
                    <article key={c.id} className="cw2-live-card">
                      <span className="cw2-live-badge">● LIVE</span>
                      <b>{c.num}. {c.name}</b><span>{c.lang} · {c.group}</span>
                      <div>
                        <button className="cw2-btn red" onClick={() => openLive(c, false)}>Watch with friend</button>
                        <button className="cw2-btn ghost" onClick={() => openLive(c, true)}>Solo</button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}
        {section === 'movies' && !filtering && (
          <section className="cw2-hero" onMouseEnter={() => setHeroPaused(true)} onMouseLeave={() => setHeroPaused(false)}>
            <img key={heroMovie.id} src={heroMovie.poster} alt={heroMovie.title} onError={ytPosterFallback} />
            <div className="cw2-hero-shade" />
            <div className="cw2-hero-copy">
              <span className="cw2-hero-tag">🔥 #{hero + 1} in Trending Today</span>
              <h1>{displayName(heroMovie)}</h1>
              <p>{parseTitle(heroMovie.title).episodeLabel && <>{parseTitle(heroMovie.title).episodeLabel} · </>}{heroMovie.year} · {heroMovie.types.join(' / ')} · {heroMovie.lang} · {heroMovie.genres.join(', ')}</p>
              <div className="cw2-hero-btns">
                <button className="cw2-btn red" onClick={() => openRoom(heroMovie, false)}>▶ Watch with friend</button>
                <button className="cw2-btn ghost" onClick={() => openRoom(heroMovie, true)}>Solo</button>
                <button className="cw2-btn ghost" onClick={() => setDetail(heroMovie)}>ⓘ More info</button>
                <button className="cw2-btn ghost" onClick={() => toggleList(heroMovie.id)}>{myList.includes(heroMovie.id) ? '✓ My List' : '+ My List'}</button>
              </div>
            </div>
            <button className="cw2-hero-arrow left" aria-label="Previous trending" onClick={() => setHero((hero - 1 + TRENDING.length) % TRENDING.length)}>‹</button>
            <button className="cw2-hero-arrow right" aria-label="Next trending" onClick={() => setHero((hero + 1) % TRENDING.length)}>›</button>
            <div className="cw2-dots">{TRENDING.map((m, i) => <button key={m.id} aria-label={`Trending ${i + 1}`} className={i === hero ? 'on' : ''} onClick={() => setHero(i)} />)}</div>
          </section>
        )}
        {section !== 'movies' ? null : filtering ? (
          <>
            {showCartoons && (
              <section className="cw2-pokemon" aria-label="Cartoons">
                {!cartoonSeries && (<>
                  <h2 className="cw2-rowtitle">🧸 Cartoons</h2>
                  <p className="cw2-pokemon-note">{CARTOON_SERIES.length + 1} cartoon series · {CARTOON_EPISODE_COUNT + 460} official episodes · English, Hindi, Telugu. Tap a cartoon, then a season.</p>
                  <div className="cw2-pokemon-seasons">
                    {showPokemonCard && (
                      <button type="button" className="cw2-pokemon-card" data-testid="cartoon-pokemon"
                        onClick={() => { setCartoonSeries('pokemon'); setPokeSeason(null); setPokeAlt(false); }}>
                        <img src={`https://i.ytimg.com/vi/${POKEMON_SEASONS[0].episodes[0][1]}/maxresdefault.jpg`} alt="Pokémon" loading="lazy" onError={ytPosterFallback} />
                        <span className="cw2-pokemon-card-copy"><b>⚡ Pokémon</b><span>Seasons 1–9 · 460 episodes · English</span></span>
                      </button>
                    )}
                    {cartoonList.map((series) => {
                      const first = series.seasons[0].episodes[0];
                      const count = series.seasons.reduce((n, x) => n + x.episodes.length, 0);
                      return (
                        <button key={series.id} type="button" className="cw2-pokemon-card" data-testid={`cartoon-${series.id}`}
                          onClick={() => { setCartoonSeries(series); setCartoonSeason(null); }}>
                          <img src={`https://i.ytimg.com/vi/${first[0]}/maxresdefault.jpg`} alt={series.name} loading="lazy" onError={ytPosterFallback} />
                          <span className="cw2-pokemon-card-copy"><b>{series.name}</b><span>{series.langs} · {count} episodes · {series.seasons.map((x) => x.label).join(' · ')}</span></span>
                        </button>
                      );
                    })}
                    {!cartoonQuery && CARTOON_UNAVAILABLE.map((u) => (
                      <div key={u.id} className="cw2-pokemon-card unavailable" aria-label={`${u.name} not legally free on YouTube`}>
                        <span className="cw2-pokemon-card-copy"><b>{u.name}</b><span>{u.langs} · {u.note}</span></span>
                      </div>
                    ))}
                  </div>
                </>)}
                {cartoonSeries === 'pokemon' && (<>
                  <button className="cw2-btn ghost" onClick={() => { setCartoonSeries(null); setPokeSeason(null); setPokeAlt(false); }}>← All cartoons</button>
                  <h2 className="cw2-rowtitle">⚡ Pokémon — Seasons 1–9</h2>
                  <p className="cw2-pokemon-note">Exact official episodes · Pokémon TV YouTube · English. Some Pokémon TV uploads are region-restricted by YouTube in India — the Official Pokémon channel episodes below are separate official uploads. No geo-bypass; if YouTube blocks your region, that episode cannot play here.</p>
                  {!pokeSeason && !pokeAlt ? (
                    <div className="cw2-pokemon-seasons">
                      <button type="button" className="cw2-pokemon-card" data-testid="pokemon-official-channel" onClick={() => setPokeAlt(true)}>
                        <img src={`https://i.ytimg.com/vi/${POKEMON_OFFICIAL_ALTERNATES[0][0]}/maxresdefault.jpg`} alt="Official Pokémon channel episodes" loading="lazy" onError={ytPosterFallback} />
                        <span className="cw2-pokemon-card-copy"><b>Official Pokémon Channel</b><span>Full episodes · XY, Sun &amp; Moon, Journeys, Horizons · English</span></span>
                      </button>
                      {POKEMON_SEASONS.map((season) => {
                        const first = season.episodes[0];
                        const done = season.episodes.filter(([ep]) => watched.includes(`pokemon-s${season.season}e${ep}`)).length;
                        return (
                          <button key={season.season} type="button" className="cw2-pokemon-card"
                            data-testid={`pokemon-season-${season.season}`}
                            onClick={() => setPokeSeason(season)}>
                            <img src={`https://i.ytimg.com/vi/${first[1]}/maxresdefault.jpg`} alt={`Pokémon Season ${season.season} ${season.name}`} loading="lazy" onError={ytPosterFallback} />
                            <span className="cw2-pokemon-card-copy">
                              <b>Season {season.season} · {season.name}</b>
                              <span>{season.region} region · {season.year} · {season.episodes.length} episodes{done ? ` · ${done} watched ✓` : ''}</span>
                            </span>
                          </button>
                        );
                      })}
                      {POKEMON_UNAVAILABLE.map((n) => (
                        <div key={n} className="cw2-pokemon-card unavailable" aria-label={`Pokémon Season ${n} not legally free yet`}>
                          <span className="cw2-pokemon-card-copy"><b>Season {n}</b><span>Not legally free on official YouTube yet</span></span>
                        </div>
                      ))}
                    </div>
                  ) : pokeAlt ? (
                    <div className="cw2-pokemon-episodes">
                      <button className="cw2-btn ghost" onClick={() => setPokeAlt(false)}>← All Pokémon seasons</button>
                      <h3>Official Pokémon Channel <span>(full episodes)</span></h3>
                      <div className="cw2-pokemon-epgrid">
                        {POKEMON_OFFICIAL_ALTERNATES.map(([id, title], i) => {
                          const movie = { id: `yt-${id}`, title: `Pokémon · ${title}`, year: 2024, types: ['Cartoon', 'Series'], lang: 'English', language: 'Cartoon', genres: ['Kids', 'Adventure'], youtubeId: id, channel: 'The Official Pokémon YouTube channel', rights: 'Official Pokémon YouTube', poster: `https://i.ytimg.com/vi/${id}/maxresdefault.jpg` };
                          const isWatched = watched.includes(movie.id);
                          return (
                            <button key={id} type="button" className={`cw2-pokemon-ep ${isWatched ? 'watched' : ''}`} title={title}
                              onClick={() => { markWatched(movie.id); openRoom(movie, false); }}>
                              <span className="cw2-pokemon-epnum">{isWatched ? '✓' : i + 1}</span>
                              <span className="cw2-pokemon-eptitle">{title}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="cw2-pokemon-episodes">
                      <button className="cw2-btn ghost" onClick={() => setPokeSeason(null)}>← All Pokémon seasons</button>
                      <h3>Season {pokeSeason.season} · {pokeSeason.name} <span>({pokeSeason.region} region)</span></h3>
                      <div className="cw2-pokemon-epgrid">
                        {pokeSeason.episodes.map((tuple) => {
                          const movie = pokemonEpisodeMovie(pokeSeason, tuple);
                          const isWatched = watched.includes(movie.id);
                          return (
                            <button key={movie.id} type="button" className={`cw2-pokemon-ep ${isWatched ? 'watched' : ''}`}
                              data-testid={`pokemon-ep-${tuple[0]}`}
                              aria-label={`Watch Pokémon Season ${pokeSeason.season} Episode ${tuple[0]} ${tuple[2]}${isWatched ? ' (watched)' : ''}`}
                              title={tuple[2]}
                              onClick={() => { markWatched(movie.id); openRoom(movie, false); }}>
                              <span className="cw2-pokemon-epnum">{isWatched ? '✓' : tuple[0]}</span>
                              <span className="cw2-pokemon-eptitle">{tuple[2]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>)}
                {cartoonSeries && cartoonSeries !== 'pokemon' && (<>
                  <button className="cw2-btn ghost" onClick={() => { setCartoonSeries(null); setCartoonSeason(null); }}>← All cartoons</button>
                  <h2 className="cw2-rowtitle">{cartoonSeries.name}</h2>
                  <p className="cw2-pokemon-note">Official episodes · {cartoonSeries.langs}. Tap a season, then an episode.</p>
                  {!cartoonSeason ? (
                    <div className="cw2-pokemon-seasons">
                      {cartoonSeries.seasons.map((season) => (
                        <button key={season.label} type="button" className="cw2-pokemon-card" data-testid={`cartoon-season-${season.lang.toLowerCase()}`}
                          onClick={() => setCartoonSeason(season)}>
                          <img src={`https://i.ytimg.com/vi/${season.episodes[0][0]}/maxresdefault.jpg`} alt={`${cartoonSeries.name} ${season.label}`} loading="lazy" onError={ytPosterFallback} />
                          <span className="cw2-pokemon-card-copy"><b>{season.label}</b><span>{season.lang} · {season.episodes.length} episodes · official {season.episodes[0][2]}</span></span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="cw2-pokemon-episodes">
                      <button className="cw2-btn ghost" onClick={() => setCartoonSeason(null)}>← {cartoonSeries.name} seasons</button>
                      <h3>{cartoonSeason.label} <span>({cartoonSeason.lang})</span></h3>
                      <div className="cw2-pokemon-epgrid">
                        {cartoonSeason.episodes.map((tuple, i) => {
                          const movie = cartoonEpisodeMovie(cartoonSeries, cartoonSeason, tuple, i);
                          const isWatched = watched.includes(movie.id);
                          return (
                            <button key={movie.id} type="button" className={`cw2-pokemon-ep ${isWatched ? 'watched' : ''}`} title={tuple[1]}
                              data-testid={`cartoon-ep-${i + 1}`}
                              onClick={() => { markWatched(movie.id); openRoom(movie, false); }}>
                              <span className="cw2-pokemon-epnum">{isWatched ? '✓' : i + 1}</span>
                              <span className="cw2-pokemon-eptitle">{tuple[1]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>)}
              </section>
            )}
            {!showCartoons && (<>
            <h2 className="cw2-rowtitle cw2-filter-title">{`${items.length} result${items.length === 1 ? '' : 's'}${type !== 'All' ? ` · ${type}` : ''}${lang !== 'All' ? ` · ${lang}` : ''}${genre !== 'All' ? ` · ${genre}` : ''}`}</h2>
            <div className="cw2-grid">{items.map(card)}{items.length === 0 && <p>No movies found.</p>}</div>
            </>)}
          </>
        ) : <>
          {continueList.length > 0 && <section className="cw2-row"><h2 className="cw2-rowtitle">Continue Watching</h2><RowScroll>{continueList.map(card)}</RowScroll></section>}
          {myListMovies.length > 0 && <section className="cw2-row"><h2 className="cw2-rowtitle">My List</h2><RowScroll>{myListMovies.map(card)}</RowScroll></section>}
          <section className="cw2-row cw2-top10"><h2 className="cw2-rowtitle">Top 10 Today</h2><RowScroll>{top10.map((m, i) => <div key={m.id} className="cw2-top10-item"><span className="cw2-top10-num" aria-hidden="true">{i + 1}</span>{card(m)}</div>)}</RowScroll></section>
          {ROWS.map(([title, list]) => (
          <section key={title} className="cw2-row">
            <h2 className="cw2-rowtitle">{title}</h2>
            <RowScroll>{list.map(card)}</RowScroll>
          </section>
          ))}
        </>}
        {section === 'movies' && <div className="cw2-ext">
          <b>Watch your own streaming together</b>
          <p>Use the CoGether extension on your own account — it only syncs play / pause / seek. No DRM bypass.</p>
          <ExtensionTokenPanel accessToken={accessToken} isGuest={!user || user.isGuest} onOpenAuth={onOpenAuth} />
        </div>}
      </main>
    </div>
  );
}
