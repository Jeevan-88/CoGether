/**
 * togetherMedia.js — Together Overlay media budget + spatial audio.
 *
 * Pure logic where possible (unit-testable in Node, no DOM/React):
 * capture constraints, per-sender bitrate caps, seat -> stereo pan.
 * The two effectful helpers (applyBitrateCap, createSpatialAudio) are
 * fully guarded: unsupported browsers / missing tracks return
 * false/null and never throw into a call flow.
 *
 * Why caps: the overlay composites a person crop, not a full scene, so
 * 720p24 at ~800 kbps video + 32 kbps audio is visually ample and keeps
 * a 2-person room near ~0.85 Mbps up per peer — important on mobile
 * data and for TURN egress cost if relayed. Screen share gets a higher
 * cap because text legibility needs it.
 */

export const BITRATE_CAPS_BPS = {
  video: 800_000, // camera: 720p24 person crop
  audio: 32_000, // voice (Opus)
  screen: 1_500_000 // screen share: text legibility
};

export const MAX_FRAMERATE = 24;

/** getUserMedia constraints for the overlay camera/mic. */
export function mediaConstraints({ video = true, audio = true } = {}) {
  return {
    video: video
      ? {
          width: { ideal: 1280, max: 1280 },
          height: { ideal: 720, max: 720 },
          frameRate: { ideal: MAX_FRAMERATE, max: 30 },
          facingMode: 'user'
        }
      : false,
    audio: audio
      ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      : false
  };
}

/**
 * Pure sender-encoding params for a track kind.
 * kind: 'video' | 'audio'; opts.screen raises the video cap.
 */
export function senderParamsFor(kind, { screen = false } = {}) {
  if (kind === 'audio') return { maxBitrate: BITRATE_CAPS_BPS.audio };
  if (kind === 'video') {
    return {
      maxBitrate: screen ? BITRATE_CAPS_BPS.screen : BITRATE_CAPS_BPS.video,
      maxFramerate: screen ? 30 : MAX_FRAMERATE
    };
  }
  return {};
}

/**
 * Apply the cap to an RTCRtpSender. Safe to call before/after
 * negotiation; some browsers only accept setParameters once encodings
 * exist, so failures are swallowed (returns false) rather than
 * breaking the call. Returns true when applied.
 */
export async function applyBitrateCap(sender, kind, opts = {}) {
  try {
    if (!sender || typeof sender.getParameters !== 'function') return false;
    const params = sender.getParameters() || {};
    if (!Array.isArray(params.encodings) || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    const cap = senderParamsFor(kind, opts);
    if (!cap.maxBitrate) return false;
    params.encodings = params.encodings.map((enc) => ({ ...enc, ...cap }));
    await sender.setParameters(params);
    return true;
  } catch (_e) {
    return false;
  }
}

/**
 * Stereo pan for a canonical seat (togetherLayout.assignSeats):
 * partner seated left sounds left, right sounds right, centre/extra
 * spread gently. Deliberately not full +/-1: hard panning a voice to
 * one ear is fatiguing and breaks on single-speaker devices.
 */
export function panForSeat(seat) {
  if (seat === 'left') return -0.35;
  if (seat === 'right') return 0.35;
  if (typeof seat === 'string' && seat.startsWith('extra-')) {
    const n = Number(seat.slice('extra-'.length)) || 1;
    // extra-1, extra-2, ... alternate sides, widening, clamped.
    const side = n % 2 === 1 ? -1 : 1;
    return side * Math.min(0.6, 0.35 + 0.1 * Math.ceil(n / 2));
  }
  return 0;
}

/**
 * Route a remote stream's audio through a StereoPannerNode at the
 * seat's pan position. Returns { setSeat, close } or null when Web
 * Audio / StereoPanner / audio tracks are unavailable.
 *
 * IMPORTANT: this makes the stream audible through Web Audio. The
 * caller must mute the <video>/<audio> element playing the same
 * stream or the voice plays twice. That is why useWebRTC only enables
 * this behind its opt-in `spatialAudio` option.
 */
export function createSpatialAudio(stream, seat, AudioContextClass) {
  try {
    const Ctx =
      AudioContextClass ||
      (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext));
    if (!Ctx || !stream || typeof stream.getAudioTracks !== 'function') return null;
    if (stream.getAudioTracks().length === 0) return null;

    const ctx = new Ctx();
    if (typeof ctx.createStereoPanner !== 'function') {
      ctx.close?.().catch(() => {});
      return null;
    }
    const source = ctx.createMediaStreamSource(stream);
    const panner = ctx.createStereoPanner();
    panner.pan.value = panForSeat(seat);
    source.connect(panner);
    panner.connect(ctx.destination);
    // Autoplay policy: context may start suspended until a gesture.
    ctx.resume?.().catch(() => {});

    return {
      setSeat(nextSeat) {
        const target = panForSeat(nextSeat);
        try {
          if (panner.pan.setTargetAtTime) {
            panner.pan.setTargetAtTime(target, ctx.currentTime, 0.1);
          } else {
            panner.pan.value = target;
          }
        } catch (_e) {
          /* keep previous pan */
        }
      },
      close() {
        try { source.disconnect(); } catch (_e) {}
        try { panner.disconnect(); } catch (_e) {}
        ctx.close?.().catch(() => {});
      }
    };
  } catch (_e) {
    return null;
  }
}
