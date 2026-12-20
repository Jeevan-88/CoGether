import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronDown, Mic, MicOff, Video, VideoOff, X, Upload } from 'lucide-react';
import VideoTile from '../../videoroom/VideoTile.jsx';
import MergedCameraStage from './MergedCameraStage.jsx';
import { BUILTIN_BACKGROUNDS } from '../camera/BackgroundLibrary.js';
import {
  CAMERA_MODES, STUDIO_SYNC_EVENT, presetSize, clampPosition,
  resizeFromDrag, defaultTileLayout, makeStudioSyncPayload, parseStudioSyncPayload,
  studioPersonHeightRatio,
} from '../camera/cameraModes.js';
import './DraggableCameraOverlay.css';

const MODE_LABELS = { dock: 'Dock', custom: 'Move', merge: 'Merge', studio: 'Studio' };
const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });

/** Pointer drag helper: calls onMove(dx, dy) until pointer-up. */
function trackPointer(e, onMove, onEnd) {
  const startX = e.clientX;
  const startY = e.clientY;
  let moved = false;
  const move = (ev) => {
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    if (moved) onMove(dx, dy);
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    onEnd?.(moved);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

/**
 * Shared camera overlay for CoPlay / CoWatch / CoShop / CoStudy.
 * Clean and minimal: just the camera, black outline, no wasted space.
 * Every option hides behind one small arrow (click to expand,
 * drag the arrow — or the camera itself — to move it).
 * Modes: Dock (curved) · Move (square tiles, free position) ·
 *        Merge (oval cutouts in a room) · Studio (transparent cutouts).
 * S/M/L are plain size presets: picking one never opens/closes the panel.
 * Drag the corner to resize in every mode.
 */
export default function DraggableCameraOverlay({
  localStream,
  remoteStreams = {},
  currentUsername = 'You',
  micEnabled = true,
  cameraEnabled = true,
  onToggleMic,
  onToggleCamera,
  onClose,
  mediaError = null,
  mediaState = 'idle',
  onRequestCamera,
  initialMode = 'dock',
  socket = null,
  onStudioSync = null,
  externalControls = false,
  hideOffPlaceholder = false,
}) {
  const [mode, setMode] = useState(CAMERA_MODES.includes(initialMode) ? initialMode : 'dock');
  const [preset, setPreset] = useState('M');
  const [customSize, setCustomSize] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [backgroundId, setBackgroundId] = useState('living-room');
  const [customBgUrl, setCustomBgUrl] = useState(null);
  const [studioPositions, setStudioPositions] = useState({});
  const [syncEnabled, setSyncEnabled] = useState(true);
  const [tiles, setTiles] = useState({}); // custom mode: id -> {x, y, size}
  const [studioRatio, setStudioRatio] = useState(null); // drag-resize overrides S/M/L in Studio
  const fileInputRef = useRef(null);
  const syncRef = useRef(syncEnabled);
  syncRef.current = syncEnabled;
  const lastBroadcastRef = useRef(0);

  const size = customSize || presetSize(mode, preset, viewport());
  const [pos, setPos] = useState(() => {
    const s = presetSize(initialMode, 'M', viewport());
    return clampPosition({ x: 16, y: window.innerHeight - s.height - 16 }, s, viewport());
  });

  // Keep the box on screen when mode/size changes.
  useEffect(() => {
    setPos((p) => clampPosition(p, size, viewport()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, size.width, size.height]);

  const people = [
    { id: 'local', stream: localStream, label: currentUsername, isLocal: true, micEnabled, cameraEnabled },
    ...Object.entries(remoteStreams).map(([id, peer]) => ({
      id, stream: peer.stream, label: peer.username || 'Friend', isLocal: false,
      micEnabled: peer.micEnabled, cameraEnabled: peer.cameraEnabled,
    })),
  ];

  // Custom Move: seed square tiles for anyone new, drop leavers.
  useEffect(() => {
    if (mode !== 'custom') return;
    setTiles((prev) => {
      const ids = people.map((p) => p.id);
      const tileSize = presetSize('custom', preset, viewport()).width;
      const defaults = defaultTileLayout(ids, viewport(), tileSize);
      const next = {};
      ids.forEach((id) => { next[id] = prev[id] || { ...defaults[id], size: tileSize }; });
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, people.map((p) => p.id).join('|')]);

  // S/M/L: resize only. Never touches `expanded` (the old annoying bit).
  const applyPreset = (next) => {
    setPreset(next);
    setCustomSize(null);
    setStudioRatio(null);
    if (mode === 'custom') {
      const tileSize = presetSize('custom', next, viewport()).width;
      setTiles((prev) => Object.fromEntries(Object.entries(prev).map(([id, t]) => [
        id, { ...clampPosition(t, { width: tileSize, height: tileSize }, viewport()), size: tileSize },
      ])));
    }
  };

  const startBoxDrag = (e) => {
    if (e.target.closest('button, .camera-panel, .camera-resize-handle, input')) return;
    if (mode === 'studio' && e.target.closest('canvas')) return; // canvas drags people
    const start = { ...pos };
    trackPointer(e, (dx, dy) => {
      setPos(clampPosition({ x: start.x + dx, y: start.y + dy }, size, viewport()));
    });
  };

  const startResize = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const start = { ...size };
    const at = { ...pos };
    trackPointer(e, (dx, dy) => {
      setCustomSize(resizeFromDrag(start, dx, dy, mode, viewport(), at));
    });
  };

  // Arrow: click expands/collapses options, drag moves the camera.
  const onArrowPointerDown = (e) => {
    e.stopPropagation();
    const start = { ...pos };
    trackPointer(
      e,
      (dx, dy) => setPos(clampPosition({ x: start.x + dx, y: start.y + dy }, size, viewport())),
      (moved) => { if (!moved) setExpanded((v) => !v); },
    );
  };

  // Studio positions: local state + broadcast (socket if the room relays
  // it, plus the onStudioSync hook for hosts with their own channel).
  const handleStudioPositions = useCallback((next, opts = {}) => {
    setStudioPositions(next);
    if (!syncRef.current) return; // comfort toggle off: move only my view
    const now = Date.now();
    if (!opts.final && now - lastBroadcastRef.current < 50) return;
    lastBroadcastRef.current = now;
    const payload = makeStudioSyncPayload(next, currentUsername);
    try { socket?.emit?.(STUDIO_SYNC_EVENT, payload); } catch { /* local only */ }
    onStudioSync?.(payload);
  }, [socket, onStudioSync, currentUsername]);

  useEffect(() => {
    if (!socket?.on) return undefined;
    const onSync = (payload) => {
      if (!syncRef.current) return; // custom sync turned off: ignore peers
      const incoming = parseStudioSyncPayload(payload, currentUsername);
      if (incoming) setStudioPositions((prev) => ({ ...prev, ...incoming }));
    };
    socket.on(STUDIO_SYNC_EVENT, onSync);
    return () => socket.off?.(STUDIO_SYNC_EVENT, onSync);
  }, [socket, currentUsername]);

  // CoPlay rail dropdown drives mode/size/close from below chat.
  useEffect(() => {
    if (!externalControls) return undefined;
    const onOptions = (e) => {
      const d = e.detail || {};
      if (d.mode && CAMERA_MODES.includes(d.mode)) { setMode(d.mode); setCustomSize(null); }
      if (d.preset) applyPreset(d.preset);
      if (typeof d.sync === 'boolean') setSyncEnabled(d.sync);
      if (d.close) onClose?.();
    };
    window.addEventListener('cogether:camera-options', onOptions);
    return () => window.removeEventListener('cogether:camera-options', onOptions);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalControls, mode, preset]);

  const panel = !externalControls && expanded && (
    <div className="camera-panel" role="group" aria-label="Camera options">
      <div className="camera-panel-row camera-mode-row">
        {CAMERA_MODES.map((m) => (
          <button
            key={m} type="button"
            className={mode === m ? 'is-active' : ''}
            aria-pressed={mode === m}
            onClick={() => { setMode(m); setCustomSize(null); }}
          >
            {MODE_LABELS[m]}
          </button>
        ))}
      </div>

      <div className="camera-panel-row">
        <div className="camera-size-row" role="group" aria-label="Camera size">
          {['S', 'M', 'L'].map((s) => (
            <button
              key={s} type="button"
              className={preset === s && !customSize ? 'is-active' : ''}
              aria-pressed={preset === s && !customSize}
              onClick={() => applyPreset(s)}
            >
              {s}
            </button>
          ))}
        </div>
        {onToggleMic && (
          <button type="button" className="camera-icon-btn" onClick={onToggleMic}
            aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}>
            {micEnabled ? <Mic size={14} /> : <MicOff size={14} />}
          </button>
        )}
        {onToggleCamera && (
          <button type="button" className="camera-icon-btn" onClick={onToggleCamera}
            aria-label={cameraEnabled ? 'Turn off camera' : 'Turn on camera'}>
            {cameraEnabled ? <Video size={14} /> : <VideoOff size={14} />}
          </button>
        )}
        {onClose && (
          <button type="button" className="camera-icon-btn" onClick={onClose} aria-label="Close camera">
            <X size={14} />
          </button>
        )}
      </div>

      {mode === 'merge' && (
        <div className="camera-panel-row camera-bg-row" role="group" aria-label="Room scene">
          {BUILTIN_BACKGROUNDS.map((bg) => (
            <button
              key={bg.id} type="button" title={bg.name} aria-label={bg.name}
              className={backgroundId === bg.id ? 'is-active' : ''}
              onClick={() => setBackgroundId(bg.id)}
            >
              <img src={bg.dataUrl} alt="" />
            </button>
          ))}
          <button
            type="button" title="Your photo" aria-label="Use your photo as the room"
            className={backgroundId === 'custom' ? 'is-active' : ''}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} />
          </button>
          <input
            ref={fileInputRef} type="file" accept="image/*" hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file?.type.startsWith('image/') && file.size <= 8 * 1024 * 1024) {
                setCustomBgUrl(URL.createObjectURL(file));
                setBackgroundId('custom');
              }
            }}
          />
        </div>
      )}

      {mode === 'studio' && (
        <label className="camera-panel-row camera-sync-row">
          <span>Sync positions</span>
          <input
            type="checkbox" checked={syncEnabled}
            onChange={(e) => setSyncEnabled(e.target.checked)}
          />
        </label>
      )}
    </div>
  );

  const arrow = externalControls ? null : (
    <button
      type="button"
      className={`camera-arrow ${expanded ? 'is-open' : ''}`}
      aria-label={expanded ? 'Hide camera options' : 'Show camera options'}
      aria-expanded={expanded}
      title="Camera options (drag to move)"
      onPointerDown={onArrowPointerDown}
    >
      <ChevronDown size={15} />
    </button>
  );

  // ── Custom Move: free square tiles, each draggable + resizable ──
  if (mode === 'custom') {
    return (
      <div className="camera-custom-layer">
        <div className="camera-anchor" style={{ left: pos.x, top: pos.y }}>
          {arrow}
          {panel}
        </div>
        {people.map((person) => {
          const tile = tiles[person.id];
          if (!tile) return null;
          return (
            <div
              key={person.id}
              className="camera-square-tile"
              style={{ left: tile.x, top: tile.y, width: tile.size, height: tile.size }}
              onPointerDown={(e) => {
                if (e.target.closest('button, .camera-resize-handle')) return;
                const start = { ...tile };
                trackPointer(e, (dx, dy) => {
                  setTiles((prev) => ({
                    ...prev,
                    [person.id]: {
                      ...start,
                      ...clampPosition(
                        { x: start.x + dx, y: start.y + dy },
                        { width: start.size, height: start.size }, viewport(),
                      ),
                    },
                  }));
                });
              }}
            >
              <VideoTile
                stream={person.stream} label={person.label} isLocal={person.isLocal}
                micEnabled={person.micEnabled} cameraEnabled={person.cameraEnabled}
              />
              <div
                className="camera-resize-handle"
                title="Drag to resize"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const start = { width: tile.size, height: tile.size };
                  trackPointer(e, (dx, dy) => {
                    const next = resizeFromDrag(start, dx, dy, 'custom', viewport(), tile);
                    setTiles((prev) => ({ ...prev, [person.id]: { ...prev[person.id], size: next.width } }));
                  });
                }}
              />
            </div>
          );
        })}
      </div>
    );
  }

  // ── Studio: full-page transparent layer, cutouts anywhere ──
  // No box at all: the stage is fixed inset-0 and pointer-events:none;
  // each person drags across the whole page. Only the small arrow
  // anchor (options) floats. S/M/L size the person, not a box.
  if (mode === 'studio') {
    return (
      <div className="camera-studio-layer">
        <MergedCameraStage
          key="studio"
          variant="studio"
          localStream={localStream}
          remoteStreams={remoteStreams}
          currentUsername={currentUsername}
          cameraEnabled={cameraEnabled}
          studioPositions={studioPositions}
          onStudioPositionsChange={handleStudioPositions}
          personHeightRatio={studioRatio ?? studioPersonHeightRatio(preset)}
          onFallbackToNormal={() => setMode('dock')}
          mediaError={mediaError}
          mediaState={mediaState}
          onRequestCamera={onRequestCamera}
          hideOffPlaceholder={hideOffPlaceholder}
        />
        {/* Move anywhere (drag person) + resize everywhere: drag this
            corner handle to size the Studio cutouts. */}
        <div className="camera-studio-resize" title="Drag to resize camera"
          aria-label="Drag to resize camera"
          onPointerDown={(e) => {
            e.preventDefault(); e.stopPropagation();
            const start = studioRatio ?? studioPersonHeightRatio(preset);
            trackPointer(e, (dx, dy) => setStudioRatio(Math.min(0.85, Math.max(0.18, start + (dx + dy) / 900))));
          }} />
        {!externalControls && (
          <div className="camera-anchor" style={{ left: pos.x, top: pos.y }}>
            {arrow}
            {panel}
          </div>
        )}
      </div>
    );
  }

  // ── Dock / Merge: one box ──
  return (
    <div
      className={`draggable-camera-overlay mode-${mode}`}
      style={{ left: pos.x, top: pos.y, width: size.width, height: size.height }}
      onPointerDown={startBoxDrag}
      aria-label="Camera"
    >
      {mode === 'dock' ? (
        <div className={`camera-dock total-${Math.min(people.length, 4)}`}>
          {people.slice(0, 4).map((person) => (
            <div key={person.id} className="camera-dock-tile">
              <VideoTile
                stream={person.stream} label={person.label} isLocal={person.isLocal}
                micEnabled={person.micEnabled} cameraEnabled={person.cameraEnabled}
              />
            </div>
          ))}
          {!localStream && !hideOffPlaceholder && (
            <div className="camera-off-note" role={mediaError ? 'alert' : 'status'}>
              <span>{mediaError || (mediaState === 'starting' ? 'Starting camera…' : 'Camera is off')}</span>
              {onRequestCamera && (
                <button type="button" onClick={onRequestCamera} disabled={mediaState === 'starting'}>
                  {mediaState === 'starting' ? 'Starting…' : 'Turn on camera'}
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <MergedCameraStage
          key={mode}
          variant={mode}
          localStream={localStream}
          remoteStreams={remoteStreams}
          currentUsername={currentUsername}
          cameraEnabled={cameraEnabled}
          backgroundId={backgroundId}
          customBgUrl={customBgUrl}
          studioPositions={studioPositions}
          onStudioPositionsChange={handleStudioPositions}
          onFallbackToNormal={() => setMode('dock')}
          mediaError={mediaError}
          mediaState={mediaState}
          onRequestCamera={onRequestCamera}
          hideOffPlaceholder={hideOffPlaceholder}
        />
      )}

      {arrow}
      {panel}
      <div className="camera-resize-handle" title="Drag to resize" onPointerDown={startResize} />
    </div>
  );
}
