import React, { useState } from 'react';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import './GameHeader.css';

/**
 * GameHeader — back + title ONLY. Mode switch, invite, mic and camera
 * each live in exactly one place (RoomBar / below-chat camera circles);
 * duplicating them here confused players.
 */
export default function GameHeader({ game, mode = 'SINGLE_PLAYER', onClose, hasActiveSession = false }) {
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const handleExitClick = () => {
    if (hasActiveSession || mode === 'CHALLENGE') setShowExitConfirm(true);
    else onClose();
  };
  const displayTitle = game?.title?.replace(/\(Official Open-Source\)/i, '').replace(/— Open Source/i, '').trim() || game?.n || 'CoPlay';
  return (
    <>
      <header className="game-header-bar">
        <div className="header-left-cluster">
          <button type="button" className="btn-header-back" onClick={handleExitClick}
            title="Back to Overview" aria-label="Back to Overview">
            <ArrowLeft size={14} /><span className="back-text">Back to Overview</span>
          </button>
          <h1 className="header-game-title">{displayTitle}</h1>
        </div>
      </header>
      {showExitConfirm && (
        <div className="exit-confirm-overlay fade-in">
          <div className="exit-confirm-card">
            <div className="exit-confirm-icon-wrap"><AlertTriangle size={30} /></div>
            <h3 className="exit-confirm-title">Leave game?</h3>
            <p className="exit-confirm-text">You are in a room with other players. Leaving ends your session.</p>
            <div className="exit-confirm-actions">
              <button type="button" className="btn-exit-cancel" onClick={() => setShowExitConfirm(false)}>Stay</button>
              <button type="button" className="btn-exit-confirm" onClick={() => { setShowExitConfirm(false); onClose(); }}>Leave room</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
