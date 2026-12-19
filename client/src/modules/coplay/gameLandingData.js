/**
 * CoPlay Game Landing Data
 * Minimal, natural, human-written content.
 * 4 Cinematic Landscape Scenes + Simple Apple-Style About & Features.
 */

export const GAME_LANDING_DATA = {
  '2048': {
    id: '2048',
    title: '2048',
    subtitle: 'Slide, merge, and reach the 2048 tile.',
    scenes: [
      { image: '/games/assets/2048-img1.jpg' },
      { image: '/games/assets/2048-img2.jpg' },
      { image: '/games/assets/2048-img3.jpg' },
      { image: '/games/assets/2048-img4.jpg' }
    ],
    about: {
      title: 'About 2048',
      desc1: '2048 is a classic sliding tile puzzle played on a 4x4 grid. When two tiles with the same number touch, they merge into one with double the value.',
      desc2: 'Plan your moves carefully to keep the board open, build momentum, and reach the elusive 2048 tile.',
      image: '/games/assets/2048-img2.jpg'
    },
    howToPlay: [
      {
        step: '01',
        title: 'Swipe to Slide',
        desc: 'Use Arrow keys, WASD, or swipe gestures to slide all tiles across the grid simultaneously.'
      },
      {
        step: '02',
        title: 'Merge Equal Numbers',
        desc: 'When two tiles of the same value collide, they combine into their sum (2+2=4, 4+4=8, up to 2048).'
      },
      {
        step: '03',
        title: 'Keep Corners Locked',
        desc: 'Every valid move spawns a new tile. Anchor your highest number in a corner to avoid gridlock.'
      }
    ],
    features: [
      {
        title: 'Split-Screen Duel',
        desc: 'Race friends live with synchronized split-screen board streaming over low-latency WebRTC.'
      },
      {
        title: 'Zero Latency',
        desc: 'Hardware-accelerated animations run at 120 FPS with instant keyboard and touch response.'
      },
      {
        title: 'Voice & Party Chat',
        desc: 'Talk with friends and celebrate high scores together with built-in voice and video.'
      }
    ],
    modes: [
      { name: 'Solo Classic', desc: 'Take your time, calculate moves, and strive for 2048.' },
      { name: 'Race Duel', desc: 'Compete head-to-head. First to reach 2048 or highest score wins.' },
      { name: 'Party Battle', desc: 'Up to 3 players racing simultaneously with live board projection.' }
    ],
    ctaHeadline: 'Ready to Play 2048?',
    ctaSubtext: 'Launch the game solo or invite friends to a live race on CoPlay.',
    isPlayable: true
  },

  'block': {
    id: 'block',
    title: 'Block Puzzle',
    subtitle: 'Rotate, place, and clear horizontal rows.',
    scenes: [
      { image: '/games/assets/block-puzzle-img1.jpg' },
      { image: '/games/assets/block-puzzle-img2.jpg' },
      { image: '/games/assets/block-puzzle-img3.jpg' },
      { image: '/games/assets/block-puzzle-img4.jpg' }
    ],
    about: {
      title: 'About Block Puzzle',
      desc1: 'Block Puzzle challenges your spatial awareness and reflexes. Falling geometric shapes descend steadily into a 10-column playing field.',
      desc2: 'Rotate and slot interlocking pieces into unbroken horizontal lines to clear rows and keep the chamber from overflowing.',
      image: '/games/assets/block-puzzle-img1.jpg'
    },
    howToPlay: [
      {
        step: '01',
        title: 'Position & Rotate',
        desc: 'Move shapes horizontally with Arrow keys and press Up or W to rotate 90 degrees.'
      },
      {
        step: '02',
        title: 'Clear Full Lines',
        desc: 'Fill complete horizontal rows across the grid to eliminate them and score bonus points.'
      },
      {
        step: '03',
        title: 'Manage the Speed',
        desc: 'As your score increases, the pieces descend faster. Stay ahead of the stack.'
      }
    ],
    features: [
      {
        title: 'Pure Canvas Precision',
        desc: 'Responsive 60 FPS canvas engine with accurate wall-kicks and ghost piece preview.'
      },
      {
        title: 'Tactile Sound & Haptics',
        desc: 'Crisp mechanical sound effects for every lock, slide, and line demolition.'
      },
      {
        title: 'Party Room Duels',
        desc: 'Compete in head-to-head party sessions with shared video overlays and live reactions.'
      }
    ],
    modes: [
      { name: 'Marathon', desc: 'Survive as long as possible as gravitational speed accelerates.' },
      { name: 'Sprint 40', desc: 'Clear 40 lines in the absolute shortest time possible.' },
      { name: 'Duo Duel', desc: 'Send garbage lines to your opponent when clearing double and triple combos.' }
    ],
    ctaHeadline: 'Ready to Play Block Puzzle?',
    ctaSubtext: 'Launch the game right now or challenge friends to an arcade race.',
    isPlayable: true
  },

  'ttt': {
    id: 'ttt',
    title: 'Tic Tac Duel',
    subtitle: 'Three in a row. Fast rounds, instant rematches.',
    scenes: [
      { image: '/games/assets/ttt-img1.jpg' },
      { image: '/games/assets/ttt-img2.jpg' },
      { image: '/games/assets/ttt-img3.jpg' },
      { image: '/games/assets/ttt-img4.jpg' }
    ],
    about: {
      title: 'About Tic Tac Duel',
      desc1: 'Tic Tac Duel turns the timeless three-in-a-row game into a rapid-fire tactical confrontation.',
      desc2: 'Play live against friends in quick 1v1 duels or test your strategy against an adaptive minimax bot.',
      image: '/games/assets/ttt-img1.jpg'
    },
    howToPlay: [
      {
        step: '01',
        title: 'Pick Your Move',
        desc: 'Click any empty cell in the 3x3 grid to place your mark (Red X or Yellow O).'
      },
      {
        step: '02',
        title: 'Form a Triple',
        desc: 'Connect three matching symbols horizontally, vertically, or diagonally to win the round.'
      },
      {
        step: '03',
        title: 'Instant Rematch',
        desc: 'Rounds finish in seconds. Reset the board immediately to settle fierce rivalries.'
      }
    ],
    features: [
      {
        title: 'Live 1v1 Sync',
        desc: 'Play against anyone in your party room with instant turn updates.'
      },
      {
        title: 'Minimax AI Opponent',
        desc: 'Practice solo against an adaptive bot that never makes easy mistakes.'
      },
      {
        title: 'Party Voice Dock',
        desc: 'Celebrate match-winning diagonals live with connected voice chat.'
      }
    ],
    modes: [
      { name: '1 vs AI', desc: 'Sharpen your tactics against an unflinching minimax algorithm.' },
      { name: '1 vs 1 Friend Match', desc: 'Challenge a friend in your party room with instant turn synchronization.' },
      { name: 'Tournament', desc: 'Race to five round victories to decide the undisputed arena champion.' }
    ],
    ctaHeadline: 'Ready for a Duel?',
    ctaSubtext: 'Claim your mark and challenge a friend or the AI now.',
    isPlayable: true
  },

  'bird': {
    id: 'bird',
    title: 'Clumsy Bird',
    subtitle: 'Tap to flap and thread the gaps.',
    scenes: [
      { image: '/games/assets/clumsy-bird-img1.jpg' },
      { image: '/games/assets/clumsy-bird-img2.jpg' },
      { image: '/games/assets/clumsy-bird-img3.jpg' },
      { image: '/games/assets/clumsy-bird-img4.jpg' }
    ],
    about: {
      title: 'About Clumsy Bird',
      desc1: 'Clumsy Bird tests your rhythm and reaction speed. Tap to maintain flight elevation against continuous gravity.',
      desc2: 'Navigate through narrow vertical conduit openings without touching the obstacles to rack up high scores.',
      image: '/games/assets/clumsy-bird-img1.jpg'
    },
    howToPlay: [
      {
        step: '01',
        title: 'Tap to Flap',
        desc: 'Press the Spacebar or tap the screen to give your bird upward lift.'
      },
      {
        step: '02',
        title: 'Thread Openings',
        desc: 'Guide your bird through the gaps between vertical pillars without touching them.'
      },
      {
        step: '03',
        title: 'Beat the Record',
        desc: 'Every cleared obstacle adds one point. Find your rhythm to set new high scores.'
      }
    ],
    features: [
      {
        title: 'Authentic 8-Bit Physics',
        desc: 'Tight collision tolerances and classic arcade gravity kinematics.'
      },
      {
        title: 'Score Leaderboard',
        desc: 'Track personal bests and challenge friends to beat your streak.'
      },
      {
        title: 'Party Spectating',
        desc: 'Stream your flight runs live to connected friends in the CoGether party dock.'
      }
    ],
    modes: [
      { name: 'Standard Arcade', desc: 'The pure classic experience. One life, infinite course.' },
      { name: 'Party Pass-the-Pad', desc: 'Take turns with party friends to see who can set the highest flight record.' }
    ],
    ctaHeadline: 'Ready to Fly?',
    ctaSubtext: 'Launch Clumsy Bird now and see how far you can soar.',
    isPlayable: true
  },

  'afterhours': {
    id: 'afterhours',
    title: 'Afterhours',
    subtitle: 'Realistic 3D Endless Runner & Metropolitan Escape.',
    scenes: [
      { image: '/games/assets/afterhours-img1.jpg' },
      { image: '/games/assets/afterhours-img2.jpg' },
      { image: '/games/assets/afterhours-img3.jpg' },
      { image: '/games/assets/afterhours-img4.jpg' }
    ],
    about: {
      title: 'About Afterhours',
      desc1: 'Afterhours is an original realistic 3D runner and escape game set across a sprawling metropolitan landscape. Take control of Kai as you sprint down a 3-lane metropolitan avenue packed with moving traffic, weaving between sedans, city transit buses, and high-clearance cargo trucks.',
      desc2: 'Follow overhead highway gantry signs to choose your escape trajectory: continue straight along the avenue, branch off into the 3-track railway zone against oncoming trains, or drop into the gritty subterranean subway maze.',
      image: '/games/assets/afterhours-img1.jpg'
    },
    howToPlay: [
      {
        step: '01',
        title: '3-Lane Agility',
        desc: 'Press A / D or Left / Right arrow keys (or swipe horizontally) to swiftly shift between lanes and evade obstacles.'
      },
      {
        step: '02',
        title: 'Jump & Slide Mechanics',
        desc: 'Press W / Up / Space to vault over low barriers and hoods. Press S / Down to slide underneath high truck trailers and gantry signs.'
      },
      {
        step: '03',
        title: 'Branching Escape Routes',
        desc: 'Choose your path at major junctions: Downtown Avenues, Railway Tracks, or Subway Tunnels in a 40-minute survival journey.'
      }
    ],
    features: [
      {
        title: 'Realistic 3D Engine',
        desc: 'WebGL 3D graphics with PBR street surfaces, dynamic lighting, real-time shadow projection, and speed blur.'
      },
      {
        title: 'Dynamic Traffic & Obstacles',
        desc: 'Procedural traffic featuring sedans, city buses, container trucks with slide-under clearance, and high-speed trains.'
      },
      {
        title: 'Branching Multi-Zone Escapes',
        desc: 'Transition smoothly between 3-lane metropolitan roads, triple railway tracks with catenaries, and subterranean metro mazes.'
      }
    ],
    modes: [
      { name: 'Metropolitan Escape (Solo)', desc: 'Test your reflexes in an accelerating high-speed escape across branching city sectors.' },
      { name: 'Party Distance Duel', desc: 'Compete live with friends in CoGether voice rooms to see who survives the furthest into the night.' }
    ],
    ctaHeadline: 'Ready to Escape Afterhours?',
    ctaSubtext: 'Hit the streets with Kai and see how far you can run before the city catches up.',
    isPlayable: true
  },

  'skydash': {
    id: 'skydash',
    title: 'SkyDash',
    subtitle: 'High-speed 3D cyber endless runner across 3 neon lanes.',
    scenes: [
      { image: '/games/assets/skydash-img1.webp' },
      { image: '/games/assets/skydash-img2.webp' },
      { image: '/games/assets/skydash-img3.webp' },
      { image: '/games/assets/skydash-img4.webp' }
    ],
    about: {
      title: 'About SkyDash',
      desc1: 'SkyDash is an original fast-paced 3D-perspective endless runner built for pure browser performance. Sprint across three neon lanes suspended high above a futuristic cyber city.',
      desc2: 'Leap over low barricades, slide beneath high laser gates, switch lanes in split-second reactions, and collect energy credits to trigger shields and magnets.',
      image: '/games/assets/skydash-img1.webp'
    },
    howToPlay: [
      {
        step: '01',
        title: 'Switch Lanes',
        desc: 'Press A / D or Left / Right arrow keys (or swipe left/right on touch) to dodge incoming barriers.'
      },
      {
        step: '02',
        title: 'Jump & Slide',
        desc: 'Press W / Up / Space to jump over hurdles. Press S / Down to slide under laser beams.'
      },
      {
        step: '03',
        title: 'Harness Power-Ups',
        desc: 'Grab Magnets, Energy Shields, Turbo Boosters, and 2X Multipliers to extend your survival distance.'
      }
    ],
    features: [
      {
        title: '3D Canvas Perspective',
        desc: 'Dynamic vanishing-point 3D road rendering with responsive physics and scaling ground shadows.'
      },
      {
        title: '4 Power-Up Systems',
        desc: 'Collect coin magnets, protective shields, invulnerable turbo sprints, and score doublers.'
      },
      {
        title: 'Synthesized Web Audio',
        desc: 'Original 8-bit sound engine with synthesized jumps, slides, coin chimes, and crash impacts.'
      }
    ],
    modes: [
      { name: 'Endless Run', desc: 'Accelerating speed runs with persistent local high-score tracking.' },
      { name: 'Party Score Duel', desc: 'Challenge friends in CoGether voice rooms to beat your record distance.' }
    ],
    ctaHeadline: 'Ready to Dash?',
    ctaSubtext: 'Sprint across the neon skyline and set a new personal distance record.',
    isPlayable: true
  },

  'mythlings': {
    id: 'mythlings',
    title: 'Mythlings',
    subtitle: 'Original pixel-art creature-collecting RPG in Sunstone Grove.',
    scenes: [
      { image: '/games/assets/mythlings-img1.webp' },
      { image: '/games/assets/mythlings-img2.webp' },
      { image: '/games/assets/mythlings-img3.webp' },
      { image: '/games/assets/mythlings-img4.webp' }
    ],
    about: {
      title: 'About Mythlings',
      desc1: 'Mythlings is a retro pixel-art creature RPG inspired by classic handheld adventures. Explore the quaint village of Oakhaven and step through the ancient stone gate into Sunstone Grove.',
      desc2: 'Encounter wild elemental creatures in tall waving grass, engage in strategic turn-based battles, throw Sunstone Orbs to recruit companions, and level up your squad.',
      image: '/games/assets/mythlings-img1.webp'
    },
    howToPlay: [
      {
        step: '01',
        title: 'Explore & Talk',
        desc: 'Move with WASD or Arrow keys. Press [E] or Space to talk with Elder Rowan and Scout Lyra.'
      },
      {
        step: '02',
        title: 'Elemental Combat',
        desc: 'Flame scorches Flora. Flora absorbs Tide. Tide douses Flame. Exploit type advantages in turn-based duels.'
      },
      {
        step: '03',
        title: 'Capture & Save',
        desc: 'Weaken wild creatures in battle, then throw Sunstone Orbs from your bag. Your journey autosaves to local storage.'
      }
    ],
    features: [
      {
        title: 'Original Creature Roster',
        desc: 'Battle, train, and bond with Ignifox, Tideling, and Bramblebud, each with 3 distinct moves.'
      },
      {
        title: 'Turn-Based Battle Engine',
        desc: 'Elemental damage calculations, visual attack FX, HP meters, EXP progression, and capture mechanics.'
      },
      {
        title: 'Chiptune Sound Engine',
        desc: 'Polyphonic 8-bit synthesized overworld melodies, energetic battle music, and retro sound effects.'
      }
    ],
    modes: [
      { name: 'Grove Adventure', desc: 'Explore the map, catch all 3 Mythlings, level up, and complete the trial.' },
      { name: 'Party Co-Op', desc: 'Show off your creature team and share battle strategies in CoGether voice chat.' }
    ],
    ctaHeadline: 'Enter Sunstone Grove',
    ctaSubtext: 'Choose your starter companion and embark on your pixel-art adventure.',
    isPlayable: true
  }
};


/**
 * Original generated key-art for built-in games (no external assets):
 * a gradient scene with the game's motif glyph, as an inline SVG.
 */
const builtinArt = (c1, c2, glyph, label) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">`
    + `<stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>`
    + `<rect width="1600" height="900" fill="url(#g)"/>`
    + `<circle cx="1250" cy="200" r="130" fill="rgba(255,255,255,0.14)"/>`
    + `<circle cx="300" cy="720" r="190" fill="rgba(0,0,0,0.18)"/>`
    + `<text x="800" y="470" font-size="300" text-anchor="middle">${glyph}</text>`
    + `<text x="800" y="620" font-family="sans-serif" font-size="54" font-weight="bold" `
    + `fill="rgba(255,255,255,0.92)" text-anchor="middle">${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

const builtinLanding = (id, title, subtitle, colors, glyph, about, howToPlay, features) => ({
  id,
  title,
  subtitle,
  scenes: [0, 1, 2, 3].map((i) => ({
    image: builtinArt(colors[i % colors.length], colors[(i + 1) % colors.length], glyph, title),
  })),
  about: { title: `About ${title}`, desc1: about, image: builtinArt(colors[0], colors[1], glyph, title) },
  howToPlay: howToPlay.map(([t, desc], i) => ({ step: `0${i + 1}`, title: t, desc })),
  features: features.map(([t, desc]) => ({ title: t, desc })),
  modes: [
    { name: 'Solo', desc: 'Play at your own pace and chase your best score.' },
    { name: 'Room Duel', desc: 'Invite a friend — scores sync live in the split-screen arena.' },
  ],
  ctaHeadline: `Ready to Play ${title}?`,
  ctaSubtext: 'An original CoGether game, built in-house. No downloads, plays right in the room.',
  isPlayable: true,
});

GAME_LANDING_DATA['lantern-dash'] = builtinLanding(
  'lantern-dash', 'Lantern Dash',
  'An endless sprint along a lantern-lit pier.',
  ['#2B1B4D', '#7C2D5E', '#B45309', '#1B2450'], '🏮',
  'Sprint a festival pier over night water. Leap the crates, slide under the banners, dodge the stone pillars, and gather floating lanterns while the speed keeps climbing. Three hearts stand between you and the dark.',
  [['Switch Lanes', 'Arrow keys, A/D, swipe, or the on-screen buttons.'],
   ['Jump & Slide', 'Up/Space leaps crates; Down slides under festival banners. Pillars must be dodged.'],
   ['Gather Lanterns', 'Each floating lantern is worth 25 points. The course is seeded hourly, so room partners race the identical pier.']],
  [['Speed Ramp', 'The longer you survive, the faster the pier rushes past.'],
   ['Shared Course', 'Hourly seed means duels are decided by skill, not luck.'],
   ['Touch Friendly', 'Swipes and big buttons, no keyboard required.']]
);

GAME_LANDING_DATA['monsoon-circuit'] = builtinLanding(
  'monsoon-circuit', 'Monsoon Circuit',
  'Three laps. Five rivals. One very wet circuit.',
  ['#12291F', '#14532D', '#1E3A5F', '#0F766E'], '🌧️',
  'Top-down racing in the rain against five AI rivals. Wet tarmac, spray, puddles, and grass that punishes every shortcut. Finish position, time, and best lap decide your score.',
  [['Drive', 'Up accelerates, Down brakes and reverses, Left/Right steer. WASD works too.'],
   ['Stay on Tarmac', 'Grass caps your speed hard. Brake before the tight bends.'],
   ['Beat the Field', 'Meera, Kabir, Anaya, Rohan and Isha all want the Monsoon Cup. The field is seeded hourly for fair duels.']],
  [['Five AI Rivals', 'Each with their own pace and racing line.'],
   ['Live Position', 'Lap, position, speed and best lap on the HUD.'],
   ['Touch Pedals', 'Steering and pedals on screen for mobile racers.']]
);

GAME_LANDING_DATA['prism-pop'] = builtinLanding(
  'prism-pop', 'Prism Pop',
  'Match the prisms. Chain the cascades.',
  ['#2A1B4D', '#5B21B6', '#9D174D', '#1D4ED8'], '💎',
  'A match-3 puzzle of glowing prisms. Swap neighbours to line up three or more; falling prisms can cascade into multiplied combos. You have 24 moves — make every one count.',
  [['Swap', 'Tap two neighbouring prisms, or drag one toward its neighbour.'],
   ['Match 3+', 'Lines of three or more pop. Longer lines and cascades score far more.'],
   ['Beat the Board', 'The board is seeded hourly, so everyone in the room solves the identical grid.']],
  [['Cascade Multipliers', 'Chain reactions multiply: ×2, ×3 and beyond.'],
   ['Star Rating', 'Earn up to three stars for a sparkling score.'],
   ['Fair Duels', 'Identical hourly board for every player in the room.']]
);

GAME_LANDING_DATA['last-lighthouse'] = builtinLanding(
  'last-lighthouse', 'The Last Lighthouse',
  'One storm. One light. One boat coming home.',
  ['#101A3D', '#1E3A5F', '#7C2D12', '#0B1026'], '🗼',
  'An original choice-based story. The keeper is ill, the storm is early, and your sister is bringing the fishing boat home through the reef. Tonight the light is yours — and your choices decide which keeper you become by dawn.',
  [['Read & Choose', 'Every scene ends in a decision. There are no wrong answers, only different keepers.'],
   ['Shape Your Stats', 'Choices build Nerve, Heart and Craft.'],
   ['Compare Endings', 'Four endings. Read together in a room and compare the keeper each of you became.']],
  [['Original Story', 'Written for CoGether — no borrowed worlds.'],
   ['Four Endings', 'The Storm Keeper, the Keeper of People, the True Keeper… or all three.'],
   ['Together Friendly', 'Progress syncs in the room so partners can read side by side.']]
);

GAME_LANDING_DATA['quad-line'] = builtinLanding(
  'quad-line', 'Quad Line',
  'Drop. Connect. Four in a row wins.',
  ['#16224D', '#1E2A5A', '#7F1D1D', '#713F12'], '🔴',
  'The connect-four duel, CoGether style. Drop golden discs against the computer — it blocks, it punishes, it plans two moves deep — or pass and play with a friend on the same screen.',
  [['Pick a Column', 'Tap any cell to drop your disc into that column.'],
   ['Connect Four', 'Horizontal, vertical or diagonal — any line of four wins.'],
   ['Outsmart the AI', 'It takes wins, blocks yours, and sets traps. Watch the diagonals.']],
  [['Two Modes', 'Vs computer, or two players on one screen.'],
   ['Room Score Sync', 'Wins and draws tally into your duel score.'],
   ['Instant Rematch', 'Short rounds, long rivalries.']]
);

GAME_LANDING_DATA['echo-tiles'] = builtinLanding(
  'echo-tiles', 'Echo Tiles',
  'Watch. Remember. Echo it back.',
  ['#241145', '#5B21B6', '#9D174D', '#1E3A5F'], '🔔',
  'A memory game of glowing tiles. The board plays a sequence, you echo it back tile for tile. Every round adds one more tile and the playback quickens — clear all ten rounds for a perfect echo, but three mistakes end the run.',
  [['Watch', 'Tiles light up one by one. Memorise the order and the colours.'],
   ['Echo', 'Tap the tiles back in the same order. Each correct tile scores.'],
   ['Survive', 'Sequences grow to twelve tiles. The pattern is seeded hourly, so room partners echo the identical sequence.']],
  [['Ten Rounds', 'From a gentle three tiles to a twelve-tile finale.'],
   ['Three Lives', 'A mistake replays the sequence — if you have lives to spare.'],
   ['Fair Duels', 'Identical hourly sequence for every player in the room.']]
);

GAME_LANDING_DATA['comet-catch'] = builtinLanding(
  'comet-catch', 'Comet Catch',
  'Forty-five seconds. A sky full of comets.',
  ['#0D2149', '#1E3A5F', '#7C2D12', '#0B1026'], '☄️',
  'A reaction game under a night sky. Comets flare up and burn out in about a second — tap them before they fade. The faster the catch and the longer your combo, the bigger the score. Miss one and the combo resets.',
  [['Spot the Flare', 'Comets appear all over the sky, faster as the clock runs down.'],
   ['Tap Fast', 'Quick catches earn speed points on top of the base score.'],
   ['Chain Combos', 'Consecutive catches stack bonus points. 2,500 wins the room duel.']],
  [['45-Second Rounds', 'Short, frantic, instantly replayable.'],
   ['Combo Scoring', 'Streaks are worth real points — protect them.'],
   ['Shared Sky', 'The comet shower is seeded hourly for fair duels.']]
);

GAME_LANDING_DATA['mosaic-slide'] = builtinLanding(
  'mosaic-slide', 'Mosaic Slide',
  'Eight tiles. One blank. Perfect order.',
  ['#123524', '#14532D', '#713F12', '#1B2450'], '🧩',
  'The classic sliding puzzle as a glowing mosaic. Slide tiles into the blank until they read 1 to 8 in order with the blank last. Every scramble is guaranteed solvable — the only question is how few moves you need.',
  [['Slide', 'Tap any tile next to the blank, or use the arrow keys.'],
   ['Plan Ahead', 'Tiles with a green border are home. Sometimes one must leave so another can enter.'],
   ['Beat the Clock', 'Moves and seconds both eat into your score. The scramble is seeded hourly for the whole room.']],
  [['Always Solvable', 'Scrambles are built from legal slides, never impossible.'],
   ['Move + Time Score', 'Efficient and fast beats just fast.'],
   ['Keyboard Friendly', 'Arrows and WASD slide tiles without touching the mouse.']]
);

GAME_LANDING_DATA['tide-claim'] = builtinLanding(
  'tide-claim', 'Tide Claim',
  'Flip the tide, disc by disc.',
  ['#0B3B3A', '#0F766E', '#7F1D1D', '#713F12'], '🌊',
  'A strategy board game on a 6×6 sea. Place a golden disc so it sandwiches rival discs in a straight line and everything between flips to your colour. When neither side can move, whoever holds more discs claims the tide.',
  [['Find the Sandwich', 'Legal moves glow. Your disc must trap rival discs against another of yours.'],
   ['Flip the Line', 'Every trapped disc turns gold — rows, columns and diagonals all count.'],
   ['Claim Corners', 'Corners can never be flipped. The computer hunts them; do not hand them over.']],
  [['Corner-Hunting AI', 'It weighs position, not just flips.'],
   ['Passing Turns', 'No legal move? The turn passes — the tide can turn fast.'],
   ['Room Score Sync', 'Discs and wins tally into your duel score live.']]
);

GAME_LANDING_DATA['vault-cipher'] = builtinLanding(
  'vault-cipher', 'Vault Cipher',
  'Eight tries. One code. No second chances.',
  ['#2B2110', '#713F12', '#7F1D1D', '#1D1D1F'], '🔐',
  'A deduction game against a very stubborn vault. Guess the 4-digit code (digits 1–6, repeats allowed) and the pegs report back: gold for a digit in exactly the right place, white for a right digit in the wrong place. Crack it within eight tries.',
  [['Guess', 'Tap four digits and try the code.'],
   ['Read the Pegs', 'Gold = right digit, right place. White = right digit, wrong place.'],
   ['Deduce', 'Each guess rules out possibilities. Fewer tries means a bigger score — and the code is seeded hourly for the room.']],
  [['Pure Deduction', 'No luck needed once the pegs start talking.'],
   ['Repeat Digits', 'The code can reuse digits, so count carefully.'],
   ['Shared Vault', 'Everyone in the room cracks the identical hourly code.']]
);

export const getGameLandingData = (gameId, game = null) => {
  if (GAME_LANDING_DATA[gameId]) {
    return GAME_LANDING_DATA[gameId];
  }
  // Honest fallback: never dress an unknown/coming-soon game in another
  // game's screenshots or copy. Use its own catalog name/description.
  const title = game?.n || game?.title || gameId.toUpperCase();
  const colors = game?.h && game.h.length >= 2 ? game.h : ['#1D1D1F', '#3A3A3C'];
  const art = builtinArt(colors[0], colors[1], '🎮', title);
  return {
    id: gameId,
    title,
    subtitle: game?.ok ? 'Playable now on CoPlay.' : 'Coming soon to CoPlay.',
    scenes: [{ image: art }, { image: art }, { image: art }, { image: art }],
    about: {
      title: `About ${title}`,
      desc1: game?.d || 'This game is not available yet. We will open its room when it is ready to play.',
      image: art,
    },
    howToPlay: [],
    features: [],
    modes: [],
    ctaHeadline: game?.ok ? `Ready to Play ${title}?` : `${title} is coming soon`,
    ctaSubtext: game?.ok
      ? 'Start solo or invite friends to a live room on CoPlay.'
      : 'This title is still in the works — its room opens when the game is ready.',
    isPlayable: Boolean(game?.ok),
  };
};
