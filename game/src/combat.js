// combat.js — the honest dice of TIDEWARDENS. previewAttack() returns the
// full breakdown the panel shows BEFORE you commit (base, cover, height,
// mark, flank, blind), and resolveAttack() rolls exactly those numbers and
// explains every miss in the log: "MISS — reef cover". No hidden math.

import { DEEP_PUSH_DAMAGE, DIFFICULTY, clamp, inBoard } from './config.js';
import { ABILITIES } from './units.js';
import { logLine, propAt, terrainAt, unitAt } from './state.js';
import { isFlanking } from './path.js';

export function previewAttack(campaign, battle, attacker, abilityId, target) {
  const ab = ABILITIES[abilityId];
  const parts = [];
  let hit = ab.hit ?? 100;
  parts.push([`base ${ab.hit ?? 100}`, 0]);
  const tTerr = terrainAt(battle, target.x, target.y);
  const aTerr = terrainAt(battle, attacker.x, attacker.y);
  if (tTerr.cover) { hit -= tTerr.cover; parts.push([`${tTerr.name} cover -${tTerr.cover}`, -tTerr.cover]); }
  if (aTerr.height > tTerr.height) { hit += 10; parts.push(['high ground +10', 10]); }
  if (target.marked > 0) { hit += 20; parts.push(['marked +20', 20]); }
  const flank = isFlanking(battle, attacker, target);
  if (flank) { hit += 15; parts.push(['flanking +15', 15]); }
  if (attacker.blinded > 0) { hit -= 40; parts.push(['blinded -40', -40]); }
  hit = clamp(hit, 5, 100);

  let dmg = ab.dmg || 0;
  const dmgParts = [];
  if (aTerr.height > tTerr.height && dmg) { dmg += 1; dmgParts.push('height +1'); }
  if (target.marked > 0 && dmg) {
    const m = 2 + (campaign.relics.includes('lanternOil') ? 2 : 0);
    dmg += m; dmgParts.push(`mark +${m}`);
  }
  if (flank && dmg) { dmg += 2; dmgParts.push('flank +2'); }
  if (ab.wetBonus && tTerr.wet) { dmg += ab.wetBonus; dmgParts.push(`wet feet +${ab.wetBonus}`); }
  if (abilityId === 'lanternShot' && target.marked > 0) { dmg += 3; dmgParts.push('lantern +3'); }
  if ((ab.kind === 'push' || ab.kind === 'pull') && attacker.side === 'ally' && campaign.relics.includes('ironTide')) {
    dmg += 3; dmgParts.push('Iron Tide +3');
  }
  if ((abilityId === 'stormBolt' || abilityId === 'chainSquall') && campaign.relics.includes('stormJar')) {
    dmg += 3; dmgParts.push('Storm Jar +3');
  }
  if (attacker.side === 'enemy') dmg += DIFFICULTY[campaign.difficulty].enemyDmg;
  const afterArmour = Math.max(1, dmg - (target.armour || 0));
  return {
    ability: ab, hit, parts, dmg, dmgParts, afterArmour,
    critChance: 10, flank,
    kills: afterArmour >= target.hp + (target.shield || 0),
    expected: Math.round(afterArmour * hit) / 100,
  };
}

export function addFloater(battle, x, y, text, color, big = false) {
  battle.floaters.push({ x, y, text, color, t: 0, big });
}

export function dealDamage(campaign, battle, source, target, amount, why) {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed; left -= absorbed;
    if (absorbed) addFloater(battle, target.x, target.y, `⛨-${absorbed}`, '#8fd0ff');
  }
  target.hp -= left;
  target.flash = 10;
  addFloater(battle, target.x, target.y, `-${left}`, target.side === 'ally' ? '#ff9a7a' : '#ffd94d', left >= 8);
  logLine(battle, `${source ? source.name : 'The tide'} hits ${target.name} for ${left}${why ? ' (' + why + ')' : ''}.`);
  if (target.hp <= 0 && target.alive) {
    target.alive = false; target.hp = 0;
    addFloater(battle, target.x, target.y, 'DOWN', '#ffffff', true);
    logLine(battle, `${target.name} is down.`);
    if (target.side === 'enemy') campaign.kills++;
    if (target.side === 'ally') campaign.wardensLost++;
  }
  return left;
}

// Forced movement: step tile by tile; deep water swallows (big damage, unit
// stops on the edge), walls and bodies stop the shove with a thud (+2).
export function shove(campaign, battle, source, target, dx, dy, steps) {
  for (let i = 0; i < steps; i++) {
    const nx = target.x + dx, ny = target.y + dy;
    if (!inBoard(nx, ny)) { dealDamage(campaign, battle, source, target, 2, 'slammed into the edge'); return; }
    const ch = battle.map.rows[ny][nx];
    if (ch === 'D') {
      addFloater(battle, nx, ny, '🌊 DEEP!', '#7ad0ff', true);
      dealDamage(campaign, battle, source, target, DEEP_PUSH_DAMAGE, 'shoved into deep water');
      return;
    }
    if (!terrainAt(battle, nx, ny).pass || unitAt(battle, nx, ny) || propAt(battle, nx, ny)) {
      dealDamage(campaign, battle, source, target, 2, 'slammed into wreckage');
      return;
    }
    target.x = nx; target.y = ny;
  }
}

function missReason(preview) {
  const worst = preview.parts.filter(p => p[1] < 0).sort((a, b) => a[1] - b[1])[0];
  return worst ? worst[0].replace(/ -\d+$/, '') : 'plain bad luck';
}

// One attack roll. Returns true on a hit. The log always says why.
export function rollAttack(campaign, battle, attacker, abilityId, target) {
  const p = previewAttack(campaign, battle, attacker, abilityId, target);
  const roll = campaign.rng.range(1, 100);
  if (roll > p.hit) {
    addFloater(battle, target.x, target.y, 'MISS', '#cfd8d2');
    logLine(battle, `${attacker.name}'s ${p.ability.name} misses ${target.name} (${roll} vs ${p.hit}%) — ${missReason(p)}.`);
    return false;
  }
  let dmg = p.afterArmour;
  let why = p.dmgParts.join(', ');
  if (campaign.rng.chance(p.critChance)) {
    dmg = Math.ceil(dmg * 1.5);
    addFloater(battle, target.x, target.y, 'CRIT!', '#ffd94d', true);
    why = (why ? why + ', ' : '') + 'critical';
  }
  dealDamage(campaign, battle, attacker, target, dmg, why);
  return true;
}
