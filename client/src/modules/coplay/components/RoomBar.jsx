import React, { useEffect, useRef, useState } from 'react';
import { Link2, Check, Mic, MicOff, Video, VideoOff, MonitorUp, AlertTriangle, RotateCw } from 'lucide-react';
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
  onRetryMedia
}) {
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
    voiceStatus = 'Room server unreachable — solo mode. Chat & voice unavailable until the server is back.';
    voiceTone = 'is-down';
  } else if (!connected) {
    voiceStatus = 'Connecting to room…';
    voiceTone = 'is-connecting';
  } else if (peerCount === 0) {
    voiceStatus = 'In room — copy the invite link to bring a friend in';
    voiceTone = 'is-waiting';
  } else if (connectionState === 'CONNECTED') {
    voiceStatus = micEnabled ? 'Voice connected' : 'Voice connected — you are muted';
    voiceTone = 'is-live';
  } else if (connectionState === 'FAILED') {
    voiceStatus = 'Voice connection failed — check your network and toggle mic to retry';
    voiceTone = 'is-down';
  } else {
    voiceStatus = 'Voice connecting…';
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
            <span>{copied ? 'Invite link copied' : 'Copy invite link'}</span>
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
            <span>{micEnabled ? 'Mic on' : 'Enable mic'}</span>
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
            <span>{cameraEnabled ? 'Cam on' : 'Enable cam'}</span>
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
