// render.js — everything the player (and the screenshot) sees in TIDEWARDENS:
// a readable 12x8 grid with painted terrain, silhouette-distinct units, move
// and range overlays that never hide the board, the initiative turn-order bar,
// damage-preview panel with its full breakdown, tide forecast, intent arrows,
// floating feedback, and the title / relic / victory screens.

import { BX, BY, COLS, H, PAL, PANEL_X, ROWS, TILE, TIDE_NAMES, W, clamp, key } from './config.js';
import { ABILITIES, CLASSES } from './units.js';
import { RELICS } from './maps.js';
import { activeUnit, terrainAt, tideLevel } from './state.js';
import { isMuted } from './audio.js';

export const tilePx = (x, y) => ({ x: BX + x * TILE, y: BY + y * TILE });
export const abilityRect = (i) => ({ x: PANEL_X + 14, y: 348 + i * 52, w: 400, h: 46 });
export const endTurnRect = () => ({ x: PANEL_X + 14, y: 588, w: 194, h: 42 });
export const undoRect = () => ({ x: PANEL_X + 220, y: 588, w: 194, h: 42 });
export const difficultyRect = (i) => ({ x: 94 + i * 240, y: 478, w: 216, h: 86 });
export const relicRect = (i) => ({ x: 190 + i * 310, y: 250, w: 280, h: 300 });
export const againRect = () => ({ x: 520, y: 560, w: 240, h: 54 });

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "Verdana, Geneva, sans-serif";
const hash = (x, y, n) => { const v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return v - Math.floor(v); };

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function text(c, s, x, y, size, color, font = SANS, align = 'left', bold = false) {
  c.fillStyle = color; c.font = `${bold ? 'bold ' : ''}${size}px ${font}`;
  c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillText(s, x, y);
}
function wrap(c, s, x, y, maxW, size, color, lh = 17) {
  c.font = `${size}px ${SANS}`; c.fillStyle = color; c.textAlign = 'left';
  let line = '', yy = y;
  for (const word of s.split(' ')) {
    if (c.measureText(line + word).width > maxW && line) { c.fillText(line, x, yy); yy += lh; line = ''; }
    line += word + ' ';
  }
  if (line) c.fillText(line, x, yy);
  return yy;
}

// ---------------- terrain ----------------
function drawTile(c, battle, x, y, frame) {
  const { x: px, y: py } = tilePx(x, y);
  const ch = battle.map.rows[y][x];
  const floodNow = ch === '~' && tideLevel(battle) === 2;
  const floodNext = ch === '~' && tideLevel(battle, battle.round + 1) === 2;
  const base = { '.': '#e3cd92', '~': floodNow ? '#1d6f8e' : '#57a8b8', '=': '#a97c50', r: '#d9b77c',
    k: '#4d8f7b', '#': '#8b93a0', B: '#cbb98a', W: '#6e5138', D: '#0b4258' }[ch];
  c.fillStyle = base; c.fillRect(px, py, TILE, TILE);
  if ((x + y) % 2 === 0) { c.fillStyle = 'rgba(90,64,30,0.07)'; c.fillRect(px, py, TILE, TILE); }
  // deterministic speckle so sand and rock have grain
  c.fillStyle = 'rgba(0,0,0,0.10)';
  for (let i = 0; i < 5; i++) c.fillRect(px + 6 + hash(x, y, i) * 52, py + 6 + hash(y, x, i + 9) * 52, 3, 2);
  c.strokeStyle = 'rgba(16,34,46,0.28)'; c.lineWidth = 1;
  c.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

  if (ch === '~' || ch === 'D' || ch === 'k') {           // animated wavelets
    c.strokeStyle = ch === 'D' ? 'rgba(160,220,235,0.5)' : 'rgba(255,255,255,0.65)';
    c.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 18 + i * 26 + Math.sin(frame / 22 + x + i * 2) * 2;
      c.beginPath();
      for (let s = 0; s <= 4; s++) c.lineTo(px + 8 + s * 12, wy + Math.sin(s * 1.7 + frame / 16) * 3);
      c.stroke();
    }
  }
  if (ch === '=') {                                        // planks
    c.strokeStyle = 'rgba(60,38,20,0.55)'; c.lineWidth = 2;
    for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(px, py + i * 16); c.lineTo(px + TILE, py + i * 16); c.stroke(); }
    c.fillStyle = '#5d4028';
    [[8, 8], [52, 8], [8, 52], [52, 52]].forEach(([dx, dy]) => { c.beginPath(); c.arc(px + dx, py + dy, 2.5, 0, 7); c.fill(); });
  }
  if (ch === 'r') {                                        // coral reef = cover
    for (let i = 0; i < 6; i++) {
      const cx = px + 10 + hash(x, y, i + 20) * 44, cy = py + 22 + hash(y, x, i + 30) * 32;
      c.fillStyle = i % 2 ? '#e2706a' : '#e89a6a';
      c.beginPath(); c.arc(cx, cy, 5 + hash(x, y, i + 40) * 4, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,230,210,0.8)';
      c.beginPath(); c.arc(cx - 2, cy - 2, 2, 0, 7); c.fill();
    }
    text(c, '⛨', px + 50, py + 20, 15, 'rgba(16,34,46,0.75)', SANS, 'center', true);
  }
  if (ch === 'k') {                                        // kelp strands
    c.strokeStyle = '#2e6b4f'; c.lineWidth = 4; c.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const kx = px + 12 + i * 13, sway = Math.sin(frame / 26 + x * 2 + i) * 4;
      c.beginPath(); c.moveTo(kx, py + 58);
      c.quadraticCurveTo(kx + sway, py + 34, kx - sway, py + 12); c.stroke();
      c.fillStyle = '#57a773'; c.beginPath(); c.ellipse(kx - sway, py + 12, 5, 8, 0.4, 0, 7); c.fill();
    }
  }
  if (ch === '#') {                                        // high rock, casts shadow
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.beginPath(); c.moveTo(px + 8, py + 58); c.lineTo(px + 58, py + 58); c.lineTo(px + 50, py + 44); c.lineTo(px + 16, py + 44); c.fill();
    const g = c.createLinearGradient(px, py, px, py + TILE);
    g.addColorStop(0, '#c3cad4'); g.addColorStop(1, '#79828f');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(px + 6, py + 56); c.lineTo(px + 20, py + 16); c.lineTo(px + 36, py + 8);
    c.lineTo(px + 52, py + 24); c.lineTo(px + 58, py + 56); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(16,34,46,0.5)'; c.lineWidth = 2; c.stroke();
    text(c, '▲', px + 52, py + 20, 13, '#10222e', SANS, 'center', true);
  }
  if (ch === 'W') {                                        // wreckage
    c.save(); c.translate(px + 32, py + 32); c.rotate(hash(x, y, 3) * 0.8 - 0.4);
    c.fillStyle = '#7d5a3a'; c.fillRect(-26, -9, 52, 18);
    c.fillStyle = '#93704a'; c.fillRect(-22, -16, 44, 10);
    c.strokeStyle = 'rgba(40,24,12,0.7)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-26, 0); c.lineTo(26, 0); c.stroke();
    c.restore();
    text(c, '✕', px + 52, py + 20, 14, 'rgba(255,240,210,0.9)', SANS, 'center', true);
  }
  if (ch === 'B') {                                        // beacon stone
    const glow = 0.5 + Math.sin(frame / 18) * 0.2;
    c.fillStyle = `rgba(242,181,68,${glow * 0.35})`;
    c.beginPath(); c.arc(px + 32, py + 32, 27, 0, 7); c.fill();
    c.fillStyle = '#8a7a55'; c.fillRect(px + 22, py + 26, 20, 28);
    c.fillStyle = '#f2b544'; c.beginPath(); c.arc(px + 32, py + 20, 8, 0, 7); c.fill();
    c.strokeStyle = '#10222e'; c.lineWidth = 2; c.stroke();
  }
  if (floodNext && !floodNow) {                            // flood warning stripes
    c.save(); c.beginPath(); c.rect(px, py, TILE, TILE); c.clip();
    c.strokeStyle = 'rgba(255,120,71,0.85)'; c.lineWidth = 5;
    for (let i = -1; i < 4; i++) {
      c.beginPath(); c.moveTo(px + i * 24, py + TILE); c.lineTo(px + i * 24 + 30, py); c.stroke();
    }
    c.restore();
    text(c, '🌊!', px + 32, py + 22, 15, '#ffffff', SANS, 'center', true);
  }
}

// ---------------- units: one silhouette per class ----------------
function drawUnitShape(c, u, cx, cy, s, frame) {
  const bob = Math.sin(frame / 20 + u.id * 1.7) * 1.6;
  cy += bob;
  c.lineJoin = 'round';
  const body = (color, path) => { c.fillStyle = color; c.beginPath(); path(); c.fill(); c.strokeStyle = 'rgba(10,26,36,0.85)'; c.lineWidth = 2.4; c.stroke(); };
  const eye = (dx, dy, r = 2.2) => { c.fillStyle = '#10222e'; c.beginPath(); c.arc(cx + dx, cy + dy, r, 0, 7); c.fill(); };
  const skin = '#f0c8a0';
  switch (u.shape) {
    case 'anchor': // Bram: broad, anchor on his back
      c.strokeStyle = '#5a6672'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(cx + 15 * s, cy - 22 * s); c.lineTo(cx + 15 * s, cy + 14 * s);
      c.moveTo(cx + 5 * s, cy + 6 * s); c.quadraticCurveTo(cx + 15 * s, cy + 20 * s, cx + 25 * s, cy + 6 * s); c.stroke();
      body(u.color, () => { c.moveTo(cx - 15 * s, cy + 20 * s); c.lineTo(cx - 12 * s, cy - 6 * s); c.lineTo(cx + 12 * s, cy - 6 * s); c.lineTo(cx + 15 * s, cy + 20 * s); c.closePath(); });
      body(skin, () => c.arc(cx, cy - 15 * s, 9 * s, 0, 7)); eye(-3.5 * s, -15 * s); eye(3.5 * s, -15 * s);
      c.fillStyle = '#6b4a2f'; c.fillRect(cx - 9 * s, cy - 24 * s, 18 * s, 6 * s); break;
    case 'wave': // Sella: flowing tide robe, wave crest hair
      body(u.color, () => { c.moveTo(cx, cy - 8 * s); c.quadraticCurveTo(cx + 16 * s, cy + 8 * s, cx + 13 * s, cy + 21 * s);
        c.quadraticCurveTo(cx, cy + 15 * s, cx - 13 * s, cy + 21 * s); c.quadraticCurveTo(cx - 16 * s, cy + 8 * s, cx, cy - 8 * s); });
      body(skin, () => c.arc(cx, cy - 15 * s, 8.5 * s, 0, 7)); eye(-3 * s, -15 * s); eye(3 * s, -15 * s);
      c.strokeStyle = '#bfe8e2'; c.lineWidth = 4; c.beginPath();
      c.arc(cx, cy - 22 * s, 8 * s, Math.PI, 0); c.stroke(); break;
    case 'lantern': // Pip: small, hooded, big glowing lantern
      body('#c98f2e', () => { c.moveTo(cx - 11 * s, cy + 20 * s); c.lineTo(cx - 8 * s, cy - 10 * s); c.lineTo(cx + 8 * s, cy - 10 * s); c.lineTo(cx + 11 * s, cy + 20 * s); c.closePath(); });
      body(skin, () => c.arc(cx, cy - 16 * s, 8 * s, 0, 7)); eye(-3 * s, -16 * s); eye(3 * s, -16 * s);
      c.fillStyle = '#8c5a1d'; c.beginPath(); c.arc(cx, cy - 19 * s, 9 * s, Math.PI, 0); c.fill();
      const gl = 0.65 + Math.sin(frame / 9) * 0.2;
      c.fillStyle = `rgba(255,217,77,${gl * 0.4})`; c.beginPath(); c.arc(cx + 17 * s, cy + 2 * s, 15 * s, 0, 7); c.fill();
      c.fillStyle = '#ffd94d'; rr(c, cx + 11 * s, cy - 6 * s, 12 * s, 16 * s, 3); c.fill();
      c.strokeStyle = '#10222e'; c.lineWidth = 2; c.stroke(); break;
    case 'harpoon': // Odo: tall, spear taller
      c.strokeStyle = '#7d5a3a'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(cx + 16 * s, cy + 20 * s); c.lineTo(cx + 20 * s, cy - 30 * s); c.stroke();
      c.fillStyle = '#cfd8d2'; c.beginPath(); c.moveTo(cx + 20 * s, cy - 38 * s); c.lineTo(cx + 25 * s, cy - 28 * s); c.lineTo(cx + 15 * s, cy - 28 * s); c.fill();
      body(u.color, () => { c.moveTo(cx - 11 * s, cy + 21 * s); c.lineTo(cx - 8 * s, cy - 8 * s); c.lineTo(cx + 9 * s, cy - 8 * s); c.lineTo(cx + 12 * s, cy + 21 * s); c.closePath(); });
      body('#c98d64', () => c.arc(cx, cy - 16 * s, 8.5 * s, 0, 7)); eye(-3 * s, -16 * s); eye(3 * s, -16 * s);
      c.fillStyle = '#3f5a3a'; c.fillRect(cx - 10 * s, cy - 25 * s, 20 * s, 5 * s); break;
    case 'storm': // Wren: pointed stormglass hat, violet robe
      body(u.color, () => { c.moveTo(cx, cy - 6 * s); c.lineTo(cx + 14 * s, cy + 21 * s); c.lineTo(cx - 14 * s, cy + 21 * s); c.closePath(); });
      body(skin, () => c.arc(cx, cy - 13 * s, 8 * s, 0, 7)); eye(-3 * s, -13 * s); eye(3 * s, -13 * s);
      body('#5b4a8a', () => { c.moveTo(cx - 13 * s, cy - 18 * s); c.lineTo(cx + 13 * s, cy - 18 * s); c.lineTo(cx + 4 * s, cy - 38 * s); c.closePath(); });
      text(c, '⚡', cx, cy + 12 * s, 15 * s, '#ffd94d', SANS, 'center', true); break;
    case 'claw': // husk: hunched, long arms
      body(u.color, () => { c.ellipse(cx, cy + 2 * s, 13 * s, 16 * s, 0.25, 0, 7); });
      body('#a8c0b8', () => c.arc(cx - 4 * s, cy - 16 * s, 8 * s, 0, 7));
      c.fillStyle = '#10222e'; c.beginPath(); c.arc(cx - 7 * s, cy - 16 * s, 2.4 * s, 0, 7); c.arc(cx, cy - 16 * s, 2.4 * s, 0, 7); c.fill();
      c.strokeStyle = u.color; c.lineWidth = 6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(cx - 12 * s, cy); c.lineTo(cx - 20 * s, cy + 18 * s);
      c.moveTo(cx + 12 * s, cy); c.lineTo(cx + 20 * s, cy + 18 * s); c.stroke(); break;
    case 'spit': // spitter: bulbous throat
      body(u.color, () => { c.ellipse(cx, cy + 6 * s, 14 * s, 15 * s, 0, 0, 7); });
      c.fillStyle = '#a8d8a0'; c.beginPath(); c.arc(cx, cy - 8 * s, 10 * s, 0, 7); c.fill();
      c.strokeStyle = 'rgba(10,26,36,0.85)'; c.lineWidth = 2.2; c.stroke();
      eye(-4 * s, -12 * s); eye(4 * s, -12 * s);
      c.fillStyle = '#2e5a3a'; c.beginPath(); c.ellipse(cx, cy - 2 * s, 4.5 * s, 3 * s, 0, 0, 7); c.fill(); break;
    case 'brute': // brute: crab-wide, huge claws
      body(u.color, () => { c.ellipse(cx, cy + 4 * s, 20 * s, 15 * s, 0, 0, 7); });
      c.fillStyle = '#a34a3e';
      c.beginPath(); c.arc(cx - 22 * s, cy - 4 * s, 9 * s, 0, 7); c.arc(cx + 22 * s, cy - 4 * s, 9 * s, 0, 7); c.fill();
      c.strokeStyle = 'rgba(10,26,36,0.85)'; c.lineWidth = 2.2; c.stroke();
      eye(-5 * s, -6 * s, 2.6 * s); eye(5 * s, -6 * s, 2.6 * s);
      c.strokeStyle = '#7d3a30'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(cx - 8 * s, cy + 8 * s); c.lineTo(cx + 8 * s, cy + 8 * s); c.stroke(); break;
    case 'skitter': // skitter: low, many legs, tail sting
      c.strokeStyle = '#8a6a2e'; c.lineWidth = 3.4; c.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        c.beginPath(); c.moveTo(cx - 8 * s, cy + (2 + i * 6) * s); c.lineTo(cx - 20 * s, cy + (10 + i * 6) * s);
        c.moveTo(cx + 8 * s, cy + (2 + i * 6) * s); c.lineTo(cx + 20 * s, cy + (10 + i * 6) * s); c.stroke();
      }
      body(u.color, () => { c.ellipse(cx, cy + 6 * s, 13 * s, 10 * s, 0, 0, 7); });
      c.strokeStyle = '#8a6a2e'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(cx + 10 * s, cy); c.quadraticCurveTo(cx + 24 * s, cy - 14 * s, cx + 16 * s, cy - 24 * s); c.stroke();
      eye(-4 * s, 2 * s); eye(4 * s, 2 * s); break;
    case 'acolyte': // acolyte: robe and candle
      body(u.color, () => { c.moveTo(cx, cy - 10 * s); c.lineTo(cx + 13 * s, cy + 21 * s); c.lineTo(cx - 13 * s, cy + 21 * s); c.closePath(); });
      body('#c0b8d8', () => c.arc(cx, cy - 16 * s, 8 * s, 0, 7));
      c.fillStyle = '#241a3a'; c.beginPath(); c.arc(cx - 3 * s, cy - 16 * s, 2.2 * s, 0, 7); c.arc(cx + 3 * s, cy - 16 * s, 2.2 * s, 0, 7); c.fill();
      c.fillStyle = '#f4ead2'; c.fillRect(cx + 13 * s, cy - 2 * s, 5 * s, 12 * s);
      c.fillStyle = '#ffb347'; c.beginPath(); c.ellipse(cx + 15.5 * s, cy - 7 * s, 3 * s, 5 * s, 0, 0, 7); c.fill(); break;
    case 'bell': // THE DROWNED BELL: a bell that walks
      const sway = Math.sin(frame / 24) * 0.06;
      c.save(); c.translate(cx, cy - 26 * s); c.rotate(sway); c.translate(-cx, -(cy - 26 * s));
      const g = c.createLinearGradient(cx - 24 * s, cy, cx + 24 * s, cy);
      g.addColorStop(0, '#8a6a2e'); g.addColorStop(0.5, '#e8c877'); g.addColorStop(1, '#8a6a2e');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(cx - 10 * s, cy - 28 * s); c.quadraticCurveTo(cx - 24 * s, cy - 6 * s, cx - 26 * s, cy + 16 * s);
      c.lineTo(cx + 26 * s, cy + 16 * s); c.quadraticCurveTo(cx + 24 * s, cy - 6 * s, cx + 10 * s, cy - 28 * s); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(40,28,8,0.9)'; c.lineWidth = 2.6; c.stroke();
      c.fillStyle = '#5d4a20'; c.fillRect(cx - 27 * s, cy + 16 * s, 54 * s, 6 * s);
      c.fillStyle = '#241a08'; c.beginPath(); c.arc(cx, cy + 27 * s, 6 * s, 0, 7); c.fill();
      c.fillStyle = '#10222e';
      c.beginPath(); c.arc(cx - 8 * s, cy - 8 * s, 3 * s, 0, 7); c.arc(cx + 8 * s, cy - 8 * s, 3 * s, 0, 7); c.fill();
      c.strokeStyle = 'rgba(90,66,20,0.8)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(cx - 18 * s, cy + 4 * s); c.quadraticCurveTo(cx, cy + 10 * s, cx + 18 * s, cy + 4 * s); c.stroke();
      c.restore(); break;
    default:
      body(u.color, () => c.arc(cx, cy, 14 * s, 0, 7));
  }
}

function drawUnit(c, battle, u, frame, isActive) {
  const { x: px, y: py } = tilePx(u.px, u.py);
  const cx = px + TILE / 2, cy = py + TILE / 2 + 4;
  const s = u.boss ? 1.18 : 1;
  // ground shadow + side ring
  c.fillStyle = 'rgba(8,30,40,0.35)';
  c.beginPath(); c.ellipse(cx, py + 56, 22 * s, 7, 0, 0, 7); c.fill();
  c.strokeStyle = u.side === 'ally' ? PAL.ally : PAL.enemy;
  c.lineWidth = isActive ? 4 : 3;
  c.beginPath(); c.ellipse(cx, py + 56, 23 * s, 8, 0, 0, 7); c.stroke();
  if (isActive) {
    const p = 0.6 + Math.sin(frame / 8) * 0.4;
    c.strokeStyle = `rgba(255,217,77,${p})`; c.lineWidth = 3;
    c.beginPath(); c.ellipse(cx, py + 56, 27 * s, 10, 0, 0, 7); c.stroke();
    text(c, '▼', cx, py - 2, 16, '#ffd94d', SANS, 'center', true);
  }
  if (u.flash > 0) { c.globalAlpha = 0.55; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(cx, cy, 26 * s, 0, 7); c.fill(); c.globalAlpha = 1; }
  if (u.acted && u.side === 'ally') c.globalAlpha = 0.62;
  drawUnitShape(c, u, cx, cy, s, frame);
  c.globalAlpha = 1;
  if (u.shield > 0) {
    c.strokeStyle = 'rgba(143,208,255,0.9)'; c.lineWidth = 2.6;
    c.beginPath(); c.arc(cx, cy - 2, 27 * s, Math.PI * 0.95, Math.PI * 2.05); c.stroke();
    text(c, `⛨${u.shield}`, cx + 24, py + 16, 12, '#bfe4ff', SANS, 'center', true);
  }
  if (u.marked > 0) text(c, '✦MARK', cx, py + 12, 11, PAL.mark, SANS, 'center', true);
  if (u.blinded > 0) text(c, '☀ blind', cx, py + 12, 11, '#ffffff', SANS, 'center', true);
  // hp bar
  const bw = 46 * s, bx = cx - bw / 2, by = py + TILE - 9;
  c.fillStyle = 'rgba(8,24,34,0.85)'; rr(c, bx - 1, by - 1, bw + 2, 8, 3); c.fill();
  c.fillStyle = u.hp / u.maxHp > 0.45 ? (u.side === 'ally' ? '#53d769' : '#e2706a') : '#ff5040';
  rr(c, bx, by, bw * clamp(u.hp / u.maxHp, 0, 1), 6, 3); c.fill();
  text(c, `${u.hp}`, cx, by + 6, 10, '#ffffff', SANS, 'center', true);
  if (u.side === 'enemy' && u.intent && !u.acted) {
    text(c, '!', cx - 24, py + 18, 17, '#ffb347', SERIF, 'center', true);
  }
}

function drawProp(c, p, frame) {
  const { x: px, y: py } = tilePx(p.x, p.y);
  const cx = px + 32, cy = py + 34;
  c.fillStyle = 'rgba(8,30,40,0.35)'; c.beginPath(); c.ellipse(cx, py + 56, 20, 6, 0, 0, 7); c.fill();
  const g = c.createLinearGradient(cx - 18, cy, cx + 18, cy);
  g.addColorStop(0, '#8a6a2e'); g.addColorStop(0.5, '#e8c877'); g.addColorStop(1, '#8a6a2e');
  c.fillStyle = g;
  c.beginPath(); c.moveTo(cx - 8, cy - 24); c.quadraticCurveTo(cx - 19, cy - 4, cx - 20, cy + 14);
  c.lineTo(cx + 20, cy + 14); c.quadraticCurveTo(cx + 19, cy - 4, cx + 8, cy - 24); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(40,28,8,0.9)'; c.lineWidth = 2.4; c.stroke();
  c.fillStyle = '#5d4a20'; c.fillRect(cx - 21, cy + 14, 42, 5);
  text(c, '🔔', cx, py + 14, 13, '#fff2cf', SANS, 'center', true);
  const bw = 42;
  c.fillStyle = 'rgba(8,24,34,0.85)'; rr(c, cx - bw / 2 - 1, py + TILE - 10, bw + 2, 8, 3); c.fill();
  c.fillStyle = '#f2b544'; rr(c, cx - bw / 2, py + TILE - 9, bw * clamp(p.hp / p.maxHp, 0, 1), 6, 3); c.fill();
}

// ---------------- header / panel ----------------
function drawHeader(c, campaign, battle, frame) {
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0e3547'); g.addColorStop(0.55, '#0a2a3a'); g.addColorStop(1, '#071e2c');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(191,232,226,0.13)'; c.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    c.beginPath();
    for (let x = 0; x <= W; x += 32) c.lineTo(x, 26 + i * 104 + Math.sin(x / 90 + frame / 40 + i) * 5);
    c.stroke();
  }
  text(c, 'TIDEWARDENS', 30, 46, 36, PAL.paper, SERIF, 'left', true);
  text(c, 'turn-based tactics of the sinking light', 32, 70, 14, PAL.foam, SERIF);
  if (!battle) return;
  text(c, battle.map.name, 430, 40, 21, PAL.gold, SERIF, 'left', true);
  text(c, `Objective: ${battle.map.objective}`, 430, 64, 14, PAL.text);
  text(c, `ROUND ${battle.round}`, 430, 92, 15, PAL.foam, SANS, 'left', true);
  text(c, 'blue tiles move · 1/2/3 ability · Space end turn · U undo', 32, 94, 12, PAL.faint);
  // tide forecast: now + next two, the positioning clock (top right)
  const relicIcons = campaign.relics.length ? `${campaign.relics.length} relic${campaign.relics.length > 1 ? 's' : ''}` : '';
  text(c, `${campaign.difficulty.toUpperCase()}${relicIcons ? '  ·  ' + relicIcons : ''}  ·  ${isMuted() ? '🔇 M' : '🔊 M'}`, 1252, 34, 14, PAL.dim, SANS, 'right', true);
  text(c, 'TIDE', 806, 86, 12, PAL.dim, SANS, 'right', true);
  for (let i = 0; i < 3; i++) {
    const lvl = tideLevel(battle, battle.round + i);
    const x = 816 + i * 148;
    c.fillStyle = lvl === 2 ? '#8c3a24' : lvl === 1 ? '#17566e' : '#123f4f';
    rr(c, x, 62, 140, 32, 7); c.fill();
    c.strokeStyle = i === 0 ? PAL.gold : 'rgba(191,232,226,0.35)'; c.lineWidth = i === 0 ? 2.4 : 1.2; c.stroke();
    text(c, `${i === 0 ? 'NOW' : '+' + i} ${TIDE_NAMES[lvl]}`, x + 70, 83, 13, lvl === 2 ? '#ffd9c9' : PAL.foam, SANS, 'center', true);
  }
}

function drawTurnOrder(c, battle, frame) {
  text(c, 'TURN ORDER', PANEL_X + 14, 140, 13, PAL.gold, SANS, 'left', true);
  const order = battle.order;
  order.forEach((u, i) => {
    const x = PANEL_X + 14 + (i % 7) * 58, y = 150 + Math.floor(i / 7) * 58;
    const isActive = i === battle.activeIdx;
    c.fillStyle = isActive ? 'rgba(242,181,68,0.30)' : 'rgba(255,255,255,0.07)';
    rr(c, x, y, 52, 52, 9); c.fill();
    c.strokeStyle = isActive ? PAL.gold : u.side === 'ally' ? PAL.ally : PAL.enemy;
    c.lineWidth = isActive ? 3 : 1.6; c.stroke();
    if (!u.alive) c.globalAlpha = 0.25;
    drawUnitShape(c, u, x + 26, y + 27, 0.62, frame);
    c.globalAlpha = 1;
    if (u.acted || !u.alive) text(c, u.alive ? '✓' : '✕', x + 44, y + 16, 14, u.alive ? '#7ee08a' : '#ff8a7a', SANS, 'center', true);
    text(c, u.boss ? 'BELL' : u.name.slice(0, 5), x + 26, y + 49, 9.5, PAL.text, SANS, 'center', true);
  });
}

function drawPanel(c, view) {
  const { campaign, battle, frame, preview, hoverInfo } = view;
  const active = activeUnit(battle);
  c.fillStyle = PAL.panel; rr(c, PANEL_X, 118, 428, 594, 14); c.fill();
  c.strokeStyle = PAL.panelLine; c.lineWidth = 1.6; c.stroke();
  drawTurnOrder(c, battle, frame);
  const shown = view.inspected || active;
  if (shown) {
    const cls = CLASSES[shown.cls];
    drawUnitShape(c, shown, PANEL_X + 46, 300, 0.95, frame);
    text(c, shown.name, PANEL_X + 86, 284, 22, PAL.paper, SERIF, 'left', true);
    text(c, `${shown.name.length > 12 ? '' : shown.title + ' · '}HP ${shown.hp}/${shown.maxHp} · move ${shown.move} · armour ${shown.armour}${shown.shield ? ' · ⛨' + shown.shield : ''}`,
      PANEL_X + 86, 304, 12.5, PAL.dim);
    wrap(c, cls ? cls.blurb : '', PANEL_X + 86, 322, 320, 12, PAL.faint, 15);
    if (shown.side === 'enemy' && shown.intent) {
      text(c, `Intent: ${shown.intent.text}`, PANEL_X + 86, 338, 12.5, '#ffb347', SANS, 'left', true);
    }
  }
  // ability buttons for the active warden
  if (active && active.side === 'ally' && campaign.phase === 'play') {
    active.abilities.forEach((id, i) => {
      const ab = ABILITIES[id], r = abilityRect(i);
      const cd = active.cds[id] || 0;
      const selected = battle.selectedAbility === id;
      const disabled = active.acted || cd > 0;
      c.fillStyle = selected ? 'rgba(242,181,68,0.34)' : disabled ? 'rgba(255,255,255,0.04)' : 'rgba(47,168,160,0.20)';
      rr(c, r.x, r.y, r.w, r.h, 10); c.fill();
      c.strokeStyle = selected ? PAL.gold : 'rgba(191,232,226,0.4)'; c.lineWidth = selected ? 2.6 : 1.4; c.stroke();
      text(c, `${i + 1} ${ab.icon} ${ab.name}`, r.x + 14, r.y + 20, 15.5, disabled ? PAL.faint : PAL.paper, SANS, 'left', true);
      const meta = ab.kind === 'heal' || ab.kind === 'healAll' ? `heal ${ab.amount}`
        : ab.kind === 'shield' ? `shield ${ab.amount}`
        : ab.dmg ? `${ab.dmg} dmg · ${ab.hit}%` : ab.kind;
      text(c, `rng ${ab.range[0]}–${ab.range[1]} · ${meta}${cd ? ` · CD ${cd}` : ab.cd ? ` · cd ${ab.cd}` : ''}`,
        r.x + r.w - 14, r.y + 20, 12, PAL.foam, SANS, 'right', true);
      text(c, ab.desc, r.x + 14, r.y + 38, 11, PAL.dim);
    });
  } else if (active && active.side === 'enemy') {
    c.fillStyle = 'rgba(217,83,79,0.16)'; rr(c, PANEL_X + 14, 348, 400, 50, 10); c.fill();
    text(c, `🌊 ${active.name} is moving…`, PANEL_X + 28, 380, 17, '#ffc9c2', SERIF, 'left', true);
    if (active.intent) text(c, active.intent.text, PANEL_X + 28, 424, 14, PAL.dim);
  }
  // preview / hover box: the honest numbers before you commit
  const py = 504;
  if (preview) {
    c.fillStyle = 'rgba(242,181,68,0.13)'; rr(c, PANEL_X + 14, py, 400, 78, 10); c.fill();
    c.strokeStyle = PAL.gold; c.lineWidth = 1.6; c.stroke();
    text(c, `${preview.ability.icon} ${preview.ability.name} → ${preview.targetName}`, PANEL_X + 28, py + 24, 15, PAL.paper, SANS, 'left', true);
    text(c, `${preview.hit}% hit · ${preview.afterArmour} dmg${preview.kills ? ' · ☠ KILLS' : ''} · crit ${preview.critChance}%`,
      PANEL_X + 28, py + 46, 16, preview.kills ? '#7ee08a' : PAL.gold, SANS, 'left', true);
    const why = preview.parts.map(p => p[0]).join(' · ') + (preview.dmgParts.length ? ' | ' + preview.dmgParts.join(', ') : '');
    wrap(c, why, PANEL_X + 28, py + 66, 372, 11.5, PAL.dim, 15);
  } else if (hoverInfo) {
    c.fillStyle = 'rgba(255,255,255,0.06)'; rr(c, PANEL_X + 14, py, 400, 78, 10); c.fill();
    text(c, hoverInfo.title, PANEL_X + 28, py + 26, 15, PAL.paper, SANS, 'left', true);
    wrap(c, hoverInfo.body, PANEL_X + 28, py + 48, 372, 12.5, PAL.dim, 16);
  } else {
    c.fillStyle = 'rgba(255,255,255,0.05)'; rr(c, PANEL_X + 14, py, 400, 78, 10); c.fill();
    wrap(c, 'Hover a tile for terrain. Pick an ability, then hover an enemy: the exact hit chance and damage — cover, height, mark, flank — show here before you commit.',
      PANEL_X + 28, py + 26, 372, 12.5, PAL.dim, 17);
  }
  const er = endTurnRect(), ur = undoRect();
  const playerTurn = active && active.side === 'ally' && campaign.phase === 'play';
  c.fillStyle = playerTurn ? PAL.gold : 'rgba(255,255,255,0.08)'; rr(c, er.x, er.y, er.w, er.h, 10); c.fill();
  text(c, 'END TURN ⏭', er.x + er.w / 2, er.y + 27, 16, playerTurn ? '#10222e' : PAL.faint, SANS, 'center', true);
  c.fillStyle = view.canUndo ? 'rgba(47,168,160,0.35)' : 'rgba(255,255,255,0.08)'; rr(c, ur.x, ur.y, ur.w, ur.h, 10); c.fill();
  text(c, '↩ UNDO MOVE', ur.x + ur.w / 2, ur.y + 27, 15, view.canUndo ? PAL.paper : PAL.faint, SANS, 'center', true);
  // battle log: every hit, miss and reason, newest last
  text(c, 'BATTLE LOG', PANEL_X + 14, 650, 12, PAL.gold, SANS, 'left', true);
  battle.log.slice(-3).forEach((line, i) => {
    text(c, line.length > 58 ? line.slice(0, 57) + '…' : line, PANEL_X + 14, 668 + i * 15, 11.5,
      i === 2 ? PAL.text : PAL.faint);
  });
}

// ---------------- screens ----------------
function drawTitle(c, view) {
  const { frame } = view;
  drawHeader(c, view.campaign, null, frame);
  // lighthouse scene
  const lx = 1010;
  c.fillStyle = 'rgba(242,181,68,0.10)';
  c.beginPath(); c.moveTo(lx, 150); c.lineTo(180, 330); c.lineTo(180, 470); c.closePath(); c.fill();
  c.fillStyle = '#e8ddc4'; c.fillRect(lx - 34, 170, 68, 330);
  c.fillStyle = '#c24b42';
  [210, 300, 390].forEach(y => c.fillRect(lx - 34, y, 68, 42));
  c.fillStyle = '#10222e'; c.fillRect(lx - 42, 138, 84, 34);
  const gl = 0.7 + Math.sin(frame / 14) * 0.3;
  c.fillStyle = `rgba(255,217,77,${gl})`; c.beginPath(); c.arc(lx, 155, 15, 0, 7); c.fill();
  c.fillStyle = '#31424e'; c.beginPath(); c.moveTo(lx - 90, 560); c.lineTo(lx + 100, 560); c.lineTo(lx + 40, 500); c.lineTo(lx - 40, 500); c.fill();
  text(c, 'TIDEWARDENS', 90, 190, 74, PAL.paper, SERIF, 'left', true);
  wrap(c, 'Five wardens. Three sinking maps. One drowned bell. Move on the blue tiles, mark what must die, shove the rest into deep water — and never end a turn in the shallows when the forecast says FLOOD.',
    94, 232, 640, 17, PAL.foam, 24);
  const feats = ['🗺 3 maps · rout, silence 3 tide-bells, kill the Bell',
    '⚔ 5 wardens × 3 abilities · 6 drowned kinds · 8 relics',
    '🌊 a tide that floods on schedule — positioning is survival',
    '🎯 damage preview with every modifier, misses explained'];
  feats.forEach((f, i) => text(c, f, 94, 330 + i * 30, 15.5, PAL.text));
  text(c, 'CHOOSE YOUR WATCH', 94, 462, 14, PAL.gold, SANS, 'left', true);
  ['story', 'warden', 'drowned'].forEach((d, i) => {
    const r = difficultyRect(i);
    c.fillStyle = d === 'warden' ? 'rgba(242,181,68,0.28)' : 'rgba(255,255,255,0.08)';
    rr(c, r.x, r.y, r.w, r.h, 12); c.fill();
    c.strokeStyle = d === 'warden' ? PAL.gold : 'rgba(191,232,226,0.4)'; c.lineWidth = 2; c.stroke();
    text(c, d.toUpperCase(), r.x + r.w / 2, r.y + 36, 20, PAL.paper, SERIF, 'center', true);
    wrap(c, { story: 'Learn the tide. Enemies hit softer.', warden: 'The intended fight.', drowned: 'Read every forecast, or drown.' }[d],
      r.x + 16, r.y + 60, r.w - 32, 12, PAL.dim, 15);
  });
  text(c, 'Mouse + keyboard · 1/2/3 abilities · Space end turn · U undo · M mute', 94, 610, 13, PAL.faint);
}

function drawRelics(c, view) {
  const { campaign, frame } = view;
  drawHeader(c, campaign, campaign.battle, frame);
  c.fillStyle = 'rgba(5,20,30,0.82)'; c.fillRect(0, 100, W, H - 100);
  text(c, 'THE MAP IS QUIET. CHOOSE A RELIC.', W / 2, 185, 36, PAL.paper, SERIF, 'center', true);
  text(c, 'One of three. It stays with the wardens for the rest of the campaign.', W / 2, 218, 16, PAL.foam, SANS, 'center');
  campaign.relicChoices.forEach((id, i) => {
    const relic = RELICS.find(r => r.id === id), r = relicRect(i);
    const hot = view.hover && view.hover.x >= r.x && view.hover.x <= r.x + r.w && view.hover.y >= r.y && view.hover.y <= r.y + r.h;
    c.fillStyle = hot ? 'rgba(242,181,68,0.30)' : 'rgba(13,46,62,0.95)';
    rr(c, r.x, r.y, r.w, r.h, 16); c.fill();
    c.strokeStyle = hot ? PAL.gold : PAL.panelLine; c.lineWidth = hot ? 3.4 : 1.8; c.stroke();
    text(c, relic.icon, r.x + r.w / 2, r.y + 105, 64, PAL.paper, SANS, 'center');
    text(c, relic.name, r.x + r.w / 2, r.y + 160, 25, PAL.paper, SERIF, 'center', true);
    wrap(c, relic.desc, r.x + 26, r.y + 196, r.w - 52, 15, PAL.dim, 21);
    text(c, `press ${i + 1}`, r.x + r.w / 2, r.y + r.h - 24, 13, PAL.faint, SANS, 'center');
  });
  text(c, `Wardens mend between maps. Next: ${campaign.mapIdx + 2 <= 3 ? 'map ' + (campaign.mapIdx + 2) + ' of 3' : ''}`,
    W / 2, 610, 15, PAL.dim, SANS, 'center');
}

function drawEnd(c, view, won) {
  const { campaign, frame } = view;
  c.fillStyle = won ? 'rgba(8,40,44,0.78)' : 'rgba(40,10,14,0.80)';
  c.fillRect(0, 100, W, H - 100);
  text(c, won ? '🔔 THE BELL IS SILENT' : '🌊 THE TIDE TAKES THE LIGHT', W / 2, 250, 48, PAL.paper, SERIF, 'center', true);
  wrap(c, won
    ? 'Dawn comes up over a quiet sea. The lighthouse still stands, and five names go into the keeper\'s book in gold ink.'
    : 'The lamp gutters, the shallows close over the stones, and something below begins, patiently, to toll again.',
    W / 2 - 330, 292, 660, 16, PAL.foam, 23);
  const stats = [
    ['Maps cleared', won ? '3 / 3' : `${campaign.mapIdx} / 3`],
    ['Drowned put down', String(campaign.kills)],
    ['Rounds fought', String(campaign.roundsTotal)],
    ['Wardens lost', String(campaign.wardensLost)],
    ['Relics carried', campaign.relics.map(id => RELICS.find(r => r.id === id)?.name).join(', ') || 'none'],
    ['Watch', campaign.difficulty.toUpperCase()],
  ];
  stats.forEach(([k, v], i) => {
    const x = 380 + (i % 2) * 300, y = 380 + Math.floor(i / 2) * 46;
    text(c, k, x, y, 13, PAL.dim, SANS, 'left', true);
    text(c, v, x, y + 24, 19, PAL.paper, SERIF, 'left', true);
  });
  const r = againRect();
  c.fillStyle = PAL.gold; rr(c, r.x, r.y, r.w, r.h, 12); c.fill();
  text(c, '↻ PLAY AGAIN', r.x + r.w / 2, r.y + 35, 18, '#10222e', SANS, 'center', true);
  void frame;
}

// ---------------- main draw ----------------
export function draw(c, view) {
  const { campaign, battle, frame } = view;
  if (campaign.phase === 'title') { drawTitle(c, view); return; }
  drawHeader(c, campaign, battle, frame);
  if (!battle) return;
  // board frame
  c.fillStyle = 'rgba(5,22,32,0.9)';
  rr(c, BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, 14); c.fill();
  c.strokeStyle = PAL.panelLine; c.lineWidth = 2; c.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(c, battle, x, y, frame);

  const active = activeUnit(battle);
  // move overlay (blue, translucent — board stays readable)
  if (view.moveTiles) for (const k of view.moveTiles.keys()) {
    const [x, y] = k.split(',').map(Number), { x: px, y: py } = tilePx(x, y);
    c.fillStyle = 'rgba(38,140,255,0.36)'; c.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    c.fillStyle = 'rgba(220,245,255,0.9)';
    c.beginPath(); c.arc(px + 32, py + 32, 4, 0, 7); c.fill();
  }
  // ability range: red outline only, never a wash over the board
  if (view.rangeTiles) for (const t of view.rangeTiles) {
    const { x: px, y: py } = tilePx(t.x, t.y);
    c.strokeStyle = 'rgba(255,72,50,0.55)'; c.lineWidth = 2;
    c.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
  }
  if (view.pathTiles && view.pathTiles.length) {
    c.strokeStyle = '#ffffff'; c.lineWidth = 3.4; c.setLineDash([7, 6]); c.beginPath();
    c.moveTo(BX + active.x * TILE + 32, BY + active.y * TILE + 32);
    for (const p of view.pathTiles) c.lineTo(BX + p.x * TILE + 32, BY + p.y * TILE + 32);
    c.stroke(); c.setLineDash([]);
  }
  // intent arrows from enemies to their forecast target
  for (const u of battle.units) {
    if (!u.alive || u.side !== 'enemy' || !u.intent || u.acted) continue;
    const target = battle.units.find(w => w.id === u.intent.targetId && w.alive);
    if (!target) continue;
    const a = tilePx(u.x, u.y), b = tilePx(target.x, target.y);
    c.strokeStyle = 'rgba(255,150,80,0.40)'; c.lineWidth = 2.4; c.setLineDash([5, 7]);
    c.beginPath(); c.moveTo(a.x + 32, a.y + 20); c.lineTo(b.x + 32, b.y + 20); c.stroke(); c.setLineDash([]);
    text(c, '➤', b.x + 32, b.y + 16, 14, 'rgba(255,170,100,0.95)', SANS, 'center', true);
  }
  for (const p of battle.props) if (p.alive) drawProp(c, p, frame);
  const sorted = battle.units.filter(u => u.alive).slice().sort((a, b) => a.py - b.py);
  for (const u of sorted) drawUnit(c, battle, u, frame, active && u.id === active.id);
  // hover reticle
  if (view.hoverTile) {
    const { x: px, y: py } = tilePx(view.hoverTile.x, view.hoverTile.y);
    c.strokeStyle = '#ffffff'; c.lineWidth = 2.6;
    const L = 14;
    [[px + 3, py + 3, 1, 1], [px + TILE - 3, py + 3, -1, 1], [px + 3, py + TILE - 3, 1, -1], [px + TILE - 3, py + TILE - 3, -1, -1]]
      .forEach(([x, y, sx, sy]) => {
        c.beginPath(); c.moveTo(x + sx * L, y); c.lineTo(x, y); c.lineTo(x, y + sy * L); c.stroke();
      });
  }
  // beams (lightning / harpoon lines)
  for (const beam of battle.beams) {
    c.strokeStyle = beam.color; c.lineWidth = 3.4; c.beginPath();
    beam.points.forEach((p, i) => {
      const px = BX + p.x * TILE + 32, py = BY + p.y * TILE + 28;
      if (i === 0) c.moveTo(px, py);
      else {
        const prev = beam.points[i - 1];
        const mx = BX + (prev.x + p.x) / 2 * TILE + 32, my = BY + (prev.y + p.y) / 2 * TILE + 28;
        c.lineTo(mx + Math.sin(frame + i * 9) * 9, my - 12); c.lineTo(px, py);
      }
    });
    c.stroke();
  }
  // floaters
  for (const f of battle.floaters) {
    const px = BX + f.x * TILE + 32, py = BY + f.y * TILE + 8 - f.t * 0.9;
    c.globalAlpha = clamp(1 - f.t / 70, 0, 1);
    text(c, f.text, px, py, f.big ? 24 : 17, f.color, SERIF, 'center', true);
    c.globalAlpha = 1;
  }
  // objective strip under the board
  const enemiesLeft = battle.units.filter(u => u.alive && u.side === 'enemy').length;
  const bellsLeft = battle.props.filter(p => p.alive).length;
  c.fillStyle = 'rgba(10,32,44,0.92)'; rr(c, BX - 10, BY + ROWS * TILE + 22, COLS * TILE + 20, 52, 10); c.fill();
  c.strokeStyle = PAL.panelLine; c.lineWidth = 1.4; c.stroke();
  text(c, `🎯 ${battle.map.objective}`, BX + 8, BY + ROWS * TILE + 46, 15, PAL.paper, SANS, 'left', true);
  text(c, `drowned left: ${enemiesLeft}${bellsLeft ? ` · tide-bells: ${bellsLeft}` : ''} · wardens standing: ${battle.units.filter(u => u.alive && u.side === 'ally').length}/5`,
    BX + 8, BY + ROWS * TILE + 67, 13, PAL.dim);
  const nextFlood = tideLevel(battle, battle.round + 1) === 2;
  if (nextFlood) text(c, '🌊 FLOOD NEXT ROUND — leave the shallows!', BX + COLS * TILE - 2, BY + ROWS * TILE + 52, 15, '#ffb347', SANS, 'right', true);

  drawPanel(c, view);

  if (battle.bannerT > 0 && campaign.phase === 'play') {
    c.globalAlpha = clamp(battle.bannerT / 40, 0, 1);
    c.fillStyle = 'rgba(5,22,32,0.72)'; c.fillRect(0, 300, COLS * TILE + 56, 96);
    text(c, battle.banner, (COLS * TILE + 56) / 2, 348, 38, PAL.paper, SERIF, 'center', true);
    text(c, battle.map.intro, (COLS * TILE + 56) / 2, 378, 16, PAL.foam, SERIF, 'center');
    c.globalAlpha = 1;
  }
  if (campaign.phase === 'relic') drawRelics(c, view);
  if (campaign.phase === 'victory') drawEnd(c, view, true);
  if (campaign.phase === 'defeat') drawEnd(c, view, false);
  void key; void terrainAt;
}
