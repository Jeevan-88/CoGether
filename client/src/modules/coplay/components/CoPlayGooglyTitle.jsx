import React, { useEffect, useRef, useState } from 'react';

/**
 * CoPlay shelf wordmark: soft rounded text (no generated image) with two
 * realistic plastic googly eyes perched on the "o". Pupils follow the
 * cursor anywhere on the page (smooth rAF lerp), blink occasionally, and
 * the eyes pop on hover / click.
 */
export default function CoPlayGooglyTitle() {
  const eyeRefs = [useRef(null), useRef(null)];
  const pupilRefs = [useRef(null), useRef(null)];
  const [blinking, setBlinking] = useState(false);
  const [excited, setExcited] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return undefined;

    const cursor = { x: window.innerWidth / 2, y: 0 };
    const current = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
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
        // Pupil travel: stay inside the eyeball with a small plastic rim.
        const maxTravel = rect.width * 0.24;
        const reach = Math.min(dist / 220, 1); // ease in when cursor is close
        const tx = (dx / dist) * maxTravel * reach;
        const ty = (dy / dist) * maxTravel * reach;
        current[i].x += (tx - current[i].x) * 0.16;
        current[i].y += (ty - current[i].y) * 0.16;
        pupil.style.transform =
          `translate(calc(-50% + ${current[i].x.toFixed(2)}px), calc(-50% + ${current[i].y.toFixed(2)}px))`;
      });
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    raf = requestAnimationFrame(tick);

    // Occasional blink (sometimes a quick double-blink).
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
        <span className="coplay-googly-red">C</span>
        <span className="coplay-googly-o">
          o
          <span className="coplay-googly-eyes">
            {[0, 1].map((i) => (
              <span key={i} className={`coplay-googly-eye eye-${i}`} ref={eyeRefs[i]}>
                <span className="coplay-googly-pupil" ref={pupilRefs[i]} />
              </span>
            ))}
          </span>
        </span>
        <span className="coplay-googly-black">Play</span>
      </span>
    </h1>
  );
}
