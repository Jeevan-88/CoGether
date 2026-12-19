import React, { useState } from 'react';
import { ArrowLeft, Play, Users } from 'lucide-react';
import { getGameLandingData } from '../gameLandingData.js';
import { isBuiltinGame } from '../games/builtinGames.js';
import {
  PlayMode,
  PLAY_MODE_LABELS,
  getGamePlayCapability,
  getGameTypeLabel,
} from '../gameSchema.js';
import { parseRoomCodeInput } from '../roomInvite.js';
import './AppleGameDetail.css';

/**
 * Game detail: one big image, then (scroll) title, type label, a small
 * simple description, and Solo / Play together. "Play together" opens a
 * minimal choice: Together (2-person room) vs Multiplayer (room).
 * The chosen mode is passed as onLaunchPlay(game, 'solo'|'together'|'multiplayer').
 */
export default function AppleGameDetail({
  game,
  onBackToCatalog,
  onLaunchPlay,
  onJoinCode,
}) {
  const [showRoomChoice, setShowRoomChoice] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const data = getGameLandingData(game?.id || '2048', game);
  const playable = Boolean(game && game.ok && (game.launchUrl || isBuiltinGame(game.id)));
  const { playModes } = getGamePlayCapability(game);
  const roomModes = playModes.filter((m) => m !== PlayMode.SOLO);
  const heroImage = game?.thumb || data.scenes?.[0]?.image;
  // Small, simple description: first sentence of the catalog copy.
  const description = (game?.d || data.subtitle || '').split(/(?<=[.!?])\s/)[0];

  const launch = (playMode) => {
    if (!playable) return;
    if (onLaunchPlay) onLaunchPlay(game, playMode);
  };

  return (
    <div className="game-detail-page">
      <button type="button" className="game-detail-back" onClick={onBackToCatalog}>
        <ArrowLeft size={16} /> All games
      </button>

      {heroImage && (
        <div className="game-detail-hero">
          <img src={heroImage} alt={data.title} />
        </div>
      )}

      <div className="game-detail-body">
        <div className="game-detail-copy">
          <span className="game-detail-type">{getGameTypeLabel(game)}</span>
          <h1>{data.title}</h1>
          {description && <p className="game-detail-desc">{description}</p>}
        </div>

        <div className="game-detail-actions">
          {playModes.includes(PlayMode.SOLO) && (
            <button
              type="button"
              className="game-detail-solo"
              data-play-mode="solo"
              disabled={!playable}
              onClick={() => launch(PlayMode.SOLO)}
            >
              <Play size={18} /> Solo
            </button>
          )}
          {roomModes.length > 0 && (
            <button
              type="button"
              className="game-detail-together"
              data-play-mode="together-choice"
              disabled={!playable}
              aria-expanded={showRoomChoice}
              onClick={() => (roomModes.length === 1
                ? launch(roomModes[0])
                : setShowRoomChoice((open) => !open))}
            >
              <Users size={18} /> Play together
            </button>
          )}
        </div>

        {showRoomChoice && roomModes.length > 1 && (
          <div className="game-detail-room-choice" role="group" aria-label="Room type">
            <button
              type="button"
              data-play-mode="together"
              onClick={() => launch(PlayMode.TOGETHER)}
            >
              <b>{PLAY_MODE_LABELS[PlayMode.TOGETHER]}</b>
              <span>2 people, cameras side by side</span>
            </button>
            <button
              type="button"
              data-play-mode="multiplayer"
              onClick={() => launch(PlayMode.MULTIPLAYER)}
            >
              <b>{PLAY_MODE_LABELS[PlayMode.MULTIPLAYER]}</b>
              <span>A room with many players</span>
            </button>
          </div>
        )}

        {playable && roomModes.length > 0 && (
          <form className="game-detail-join" onSubmit={(e) => {
            e.preventDefault();
            const code = parseRoomCodeInput(joinCode);
            if (!code) { setJoinError('Enter a valid room code or invite link'); return; }
            onJoinCode?.(game, code);
          }}>
            <input type="text" value={joinCode} data-testid="detail-join-code"
              onChange={(e) => { setJoinCode(e.target.value); setJoinError(''); }}
              placeholder="Have a code? duel-XXXXXXXX" aria-label="Room code" />
            <button type="submit" data-testid="detail-join-btn" disabled={!joinCode.trim()}>Join</button>
            {joinError && <span role="alert">{joinError}</span>}
          </form>
        )}

        {!playable && <p className="game-detail-note">Coming soon.</p>}
      </div>
    </div>
  );
}
