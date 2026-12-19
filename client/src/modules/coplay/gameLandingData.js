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

// Gated in the Sprint 4 quality audit: honest remastering state, not
// playable until it returns with escalation and real art.
GAME_LANDING_DATA['mosaic-slide'] = {
  ...builtinLanding(
    'mosaic-slide', 'Mosaic Slide',
    'Remastering — back soon, fuller than before.',
    ['#123524', '#14532D', '#713F12', '#1B2450'], '🧩',
    'Mosaic Slide is being remastered. We would rather gate a shallow game honestly than list it as playable — it returns when sliding tiles grow into levels, escalation and a proper painted mosaic.',
    [['Why Gated', 'One static board with flat numbered tiles did not meet our quality bar.'],
     ['What Returns', 'Escalating boards, picture mosaics and room races on the same scramble.'],
     ['Meanwhile', 'Kindred Elements and Rulebound just joined the catalog — start there.']],
    [['Honest Catalog', 'Only games that meet the bar are listed playable.'],
     ['Quality Over Count', 'Fewer, fuller games.'],
     ['Coming Back', 'The remaster keeps the hourly-seed room race.']]
  ),
  isPlayable: false,
};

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


/**
 * Sprint 4 key-art: drawn SVG scenes (track perspective, vale ridge,
 * harbour crane, lanterns, serpent trail) — no emoji, no external assets.
 */
const wave4Art = (motif, colors, label, variant = 0) => {
  const [c1, c2, accent] = colors;
  const shift = variant * 60;
  let scene = '';
  if (motif === 'metro') {
    scene = `<circle cx="${1180 - shift}" cy="240" r="120" fill="${accent}" opacity="0.9"/>`
      + [0, 1, 2, 3, 4, 5].map((i) => {
        const bx = i * 270 - 60 + (variant % 2) * 40;
        const bh = 300 + ((i * 137) % 260);
        return `<rect x="${bx}" y="${640 - bh}" width="190" height="${bh}" fill="rgba(10,8,28,0.72)"/>`
          + [0, 1, 2, 3].map((r) => [0, 1, 2].map((c) =>
            `<rect x="${bx + 26 + c * 52}" y="${660 - bh + r * 64}" width="30" height="38" fill="#ffd98a" opacity="${0.35 + ((i + r + c) % 3) * 0.3}"/>`).join('')).join('');
      }).join('')
      + `<polygon points="430,900 700,560 900,560 1170,900" fill="rgba(16,12,34,0.92)"/>`
      + `<polygon points="640,900 770,560 786,560 730,900" fill="#cfd8e6"/>`
      + `<polygon points="870,900 816,560 832,560 960,900" fill="#cfd8e6"/>`
      + [0, 1, 2, 3, 4].map((i) => {
        const y = 600 + i * 68;
        const w = 90 + i * 90;
        return `<rect x="${800 - w / 2}" y="${y}" width="${w}" height="${8 + i * 3}" fill="#5a4230"/>`;
      }).join('')
      + `<rect x="880" y="470" width="150" height="190" rx="16" fill="#b91c2e"/>`
      + `<rect x="900" y="496" width="110" height="66" rx="10" fill="#bfe3ff"/>`
      + `<rect x="880" y="600" width="150" height="18" fill="#ffd60a"/>`
      + `<circle cx="916" cy="634" r="13" fill="#fff3c4"/><circle cx="994" cy="634" r="13" fill="#fff3c4"/>`
      + [0, 1, 2].map((i) => `<circle cx="${800}" cy="${700 - i * 74}" r="${20 - i * 4}" fill="#ffc21f" stroke="#b45309" stroke-width="4"/>`).join('');
  } else if (motif === 'vale') {
    scene = `<circle cx="1260" cy="190" r="84" fill="#ffe9bd"/>`
      + `<circle cx="1260" cy="190" r="150" fill="#ffe9bd" opacity="0.16"/>`
      + `<polygon points="0,700 320,340 620,700" fill="rgba(20,12,40,0.8)"/>`
      + `<polygon points="420,720 820,260 1220,720" fill="rgba(14,8,32,0.88)"/>`
      + `<polygon points="980,720 1330,380 1600,720" fill="rgba(20,12,40,0.8)"/>`
      + `<rect y="700" width="1600" height="200" fill="rgba(8,5,18,0.95)"/>`
      + [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
        `<circle cx="${180 + i * 175 + (variant * 31) % 60}" cy="${760 - ((i * 53) % 180)}" r="${4 + (i % 3) * 2}" fill="#ffb02e"/>`).join('')
      + `<path d="M800 300 L880 470 L920 700 L680 700 L720 470 Z" fill="#241736" stroke="#ff9650" stroke-width="5"/>`
      + `<path d="M742 330 Q690 210 640 240 Q700 280 716 356 Z" fill="#57406e"/>`
      + `<path d="M858 330 Q910 210 960 240 Q900 280 884 356 Z" fill="#57406e"/>`
      + `<circle cx="766" cy="420" r="13" fill="#ffd98a"/><circle cx="834" cy="420" r="13" fill="#ffd98a"/>`
      + `<circle cx="800" cy="540" r="26" fill="#ff8a3d"/>`;
  } else if (motif === 'harbour') {
    scene = `<circle cx="1240" cy="560" r="110" fill="${accent}"/>`
      + `<rect y="640" width="1600" height="260" fill="rgba(16,12,40,0.9)"/>`
      + [0, 1, 2, 3, 4, 5].map((i) =>
        `<rect x="${120 + i * 250}" y="${690 + (i % 3) * 52}" width="${90 + (i % 2) * 70}" height="7" rx="3" fill="#ffbe78" opacity="${0.35 + (i % 3) * 0.22}"/>`).join('')
      + `<rect x="120" y="120" width="1360" height="22" fill="#14102c"/>`
      + `<rect x="180" y="120" width="20" height="520" fill="#14102c"/>`
      + `<path d="M190 60 L120 120 L1480 120 Z" fill="none" stroke="#14102c" stroke-width="10"/>`
      + `<line x1="800" y1="142" x2="700" y2="300" stroke="#0d0a20" stroke-width="7"/>`
      + `<line x1="800" y1="142" x2="900" y2="300" stroke="#0d0a20" stroke-width="7"/>`
      + [0, 1, 2, 3].map((i) => {
        const w = 300 - i * 26;
        const y = 640 - (i + 1) * 86;
        return `<rect x="${800 - w / 2}" y="${y}" width="${w}" height="80" fill="hsl(${28 + i * 5} 50% ${40 + i * 4}%)" stroke="#3d2410" stroke-width="6"/>`
          + `<line x1="${800 - w / 2 + 8}" y1="${y + 72}" x2="${800 + w / 2 - 8}" y2="${y + 8}" stroke="rgba(61,36,16,0.7)" stroke-width="6"/>`;
      }).join('')
      + `<rect x="660" y="300" width="280" height="80" fill="hsl(36 55% 48%)" stroke="#3d2410" stroke-width="6"/>`;
  } else if (motif === 'lantern') {
    scene = [0, 1, 2, 3, 4].map((i) => {
      const x = 220 + i * 290 + (variant % 2) * 50;
      const y = 200 + ((i * 97) % 150);
      const r = 74 - (i % 2) * 16;
      const hue = [8, 36, 350, 44, 18][i];
      return `<line x1="${x}" y1="0" x2="${x}" y2="${y - r}" stroke="rgba(255,220,170,0.6)" stroke-width="4"/>`
        + `<circle cx="${x}" cy="${y}" r="${r * 1.7}" fill="hsl(${hue} 96% 58%)" opacity="0.16"/>`
        + `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.82}" fill="hsl(${hue} 94% 60%)"/>`
        + `<ellipse cx="${x}" cy="${y - r * 0.18}" rx="${r * 0.55}" ry="${r * 0.42}" fill="hsl(${hue} 100% 84%)"/>`
        + [-0.6, -0.3, 0, 0.3, 0.6].map((o) =>
          `<path d="M${x + o * r} ${y - r * 0.78} Q${x + o * r * 1.25} ${y} ${x + o * r} ${y + r * 0.78}" fill="none" stroke="rgba(120,45,5,0.45)" stroke-width="4"/>`).join('');
    }).join('')
      + ['L', 'A', 'N', 'T', 'E', 'R', 'N'].map((ch, i) => {
        const x = 380 + i * 122;
        return `<rect x="${x}" y="620" width="102" height="118" rx="20" fill="#ffc95e" stroke="#e07f1f" stroke-width="5"/>`
          + `<text x="${x + 51}" y="700" font-family="sans-serif" font-size="62" font-weight="bold" fill="#4a2405" text-anchor="middle">${ch}</text>`;
      }).join('');
  } else if (motif === 'kindred') {
    // orbiting element orbs around a bright core, discovery rings
    scene = [300, 215, 135].map((r, i) =>
      `<circle cx="800" cy="420" r="${r}" fill="none" stroke="rgba(255,220,170,${0.35 - i * 0.08})" stroke-width="3" stroke-dasharray="10 14"/>`).join('')
      + `<circle cx="800" cy="420" r="86" fill="${accent}"/>`
      + `<circle cx="800" cy="420" r="86" fill="url(#g)" opacity="0.35"/>`
      + `<circle cx="772" cy="392" r="26" fill="rgba(255,255,255,0.85)"/>`
      + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const a = (i / 8) * Math.PI * 2 + variant * 0.4;
        const ring = [300, 215, 135][i % 3];
        const x = 800 + Math.cos(a) * ring;
        const y = 420 + Math.sin(a) * ring * 0.82;
        const r = 34 + (i % 3) * 12;
        return `<circle cx="${x}" cy="${y}" r="${r}" fill="hsl(${i * 45} 85% 58%)" stroke="rgba(10,6,28,0.55)" stroke-width="5"/>`
          + `<circle cx="${x - r * 0.32}" cy="${y - r * 0.32}" r="${r * 0.3}" fill="rgba(255,255,255,0.8)"/>`;
      }).join('')
      + [0, 1, 2, 3, 4, 5].map((i) =>
        `<circle cx="${180 + i * 250}" cy="${120 + ((i * 71) % 90)}" r="5" fill="#ffe9bd"/>`).join('');
  } else if (motif === 'rulebound') {
    // parchment decree, wax seal, gate bars
    scene = [0, 1, 2, 3, 4, 5, 6].map((i) =>
      `<rect x="${90 + i * 225}" y="0" width="26" height="900" fill="rgba(8,5,20,0.72)"/>`).join('')
      + `<rect x="430" y="90" width="740" height="640" rx="26" fill="#f6ead0" stroke="#8a6a34" stroke-width="8"/>`
      + [0, 1, 2, 3, 4, 5].map((i) =>
        `<rect x="510" y="${190 + i * 74}" width="${560 - (i % 3) * 130}" height="26" rx="13" fill="rgba(90,64,30,${0.55 - i * 0.05})"/>`).join('')
      + `<circle cx="800" cy="150" r="34" fill="#b91c2e"/>`
      + `<circle cx="800" cy="150" r="20" fill="none" stroke="#ffd9a0" stroke-width="5"/>`
      + `<polygon points="800,136 808,146 820,146 811,154 814,166 800,158 786,166 789,154 780,146 792,146" fill="#ffd9a0"/>`
      + `<circle cx="1030" cy="650" r="58" fill="#b91c2e" stroke="#7f1020" stroke-width="6"/>`
      + `<text x="1030" y="668" font-family="sans-serif" font-size="44" font-weight="bold" fill="#ffe9c9" text-anchor="middle">✓</text>`;
  } else {
    // serpent: checker meadow + tapered trail + orb
    scene = [0, 1, 2, 3, 4, 5, 6, 7].map((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((c) =>
      `<rect x="${c * 200}" y="${r * 113}" width="200" height="113" fill="${(r + c) % 2 ? 'rgba(10,40,26,0.55)' : 'rgba(22,70,44,0.55)'}"/>`).join('')).join('')
      + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => {
        const x = 180 + i * 128;
        const y = 640 - Math.sin(i * 0.85 + variant) * 190 - i * 22;
        const r = 58 - i * 3.6;
        return `<circle cx="${x}" cy="${y}" r="${r}" fill="hsl(${152 - i * 5} 72% ${34 + i * 2}%)" stroke="rgba(6,30,18,0.6)" stroke-width="4"/>`;
      }).join('')
      + `<circle cx="1360" cy="300" r="86" fill="#ffbe28" opacity="0.22"/>`
      + `<circle cx="1360" cy="300" r="44" fill="#ffc21f" stroke="#b45309" stroke-width="6"/>`
      + `<circle cx="1344" cy="284" r="13" fill="#fff8e6"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">`
    + `<stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>`
    + `<rect width="1600" height="900" fill="url(#g)"/>${scene}`
    + `<text x="800" y="838" font-family="sans-serif" font-size="58" font-weight="bold" `
    + `fill="rgba(255,255,255,0.94)" text-anchor="middle">${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

const wave4Landing = (id, title, subtitle, motif, colors, about, howToPlay, features) => ({
  id,
  title,
  subtitle,
  scenes: [0, 1, 2, 3].map((i) => ({ image: wave4Art(motif, colors, title, i) })),
  about: { title: `About ${title}`, desc1: about, image: wave4Art(motif, colors, title, 1) },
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

GAME_LANDING_DATA['metro-rush'] = wave4Landing(
  'metro-rush', 'Metro Rush',
  'Our flagship 3D runner on the sunset metro line.',
  'metro', ['#2b1b4d', '#8a3b2e', '#ffb02e'],
  'A full 3D endless runner built for CoGether: a living sunset city, lit towers, real trains with headlights blazing, and a runner who leaps, slides and rides train roofs. Three hearts, rising speed, and a course seeded hourly so the whole room races the identical line.',
  [['Switch Lanes', 'Arrow keys, A/D, swipe, or the on-screen pads.'],
   ['Jump & Slide', 'Leap striped barriers, slide under sign gantries, dodge the trains — or hit a ramp and ride the roof.'],
   ['Grab Coins', 'Coin lines, arcs and roof trails. Speed and the camera FOV climb the longer you survive.']],
  [['Real 3D City', 'Textured track, lit facades, soft shadows, fog and ACES tone mapping.'],
   ['Train Roofs', 'Ramps launch you onto moving rooftops for the best coin trails.'],
   ['Phone Friendly', 'Quality tiers cap pixel ratio and shadows for low-end devices.']]
);

GAME_LANDING_DATA['ember-vale'] = wave4Landing(
  'ember-vale', 'Ember Vale',
  'Five encounters. One Ashen Warden. No second tonic.',
  'vale', ['#150e2e', '#8a3b2e', '#ffb02e'],
  'An RPG-lite gauntlet through a dusk vale of imps, wraiths and golems, ending with the Ashen Warden. Strike to build ember, spend it on Emberfall, guard to halve the pain, and ration three tonics across five seeded fights.',
  [['Strike & Build', 'Every strike banks ember toward your heavy attack.'],
   ['Emberfall', 'Spend 40 ember on a devastating blow — timing it ends fights early.'],
   ['Guard & Tonics', 'Guard halves damage and gathers ember. Three tonics must last the vale.']],
  [['Seeded Gauntlet', 'The same five foes in the same order for everyone in the room.'],
   ['Painted Vale', 'Layered ridges, drifting embers and rim-lit foes, drawn in-engine.'],
   ['Boss Finale', 'The Ashen Warden hits hard — arrive with ember and tonics saved.']]
);

GAME_LANDING_DATA['harbour-stack'] = wave4Landing(
  'harbour-stack', 'Harbour Stack',
  'Fifteen crates. One crane. Steady hands.',
  'harbour', ['#1b2a52', '#c95f3d', '#f2a65a'],
  'A dusk harbour, a swinging crane and a tower of timber crates. Drop each crate flush: overhang is trimmed away, perfect drops regrow the crate a little, and the crane swings faster with every crate. Fifteen stacked wins the shift.',
  [['Watch the Swing', 'The crate sweeps side to side, faster as the tower grows.'],
   ['Drop Flush', 'Tap, click or press Space. Dashed guides mark the tower edges.'],
   ['Chase Perfects', 'A flush drop snaps in, scores a bonus and widens the next crate.']],
  [['Trimmed Overhang', 'Sloppy drops shrink your tower — precision compounds.'],
   ['Painted Harbour', 'Shimmering water, crane silhouettes and plank-textured crates.'],
   ['Fair Duels', 'The crane pattern is seeded hourly for the whole room.']]
);

GAME_LANDING_DATA['letter-lantern'] = wave4Landing(
  'letter-lantern', 'Letter Lantern',
  'Eight words glowing in the dark.',
  'lantern', ['#241145', '#0b0720', '#ffc95e'],
  'An anagram game under a string of swaying lanterns. Eight seeded words, each with a clue: tap the glowing letter tiles in order, protect your streak, and light every lantern. Three wrong tries reveal the word.',
  [['Read the Clue', 'Every lantern hides a word and a hint.'],
   ['Tap the Tiles', 'Spell it in order. Undo is free; wrong tries are not.'],
   ['Protect the Streak', 'Consecutive solves stack bonus points. Six of eight wins.']],
  [['Seeded Words', 'Everyone in the room unscrambles the identical eight words.'],
   ['Streak Scoring', 'Longer words and longer streaks score more.'],
   ['No Typing Needed', 'Big glowing tiles, made for touch.']]
);

GAME_LANDING_DATA['serpent-trail'] = wave4Landing(
  'serpent-trail', 'Serpent Trail',
  'Grow to twenty. Mind your own tail.',
  'serpent', ['#0b2e1f', '#07170f', '#5eead4'],
  'A moonlit meadow, a hungry serpent and a trail of ember orbs. Eat to grow, speed up as you lengthen, and reach length twenty to become a legend of the meadow. Every fifth orb is golden — and your own tail is not food.',
  [['Steer', 'Arrow keys, WASD, swipe, or the on-screen pad.'],
   ['Eat Orbs', 'Each orb grows you by one. Golden orbs are worth triple.'],
   ['Reach Twenty', 'Length twenty wins. Walls and your own tail end the trail.']],
  [['Seeded Trail', 'Orb spawns are seeded hourly — identical trail for the room.'],
   ['Speed Ramp', 'The longer you grow, the faster you glide.'],
   ['Painted Meadow', 'Checker grass, moonlight and a tapered gradient serpent.']]
);

GAME_LANDING_DATA['kindred-elements'] = wave4Landing(
  'kindred-elements', 'Kindred Elements',
  'Combine sparks. Discover a world.',
  'kindred', ['#1d1438', '#3b1d5e', '#ffb02e'],
  'Four primal sparks — Ember, Rain, Stone, Breeze — and fifty discoveries hiding inside them. Tap two elements to combine: Ember + Rain makes Steam, Steam + Breeze makes Cloud, and somewhere up the tree wait Rainbow, Festival and Dawn. Your collection saves between visits; three hourly Kindred goals reset for the whole room to race.',
  [['Tap Two', 'Pick any two elements you own. If they belong together, something new is born.'],
   ['Climb the Tree', 'Discoveries combine into deeper discoveries, up to tier 7. Hints cost points, pride is free.'],
   ['Race the Goals', 'Three hourly goals, same for everyone in the room. First to discover them takes the bonus.']],
  [['50 Discoveries', 'A hand-built tree with a personality — every element has a story.'],
   ['Persistent Collection', 'Your found elements wait for you between sessions.'],
   ['Together Twist', 'Shared hourly goals and live score sync in the room.']]
);

GAME_LANDING_DATA['rulebound'] = wave4Landing(
  'rulebound', 'Rulebound',
  'One phrase. Every absurd rule. No mercy.',
  'rulebound', ['#1a1230', '#3b2a5e', '#ffc95e'],
  'The Gatekeeper will let you through if your phrase obeys his rules. Each round he adds another — mention a colour, name a planet, the letter E is banned, your digits must sum to his lucky number — and every rule must hold at once, on the same phrase, against a shrinking clock. Three rejected phrases and the gate slams.',
  [['Type a Phrase', 'The checklist judges you live, rule by rule.'],
   ['Survive the Pile-Up', 'Pass a round and a new, more absurd rule joins the list. Your phrase must still satisfy them all.'],
   ['Mind the Strikes', 'Present a failing phrase and lose a strike. Three strikes, or an empty clock, ends the run.']],
  [['19 Absurd Rules', 'From "mention a colour" to "length must be prime" — always satisfiable, never reasonable.'],
   ['Hourly Gate', 'Same rule order and lucky number for everyone in the room.'],
   ['Shareable Shame', 'Copy your result and challenge a friend to out-rule you.']]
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
