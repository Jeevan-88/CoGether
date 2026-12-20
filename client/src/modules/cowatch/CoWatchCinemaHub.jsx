import React, { useMemo, useRef, useState, useEffect } from 'react';
import { useAuth } from '../../core/AuthContext.jsx';
import { useWebRTC } from '../../core/useWebRTC.js';
import { getSignalingUrl } from '../../core/signalingConfig.js';
import { YOUTUBE_LEGAL, ytPoster, ytPosterFallback } from './legalCatalog.js';
import { EXPANSION } from './catalogExpansion.js';
import DraggableCameraOverlay from '../coplay/components/DraggableCameraOverlay.jsx';
import ExtensionTokenPanel from './components/ExtensionTokenPanel.jsx';
import RetroTV from './components/RetroTV.jsx';
import { LIVE_CHANNELS, CHANNEL_GROUPS, channelById, seriesOf, parseTitle, displayName, fullDisplayTitle, liveEmbedUrl, liveFallbackUrl } from './liveChannels.js';
import { tmdbPoster } from './tmdb.js';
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
  const [section, setSection] = useState('movies'); // movies | live | retro — separate sections
  const [tmdb, setTmdb] = useState(null); // {channel, code, solo}
  const [copied, setCopied] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [myList, setMyList] = useState(() => { try { return JSON.parse(localStorage.getItem('cw-mylist') || '[]'); } catch { return []; } });
  const [continueWatching, setContinueWatching] = useState(() => { try { return JSON.parse(localStorage.getItem('cw-continue') || '[]'); } catch { return []; } });
  useEffect(() => { const on = () => setScrolled(window.scrollY > 24); on(); window.addEventListener('scroll', on, { passive: true }); return () => window.removeEventListener('scroll', on); }, []);
  const toggleList = (id) => setMyList((l) => { const n = l.includes(id) ? l.filter((x) => x !== id) : [id, ...l]; localStorage.setItem('cw-mylist', JSON.stringify(n)); return n; });
  const [chatInput, setChatInput] = useState('');
  const videoRef = useRef(null);
  const ytRef = useRef(null);
  const suppressRef = useRef(0);

  const params = new URLSearchParams(window.location.search);
  const inviteRoom = params.get('room');
  const inviteMovie = params.get('movie');
  const inviteChannel = params.get('channel');
  const inviteView = params.get('view'); // live (modern fullscreen) | retro

  const activeCode = room && !room.solo ? room.code : live && !live.solo ? live.code : null;
  const rtc = useWebRTC(activeCode ? `cowatch-${activeCode}` : null, name,
    import.meta.env.VITE_SIGNALING_URL || getSignalingUrl(), { autoStartMedia: false });

  // Invite link: land straight in the room.
  useEffect(() => {
    if (inviteRoom && inviteMovie && !room) {
      const movie = ALL.find((m) => m.id === inviteMovie);
      if (movie) setRoom({ movie, code: inviteRoom.replace(/^cowatch-/, ''), solo: false });
    }
    if (inviteRoom && inviteChannel && !live) {
      const channel = channelById(inviteChannel);
      if (channel) setLive({ channel, code: inviteRoom.replace(/^cowatch-/, ''), solo: false, mode: inviteView === 'retro' ? 'retro' : 'live' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtering = lang !== 'All' || type !== 'All' || genre !== 'All' || q.trim() !== '';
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
    setRoom({ movie, code, solo });
    if (!solo) window.history.pushState({}, '', `?mode=cowatch&room=${code}&movie=${movie.id}`);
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
    if (videoRef.current) {
      if (Math.abs(videoRef.current.currentTime - (p.currentTime || 0)) > 2) videoRef.current.currentTime = p.currentTime || 0;
      if (p.action === 'play') videoRef.current.play().catch(() => {});
      if (p.action === 'pause') videoRef.current.pause();
    }
    const cmd = (func, args = []) => ytRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func, args }), 'https://www.youtube.com');
    if (p.action === 'seek') cmd('seekTo', [p.currentTime || 0, true]);
    if (p.action === 'play') { cmd('seekTo', [p.currentTime || 0, true]); cmd('playVideo'); }
    if (p.action === 'pause') cmd('pauseVideo');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rtc.videoSyncPayload]);

  const openLive = (channel, solo, mode = 'live') => {
    const code = Math.random().toString(36).slice(2, 8);
    setLive({ channel, code, solo, mode });
    if (!solo) window.history.pushState({}, '', `?mode=cowatch&room=${code}&channel=${channel.id}&view=${mode}`);
  };
  const switchChannel = (channel) => {
    setLive((l) => (l ? { ...l, channel } : l));
    if (live && !live.solo) rtc.sendVideoSync?.({ action: 'channel', url: channel.id, currentTime: 0, isPlaying: true });
  };
  if (live) {
    const chat = (
      <div className="cw2-chat">
        <b>Chat</b>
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
    );
    if (live.mode !== 'retro') {
      // Live TV: modern fullscreen player, edge-to-edge (not the retro room).
      return (
        <div className="cw2 cw2-fullscreen">
          {!live.solo && chat}
          <div className="cw2-full-stage">
            <iframe key={live.channel.id} title={live.channel.name}
              allow="autoplay; encrypted-media; fullscreen" allowFullScreen
              src={liveEmbedUrl(live.channel).replace('controls=0', 'controls=1')} />
            <div className="cw2-full-top">
              <button className="cw2-btn ghost" onClick={() => { setLive(null); setSection('live'); }}>← Live TV</button>
              <b><i className="cw2-live-dot" /> CH {live.channel.num} · {live.channel.name}</b>
              <span>{live.channel.group} · {live.channel.lang}</span>
              {!live.solo && <button className="cw2-btn ghost" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/?mode=cowatch&room=${live.code}&channel=${live.channel.id}&view=live`); setCopied(true); }}>{copied ? '✓ Link copied' : 'Invite friend'}</button>}
              <button className="cw2-btn ghost" onClick={() => setLive({ ...live, mode: 'retro' })}>📺 Retro TV</button>
            </div>
            <div className="cw2-full-channels" role="menu" aria-label="Live channels">
              {LIVE_CHANNELS.map((c) => (
                <button key={c.id} className={c.id === live.channel.id ? 'on' : ''} onClick={() => switchChannel(c)}>
                  <em>{c.num}</em>{c.name}<i>● LIVE</i></button>
              ))}
            </div>
            <p className="cw2-full-note">🔴 LIVE · {live.channel.rights}. Not starting? <a href={liveFallbackUrl(live.channel)} target="_blank" rel="noreferrer">open current live on YouTube</a></p>
          </div>
          {!live.solo && (
            <DraggableCameraOverlay initialMode="studio" localStream={rtc.localStream}
              remoteStreams={rtc.remoteStreams} currentUsername={name}
              micEnabled={rtc.micEnabled} cameraEnabled={rtc.cameraEnabled}
              onToggleMic={rtc.toggleMic} onToggleCamera={rtc.toggleCamera}
              mediaError={rtc.mediaError} mediaState={rtc.mediaState}
              onRequestCamera={() => rtc.startMedia?.()} socket={rtc.socket} />
          )}
        </div>
      );
    }
    return (
      <div className="cw2"><div className="cw2-main">
        <RetroTV channel={live.channel} solo={live.solo} chat={chat}
          onChannel={switchChannel} onExit={() => { setLive(null); setSection('retro'); }}
          connected={rtc.connected}
          inviteLink={`${window.location.origin}/?mode=cowatch&room=${live.code}&channel=${live.channel.id}&view=retro`} />
        {!live.solo && (
          <DraggableCameraOverlay initialMode="studio" localStream={rtc.localStream}
            remoteStreams={rtc.remoteStreams} currentUsername={name}
            micEnabled={rtc.micEnabled} cameraEnabled={rtc.cameraEnabled}
            onToggleMic={rtc.toggleMic} onToggleCamera={rtc.toggleCamera}
            mediaError={rtc.mediaError} mediaState={rtc.mediaState}
            onRequestCamera={() => rtc.startMedia?.()} socket={rtc.socket} />
        )}
      </div></div>
    );
  }
  if (room) {
    const m = room.movie;
    const parsed = parseTitle(m.title);
    return (
      <div className="cw2 cw2-fullscreen">
        <div className="cw2-full-top cw2-room-top">
          <button className="cw2-btn ghost" onClick={() => setRoom(null)}>← Movies</button>
          <b>{parsed.name}{parsed.episodeLabel && <span> · {parsed.episodeLabel}</span>}</b>
          {!room.solo && <>
            <button className="cw2-btn ghost" onClick={() => { navigator.clipboard?.writeText(inviteLink); setCopied(true); }}>
              {copied ? '✓ Link copied' : 'Invite friend'}</button>
            <span>{rtc.connected ? '● Live' : '○ Connecting…'}</span>
          </>}
          <button className="cw2-btn ghost" onClick={() => document.querySelector('.cw2-room')?.requestFullscreen?.()}>⛶ Fullscreen</button>
        </div>
        <div className={`cw2-room ${room.solo ? "solo" : ""}`}>
          <div className="cw2-stage">
            {m.youtubeId ? (
              <iframe ref={ytRef} title={fullDisplayTitle(m)} allow="autoplay; encrypted-media; fullscreen" allowFullScreen
                src={`https://www.youtube-nocookie.com/embed/${m.youtubeId}?enablejsapi=1&rel=0&vq=hd1080&modestbranding=1&iv_load_policy=3&playsinline=1`} />
            ) : (
              <video ref={videoRef} src={m.streamUrl} controls preload="auto" playsInline
                onPlay={(e) => emit('play', e.target.currentTime)}
                onPause={(e) => emit('pause', e.target.currentTime)}
                onSeeked={(e) => emit('seek', e.target.currentTime)} />
            )}
            {m.youtubeId && !room.solo && (
              <div className="cw2-syncbar">
                <button className="cw2-btn ghost" onClick={() => emit('play', 0)}>▶ Sync play</button>
                <button className="cw2-btn ghost" onClick={() => emit('pause', 0)}>⏸ Sync pause</button>
              </div>
            )}
            <p className="cw2-full-note">{fullDisplayTitle(m)} · {m.rights}</p>
          </div>
          {!room.solo && (
            <div className="cw2-chat">
              <b>Chat</b>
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
          )}
        </div>
        {!room.solo && (
          <DraggableCameraOverlay initialMode="studio" localStream={rtc.localStream}
            remoteStreams={rtc.remoteStreams} currentUsername={name}
            micEnabled={rtc.micEnabled} cameraEnabled={rtc.cameraEnabled}
            onToggleMic={rtc.toggleMic} onToggleCamera={rtc.toggleCamera}
            mediaError={rtc.mediaError} mediaState={rtc.mediaState}
            onRequestCamera={() => rtc.startMedia?.()} socket={rtc.socket} />
        )}
      </div>
    );
  }

  if (shorts) {
    const list = ALL.filter((m) => m.types.includes('Short')).sort((a, b) => (b.vertical || 0) - (a.vertical || 0));
    return (
      <div className="cw2-shorts">
        <button className="cw2-btn ghost cw2-shorts-exit" onClick={() => setShorts(false)}>← CoWatch</button>
        {list.map((m) => (
          <section key={m.id} className="cw2-short">
            <iframe title={m.title} allow="autoplay; encrypted-media" allowFullScreen loading="lazy"
              src={`https://www.youtube-nocookie.com/embed/${m.youtubeId}?autoplay=0&mute=1&loop=1&playlist=${m.youtubeId}&controls=0&modestbranding=1&rel=0&playsinline=1&vq=hd1080`} />
            <div className="cw2-short-copy"><b>{m.title}</b><span>{m.channel} · free</span>
              <button className="cw2-btn red" onClick={() => { setShorts(false); openRoom(m, false); }}>Watch with friend</button></div>
          </section>
        ))}
        {list.length === 0 && <p style={{ color: '#fff', padding: 40 }}>Shorts coming soon.</p>}
      </div>
    );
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
          <button className={`cw2-cat ${section === 'retro' ? 'on' : ''}`} onClick={() => setSection('retro')}>📺 Retro TV</button>
          <button className="cw2-cat" onClick={() => setShorts(true)}>▶ Shorts</button>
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
          {TYPES.map((t) => <button key={t} className={`cw2-cat ${type === t ? 'on' : ''}`} onClick={() => setType(t)}>{t === 'All' ? 'All Types' : t}<em>{t === 'All' ? ALL.length : count((m) => m.types.includes(t))}</em></button>)}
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
          <h4>{section === 'live' ? 'LIVE CHANNELS' : 'RETRO CHANNELS'}</h4>
          {LIVE_CHANNELS.map((c) => (
            <button key={c.id} className="cw2-cat" onClick={() => openLive(c, false, section)}>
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
          <input className="cw2-search" placeholder="Search movies, anime, series…" value={q} onChange={(e) => setQ(e.target.value)} />
          <nav className="cw2-sections" aria-label="CoWatch sections">
            <button className={section === 'movies' ? 'on' : ''} onClick={() => setSection('movies')}>Movies</button>
            <button className={section === 'live' ? 'on' : ''} onClick={() => setSection('live')}>🔴 Live TV</button>
            <button className={section === 'retro' ? 'on' : ''} onClick={() => setSection('retro')}>📺 Retro TV</button>
            <button onClick={() => setShorts(true)}>▶ Shorts</button>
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
                        <button className="cw2-btn red" onClick={() => openLive(c, false, 'live')}>Watch with friend</button>
                        <button className="cw2-btn ghost" onClick={() => openLive(c, true, 'live')}>Solo</button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}
        {section === 'retro' && (
          <section className="cw2-section-page cw2-retro-page" aria-label="Retro TV">
            <div className="cw2-retro-hero">
              <img src="/cowatch/retro-room.webp" alt="1990s Indian living room with CRT TV" />
              <div className="cw2-retro-hero-copy">
                <h1>📺 Retro TV</h1>
                <p>Childhood mode: CRT room, plastic remote, channel surfing. Same live channels, nostalgic screen.</p>
                <div>
                  <button className="cw2-btn red" onClick={() => openLive(LIVE_CHANNELS[0], false, 'retro')}>Enter with friend</button>
                  <button className="cw2-btn ghost" onClick={() => openLive(LIVE_CHANNELS[0], true, 'retro')}>Enter solo</button>
                </div>
              </div>
            </div>
            <h2>Pick a channel</h2>
            <div className="cw2-live-grid">
              {LIVE_CHANNELS.map((c) => (
                <article key={c.id} className="cw2-live-card retro">
                  <span className="cw2-live-badge">CH {c.num}</span>
                  <b>{c.name}</b><span>{c.lang} · {c.group}</span>
                  <div><button className="cw2-btn ghost" onClick={() => openLive(c, false, 'retro')}>Watch on Retro TV</button></div>
                </article>
              ))}
            </div>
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
            <h2 className="cw2-rowtitle">{items.length} result{items.length === 1 ? '' : 's'}{type !== 'All' ? ` · ${type}` : ''}{lang !== 'All' ? ` · ${lang}` : ''}{genre !== 'All' ? ` · ${genre}` : ''}</h2>
            <div className="cw2-grid">{items.map(card)}{items.length === 0 && <p>No movies found.</p>}</div>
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
