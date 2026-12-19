/**
 * BackgroundLibrary.js — shared scenes for Merge mode.
 * Calm, realistic room scenes (wall, window light, sofa, floor) drawn as
 * procedural SVG: offline, no CORS, no text, no neon/yellow lines.
 * People are composited in front of the sofa so it reads as one room.
 */

function roomScene({ id, wallTop, wallBottom, floor, floorLine, sofa, sofaDark, cushion, skyTop, skyBottom, frame, plant }) {
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <defs>
    <linearGradient id="wall-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${wallTop}"/>
      <stop offset="100%" stop-color="${wallBottom}"/>
    </linearGradient>
    <linearGradient id="floor-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${floor}"/>
      <stop offset="100%" stop-color="${floorLine}"/>
    </linearGradient>
    <linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${skyTop}"/>
      <stop offset="100%" stop-color="${skyBottom}"/>
    </linearGradient>
    <radialGradient id="light-${id}" cx="50%" cy="38%" r="65%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- wall + floor -->
  <rect width="1280" height="520" fill="url(#wall-${id})"/>
  <rect y="520" width="1280" height="200" fill="url(#floor-${id})"/>
  <rect y="512" width="1280" height="10" fill="#000000" fill-opacity="0.18"/>
  ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<line x1="${90 + i * 160}" y1="522" x2="${-60 + i * 200}" y2="720" stroke="#000000" stroke-opacity="0.10" stroke-width="3"/>`).join('')}
  <line x1="0" y1="585" x2="1280" y2="585" stroke="#000000" stroke-opacity="0.08" stroke-width="3"/>
  <line x1="0" y1="655" x2="1280" y2="655" stroke="#000000" stroke-opacity="0.08" stroke-width="3"/>

  <!-- window with daylight, left -->
  <rect x="86" y="70" width="252" height="352" rx="8" fill="url(#sky-${id})"/>
  <rect x="86" y="70" width="252" height="352" rx="8" fill="none" stroke="#000000" stroke-opacity="0.35" stroke-width="10"/>
  <line x1="212" y1="70" x2="212" y2="422" stroke="#000000" stroke-opacity="0.35" stroke-width="8"/>
  <line x1="86" y1="246" x2="338" y2="246" stroke="#000000" stroke-opacity="0.35" stroke-width="8"/>
  <polygon points="110,422 338,422 560,720 240,720" fill="#ffffff" fill-opacity="0.07"/>

  <!-- picture frames, right -->
  <rect x="952" y="96" width="150" height="190" rx="6" fill="${frame}" fill-opacity="0.55"/>
  <rect x="952" y="96" width="150" height="190" rx="6" fill="none" stroke="#000000" stroke-opacity="0.4" stroke-width="8"/>
  <rect x="1130" y="140" width="96" height="128" rx="6" fill="${frame}" fill-opacity="0.35"/>
  <rect x="1130" y="140" width="96" height="128" rx="6" fill="none" stroke="#000000" stroke-opacity="0.4" stroke-width="8"/>

  <!-- plant, right corner -->
  <g fill="${plant}">
    <ellipse cx="1188" cy="392" rx="16" ry="64" transform="rotate(-18 1188 392)"/>
    <ellipse cx="1218" cy="402" rx="14" ry="54" transform="rotate(14 1218 402)"/>
    <ellipse cx="1202" cy="376" rx="13" ry="58"/>
  </g>
  <polygon points="1172,462 1234,462 1222,540 1184,540" fill="#3a2f28"/>

  <!-- rug -->
  <polygon points="330,720 950,720 862,566 418,566" fill="#000000" fill-opacity="0.16"/>
  <polygon points="366,720 914,720 838,586 442,586" fill="#ffffff" fill-opacity="0.05"/>

  <!-- sofa people sit in front of -->
  <rect x="300" y="428" width="680" height="128" rx="34" fill="${sofaDark}"/>
  <rect x="322" y="402" width="636" height="104" rx="30" fill="${sofa}"/>
  <rect x="344" y="420" width="196" height="82" rx="22" fill="${cushion}"/>
  <rect x="742" y="420" width="196" height="82" rx="22" fill="${cushion}"/>
  <rect x="282" y="452" width="66" height="112" rx="26" fill="${sofaDark}"/>
  <rect x="932" y="452" width="66" height="112" rx="26" fill="${sofaDark}"/>
  <rect x="322" y="528" width="636" height="34" rx="16" fill="${sofaDark}"/>

  <rect width="1280" height="720" fill="url(#light-${id})"/>
</svg>`;
}

const SCENES = [
  {
    id: 'living-room', name: 'Living Room', isDefault: true,
    svg: roomScene({
      id: 'living', wallTop: '#cfc4b4', wallBottom: '#a99a86', floor: '#8a6a4e', floorLine: '#6b4f37',
      sofa: '#5d6d63', sofaDark: '#46534b', cushion: '#6d7f73',
      skyTop: '#bcd6e8', skyBottom: '#e9e2cf', frame: '#7d8b96', plant: '#4a6b4f',
    }),
  },
  {
    id: 'evening-room', name: 'Evening Room',
    svg: roomScene({
      id: 'evening', wallTop: '#4c4653', wallBottom: '#37323e', floor: '#5c4633', floorLine: '#43301f',
      sofa: '#54455a', sofaDark: '#403544', cushion: '#63536b',
      skyTop: '#5a6d94', skyBottom: '#c98d5f', frame: '#8a7d8f', plant: '#39513f',
    }),
  },
  {
    id: 'bright-room', name: 'Bright Room',
    svg: roomScene({
      id: 'bright', wallTop: '#ece7dd', wallBottom: '#d8d0bf', floor: '#b08c66', floorLine: '#8f6f4d',
      sofa: '#8b9a9e', sofaDark: '#6f7f84', cushion: '#9fb0b3',
      skyTop: '#a9cde8', skyBottom: '#f2ecd8', frame: '#a3b3ad', plant: '#5d8262',
    }),
  },
  {
    id: 'terrace', name: 'Terrace',
    svg: roomScene({
      id: 'terrace', wallTop: '#9db3a4', wallBottom: '#7c9484', floor: '#97795a', floorLine: '#75593d',
      sofa: '#7a6a58', sofaDark: '#5f5243', cushion: '#8d7c66',
      skyTop: '#8fc3e8', skyBottom: '#e6e8c8', frame: '#6f8a7a', plant: '#3f6b47',
    }),
  },
];

function svgToDataUrl(svgString) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString.trim());
}

export const BUILTIN_BACKGROUNDS = SCENES.map(({ svg, ...rest }) => ({
  ...rest,
  dataUrl: svgToDataUrl(svg),
}));

// Old scene ids (neon/yellow era) map onto the calm rooms.
const LEGACY_IDS = {
  'cogether-stage': 'living-room',
  'cyber-arcade': 'evening-room',
  'neon-arena': 'evening-room',
  'dark-room': 'evening-room',
  'yellow-stage': 'bright-room',
  'minimal-grey': 'bright-room',
};

export function getBackgroundById(id, customUrl = null) {
  if (id === 'custom' && customUrl) {
    return { id: 'custom', name: 'Custom', dataUrl: customUrl };
  }
  const wanted = LEGACY_IDS[id] || id;
  return BUILTIN_BACKGROUNDS.find((b) => b.id === wanted) || BUILTIN_BACKGROUNDS[0];
}
