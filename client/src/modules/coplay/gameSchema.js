/**
 * CoGether Game Schema & Type Definitions
 * Enforces production-quality game metadata, mode classification, and licensing transparency.
 */

export const GameMode = {
  SINGLE_PLAYER: 'SINGLE_PLAYER',
  LOCAL_COOP: 'LOCAL_COOP',
  ONLINE_MULTIPLAYER: 'ONLINE_MULTIPLAYER'
};

export const LicenseStatus = {
  UNKNOWN: 'UNKNOWN',
  PENDING_REVIEW: 'PENDING_REVIEW',
  LICENSE_VERIFIED: 'LICENSE_VERIFIED',
  AUTHORIZED: 'AUTHORIZED',
  DIRECT_LICENSE: 'DIRECT_LICENSE',
  DISTRIBUTOR_AUTHORIZED: 'DISTRIBUTOR_AUTHORIZED',
  REMOVED: 'REMOVED'
};

export const LaunchType = {
  LOCAL_SOURCE: 'LOCAL_SOURCE',
  DIRECT_EMBED: 'DIRECT_EMBED'
};

export const DistributionStatus = {
  AVAILABLE: 'AVAILABLE',
  UNAVAILABLE: 'UNAVAILABLE',
  GEO_RESTRICTED: 'GEO_RESTRICTED',
  MAINTENANCE: 'MAINTENANCE'
};

/**
 * Play modes offered on the game detail page and carried into the room
 * route as ?mode=coplay&game=<id>&play=<solo|together|multiplayer>.
 *  - solo:        play alone (vs AI / own score).
 *  - together:    2-person room, cameras side by side.
 *  - multiplayer: room with many players racing / taking turns.
 */
export const PlayMode = {
  SOLO: 'solo',
  TOGETHER: 'together',
  MULTIPLAYER: 'multiplayer'
};

export const PLAY_MODES = [PlayMode.SOLO, PlayMode.TOGETHER, PlayMode.MULTIPLAYER];

export const PLAY_MODE_LABELS = {
  [PlayMode.SOLO]: 'Single-player',
  [PlayMode.TOGETHER]: 'Together',
  [PlayMode.MULTIPLAYER]: 'Multiplayer'
};

/**
 * Mode capability for the 7 quality-shelf games. `playModes` is what the
 * detail page may offer; `gameType` is the game's primary nature, shown
 * as its type label. Every shelf game is playable solo (AI / own score)
 * and hostable in a together or multiplayer room (shared course/score).
 */
export const GAME_PLAY_MODES = {
  'metro-rush': { gameType: PlayMode.MULTIPLAYER, playModes: PLAY_MODES },
  'pen-fight-3d': { gameType: PlayMode.TOGETHER, playModes: PLAY_MODES },
  'penguin-knockout': { gameType: PlayMode.MULTIPLAYER, playModes: PLAY_MODES },
  'seven-stones': { gameType: PlayMode.TOGETHER, playModes: PLAY_MODES },
  'lantern-dash': { gameType: PlayMode.SOLO, playModes: PLAY_MODES },
  'monsoon-circuit': { gameType: PlayMode.SOLO, playModes: PLAY_MODES },
  'kindred-elements': { gameType: PlayMode.TOGETHER, playModes: PLAY_MODES }
};

/** Accept 'solo'|'together'|'multiplayer' and legacy numeric 1|2|3. */
export function normalizePlayMode(mode, fallback = PlayMode.SOLO) {
  if (PLAY_MODES.includes(mode)) return mode;
  if (mode === 1 || mode === '1') return PlayMode.SOLO;
  if (mode === 2 || mode === '2') return PlayMode.TOGETHER;
  if (mode === 3 || mode === '3') return PlayMode.MULTIPLAYER;
  return fallback;
}

/** Capability for a game object or id; unknown games default to solo+together. */
export function getGamePlayCapability(game) {
  const id = typeof game === 'string' ? game : game?.id;
  if (id && GAME_PLAY_MODES[id]) return GAME_PLAY_MODES[id];
  if (Array.isArray(game?.playModes) && game.playModes.length) {
    return {
      gameType: normalizePlayMode(game.gameType, game.playModes[0]),
      playModes: game.playModes.filter((m) => PLAY_MODES.includes(m))
    };
  }
  return { gameType: PlayMode.SOLO, playModes: [PlayMode.SOLO, PlayMode.TOGETHER] };
}

export function getGameTypeLabel(game) {
  return PLAY_MODE_LABELS[getGamePlayCapability(game).gameType];
}

/** Room-route query carrying the chosen play mode (invite flow preserved). */
export function buildCoPlayRoomUrl(roomId, gameId, playMode) {
  const params = new URLSearchParams({ mode: 'coplay' });
  if (gameId) params.set('game', gameId);
  params.set('play', normalizePlayMode(playMode));
  return `/room/${encodeURIComponent(roomId)}?${params.toString()}`;
}

export const GameCategory = {
  ALL: 'all',
  RUNNERS: 'runners',
  LOCAL_COOP: 'local_coop',
  MULTIPLAYER: 'multiplayer',
  ACTION: 'action',
  SPORTS: 'sports',
  PUZZLE: 'puzzle',
  ARCADE: 'arcade'
};

/**
 * Validate game metadata object
 * @param {Object} game 
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateGameMetadata(game) {
  const errors = [];
  if (!game.id) errors.push('Missing game.id');
  if (!game.title) errors.push('Missing game.title');
  if (!game.gameMode || !Object.values(GameMode).includes(game.gameMode)) {
    errors.push(`Invalid gameMode: ${game.gameMode}`);
  }
  if (!game.licenseStatus || !Object.values(LicenseStatus).includes(game.licenseStatus)) {
    errors.push(`Invalid licenseStatus: ${game.licenseStatus}`);
  }
  if (!game.distributionStatus || !Object.values(DistributionStatus).includes(game.distributionStatus)) {
    errors.push(`Invalid distributionStatus: ${game.distributionStatus}`);
  }
  return {
    valid: errors.length === 0,
    errors
  };
}
