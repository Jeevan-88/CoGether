import React, { useState, useRef, useEffect } from 'react';
import { Check, Smile, Send, Mic, MicOff, Video, VideoOff, ChevronDown } from 'lucide-react';
import { mergeChatMessages } from '../roomInvite.js';
import './GameSocialRail.css';

const QUICK_EMOJIS = ['🎮', '🔥', '🏆', '👏', '😂', '🚀', '👍', '⚡', '🕹️', '🎯', '😊', '🙌'];

export default function GameSocialRail({
  currentUsername = 'Guest',
  userProfile = null,
  micEnabled = false,
  cameraEnabled = false,
  connected = false,
  selfSocketId = null,
  chatMessages = [],
  onToggleMic,
  onToggleCamera,
  onSendMessage,
  onLeaveSession
}) {
  const [chatInput, setChatInput] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showCameraOptions, setShowCameraOptions] = useState(false);
  const [cameraMode, setCameraMode] = useState('dock');
  const [cameraSize, setCameraSize] = useState('M');
  const [studioSync, setStudioSync] = useState(true);
  const [localMessages, setLocalMessages] = useState([]);
  const chatMessagesEndRef = useRef(null);

  const displayName = currentUsername?.replace(/\s*\(You\)$/i, '') || (userProfile?.displayName || userProfile?.username || 'Guest');

  // Server messages (incl. late-joiner history) are the source of truth;
  // optimistic local copies are dropped when the server echo arrives.
  const allDisplayMessages = mergeChatMessages(localMessages, chatMessages || [], selfSocketId);

  useEffect(() => {
    chatMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [allDisplayMessages.length]);

  // Camera options live in this one dropdown beside the camera circle;
  // the overlay listens and applies mode/size (no duplicate panel).
  const applyCameraOption = (detail) => {
    if (detail.mode) setCameraMode(detail.mode);
    if (detail.preset) setCameraSize(detail.preset);
    if (typeof detail.sync === 'boolean') setStudioSync(detail.sync);
    window.dispatchEvent(new CustomEvent('cogether:camera-options', { detail }));
  };

  const handleSendChat = (e) => {
    e?.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    const clientMsgId = `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    setLocalMessages((prev) => [...prev, {
      id: clientMsgId,
      clientMsgId,
      sender: displayName || 'You',
      text,
      sentAt: new Date().toISOString(),
      isLocal: true,
      // Honest state when the room server is unreachable: the message
      // never left this device.
      undelivered: !connected
    }]);
    if (connected && onSendMessage) onSendMessage(text, clientMsgId);
    setChatInput('');
    setShowEmojiPicker(false);
  };

  const handleSelectEmoji = (emoji) => {
    setChatInput((prev) => prev + emoji);
    setShowEmojiPicker(false);
  };

  return (
    <aside className="game-social-rail game-social-rail-target" aria-label="Game and Party Social Rail">
      <section className="party-chat-panel">
        <div className="party-chat-header">
          <div className="chat-title-ref-group">
            <span className="chat-title-bold">Party chat</span>
            <span className="chat-title-sub">
              {connected ? 'Live Room' : 'Offline — server unreachable'}
            </span>
          </div>
        </div>

        <div className="chat-messages-container" tabIndex={0} aria-label="Party Messages" data-testid="chat-messages">
          {allDisplayMessages.length === 0 ? (
            <div style={{
              padding: '24px 12px', textAlign: 'center', color: '#6b7280', fontSize: '12px', lineHeight: 1.5
            }}>
              {connected
                ? 'No messages yet. Invite a friend with the link above or say hello!'
                : 'Room server unreachable, so chat is unavailable right now. Solo play still works.'}
            </div>
          ) : allDisplayMessages.map((msg) => {
            const isOutgoing = msg.isLocal;
            return (
              <div
                key={msg.id}
                className={`chat-bubble-row ${isOutgoing ? 'outgoing' : 'incoming'}`}
              >
                <div className="bubble-wrapper">
                  {!isOutgoing && (
                    <span className="bubble-sender-name">{msg.sender}</span>
                  )}
                  <p className="bubble-text">{msg.text}</p>
                  <div className="bubble-meta">
                    <span className="bubble-time">
                      {msg.undelivered ? 'not sent — offline' : msg.time}
                    </span>
                    {isOutgoing && !msg.undelivered && <Check size={11} className="read-tick" />}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={chatMessagesEndRef} />
        </div>

        {showEmojiPicker && (
          <div className="chat-emoji-drawer fade-in">
            <div className="emoji-grid">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="btn-emoji-item"
                  onClick={() => handleSelectEmoji(emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        )}

        <form className="chat-compose-form" onSubmit={handleSendChat}>
          <button
            type="button"
            className={`btn-emoji-toggle ${showEmojiPicker ? 'active' : ''}`}
            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            title="Add Reaction Emoji"
            aria-label="Add Reaction Emoji"
          >
            <Smile size={18} />
          </button>
          <input
            type="text"
            className="chat-text-input"
            data-testid="chat-input"
            placeholder={connected ? 'Send party message...' : 'Chat unavailable offline'}
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            maxLength={280}
          />
          <button
            type="submit"
            className={`btn-chat-send-yellow ${chatInput.trim() ? 'has-content' : ''}`}
            disabled={!chatInput.trim()}
            title="Send message"
            aria-label="Send message"
            data-testid="chat-send"
          >
            <Send size={15} />
          </button>
        </form>

        {/* One clean place for cam + mic: circles below chat, all
            camera options in the small-arrow dropdown beside camera. */}
        <div className="chat-camera-row" data-testid="chat-camera-row">
          <div className="chat-camera-cluster">
            <button type="button" className={`chat-circle-btn ${cameraEnabled ? 'is-on' : ''}`}
              data-testid="toggle-camera" onClick={onToggleCamera} aria-pressed={cameraEnabled}
              title={cameraEnabled ? 'Turn camera off' : 'Turn camera on'} aria-label="Toggle camera">
              {cameraEnabled ? <Video size={17} /> : <VideoOff size={17} />}
            </button>
            <button type="button" className="chat-camera-arrow" data-testid="camera-options-arrow"
              aria-expanded={showCameraOptions} aria-label="Camera options"
              title="Camera options" onClick={() => setShowCameraOptions((v) => !v)}>
              <ChevronDown size={13} />
            </button>
            {showCameraOptions && (
              <div className="chat-camera-dropdown" role="group" aria-label="Camera options">
                <div className="chat-camera-dropdown-row">
                  {[['dock', 'Dock'], ['custom', 'Move'], ['merge', 'Merge'], ['studio', 'Studio']].map(([m, label]) => (
                    <button key={m} type="button" data-testid={`camera-mode-${m}`}
                      className={cameraMode === m ? 'is-active' : ''} aria-pressed={cameraMode === m}
                      onClick={() => applyCameraOption({ mode: m })}>{label}</button>
                  ))}
                </div>
                <div className="chat-camera-dropdown-row">
                  {['S', 'M', 'L'].map((size) => (
                    <button key={size} type="button" data-testid={`camera-size-${size}`}
                      className={cameraSize === size ? 'is-active' : ''} aria-pressed={cameraSize === size}
                      onClick={() => applyCameraOption({ preset: size })}>{size}</button>
                  ))}
                  <button type="button" data-testid="camera-close"
                    onClick={() => { applyCameraOption({ close: true }); setShowCameraOptions(false); }}>
                    Hide camera
                  </button>
                </div>
                {cameraMode === 'studio' && (
                  <div className="chat-camera-dropdown-row">
                    <label className="chat-studio-sync" title="Off: moving people changes only your screen">
                      <span>Sync positions</span>
                      <input type="checkbox" data-testid="studio-sync-toggle" checked={studioSync}
                        onChange={(e) => applyCameraOption({ sync: e.target.checked })} />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
          <button type="button" className={`chat-circle-btn ${micEnabled ? 'is-on' : ''}`}
            data-testid="toggle-mic" onClick={onToggleMic} aria-pressed={micEnabled}
            title={micEnabled ? 'Mute microphone' : 'Unmute microphone'} aria-label="Toggle microphone">
            {micEnabled ? <Mic size={17} /> : <MicOff size={17} />}
          </button>
          <button type="button" className="chat-exit-btn" onClick={onLeaveSession}>Exit</button>
        </div>
      </section>
    </aside>
  );
}
