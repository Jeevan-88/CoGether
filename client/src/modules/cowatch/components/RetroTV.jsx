import React, { useRef, useState } from 'react';
import { LIVE_CHANNELS, CHANNEL_GROUPS, liveEmbedUrl, liveFallbackUrl } from '../liveChannels.js';

// Retro TV room — original CSS room (no copied artwork). 1990s CRT /
// 2010s flat toggle, plastic-wrapped remote, CH list, left chat.
export default function RetroTV({ channel, solo, chat, onChannel, onExit, inviteLink, connected }) {
  const [era, setEra] = useState('1990s');
  const [power, setPower] = useState(true);
  const [muted, setMuted] = useState(true);
  const [vol, setVol] = useState(60);
  const [showList, setShowList] = useState(false);
  const [copied, setCopied] = useState(false);
  const stageRef = useRef(null);
  const frameRef = useRef(null);
  const cmd = (func, args = []) => frameRef.current?.contentWindow?.postMessage(
    JSON.stringify({ event: 'command', func, args }), 'https://www.youtube.com');
  const step = (d) => {
    const i = LIVE_CHANNELS.findIndex((c) => c.id === channel.id);
    onChannel(LIVE_CHANNELS[(i + d + LIVE_CHANNELS.length) % LIVE_CHANNELS.length]);
  };
  const setVolume = (v) => { const n = Math.max(0, Math.min(100, v)); setVol(n); cmd('setVolume', [n]); if (n > 0) { cmd('unMute'); setMuted(false); } };
  return (
    <div className={`cw2-retro era-${era}`}>
      {!solo && chat}
      <div className="cw2-retro-room" ref={stageRef}>
        <div className="cw2-retro-top">
          <button className="cw2-btn ghost" onClick={onExit}>← CoWatch</button>
          <div className="cw2-era" role="group" aria-label="TV era">
            {['1990s', '2010s'].map((e) => (
              <button key={e} className={era === e ? 'on' : ''} onClick={() => setEra(e)}>{e}</button>
            ))}
          </div>
          {!solo && <>
            <button className="cw2-btn" onClick={() => { navigator.clipboard?.writeText(inviteLink); setCopied(true); }}>
              {copied ? '✓ Link copied' : 'Invite friend'}</button>
            <span>{connected ? '● Live together' : '○ Connecting…'}</span>
          </>}
          <button className="cw2-btn ghost" onClick={() => stageRef.current?.requestFullscreen?.()}>⛶ Fullscreen</button>
        </div>

        <div className="cw2-wall">
          <div className="cw2-frame-art" aria-hidden="true" />
          <div className="cw2-cabinet">
            <div className="cw2-tv">
              <div className="cw2-screen">
                {power ? (
                  <iframe key={channel.id} ref={frameRef} title={channel.name}
                    allow="autoplay; encrypted-media; fullscreen" allowFullScreen
                    src={liveEmbedUrl(channel)} />
                ) : <div className="cw2-static" aria-label="TV off" />}
                {power && <span className="cw2-osd">CH {channel.num} · {channel.name}</span>}
              </div>
              <div className="cw2-tv-foot"><i className={power ? 'on' : ''} /><span>{era === '1990s' ? 'CRT · 1990s' : 'LED · 2010s'}</span></div>
            </div>
            <div className="cw2-shelf" aria-hidden="true"><i /><i /><i /></div>
          </div>
          <div className="cw2-plant" aria-hidden="true">🪴</div>
          <div className="cw2-clock" aria-hidden="true">🕰️</div>
        </div>

        <p className="cw2-retro-note">
          🔴 LIVE · {channel.rights}. Stream not starting? It may have restarted —
          {' '}<a href={liveFallbackUrl(channel)} target="_blank" rel="noreferrer">open current live on YouTube</a>.
        </p>

        <div className="cw2-remote" aria-label="TV remote">
          <button className="power" aria-label="Power" onClick={() => setPower(!power)}>⏻</button>
          <button aria-label="Mute" onClick={() => { cmd(muted ? 'unMute' : 'mute'); setMuted(!muted); }}>{muted ? '🔇' : '🔊'}</button>
          <div className="cw2-remote-col"><span>CH</span>
            <button aria-label="Channel up" onClick={() => step(1)}>+</button>
            <button aria-label="Channel down" onClick={() => step(-1)}>−</button></div>
          <div className="cw2-remote-col"><span>VOL</span>
            <button aria-label="Volume up" onClick={() => setVolume(vol + 10)}>+</button>
            <button aria-label="Volume down" onClick={() => setVolume(vol - 10)}>−</button></div>
          <button className="cw2-chlist-btn" onClick={() => setShowList(!showList)}>CH LIST</button>
        </div>

        {showList && (
          <div className="cw2-chlist" role="menu" aria-label="Channel list">
            {CHANNEL_GROUPS.map((g) => (
              <div key={g}><h4>{g}</h4>
                {LIVE_CHANNELS.filter((c) => c.group === g).map((c) => (
                  <button key={c.id} className={c.id === channel.id ? 'on' : ''}
                    onClick={() => { onChannel(c); setShowList(false); }}>
                    <em>{c.num}</em>{c.name}<span>{c.lang}</span><i>● LIVE</i>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
