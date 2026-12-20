// Shorts story serials: legal AI/original short films already in the catalog,
// arranged as Part 1..N cliffhanger serials. No invented videos/dubs/payments.
export const SHORTS_LANGUAGES = [
  { code: 'hi', label: 'हिंदी Hindi', note: 'Hindi original dialogue' },
  { code: 'te', label: 'తెలుగు Telugu', note: 'Telugu captions + dubbing voice' },
  { code: 'ta', label: 'தமிழ் Tamil', note: 'Tamil captions + dubbing voice' },
  { code: 'en', label: 'English', note: 'English captions + dubbing voice' },
];
const HOOKS = [
  'It starts normal. Then one detail is wrong…',
  'He notices it too. Nobody believes him.',
  'The message was never meant for her.',
  'One choice. No way back.',
  'The truth is closer than the lie.',
  'She runs — but toward what?',
  'Every answer opens a darker door.',
  'He was warned. He went anyway.',
  'Almost free. Almost.',
  'Final part — the twist reframes everything.',
];
// title-substring groups over catalog Short entries, in story order
export const SERIAL_DEFS = [
  { id: 'ai-future-files', title: 'AI Future Files', tag: 'AI story serial', adult: false,
    match: ['Query AI', 'UNKNOWN AI', 'Every Choice', 'It Was Too Late AI', 'Le Drip AI', 'Recursive Dreams', 'Computer Love', 'You From The Future', 'JOY', 'ALONE'] },
  { id: 'dust-sci-fi', title: 'DUST: Next Reality', tag: 'Sci-fi serial', adult: false,
    match: ['Starfisher', 'Would You Like To Try Again', 'Star Cadets', 'The Quiet'] },
  { id: 'alter-horror', title: 'ALTER: Dark Parts', tag: 'Horror serial', adult: false,
    match: ['It Draws Closer', 'The Grey Matter', 'Pursuit of a Jigsaw'] },
  { id: 'blender-tales', title: 'Blender Tales', tag: 'Animation serial', adult: false,
    match: ['Elephants Dream', 'Big Buck Bunny', 'Cosmos Laundromat', 'Agent 327', 'Spring', 'Coffee Run', 'Sprite Fright'] },
  { id: 'omeleto-hearts', title: 'Omeleto: Human Stories', tag: 'Drama serial', adult: false,
    match: ['Our Kind of Love', 'Pony', 'Agoge', 'Punch-Drunk'] },
  { id: 'anime-highlights', title: 'Anime Highlight Parts', tag: 'Anime serial', adult: false,
    match: ['My Hero Academia Highlight', 'Dark Machine', 'Vermilion Mask', 'Battle Spirits', 'Super Psychic', 'My Hero Academia Highlight 167'] },
  // Telugu roasting lane: structure + 18+ gate ready. No videos faked —
  // creator-licensed roast parts publish here after rights + age review.
  { id: 'telugu-roast-room', title: 'Telugu Roast Room', tag: 'Telugu roasting · boothulu', adult: true, match: [], comingSoon: true },
];
export function buildSerials(shorts) {
  return SERIAL_DEFS.map((def) => {
    const parts = def.match.map((needle, i) => {
      const m = shorts.find((s) => s.title.includes(needle));
      return m ? { ...m, part: i + 1, hook: HOOKS[i] || HOOKS[HOOKS.length - 1],
        thumb: `https://i.ytimg.com/vi/${m.youtubeId}/maxresdefault.jpg` } : null;
    }).filter(Boolean);
    return { ...def, parts, thumb: parts[0]?.thumb || null };
  }).filter((s) => s.parts.length || s.comingSoon);
}
export const TRIAL_DAYS = 7;
export const FREE_PARTS = 2; // Part 1-2 stay free after trial; rest Keypass
export function trialState(startMs, nowMs = Date.now()) {
  if (!startMs) return { active: true, daysLeft: TRIAL_DAYS, started: false };
  const elapsed = Math.floor((nowMs - startMs) / 86400000);
  const daysLeft = Math.max(0, TRIAL_DAYS - elapsed);
  return { active: daysLeft > 0, daysLeft, started: true };
}
export const partLocked = (part, trial) => !trial.active && part > FREE_PARTS;
