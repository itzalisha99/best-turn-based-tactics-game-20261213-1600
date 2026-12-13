// ai.js — how the drowned think. Each enemy scores every (move, ability,
// target) it can reach by expected damage, kills, healing value, cover,
// height, flood danger and focus on marked or wounded wardens — then takes
// the best. The same scorer writes the intent forecast shown to the player,
// so the arrow over an enemy's head is the plan it will actually follow.

import { dist, key } from './config.js';
import { ABILITIES } from './units.js';
import { previewAttack } from './combat.js';
import { abilityTiles, hasSight, inAbilityRange, moveRange } from './path.js';
import { terrainAt, tideLevel } from './state.js';

function tileValue(battle, unit, x, y) {
  const t = terrainAt(battle, x, y);
  let v = t.cover * 0.12 + t.height * 3;
  // Standing in shallows on the round before a flood is how husks drown twice.
  if (battle.map.rows[y][x] === '~' && tideLevel(battle, battle.round + 1) === 2) v -= 9;
  if (battle.map.rows[y][x] === '~' && tideLevel(battle) === 2) v -= 4;
  // Keep ranged units at range, melee units close.
  const wardens = battle.units.filter(u => u.alive && u.side === 'ally');
  const nearest = Math.min(...wardens.map(w => Math.abs(w.x - x) + Math.abs(w.y - y)));
  const ranged = unit.abilities.some(id => ABILITIES[id].range[1] >= 3);
  v += ranged ? -Math.abs(nearest - 3) * 1.2 : -nearest * 0.8;
  return v;
}

export function planEnemyTurn(campaign, battle, unit) {
  const range = moveRange(battle, unit, campaign.relics);
  const spots = [{ x: unit.x, y: unit.y }, ...[...range.tiles.keys()].map(k => {
    const [x, y] = k.split(',').map(Number); return { x, y };
  })];
  const wardens = battle.units.filter(u => u.alive && u.side === 'ally');
  const friends = battle.units.filter(u => u.alive && u.side === 'enemy');
  let best = null;

  for (const spot of spots) {
    const ghost = { ...unit, x: spot.x, y: spot.y };
    let base = tileValue(battle, unit, spot.x, spot.y);
    if (spot.x === unit.x && spot.y === unit.y) base += 0.5; // prefer acting over wandering
    for (const abilityId of unit.abilities) {
      if ((unit.cds[abilityId] || 0) > 0) continue;
      const ab = ABILITIES[abilityId];
      if (ab.kind === 'summon') {
        const score = base + (friends.length <= 5 ? 14 : 2);
        if (!best || score > best.score) best = { score, spot, abilityId, target: null };
        continue;
      }
      const targets = ab.kind === 'heal' ? friends : wardens;
      for (const target of targets) {
        if (!inAbilityRange(battle, ghost, ab, target)) continue;
        if (ab.range[1] >= 2 && !hasSight(battle, ghost, target)) continue;
        let score = base;
        if (ab.kind === 'heal') {
          const missing = target.maxHp - target.hp;
          if (missing < 3) continue;
          score += Math.min(ab.amount, missing) * 1.6 + (target.boss ? 8 : 0);
        } else {
          const p = previewAttack(campaign, battle, ghost, abilityId, target);
          score += p.expected * 2.2;
          if (p.kills) score += 16;
          if (target.marked > 0) score += 3;              // focus the marked
          score += (1 - target.hp / target.maxHp) * 5;    // finish the wounded
          if (ab.kind === 'aoe') {                        // splash value
            const caught = wardens.filter(w => dist(w, target) <= (ab.radius || 1)).length;
            score += (caught - 1) * 7;
          }
          if (ab.kind === 'push') {                       // shove toward deep water
            const dx = Math.sign(target.x - spot.x), dy = Math.sign(target.y - spot.y);
            const bx = target.x + dx, by = target.y + dy;
            if (battle.map.rows[by] && battle.map.rows[by][bx] === 'D') score += 12;
          }
        }
        score += campaign.rng.next() * 0.6;               // seeded tie-break
        if (!best || score > best.score) best = { score, spot, abilityId, target };
      }
    }
    // No attack from here: still consider moving closer / to cover.
    if (!best || base > best.score) {
      // only keep a pure move if nothing better exists yet
      if (!best || !best.abilityId) best = { score: base, spot, abilityId: null, target: null };
    }
  }
  return best;
}

// The intent forecast: what this enemy will do on its turn, in words and an
// arrow. Recomputed after every player action so it never goes stale.
export function refreshIntents(campaign, battle) {
  for (const u of battle.units) {
    if (!u.alive || u.side !== 'enemy') { u.intent = null; continue; }
    // Cheap forecast: nearest warden it could hurt, named ability.
    const wardens = battle.units.filter(w => w.alive && w.side === 'ally');
    if (!wardens.length) { u.intent = null; continue; }
    const target = wardens.slice().sort((a, b) =>
      (dist(u, a) - (a.marked > 0 ? 2 : 0)) - (dist(u, b) - (b.marked > 0 ? 2 : 0)))[0];
    const ready = u.abilities.filter(id => (u.cds[id] || 0) === 0);
    const abilityId = ready.sort((a, b) => (ABILITIES[b].dmg || 0) - (ABILITIES[a].dmg || 0))[0] || u.abilities[0];
    u.intent = { targetId: target.id, abilityId, text: `${ABILITIES[abilityId].name} → ${target.name}` };
  }
}

export { abilityTiles, key };
