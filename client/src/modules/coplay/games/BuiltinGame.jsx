import React, { Suspense, lazy } from 'react';

/**
 * Lazy registry for in-room built-in games. Each game is its own chunk,
 * loaded only when its room opens — the catalog/hub bundle stays lean.
 */
const LAZY_GAMES = {
  'ttt': lazy(() => import('../components/TicTacDuel.jsx')),
  'lantern-dash': lazy(() => import('./LanternDash.jsx')),
  'monsoon-circuit': lazy(() => import('./MonsoonCircuit.jsx')),
  'prism-pop': lazy(() => import('./PrismPop.jsx')),
  'last-lighthouse': lazy(() => import('./LastLighthouse.jsx')),
  'quad-line': lazy(() => import('./QuadLine.jsx')),
  'echo-tiles': lazy(() => import('./EchoTiles.jsx')),
  'comet-catch': lazy(() => import('./CometCatch.jsx')),
  // 'mosaic-slide' gated for remaster (Sprint 4 quality audit).
  'tide-claim': lazy(() => import('./TideClaim.jsx')),
  'vault-cipher': lazy(() => import('./VaultCipher.jsx')),
  'metro-rush': lazy(() => import('./MetroRush.jsx')),
  'ember-vale': lazy(() => import('./EmberVale.jsx')),
  'harbour-stack': lazy(() => import('./HarbourStack.jsx')),
  'letter-lantern': lazy(() => import('./LetterLantern.jsx')),
  'serpent-trail': lazy(() => import('./SerpentTrail.jsx')),
  'kindred-elements': lazy(() => import('./KindredElements.jsx')),
  'rulebound': lazy(() => import('./Rulebound.jsx')),
  'pen-fight-3d': lazy(() => import('./PenFight3D.jsx')),
  'penguin-knockout': lazy(() => import('./PenguinKnockout.jsx')),
  'seven-stones': lazy(() => import('./SevenStones.jsx')),
};

export default function BuiltinGame({ gameId, currentUsername = 'You' }) {
  const Game = LAZY_GAMES[gameId];
  if (!Game) return null;
  return (
    <Suspense
      fallback={(
        <div style={{
          width: '100%', height: '100%', minHeight: 320, display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          background: 'radial-gradient(circle at 50% 30%, #1d1d2b, #07070a)',
          color: '#FFE500', fontFamily: 'Barlow, sans-serif',
          fontWeight: 800, letterSpacing: 2, fontSize: 13,
        }}>
          LOADING GAME…
        </div>
      )}
    >
      <Game currentUsername={currentUsername} />
    </Suspense>
  );
}
