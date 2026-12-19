import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  createRuleboundState, evaluatePhrase, ruleboundSubmit, ruleboundShareText,
  activeRules, roundTime, hourlySeed, RULEBOUND,
} from './wave5Logic.js';
import { postGameSync } from './builtinGames.js';
import { waveBtn, waveShell, waveHud, useBestScore } from './wave3Shared.jsx';
import { ParticleBurst, copyResult, isMuted, shakeEl, sfx, toggleMuted, muteBtnStyle } from './juice.jsx';

/**
 * Rulebound — original CoPlay escalating-rule puzzle.
 * The Gatekeeper lets you through if your phrase obeys his rules.
 * Every round he adds another, more absurd rule — all of them must hold
 * at once, on the same phrase, against a shrinking clock. Three
 * rejected submissions and the gate slams. The rule order and the
 * gatekeeper's lucky number are seeded hourly, so the whole room faces
 * the identical pile-up.
 */

const GATE_LINES = [
  'State your phrase, traveller.',
  'Acceptable. The gate creaks. Another rule, then.',
  'Hmm. You bend well. Let us see how far.',
  'The gate is impressed. The gate is also petty.',
  'You are still here? Fine. More rules.',
  'Somewhere, a grammarian is weeping with joy.',
  'The gatekeeper is running out of reasonable demands.',
  'This is now legally a hostage negotiation.',
  'Almost through. The gate respects you. The gate fears you.',
];

function Gatekeeper({ mood }) {
  // Drawn SVG gatekeeper: hooded figure, lantern, mood by eyebrow/mouth.
  const brow = mood === 'angry' ? 'M38 52 L58 60 M102 52 L82 60' : 'M38 56 L58 54 M102 56 L82 54';
  const mouth = mood === 'angry' ? 'M58 96 Q70 88 82 96' : mood === 'pleased' ? 'M58 90 Q70 100 82 90' : 'M60 94 H80';
  return (
    <svg viewBox="0 0 140 130" width="104" height="96" aria-hidden="true">
      <defs>
        <radialGradient id="rb-lantern" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFE9A8" />
          <stop offset="100%" stopColor="#FF8A3D" stopOpacity="0.15" />
        </radialGradient>
      </defs>
      <circle cx="118" cy="86" r="26" fill="url(#rb-lantern)" />
      <rect x="108" y="70" width="20" height="28" rx="5" fill="#2B2110" stroke="#FFC95E" strokeWidth="3" />
      <circle cx="118" cy="84" r="6" fill="#FFE500" />
      <path d="M70 8 C38 8 26 40 28 78 L20 126 H120 L112 78 C114 40 102 8 70 8Z" fill="#241736" stroke="#7C5CBF" strokeWidth="4" strokeLinejoin="round" />
      <ellipse cx="70" cy="68" rx="34" ry="38" fill="#F2C894" />
      <path d="M36 62 A34 38 0 0 1 104 62 L104 48 A34 30 0 0 0 36 48Z" fill="#3B2A5E" />
      <path d={brow} stroke="#241736" strokeWidth="5" strokeLinecap="round" fill="none" />
      <circle cx="53" cy="70" r="4.5" fill="#241736" />
      <circle cx="87" cy="70" r="4.5" fill="#241736" />
      <path d={mouth} stroke="#8A4B2A" strokeWidth="4" strokeLinecap="round" fill="none" />
      <circle cx="44" cy="86" r="6" fill="#F0A868" opacity="0.65" />
      <circle cx="96" cy="86" r="6" fill="#F0A868" opacity="0.65" />
    </svg>
  );
}

export default function Rulebound() {
  const stateRef = useRef(null);
  if (!stateRef.current) stateRef.current = createRuleboundState(hourlySeed());
  const state = stateRef.current;
  const [phrase, setPhrase] = useState('');
  const [phase, setPhase] = useState('idle'); // idle | playing | over
  const [timeLeft, setTimeLeft] = useState(roundTime(0));
  const [mood, setMood] = useState('calm');
  const [stamp, setStamp] = useState(0);
  const [copied, setCopied] = useState(false);
  const [mutedUi, setMutedUi] = useState(isMuted());
  const [, setTick] = useState(0);
  const [best, recordBest] = useBestScore('cogether_best_rulebound');
  const cardRef = useRef(null);
  const inputRef = useRef(null);

  const results = useMemo(
    () => evaluatePhrase(state, phrase),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phrase, state.round, phase]
  );
  const allPass = results.every((r) => r.pass);
  const rulesInForce = activeRules(state).length;

  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const id = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 0.1) {
          clearInterval(id);
          state.over = true;
          setPhase('over');
          setMood('angry');
          sfx.thud();
          recordBest(state.score);
          postGameSync({ score: state.score, over: true, won: false });
          return 0;
        }
        return t - 0.1;
      });
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, state.round]);

  const start = () => {
    stateRef.current = createRuleboundState(hourlySeed());
    setPhrase('');
    setMood('calm');
    setTimeLeft(roundTime(0));
    setTick((t) => t + 1);
    postGameSync({ score: 0 });
    setPhase('playing');
    setTimeout(() => inputRef.current && inputRef.current.focus(), 60);
  };

  const submit = () => {
    if (phase !== 'playing') return;
    const out = ruleboundSubmit(state, phrase, timeLeft);
    setTick((t) => t + 1);
    if (!out.ok) {
      sfx.buzz();
      shakeEl(cardRef.current);
      setMood('angry');
      if (state.over) {
        setPhase('over');
        recordBest(state.score);
        postGameSync({ score: state.score, over: true, won: false });
      }
      return;
    }
    sfx.stamp();
    setStamp((n) => n + 1);
    setMood('pleased');
    postGameSync({
      score: state.score,
      board: `${rulesInForce} rules satisfied`,
      over: state.over,
      won: state.won,
    });
    if (state.over) {
      sfx.fanfare();
      setPhase('over');
      recordBest(state.score);
    } else {
      setTimeLeft(roundTime(state.round));
      setTimeout(() => setMood('calm'), 1400);
    }
  };

  const share = async () => {
    const ok = await copyResult(ruleboundShareText(state));
    setCopied(ok);
    setTimeout(() => setCopied(false), 2200);
  };

  const line = phase === 'over'
    ? (state.won
      ? 'Impossible. Magnificent. The gate swings open — go, before I invent another rule.'
      : 'The gate slams shut. Somewhere, a rule you broke is smiling.')
    : GATE_LINES[Math.min(state.round, GATE_LINES.length - 1)];

  return (
    <div style={{ ...waveShell('#1a1230'), justifyContent: 'flex-start', overflowY: 'auto' }}>
      <div style={waveHud}>
        <span style={{ fontSize: 22, fontWeight: 900 }}>Rulebound</span>
        <span>Rules <b style={{ color: '#FFE500', fontSize: 20 }}>{rulesInForce}/{state.order.length}</b></span>
        <span>Score <b style={{ color: '#FFE500', fontSize: 20 }}>{state.score.toLocaleString()}</b></span>
        <span aria-label={`${RULEBOUND.strikes - state.strikes} strikes left`} style={{ color: '#F87171', fontWeight: 900 }}>
          {'✕'.repeat(state.strikes)}{'·'.repeat(Math.max(0, RULEBOUND.strikes - state.strikes))}
        </span>
        <span style={{ opacity: 0.85 }}>Best {best.toLocaleString()}</span>
        <button type="button" style={muteBtnStyle} onClick={() => setMutedUi(toggleMuted())}>
          {mutedUi ? 'Sound off' : 'Sound on'}
        </button>
      </div>

      <div
        ref={cardRef}
        style={{
          position: 'relative', width: 'min(94vw, 620px)', borderRadius: 22,
          padding: '16px 18px', boxSizing: 'border-box',
          background: 'linear-gradient(165deg, #FBF3DC, #F3E2B8 60%, #EAD29A)',
          color: '#33240E', border: '3px solid #8A6A34',
          boxShadow: '0 18px 44px rgba(0,0,0,0.55), inset 0 0 60px rgba(160,110,40,0.25)',
        }}
      >
        {stamp > 0 && (
          <ParticleBurst key={stamp} burstKey={stamp} colors={['#B91C2E', '#FFC95E', '#8A6A34', '#fff']} onDone={() => setStamp(0)} />
        )}
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <Gatekeeper mood={mood} />
          <div>
            <div style={{ fontWeight: 900, fontSize: 17, letterSpacing: 0.4 }}>THE GATEKEEPER</div>
            <div style={{ fontSize: 15, lineHeight: 1.45, fontStyle: 'italic' }} aria-live="polite">“{line}”</div>
            {phase === 'playing' && (
              <div style={{ marginTop: 8, height: 8, borderRadius: 999, background: 'rgba(51,36,14,0.18)', overflow: 'hidden' }}>
                <div style={{
                  height: '100%',
                  width: `${Math.max(0, (timeLeft / roundTime(state.round)) * 100)}%`,
                  background: timeLeft < 10 ? '#B91C2E' : '#8A6A34',
                  transition: 'width 100ms linear',
                }} />
              </div>
            )}
            {phase === 'playing' && (
              <div style={{ fontSize: 12, fontWeight: 800, marginTop: 4 }}>
                {Math.ceil(timeLeft)}s before he loses patience
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 14 }}>
          {results.map(({ rule, pass }, i) => (
            <div
              key={rule.id}
              style={{
                display: 'flex', gap: 10, alignItems: 'baseline',
                padding: '7px 12px', borderRadius: 12, fontSize: 14.5,
                background: pass ? 'rgba(52,140,80,0.18)' : 'rgba(185,28,46,0.10)',
                border: `1px solid ${pass ? 'rgba(52,140,80,0.5)' : 'rgba(185,28,46,0.35)'}`,
                opacity: phase === 'idle' ? 0.55 : 1,
              }}
            >
              <span style={{ fontWeight: 900, color: pass ? '#1E7A46' : '#B91C2E', minWidth: 34 }}>
                {i + 1}. {pass ? '✓' : '✕'}
              </span>
              <span>{rule.text(state.ctx)}</span>
            </div>
          ))}
        </div>

        {phase !== 'idle' && (
          <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
            <input
              ref={inputRef}
              value={phrase}
              disabled={phase !== 'playing'}
              onChange={(e) => setPhrase(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
              placeholder="Type your phrase here…"
              aria-label="Your phrase for the gatekeeper"
              style={{
                flex: '1 1 260px', borderRadius: 14, border: '2px solid #8A6A34',
                background: 'rgba(255,252,240,0.95)', color: '#33240E',
                padding: '12px 14px', fontSize: 16, fontFamily: 'Barlow, sans-serif',
                outline: 'none',
              }}
            />
            <button
              type="button"
              onClick={submit}
              disabled={phase !== 'playing'}
              style={{
                border: 'none', borderRadius: 14, padding: '12px 22px', cursor: 'pointer',
                background: allPass && phase === 'playing'
                  ? 'linear-gradient(160deg,#D92638,#8F1220)'
                  : 'linear-gradient(160deg,#9A7B4F,#6E552F)',
                color: '#FFF7E0', fontWeight: 900, fontSize: 15,
                fontFamily: 'Barlow, sans-serif',
                boxShadow: '0 6px 16px rgba(90,20,20,0.4)',
              }}
            >
              {allPass ? 'Present phrase' : 'Present anyway'}
            </button>
          </div>
        )}
        {phase === 'playing' && (
          <div style={{ fontSize: 12.5, marginTop: 8, opacity: 0.8 }}>
            {phrase.trim().length} characters · {results.filter((r) => r.pass).length}/{results.length} rules satisfied
            {' '}· a rejected phrase costs a strike ({RULEBOUND.strikes} strikes ends the run)
          </div>
        )}
      </div>

      {phase === 'idle' && (
        <button type="button" style={waveBtn} onClick={start}>Face the gatekeeper</button>
      )}
      {phase === 'over' && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" style={waveBtn} onClick={start}>Try the gate again</button>
          <button type="button" style={waveBtn} onClick={share}>{copied ? 'Copied!' : 'Copy result'}</button>
        </div>
      )}
      <div style={{ fontSize: 12, opacity: 0.7, textAlign: 'center' }}>
        Same rule pile-up and lucky number ({state.ctx.lucky}) for everyone in the room this hour · score syncs live
      </div>
    </div>
  );
}
