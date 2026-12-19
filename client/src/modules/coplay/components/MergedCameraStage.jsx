import React, { useState, useEffect, useRef } from 'react';
import { getBackgroundById } from '../camera/BackgroundLibrary.js';
import { PersonSegmenter } from '../camera/PersonSegmenter.js';
import { MaskProcessor } from '../camera/MaskProcessor.js';
import { MergeCompositor } from '../camera/MergeCompositor.js';
import { clamp01, defaultStudioPositions } from '../camera/cameraModes.js';
import './MergedCameraStage.css';

/**
 * MergedCameraStage — cutouts only, no chrome.
 * variant 'merge': oval cutouts in a shared room scene.
 * variant 'studio': fully transparent, cutouts over the page, each
 * person draggable (positions keyed by username, normalized 0..1).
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
    const compositor = new MergeCompositor(canvas, { transparent: isStudio });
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
      const scale = Math.min(window.devicePixelRatio || 1, 2, 1280 / cw, 720 / ch);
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

  // Studio: drag each cutout to where you want them.
  const pointerPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: clamp01((e.clientX - rect.left) / rect.width), y: clamp01((e.clientY - rect.top) / rect.height) };
  };
  const onPointerDown = (e) => {
    if (!isStudio || !compositorRef.current) return;
    const point = pointerPoint(e);
    const centers = compositorRef.current.getParticipantCenters();
    let best = null;
    for (const c of centers) {
      const d = Math.hypot(c.x - point.x, c.y - point.y);
      if (d < 0.4 && (!best || d < best.d)) best = { ...c, d };
    }
    if (!best) return;
    e.preventDefault();
    e.stopPropagation();
    canvasRef.current.setPointerCapture?.(e.pointerId);
    dragRef.current = { seatKey: best.seatKey, dx: best.x - point.x, dy: best.y - point.y };
  };
  const onPointerMove = (e) => {
    if (!dragRef.current) return;
    const point = pointerPoint(e);
    const { seatKey, dx, dy } = dragRef.current;
    const next = {
      ...positionsRef.current,
      [seatKey]: { ...(positionsRef.current[seatKey] || { scale: 1 }), x: clamp01(point.x + dx), y: clamp01(point.y + dy) },
    };
    if (onPositionsRef.current) onPositionsRef.current(next);
    else setInternalPositions(next);
  };
  const onPointerUp = () => { dragRef.current = null; };

  const noOneOnCamera = (!localStream || !cameraEnabled) && Object.keys(remoteStreams).length === 0;

  return (
    <div className={`merged-camera-stage-root ${isStudio ? 'is-studio' : 'is-merge'}`}>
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
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />

      {status === 'error' && !noOneOnCamera && (
        <div className="merged-stage-note" role="status">
          <span>Cutout unavailable — showing normal camera.</span>
          {onFallbackToNormal && (
            <button type="button" onClick={onFallbackToNormal}>Dock</button>
          )}
        </div>
      )}

      {noOneOnCamera && (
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
