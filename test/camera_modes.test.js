/** Shared camera modes: dock/custom/merge/studio logic + clean-UI guards. */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

(async () => {
  const m = await import(pathToFileURL(
    path.join(__dirname, '..', 'client/src/modules/coplay/camera/cameraModes.js')).href);
  const bg = await import(pathToFileURL(
    path.join(__dirname, '..', 'client/src/modules/coplay/camera/BackgroundLibrary.js')).href);
  const vp = { width: 1280, height: 800 };

  check('four modes', JSON.stringify(m.CAMERA_MODES) === '["dock","custom","merge","studio"]');

  // S/M/L are simple, ordered size presets in every mode
  for (const mode of m.CAMERA_MODES) {
    const s = m.presetSize(mode, 'S', vp);
    const md = m.presetSize(mode, 'M', vp);
    const l = m.presetSize(mode, 'L', vp);
    check(`${mode} S<M<L`, s.width < md.width && md.width < l.width);
  }
  check('custom tiles are square', (() => {
    const t = m.presetSize('custom', 'M', vp); return t.width === t.height;
  })());
  check('presets clamp to a small screen',
    m.presetSize('merge', 'L', { width: 360, height: 640 }).width <= 344);

  // Drag-resize works for all modes, keeps aspect, respects minimums
  for (const mode of m.CAMERA_MODES) {
    const start = m.presetSize(mode, 'M', vp);
    const grown = m.resizeFromDrag(start, 120, 0, mode, vp, { x: 16, y: 16 });
    const shrunk = m.resizeFromDrag(start, -9999, 0, mode, vp, { x: 16, y: 16 });
    check(`${mode} drag-resize grows + floors`, grown.width > start.width && shrunk.width >= 110);
  }
  check('resize keeps 16:9 for merge', (() => {
    const r = m.resizeFromDrag({ width: 520, height: 293 }, 80, 200, 'merge', vp, { x: 0, y: 0 });
    return Math.abs(r.width / r.height - 16 / 9) < 0.02;
  })());

  check('position clamps on screen', (() => {
    const p = m.clampPosition({ x: -50, y: 9999 }, { width: 300, height: 200 }, vp);
    return p.x === 8 && p.y === 800 - 200 - 8;
  })());

  // Custom Move default layout: side-by-side squares, on screen
  const layout = m.defaultTileLayout(['local', 'peer'], vp, 210);
  check('custom tiles side by side', layout.peer.x > layout.local.x && layout.local.y === layout.peer.y);
  check('custom tiles on screen', layout.peer.x + 210 <= vp.width && layout.local.y + 210 <= vp.height);

  // Studio defaults: two people side by side
  const spots = m.defaultStudioPositions(['Asha', 'Ravi']);
  check('studio side by side', spots.Asha.x < 0.5 && spots.Ravi.x > 0.5 && spots.Asha.y === spots.Ravi.y);

  // Studio sync payload: normalized, validated, own echo ignored
  const payload = m.makeStudioSyncPayload({ Asha: { x: 1.4, y: -1, scale: 9 } }, 'Asha');
  check('sync payload clamps', payload.positions.Asha.x === 1 && payload.positions.Asha.y === 0
    && payload.positions.Asha.scale === 2.5);
  check('sync payload round-trips', m.parseStudioSyncPayload(payload, 'Ravi')?.Asha.x === 1);
  check('own echo ignored', m.parseStudioSyncPayload(payload, 'Asha') === null);
  check('junk payload rejected', m.parseStudioSyncPayload({ v: 9 }, 'Ravi') === null
    && m.parseStudioSyncPayload(null, 'Ravi') === null
    && m.parseStudioSyncPayload({ v: 1, from: 'x', positions: { A: { x: 'a', y: 1 } } }, 'Ravi') === null);

  // Studio full-page: S/M/L size the person; hit-test picks only a person
  check('studio person height S<M<L',
    m.studioPersonHeightRatio('S') < m.studioPersonHeightRatio('M')
    && m.studioPersonHeightRatio('M') < m.studioPersonHeightRatio('L')
    && m.studioPersonHeightRatio('L') < 1);
  const centers = [
    { seatKey: 'Asha', x: 0.15, y: 0.2, w: 0.16, h: 0.46 },
    { seatKey: 'Ravi', x: 0.85, y: 0.8, w: 0.16, h: 0.46 },
  ];
  check('studio hit-test finds person anywhere on page',
    m.pickStudioPerson(centers, { x: 0.85, y: 0.8 })?.seatKey === 'Ravi'
    && m.pickStudioPerson(centers, { x: 0.15, y: 0.2 })?.seatKey === 'Asha');
  check('studio hit-test misses empty page (page stays clickable)',
    m.pickStudioPerson(centers, { x: 0.5, y: 0.5 }) === null
    && m.pickStudioPerson([], { x: 0.5, y: 0.5 }) === null);

  // Merge scenes: realistic rooms, no text, no neon/yellow, legacy ids map
  check('scenes exist', bg.BUILTIN_BACKGROUNDS.length >= 3);
  for (const scene of bg.BUILTIN_BACKGROUNDS) {
    const svg = decodeURIComponent(scene.dataUrl);
    check(`${scene.id}: no text/neon/yellow in scene`,
      !svg.includes('<text') && !/ffe500/i.test(svg) && !/neon/i.test(scene.name));
  }
  check('legacy neon-arena id maps to a room',
    bg.getBackgroundById('neon-arena').id === 'evening-room');
  check('default scene is a living room', bg.getBackgroundById('nope').id === 'living-room');

  // Clean-UI source guards
  const overlay = read('client/src/modules/coplay/components/DraggableCameraOverlay.jsx');
  const overlayCss = read('client/src/modules/coplay/components/DraggableCameraOverlay.css');
  const stage = read('client/src/modules/coplay/components/MergedCameraStage.jsx');
  const compositor = read('client/src/modules/coplay/camera/MergeCompositor.js');
  check('no yellow in overlay/stage/compositor',
    !/ffe500|255,\s*229/i.test(overlay + overlayCss + stage + compositor));
  check('black outline, studio transparent, no box',
    overlayCss.includes('border: 2px solid #000')
    && /\.mode-studio\s*\{[^}]*background: transparent/.test(overlayCss)
    && /\.mode-studio\s*\{[^}]*border: none/.test(overlayCss));
  check('options behind one arrow, collapsed by default',
    overlay.includes('camera-arrow') && overlay.includes('useState(false)')
    && overlay.includes('expanded &&'));
  check('S/M/L never opens/closes the panel',
    !/applyPreset[\s\S]{0,400}setExpanded/.test(overlay));
  check('resize handle in every mode',
    (overlay.match(/camera-resize-handle/g) || []).length >= 2);
  check('no names drawn in merge/studio',
    !compositor.includes('fillText') && !stage.includes('merged-scene-tag')
    && !stage.includes('btn-opt-pill'));
  check('merge has NO oval outline; studio transparency in compositor',
    compositor.includes('ovalClip: options.ovalClip !== undefined ? options.ovalClip : false')
    && compositor.includes('options.transparent'));
  check('studio sync toggle + broadcast hook',
    overlay.includes('Sync positions') && overlay.includes('onStudioSync')
    && overlay.includes('STUDIO_SYNC_EVENT'));
  const stageCss = read('client/src/modules/coplay/components/MergedCameraStage.css');
  check('studio is a full-page fixed layer, page not blocked',
    /\.is-studio\s*\{[^}]*position: fixed; inset: 0/.test(stageCss)
    && /\.is-studio\s*\{[^}]*pointer-events: none/.test(stageCss)
    && overlay.includes('camera-studio-layer')
    && stage.includes('pickStudioPerson')
    && stage.includes("addEventListener('pointerdown', onDown, true)"));
  check('studio final drag position always syncs; comfort toggle in rail',
    stage.includes('applyDrag(e, true)')
    && overlay.includes('opts.final')
    && read('client/src/modules/coplay/components/GameSocialRail.jsx')
      .includes('studio-sync-toggle'));

  // Shared camera wired into CoWatch / CoShop / CoStudy
  check('cowatch uses shared overlay',
    read('client/src/modules/cowatch/components/CinematicCameraOverlay.jsx')
      .includes('DraggableCameraOverlay'));
  check('coshop room uses shared overlay',
    read('client/src/modules/coshop/components/CoShopRoom.jsx')
      .includes('DraggableCameraOverlay'));
  check('costudy room uses shared overlay',
    read('client/src/modules/costudy/MergedCameraView.jsx')
      .includes('DraggableCameraOverlay'));

  console.log(`\nCamera modes: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
