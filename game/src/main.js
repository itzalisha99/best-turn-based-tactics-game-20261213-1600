// main.js — the conductor of TIDEWARDENS: campaign flow (title → 3 maps →
// relics → victory), initiative turns, player input (mouse + keyboard), enemy
// AI pacing, ability resolution for all 12 kinds, flood rounds, undo-move,
// and the deterministic screenshot scenes (?shot=cover|play|relic|victory).

import { BX, BY, COLS, FLOOD_DAMAGE, ROWS, TILE, dist, inBoard, key } from './config.js';
import { ABILITIES } from './units.js';
import { MAPS, RELICS } from './maps.js';
import { activeUnit, logLine, makeUnit, newCampaign, propAt, rollInitiative, startBattle, terrainAt, tideLevel, unitAt } from './state.js';
import { abilityTiles, hasSight, inAbilityRange, moveRange, pathTo } from './path.js';
import { addFloater, dealDamage, previewAttack, rollAttack, shove } from './combat.js';
import { planEnemyTurn, refreshIntents } from './ai.js';
import { abilityRect, againRect, difficultyRect, draw, endTurnRect, relicRect, undoRect } from './render.js';
import { isMuted, sfx, toggleMute, wakeAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 20261213);
let campaignCount = 0;
let campaign = newCampaign('warden', seed);
let frame = 0;
let hover = null, hoverTile = { x: 5, y: 3 }, inspected = null;
let undoState = null, aiStage = 0, aiTimer = 0, aiPlan = null;

const battle = () => campaign.battle;
const active = () => battle() && activeUnit(battle());

function beginCampaign(difficulty) {
  campaignCount++;
  campaign = newCampaign(difficulty, seed + campaignCount * 7919);
  startBattle(campaign, 0);
  afterBattleStart();
}
function afterBattleStart() {
  undoState = null; inspected = null; aiStage = 0; aiTimer = 50;
  refreshIntents(campaign, battle());
  sfx.bell();
}

// ---------- turn flow ----------
function startActivation(unit) {
  const b = battle();
  b.selectedAbility = null;
  undoState = null;
  if (terrainAt(b, unit.x, unit.y).heal && unit.hp < unit.maxHp) {
    unit.hp = Math.min(unit.maxHp, unit.hp + terrainAt(b, unit.x, unit.y).heal);
    addFloater(b, unit.x, unit.y, '+3 beacon', '#7ee08a');
    logLine(b, `${unit.name} mends at the beacon stone.`);
  }
  if (unit.side === 'enemy') { aiStage = 0; aiTimer = 42; }
  else sfx.turn();
}

function endActivation() {
  const b = battle();
  const unit = active();
  if (!unit) return;
  unit.acted = true;
  b.selectedAbility = null;
  undoState = null;
  if (checkBattleEnd()) return;
  do { b.activeIdx++; } while (b.activeIdx < b.order.length && !b.order[b.activeIdx].alive);
  if (b.activeIdx >= b.order.length) { newRound(); return; }
  refreshIntents(campaign, b);
  startActivation(active());
}

function newRound() {
  const b = battle();
  b.round++;
  campaign.roundsTotal++;
  for (const u of b.units) {
    for (const id of Object.keys(u.cds)) if (u.cds[id] > 0) u.cds[id]--;
    if (u.marked > 0 && u.marked < 90) u.marked--;
    if (u.blinded > 0) u.blinded--;
  }
  rollInitiative(b);
  logLine(b, `— Round ${b.round}. Tide: ${['LOW', 'RISING', 'HIGH'][tideLevel(b)]}.`);
  if (tideLevel(b) === 2) {
    let hurt = 0;
    for (const u of b.units) {
      if (!u.alive || b.map.rows[u.y][u.x] !== '~') continue;
      if (u.side === 'ally' && campaign.relics.includes('dryBoots')) continue;
      dealDamage(campaign, b, null, u, FLOOD_DAMAGE, 'caught by the flood');
      hurt++;
    }
    if (hurt) { sfx.flood(); b.banner = '🌊 HIGH TIDE'; b.bannerT = 80; }
    if (checkBattleEnd()) return;
  }
  refreshIntents(campaign, b);
  startActivation(active());
}

function checkBattleEnd() {
  const b = battle();
  if (!b || b.over) return false;
  const allies = b.units.filter(u => u.alive && u.side === 'ally').length;
  const enemies = b.units.filter(u => u.alive && u.side === 'enemy').length;
  const boss = b.units.find(u => u.boss);
  const bells = b.props.filter(p => p.alive).length;
  let won = false;
  if (b.mapIdx === 0) won = enemies === 0;
  if (b.mapIdx === 1) won = bells === 0 || enemies === 0;
  if (b.mapIdx === 2) won = boss && !boss.alive;
  if (allies === 0) {
    b.over = true; campaign.phase = 'defeat'; sfx.lose();
    return true;
  }
  if (won) {
    b.over = true;
    if (b.mapIdx >= MAPS.length - 1) { campaign.phase = 'victory'; sfx.win(); }
    else {
      const pool = RELICS.filter(r => !campaign.relics.includes(r.id)).map(r => r.id);
      campaign.relicChoices = campaign.rng.shuffle(pool).slice(0, 3);
      campaign.phase = 'relic'; sfx.win();
    }
    return true;
  }
  return false;
}

function chooseRelic(i) {
  const id = campaign.relicChoices[i];
  if (!id) return;
  campaign.relics.push(id);
  campaign.mapIdx++;
  startBattle(campaign, campaign.mapIdx);
  afterBattleStart();
  logLine(battle(), `Relic claimed: ${RELICS.find(r => r.id === id).name}.`);
}

// ---------- abilities ----------
function targetKindOk(ability, attacker, target) {
  if (!target || !target.alive) return false;
  const friendly = ['heal', 'shield', 'swap'].includes(ability.kind);
  if (friendly) return target.side === attacker.side && target.side !== 'prop' &&
    (ability.kind !== 'swap' || target.id !== attacker.id);
  if (target.side === 'prop') return ['damage', 'push', 'pull', 'aoe', 'chain', 'line'].includes(ability.kind);
  return target.side !== attacker.side;
}

function setCooldown(unit, abilityId) {
  const ab = ABILITIES[abilityId];
  if (!ab.cd) return;
  let cd = ab.cd;
  if (unit.side === 'ally' && campaign.relics.includes('secondWind')) cd = Math.max(1, cd - 1);
  unit.cds[abilityId] = cd + 1; // decremented at round start, so cd N = wait N rounds
}

function beam(b, from, to, color) {
  b.beams.push({ points: [{ x: from.x, y: from.y }, { x: to.x, y: to.y }], color, t: 26 });
}

function resolveAbility(attacker, abilityId, target) {
  const b = battle(), ab = ABILITIES[abilityId];
  attacker.acted = true;
  setCooldown(attacker, abilityId);
  undoState = null;
  b.selectedAbility = null;
  const foes = () => b.units.filter(u => u.alive && u.side !== attacker.side);
  switch (ab.kind) {
    case 'heal': {
      const healed = Math.min(ab.amount, target.maxHp - target.hp);
      target.hp += healed;
      addFloater(b, target.x, target.y, `+${healed}`, '#7ee08a', true);
      logLine(b, `${attacker.name} mends ${target.name} for ${healed}.`);
      sfx.heal(); break;
    }
    case 'healAll': {
      for (const u of b.units.filter(u => u.alive && u.side === attacker.side)) {
        u.hp = Math.min(u.maxHp, u.hp + ab.amount);
        addFloater(b, u.x, u.y, `+${ab.amount}`, '#7ee08a');
      }
      logLine(b, `${attacker.name}'s Second Breath mends every warden.`);
      sfx.heal(); break;
    }
    case 'shield': {
      target.shield += ab.amount;
      addFloater(b, target.x, target.y, `⛨+${ab.amount}`, '#8fd0ff', true);
      logLine(b, `${attacker.name} shields ${target.name} (${ab.amount}).`);
      sfx.shield(); break;
    }
    case 'swap': {
      [attacker.x, target.x] = [target.x, attacker.x];
      [attacker.y, target.y] = [target.y, attacker.y];
      beam(b, attacker, target, '#b49ae0');
      logLine(b, `${attacker.name} swaps places with ${target.name}.`);
      sfx.select(); break;
    }
    case 'mark': {
      if (rollAttack(campaign, b, attacker, abilityId, target)) {
        target.marked = campaign.relics.includes('lanternOil') && attacker.side === 'ally' ? 99 : 2;
        addFloater(b, target.x, target.y, '✦ MARKED', '#ffd94d', true);
        logLine(b, `${target.name} is marked: +20 hit, +2 dmg from everyone.`);
      }
      sfx.select(); break;
    }
    case 'blind': {
      let n = 0;
      for (const u of foes()) if (dist(u, target) <= ab.radius) {
        u.blinded = 1; n++;
        addFloater(b, u.x, u.y, '☀ BLIND', '#ffffff');
      }
      logLine(b, `${attacker.name}'s flash blinds ${n} enemies (-40 hit).`);
      sfx.crit(); break;
    }
    case 'aoe': {
      const centre = ab.range[1] === 0 ? attacker : target;
      beam(b, attacker, centre, attacker.side === 'ally' ? '#7ad0ff' : '#ff9a7a');
      const hitList = [...foes(), ...b.props.filter(p => p.alive && attacker.side === 'ally')]
        .filter(u => dist(u, centre) <= ab.radius && u.id !== attacker.id);
      for (const u of hitList) {
        if (rollAttack(campaign, b, attacker, abilityId, u) && ab.push && u.side !== 'prop') {
          const dx = Math.sign(u.x - centre.x), dy = Math.sign(u.y - centre.y);
          if (dx || dy) shove(campaign, b, attacker, u, dx, dy, ab.push);
        }
      }
      if (attacker.boss) sfx.bell(); else sfx.splash();
      break;
    }
    case 'chain': {
      const jumps = ab.jumps + (campaign.relics.includes('stormJar') && attacker.side === 'ally' ? 1 : 0);
      let current = target, from = attacker;
      const seen = new Set();
      for (let j = 0; j < jumps && current; j++) {
        beam(b, from, current, '#ffd94d');
        rollAttack(campaign, b, attacker, abilityId, current);
        seen.add(current.id);
        const reach = terrainAt(b, current.x, current.y).wet ? 3 : 2;
        from = current;
        current = foes().filter(u => !seen.has(u.id) && dist(u, from) <= reach)
          .sort((a, b2) => dist(a, from) - dist(b2, from))[0] || null;
      }
      logLine(b, `Chain Squall jumps through ${seen.size} enemies.`);
      sfx.lightning(); break;
    }
    case 'line': {
      const dx = Math.sign(target.x - attacker.x), dy = Math.sign(target.y - attacker.y);
      let x = attacker.x, y = attacker.y, hits = 0;
      for (let i = 0; i < ab.range[1]; i++) {
        x += dx; y += dy;
        if (!inBoard(x, y)) break;
        const u = unitAt(b, x, y) || propAt(b, x, y);
        if (u && u.side !== attacker.side) { rollAttack(campaign, b, attacker, abilityId, u); hits++; }
        if (b.map.rows[y][x] === 'W') break;
      }
      beam(b, attacker, { x, y }, '#d8e8b0');
      logLine(b, `Piercing Line spears ${hits} in a row.`);
      sfx.hit(); break;
    }
    case 'summon': {
      let spawned = 0;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [0, 2]]) {
        if (spawned >= 2) break;
        const x = attacker.x + dx, y = attacker.y + dy;
        if (!inBoard(x, y) || unitAt(b, x, y) || propAt(b, x, y)) continue;
        if (!terrainAt(b, x, y).pass) continue;
        const husk = makeUnit('husk', x, y, campaign.difficulty, campaign.relics);
        husk.acted = true;
        b.units.push(husk); b.order.push(husk);
        addFloater(b, x, y, '🌫 RISES', '#bfe8e2', true);
        spawned++;
      }
      logLine(b, `The Bell calls: ${spawned} husks crawl from the shallows.`);
      sfx.bell(); break;
    }
    default: { // damage, push, pull
      beam(b, attacker, target, attacker.side === 'ally' ? '#ffe9a8' : '#ff9a7a');
      const hit = rollAttack(campaign, b, attacker, abilityId, target);
      if (hit) sfx.hit(); else sfx.miss();
      if (hit && target.alive && target.side !== 'prop' && (ab.push || ab.pull)) {
        const dx = Math.sign(target.x - attacker.x), dy = Math.sign(target.y - attacker.y);
        const steps = ab.push || ab.pull;
        const sx = ab.push ? dx : -dx, sy = ab.push ? dy : -dy;
        // pull along the longer axis first so diagonal drags still move
        if (Math.abs(target.x - attacker.x) >= Math.abs(target.y - attacker.y)) shove(campaign, b, attacker, target, sx, 0, steps);
        else shove(campaign, b, attacker, target, 0, sy, steps);
        sfx.splash();
      }
    }
  }
  refreshIntents(campaign, b);
  checkBattleEnd();
}

// ---------- enemy AI pacing ----------
function updateAI() {
  const unit = active();
  if (!unit || unit.side !== 'enemy' || campaign.phase !== 'play' || shot) return;
  if (--aiTimer > 0) return;
  const b = battle();
  if (aiStage === 0) {
    aiPlan = planEnemyTurn(campaign, b, unit);
    if (aiPlan && (aiPlan.spot.x !== unit.x || aiPlan.spot.y !== unit.y)) {
      logLine(b, `${unit.name} ${unit.shape === 'skitter' ? 'skitters' : 'advances'} to ${terrainAt(b, aiPlan.spot.x, aiPlan.spot.y).name.toLowerCase()}.`);
      unit.x = aiPlan.spot.x; unit.y = aiPlan.spot.y; unit.moved = true;
      sfx.move();
    }
    aiStage = 1; aiTimer = 34;
  } else if (aiStage === 1) {
    if (aiPlan && aiPlan.abilityId) {
      const ab = ABILITIES[aiPlan.abilityId];
      const target = aiPlan.target && aiPlan.target.alive ? aiPlan.target : null;
      if (ab.kind === 'summon' || ab.kind === 'healAll' || target) {
        resolveAbility(unit, aiPlan.abilityId, target);
      } else unit.acted = true;
    } else unit.acted = true;
    aiStage = 2; aiTimer = 40;
  } else {
    endActivation();
  }
}

// ---------- input ----------
function tileFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * (1280 / r.width);
  const y = (e.clientY - r.top) * (720 / r.height);
  const tx = Math.floor((x - BX) / TILE), ty = Math.floor((y - BY) / TILE);
  return { x, y, tile: inBoard(tx, ty) ? { x: tx, y: ty } : null };
}
const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

function currentMoveRange() {
  const unit = active();
  if (!unit || unit.side !== 'ally' || unit.moved || campaign.phase !== 'play') return null;
  return moveRange(battle(), unit, campaign.relics);
}

function clickTile(tile) {
  const b = battle(), unit = active();
  if (!b || !unit || unit.side !== 'ally' || campaign.phase !== 'play') return;
  const clickedUnit = unitAt(b, tile.x, tile.y);
  const clickedProp = propAt(b, tile.x, tile.y);
  if (clickedUnit) inspected = clickedUnit;

  if (b.selectedAbility) {
    const ab = ABILITIES[b.selectedAbility];
    const target = clickedUnit || clickedProp;
    if (ab.range[1] === 0 && tile.x === unit.x && tile.y === unit.y) {
      resolveAbility(unit, b.selectedAbility, unit); return;
    }
    if (target && targetKindOk(ab, unit, target) && inAbilityRange(b, unit, ab, target) &&
        (ab.range[1] < 2 || hasSight(b, unit, target))) {
      if (ab.kind === 'line' && target.x !== unit.x && target.y !== unit.y) {
        logLine(b, 'Piercing Line needs a straight row or column.'); return;
      }
      resolveAbility(unit, b.selectedAbility, target); return;
    }
    if (!clickedUnit && !clickedProp) { b.selectedAbility = null; }
    return;
  }
  const range = currentMoveRange();
  if (range && range.tiles.has(key(tile.x, tile.y))) {
    undoState = { unitId: unit.id, x: unit.x, y: unit.y };
    unit.x = tile.x; unit.y = tile.y; unit.moved = true;
    logLine(b, `${unit.name} moves to ${terrainAt(b, tile.x, tile.y).name.toLowerCase()}.`);
    sfx.move();
    refreshIntents(campaign, b);
  }
}

function selectAbility(i) {
  const b = battle(), unit = active();
  if (!unit || unit.side !== 'ally' || unit.acted) return;
  const id = unit.abilities[i];
  if (!id || (unit.cds[id] || 0) > 0) return;
  if (b.selectedAbility === id && ABILITIES[id].range[1] === 0) {
    resolveAbility(unit, id, unit); return;
  }
  b.selectedAbility = b.selectedAbility === id ? null : id;
  sfx.select();
}

canvas.addEventListener('mousemove', (e) => {
  const p = tileFromEvent(e);
  hover = p;
  if (p.tile) hoverTile = p.tile;
});
canvas.addEventListener('click', (e) => {
  wakeAudio();
  const p = tileFromEvent(e);
  if (campaign.phase === 'title') {
    ['story', 'warden', 'drowned'].forEach((d, i) => { if (inRect(p, difficultyRect(i))) beginCampaign(d); });
    return;
  }
  if (campaign.phase === 'relic') {
    campaign.relicChoices.forEach((_, i) => { if (inRect(p, relicRect(i))) chooseRelic(i); });
    return;
  }
  if (campaign.phase === 'victory' || campaign.phase === 'defeat') {
    if (inRect(p, againRect())) { campaign = newCampaign(campaign.difficulty, seed); campaign.phase = 'title'; }
    return;
  }
  const unit = active();
  if (unit && unit.side === 'ally') {
    for (let i = 0; i < unit.abilities.length; i++) {
      if (inRect(p, abilityRect(i))) { selectAbility(i); return; }
    }
    if (inRect(p, endTurnRect())) { endActivation(); return; }
    if (inRect(p, undoRect()) && undoState && !unit.acted) {
      unit.x = undoState.x; unit.y = undoState.y; unit.moved = false; undoState = null;
      logLine(battle(), `${unit.name} steps back.`);
      return;
    }
  }
  if (p.tile) clickTile(p.tile);
});

window.addEventListener('keydown', (e) => {
  wakeAudio();
  const k = e.key.toLowerCase();
  if (k === 'm') { toggleMute(); return; }
  if (campaign.phase === 'relic' && ['1', '2', '3'].includes(k)) { chooseRelic(Number(k) - 1); return; }
  if (campaign.phase === 'title' && ['1', '2', '3'].includes(k)) {
    beginCampaign(['story', 'warden', 'drowned'][Number(k) - 1]); return;
  }
  if (['1', '2', '3'].includes(k)) selectAbility(Number(k) - 1);
  else if (k === ' ' || k === 'enter') {
    e.preventDefault();
    if (hoverTile && e.key === 'Enter') clickTile(hoverTile);
    else if (active() && active().side === 'ally') endActivation();
  }
  else if (k === 'u' && undoState && active() && !active().acted) {
    active().x = undoState.x; active().y = undoState.y; active().moved = false; undoState = null;
  }
  else if (k === 'escape' && battle()) battle().selectedAbility = null;
  else if (hoverTile) {
    const moves = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };
    if (moves[k]) {
      e.preventDefault();
      hoverTile = { x: Math.max(0, Math.min(COLS - 1, hoverTile.x + moves[k][0])),
                    y: Math.max(0, Math.min(ROWS - 1, hoverTile.y + moves[k][1])) };
    }
  }
});

// ---------- view model ----------
function buildView() {
  const b = battle();
  const view = { campaign, battle: b, frame, hover, hoverTile, inspected, canUndo: !!undoState };
  if (!b || campaign.phase === 'title') return view;
  const unit = active();
  const range = currentMoveRange();
  if (range && !b.selectedAbility) {
    view.moveTiles = range.tiles;
    if (hoverTile && range.tiles.has(key(hoverTile.x, hoverTile.y))) {
      view.pathTiles = pathTo(range, unit, hoverTile.x, hoverTile.y);
    }
  }
  if (unit && unit.side === 'ally' && b.selectedAbility) {
    view.rangeTiles = abilityTiles(b, unit, ABILITIES[b.selectedAbility]);
    if (range) view.moveTiles = range.tiles;
  }
  if (unit && unit.side === 'ally' && b.selectedAbility && hoverTile) {
    const target = unitAt(b, hoverTile.x, hoverTile.y) || propAt(b, hoverTile.x, hoverTile.y);
    const ab = ABILITIES[b.selectedAbility];
    if (target && targetKindOk(ab, unit, target) && inAbilityRange(b, unit, ab, target) && ab.dmg) {
      view.preview = { ...previewAttack(campaign, b, unit, b.selectedAbility, target), targetName: target.name };
      view.inspected = target.side === 'prop' ? unit : target;
    }
  }
  if (!view.preview && hoverTile && inBoard(hoverTile.x, hoverTile.y)) {
    const t = terrainAt(b, hoverTile.x, hoverTile.y);
    const u = unitAt(b, hoverTile.x, hoverTile.y);
    view.hoverInfo = u
      ? { title: `${u.name} — ${u.title}`, body: `HP ${u.hp}/${u.maxHp} · move ${u.move} · armour ${u.armour}${u.intent ? ' · Intent: ' + u.intent.text : ''} · Standing on ${t.name.toLowerCase()}. ${t.blurb}` }
      : { title: t.name, body: t.blurb + (b.map.rows[hoverTile.y][hoverTile.x] === '~' && tideLevel(b, b.round + 1) === 2
          ? ' FLOOD next round: 4 damage to anyone here!' : '') };
  }
  return view;
}

// ---------- deterministic screenshot scenes ----------
function setupShot(name) {
  campaign = newCampaign('warden', seed);
  if (name === 'play') {
    startBattle(campaign, 0);
    const b = battle();
    b.round = 2; b.bannerT = 0;
    const odo = b.units.find(u => u.cls === 'odo');
    const spitter = b.units.find(u => u.cls === 'spitter');
    odo.x = 6; odo.y = 4; odo.px = 6; odo.py = 4;
    spitter.x = 9; spitter.y = 4; spitter.px = 9; spitter.py = 4; spitter.marked = 2; spitter.hp = 8;
    b.units.find(u => u.cls === 'bram').shield = 8;
    b.order = b.units.filter(u => u.alive).sort((a, b2) => b2.speed - a.speed || a.id - b2.id);
    b.activeIdx = b.order.findIndex(u => u.id === odo.id);
    b.order.forEach((u, i) => { u.acted = i < b.activeIdx; });
    b.selectedAbility = 'harpoon';
    hoverTile = { x: 9, y: 4 };
    b.log = ['Pip marks the Spitter: +20 hit, +2 dmg.', 'Bram raises Bulwark on himself (⛨8).', 'Odo lines up the Harpoon…'];
    refreshIntents(campaign, b);
  } else if (name === 'relic') {
    campaign.relics = ['ironTide'];
    startBattle(campaign, 0);
    campaign.relicChoices = ['stormJar', 'dryBoots', 'lanternOil'];
    campaign.phase = 'relic';
    battle().bannerT = 0;
    hover = { x: 640, y: 400 };
  } else if (name === 'victory') {
    campaign.relics = ['ironTide', 'stormJar'];
    campaign.kills = 21; campaign.roundsTotal = 17; campaign.wardensLost = 1; campaign.mapIdx = 2;
    startBattle(campaign, 2);
    battle().bannerT = 0;
    battle().units.forEach(u => { if (u.side === 'enemy') u.alive = false; });
    campaign.phase = 'victory';
  } else { // cover: peak gameplay on the boss map, flood forecast, chain preview
    campaign.relics = ['ironTide', 'lanternOil'];
    startBattle(campaign, 2);
    const b = battle();
    b.round = 2; b.bannerT = 0; // next round tide is HIGH: shallows striped
    const place = (cls, x, y, hp) => {
      const u = b.units.find(v => v.cls === cls);
      u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp;
      return u;
    };
    place('bram', 6, 3, 24).shield = 8;
    place('sella', 4, 4, 17);
    place('pip', 4, 2, 18);
    place('odo', 3, 5, 19);
    const wren = place('wren', 7, 4, 15);
    const bell = place('bell', 9, 3, 41); bell.marked = 99;
    place('brute', 8, 5, 22);
    place('acolyte', 11, 2, 13);
    place('spitter', 10, 5, 9);
    place('skitter', 7, 1, 10);
    place('husk', 8, 2, 11);
    place('husk', 10, 6, 14);
    b.order = b.units.filter(u => u.alive).sort((a, b2) => b2.speed - a.speed || a.id - b2.id);
    b.activeIdx = b.order.findIndex(u => u.id === wren.id);
    b.order.forEach((u, i) => { u.acted = i < b.activeIdx; });
    b.selectedAbility = 'chainSquall';
    hoverTile = { x: 9, y: 3 };
    b.beams = [{ points: [{ x: 7, y: 4 }, { x: 8, y: 5 }, { x: 9, y: 3 }], color: '#ffd94d', t: 20 }];
    b.floaters = [
      { x: 6, y: 3, text: '⛨+8', color: '#8fd0ff', t: 14, big: false },
    ];
    b.log = ['Pip marks THE DROWNED BELL with Flare Mark.', 'Bram shoves the Brute toward deep water.', 'Wren readies Chain Squall — wet feet everywhere.'];
    refreshIntents(campaign, b);
  }
  campaign.phase = name === 'relic' ? 'relic' : name === 'victory' ? 'victory' : 'play';
}

if (shot) setupShot(shot);

// ---------- loop ----------
function tick() {
  frame++;
  const b = battle();
  if (b) {
    if (b.bannerT > 0) b.bannerT--;
    for (const u of b.units) {
      u.px += (u.x - u.px) * 0.22;
      u.py += (u.y - u.py) * 0.22;
      if (u.flash > 0) u.flash--;
    }
    b.floaters = b.floaters.filter(f => ++f.t < 72);
    b.beams = b.beams.filter(beamObj => --beamObj.t > 0);
    if (shot) { // freeze the screenshot scene at its richest frame
      b.bannerT = 0;
      for (const f of b.floaters) f.t = Math.min(f.t, 16);
      for (const beamObj of b.beams) beamObj.t = Math.max(beamObj.t, 10);
    }
  }
  updateAI();
  draw(ctx, buildView());
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
void isMuted;
