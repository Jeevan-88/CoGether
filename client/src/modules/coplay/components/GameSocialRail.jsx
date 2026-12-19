import React, { useState, useRef, useEffect } from 'react';
import { Check, Smile, Send, Link2, MonitorUp } from 'lucide-react';
import { mergeChatMessages } from '../roomInvite.js';
import './GameSocialRail.css';

const QUICK_EMOJIS = ['🎮', '🔥', '🏆', '👏', '😂', '🚀', '👍', '⚡', '🕹️', '🎯', '😊', '🙌'];

export default function GameSocialRail({
  roomId = 'duel-6643',
  inviteLink = null,
  currentUsername = 'Guest',
  userProfile = null,
  localStream,
  remoteStreams = {},
  micEnabled = false,
  cameraEnabled = false,
  isScreenSharing = false,
  connected = false,
  connectionState = 'DISCONNECTED',
  speaking = {},
  selfSocketId = null,
  chatMessages = [],
  onToggleMic,
  onToggleCamera,
  onToggleScreenShare,
  onSendMessage,
  onLeaveSession,
  onOpenInviteFriend
}) {
  const [chatInput, setChatInput] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [localMessages, setLocalMessages] = useState([]);
  const chatMessagesEndRef = useRef(null);

  const remotePeerIds = Object.keys(remoteStreams || {});
  const totalCount = 1 + remotePeerIds.length;

  const displayName = currentUsername?.replace(/\s*\(You\)$/i, '') || (userProfile?.displayName || userProfile?.username || 'Guest');

  // Server messages (incl. late-joiner history) are the source of truth;
  // optimistic local copies are dropped when the server echo arrives.
  const allDisplayMessages = mergeChatMessages(localMessages, chatMessages || [], selfSocketId);

  useEffect(() => {
    chatMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [allDisplayMessages.length]);

  const copyText = async (text, setFlag) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setFlag(true);
      setTimeout(() => setFlag(false), 2000);
    } catch { /* RoomBar shows a selectable fallback link */ }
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
      <section className="party-room-panel">
        <div className="party-room-header">
          <span className="party-label-uppercase">PARTY ROOM</span>
          <span className="party-badge-count-green">{totalCount} in room</span>
        </div>

        <div className="party-room-content">
          <div className="party-room-code-pill">
            <span className="room-code-display">{roomId}</span>
            <button type="button" className="btn-room-copy-pill" onClick={() => copyText(roomId, setCopied)}>
              {copied ? 'Copied' : 'Copy code'}
            </button>
          </div>

          {inviteLink && (
            <button
              type="button"
              className="btn-room-copy-pill"
              data-testid="rail-copy-invite-link"
              onClick={() => copyText(inviteLink, setCopiedLink)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'center', width: '100%', padding: '8px 12px', fontWeight: 800 }}
              title={inviteLink}
            >
              {copiedLink ? <Check size={13} /> : <Link2 size={13} />}
              {copiedLink ? 'Invite link copied — send it to a friend' : 'Copy invite link'}
            </button>
          )}

          <div className="party-members-list">
            <div className="party-member-row-ref">
              <div
                className="member-avatar-circle-red"
                style={speaking.local ? { boxShadow: '0 0 0 3px #22c55e' } : undefined}
              >
                <span>{(displayName || 'G')[0].toUpperCase()}</span>
              </div>
              <div className="member-info-col-ref">
                <span className="member-name-bold">{displayName} (you)</span>
                <div className="member-status-connected">
                  <span className="green-dot" style={connected ? undefined : { background: '#e3262e' }} />
                  <span>{connected ? 'connected' : 'room server unreachable'}</span>
                </div>
              </div>
            </div>

            {remotePeerIds.map((peerId) => {
              const peer = remoteStreams[peerId] || {};
              const name = peer.username || 'Player';
              return (
                <div className="party-member-row-ref" key={peerId}>
                  <div
                    className="member-avatar-circle-blue"
                    style={speaking[peerId] ? { boxShadow: '0 0 0 3px #22c55e' } : undefined}
                  >
                    <span>{(name || 'P')[0].toUpperCase()}</span>
                  </div>
                  <div className="member-info-col-ref">
                    <span className="member-name-bold">{name}</span>
                    <div className="member-status-connected">
                      <span className="green-dot" />
                      <span>
                        connected · mic {peer.micEnabled ? 'on' : 'off'} · cam {peer.cameraEnabled ? 'on' : 'off'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            {remotePeerIds.length === 0 && (
              <div style={{ fontSize: 12, color: '#6b7280', padding: '2px 2px 0' }}>
                No one else here yet — share the invite link and they land straight in this room.
              </div>
            )}
          </div>

          <div className="party-actions-pills-row">
            <button
              type="button"
              className={`party-pill-btn ${micEnabled ? 'is-active-yellow' : 'is-default-white'}`}
              onClick={onToggleMic}
              aria-pressed={micEnabled}
            >
              {micEnabled ? 'Mic on' : 'Enable mic'}
            </button>
            <button
              type="button"
              className={`party-pill-btn ${cameraEnabled ? 'is-active-yellow' : 'is-default-white'}`}
              onClick={onToggleCamera}
              aria-pressed={cameraEnabled}
            >
              {cameraEnabled ? 'Cam on' : 'Enable cam'}
            </button>
            {onToggleScreenShare && (
              <button
                type="button"
                className={`party-pill-btn ${isScreenSharing ? 'is-active-yellow' : 'is-default-white'}`}
                onClick={onToggleScreenShare}
                aria-pressed={isScreenSharing}
              >
                <MonitorUp size={13} /> {isScreenSharing ? 'Sharing' : 'Share'}
              </button>
            )}
            <button
              type="button"
              className="party-pill-btn is-default-white"
              onClick={onLeaveSession || (() => window.history.back())}
            >
              Exit
            </button>
          </div>
        </div>
      </section>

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
      </section>
    </aside>
  );
}
