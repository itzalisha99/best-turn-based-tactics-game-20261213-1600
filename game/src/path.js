// path.js — movement ranges, paths, sight lines and ability reach for
// TIDEWARDENS. Dijkstra over terrain costs (kelp and reef are slow, dry boots
// make kelp cheap), Bresenham sight (wreckage blocks), Manhattan ability range
// with a height bonus for ranged attacks from high rock.

import { COLS, ROWS, TERRAIN, inBoard, key } from './config.js';
import { propAt, terrainAt, unitAt } from './state.js';

export function moveRange(battle, unit, relics) {
  const dryBoots = unit.side === 'ally' && relics.includes('dryBoots');
  const cost = new Map([[key(unit.x, unit.y), 0]]);
  const from = new Map();
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = queue.shift();
    if (c > (cost.get(key(x, y)) ?? 99)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBoard(nx, ny)) continue;
      const ch = battle.map.rows[ny][nx];
      const t = TERRAIN[ch];
      if (!t.pass) continue;
      if (unitAt(battle, nx, ny) || propAt(battle, nx, ny)) continue;
      let step = t.cost;
      if (dryBoots && ch === 'k') step = 1;
      const nc = c + step;
      if (nc > unit.move) continue;
      if (nc < (cost.get(key(nx, ny)) ?? 99)) {
        cost.set(key(nx, ny), nc);
        from.set(key(nx, ny), key(x, y));
        queue.push([nc, nx, ny]);
      }
    }
  }
  cost.delete(key(unit.x, unit.y));
  return { tiles: cost, from };
}

export function pathTo(range, unit, x, y) {
  const path = [];
  let cur = key(x, y);
  while (cur && cur !== key(unit.x, unit.y)) {
    const [cx, cy] = cur.split(',').map(Number);
    path.unshift({ x: cx, y: cy });
    cur = range.from.get(cur);
  }
  return path;
}

export function hasSight(battle, a, b) {
  let x0 = a.x, y0 = a.y;
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
  let err = dx - dy;
  while (!(x0 === b.x && y0 === b.y)) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
    if (x0 === b.x && y0 === b.y) break;
    if (!TERRAIN[battle.map.rows[y0][x0]].los) return false;
  }
  return true;
}

// Tiles an ability can reach from where the unit stands. Ranged abilities
// (max range 2+) gain +1 reach from high rock — height is a plan, not a bonus.
export function abilityTiles(battle, unit, ability) {
  const [lo, hi0] = ability.range;
  const hi = hi0 + (hi0 >= 2 && terrainAt(battle, unit.x, unit.y).height > 0 ? 1 : 0);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= lo && d <= hi) tiles.push({ x, y, d });
  }
  return tiles;
}

export function inAbilityRange(battle, unit, ability, target) {
  const [lo, hi0] = ability.range;
  const hi = hi0 + (hi0 >= 2 && terrainAt(battle, unit.x, unit.y).height > 0 ? 1 : 0);
  const d = Math.abs(target.x - unit.x) + Math.abs(target.y - unit.y);
  return d >= lo && d <= hi;
}

// Flanking: an ally of the attacker stands on the opposite side of the target.
// Positioning that matters, paid in hit chance and damage.
export function isFlanking(battle, attacker, target) {
  const dx = Math.sign(target.x - attacker.x), dy = Math.sign(target.y - attacker.y);
  if (Math.abs(target.x - attacker.x) + Math.abs(target.y - attacker.y) !== 1) return false;
  const other = unitAt(battle, target.x + dx, target.y + dy);
  return !!other && other.side === attacker.side && other.id !== attacker.id;
}
