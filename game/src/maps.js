// maps.js — the 3-map campaign of TIDEWARDENS, the 8 relics between maps, and
// each map's tide schedule. Terrain letters are config.js TERRAIN keys; every
// map is 12 x 8 and ends: rout, silence the bells, or kill the Bell itself.

export const MAPS = [
  {
    name: 'I · THE SHALLOWS', objective: 'Defeat every drowned thing',
    intro: 'The tide left them standing. Put them back.',
    tide: [0, 1, 1, 2, 1, 0, 1, 2, 1, 1, 2, 1],
    rows: [
      '....~~..r...',
      '.##.~~.k..W.',
      '.##..~~...r.',
      'B....kk..~~.',
      '....r....~~.',
      '.W....##.k..',
      '...~~.##....',
      '....~~...r..',
    ],
    allies: [['bram', 1, 3], ['sella', 1, 4], ['pip', 0, 2], ['odo', 1, 5], ['wren', 0, 4]],
    enemies: [['husk', 9, 2], ['husk', 10, 5], ['spitter', 11, 3], ['skitter', 10, 1], ['husk', 8, 6], ['acolyte', 11, 6]],
    props: [],
  },
  {
    name: 'II · WRECK OF THE AMBERLINE', objective: 'Silence 3 tide-bells (or rout them)',
    intro: 'Three bells ring under the wreck. Break the ringing.',
    tide: [1, 1, 2, 1, 0, 1, 2, 2, 1, 1, 2, 1],
    rows: [
      '..~~.W....#.',
      '.r~~.WW.k##.',
      '....W...k...',
      'B..==~~..r..',
      '...==~~.W...',
      '.k....W.WW..',
      '..##..~~..r.',
      '..##.D~~....',
    ],
    allies: [['bram', 1, 3], ['sella', 1, 4], ['pip', 0, 2], ['odo', 1, 5], ['wren', 0, 5]],
    enemies: [['brute', 8, 3], ['husk', 9, 1], ['spitter', 11, 2], ['skitter', 10, 6],
              ['acolyte', 10, 4], ['husk', 7, 6], ['spitter', 11, 5]],
    props: [
      { kind: 'tidebell', name: 'Tide-Bell', x: 10, y: 0, hp: 12 },
      { kind: 'tidebell', name: 'Tide-Bell', x: 6, y: 3, hp: 12 },
      { kind: 'tidebell', name: 'Tide-Bell', x: 11, y: 7, hp: 12 },
    ],
  },
  {
    name: 'III · THE BELL BELOW', objective: 'Destroy THE DROWNED BELL',
    intro: 'It has been tolling under the lighthouse for a hundred years.',
    tide: [0, 1, 2, 1, 1, 2, 0, 1, 2, 1, 2, 2],
    rows: [
      '.##..DD..##.',
      '.#...DD...#.',
      '...r.DD.r...',
      'B..~~==~~...',
      '...~~==~~.k.',
      '.k...DD...k.',
      '..r..DD..r..',
      '....DDD.....',
    ],
    allies: [['bram', 1, 3], ['sella', 1, 4], ['pip', 0, 2], ['odo', 2, 5], ['wren', 0, 4]],
    enemies: [['bell', 9, 3], ['brute', 8, 5], ['acolyte', 11, 2], ['spitter', 11, 5],
              ['skitter', 7, 1], ['husk', 8, 2], ['husk', 10, 6]],
    props: [],
  },
];

// Relics: after each map, choose 1 of 3. They stack and they change the plan,
// not just the numbers — a push build, a lightning build, a flood build.
export const RELICS = [
  { id: 'ironTide',   icon: '⚓', name: 'Iron Tide',    desc: 'Pushes and pulls deal +3 damage. Deep water fears you.' },
  { id: 'stormJar',   icon: '🫙', name: 'Storm Jar',    desc: 'Lightning deals +3 and Chain Squall jumps +1 enemy.' },
  { id: 'dryBoots',   icon: '🥾', name: 'Dry Boots',    desc: 'Wardens take no flood damage and kelp costs 1 to cross.' },
  { id: 'lanternOil', icon: '🏮', name: 'Lantern Oil',  desc: 'Marks last the whole battle and add +2 more damage.' },
  { id: 'beaconHeart',icon: '💛', name: 'Beacon Heart', desc: 'All wardens +6 max HP and heal 6 now.' },
  { id: 'swiftRig',   icon: '⛵', name: 'Swift Rigging',desc: 'All wardens +1 movement.' },
  { id: 'saltWard',   icon: '🧂', name: 'Salt Ward',    desc: 'All wardens +1 armour.' },
  { id: 'secondWind', icon: '🌬', name: 'Second Wind',  desc: 'Cooldowns are 1 round shorter (minimum 1).' },
];
