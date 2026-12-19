import React, { useEffect, useRef, useState } from 'react';

/**
 * CoPlay shelf wordmark: thick playful soft-edged text with two realistic
 * plastic googly craft eyes centered BELOW the word. Pupils follow the
 * cursor anywhere on the page (smooth rAF lerp), letters bounce/tilt as
 * the cursor passes near them, eyes blink occasionally and pop on click.
 * Eyes are pure CSS (layered gradients) so the pupil can move inside the
 * clear plastic dome — photo-style, not emoji.
 */
const LETTERS = [
  { ch: 'C', cls: 'red', rot: -4 },
  { ch: 'o', cls: 'red', rot: 3 },
  { ch: 'P', cls: 'black', rot: -2 },
  { ch: 'l', cls: 'black', rot: 2 },
  { ch: 'a', cls: 'black', rot: -3 },
  { ch: 'y', cls: 'black', rot: 4 },
];

export default function CoPlayGooglyTitle() {
  const eyeRefs = [useRef(null), useRef(null)];
  const pupilRefs = [useRef(null), useRef(null)];
  const letterRefs = useRef([]);
  const [blinking, setBlinking] = useState(false);
  const [excited, setExcited] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    const cursor = { x: window.innerWidth / 2, y: 0 };
    const current = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
    const letterState = LETTERS.map(() => ({ lift: 0, tilt: 0 }));
    let raf = 0;
    let alive = true;

    const onMove = (e) => {
      cursor.x = e.clientX;
      cursor.y = e.clientY;
    };

    const tick = () => {
      if (!alive) return;
      eyeRefs.forEach((eyeRef, i) => {
        const eye = eyeRef.current;
        const pupil = pupilRefs[i].current;
        if (!eye || !pupil) return;
        const rect = eye.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = cursor.x - cx;
        const dy = cursor.y - cy;
        const dist = Math.hypot(dx, dy) || 1;
        // Big pupil (~55% of eye): travel keeps it inside the dome rim.
        const maxTravel = rect.width * 0.19;
        const reach = Math.min(dist / 240, 1);
        const tx = (dx / dist) * maxTravel * reach;
        const ty = (dy / dist) * maxTravel * reach;
        current[i].x += (tx - current[i].x) * 0.18;
        current[i].y += (ty - current[i].y) * 0.18;
        pupil.style.transform =
          `translate(calc(-50% + ${current[i].x.toFixed(2)}px), calc(-50% + ${current[i].y.toFixed(2)}px))`;
      });

      // Letters lift + tilt away as the cursor comes close, spring back.
      letterRefs.current.forEach((el, i) => {
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = cursor.x - cx;
        const dy = cursor.y - cy;
        const dist = Math.hypot(dx, dy);
        const near = Math.max(0, 1 - dist / 190);
        const targetLift = -near * near * 16;
        const targetTilt = LETTERS[i].rot + (dx > 0 ? -1 : 1) * near * 7;
        const s = letterState[i];
        s.lift += (targetLift - s.lift) * 0.22;
        s.tilt += (targetTilt - s.tilt) * 0.22;
        el.style.transform = `translateY(${s.lift.toFixed(2)}px) rotate(${s.tilt.toFixed(2)}deg)`;
      });

      raf = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    raf = requestAnimationFrame(tick);

    let blinkTimer = 0;
    let unblinkTimer = 0;
    const scheduleBlink = () => {
      blinkTimer = window.setTimeout(() => {
        if (!alive) return;
        setBlinking(true);
        unblinkTimer = window.setTimeout(() => {
          setBlinking(false);
          if (Math.random() < 0.25) {
            blinkTimer = window.setTimeout(() => {
              setBlinking(true);
              unblinkTimer = window.setTimeout(() => { setBlinking(false); scheduleBlink(); }, 130);
            }, 220);
          } else {
            scheduleBlink();
          }
        }, 140);
      }, 2400 + Math.random() * 2800);
    };
    scheduleBlink();

    return () => {
      alive = false;
      window.removeEventListener('pointermove', onMove);
      cancelAnimationFrame(raf);
      window.clearTimeout(blinkTimer);
      window.clearTimeout(unblinkTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pop = () => {
    setExcited(true);
    window.setTimeout(() => setExcited(false), 420);
  };

  return (
    <h1
      className={`coplay-googly-title${blinking ? ' is-blinking' : ''}${excited ? ' is-excited' : ''}`}
      aria-label="CoPlay"
      onClick={pop}
    >
      <span className="coplay-googly-word" aria-hidden="true">
        {LETTERS.map((l, i) => (
          <span
            key={i}
            ref={(el) => { letterRefs.current[i] = el; }}
            className={`coplay-googly-letter ${l.cls}`}
            style={{ transform: `rotate(${l.rot}deg)` }}
          >
            {l.ch}
          </span>
        ))}
      </span>
      <span className="coplay-googly-eyes" aria-hidden="true">
        {[0, 1].map((i) => (
          <span key={i} className={`coplay-googly-eye eye-${i}`} ref={eyeRefs[i]}>
            <span className="coplay-googly-cavity" />
            <span className="coplay-googly-pupil" ref={pupilRefs[i]}>
              <span className="coplay-googly-pupil-shine" />
            </span>
            <span className="coplay-googly-dome" />
            <span className="coplay-googly-rim" />
          </span>
        ))}
      </span>
    </h1>
  );
}
