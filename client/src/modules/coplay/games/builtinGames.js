/**
 * Registry of CoPlay games rendered in-room as React components (no iframe,
 * no external assets). Catalog entries with these ids are playable without a
 * launchUrl; everything else needs a real launchUrl to be playable.
 * Keep this file tiny — hub/shell import it eagerly, game code is lazy.
 */
export const BUILTIN_GAME_IDS = new Set([
  'ttt',               // Tic Tac Duel
  'lantern-dash',      // endless runner
  'monsoon-circuit',   // top-down racing
  'prism-pop',         // match-3 puzzle
  'last-lighthouse',   // choice-based story
  'quad-line',         // connect four
  'echo-tiles',        // memory sequence
  'comet-catch',       // reaction tapper
  // 'mosaic-slide' gated 2026-12-19 (Sprint 4 quality audit): flat
  // numbered tiles, no escalation — listed as Remastering, not playable.
  // Component/logic kept for its remaster; re-add here when it returns.
  'tide-claim',        // disc-flipping strategy
  'vault-cipher',      // code deduction
  'metro-rush',        // flagship 3D endless runner (Three.js)
  'ember-vale',        // RPG-lite gauntlet
  'harbour-stack',     // crane timing stacker
  'letter-lantern',    // anagram rounds
  'serpent-trail',     // grid serpent
  'kindred-elements',  // discovery / crafting tree
  'rulebound',         // escalating-rule gatekeeper puzzle
  'pen-fight-3d',      // 3D desk pen flicking
  'penguin-knockout',  // ice arena bumper
  'seven-stones',      // lagori stack + rebuild
]);

export function isBuiltinGame(id) {
  return BUILTIN_GAME_IDS.has(id);
}

/**
 * Report score/state to GameShell using the same COPLAY_GAME_SYNC
 * postMessage contract the embedded iframe games use. GameShell validates
 * the origin and relays score/board/over/won to room partners.
 */
export function postGameSync(payload) {
  if (typeof window === 'undefined') return;
  window.postMessage(
    { type: 'COPLAY_GAME_SYNC', payload },
    window.location.origin
  );
}

/** True when a key event is aimed at a text field (e.g. room chat). */
export function isTypingTarget(event) {
  const t = event && event.target;
  return Boolean(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable));
}
