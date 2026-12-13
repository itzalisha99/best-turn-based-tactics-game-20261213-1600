// units.js — every class in TIDEWARDENS: 5 wardens, 6 drowned kinds, 1 boss,
// and the 33 abilities they carry. Silhouette first: each class has a shape
// token the renderer draws (anchor, wave, lantern, harpoon, stormglass, claw,
// spit, brute, skitter, acolyte, bell) so a unit is known before it is read.
//
// Ability kinds the combat engine resolves generically:
//   damage  hit roll, armour, shield, flanking, crit
//   push/pull  damage + forced movement (deep water and walls punish it)
//   mark    +20 hit and +2 damage for everyone until it fades
//   heal    mend an ally        shield  absorb the next damage
//   chain   lightning that jumps between wet/adjacent enemies
//   aoe     every enemy in a diamond takes it, cover still applies
//   swap    trade places with an ally (rescue from the flood)

export const ABILITIES = {
  // --- Bram, the Anchor (tank: holds ground, moves enemies) ---
  anchorSlam: { name: 'Anchor Slam', icon: '⚓', kind: 'push', range: [1, 1], dmg: 6, hit: 90, push: 1, cd: 0,
    desc: '6 dmg and shove 1 tile. Shove them into deep water!' },
  bulwark: { name: 'Bulwark', icon: '⛨', kind: 'shield', range: [0, 2], amount: 8, cd: 2,
    desc: 'Give an ally an 8-point shield.' },
  tidebreaker: { name: 'Tidebreaker', icon: '🌊', kind: 'aoe', range: [0, 0], radius: 1, dmg: 4, hit: 85, push: 1, cd: 3,
    desc: 'Wave: 4 dmg to all adjacent enemies, shoved back.' },

  // --- Sella, the Tidecaller (healer: pulls friends out, drags foes in) ---
  undertow: { name: 'Undertow', icon: '◎', kind: 'pull', range: [1, 3], dmg: 3, hit: 90, pull: 2, cd: 0,
    desc: '3 dmg and drag the target 2 tiles toward Sella.' },
  mendingTide: { name: 'Mending Tide', icon: '✚', kind: 'heal', range: [0, 3], amount: 8, cd: 2,
    desc: 'Heal an ally for 8.' },
  secondBreath: { name: 'Second Breath', icon: '○', kind: 'healAll', range: [0, 0], amount: 4, cd: 4,
    desc: 'Every warden mends 4. Once in a while, enough.' },

  // --- Pip, the Lantern (scout: marks targets, punishes the marked) ---
  flareMark: { name: 'Flare Mark', icon: '✦', kind: 'mark', range: [1, 4], dmg: 2, hit: 100, cd: 0,
    desc: '2 dmg and MARK: +20 hit, +2 dmg from everyone.' },
  lanternShot: { name: 'Lantern Shot', icon: '✦', kind: 'damage', range: [2, 4], dmg: 5, hit: 85, cd: 0,
    desc: '5 dmg at range. Marked targets take +3 more.' },
  blindingFlash: { name: 'Blinding Flash', icon: '☀', kind: 'blind', range: [1, 3], radius: 1, cd: 3,
    desc: 'Enemies in the flash lose their next attack accuracy (-40 hit).' },

  // --- Odo, the Harpooner (ranged: pierces lines, spears the back row) ---
  harpoon: { name: 'Harpoon', icon: '🔱', kind: 'damage', range: [2, 5], dmg: 7, hit: 80, cd: 0,
    desc: '7 dmg, long reach. Height adds +1 range.' },
  piercingLine: { name: 'Piercing Line', icon: '➶', kind: 'line', range: [1, 4], dmg: 5, hit: 85, cd: 2,
    desc: '5 dmg to every enemy in a straight line.' },
  reelIn: { name: 'Reel In', icon: '🎣', kind: 'pull', range: [2, 4], dmg: 4, hit: 85, pull: 3, cd: 3,
    desc: 'Spear and reel: 4 dmg, drag 3 tiles. Into the deep?' },

  // --- Wren, the Stormglass (mage: lightning loves wet feet) ---
  stormBolt: { name: 'Storm Bolt', icon: '⚡', kind: 'damage', range: [1, 3], dmg: 6, hit: 90, wetBonus: 3, cd: 0,
    desc: '6 dmg. +3 if the target stands in water or kelp.' },
  chainSquall: { name: 'Chain Squall', icon: '⚡', kind: 'chain', range: [1, 3], dmg: 5, hit: 90, jumps: 3, cd: 3,
    desc: 'Lightning jumps to 3 enemies, further through water.' },
  glassSwap: { name: 'Glass Swap', icon: '⇄', kind: 'swap', range: [1, 4], cd: 2,
    desc: 'Trade places with an ally. Rescue, or deliver Bram.' },

  // --- The drowned ---
  claw: { name: 'Drowned Claw', icon: '🖐', kind: 'damage', range: [1, 1], dmg: 5, hit: 85, cd: 0, desc: '5 dmg.' },
  spit: { name: 'Brine Spit', icon: '💧', kind: 'damage', range: [2, 3], dmg: 4, hit: 80, cd: 0, desc: '4 dmg at range.' },
  brineBurst: { name: 'Brine Burst', icon: '🫗', kind: 'aoe', range: [1, 3], radius: 1, dmg: 3, hit: 80, cd: 3, desc: '3 dmg in a splash.' },
  maul: { name: 'Maul', icon: '🦀', kind: 'push', range: [1, 1], dmg: 8, hit: 80, push: 1, cd: 0, desc: '8 dmg and shove.' },
  rush: { name: 'Rush', icon: '💨', kind: 'damage', range: [1, 1], dmg: 4, hit: 90, cd: 0, desc: '4 dmg, very fast feet.' },
  sting: { name: 'Sting', icon: '🦂', kind: 'damage', range: [1, 2], dmg: 3, hit: 90, cd: 2, desc: '3 dmg and mark the warden.' },
  darkMend: { name: 'Dark Mend', icon: '🕯', kind: 'heal', range: [0, 3], amount: 6, cd: 1, desc: 'Heal a drowned ally for 6.' },
  graveChill: { name: 'Grave Chill', icon: '❄', kind: 'damage', range: [1, 3], dmg: 4, hit: 85, cd: 0, desc: '4 dmg.' },
  toll: { name: 'The Toll', icon: '🔔', kind: 'aoe', range: [1, 4], radius: 1, dmg: 6, hit: 85, cd: 2, desc: 'The bell tolls: 6 dmg in a ring.' },
  bellSlam: { name: 'Bell Slam', icon: '🔨', kind: 'push', range: [1, 1], dmg: 9, hit: 85, push: 2, cd: 0, desc: '9 dmg, shoved 2 tiles.' },
  callDrowned: { name: 'Call the Drowned', icon: '🌫', kind: 'summon', range: [0, 0], cd: 4, desc: 'Two husks crawl from the shallows.' },
};

export const CLASSES = {
  bram:  { side: 'ally', name: 'Bram',  title: 'the Anchor',     shape: 'anchor',    hp: 30, move: 3, speed: 4, armour: 2,
           abilities: ['anchorSlam', 'bulwark', 'tidebreaker'], color: '#e0a458',
           blurb: 'Holds the line. Shoves the drowned back into the sea.' },
  sella: { side: 'ally', name: 'Sella', title: 'the Tidecaller', shape: 'wave',      hp: 20, move: 4, speed: 7, armour: 0,
           abilities: ['undertow', 'mendingTide', 'secondBreath'], color: '#4fc3c7',
           blurb: 'Drags enemies in, pulls friends back from the edge.' },
  pip:   { side: 'ally', name: 'Pip',   title: 'the Lantern',    shape: 'lantern',   hp: 18, move: 5, speed: 10, armour: 0,
           abilities: ['flareMark', 'lanternShot', 'blindingFlash'], color: '#ffd94d',
           blurb: 'Fastest feet, brightest light. Marks die first.' },
  odo:   { side: 'ally', name: 'Odo',   title: 'the Harpooner',  shape: 'harpoon',   hp: 22, move: 4, speed: 6, armour: 1,
           abilities: ['harpoon', 'piercingLine', 'reelIn'], color: '#a8c686',
           blurb: 'One long spear, one straight line, no wasted throws.' },
  wren:  { side: 'ally', name: 'Wren',  title: 'the Stormglass', shape: 'storm',     hp: 17, move: 4, speed: 8, armour: 0,
           abilities: ['stormBolt', 'chainSquall', 'glassSwap'], color: '#b49ae0',
           blurb: 'Lightning remembers every wet footprint.' },

  husk:    { side: 'enemy', name: 'Husk',    title: 'drowned deckhand', shape: 'claw',    hp: 14, move: 3, speed: 5, armour: 0,
             abilities: ['claw'], color: '#7fa6a3', blurb: 'It still rows. It does not know why.' },
  spitter: { side: 'enemy', name: 'Spitter', title: 'brine throat',     shape: 'spit',    hp: 11, move: 3, speed: 6, armour: 0,
             abilities: ['spit', 'brineBurst'], color: '#6fae7e', blurb: 'Keeps its distance. Splashes groups.' },
  brute:   { side: 'enemy', name: 'Brute',   title: 'reef breaker',     shape: 'brute',   hp: 30, move: 2, speed: 3, armour: 2,
             abilities: ['maul'], color: '#c46a5a', blurb: 'Slow, armoured, shoves wardens into deep water.' },
  skitter: { side: 'enemy', name: 'Skitter', title: 'kelp runner',      shape: 'skitter', hp: 10, move: 6, speed: 11, armour: 0,
             abilities: ['rush', 'sting'], color: '#d8b25c', blurb: 'First to move, first to mark your healer.' },
  acolyte: { side: 'enemy', name: 'Acolyte', title: 'bell listener',    shape: 'acolyte', hp: 13, move: 3, speed: 7, armour: 0,
             abilities: ['graveChill', 'darkMend'], color: '#8d7fb8', blurb: 'Mends the drowned. Kill it before the brute.' },
  bell:    { side: 'enemy', name: 'THE DROWNED BELL', title: 'what the tide rang', shape: 'bell', hp: 58, move: 2, speed: 5, armour: 2, boss: true,
             abilities: ['bellSlam', 'toll', 'callDrowned'], color: '#e8c877', blurb: 'It tolls for the lighthouse. Answer it.' },
};
