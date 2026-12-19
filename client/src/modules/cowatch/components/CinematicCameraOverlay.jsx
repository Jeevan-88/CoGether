import React from 'react';
import DraggableCameraOverlay from '../../coplay/components/DraggableCameraOverlay.jsx';

// Kept for compatibility with older imports.
export const OVERLAY_STYLES = [
  { id: 'studio', label: 'Studio' },
  { id: 'dock', label: 'Dock' },
  { id: 'custom', label: 'Move' },
  { id: 'merge', label: 'Merge' },
];

/**
 * CoWatch camera = the shared camera overlay (Studio by default:
 * transparent cutouts over the movie, drag people side by side).
 * All options hide behind its small arrow.
 */
export default function CinematicCameraOverlay({ participants = [], cameraStream, socket = null, onStudioSync = null }) {
  const me = participants.find((p) => p.me) || participants[0];
  const remoteStreams = {};
  participants.filter((p) => !p.me && p.stream).forEach((p, i) => {
    remoteStreams[p.id || `peer-${i}`] = {
      stream: p.stream, username: p.n, micEnabled: true, cameraEnabled: true,
    };
  });
  return (
    <DraggableCameraOverlay
      initialMode="studio"
      localStream={cameraStream || null}
      remoteStreams={remoteStreams}
      currentUsername={me?.n || 'You'}
      cameraEnabled={Boolean(cameraStream)}
      socket={socket}
      onStudioSync={onStudioSync}
    />
  );
}
