import React, { useState, useEffect, useRef } from 'react';
import { getBackgroundById } from '../camera/BackgroundLibrary.js';
import { PersonSegmenter } from '../camera/PersonSegmenter.js';
import { MaskProcessor } from '../camera/MaskProcessor.js';
import { MergeCompositor } from '../camera/MergeCompositor.js';
import { clamp01, defaultStudioPositions, pickStudioPerson } from '../camera/cameraModes.js';
import './MergedCameraStage.css';

/**
 * MergedCameraStage — cutouts only, no chrome.
 * variant 'merge': cutouts in a shared room scene.
 * variant 'studio': fully transparent full-page layer (fixed, inset 0),
 * each cutout draggable anywhere on the page — not confined to a box.
 * The layer never blocks the page: only a press that lands on a person
 * starts a drag. Positions keyed by username, normalized 0..1 of the
 * page, so sync agrees across screen sizes.
 * All options live behind the overlay's arrow (DraggableCameraOverlay).
 */
export default function MergedCameraStage({
  localStream,
  remoteStreams = {},
  currentUsername = 'You',
  cameraEnabled = true,
  optedOutPeers = {},
  onFallbackToNormal,
  mediaError = null,
  mediaState = 'idle',
  onRequestCamera,
  variant = 'merge',
  backgroundId = 'living-room',
  customBgUrl = null,
  studioPositions = null,
  onStudioPositionsChange = null,
  personHeightRatio = null,
  hideOffPlaceholder = false,
}) {
  const isStudio = variant === 'studio';
  const [status, setStatus] = useState('loading');
  const [internalPositions, setInternalPositions] = useState({});
  const positions = studioPositions || internalPositions;

  const canvasRef = useRef(null);
  const compositorRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRefs = useRef({});
  const segmenterRef = useRef(null);
  const maskProcessorsRef = useRef(new Map());
  const dragRef = useRef(null);
  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const onPositionsRef = useRef(onStudioPositionsChange);
  onPositionsRef.current = onStudioPositionsChange;

  const seatIds = [currentUsername, ...Object.values(remoteStreams).map((p) => p.username || 'Friend')];

  // Seed default side-by-side studio spots for anyone new.
  useEffect(() => {
    if (!isStudio) return;
    const missing = seatIds.filter((id) => !positionsRef.current[id]);
    if (!missing.length) return;
    const defaults = defaultStudioPositions(seatIds);
    const next = { ...positionsRef.current };
    missing.forEach((id) => { next[id] = defaults[id]; });
    if (onPositionsRef.current) onPositionsRef.current(next);
    else setInternalPositions(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudio, seatIds.join('|')]);

  useEffect(() => {
    const video = localVideoRef.current;
    if (!video) return;
    if (localStream && cameraEnabled) {
      if (video.srcObject !== localStream) video.srcObject = localStream;
      video.play().catch(() => {});
    } else {
      video.srcObject = null;
    }
  }, [localStream, cameraEnabled]);

  useEffect(() => {
    Object.entries(remoteStreams).forEach(([id, peer]) => {
      const v = remoteVideoRefs.current[id];
      if (!v) return;
      if (peer.stream && peer.cameraEnabled !== false) {
        if (v.srcObject !== peer.stream) v.srcObject = peer.stream;
        v.play().catch(() => {});
      } else if (peer.cameraEnabled === false) {
        v.srcObject = null;
      }
    });
    Object.keys(remoteVideoRefs.current).forEach((id) => {
      if (!remoteStreams[id]) {
        compositorRef.current?.removeParticipant(id);
        delete remoteVideoRefs.current[id];
        maskProcessorsRef.current.delete(id);
      }
    });
  }, [remoteStreams]);

  // Compositor + segmenter lifecycle
  useEffect(() => {
    let mounted = true;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const compositor = new MergeCompositor(canvas, {
      transparent: isStudio,
      personHeightRatio: isStudio ? personHeightRatio : null,
    });
    compositorRef.current = compositor;
    compositor.setBackground(getBackgroundById(backgroundId, customBgUrl).dataUrl);

    const segmenter = new PersonSegmenter({ quality: 'AUTO', modelSelection: 1 });
    segmenterRef.current = segmenter;
    segmenter.init()
      .then(() => { if (mounted) setStatus('ready'); })
      .catch(() => { if (mounted) setStatus('error'); });

    let raf;
    const loop = () => {
      if (!document.hidden) compositor.render();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const fit = () => {
      const cw = canvas.clientWidth;
      const ch = canvas.clientHeight;
      if (!cw || !ch) return;
      // Studio canvas spans the whole page: cap the backing store so a
      // big monitor does not turn cutouts into a full-screen render bill.
      const scale = isStudio
        ? Math.min(window.devicePixelRatio || 1, 1.5, 1600 / cw, 900 / ch)
        : Math.min(window.devicePixelRatio || 1, 2, 1280 / cw, 720 / ch);
      const w = Math.max(320, Math.round(cw * scale));
      const h = Math.max(180, Math.round(ch * scale));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    ro?.observe(canvas);

    return () => {
      mounted = false;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      segmenter.dispose();
      compositor.dispose();
      compositorRef.current = null;
      segmenterRef.current = null;
    };
    // Variant switch remounts via key from the overlay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudio]);

  useEffect(() => {
    compositorRef.current?.setBackground(getBackgroundById(backgroundId, customBgUrl).dataUrl);
  }, [backgroundId, customBgUrl]);

  useEffect(() => {
    compositorRef.current?.setCustomPositions(isStudio ? positions : {});
  }, [isStudio, positions]);

  useEffect(() => {
    compositorRef.current?.setPersonHeightRatio(isStudio ? personHeightRatio : null);
  }, [isStudio, personHeightRatio]);

  const getMaskProcessor = (id) => {
    if (!maskProcessorsRef.current.has(id)) {
      maskProcessorsRef.current.set(id, new MaskProcessor({ temporalSmoothing: 0.72 }));
    }
    return maskProcessorsRef.current.get(id);
  };

  // Register raw participants immediately: plain tile until a mask lands,
  // so video never waits on segmentation.
  useEffect(() => {
    const compositor = compositorRef.current;
    if (!compositor) return;
    if (localStream && cameraEnabled && !optedOutPeers.local && localVideoRef.current) {
      compositor.updateParticipant('local', {
        video: localVideoRef.current, isLocal: true,
        name: currentUsername, seatKey: currentUsername, cameraEnabled: true,
      });
    } else {
      compositor.removeParticipant('local');
    }
    Object.entries(remoteStreams).forEach(([id, peer]) => {
      if (peer.stream && peer.cameraEnabled !== false && !optedOutPeers[id] && remoteVideoRefs.current[id]) {
        compositor.updateParticipant(id, {
          video: remoteVideoRefs.current[id], isLocal: false,
          name: peer.username || 'Friend', seatKey: peer.username || id, cameraEnabled: true,
        });
      } else {
        compositor.removeParticipant(id);
      }
    });
  }, [localStream, remoteStreams, cameraEnabled, optedOutPeers, currentUsername, status]);

  // Segmentation loop (~18fps, skip while a pass is still running)
  useEffect(() => {
    if (status !== 'ready') return undefined;
    let running = false;
    const tick = async () => {
      if (running || document.hidden) return;
      running = true;
      try {
        const segmenter = segmenterRef.current;
        const compositor = compositorRef.current;
        if (!segmenter || !compositor) return;
        const people = [
          ...(localStream && cameraEnabled && !optedOutPeers.local
            ? [{ id: 'local', video: localVideoRef.current, isLocal: true, name: currentUsername, seatKey: currentUsername }]
            : []),
          ...Object.entries(remoteStreams)
            .filter(([id, peer]) => peer.stream && peer.cameraEnabled !== false && !optedOutPeers[id])
            .map(([id, peer]) => ({
              id, video: remoteVideoRefs.current[id], isLocal: false,
              name: peer.username || 'Friend', seatKey: peer.username || id,
            })),
        ];
        for (const person of people) {
          const v = person.video;
          if (!v || v.readyState < 2 || !v.videoWidth) continue;
          try {
            const result = await segmenter.segment(v);
            if (!result?.maskCanvas) continue;
            const detected = result.bounds?.detected !== false;
            compositor.updateParticipant(person.id, {
              video: v,
              maskCanvas: detected ? getMaskProcessor(person.id).process(result.maskCanvas) : null,
              isLocal: person.isLocal, name: person.name, seatKey: person.seatKey,
              bounds: result.bounds, cameraEnabled: true,
            });
          } catch { /* keep last good mask / raw tile */ }
        }
      } finally {
        running = false;
      }
    };
    const interval = setInterval(tick, 55);
    return () => clearInterval(interval);
  }, [status, optedOutPeers, cameraEnabled, localStream, remoteStreams, currentUsername]);

  // Studio: drag each cutout anywhere on the page. The canvas layer is
  // pointer-events:none, so the page underneath stays fully usable;
  // window-level hit-testing starts a drag only when the press lands
  // on a person (and never on buttons/inputs/panels).
  useEffect(() => {
    if (!isStudio) return undefined;
    const pointOf = (e) => ({
      x: clamp01(e.clientX / Math.max(1, window.innerWidth)),
      y: clamp01(e.clientY / Math.max(1, window.innerHeight)),
    });
    const applyDrag = (e, final = false) => {
      const drag = dragRef.current;
      if (!drag) return;
      const point = pointOf(e);
      const next = {
        ...positionsRef.current,
        [drag.seatKey]: {
          ...(positionsRef.current[drag.seatKey] || { scale: 1 }),
          x: clamp01(point.x + drag.dx),
          y: clamp01(point.y + drag.dy),
        },
      };
      if (onPositionsRef.current) onPositionsRef.current(next, { final });
      else setInternalPositions(next);
    };
    const onDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target?.closest?.('button, input, textarea, select, a, [role="button"], .camera-panel, .chat-camera-dropdown')) return;
      const compositor = compositorRef.current;
      if (!compositor) return;
      const point = pointOf(e);
      const hit = pickStudioPerson(compositor.getParticipantCenters(), point);
      if (!hit) return; // not on a person: page keeps the press
      e.preventDefault();
      e.stopPropagation();
      dragRef.current = { seatKey: hit.seatKey, dx: hit.x - point.x, dy: hit.y - point.y };
      document.documentElement.classList.add('studio-dragging');
    };
    const onMove = (e) => {
      if (dragRef.current) { applyDrag(e); return; }
      // Grab cursor only while hovering a cutout.
      const compositor = compositorRef.current;
      if (!compositor || e.pointerType === 'touch') return;
      const over = pickStudioPerson(compositor.getParticipantCenters(), pointOf(e));
      const cursor = over ? 'grab' : '';
      if (document.body.style.cursor !== cursor) document.body.style.cursor = cursor;
    };
    const onUp = (e) => {
      if (!dragRef.current) return;
      applyDrag(e, true); // final position always syncs (no throttle drop)
      dragRef.current = null;
      document.documentElement.classList.remove('studio-dragging');
      document.body.style.cursor = '';
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      dragRef.current = null;
      document.documentElement.classList.remove('studio-dragging');
      document.body.style.cursor = '';
    };
  }, [isStudio]);

  const noOneOnCamera = (!localStream || !cameraEnabled) && Object.keys(remoteStreams).length === 0;

  return (
    <div
      className={`merged-camera-stage-root ${isStudio ? 'is-studio' : 'is-merge'}`}
      data-testid={isStudio ? 'studio-fullpage-layer' : undefined}
      data-studio-positions={isStudio ? JSON.stringify(positions) : undefined}
    >
      <video ref={localVideoRef} autoPlay playsInline muted className="merged-hidden-video" />
      {Object.entries(remoteStreams).map(([id, peer]) => (
        <video
          key={id}
          ref={(el) => {
            if (el) {
              remoteVideoRefs.current[id] = el;
              if (peer.stream && el.srcObject !== peer.stream) {
                el.srcObject = peer.stream;
                el.play().catch(() => {});
              }
            }
          }}
          autoPlay playsInline className="merged-hidden-video"
        />
      ))}

      <canvas
        ref={canvasRef}
        width={640}
        height={360}
        className="merged-composite-canvas"
        aria-label={isStudio ? 'Studio cutouts — drag a person anywhere on the page' : undefined}
      />

      {status === 'error' && !noOneOnCamera && (
        <div className="merged-stage-note" role="status">
          <span>Cutout unavailable — showing normal camera.</span>
          {onFallbackToNormal && (
            <button type="button" onClick={onFallbackToNormal}>Dock</button>
          )}
        </div>
      )}

      {noOneOnCamera && !hideOffPlaceholder && (
        <div className="merged-stage-placeholder">
          <span role={mediaError ? 'alert' : 'status'}>
            {mediaError || (mediaState === 'starting' ? 'Starting camera…' : 'Camera is off')}
          </span>
          {onRequestCamera && (
            <button type="button" className="btn-turn-on-camera" onClick={onRequestCamera} disabled={mediaState === 'starting'}>
              {mediaState === 'starting' ? 'Starting…' : mediaError ? 'Try camera again' : 'Turn on camera'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
