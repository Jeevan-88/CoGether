/**
 * MergeCompositor.js
 * GPU-accelerated Live Camera Merge Compositor for CoGether.
 * Composites multiple real-time body cutouts onto a single shared environment with
 * contact shadows, auto-framing, common baseline alignment, and smooth transitions.
 *
 * Wave 1 (Together Overlay): canonical seats + mirror-BOTH feeds +
 * bounds-based crop / person-height normalisation / eye-line alignment via
 * togetherLayout.js, so leaning toward your partner moves you toward them
 * on BOTH screens. Falls back to the legacy full-frame baseline placement
 * when segmentation bounds are missing or implausible.
 */

import { assignSeats, orientationFor, computePlacement } from './togetherLayout.js';
import { selectTier, resolveRenderer, nextTierOnFrameStats, collectHints, isGpuTier } from './overlayQuality.js';
import { GlFeatherCompositor } from './glFeatherCompositor.js';

export class MergeCompositor {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true, desynchronized: true }) || canvas.getContext('2d');

    this.options = {
      enableShadows: false,
      enableRimGlow: false,
      // merge: oval-clipped cutouts in a scene. studio: transparent,
      // cutouts only, no box/background. Names are never drawn.
      transparent: Boolean(options.transparent),
      ovalClip: options.ovalClip !== undefined ? options.ovalClip : false,
      ...options
    };
    // seatKey -> {x, y, scale} normalized centres (Studio drag / sync)
    this.customPositions = options.customPositions || {};

    // Cached background image element
    this.bgImage = new window.Image();
    this.bgImage.crossOrigin = 'anonymous';
    this.currentBgUrl = null;

    // Participant layer states
    // Key: participantId -> { video, maskCanvas, isLocal, name, bounds, currentX, currentY, currentScale, opacity, targetOpacity, cutoutCanvas, cutoutCtx }
    this.participants = new Map();

    // Default target baseline (approx. 78% down the scene height)
    this.baselineYRatio = 0.82;

    // Performance tier (overlayQuality.js): gpu-high/gpu-low use the
    // WebGL2 feathered cutout, canvas2d the Wave 1 destination-in path,
    // pip plain mirrored tiles. Layout/mirror rules are tier-invariant.
    // options.qualityTier forces a tier (tests/debug); options.onTierChange
    // is notified on watchdog downgrades and GL failure fallback.
    this.onTierChange = options.onTierChange || null;
    this.glFeather = null;
    this.glFailed = false;
    this._frameEmaMs = 0;
    this._frameSamples = 0;

    if (options.qualityTier) {
      this.tier = options.qualityTier;
    } else {
      // Probe WebGL2 cheaply; the real compositor is created lazily and
      // any failure there still falls back to canvas2d.
      let webgl2 = false;
      try {
        webgl2 = Boolean(document.createElement('canvas').getContext('webgl2'));
      } catch { webgl2 = false; }
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      this.tier = selectTier(collectHints(nav, {
        webgl2,
        stagePixels: (canvas.width || 1280) * (canvas.height || 720),
      }));
    }
    if (isGpuTier(this.tier)) this._ensureGl();
  }

  _ensureGl() {
    if (this.glFeather || this.glFailed) return;
    this.glFeather = new GlFeatherCompositor({
      onFailure: () => {
        this.glFailed = true;
        this._setTier(resolveRenderer(this.tier, { glFailed: true }).tier);
      },
    });
    if (!this.glFeather.available) {
      this.glFailed = true;
      this.tier = resolveRenderer(this.tier, { glFailed: true }).tier;
    }
  }

  _setTier(tier) {
    if (tier === this.tier) return;
    this.tier = tier;
    this._frameSamples = 0;
    this._frameEmaMs = 0;
    if (this.onTierChange) this.onTierChange(tier);
  }

  /** Current effective renderer descriptor (tier, feather params, …). */
  getQuality() {
    return resolveRenderer(this.tier, { glFailed: this.glFailed });
  }

  /**
   * Set the active shared background by data URL or web image URL
   */
  setBackground(url) {
    if (this.currentBgUrl === url) return;
    this.currentBgUrl = url;
    this.bgImage.src = url;
  }

  setTransparent(transparent) {
    this.options.transparent = Boolean(transparent);
    this.options.ovalClip = false;
  }

  setCustomPositions(positions) {
    this.customPositions = positions || {};
  }

  /** Full-page Studio: person height as a fraction of the page height. */
  setPersonHeightRatio(ratio) {
    this.options.personHeightRatio = Number.isFinite(ratio) ? ratio : null;
  }

  /** Normalized centres of drawn participants (Studio drag hit-test). */
  getParticipantCenters() {
    const w = this.canvas.width || 1;
    const h = this.canvas.height || 1;
    return [...this.participants.values()]
      .filter((p) => p.opacity > 0.01 && p.lastDest)
      .map((p) => ({
        id: p.id, seatKey: p.seatKey,
        x: (p.lastDest.x + p.lastDest.width / 2) / w,
        y: (p.lastDest.y + p.lastDest.height / 2) / h,
        w: p.lastDest.width / w,
        h: p.lastDest.height / h,
      }));
  }

  /**
   * Register or update a participant layer
   */
  updateParticipant(id, { video, maskCanvas, isLocal = false, name = 'Player', bounds = null, cameraEnabled = true, seatKey = null }) {
    let p = this.participants.get(id);

    if (!p) {
      const cutoutCanvas = document.createElement('canvas');
      const cutoutCtx = cutoutCanvas.getContext('2d', { willReadFrequently: false });

      p = {
        id,
        video,
        maskCanvas,
        isLocal,
        name,
        bounds,
        cameraEnabled,
        // Stable cross-screen identity (username) for canonical seating;
        // the local id is literally 'local' on every screen, so it cannot
        // be used to agree who sits left/right.
        seatKey: seatKey || name || id,
        seat: 'center',
        currentDest: null,
        // Positioning & animation states
        currentX: 0.5,
        targetX: 0.5,
        currentY: this.baselineYRatio,
        targetY: this.baselineYRatio,
        currentScale: 0.95,
        targetScale: 1.0,
        opacity: 0.0,
        targetOpacity: cameraEnabled ? 1.0 : 0.0,
        cutoutCanvas,
        cutoutCtx
      };
      this.participants.set(id, p);
    } else {
      p.video = video;
      // Omitted maskCanvas = keep the last good mask (raw-tile
      // registration / a dropped segmentation frame must not blank us).
      if (maskCanvas !== undefined) p.maskCanvas = maskCanvas;
      p.name = name;
      p.isLocal = isLocal;
      p.bounds = bounds || p.bounds;
      p.cameraEnabled = cameraEnabled;
      if (seatKey || name) p.seatKey = seatKey || name;
      p.targetOpacity = cameraEnabled ? 1.0 : 0.0;
    }
  }

  /**
   * Remove a participant layer with optional smooth fade-out
   */
  removeParticipant(id, immediate = false) {
    const p = this.participants.get(id);
    if (!p) return;

    if (immediate) {
      if (this.glFeather) this.glFeather.removeParticipant(id);
      this.participants.delete(id);
    } else {
      p.targetOpacity = 0.0;
      // Removed automatically once opacity reaches 0 in render loop
    }
  }

  /**
   * Auto-calculates normalized horizontal positions based on active participant count
   */
  calculateSlotPositions(activeCount) {
    if (activeCount <= 1) return [0.5];
    if (activeCount === 2) return [0.36, 0.64];
    if (activeCount === 3) return [0.22, 0.50, 0.78];
    if (activeCount === 4) return [0.15, 0.38, 0.62, 0.85];

    // For 5+ participants: distribute evenly
    const step = 0.8 / (activeCount - 1);
    const positions = [];
    for (let i = 0; i < activeCount; i++) {
      positions.push(0.1 + i * step);
    }
    return positions;
  }

  /**
   * Main render method called per animation frame
   */
  render() {
    // Frame-time watchdog: sustained slow composite execution steps the
    // tier down (gpu-high → gpu-low → canvas2d → pip), never up.
    const start = typeof performance !== 'undefined' ? performance.now() : 0;
    try {
      this._renderScene();
    } finally {
      if (start) {
        const dt = performance.now() - start;
        if (dt < 250) { // ignore tab-switch / stall outliers
          this._frameEmaMs = this._frameSamples === 0 ? dt : this._frameEmaMs * 0.95 + dt * 0.05;
          this._frameSamples++;
          this._setTier(nextTierOnFrameStats(this.tier, this._frameEmaMs, this._frameSamples));
        }
      }
    }
  }

  _renderScene() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;
    const quality = this.getQuality();

    // 1. Studio: fully transparent — cutouts float over the page.
    //    Merge: draw the shared room scene (cover).
    ctx.clearRect?.(0, 0, w, h);
    if (this.options.transparent) {
      // no background, no vignette
    } else if (this.bgImage.complete && this.bgImage.naturalWidth > 0) {
      const imgW = this.bgImage.naturalWidth;
      const imgH = this.bgImage.naturalHeight;
      const scale = Math.max(w / imgW, h / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const offsetX = (w - drawW) / 2;
      const offsetY = (h - drawH) / 2;

      ctx.drawImage(this.bgImage, offsetX, offsetY, drawW, drawH);
    } else {
      // Fallback dark gradient
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#14141e');
      grad.addColorStop(1, '#07070a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // 2. Identify visible/active participants
    const activeList = [];
    for (const [id, p] of this.participants.entries()) {
      // Smooth fade transitions
      p.opacity += (p.targetOpacity - p.opacity) * 0.14;

      if (p.opacity < 0.01 && p.targetOpacity <= 0) {
        // Clean up invisible participants
        this.participants.delete(id);
        continue;
      }

      if (p.opacity > 0.01) {
        activeList.push(p);
      }
    }

    const count = activeList.length;
    if (count === 0) return;

    // Canonical order: identical on both screens (stable seatKey sort),
    // never "me first" — otherwise each person sees themselves on the
    // left and toward-partner gestures move the wrong way.
    activeList.sort((a, b) => String(a.seatKey).localeCompare(String(b.seatKey)) || String(a.id).localeCompare(String(b.id)));
    const seats = assignSeats(activeList.map((p) => p.seatKey));
    activeList.forEach((p) => { p.seat = seats[p.seatKey] || 'center'; });

    // 3. Compute target positions
    const targetSlots = this.calculateSlotPositions(count);

    activeList.forEach((p, index) => {
      p.targetX = targetSlots[index];

      // Auto-align to common baseline
      let scaleAdj = 1.0;
      if (p.bounds && p.bounds.detected && p.bounds.height > 0) {
        // Normalize size so people appear comparable in stature
        scaleAdj = Math.min(1.25, Math.max(0.75, p.bounds.scaleFactor || 1.0));
      }

      p.targetScale = scaleAdj;

      // Smooth interpolation (lerp)
      p.currentX += (p.targetX - p.currentX) * 0.12;
      p.currentScale += (p.targetScale - p.currentScale) * 0.08;
    });

    // 5. Render Individual Human Cutouts onto the Scene
    activeList.forEach((p) => {
      const v = p.video;
      const mask = p.maskCanvas;

      // No mask (segmentation loading/failed/opted out) must never hide
      // the person: fall through to the raw mirrored tile below.
      if (!v || v.readyState < 2) return;

      const vidW = v.videoWidth || 640;
      const vidH = v.videoHeight || 480;

      // Ensure offscreen cutout buffer matches video aspect
      if (p.cutoutCanvas.width !== vidW || p.cutoutCanvas.height !== vidH) {
        p.cutoutCanvas.width = vidW;
        p.cutoutCanvas.height = vidH;
      }

      // Mirror BOTH feeds (not just local): with canonical seats this is
      // what makes leaning/kissing toward the partner land on both screens.
      const mirrorX = orientationFor(p.seat).mirrorX;

      // Steps A+B: build the cutout buffer.
      // gpu tiers: WebGL2 feathered mask + temporal smoothing.
      // canvas2d (or any GL failure): Wave 1 destination-in clip.
      // pip: no cutout; the mirrored video tile is drawn directly below.
      let cutoutReady = false;
      if (quality.renderer === 'webgl2' && mask) {
        this._ensureGl();
        cutoutReady = Boolean(this.glFeather && this.glFeather.renderCutout(p.id, v, mask, p.cutoutCanvas, {
          mirrorX,
          featherPx: quality.featherPx,
          temporalAlpha: quality.temporalAlpha,
          thresholdLow: quality.thresholdLow,
          thresholdHigh: quality.thresholdHigh,
        }));
        if (!cutoutReady && this.glFailed) {
          // Context lost / GL error mid-session: permanent canvas2d.
          this._setTier(resolveRenderer(this.tier, { glFailed: true }).tier);
        }
      }
      if (!cutoutReady && quality.renderer !== 'pip' && mask) {
        const cCtx = p.cutoutCtx;
        cCtx.clearRect(0, 0, vidW, vidH);

        // Step A: Draw video frame into cutout buffer (mirrored)
        cCtx.save();
        if (mirrorX) {
          cCtx.translate(vidW, 0);
          cCtx.scale(-1, 1);
        }
        cCtx.drawImage(v, 0, 0, vidW, vidH);
        cCtx.restore();

        // Step B: Clip with refined alpha mask (same mirroring)
        cCtx.save();
        cCtx.globalCompositeOperation = 'destination-in';
        if (mirrorX) {
          cCtx.translate(vidW, 0);
          cCtx.scale(-1, 1);
        }
        cCtx.drawImage(mask, 0, 0, vidW, vidH);
        cCtx.restore();
        cutoutReady = true;
      }

      // Step C: Place the cutout.
      // Preferred: bounds-based crop + person-height normalisation +
      // eye-line alignment (togetherLayout). Bounds arrive in mask-canvas
      // coordinates; scale them into video space, and mirror them to
      // match the mirrored cutout buffer above.
      let placement = null;
      const b = p.bounds;
      if (b && b.detected && mask && mask.width > 0 && mask.height > 0) {
        const sx = vidW / mask.width;
        const sy = vidH / mask.height;
        const bw = (b.maxX - b.minX) * sx;
        const bh = (b.maxY - b.minY) * sy;
        // Plausibility gate: reject degenerate/full-frame bounds so a bad
        // mask degrades to the legacy placement instead of a giant person.
        if (bh > vidH * 0.12 && bh < vidH * 0.99 && bw > vidW * 0.04 && bw < vidW * 0.99) {
          const bounds = mirrorX
            ? { minX: vidW - b.maxX * sx, maxX: vidW - b.minX * sx, minY: b.minY * sy, maxY: b.maxY * sy }
            : { minX: b.minX * sx, maxX: b.maxX * sx, minY: b.minY * sy, maxY: b.maxY * sy };
          const personRatio = this.options.personHeightRatio;
          placement = computePlacement({
            bounds, videoWidth: vidW, videoHeight: vidH,
            stage: { width: w, height: h }, seat: p.seat,
            opts: {
              ...(count > 2 ? { seatCenterRatio: p.currentX } : {}),
              targetPersonHeightRatio: Number.isFinite(personRatio)
                ? personRatio
                : (count > 2 ? 0.68 : undefined),
            },
          });
          // Cap width so a wide/close person cannot swallow the stage;
          // shrink around the seat centre + eye line. On the full page
          // (Studio) a person is one cutout among the page, not the page.
          const maxW = w * (Number.isFinite(personRatio) ? 0.4 : (count > 2 ? 0.42 : 0.62));
          if (placement.dest.width > maxW) {
            const f = maxW / placement.dest.width;
            placement.dest.x = placement.seatCenterX - (placement.seatCenterX - placement.dest.x) * f;
            placement.dest.y = placement.eyeLineY - (placement.eyeLineY - placement.dest.y) * f;
            placement.dest.width *= f;
            placement.dest.height *= f;
          }
        }
      }

      let drawX, drawY, targetRenderWidth, targetRenderHeight;
      if (placement) {
        // Slow lerp (design tau ~400ms) so framing settles without
        // cancelling the lean itself.
        if (!p.currentDest) p.currentDest = { ...placement.dest };
        for (const k of ['x', 'y', 'width', 'height']) {
          p.currentDest[k] += (placement.dest[k] - p.currentDest[k]) * 0.08;
        }
        ({ x: drawX, y: drawY, width: targetRenderWidth, height: targetRenderHeight } = p.currentDest);
      } else {
        // Fallback: legacy full-frame baseline placement (still mirrored,
        // still canonically seated).
        p.currentDest = null;
        const personRatio = this.options.personHeightRatio;
        targetRenderHeight = h * (Number.isFinite(personRatio) ? personRatio * 1.12 : 0.86) * p.currentScale;
        targetRenderWidth = (vidW / vidH) * targetRenderHeight;
        drawX = p.currentX * w - targetRenderWidth / 2;
        drawY = h * this.baselineYRatio - targetRenderHeight * 0.88;
      }

      // Studio drag / synced position overrides the auto seat.
      const custom = this.customPositions[p.seatKey] || this.customPositions[p.id];
      if (custom && Number.isFinite(custom.x) && Number.isFinite(custom.y)) {
        const scale = Math.min(2.5, Math.max(0.4, custom.scale || 1));
        targetRenderWidth *= scale;
        targetRenderHeight *= scale;
        drawX = custom.x * w - targetRenderWidth / 2;
        drawY = custom.y * h - targetRenderHeight / 2;
      }
      p.lastDest = { x: drawX, y: drawY, width: targetRenderWidth, height: targetRenderHeight };

      ctx.save();
      ctx.globalAlpha = Math.min(1.0, Math.max(0.0, p.opacity));
      // Merge: oval cutout so both people read as one shared frame.
      if (this.options.ovalClip && ctx.ellipse && ctx.clip) {
        ctx.beginPath();
        ctx.ellipse(drawX + targetRenderWidth / 2, drawY + targetRenderHeight / 2,
          targetRenderWidth / 2, targetRenderHeight / 2, 0, 0, Math.PI * 2);
        ctx.clip();
      }

      if (quality.renderer === 'pip' || !cutoutReady) {
        // Graceful degradation: plain mirrored video tile in the canonical
        // seat (same placement rect), no segmentation composite. Also the
        // per-participant fallback while segmentation loads or if it fails.
        ctx.save();
        if (!this.options.ovalClip) {
          ctx.beginPath();
          ctx.roundRect(drawX, drawY, targetRenderWidth, targetRenderHeight, 16);
          ctx.clip();
        }
        if (mirrorX) {
          ctx.translate(drawX + targetRenderWidth, drawY);
          ctx.scale(-1, 1);
          ctx.drawImage(v, 0, 0, targetRenderWidth, targetRenderHeight);
        } else {
          ctx.drawImage(v, drawX, drawY, targetRenderWidth, targetRenderHeight);
        }
        ctx.restore();
      } else if (placement) {
        const c = placement.crop;
        ctx.drawImage(p.cutoutCanvas, c.x, c.y, c.width, c.height, drawX, drawY, targetRenderWidth, targetRenderHeight);
      } else {
        ctx.drawImage(p.cutoutCanvas, drawX, drawY, targetRenderWidth, targetRenderHeight);
      }
      ctx.restore();
      if (this.options.ovalClip && ctx.ellipse) {
        ctx.save();
        ctx.globalAlpha = Math.min(1.0, Math.max(0.0, p.opacity));
        ctx.beginPath();
        ctx.ellipse(drawX + targetRenderWidth / 2, drawY + targetRenderHeight / 2,
          targetRenderWidth / 2 - 1, targetRenderHeight / 2 - 1, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
      // No name tags, no circles under people — clean cutouts only.
    });

    // 6. Subtle scene vignette (merge only, never in studio)
    if (this.options.transparent) return;
    ctx.save();
    const vig = ctx.createLinearGradient(0, 0, 0, h);
    vig.addColorStop(0, 'rgba(0,0,0,0.15)');
    vig.addColorStop(0.85, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.4)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  /**
   * Release all canvases, textures, and references
   */
  dispose() {
    if (this.glFeather) this.glFeather.dispose();
    this.participants.clear();
    this.currentBgUrl = null;
  }
}
