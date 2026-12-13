// state.js — building a battle: units from the map table, initiative order,
// tide schedule, relic effects. Pure data in, pure data out; main.js owns time.

import { DIFFICULTY, TERRAIN } from './config.js';
import { CLASSES } from './units.js';
import { MAPS } from './maps.js';
import { makeRng } from './rng.js';

let nextId = 1;
export function makeUnit(clsId, x, y, difficulty, relics) {
  const c = CLASSES[clsId];
  const diff = DIFFICULTY[difficulty];
  let hp = c.hp;
  if (c.side === 'enemy') hp = Math.round(hp * diff.enemyHp);
  if (c.side === 'ally' && relics.includes('beaconHeart')) hp += 6;
  return {
    id: nextId++, cls: clsId, side: c.side, name: c.name, title: c.title,
    shape: c.shape, color: c.color, boss: !!c.boss,
    x, y, px: x, py: y, hp, maxHp: hp,
    move: c.move + (c.side === 'ally' && relics.includes('swiftRig') ? 1 : 0),
    speed: c.speed,
    armour: c.armour + (c.side === 'ally' && relics.includes('saltWard') ? 1 : 0),
    abilities: c.abilities.slice(), cds: {},
    shield: 0, marked: 0, blinded: 0, moved: false, acted: false, alive: true,
    flash: 0, intent: null,
  };
}

export function newCampaign(difficulty, seed) {
  return {
    difficulty, seed, rng: makeRng(seed),
    mapIdx: 0, relics: [], kills: 0, roundsTotal: 0, wardensLost: 0,
    phase: 'title', // title | play | relic | victory | defeat
    battle: null, relicChoices: [], message: '',
  };
}

export function startBattle(campaign, mapIdx) {
  const map = MAPS[mapIdx];
  const units = [];
  for (const [cls, x, y] of map.allies) units.push(makeUnit(cls, x, y, campaign.difficulty, campaign.relics));
  for (const [cls, x, y] of map.enemies) units.push(makeUnit(cls, x, y, campaign.difficulty, campaign.relics));
  const props = map.props.map((p, i) => ({
    id: 900 + i, kind: p.kind, name: p.name, x: p.x, y: p.y, hp: p.hp, maxHp: p.hp, alive: true,
    side: 'prop', shape: 'tidebell', color: '#e8c877', armour: 1, shield: 0, marked: 0,
  }));
  const battle = {
    map, mapIdx, units, props, round: 1, order: [], activeIdx: 0,
    log: [`${map.name} — ${map.objective}.`, map.intro],
    floaters: [], beams: [], selectedAbility: null, hover: null,
    anim: null, aiTimer: 0, over: false, banner: map.name, bannerT: 150,
  };
  rollInitiative(battle);
  campaign.battle = battle;
  campaign.phase = 'play';
  return battle;
}

// Initiative: speed decides, ties break by roster order so it is stable and the
// turn-order bar never lies. Fast skitters and Pip act before brutes and Bram.
export function rollInitiative(battle) {
  battle.order = battle.units.filter(u => u.alive)
    .slice().sort((a, b) => b.speed - a.speed || a.id - b.id);
  battle.activeIdx = 0;
  for (const u of battle.units) { u.moved = false; u.acted = false; }
}

export const activeUnit = (b) => b.order[b.activeIdx] || null;
export const terrainAt = (b, x, y) => TERRAIN[b.map.rows[y][x]];
export const tileChar = (b, x, y) => b.map.rows[y][x];
export const unitAt = (b, x, y) => b.units.find(u => u.alive && u.x === x && u.y === y) || null;
export const propAt = (b, x, y) => b.props.find(p => p.alive && p.x === x && p.y === y) || null;
export const tideLevel = (b, round = b.round) =>
  b.map.tide[Math.min(round - 1, b.map.tide.length - 1)];

export function logLine(battle, text) {
  battle.log.push(text);
  if (battle.log.length > 40) battle.log.splice(0, battle.log.length - 40);
}
