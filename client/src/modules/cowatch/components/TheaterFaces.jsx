import React, { useEffect, useRef } from 'react';
import { Mic, MicOff, VideoOff } from 'lucide-react';
import CogetherAvatarRenderer from '../../auth/CogetherAvatarRenderer.jsx';
import { PersonSegmenter } from '../../coplay/camera/PersonSegmenter.js';
import { THEATER_MAX_PEOPLE, faceCropFromBounds, groupPeople, ledFaceMode, sanitizeAvatarUrl, smoothCrop } from './theaterFaces.js';

// One shared segmenter for both faces: its queue is serial, so masks
// can never land on the wrong person.
let segmenter = null;
const getSegmenter = () => {
  if (!segmenter) segmenter = new PersonSegmenter({ modelSelection: 1 });
  return segmenter;
};

// Live face cutout: smart face crop (segmentation bounds, head +
// shoulders only) with the background removed by the person mask.
// Camera off -> profile avatar on an LED-style disc, never blank.
export function FaceCutout({ person, testId, frameMs = 66, mirror = false }) {
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const cropRef = useRef(null);
  const live = ledFaceMode(person?.cameraOn, Boolean(person?.stream));
  const avatarUrl = sanitizeAvatarUrl(person?.avatarUrl);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    if (live === 'live' && person.stream) {
      if (video.srcObject !== person.stream) video.srcObject = person.stream;
      video.play?.().catch(() => {});
    } else if (video.srcObject) video.srcObject = null;
    return undefined;
  }, [live, person?.stream]);

  useEffect(() => {
    if (live !== 'live') return undefined;
    let raf; let last = 0; let stopped = false;
    const draw = async (t) => {
      if (stopped) return;
      raf = requestAnimationFrame(draw);
      if (t - last < frameMs) return; // self ~15fps, peers lighter so 10 faces stay smooth
      last = t;
      const video = videoRef.current; const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2 || !video.videoWidth) return;
      const ctx = canvas.getContext('2d');
      const S = canvas.width;
      let crop = faceCropFromBounds(null, video.videoWidth, video.videoHeight);
      let mask = null;
      try {
        const result = await getSegmenter().segment(video);
        if (result?.bounds) {
          crop = faceCropFromBounds(result.bounds, video.videoWidth, video.videoHeight, result.width, result.height);
          mask = result.maskCanvas;
        }
      } catch { /* fallback: centre face crop, oval-clipped by CSS */ }
      if (stopped) return;
      cropRef.current = smoothCrop(cropRef.current, crop);
      const c = cropRef.current;
      ctx.clearRect(0, 0, S, S);
      ctx.save();
      ctx.translate(S, 0); ctx.scale(-1, 1); // mirror like a real mirror
      ctx.drawImage(video, c.x, c.y, c.w, c.h, 0, 0, S, S);
      ctx.restore();
      if (mask) {
        // Keep only the person: background gone, face floats.
        const tmp = draw.tmp || (draw.tmp = document.createElement('canvas'));
        tmp.width = S; tmp.height = S;
        const tctx = tmp.getContext('2d');
        tctx.clearRect(0, 0, S, S);
        tctx.save(); tctx.translate(S, 0); tctx.scale(-1, 1);
        tctx.drawImage(mask, c.x * (mask.width / video.videoWidth), c.y * (mask.height / video.videoHeight),
          c.w * (mask.width / video.videoWidth), c.h * (mask.height / video.videoHeight), 0, 0, S, S);
        tctx.restore();
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(tmp, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
      }
    };
    raf = requestAnimationFrame(draw);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }, [live, frameMs]);

  return (
    <div className={`cw2-face ${live}`} data-testid={testId} data-face-mode={live}>
      {/* Real camera video tile: on mobile this is the visible bottom
          overlay (mine + friend), so video is never hidden behind the
          3D character / cutout canvas. Desktop keeps the cutout. */}
      <video ref={videoRef} muted playsInline autoPlay
        className={`cw2-face-video${mirror ? ' mirror' : ''}`}
        aria-label={live === 'live' ? `${person?.name || 'Friend'} camera video` : undefined}
        aria-hidden={live !== 'live'} />
      {live === 'live' ? (
        <canvas ref={canvasRef} width={240} height={240} className="cw2-face-canvas" aria-label={`${person.name} camera`} />
      ) : avatarUrl ? (
        <img src={avatarUrl} alt="" className="cw2-face-avatar-img" />
      ) : (
        <span className="cw2-face-avatar">
          <CogetherAvatarRenderer config={person?.avatarConfig || {}} size={104} animated={false} showBackdrop={false} />
        </span>
      )}
      <span className="cw2-face-name">
        {person?.micOn ? <Mic size={11} strokeWidth={1.5} /> : <MicOff size={11} strokeWidth={1.5} />}
        {person?.name || 'Friend'}
        {live !== 'live' && <VideoOff size={11} strokeWidth={1.5} />}
      </span>
    </div>
  );
}

// Bottom-left group: you + up to 9 friends (10 people limit),
// faces side by side cut out with no background, while the movie
// plays. Faces shrink as the group grows so all 10 fit the strip.
// Friend slot waits honestly until the invite is accepted.
export default function TheaterGroupFaces({ self, peers = [], multiplayer = false }) {
  const selfLive = ledFaceMode(self?.cameraOn, Boolean(self?.stream)) === 'live';
  if (!multiplayer && !peers.length && !selfLive) return null;
  const people = groupPeople(self, peers);
  const shownPeers = people.slice(1);
  const count = people.length;
  const faceSize = count <= 2 ? 118 : count <= 5 ? 92 : 72;
  return (
    <div className="cw2-duo-faces cw2-group-faces" data-testid="cowatch-duo-faces" data-count={count}
      style={{ '--face-size': `${faceSize}px` }}
      aria-label={`Watching together, ${count} of ${THEATER_MAX_PEOPLE} people`}>
      <span className="cw2-group-count" data-testid="cowatch-group-count">{count}/{THEATER_MAX_PEOPLE}</span>
      <FaceCutout person={people[0]} testId="cowatch-duo-self" mirror />
      {shownPeers.map((person) => (
        <FaceCutout key={person.id} person={person} testId="cowatch-duo-peer" frameMs={125} />
      ))}
      {multiplayer && !shownPeers.length && (
        <div className="cw2-face waiting" data-testid="cowatch-duo-waiting">
          <span className="cw2-face-waiting">+</span>
          <span className="cw2-face-name">Friends join here · up to {THEATER_MAX_PEOPLE}</span>
        </div>
      )}
    </div>
  );
}

// Back-compat alias (duo became group).
export { TheaterGroupFaces as TheaterDuoFaces };
