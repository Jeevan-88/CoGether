import React, { useMemo, useRef, useState, useEffect } from 'react';
import { useAuth } from '../../core/AuthContext.jsx';
import { useWebRTC } from '../../core/useWebRTC.js';
import { getSignalingUrl } from '../../core/signalingConfig.js';
import { MOVIE_CATALOG } from './movieCatalog.js';
import { YOUTUBE_LEGAL, ytPoster } from './legalCatalog.js';
import DraggableCameraOverlay from '../coplay/components/DraggableCameraOverlay.jsx';
import ExtensionTokenPanel from './components/ExtensionTokenPanel.jsx';
import './CoWatchClean.css';

// Clean CoWatch: poster shelf only. Legal sources only — official
// rights-holder YouTube embeds + public-domain archive films. Licensed
// titles are not listed as playable. No ratings, no fake claims.
const CLASSICS = MOVIE_CATALOG.filter((m) => m.playableStatus === 'verified_playable').map((m) => ({
  id: m.id, title: m.title, year: m.year, language: 'Classics',
  genres: (m.genres || []).filter((g) => !['All Movies', 'Free to Watch'].includes(g)).slice(0, 1),
  poster: m.posterUrl, streamUrl: m.mediaUrl, rights: 'Public domain · Internet Archive',
  synopsis: m.synopsis,
}));
const ALL = [
  ...YOUTUBE_LEGAL.map((m) => ({ ...m, poster: ytPoster(m.youtubeId) })),
  ...CLASSICS,
];
const LANGS = ['All', 'Telugu', 'Hindi', 'Anime', 'English', 'Classics'];
const GENRES = ['All', ...new Set(ALL.flatMap((m) => m.genres))].slice(0, 14);

export default function CoWatchCinemaHub({ onBackToHome, onOpenProfile, onOpenAuth }) {
  const { user, profile, accessToken } = useAuth();
  const name = profile?.displayName || profile?.username || (user && !user.isGuest ? 'Member' : 'Guest');
  const [lang, setLang] = useState('All');
  const [genre, setGenre] = useState('All');
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState(null);
  const [room, setRoom] = useState(null); // {movie, code, solo}
  const [copied, setCopied] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const videoRef = useRef(null);
  const ytRef = useRef(null);
  const suppressRef = useRef(0);

  const params = new URLSearchParams(window.location.search);
  const inviteRoom = params.get('room');
  const inviteMovie = params.get('movie');

  const rtc = useWebRTC(room && !room.solo ? `cowatch-${room.code}` : null, name,
    import.meta.env.VITE_SIGNALING_URL || getSignalingUrl(), { autoStartMedia: false });

  // Invite link: land straight in the room.
  useEffect(() => {
    if (inviteRoom && inviteMovie && !room) {
      const movie = ALL.find((m) => m.id === inviteMovie);
      if (movie) setRoom({ movie, code: inviteRoom.replace(/^cowatch-/, ''), solo: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const items = useMemo(() => ALL.filter((m) =>
    (lang === 'All' || m.language === lang) &&
    (genre === 'All' || m.genres.includes(genre)) &&
    m.title.toLowerCase().includes(q.toLowerCase())), [lang, genre, q]);

  const openRoom = (movie, solo) => {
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
    if (!p || !room) return;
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

  if (room) {
    const m = room.movie;
    return (
      <div className="cw2"><div className="cw2-main">
        <div className="cw2-top">
          <button className="cw2-btn ghost" onClick={() => setRoom(null)}>← Movies</button>
          <b style={{ fontSize: 22 }}>{m.title}</b>
          {!room.solo && <>
            <button className="cw2-btn" onClick={() => { navigator.clipboard?.writeText(inviteLink); setCopied(true); }}>
              {copied ? '✓ Link copied' : 'Invite friend'}</button>
            <span>{rtc.connected ? '● Live' : '○ Connecting…'}</span>
          </>}
        </div>
        <div className="cw2-room">
          <div className="cw2-stage">
            {m.youtubeId ? (
              <iframe ref={ytRef} title={m.title} allow="autoplay; encrypted-media; fullscreen" allowFullScreen
                src={`https://www.youtube-nocookie.com/embed/${m.youtubeId}?enablejsapi=1&rel=0`} />
            ) : (
              <video ref={videoRef} src={m.streamUrl} controls
                onPlay={(e) => emit('play', e.target.currentTime)}
                onPause={(e) => emit('pause', e.target.currentTime)}
                onSeeked={(e) => emit('seek', e.target.currentTime)} />
            )}
            {m.youtubeId && !room.solo && (
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button className="cw2-btn ghost" onClick={() => emit('play', 0)}>▶ Sync play</button>
                <button className="cw2-btn ghost" onClick={() => emit('pause', 0)}>⏸ Sync pause</button>
              </div>
            )}
            <p style={{ color: '#888', fontSize: 13 }}>{m.rights}</p>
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
      </div></div>
    );
  }

  if (detail) {
    return (
      <div className="cw2"><div className="cw2-main"><div className="cw2-detail">
        <button className="cw2-btn ghost" onClick={() => setDetail(null)}>← All movies</button>
        <h1 style={{ margin: '14px 0 4px' }}>{detail.title}</h1>
        <p style={{ color: '#777', marginTop: 0 }}>{detail.year} · {detail.language} · {detail.genres.join(', ')}</p>
        <img src={detail.poster} alt={detail.title} />
        {detail.synopsis && <p>{detail.synopsis}</p>}
        <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
          <button className="cw2-btn red" onClick={() => openRoom(detail, false)}>Watch with friend</button>
          <button className="cw2-btn" onClick={() => openRoom(detail, true)}>Solo</button>
        </div>
        <p style={{ color: '#999', fontSize: 13 }}>{detail.rights} · free</p>
      </div></div></div>
    );
  }

  return (
    <div className="cw2">
      <aside className="cw2-side">
        <div className="cw2-logo">Co<b>Watch</b></div>
        <h4>LANGUAGE</h4>
        {LANGS.map((l) => <button key={l} className={`cw2-cat ${lang === l ? 'on' : ''}`} onClick={() => setLang(l)}>{l}</button>)}
        <h4>GENRE</h4>
        {GENRES.map((g) => <button key={g} className={`cw2-cat ${genre === g ? 'on' : ''}`} onClick={() => setGenre(g)}>{g}</button>)}
        <h4>YOU</h4>
        <button className="cw2-cat" onClick={onOpenProfile}>{name}</button>
        <button className="cw2-cat" onClick={onBackToHome}>← Home</button>
      </aside>
      <main className="cw2-main">
        <div className="cw2-top">
          <input className="cw2-search" placeholder="Search movies…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="cw2-title">Co<b>Watch</b></div>
        <p className="cw2-sub">Free movies, together. Pick one, invite a friend.</p>
        <div className="cw2-grid">
          {items.map((m) => (
            <button key={m.id} className="cw2-card" onClick={() => setDetail(m)}>
              <img src={m.poster} alt={m.title} loading="lazy" />
              <div><b>{m.title}</b><span>{m.year} · {m.language}</span><span className="cw2-chip">FREE</span></div>
            </button>
          ))}
          {items.length === 0 && <p>No movies found.</p>}
        </div>
        <div className="cw2-ext">
          <b>Watch your own streaming together</b>
          <p style={{ color: '#555' }}>Use the CoGether extension on your own account — it only syncs play / pause / seek. No DRM bypass.</p>
          <ExtensionTokenPanel accessToken={accessToken} isGuest={!user || user.isGuest} onOpenAuth={onOpenAuth} />
        </div>
      </main>
    </div>
  );
}
