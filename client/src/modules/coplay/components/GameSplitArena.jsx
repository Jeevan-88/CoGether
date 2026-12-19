import React, { useState, useEffect } from 'react';
import { Trophy, RotateCw, ArrowLeft } from 'lucide-react';
import CoGetherButton from './CoGetherButton.jsx';
import BuiltinGame from '../games/BuiltinGame.jsx';
import { isBuiltinGame } from '../games/builtinGames.js';
import { compareScores } from '../roomInvite.js';
import './GameSplitArena.css';

/**
 * Remote pane: the partner plays their own copy of the same game
 * (same room seed). No remote screen stream exists, so this shows
 * their live score/board honestly instead of faking a video feed.
 */
function RemotePane({ opponent, localScore }) {
  const oppScore = opponent.score || 0;
  const grid = opponent.board?.grid || opponent.grid;
  const hasGrid = Array.isArray(grid) && grid.length === 4;
  const tile = (val) => {
    if (!val) return { bg: 'rgba(238,228,218,0.35)', color: 'transparent' };
    const colors = {
      2: ['#eee4da', '#776e65'], 4: ['#ede0c8', '#776e65'], 8: ['#f2b179', '#f9f6f2'],
      16: ['#f59563', '#f9f6f2'], 32: ['#f67c5f', '#f9f6f2'], 64: ['#f65e3b', '#f9f6f2'],
      128: ['#edcf72', '#f9f6f2'], 256: ['#edcc61', '#f9f6f2'], 512: ['#edc850', '#f9f6f2'],
      1024: ['#edc53f', '#f9f6f2'], 2048: ['#edc22e', '#f9f6f2']
    };
    const [bg, color] = colors[val] || ['#3c3a32', '#f9f6f2'];
    return { bg, color };
  };
  const diff = oppScore - localScore;
  return (
    <div className="generic-opponent-stage">
      <div className="remote-score-card">
        <span className="remote-avatar">{(opponent.username || 'P')[0].toUpperCase()}</span>
        <span className="score-number">{oppScore.toLocaleString()}</span>
        <span className={`delta-pill ${diff > 0 ? 'delta-ahead' : diff < 0 ? 'delta-behind' : 'delta-tied'}`}>
          {diff > 0 ? `+${diff.toLocaleString()}` : diff < 0 ? `-${Math.abs(diff).toLocaleString()}` : 'Tied'}
        </span>
      </div>
      {hasGrid && (
        <div className="opponent-mini-grid-wrap">
          <div className="opponent-grid-2048">
            {grid.map((col, x) => (
              <div key={x} className="grid-col-2048">
                {(Array.isArray(col) ? col : []).map((cell, y) => {
                  const val = cell?.value || cell;
                  const { bg, color } = tile(val);
                  return (
                    <div key={`${x}-${y}`} className={`tile-cell-2048 ${val ? 'has-value' : 'empty'}`}
                      style={{ backgroundColor: bg, color }}>
                      {val ? <span>{val}</span> : null}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
      {opponent.over && <div className="opponent-eliminated-scrim fade-in"><span className="scrim-title">Finished · {oppScore.toLocaleString()}</span></div>}
      {opponent.won && <div className="opponent-winner-scrim fade-in"><span className="scrim-title-win">Won · {oppScore.toLocaleString()}</span></div>}
    </div>
  );
}

/**
 * GameSplitArena — side-by-side panes: your game + each partner's
 * live score/board. Used by together & multiplayer modes.
 */
export default function GameSplitArena({
  game,
  localViewportRef,
  currentUsername = 'You',
  localScore = 0,
  localOver = false,
  localWon = false,
  opponents = [],
  onPlayAgain,
  onBackToArcade
}) {
  const [matchOver, setMatchOver] = useState(false);
  const [winnerName, setWinnerName] = useState(null);

  useEffect(() => {
    if (matchOver || opponents.length === 0) return;
    if (localWon) { setMatchOver(true); setWinnerName(currentUsername); return; }
    const winning = opponents.find((o) => o.won);
    if (winning) { setMatchOver(true); setWinnerName(winning.username || 'Opponent'); return; }
    if (localOver && opponents.every((o) => o.over)) {
      const all = [{ name: currentUsername, score: localScore },
        ...opponents.map((o) => ({ name: o.username, score: o.score || 0 }))];
      all.sort((a, b) => b.score - a.score);
      setMatchOver(true); setWinnerName(all[0].name);
    } else if (!localOver && opponents.every((o) => o.over)) {
      setMatchOver(true); setWinnerName(currentUsername);
    }
  }, [localOver, localWon, localScore, opponents, matchOver, currentUsername]);

  const topOpponent = opponents.reduce((best, o) => (!best || (o.score || 0) > (best.score || 0) ? o : best), null);
  const standing = compareScores(localScore, topOpponent ? topOpponent.score || 0 : null);
  const banner = !topOpponent
    ? 'Waiting for a friend — share the invite link'
    : standing === 'ahead'
      ? `You lead by ${(localScore - (topOpponent.score || 0)).toLocaleString()}`
      : standing === 'behind'
        ? `${topOpponent.username || 'Friend'} leads by ${((topOpponent.score || 0) - localScore).toLocaleString()}`
        : 'Tied';
  const panes = 1 + Math.max(opponents.length, 1);

  return (
    <div className={`game-split-arena total-panes-${panes}`} data-testid="split-arena">
      <div className="arena-leader-banner" data-testid="leader-banner" role="status">{banner}</div>
      <div className="arena-grid-stage">
        <div className={`split-pane pane-local ${localOver ? 'is-eliminated' : ''}`}>
          <div className="pane-header-strip">
            <span className="player-name-text">{currentUsername} (you)</span>
            <span className="score-value">{localScore.toLocaleString()}</span>
          </div>
          <div className="pane-game-body">
            {isBuiltinGame(game?.id) ? (
              <div className="local-iframe-container">
                <BuiltinGame gameId={game.id} currentUsername={currentUsername} />
              </div>
            ) : (
              <div className="local-iframe-container" ref={localViewportRef} />
            )}
            {localOver && <div className="pane-eliminated-scrim fade-in"><span className="scrim-title">Finished · {localScore.toLocaleString()}</span></div>}
          </div>
        </div>

        {opponents.length === 0 ? (
          <div className="split-pane pane-waiting" data-testid="waiting-pane">
            <span className="remote-avatar">?</span>
            <span>Waiting…</span>
          </div>
        ) : opponents.map((opp, idx) => (
          <div key={opp.id || idx} className={`split-pane pane-opponent ${opp.over ? 'is-eliminated' : ''}`}>
            <div className="pane-header-strip">
              <span className="player-name-text">{opp.username || `Player ${idx + 2}`}</span>
              <span className="score-value">{(opp.score || 0).toLocaleString()}</span>
            </div>
            <div className="pane-game-body">
              <RemotePane opponent={opp} localScore={localScore} />
            </div>
          </div>
        ))}
      </div>

      {matchOver && (
        <div className="arena-victory-overlay fade-in">
          <div className="victory-modal-card">
            <Trophy size={40} className="trophy-gold" />
            <h2 className="victory-headline">{winnerName === currentUsername ? 'You won!' : `${winnerName} won`}</h2>
            <div className="victory-actions-deck">
              <CoGetherButton variant="primary" onClick={() => { setMatchOver(false); setWinnerName(null); onPlayAgain?.(); }} icon={RotateCw}>
                Play again
              </CoGetherButton>
              <CoGetherButton variant="secondary" onClick={onBackToArcade} icon={ArrowLeft}>
                Back
              </CoGetherButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
