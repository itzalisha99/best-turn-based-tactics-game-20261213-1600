// config.js — board geometry, palette, terrain rules and difficulty for TIDEWARDENS.
// One clear job: every number the rest of the game reads lives here, so a balance
// change is one edit and the renderer, AI and combat code never disagree.

export const W = 1280, H = 720;                 // logical canvas, screenshots are this size
export const COLS = 12, ROWS = 8, TILE = 64;    // the tactics grid: 12 x 8
export const BX = 28, BY = 118;                 // board origin (top-left pixel)
export const PANEL_X = 824;                     // right-hand command panel starts here

export const PAL = {
  ink: '#10222e', paper: '#f4ead2', gold: '#f2b544', goldDim: '#b97f26',
  sea: '#0d3b4c', seaDeep: '#082a3a', foam: '#bfe8e2', sand: '#e8d29a',
  ally: '#2fa8a0', allyDark: '#17665f', enemy: '#d9534f', enemyDark: '#8c2f35',
  move: 'rgba(64,190,255,0.34)', range: 'rgba(255,92,72,0.30)',
  heal: '#7ee08a', shield: '#8fd0ff', mark: '#ffd94d', danger: '#ff7847',
  panel: 'rgba(10,32,44,0.92)', panelLine: 'rgba(242,181,68,0.45)',
  text: '#f7efdc', dim: '#b9c9c4', faint: '#7f968f',
};

// Terrain is the plan-changer: cover bends hit chance, kelp eats movement,
// high rock extends ranged reach, shallows conduct lightning and flood at high
// tide, deep water and wreckage block movement and sight.
export const TERRAIN = {
  '.': { name: 'Wet sand',    cost: 1, cover: 0,  height: 0, pass: true,  los: true,  blurb: 'Open ground. No cover.' },
  '~': { name: 'Shallows',    cost: 1, cover: 0,  height: 0, pass: true,  los: true,  wet: true, blurb: 'Conducts lightning. Floods at high tide!' },
  '=': { name: 'Plankway',    cost: 1, cover: 0,  height: 0, pass: true,  los: true,  blurb: 'Dry planks. The tide cannot take you here.' },
  'r': { name: 'Reef',        cost: 2, cover: 25, height: 0, pass: true,  los: true,  blurb: 'Cover: attackers suffer -25 hit.' },
  'k': { name: 'Kelp bed',    cost: 2, cover: 15, height: 0, pass: true,  los: true,  wet: true, blurb: 'Cover -15 hit, slow going, conducts.' },
  '#': { name: 'High rock',   cost: 2, cover: 10, height: 1, pass: true,  los: true,  blurb: 'Height: +10 hit, +1 damage, +1 range.' },
  'B': { name: 'Beacon stone',cost: 1, cover: 10, height: 0, pass: true,  los: true,  heal: 3, blurb: 'Start your turn here to mend 3 HP.' },
  'W': { name: 'Wreckage',    cost: 99,cover: 0,  height: 0, pass: false, los: false, blurb: 'Blocks movement and sight.' },
  'D': { name: 'Deep water',  cost: 99,cover: 0,  height: 0, pass: false, los: true,  wet: true, blurb: 'Impassable. Pushed in = 6 damage.' },
};

export const DIFFICULTY = {
  story:  { label: 'STORY',  enemyHp: 0.85, enemyDmg: -1, note: 'Learn the tide. Enemies hit softer.' },
  warden: { label: 'WARDEN', enemyHp: 1.0,  enemyDmg: 0,  note: 'The intended fight.' },
  drowned:{ label: 'DROWNED',enemyHp: 1.2,  enemyDmg: 1,  note: 'For wardens who read every forecast.' },
};

// Tide level by round (index = round-1, last value repeats). Level 2 floods
// every shallows tile at the START of that round: 4 damage to anyone standing
// in it. The forecast strip always shows the next three rounds, so a flood is
// never a surprise — it is a positioning test you were warned about.
export const TIDE_NAMES = ['LOW', 'RISING', 'HIGH — FLOOD'];
export const FLOOD_DAMAGE = 4;
export const DEEP_PUSH_DAMAGE = 6;

export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
