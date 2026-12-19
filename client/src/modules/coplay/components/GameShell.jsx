import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronRight, ChevronLeft, Trophy } from 'lucide-react';
import { getGameProviderAdapter, GameLaunchError } from '../services/GameProviderAdapter.js';
import { GameMode } from '../gameSchema.js';
import { useWebRTC } from '../../../core/useWebRTC.js';
import AppNavShell from '../../../components/common/AppNavShell.jsx';
import GameHeader from './GameHeader.jsx';
import GameViewport from './GameViewport.jsx';
import GameSocialRail from './GameSocialRail.jsx';
import RoomBar from './RoomBar.jsx';
import { useSpeaking } from './useSpeaking.js';
import { buildInviteLink, parsePlayMode, seedFromRoom, rotateRoomCode, loadSoloProgress, saveSoloProgress, PLAY_MODES } from '../roomInvite.js';
import ChallengeModal from './ChallengeModal.jsx';
import LeaderboardModal from './LeaderboardModal.jsx';
import DraggableCameraOverlay from './DraggableCameraOverlay.jsx';
import PlayWithFriendModal from './PlayWithFriendModal.jsx';
import FriendsModal from '../../social/FriendsModal.jsx';
import ProfileModal from '../../auth/ProfileModal.jsx';
import { useSocial } from '../../../core/SocialContext.jsx';
import { useAuth } from '../../../core/AuthContext.jsx';
import { getSignalingUrl } from '../../../core/signalingConfig.js';
import { isBuiltinGame } from '../games/builtinGames.js';
import './GameShell.css';

const SIGNALING_URL = getSignalingUrl();

/**
 * Universal GameShell
 * The shared production gameplay shell for EVERY game in CoGether.
 * Features:
 * 1. Physical 3D PC Monitor matching the CoGether landing page.
 * 2. Strictly no-scroll layout (fits available viewport with 0 vertical scrolling).
 * 3. Working edge-to-edge Fullscreen mode (hides stand, top nav, margins).
 * 4. Collapsible right-side party & live chat sidebar with arrow control.
 * 5. Combined & Separate modes for live video calling and chat.
 * 6. Real WebRTC video, microphone, and Socket.IO party messaging.
 */
export default function GameShell({
  game,
  onClose,
  initialMode = 'SINGLE_PLAYER', // 'SINGLE_PLAYER' | 'CHALLENGE'
  initialPlayMode = null, // 'solo' | 'together' | 'multiplayer' (URL ?play= wins)
  initialRoomId = null,
  currentUsername = 'Player',
  onSelectService,
  onBackToHome
}) {
  const [activeMode, setActiveMode] = useState(initialMode);
  // Room mode: URL ?play= > hub-provided initialPlayMode > together
  // (invite links and legacy opens keep room/chat/invite working).
  const [playMode, setPlayMode] = useState(() => {
    const urlPlay = typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('play') : null;
    if (PLAY_MODES.includes(urlPlay)) return urlPlay;
    if (PLAY_MODES.includes(initialPlayMode)) return initialPlayMode;
    return parsePlayMode(typeof window !== 'undefined' ? window.location.search : '',
      { hasInvite: Boolean(initialRoomId) });
  });
  const isSolo = playMode === 'solo';
  // Same seed both sides: from the invite link when present, else
  // derived from the room code. Fixed for the session so rotating
  // the invite link does not restart the game.
  const [seed] = useState(() => {
    const fromUrl = typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('seed') : null;
    return fromUrl || seedFromRoom(initialRoomId || rotateRoomCode());
  });
  const [soloProgress, setSoloProgress] = useState(() => loadSoloProgress(
    typeof window !== 'undefined' ? window.localStorage : null, game?.id));
  const [rotatingInvite, setRotatingInvite] = useState(false);
  const privateRoomRequestedRef = useRef(false);
  const [roomId, setRoomId] = useState(() => initialRoomId || 'duel-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')); // 40-bit, was 4-digit guessable
  const [loading, setLoading] = useState(true);
  const [launchError, setLaunchError] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [videoLayoutMode, setVideoLayoutMode] = useState('COMBINED'); // 'COMBINED' | 'SEPARATE'
  // Camera/mic UI state mirrors useWebRTC (single source of truth).
  // Solo mode does not auto-start media: the overlay shows a
  // "Turn on camera" affordance and one click acquires the stream.
  const [isMicActive, setIsMicActive] = useState(false);
  const [isCamActive, setIsCamActive] = useState(false);
  const [isCameraOverlayVisible, setIsCameraOverlayVisible] = useState(true);

  const handleToggleMic = () => { webrtc.toggleMic?.(); };

  const handleToggleCamera = () => {
    setIsCameraOverlayVisible(true);
    webrtc.toggleCamera?.();
  };
  const [showChallengeModal, setShowChallengeModal] = useState(false);
  const [showPlayWithFriendModal, setShowPlayWithFriendModal] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const { user, profile, accessToken } = useAuth();
  const {
    isSocialModalOpen, setIsSocialModalOpen, unreadSummary,
    friends, pendingRequests, searchUsers, sendFriendRequest,
    respondFriendRequest, removeFriend, cancelFriendRequest, createPrivateRoom
  } = useSocial();

  // Challenge Sync & Arena State
  const [isLocalReady, setIsLocalReady] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [challengeStarted, setChallengeStarted] = useState(false);
  const [localScore, setLocalScore] = useState(0);
  const [localOver, setLocalOver] = useState(false);
  const [localWon, setLocalWon] = useState(false);

  const containerRef = useRef(null);
  const viewportRef = useRef(null);
  const adapterRef = useRef(null);
  const countdownTimerRef = useRef(null);

  // Normalize game object properties (n -> title, thumb -> thumbnail) - Memoized to prevent infinite re-launch
  const normalizedGame = React.useMemo(() => {
    if (!game) return null;
    const isBuiltin = isBuiltinGame(game.id); // rendered in-room, no iframe
    let url = game.launchUrl || game.url || (isBuiltin ? '' : `/games/${game.id}/index.html`);
    if (game.id === 'afterhours' && !url.includes('autoplay=true')) {
      url += (url.includes('?') ? '&' : '?') + 'autoplay=true';
    }
    if (!isBuiltin && url && playMode !== 'solo' && !url.includes('seed=')) {
      url += (url.includes('?') ? '&' : '?') + `seed=${encodeURIComponent(seed)}`;
    }
    return {
      ...game,
      title: game.title || game.n || 'Arcade Game',
      thumbnail: game.thumbnail || game.thumb || '',
      category: game.category || game.cat || 'Arcade',
      launchUrl: url,
      // Never assume a game is licensed/available: only games explicitly
      // marked playable (ok + a real launch URL) get available defaults.
      distributionStatus: game.distributionStatus || (game.ok && (game.launchUrl || game.url || isBuiltin) ? 'AVAILABLE' : 'UNAVAILABLE'),
      licenseStatus: game.licenseStatus || (isBuiltin ? 'ORIGINAL_BUILTIN' : game.ok && (game.launchUrl || game.url) ? 'VERIFIED_OPEN_SOURCE' : 'PENDING_REVIEW')
    };
  }, [game?.id, game?.launchUrl, game?.title, game?.thumb, game?.thumbnail, playMode, seed]);

  // WebRTC Connection for real-time duel, cameras, and data sync
  const webrtc = useWebRTC(roomId, currentUsername, SIGNALING_URL, { autoStartMedia: false });

  useEffect(() => { setIsCamActive(Boolean(webrtc.cameraEnabled && webrtc.localStream)); },
    [webrtc.cameraEnabled, webrtc.localStream]);
  useEffect(() => { setIsMicActive(Boolean(webrtc.micEnabled && webrtc.localStream)); },
    [webrtc.micEnabled, webrtc.localStream]);

  // STRICT REQUIREMENT: Prevent game controls (Arrows, Space, WASD) from scrolling the webpage
  useEffect(() => {
    const handlePreventPageScroll = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (e.target && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
          e.preventDefault();
        }
      }
    };
    window.addEventListener('keydown', handlePreventPageScroll, { passive: false });
    return () => window.removeEventListener('keydown', handlePreventPageScroll);
  }, []);

  // Lock body overflow strictly while GameShell is mounted
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Launch game session via sandboxed provider adapter
  const launchGame = useCallback(async () => {
    setLoading(true);
    setLaunchError(null);

    if (adapterRef.current) {
      adapterRef.current.destroy();
      adapterRef.current = null;
    }

    if (!normalizedGame) {
      setLaunchError(new GameLaunchError('No game metadata provided', 'ERR_NULL_GAME'));
      setLoading(false);
      return;
    }

    if (isBuiltinGame(normalizedGame.id)) {
      // Built-in game: GameViewport/GameSplitArena render it directly.
      setLaunchError(null);
      setLoading(false);
      return;
    }

    try {
      const adapter = getGameProviderAdapter(normalizedGame);
      adapterRef.current = adapter;

      if (!viewportRef.current) {
        throw new GameLaunchError('Game viewport container not ready', 'ERR_NO_VIEWPORT');
      }

      viewportRef.current.innerHTML = '';

      await adapter.launch(viewportRef.current, {
        onLoaded: () => setLoading(false),
        onError: (err) => {
          setLoading(false);
          setLaunchError(err);
        }
      });
    } catch (err) {
      setLoading(false);
      setLaunchError(err instanceof GameLaunchError ? err : new GameLaunchError(err.message, 'ERR_UNEXPECTED'));
    }
  }, [normalizedGame]);

  useEffect(() => {
    launchGame();

    return () => {
      if (adapterRef.current) {
        adapterRef.current.destroy();
        adapterRef.current = null;
      }
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current);
      }
    };
  }, [launchGame]);

  // Fullscreen Management via native browser API on the top-level game shell root
  const handleToggleFullscreen = () => {
    if (!containerRef.current) return;

    if (!isFullscreen) {
      setIsFullscreen(true);
      if (containerRef.current.requestFullscreen) {
        containerRef.current.requestFullscreen().catch((err) => {
          console.warn('Native requestFullscreen API skipped/blocked, utilizing CSS arcade fullscreen fallback.');
        });
      }
    } else {
      setIsFullscreen(false);
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch((err) => {
          console.warn('Exit Fullscreen caught:', err);
        });
      }
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Synchronized Countdown: 3, 2, 1, GO! -> Split Screen Opens
  const startCountdownSequence = useCallback(() => {
    let currentStep = 3;
    setCountdown(currentStep);

    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);

    countdownTimerRef.current = setInterval(() => {
      currentStep -= 1;
      if (currentStep > 0) {
        setCountdown(currentStep);
      } else if (currentStep === 0) {
        setCountdown('GO!');
        setChallengeStarted(true);
        setLocalOver(false);
        setLocalWon(false);
        setLocalScore(0);
      } else {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
        setCountdown(null);
      }
    }, 1000);
  }, []);

  // When challenge starts, launch game into the newly mounted split viewport
  useEffect(() => {
    if (challengeStarted) {
      const timer = setTimeout(() => {
        launchGame();
      }, 80);
      return () => clearTimeout(timer);
    }
  }, [challengeStarted, launchGame]);

  // When readiness aligns or socket trigger received
  useEffect(() => {
    if (activeMode === 'CHALLENGE' && isLocalReady && webrtc.peerReady && countdown === null && !challengeStarted) {
      startCountdownSequence();
    }
  }, [activeMode, isLocalReady, webrtc.peerReady, countdown, challengeStarted, startCountdownSequence]);

  useEffect(() => {
    if (webrtc.challengeCountdown && countdown === null && !challengeStarted) {
      startCountdownSequence();
    }
  }, [webrtc.challengeCountdown, countdown, challengeStarted, startCountdownSequence]);

  // Listen for iframe game state postMessages (scores, tile grids, game over, game won)
  useEffect(() => {
    const handleMessage = (event) => {
      // Only accept score sync from our own embedded game iframe.
      if (event.origin !== window.location.origin) return;
      if (!event.data || event.data.type !== 'COPLAY_GAME_SYNC') return;

      const { payload } = event.data;
      if (!payload) return;

      if (typeof payload.score === 'number') {
        setLocalScore(payload.score);
        if (!isSolo) {
          webrtc.sendChallengeScore?.(payload.score, Boolean(payload.over || payload.won));
          // Board-sync relays unconditionally (challenge-score only
          // relays inside a running session), so it carries the live
          // score/board/seed the partner pane renders.
          webrtc.sendChallengeBoardSync?.({
            board: payload.board || null,
            score: payload.score,
            gameId: normalizedGame?.id,
            state: { seed, over: Boolean(payload.over), won: Boolean(payload.won) }
          });
        }
      } else if (payload.board && !isSolo) {
        webrtc.sendChallengeBoardSync?.({
          board: payload.board, score: localScore,
          gameId: normalizedGame?.id, state: { seed }
        });
      }

      if (payload.over) {
        setLocalOver(true);
        if (!isSolo) webrtc.sendPlayerEliminated?.(payload.score ?? localScore);
      }

      if (payload.won) {
        setLocalWon(true);
        if (!isSolo) webrtc.sendPlayerWon?.(payload.score ?? localScore);
      }

      if (isSolo && typeof payload.score === 'number') {
        setSoloProgress(saveSoloProgress(window.localStorage, normalizedGame?.id, {
          score: payload.score, finished: Boolean(payload.over || payload.won)
        }));
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [webrtc, isSolo, seed, normalizedGame?.id, localScore]);

  // Construct structured opponents array for Split-Screen Arena
  const opponents = Object.entries(webrtc.remoteStreams).map(([peerId, streamData], idx) => {
    const boardSync = webrtc.peerBoards?.[peerId] || null;
    // peerScore is the latest session score (no peer id kept by the
    // hook); use it only as a fallback for the first opponent.
    const score = boardSync?.score ?? (idx === 0 ? webrtc.peerScore?.score : undefined) ?? 0;
    return {
      id: peerId,
      username: streamData.username || boardSync?.username || 'Opponent',
      stream: streamData.stream,
      score,
      board: boardSync?.board || null,
      over: Boolean(webrtc.peerEliminated?.[peerId] || boardSync?.state?.over),
      won: Boolean(boardSync?.state?.won
        || (webrtc.peerWon && (webrtc.peerWon.peerId === peerId || Object.keys(webrtc.remoteStreams).length === 1))),
      micEnabled: streamData.micEnabled,
      cameraEnabled: streamData.cameraEnabled
    };
  });

  const handleEnterDuelArena = () => {
    if (isSolo) setPlayMode('together');
    setShowChallengeModal(false);
    setActiveMode('CHALLENGE');
    setIsLocalReady(false);
  };

  const handleLeaveSession = () => {
    if (activeMode === 'CHALLENGE') {
      setActiveMode('SINGLE_PLAYER');
      setChallengeStarted(false);
      setIsLocalReady(false);
      setCountdown(null);
      launchGame();
    } else {
      onClose();
    }
  };

  const handleToggleReady = () => {
    const nextState = !isLocalReady;
    setIsLocalReady(nextState);
    webrtc.sendChallengeReady(nextState);
  };

  const handlePlayAgain = () => {
    setIsLocalReady(false);
    setChallengeStarted(false);
    setLocalOver(false);
    setLocalWon(false);
    setLocalScore(0);
    launchGame();
  };

  const connectedPeerCount = Object.keys(webrtc.remoteStreams).length;

  // Discord-style invite: /room/<code>?mode=coplay&game=<id> lands a
  // friend (guest included) straight in this room, same game.
  const inviteLink = buildInviteLink({ roomId, gameId: normalizedGame?.id, play: isSolo ? 'together' : playMode, seed });

  // Keep the address bar on the shareable room URL so copy/refresh
  // rejoins this room instead of the catalog.
  useEffect(() => {
    if (!roomId || !normalizedGame?.id) return;
    const target = `/room/${encodeURIComponent(roomId)}?mode=coplay&game=${encodeURIComponent(normalizedGame.id)}&play=${playMode}&seed=${encodeURIComponent(seed)}`;
    if (window.location.pathname + window.location.search !== target) {
      window.history.replaceState(window.history.state, document.title, target);
    }
  }, [roomId, normalizedGame?.id, playMode, seed]);

  const speakingStreams = React.useMemo(() => {
    const map = { local: webrtc.localStream };
    for (const [peerId, data] of Object.entries(webrtc.remoteStreams)) map[peerId] = data?.stream || null;
    return map;
  }, [webrtc.localStream, webrtc.remoteStreams]);
  const speaking = useSpeaking(speakingStreams);

  const participants = [
    {
      id: 'local',
      name: currentUsername || 'Guest',
      isLocal: true,
      micEnabled: isMicActive,
      cameraEnabled: isCamActive,
      speaking: Boolean(speaking.local)
    },
    ...Object.entries(webrtc.remoteStreams).map(([peerId, data]) => ({
      id: peerId,
      name: data?.username || 'Player',
      isLocal: false,
      micEnabled: Boolean(data?.micEnabled),
      cameraEnabled: Boolean(data?.cameraEnabled),
      speaking: Boolean(speaking[peerId])
    }))
  ];

  const handlePlayModeChange = (next) => {
    if (!PLAY_MODES.includes(next) || next === playMode) return;
    setPlayMode(next);
    if (next === 'solo') {
      setChallengeStarted(false);
      if (webrtc.cameraEnabled) webrtc.toggleCamera?.();
      if (webrtc.micEnabled) webrtc.toggleMic?.();
    }
  };

  // Multiplayer host (signed in, not arriving via invite): a private
  // room unique to this account; guests/invitees keep the link's room.
  useEffect(() => {
    if (playMode !== 'multiplayer' || initialRoomId || privateRoomRequestedRef.current) return;
    if (!user?.id || user.isGuest || !normalizedGame?.id || !createPrivateRoom) return;
    privateRoomRequestedRef.current = true;
    createPrivateRoom(normalizedGame.id, { maxCapacity: 4 })
      .then((room) => {
        const code = room?.room_code || room?.roomCode;
        if (code) setRoomId(code);
      })
      .catch(() => { /* client room code keeps working */ });
  }, [playMode, initialRoomId, user?.id, user?.isGuest, normalizedGame?.id, createPrivateRoom]);

  // Rotate invite: server rotates the private-room code (old link +
  // pending invites die) when possible; otherwise a fresh client
  // room code moves the host, so the old link no longer reaches them.
  const handleRotateInvite = async () => {
    if (rotatingInvite) return;
    setRotatingInvite(true);
    try {
      let nextCode = null;
      if (accessToken && user?.id && !user.isGuest) {
        const res = await fetch(
          `${SIGNALING_URL}/api/v1/coplay/rooms/${encodeURIComponent(roomId)}/rotate`,
          { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } }
        ).catch(() => null);
        if (res?.ok) {
          const data = await res.json().catch(() => ({}));
          nextCode = data.room?.room_code || data.room?.roomCode || data.roomCode || null;
        }
      }
      setRoomId(nextCode || rotateRoomCode());
      setChallengeStarted(false);
      setIsLocalReady(false);
      setLocalOver(false);
      setLocalWon(false);
    } finally {
      setRotatingInvite(false);
    }
  };

  // Split pane mounts/unmounts the iframe slot on mode switch: relaunch.
  const firstModeRef = useRef(true);
  useEffect(() => {
    if (firstModeRef.current) { firstModeRef.current = false; return undefined; }
    const t = setTimeout(() => launchGame(), 80);
    return () => clearTimeout(t);
  }, [playMode, launchGame]);

  const friendsPanel = {
    canUseFriends: Boolean(user?.id && !user.isGuest),
    friends: friends || [],
    incoming: pendingRequests?.incoming || [],
    outgoing: pendingRequests?.outgoing || [],
    onSearch: searchUsers,
    onSendRequest: sendFriendRequest,
    onRespond: respondFriendRequest,
    onRemove: removeFriend,
    onCancel: cancelFriendRequest
  };

  return (
    <div className={`game-shell-root fade-in ${isFullscreen ? 'is-fullscreen' : ''} play-${playMode}`} ref={containerRef} data-play-mode={playMode}>
      {/* ── Top Game Header Bar (Matches Reference Design: Back to Overview | Afterhours | Solo | Invite friend) ── */}
      <GameHeader
        game={normalizedGame}
        mode={isSolo ? 'SINGLE_PLAYER' : activeMode}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onClose={onClose}
        roomId={roomId}
        onOpenChallenge={() => { if (isSolo) handlePlayModeChange('together'); setShowPlayWithFriendModal(true); }}
        hasActiveSession={!isSolo && activeMode === 'CHALLENGE'}
        isCamActive={isCamActive}
        isMicActive={isMicActive}
        onToggleCamera={isSolo ? undefined : handleToggleCamera}
        onToggleMic={isSolo ? undefined : handleToggleMic}
      />

      {/* ── Persistent room bar: invite link, participants, cam/mic/
          screen, voice status — always visible, never behind a tab ── */}
      {isSolo ? (
        <div className="solo-mode-bar" data-testid="solo-bar">
          <span className="solo-progress">
            Best {Math.max(soloProgress.best, localScore).toLocaleString()}
            {soloProgress.plays > 0 ? ` · ${soloProgress.plays} plays` : ''}
          </span>
          <button type="button" className="solo-bar-btn" data-testid="solo-leaderboard"
            onClick={() => setShowLeaderboardModal(true)}>
            <Trophy size={13} /> Leaderboard
          </button>
          <span className="room-bar-modes" role="group" aria-label="Play mode">
            <button type="button" className="room-bar-mode-btn is-active" aria-pressed="true">Solo</button>
            <button type="button" className="room-bar-mode-btn" data-testid="play-mode-together"
              onClick={() => handlePlayModeChange('together')}>Together</button>
            <button type="button" className="room-bar-mode-btn" data-testid="play-mode-multiplayer"
              onClick={() => handlePlayModeChange('multiplayer')}>Multi</button>
          </span>
        </div>
      ) : (
      <RoomBar
        playMode={playMode}
        onPlayModeChange={handlePlayModeChange}
        onRotateInvite={handleRotateInvite}
        rotatingInvite={rotatingInvite}
        friendsPanel={friendsPanel}
        roomId={roomId}
        inviteLink={inviteLink}
        participants={participants}
        connected={webrtc.connected}
        connectionState={webrtc.connectionState}
        micEnabled={isMicActive}
        cameraEnabled={isCamActive}
        isScreenSharing={webrtc.isScreenSharing}
        mediaError={webrtc.mediaError}
        mediaState={webrtc.mediaState}
        remoteStreams={webrtc.remoteStreams}
        cameraOverlayVisible={isCameraOverlayVisible}
        onToggleMic={handleToggleMic}
        onToggleCamera={handleToggleCamera}
        onToggleScreenShare={webrtc.toggleScreenShare}
        onRetryMedia={() => webrtc.startMedia?.({ video: true, audio: true })}
      />
      )}

      {/* ── Main Gameplay Body (Universal Monitor Stage + Collapsible Right Social Rail) ── */}
      <div className="game-shell-body">
        <div className="game-stage-column">
          <GameViewport
            game={normalizedGame}
            viewportRef={viewportRef}
            loading={loading}
            launchError={launchError}
            onRetry={launchGame}
            onBack={onClose}
            countdown={countdown}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
            onOpenChallenge={() => setShowPlayWithFriendModal(true)}
            onOpenLeaderboard={() => setShowLeaderboardModal(true)}
            isSplitArena={!isSolo}
            currentUsername={currentUsername}
            localScore={localScore}
            localOver={localOver}
            localWon={localWon}
            opponents={opponents}
            onPlayAgain={handlePlayAgain}
          />
        </div>

        

        {/* ── Right-Side Social Rail (Collapsible, Preserving Connection State) ── */}
        {!isFullscreen && !isSolo && (
          <div className="game-social-rail-container">
            <GameSocialRail
              roomId={roomId}
              inviteLink={inviteLink}
              speaking={speaking}
              selfSocketId={webrtc.socketRef?.current?.id || null}
              currentUsername={currentUsername}
              userProfile={profile}
              localStream={webrtc.localStream}
              remoteStreams={webrtc.remoteStreams}
              micEnabled={isMicActive}
              cameraEnabled={isCamActive}
              isScreenSharing={webrtc.isScreenSharing}
              connected={webrtc.connected}
              connectionState={webrtc.connectionState}
              peerConnectionStates={webrtc.peerConnectionStates}
              chatMessages={webrtc.chatMessages}
              onToggleMic={handleToggleMic}
              onToggleCamera={handleToggleCamera}
              onToggleScreenShare={webrtc.toggleScreenShare}
              onSendMessage={webrtc.sendChatMessage}
              onLeaveSession={handleLeaveSession}
              onOpenInviteFriend={() => setShowPlayWithFriendModal(true)}
              onOpenDirectMessages={() => setIsSocialModalOpen(true)}
              videoLayoutMode={videoLayoutMode}
              onToggleVideoLayout={() => setVideoLayoutMode(prev => prev === 'COMBINED' ? 'SEPARATE' : 'COMBINED')}
            />
          </div>
        )}
      </div>

      {/* ── Floating Camera Overlay (Supports Merge, Custom Move, and Curved Dock) ── */}
      {isCameraOverlayVisible && !isSolo && (
        <DraggableCameraOverlay
          mode={playMode}
          hidden={isSolo}
          localStream={webrtc.localStream}
          remoteStreams={webrtc.remoteStreams}
          currentUsername={currentUsername}
          socket={webrtc.socketRef?.current || null}
          micEnabled={isMicActive}
          cameraEnabled={isCamActive}
          mediaError={webrtc.mediaError}
          mediaState={webrtc.mediaState}
          onRequestCamera={handleToggleCamera}
          onToggleMic={handleToggleMic}
          onToggleCamera={handleToggleCamera}
          onClose={() => {
            setIsCameraOverlayVisible(false);
            if (webrtc.cameraEnabled) webrtc.toggleCamera?.();
          }}
        />
      )}

      {/* ── Challenge Room Invitation Modal ── */}
      {showChallengeModal && (
        <ChallengeModal
          game={normalizedGame}
          roomId={roomId}
          onClose={() => setShowChallengeModal(false)}
          onStartDuel={handleEnterDuelArena}
          connectedPeerCount={connectedPeerCount}
        />
      )}

      {/* ── Play With Friend / Invite Modal ── */}
      {showPlayWithFriendModal && (
        <PlayWithFriendModal
          game={normalizedGame}
          onClose={() => setShowPlayWithFriendModal(false)}
          onJoinRoom={(newRoomCode) => {
            if (isSolo) setPlayMode('together');
            setShowPlayWithFriendModal(false);
            setRoomId(newRoomCode);
            setActiveMode('CHALLENGE');
            setIsLocalReady(false);
          }}
          currentRoomId={roomId}
          connectedPeers={opponents}
        />
      )}

      {/* ── Leaderboard Modal ── */}
      {showLeaderboardModal && (
        <LeaderboardModal
          game={normalizedGame}
          onClose={() => setShowLeaderboardModal(false)}
          currentScore={localScore}
        />
      )}

      {/* ── Profile & Social Overlays ── */}
      {showProfileModal && (
        <ProfileModal
          isOpen={showProfileModal}
          onClose={() => setShowProfileModal(false)}
        />
      )}

      {isSocialModalOpen && (
        <FriendsModal
          isOpen={isSocialModalOpen}
          onClose={() => setIsSocialModalOpen(false)}
        />
      )}
    </div>
  );
}
