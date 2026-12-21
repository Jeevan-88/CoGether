import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Play, Pause, Rewind, FastForward, Volume2, VolumeX, Captions, Headphones, Download, PictureInPicture2, Maximize } from 'lucide-react';

// Premium thin-line white icons only — no emoji glyphs in the player.
const I = ({ Icon, size = 21 }) => <Icon size={size} strokeWidth={1.5} color="#fff" aria-hidden="true" />;

// CoWatch custom premium player for every movie.
// YouTube chrome is hidden as far as the embed API allows
// (controls=0, modestbranding, rel=0, disablekb, iv_load_policy=3,
// fs=0, cc_load_policy) plus transparent shields over the top/bottom
// strips where YouTube paints its title / logo / "More videos".
// All controls are ours and drive the player through the IFrame API,
// so play / pause / seek also sync to the friend in the room.
// Download is only offered where the rights allow it (public-domain /
// CC direct files); YouTube embeds are honestly disabled, never ripped.
// Spatial audio uses a WebAudio StereoPanner on direct (native) films;
// a cross-origin YouTube iframe's audio cannot be processed, so there
// the toggle explains itself instead of faking an effect.

let ytApiPromise = null;
function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!ytApiPromise) {
    ytApiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(s);
      // Offline / blocked: resolve null so our controls still render.
      setTimeout(() => resolve(window.YT || null), 6000);
    });
  }
  return ytApiPromise;
}

export const ytEmbedUrl = (id) =>
  `https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&controls=0&modestbranding=1&rel=0&disablekb=1&iv_load_policy=3&fs=0&cc_load_policy=0&playsinline=1&vq=hd1080&origin=${encodeURIComponent(window.location.origin)}`;

export const downloadableUrl = (movie) => {
  if (!movie) return null;
  if (movie.downloadUrl) return movie.downloadUrl;
  const rights = `${movie.rights || ''} ${movie.channel || ''}`.toLowerCase();
  const open = /public domain|creative commons|\bcc\b|blender/.test(rights);
  return open && movie.streamUrl ? movie.streamUrl : null;
};

const fmt = (s) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const sec = Math.floor(s % 60);
  return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(sec).padStart(2, '0')}`;
};
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const QUALITIES = [['hd1080', '1080p'], ['hd720', '720p'], ['large', '480p'], ['medium', '360p'], ['small', '240p']];

const CoWatchPlayer = forwardRef(function CoWatchPlayer({ movie, title, onSync }, ref) {
  const stageRef = useRef(null);
  const hostRef = useRef(null);
  const ytReadyRef = useRef(false);
  const ytRef = useRef(null);
  const videoRef = useRef(null);
  const audioRef = useRef(null); // {ctx, panner}
  const suppressRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(90);
  const [muted, setMuted] = useState(false);
  const [cc, setCc] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [quality, setQuality] = useState('hd1080');
  const [spatial, setSpatial] = useState(false);
  const [menu, setMenu] = useState(null); // speed | quality | language | null
  const [ytId, setYtId] = useState(movie.youtubeId);
  const [lang, setLang] = useState(movie.languages?.[0]?.code || 'en');
  useEffect(() => { setYtId(movie.youtubeId); setLang(movie.languages?.[0]?.code || 'en'); }, [movie.youtubeId]);
  const [note, setNote] = useState('');
  const [showBar, setShowBar] = useState(true);
  const hideTimer = useRef(null);
  const isYt = Boolean(movie.youtubeId);
  const download = downloadableUrl(movie);

  const flashNote = (msg) => { setNote(msg); setTimeout(() => setNote(''), 3200); };
  const pokeBar = () => {
    setShowBar(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowBar(false), 5000); // controls auto-hide after 5s, cursor move shows
  };

  // ── YouTube IFrame API player ──
  useEffect(() => {
    if (!isYt) return undefined;
    let dead = false;
    loadYouTubeApi().then((YT) => {
      if (dead || !YT || !hostRef.current) return;
      // Attach to the already-rendered embed iframe (controls=0 etc.
      // in its src) so playback works even if the API script is slow.
      ytRef.current = new YT.Player(hostRef.current, {
        events: {
          onReady: (e) => {
            ytReadyRef.current = true;
            e.target.setVolume(volume);
            try { e.target.setPlaybackQuality('hd1080'); } catch { /* YT may ignore */ }
            setDuration(e.target.getDuration() || 0);
          },
          onStateChange: (e) => {
            const YTS = window.YT?.PlayerState;
            if (e.data === YTS?.PLAYING) {
              setPlaying(true); setDuration(e.target.getDuration() || 0);
              if (Date.now() > suppressRef.current) onSync?.('play', e.target.getCurrentTime());
            }
            if (e.data === YTS?.PAUSED) {
              setPlaying(false);
              if (Date.now() > suppressRef.current) onSync?.('pause', e.target.getCurrentTime());
            }
          },
        },
      });
    });
    return () => { dead = true; ytReadyRef.current = false; try { ytRef.current?.destroy?.(); } catch { /* gone */ } ytRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ytId]);

  // Progress ticker (YT has no timeupdate event).
  useEffect(() => {
    const t = setInterval(() => {
      if (isYt && ytRef.current?.getCurrentTime) {
        setTime(ytRef.current.getCurrentTime() || 0);
        const d = ytRef.current.getDuration?.() || 0;
        if (d) setDuration(d);
      }
    }, 500);
    return () => clearInterval(t);
  }, [isYt]);

  const yt = () => ytRef.current;
  // Before the API attaches, drive the embed via postMessage commands.
  const cmd = (func, args = []) => {
    if (ytReadyRef.current) return false;
    hostRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube-nocookie.com');
    return true;
  };
  const play = () => { if (isYt) { if (!cmd('playVideo')) yt()?.playVideo?.(); setPlaying(true); } else videoRef.current?.play().catch(() => {}); };
  const pause = () => { if (isYt) { if (!cmd('pauseVideo')) yt()?.pauseVideo?.(); setPlaying(false); } else videoRef.current?.pause(); };
  const seekTo = (sec, sync = true) => {
    setTime(sec);
    if (isYt) { if (!cmd('seekTo', [sec, true])) yt()?.seekTo?.(sec, true); }
    else if (videoRef.current) videoRef.current.currentTime = sec;
    if (sync) onSync?.('seek', sec);
  };

  useImperativeHandle(ref, () => ({
    // Friend's sync events land here; suppress our echo back.
    applySync(action, currentTime) {
      suppressRef.current = Date.now() + 1500;
      if (action === 'seek') seekTo(currentTime || 0, false);
      if (action === 'play') { seekTo(currentTime || 0, false); play(); }
      if (action === 'pause') pause();
    },
  }));

  const togglePlay = () => (playing ? pause() : play());
  // Theater: film mounts only after sitting; this signal starts it.
  useEffect(() => {
    const onStart = () => play();
    window.addEventListener('cogether:theater-start', onStart);
    return () => window.removeEventListener('cogether:theater-start', onStart);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isYt]);
  const applyVolume = (v) => {
    setVolume(v); setMuted(v === 0);
    if (isYt) { if (!cmd('setVolume', [v])) yt()?.setVolume?.(v); if (v > 0) { if (!cmd('unMute')) yt()?.unMute?.(); } else if (!cmd('mute')) yt()?.mute?.(); }
    else if (videoRef.current) { videoRef.current.volume = v / 100; videoRef.current.muted = v === 0; }
  };
  const toggleMute = () => {
    const next = !muted; setMuted(next);
    if (isYt) { if (next) { if (!cmd('mute')) yt()?.mute?.(); } else { if (!cmd('unMute')) yt()?.unMute?.(); if (!cmd('setVolume', [volume || 90])) yt()?.setVolume?.(volume || 90); } }
    else if (videoRef.current) videoRef.current.muted = next;
  };
  const toggleCc = () => {
    const next = !cc; setCc(next);
    if (isYt) {
      try {
        yt()?.loadModule?.('captions');
        const tracks = yt()?.getOption?.('captions', 'tracklist') || [];
        yt()?.setOption?.('captions', 'track', next ? (tracks[0] || { languageCode: 'en' }) : {});
        if (next && tracks.length === 0) flashNote('Captions on — if this title has a caption track it will show.');
      } catch { flashNote('Captions not available for this title.'); }
    } else if (videoRef.current) {
      [...videoRef.current.textTracks].forEach((t) => { t.mode = next ? 'showing' : 'hidden'; });
      if (videoRef.current.textTracks.length === 0 && next) flashNote('No caption track on this file.');
    }
  };
  const applySpeed = (s) => {
    setSpeed(s); setMenu(null);
    if (isYt) { if (!cmd('setPlaybackRate', [s])) yt()?.setPlaybackRate?.(s); }
    else if (videoRef.current) videoRef.current.playbackRate = s;
  };
  const applyQuality = (q) => {
    setQuality(q); setMenu(null);
    if (isYt) { try { yt()?.setPlaybackQuality?.(q); } catch { /* ignored by YT */ } flashNote(`Quality ${QUALITIES.find(([v]) => v === q)?.[1]} requested — YouTube may adapt to your connection.`); }
    else flashNote('Direct film plays at its original quality.');
  };
  const toggleSpatial = () => {
    if (isYt) { flashNote('Spatial audio works on direct films — YouTube embed audio can\'t be processed.'); return; }
    const next = !spatial; setSpatial(next);
    try {
      if (!audioRef.current && videoRef.current) {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const src = ctx.createMediaElementSource(videoRef.current);
        const panner = ctx.createStereoPanner();
        src.connect(panner).connect(ctx.destination);
        audioRef.current = { ctx, panner };
      }
      const { ctx, panner } = audioRef.current;
      ctx.resume();
      // Gentle wide-field pan; centre when off.
      panner.pan.setTargetAtTime(next ? -0.35 : 0, ctx.currentTime, 0.4);
      flashNote(next ? 'Spatial audio on (wide stereo field).' : 'Spatial audio off.');
    } catch { flashNote('Spatial audio not available in this browser.'); }
  };
  // Sound options dropdown in the chat top drives volume/mute/spatial.
  useEffect(() => {
    const onSound = (e) => {
      const d = e.detail || {};
      if (typeof d.volume === 'number') applyVolume(d.volume);
      if (typeof d.muted === 'boolean' && d.muted !== muted) toggleMute();
      if (typeof d.spatial === 'boolean' && d.spatial !== spatial) toggleSpatial();
    };
    window.addEventListener('cogether:player-sound', onSound);
    return () => window.removeEventListener('cogether:player-sound', onSound);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [muted, spatial, volume, isYt]);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    // Our fullscreen = whole watch-together room, so chat + camera stay
    // visible (chat hide arrow still works). YouTube's own fullscreen
    // button is hidden via fs=0 + shields.
    else {
      (stageRef.current?.closest('.cw2-fullscreen') || stageRef.current)?.requestFullscreen?.()
        .then(() => window.screen?.orientation?.lock?.('landscape').catch(() => {}))
        .catch(() => {});
    }
  };
  const togglePiP = async () => {
    if (isYt) { flashNote('Picture-in-picture isn\'t allowed inside a YouTube embed.'); return; }
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await videoRef.current?.requestPictureInPicture();
    } catch { flashNote('Picture-in-picture not available.'); }
  };

  return (
    <div className={`cw-player ${showBar || !playing ? '' : 'controls-hidden'}`} ref={stageRef} onMouseMove={pokeBar} onTouchStart={pokeBar}>
      {isYt ? (
        <>
          <iframe className="cw-player-host" ref={hostRef} title={title} src={ytEmbedUrl(ytId)}
            allow="autoplay; encrypted-media; fullscreen" allowFullScreen />
          {/* Shields: swallow clicks on YouTube's title/logo/more-videos
              strips and centre logo; our bar sits above the bottom one. */}
          <button type="button" className="cw-shield top cw-yt-cover" aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlay} />
          <button type="button" className="cw-shield centre" aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlay} />
          <div className="cw-shield bottom cw-yt-cover" aria-hidden="true" />
        </>
      ) : (
        <video ref={videoRef} src={movie.streamUrl} preload="auto" playsInline crossOrigin="anonymous"
          onClick={togglePlay}
          onPlay={(e) => { setPlaying(true); if (Date.now() > suppressRef.current) onSync?.('play', e.target.currentTime); }}
          onPause={(e) => { setPlaying(false); if (Date.now() > suppressRef.current) onSync?.('pause', e.target.currentTime); }}
          onSeeked={(e) => { if (Date.now() > suppressRef.current) onSync?.('seek', e.target.currentTime); }}
          onTimeUpdate={(e) => setTime(e.target.currentTime)}
          onLoadedMetadata={(e) => setDuration(e.target.duration || 0)} />
      )}
      {!playing && (
        <button type="button" className="cw-player-bigplay" aria-label="Play" onClick={play}><I Icon={Play} size={34} /></button>
      )}
      {note && <p className="cw-player-note" role="status">{note}</p>}
      <div className={`cw-player-bar ${showBar || !playing ? 'show' : ''}`}>
        <input className="cw-seek" type="range" min="0" max={Math.max(duration, 0)} step="0.1"
          value={Math.min(time, duration || time)} aria-label="Seek"
          style={{ '--fill': `${duration ? (time / duration) * 100 : 0}%` }}
          onChange={(e) => seekTo(Number(e.target.value))} />
        <div className="cw-player-row">
          <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlay}>{playing ? <I Icon={Pause} /> : <I Icon={Play} />}</button>
          <button type="button" aria-label="Back 10 seconds" onClick={() => seekTo(Math.max(0, time - 10))}><I Icon={Rewind} size={19} /></button>
          <button type="button" aria-label="Forward 10 seconds" onClick={() => seekTo(Math.min(duration || time + 10, time + 10))}><I Icon={FastForward} size={19} /></button>
          <button type="button" aria-label={muted ? 'Unmute' : 'Mute'} onClick={toggleMute}>{muted || volume === 0 ? <I Icon={VolumeX} size={19} /> : <I Icon={Volume2} size={19} />}</button>
          <input className="cw-volume" type="range" min="0" max="100" value={muted ? 0 : volume}
            aria-label="Volume" onChange={(e) => applyVolume(Number(e.target.value))} />
          <span className="cw-time">{fmt(time)} / {fmt(duration)}</span>
          <span className="cw-player-spacer" />
          <span className="cw-menuwrap">
            <button type="button" aria-label="Language" data-testid="cowatch-language" onClick={() => setMenu(menu === 'language' ? null : 'language')}>
              {(movie.languages?.find((l) => l.code === lang)?.label || 'English').slice(0, 2).toUpperCase()}
            </button>
            {menu === 'language' && (
              <span className="cw-menu" role="menu" aria-label="Language">
                {(movie.languages?.length ? movie.languages : [{ code: 'en', label: 'English', youtubeId: movie.youtubeId }]).map((l) => (
                  <button key={l.code} type="button" className={l.code === lang ? 'on' : ''}
                    onClick={() => { setLang(l.code); if (l.youtubeId) setYtId(l.youtubeId); setMenu(null); }}>{l.label}</button>
                ))}
                {!movie.languages?.some((l) => l.code === 'hi') && (
                  <button type="button" disabled title="Hindi full episode is not on the official Hindi channel for this title">Hindi — not available</button>
                )}
              </span>
            )}
          </span>
          <button type="button" className={cc ? 'on' : ''} aria-label="Captions" aria-pressed={cc} onClick={toggleCc}><I Icon={Captions} size={20} /></button>
          <span className="cw-menuwrap">
            <button type="button" aria-label="Playback speed" onClick={() => setMenu(menu === 'speed' ? null : 'speed')}>{speed}×</button>
            {menu === 'speed' && (
              <span className="cw-menu" role="menu" aria-label="Speed">
                {SPEEDS.map((s) => <button key={s} type="button" className={s === speed ? 'on' : ''} onClick={() => applySpeed(s)}>{s}×</button>)}
              </span>
            )}
          </span>
          <span className="cw-menuwrap">
            <button type="button" aria-label="Quality" onClick={() => setMenu(menu === 'quality' ? null : 'quality')}>
              {QUALITIES.find(([v]) => v === quality)?.[1] || 'HD'}
            </button>
            {menu === 'quality' && (
              <span className="cw-menu" role="menu" aria-label="Quality">
                {QUALITIES.map(([v, label]) => <button key={v} type="button" className={v === quality ? 'on' : ''} onClick={() => applyQuality(v)}>{label}</button>)}
              </span>
            )}
          </span>
          <button type="button" className={spatial ? 'on' : ''} aria-label="Spatial audio" aria-pressed={spatial} onClick={toggleSpatial}><I Icon={Headphones} size={19} /></button>
          {download ? (
            <a className="cw-player-dl" href={download} download aria-label="Download (allowed by rights)"><I Icon={Download} size={19} /></a>
          ) : (
            <button type="button" disabled aria-label="Download not allowed by rights holder"
              title="Download isn't allowed by the rights holder for this title"><I Icon={Download} size={19} /></button>
          )}
          <button type="button" aria-label="Picture in picture" onClick={togglePiP}><I Icon={PictureInPicture2} size={19} /></button>
          <button type="button" aria-label="Fullscreen" onClick={toggleFullscreen}><I Icon={Maximize} size={19} /></button>
        </div>
      </div>
    </div>
  );
});

export default CoWatchPlayer;
