import React, { useEffect, useRef, useState } from 'react';
import { Link2, Check, Mic, MicOff, Video, VideoOff, MonitorUp, AlertTriangle, RotateCw, RefreshCw, UserPlus, Users } from 'lucide-react';
import './RoomBar.css';

/**
 * RoomBar — persistent Discord-style room strip inside every CoPlay game
 * room. Always visible (never behind a tab/modal): room code, copyable
 * invite link, every participant with a speaking ring, camera/mic/screen
 * toggles (OFF by default until explicitly enabled), and an honest
 * voice/connection status — including when the room server is
 * unreachable, in which case solo play continues and chat/voice are
 * clearly marked unavailable instead of silently failing.
 */
export default function RoomBar({
  roomId,
  inviteLink,
  participants = [],
  connected = false,
  connectionState = 'DISCONNECTED',
  micEnabled = false,
  cameraEnabled = false,
  isScreenSharing = false,
  mediaError = null,
  mediaState = 'idle',
  remoteStreams = {},
  cameraOverlayVisible = true,
  onToggleMic,
  onToggleCamera,
  onToggleScreenShare,
  onRetryMedia,
  playMode = 'together',
  onPlayModeChange,
  onRotateInvite,
  rotatingInvite = false,
  friendsPanel = null
}) {
  const [showFriends, setShowFriends] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [connectGraceOver, setConnectGraceOver] = useState(false);

  useEffect(() => {
    if (connected) { setConnectGraceOver(false); return undefined; }
    const t = setTimeout(() => setConnectGraceOver(true), 5000);
    return () => clearTimeout(t);
  }, [connected]);

  const peerCount = participants.filter((p) => !p.isLocal).length;
  let voiceStatus;
  let voiceTone;
  if (!connected && connectGraceOver) {
    voiceStatus = 'Room server unreachable — chat & voice unavailable';
    voiceTone = 'is-down';
  } else if (!connected) {
    voiceStatus = 'Connecting to room…';
    voiceTone = 'is-connecting';
  } else if (peerCount === 0) {
    voiceStatus = 'Waiting for a friend';
    voiceTone = 'is-waiting';
  } else if (connectionState === 'CONNECTED') {
    voiceStatus = micEnabled ? 'Voice connected' : 'Connected — muted';
    voiceTone = 'is-live';
  } else if (connectionState === 'FAILED') {
    voiceStatus = 'Voice failed — toggle mic to retry';
    voiceTone = 'is-down';
  } else {
    voiceStatus = 'Connecting…';
    voiceTone = 'is-connecting';
  }

  const handleCopyInvite = async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = inviteLink;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      ta.remove();
      if (!ok) {
        // Clipboard fully blocked: reveal the link in a selectable
        // field instead of failing silently.
        setCopyFailed(true);
        return;
      }
    }
    setCopied(true);
    setCopyFailed(false);
    setTimeout(() => setCopied(false), 4000);
  };

  return (
    <div className="coplay-room-bar" data-testid="room-bar" aria-label="Game room">
      <div className="room-bar-main">
        <div className="room-bar-identity">
          <span className="room-bar-label">ROOM</span>
          <span className="room-bar-code" data-testid="room-code">{roomId}</span>
          <button
            type="button"
            className="room-bar-copy-btn"
            data-testid="copy-invite-link"
            onClick={handleCopyInvite}
            title={`Copy invite link: ${inviteLink || ''}`}
          >
            {copied ? <Check size={13} /> : <Link2 size={13} />}
            <span>{copied ? 'Copied' : 'Invite'}</span>
          </button>
          {copyFailed && (
            <input
              className="room-bar-link-fallback"
              data-testid="invite-link-fallback"
              readOnly
              value={inviteLink || ''}
              onFocus={(e) => e.target.select()}
              aria-label="Invite link (copy manually)"
            />
          )}
        </div>

        {onPlayModeChange && (
          <div className="room-bar-modes" data-testid="play-mode-switch" role="group" aria-label="Play mode">
            {['solo', 'together', 'multiplayer'].map((m) => (
              <button key={m} type="button" data-testid={`play-mode-${m}`}
                className={`room-bar-mode-btn ${playMode === m ? 'is-active' : ''}`}
                aria-pressed={playMode === m} onClick={() => onPlayModeChange(m)}>
                {m === 'multiplayer' ? 'Multi' : m[0].toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>
        )}
        {playMode === 'multiplayer' && onRotateInvite && (
          <button type="button" className="room-bar-toggle" data-testid="rotate-invite"
            onClick={onRotateInvite} disabled={rotatingInvite}
            title="New invite link — the old one stops working">
            <RefreshCw size={13} /><span>{rotatingInvite ? 'Rotating…' : 'New link'}</span>
          </button>
        )}
        {playMode === 'multiplayer' && friendsPanel && (
          <button type="button" className={`room-bar-toggle ${showFriends ? 'is-on' : ''}`}
            data-testid="toggle-friends-panel" aria-pressed={showFriends}
            onClick={() => setShowFriends((v) => !v)}>
            <Users size={13} /><span>Friends</span>
          </button>
        )}

        <div className="room-bar-participants" data-testid="participants" aria-label="Participants">
          {participants.map((p) => (
            <span
              key={p.id}
              className={`room-bar-participant ${p.speaking ? 'is-speaking' : ''}`}
              title={`${p.name}${p.isLocal ? ' (you)' : ''} — mic ${p.micEnabled ? 'on' : 'off'}, camera ${p.cameraEnabled ? 'on' : 'off'}`}
            >
              <span className="room-bar-avatar">{(p.name || 'G')[0].toUpperCase()}</span>
              <span className="room-bar-participant-name">{p.name}{p.isLocal ? ' (you)' : ''}</span>
              {p.micEnabled ? <Mic size={11} /> : <MicOff size={11} className="room-bar-muted-icon" />}
              {p.cameraEnabled ? <Video size={11} /> : <VideoOff size={11} className="room-bar-muted-icon" />}
            </span>
          ))}
        </div>

        <div className="room-bar-controls">
          <button
            type="button"
            className={`room-bar-toggle ${micEnabled ? 'is-on' : ''}`}
            data-testid="toggle-mic"
            onClick={onToggleMic}
            aria-pressed={micEnabled}
            title={micEnabled ? 'Mute microphone' : 'Enable microphone'}
          >
            {micEnabled ? <Mic size={13} /> : <MicOff size={13} />}
            <span>{micEnabled ? 'Mic on' : 'Mic'}</span>
          </button>
          <button
            type="button"
            className={`room-bar-toggle ${cameraEnabled ? 'is-on' : ''}`}
            data-testid="toggle-camera"
            onClick={onToggleCamera}
            aria-pressed={cameraEnabled}
            title={cameraEnabled ? 'Turn camera off' : 'Enable camera'}
          >
            {cameraEnabled ? <Video size={13} /> : <VideoOff size={13} />}
            <span>{cameraEnabled ? 'Cam on' : 'Cam'}</span>
          </button>
          {onToggleScreenShare && (
            <button
              type="button"
              className={`room-bar-toggle ${isScreenSharing ? 'is-on' : ''}`}
              data-testid="toggle-screen-share"
              onClick={onToggleScreenShare}
              aria-pressed={isScreenSharing}
              title={isScreenSharing ? 'Stop sharing screen' : 'Share your screen'}
            >
              <MonitorUp size={13} />
              <span>{isScreenSharing ? 'Sharing' : 'Share'}</span>
            </button>
          )}
        </div>
      </div>

      <div className={`room-bar-status ${voiceTone}`} data-testid="voice-status" role="status">
        <span className="room-bar-status-dot" />
        <span>{voiceStatus}</span>
        {mediaState === 'starting' && <span className="room-bar-status-extra">Starting camera/mic…</span>}
      </div>

      {playMode === 'multiplayer' && showFriends && friendsPanel && (
        <FriendsPanel {...friendsPanel} />
      )}

      {mediaError && (
        <div className="room-bar-media-error" data-testid="media-error" role="alert">
          <AlertTriangle size={14} />
          <span>{mediaError}</span>
          {onRetryMedia && (
            <button type="button" className="room-bar-retry-btn" data-testid="retry-media" onClick={onRetryMedia}>
              <RotateCw size={12} /> Retry
            </button>
          )}
        </div>
      )}

      {/* Remote voice must keep playing even if the camera overlay is
          closed. When the overlay is visible its stage already plays
          remote audio, so these elements only mount when it is hidden
          (avoids double audio). */}
      {!cameraOverlayVisible && Object.entries(remoteStreams || {}).map(([peerId, data]) => (
        data?.stream ? <RemoteAudio key={peerId} stream={data.stream} /> : null
      ))}
    </div>
  );
}

function RemoteAudio({ stream }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) {
      ref.current.srcObject = stream;
      ref.current.play().catch(() => {});
    }
  }, [stream]);
  return <audio ref={ref} autoPlay playsInline data-testid="remote-audio" />;
}

function FriendsPanel({
  canUseFriends = false, friends = [], incoming = [], outgoing = [],
  onSearch, onSendRequest, onRespond, onRemove, onCancel
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [notice, setNotice] = useState('');
  if (!canUseFriends) {
    return <div className="room-friends-panel" data-testid="friends-panel">Sign in to add friends.</div>;
  }
  const act = async (fn, okMsg) => {
    try { await fn(); setNotice(okMsg); } catch (e) { setNotice(e?.message || 'Failed'); }
  };
  const search = async () => {
    if (!onSearch || query.trim().length < 2) return;
    try { setResults(await onSearch(query.trim()) || []); } catch (e) { setNotice(e?.message || 'Search failed'); }
  };
  const name = (u) => u?.displayName || u?.display_name || u?.username || 'Player';
  const uid = (u) => u?.id || u?.userId || u?.requesterId || u?.friendId;
  return (
    <div className="room-friends-panel" data-testid="friends-panel">
      <div className="room-friends-search">
        <input value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') search(); }}
          placeholder="Search @username" aria-label="Search users" data-testid="friend-search-input" />
        <button type="button" onClick={search} data-testid="friend-search-btn">Search</button>
      </div>
      {notice && <div className="room-friends-notice" role="status">{notice}</div>}
      {results.map((u) => (
        <div key={uid(u)} className="room-friends-row">
          <span>{name(u)}</span>
          <button type="button" data-testid="friend-send-request"
            onClick={() => act(() => onSendRequest(uid(u) || u.username), 'Request sent')}>
            <UserPlus size={12} /> Add
          </button>
        </div>
      ))}
      {incoming.map((r) => (
        <div key={uid(r)} className="room-friends-row">
          <span>{name(r.requester || r)}</span>
          <span className="room-friends-actions">
            <button type="button" data-testid="friend-accept"
              onClick={() => act(() => onRespond(uid(r.requester || r), 'accept'), 'Accepted')}>Accept</button>
            <button type="button" data-testid="friend-reject"
              onClick={() => act(() => onRespond(uid(r.requester || r), 'reject'), 'Rejected')}>Reject</button>
          </span>
        </div>
      ))}
      {outgoing.map((r) => (
        <div key={uid(r)} className="room-friends-row">
          <span>{name(r.recipient || r)} · pending</span>
          <button type="button" data-testid="friend-cancel"
            onClick={() => act(() => onCancel(uid(r.recipient || r)), 'Cancelled')}>Cancel</button>
        </div>
      ))}
      {friends.map((f) => (
        <div key={uid(f)} className="room-friends-row">
          <span>{name(f)}{f.online ? ' · online' : ''}</span>
          <button type="button" data-testid="friend-remove"
            onClick={() => act(() => onRemove(uid(f)), 'Removed')}>Remove</button>
        </div>
      ))}
      {friends.length === 0 && incoming.length === 0 && results.length === 0 && (
        <div className="room-friends-empty">No friends yet — search above.</div>
      )}
    </div>
  );
}
