// SECOND LESSON — canvas renderer. Board left, panel right, initiative
// ribbon across the top. Range overlays are translucent with a solid border
// so they never hide the board. Buttons drawn here are registered on the
// view for main.js hit-testing.
import { W, H, TERRAIN, adaptMult, initiativeRibbon, activeUnit, objectiveText, relayTile } from './engine.js';
import { TYPES, TYPE_META, STATUSES, CLASSES } from './data-classes.js';
import { BIOMES } from './data-biomes.js';

export const VIEW_W = 1280, VIEW_H = 720;
export const BOARD = { x: 14, y: 92, tile: 72 };
BOARD.w = W * BOARD.tile; BOARD.h = H * BOARD.tile;
export const PANEL = { x: 822, y: 64, w: 444, h: 642 };
const INK = '#f2ead8', DIM = '#b8b0a0', PANEL_BG = '#23202b', GOLD = '#ffd94d';
export const tileCenter = (x, y) => ({ px: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  py: BOARD.y + y * BOARD.tile + BOARD.tile / 2 });
export function tileAtPixel(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile), y = Math.floor((py - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < W && y < H ? { x, y } : null;
}
const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 974634) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0; return ((h ^ (h >> 16)) >>> 0) / 4294967295; };
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(ctx, s, x, y, size = 14, color = INK, align = 'left', weight = 600) {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
function button(ctx, view, id, x, y, w, h, label, opts = {}) {
  view.buttons.push({ id, x, y, w, h, disabled: !!opts.disabled });
  rr(ctx, x, y, w, h, 8);
  ctx.fillStyle = opts.disabled ? '#37333f' : opts.primary ? '#8a6a1e' : opts.active ? '#4d5e7a' : '#3a3646';
  ctx.fill(); ctx.strokeStyle = opts.primary ? GOLD : '#5e5870'; ctx.lineWidth = opts.primary ? 2 : 1; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 14, opts.disabled ? DIM : INK, 'center', 700);
}

export function draw(ctx, view) {
  view.buttons = [];
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#191622'); g.addColorStop(1, '#100e16');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (view.screen === 'campaign') drawCampaign(ctx, view);
  else drawBattle(ctx, view);
  if (view.help) drawHelp(ctx, view);
}
function drawTopBar(ctx, view) {
  const s = view.state;
  text(ctx, 'SECOND LESSON', 16, 24, 27, GOLD, 'left', 900);
  text(ctx, 'every hit teaches the enemy — rotate your types', 17, 50, 12.5, DIM);
  // initiative ribbon: next ~10 activations
  const ribbon = initiativeRibbon(s, 10);
  text(ctx, 'TURN ORDER', 318, 13, 10, DIM, 'left', 800);
  ribbon.forEach((u, i) => {
    const x = 318 + i * 43, y = 20, active = i === 0;
    rr(ctx, x, y, 40, 40, 7);
    ctx.fillStyle = active ? '#4d4266' : '#2a2735'; ctx.fill();
    ctx.strokeStyle = u.side === 'player' ? GOLD : '#ff6a6a'; ctx.lineWidth = active ? 3 : 1.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 20, y + 16, 11, 0, 7); ctx.fillStyle = u.color; ctx.fill();
    text(ctx, u.glyph.toUpperCase(), x + 20, y + 17, 12, '#16131e', 'center', 900);
    ctx.fillStyle = '#16131e'; ctx.fillRect(x + 4, y + 31, 32, 5);
    ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#7ad67a' : '#ff6a6a';
    ctx.fillRect(x + 4, y + 31, 32 * Math.max(0, u.hp / u.maxHp), 5);
  });
  text(ctx, `Round ${s.round}`, 812, 30, 16, INK, 'right', 800);
  text(ctx, s.fieldName, 812, 78, 12, DIM, 'right', 700);
}
function drawTerrain(ctx, view) {
  const s = view.state, b = BIOMES[s.biome], t = BOARD.tile;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = BOARD.x + x * t, py = BOARD.y + y * t, ch = s.grid[y][x];
    ctx.fillStyle = (x + y) % 2 ? b.ground : b.alt;
    if (ch === '~') ctx.fillStyle = b.water;
    if (ch === 'H') ctx.fillStyle = b.hill;
    ctx.fillRect(px, py, t, t);
    // ground speckle
    ctx.fillStyle = 'rgba(0,0,0,0.13)';
    for (let i = 0; i < 3; i++) ctx.fillRect(px + 6 + hash(x, y, i) * 58, py + 6 + hash(y, x, i + 9) * 58, 4, 3);
    if (ch === 'F') { // pine cluster = cover
      for (const [ox, oy, sc] of [[20, 44, 1], [46, 40, 0.8], [34, 56, 0.65]]) {
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath();
        ctx.ellipse(px + ox, py + oy + 8, 13 * sc, 4, 0, 0, 7); ctx.fill();
        ctx.fillStyle = b.forest; ctx.beginPath();
        ctx.moveTo(px + ox, py + oy - 30 * sc); ctx.lineTo(px + ox - 13 * sc, py + oy + 8);
        ctx.lineTo(px + ox + 13 * sc, py + oy + 8); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath();
        ctx.moveTo(px + ox, py + oy - 30 * sc); ctx.lineTo(px + ox - 6 * sc, py + oy - 4);
        ctx.lineTo(px + ox + 2 * sc, py + oy - 4); ctx.closePath(); ctx.fill();
      }
    } else if (ch === 'H') { // contour rings + peak mark
      ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 2;
      for (const r of [26, 18, 10]) { ctx.beginPath(); ctx.ellipse(px + 36, py + 40, r, r * 0.62, 0, 0, 7); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath();
      ctx.moveTo(px + 36, py + 14); ctx.lineTo(px + 28, py + 28); ctx.lineTo(px + 44, py + 28); ctx.closePath(); ctx.fill();
    } else if (ch === '~') { // waves
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) { ctx.beginPath();
        const wy = py + 18 + i * 18, wx = px + 10 + hash(x, y, i) * 16;
        ctx.arc(wx, wy, 9, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
        ctx.beginPath(); ctx.arc(wx + 26, wy, 9, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); }
    } else if (ch === '#') { // ruin wall blocks
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(px + 6, py + 52, 62, 10);
      ctx.fillStyle = b.wall; rr(ctx, px + 7, py + 12, 58, 46, 4); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(px + 7, py + 12, 58, 9);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px + 7, py + 35); ctx.lineTo(px + 65, py + 35);
      ctx.moveTo(px + 36, py + 12); ctx.lineTo(px + 36, py + 35);
      ctx.moveTo(px + 22, py + 35); ctx.lineTo(px + 22, py + 58);
      ctx.moveTo(px + 50, py + 35); ctx.lineTo(px + 50, py + 58); ctx.stroke();
    } else if (ch === '+') { // shrine
      const pulse = 0.6 + 0.4 * Math.sin(view.time / 400 + x);
      ctx.fillStyle = `rgba(255,217,77,${0.16 * pulse})`;
      ctx.beginPath(); ctx.arc(px + 36, py + 38, 27, 0, 7); ctx.fill();
      ctx.fillStyle = '#e8e2d0'; rr(ctx, px + 27, py + 22, 18, 34, 3); ctx.fill();
      ctx.fillStyle = GOLD; ctx.fillRect(px + 33, py + 27, 6, 20); ctx.fillRect(px + 28, py + 32, 16, 6);
      text(ctx, 'SHRINE +3', px + 36, py + 65, 9, '#fff2c8', 'center', 800);
    } else if (ch === 'R') { // relay
      const pulse = 0.6 + 0.4 * Math.sin(view.time / 350);
      ctx.strokeStyle = `rgba(255,217,77,${pulse})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(px + 36, py + 36, 26, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(px + 36, py + 36, 16, 0, 7); ctx.stroke();
      ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(px + 36, py + 36, 6, 0, 7); ctx.fill();
      text(ctx, 'RELAY', px + 36, py + 66, 10, GOLD, 'center', 900);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, t - 1, t - 1);
  }
  ctx.strokeStyle = 'rgba(255,217,77,0.5)'; ctx.lineWidth = 2;
  ctx.strokeRect(BOARD.x - 1, BOARD.y - 1, BOARD.w + 2, BOARD.h + 2);
}
function drawOverlays(ctx, view) {
  const t = BOARD.tile;
  const paint = (tiles, fill, border) => { for (const { x, y } of tiles) {
    const px = BOARD.x + x * t, py = BOARD.y + y * t;
    ctx.fillStyle = fill; ctx.fillRect(px + 2, py + 2, t - 4, t - 4);
    ctx.strokeStyle = border; ctx.lineWidth = 2; ctx.strokeRect(px + 3, py + 3, t - 6, t - 6); } };
  if (view.moveTiles?.length) paint(view.moveTiles, 'rgba(94,200,232,0.30)', 'rgba(160,230,255,0.95)');
  if (view.rangeTiles?.length) {
    const c = TYPE_META[view.ability?.type]?.color || '#ff6a6a';
    paint(view.rangeTiles, c + '38', c);
  }
  if (view.blastTiles?.length) paint(view.blastTiles, 'rgba(255,90,60,0.45)', '#ffb03c');
  if (view.pathTiles?.length) { ctx.fillStyle = '#fff';
    for (const { x, y } of view.pathTiles) { const c = tileCenter(x, y);
      ctx.beginPath(); ctx.arc(c.px, c.py, 4, 0, 7); ctx.fill(); } }
  const cur = view.hover || view.cursor;
  if (cur) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.strokeRect(BOARD.x + cur.x * t + 1, BOARD.y + cur.y * t + 1, t - 2, t - 2); }
}
function drawSilhouette(ctx, u, cx, cy, r) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(u.facing, 1);
  ctx.fillStyle = u.color; ctx.strokeStyle = u.color;
  const s = u.shape;
  ctx.beginPath();
  if (s === 'spear') { ctx.lineWidth = 4; ctx.moveTo(-r * 0.7, r * 0.9); ctx.lineTo(r * 0.95, -r * 1.15); ctx.stroke();
    ctx.moveTo(r * 0.95, -r * 1.45); ctx.lineTo(r * 0.62, -r * 1.0); ctx.lineTo(r * 1.18, -r * 0.92); ctx.closePath(); ctx.fill(); }
  else if (s === 'flame') { ctx.moveTo(0, -r * 1.55); ctx.quadraticCurveTo(r * 0.85, -r * 0.7, r * 0.55, -r * 0.1);
    ctx.quadraticCurveTo(0, r * 0.25, -r * 0.55, -r * 0.1); ctx.quadraticCurveTo(-r * 0.8, -r * 0.75, 0, -r * 1.55); ctx.fill(); }
  else if (s === 'crystal') { ctx.moveTo(0, -r * 1.6); ctx.lineTo(r * 0.55, -r * 0.55); ctx.lineTo(0, -r * 0.05);
    ctx.lineTo(-r * 0.55, -r * 0.55); ctx.closePath(); ctx.fill(); }
  else if (s === 'bolt') { ctx.moveTo(r * 0.35, -r * 1.6); ctx.lineTo(-r * 0.45, -r * 0.55); ctx.lineTo(r * 0.05, -r * 0.55);
    ctx.lineTo(-r * 0.35, r * 0.15); ctx.lineTo(r * 0.6, -r * 0.8); ctx.lineTo(r * 0.08, -r * 0.8); ctx.closePath(); ctx.fill(); }
  else if (s === 'shield') { ctx.moveTo(0, -r * 1.5); ctx.lineTo(r * 0.85, -r * 1.15); ctx.lineTo(r * 0.8, -r * 0.2);
    ctx.quadraticCurveTo(r * 0.4, r * 0.35, 0, r * 0.55); ctx.quadraticCurveTo(-r * 0.4, r * 0.35, -r * 0.8, -r * 0.2);
    ctx.lineTo(-r * 0.85, -r * 1.15); ctx.closePath(); ctx.fill(); }
  else if (s === 'cross') { ctx.fillRect(-r * 0.22, -r * 1.55, r * 0.44, r * 1.25); ctx.fillRect(-r * 0.62, -r * 1.18, r * 1.24, r * 0.42); }
  else if (s === 'bomb') { ctx.arc(0, -r * 0.55, r * 0.62, 0, 7); ctx.fill();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -r * 1.15); ctx.quadraticCurveTo(r * 0.5, -r * 1.5, r * 0.75, -r * 1.3); ctx.stroke();
    ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(r * 0.78, -r * 1.3, 4, 0, 7); ctx.fill(); }
  else if (s === 'bow') { ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(-r * 0.25, -r * 0.55, r * 0.95, -1.15, 1.15); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); const a = 1.15;
    ctx.moveTo(-r * 0.25 + Math.cos(-a) * r * 0.95, -r * 0.55 + Math.sin(-a) * r * 0.95);
    ctx.lineTo(-r * 0.25 + Math.cos(a) * r * 0.95, -r * 0.55 + Math.sin(a) * r * 0.95); ctx.stroke(); }
  else if (s === 'hound') { ctx.ellipse(0, -r * 0.45, r * 1.0, r * 0.55, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(r * 0.55, -r * 0.8); ctx.lineTo(r * 0.75, -r * 1.35); ctx.lineTo(r * 1.0, -r * 0.75); ctx.closePath(); ctx.fill(); }
  else if (s === 'shell') { ctx.arc(0, -r * 0.1, r * 1.0, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.65, Math.PI, 0); ctx.stroke(); }
  else if (s === 'crown') { ctx.moveTo(-r * 0.8, -r * 0.75); ctx.lineTo(-r * 0.8, -r * 1.4); ctx.lineTo(-r * 0.3, -r * 1.0);
    ctx.lineTo(0, -r * 1.55); ctx.lineTo(r * 0.3, -r * 1.0); ctx.lineTo(r * 0.8, -r * 1.4); ctx.lineTo(r * 0.8, -r * 0.75);
    ctx.closePath(); ctx.fill(); }
  else { ctx.ellipse(0, -r * 0.5, r * 0.85, r * 0.75, 0, 0, 7); ctx.fill(); } // blob
  ctx.restore();
}
function drawUnits(ctx, view) {
  const s = view.state, active = activeUnit(s);
  const units = s.units.filter(u => u.alive).slice().sort((a, b) => a.y - b.y);
  for (const u of units) {
    const pos = view.animPos?.get(u.id);
    const c = pos || tileCenter(u.x, u.y);
    const cx = c.px, cy = c.py + 8, r = 21;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 24, 7, 0, 0, 7); ctx.fill();
    if (u === active && !s.over) { // bouncing chevron + ring
      const bob = Math.sin(view.time / 220) * 3;
      ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.beginPath();
      ctx.ellipse(cx, cy + 20, 27, 9, 0, 0, 7); ctx.stroke();
      ctx.fillStyle = GOLD; ctx.beginPath();
      ctx.moveTo(cx - 9, cy - 52 + bob); ctx.lineTo(cx + 9, cy - 52 + bob); ctx.lineTo(cx, cy - 40 + bob);
      ctx.closePath(); ctx.fill();
    }
    if (view.selected === u && u !== active) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(cx, cy + 20, 26, 8, 0, 0, 7); ctx.stroke(); }
    drawSilhouette(ctx, u, cx, cy - 4, r);
    const grad = ctx.createRadialGradient(cx - 7, cy - 12, 4, cx, cy, r + 4);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.25, u.color); grad.addColorStop(1, '#2a2438');
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = grad; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = u.side === 'player' ? GOLD : '#ff6a6a'; ctx.stroke();
    if (u.shield > 0) { ctx.strokeStyle = 'rgba(159,216,255,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, r + 5, -2.4, 0.6); ctx.stroke(); }
    text(ctx, u.glyph.toUpperCase(), cx, cy + 1, 19, '#16131e', 'center', 900);
    // HP bar
    const bw = 46;
    ctx.fillStyle = 'rgba(10,8,16,0.85)'; rr(ctx, cx - bw / 2 - 1, cy + 23, bw + 2, 9, 3); ctx.fill();
    ctx.fillStyle = u.hp / u.maxHp > 0.5 ? '#7ad67a' : u.hp / u.maxHp > 0.25 ? '#ffb03c' : '#ff6a6a';
    ctx.fillRect(cx - bw / 2, cy + 24.5, bw * Math.max(0, u.hp / u.maxHp), 6);
    text(ctx, `${u.hp}`, cx + bw / 2 + 9, cy + 28, 11, '#fff', 'left', 800);
    // status badges
    const sts = Object.keys(u.status);
    sts.forEach((st, i) => { const bx = cx + 16 + i * 15, by = cy - 24;
      ctx.beginPath(); ctx.arc(bx, by, 7.5, 0, 7);
      ctx.fillStyle = STATUSES[st]?.color || '#fff'; ctx.fill();
      ctx.strokeStyle = '#16131e'; ctx.lineWidth = 1.5; ctx.stroke();
      text(ctx, STATUSES[st]?.glyph || '?', bx, by + 0.5, 10, '#16131e', 'center', 900); });
    if (u.isCaptain) text(ctx, 'CAPTAIN', cx, cy - 40, 10, GOLD, 'center', 900);
  }
}
function drawFloaters(ctx, view) {
  for (const f of view.floaters || []) {
    const c = tileCenter(f.x, f.y);
    const rise = f.t * 46, alpha = 1 - Math.max(0, f.t - 0.55) / 0.45;
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.font = `900 ${f.big ? 24 : 17}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,8,16,0.9)';
    const label = f.text, y = c.py - 26 - rise;
    ctx.strokeText(label, c.px, y); ctx.fillStyle = f.color || '#fff'; ctx.fillText(label, c.px, y);
    ctx.globalAlpha = 1;
  }
}
function adaptBlock(ctx, view, side, x, y, w, title) {
  const s = view.state;
  text(ctx, title, x, y, 12.5, side === 'enemy' ? '#ff9a9a' : '#ffe9a8', 'left', 900);
  TYPES.forEach((type, i) => {
    const ry = y + 20 + i * 23, meta = TYPE_META[type], stacks = s.adapt[side][type];
    const pulse = view.adaptPulse?.side === side && view.adaptPulse?.type === type;
    ctx.beginPath(); ctx.arc(x + 7, ry, 6, 0, 7); ctx.fillStyle = meta.color; ctx.fill();
    text(ctx, meta.label, x + 18, ry, 12.5, INK, 'left', 700);
    for (let p = 0; p < 6; p++) { const px = x + 66 + p * 17;
      rr(ctx, px, ry - 7, 14, 14, 3);
      ctx.fillStyle = p < stacks ? meta.color : '#37333f'; ctx.fill();
      if (pulse && p === stacks - 1) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); } }
    text(ctx, 'x' + adaptMult(stacks).toFixed(2), x + w, ry, 13,
      stacks >= 4 ? '#ff8a8a' : stacks >= 2 ? '#ffb03c' : DIM, 'right', 900);
  });
}
function drawPanel(ctx, view) {
  const s = view.state, P = PANEL;
  rr(ctx, P.x, P.y, P.w, P.h, 12); ctx.fillStyle = PANEL_BG; ctx.fill();
  ctx.strokeStyle = '#45405a'; ctx.lineWidth = 1.5; ctx.stroke();
  let y = P.y + 22;
  text(ctx, objectiveText(s), P.x + 16, y, 15, GOLD, 'left', 800); y += 20;
  text(ctx, view.modeLabel || 'Campaign battle — rotate your damage types.', P.x + 16, y, 12, DIM); y += 16;
  ctx.strokeStyle = '#45405a'; ctx.beginPath(); ctx.moveTo(P.x + 14, y); ctx.lineTo(P.x + P.w - 14, y); ctx.stroke(); y += 18;
  text(ctx, 'ADAPTATION — they learn every hit', P.x + 16, y, 14, INK, 'left', 900); y += 8;
  adaptBlock(ctx, view, 'enemy', P.x + 16, y + 12, 200, 'ENEMY vs your types');
  adaptBlock(ctx, view, 'player', P.x + 232, y + 12, 196, 'YOU vs their types');
  y += 128;
  ctx.strokeStyle = '#45405a'; ctx.beginPath(); ctx.moveTo(P.x + 14, y); ctx.lineTo(P.x + P.w - 14, y); ctx.stroke(); y += 14;
  // selected / active unit card + ability buttons
  const u = view.selected || activeUnit(s);
  if (u) {
    ctx.beginPath(); ctx.arc(P.x + 34, y + 16, 17, 0, 7); ctx.fillStyle = u.color; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = u.side === 'player' ? GOLD : '#ff6a6a'; ctx.stroke();
    text(ctx, u.glyph.toUpperCase(), P.x + 34, y + 17, 16, '#16131e', 'center', 900);
    text(ctx, u.name + (u.isCaptain ? ' (Captain)' : ''), P.x + 60, y + 8, 17, INK, 'left', 900);
    const sts = Object.entries(u.status).map(([k, v]) => `${STATUSES[k]?.label} ${v}`).join(' · ');
    text(ctx, `HP ${u.hp}/${u.maxHp}${u.shield ? ' +' + u.shield + ' shield' : ''} · move ${u.move} · speed ${u.speed}` +
      (u === activeUnit(s) ? ` · AP ${u.ap}` : '') + (sts ? ' · ' + sts : ''), P.x + 60, y + 28, 12.5, DIM);
    y += 44;
    const canAct = u.side === 'player' && u === activeUnit(s) && !u.acted && !s.over;
    u.abilities.forEach((a, i) => {
      const cd = u.cooldowns[a.id] || 0;
      const meta = TYPE_META[a.type];
      const by = y + i * 40;
      view.buttons.push({ id: 'ability:' + i, x: P.x + 14, y: by, w: P.w - 28, h: 36,
        disabled: !canAct || cd > 0 });
      rr(ctx, P.x + 14, by, P.w - 28, 36, 8);
      ctx.fillStyle = view.ability === a ? '#4d4266' : '#322e40'; ctx.fill();
      ctx.strokeStyle = view.ability === a ? GOLD : meta.color; ctx.lineWidth = view.ability === a ? 2.5 : 1.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(P.x + 34, by + 18, 10, 0, 7); ctx.fillStyle = meta.color; ctx.fill();
      text(ctx, meta.glyph, P.x + 34, by + 19, 12, '#16131e', 'center', 900);
      text(ctx, `${i + 1}. ${a.name}`, P.x + 52, by + 12, 14.5, INK, 'left', 800);
      const detail = a.heal ? `heal ${a.heal}` : a.shield ? `shield ${a.shield}` :
        `${a.dmg[0]}-${a.dmg[1]} ${a.type} · hit ${a.hit}%`;
      text(ctx, `${detail} · range ${a.range[0]}-${a.range[1]} · ${a.shape}` +
        (a.status ? ' · ' + a.status : '') + (cd ? ` · CD ${cd}` : a.cd ? ` · cd ${a.cd}` : ''),
        P.x + 52, by + 27, 11.5, DIM);
    });
    y += u.abilities.length * 40 + 6;
  }
  // damage preview or log
  if (view.preview && view.previewTarget) {
    const p = view.preview, t = view.previewTarget;
    rr(ctx, P.x + 14, y, P.w - 28, 104, 9); ctx.fillStyle = '#2e2438'; ctx.fill();
    ctx.strokeStyle = TYPE_META[p.type].color; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, `${view.ability?.name || 'Attack'} → ${t.name}`, P.x + 28, y + 17, 15, INK, 'left', 900);
    text(ctx, `${TYPE_META[p.type].label} vs adapted ${p.stacks}: x${p.mult.toFixed(2)}`,
      P.x + 28, y + 40, 16, p.stacks >= 3 ? '#ff8a8a' : GOLD, 'left', 900);
    text(ctx, `Hit ${p.hit}% · damage ${p.dmgMin}-${p.dmgMax} · expected ${p.expected}` +
      (t.hp <= p.dmgMax ? ' · LETHAL' : ''), P.x + 28, y + 62, 13.5, INK);
    const notes = [...p.mods, p.counter ? `counter: ${p.counter.dmg} ${p.counter.type} at ${p.counter.hit}%` : 'no counter']
      .join(' · ');
    text(ctx, notes, P.x + 28, y + 82, 12, p.counter ? '#ff9a9a' : DIM);
    text(ctx, 'click target to confirm · Esc cancels', P.x + P.w - 28, y + 17, 11, DIM, 'right');
    y += 112;
  } else {
    const lines = s.log.slice(-4);
    lines.forEach((line, i) => text(ctx, line.length > 62 ? line.slice(0, 61) + '…' : line,
      P.x + 16, y + 8 + i * 17, 12, i === lines.length - 1 ? INK : DIM));
    // rotation advisor: the freshest type against the enemy right now
    const fresh = TYPES.slice().sort((a, b) => s.adapt.enemy[a] - s.adapt.enemy[b])[0];
    const spent = TYPES.slice().sort((a, b) => s.adapt.enemy[b] - s.adapt.enemy[a])[0];
    rr(ctx, P.x + 14, y + 76, P.w - 28, 34, 8); ctx.fillStyle = '#2a2f26'; ctx.fill();
    ctx.strokeStyle = TYPE_META[fresh].color; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, `Freshest: ${TYPE_META[fresh].label} x${adaptMult(s.adapt.enemy[fresh]).toFixed(2)}` +
      ` · most spent: ${TYPE_META[spent].label} x${adaptMult(s.adapt.enemy[spent]).toFixed(2)} — rotate!`,
      P.x + 28, y + 93, 13, INK, 'left', 800);
    y += 118;
  }
  const active = activeUnit(s);
  const playerTurn = active?.side === 'player' && !s.over;
  button(ctx, view, 'end', P.x + 14, P.y + P.h - 96, 200, 40,
    playerTurn ? 'End Activation (Space)' : s.over ? 'Battle over' : 'Enemy is acting…',
    { primary: playerTurn, disabled: !playerTurn, size: 14 });
  button(ctx, view, 'undoMove', P.x + 226, P.y + P.h - 96, 96, 40, 'Undo move',
    { disabled: !view.canUndo, size: 13 });
  button(ctx, view, 'help', P.x + 334, P.y + P.h - 96, 96, 40, 'Help (H)', { size: 13 });
  button(ctx, view, 'campaign', P.x + 14, P.y + P.h - 48, 132, 36, 'Campaign', { size: 13 });
  button(ctx, view, 'quick', P.x + 156, P.y + P.h - 48, 132, 36, 'Quick battle', { size: 13 });
  button(ctx, view, 'mute', P.x + 298, P.y + P.h - 48, 132, 36, view.muted ? 'Sound: off (M)' : 'Sound: on (M)', { size: 13 });
}
function drawBattle(ctx, view) {
  drawTopBar(ctx, view);
  drawTerrain(ctx, view);
  drawOverlays(ctx, view);
  drawUnits(ctx, view);
  drawFloaters(ctx, view);
  text(ctx, 'Click a blue tile to move · 1-3 choose ability · click a foe for the damage preview, click again to strike · Tab inspect · Space end · H help',
    14, 690, 12.5, DIM);
  drawPanel(ctx, view);
  if (view.state.over && !view.hideEnd) drawEnd(ctx, view);
}
function drawEnd(ctx, view) {
  const s = view.state, win = s.winner === 'player';
  ctx.fillStyle = 'rgba(12,10,20,0.72)'; ctx.fillRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
  const cx = BOARD.x + BOARD.w / 2, cy = BOARD.y + BOARD.h / 2;
  rr(ctx, cx - 270, cy - 150, 540, 300, 16); ctx.fillStyle = '#262233'; ctx.fill();
  ctx.strokeStyle = win ? GOLD : '#ff6a6a'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, win ? 'VICTORY' : 'DEFEAT', cx, cy - 104, 44, win ? GOLD : '#ff8a8a', 'center', 900);
  text(ctx, win ? 'The lesson is learned — this time.' : 'The enemy learned faster than you rotated.',
    cx, cy - 62, 16, INK, 'center');
  const hits = Object.entries(s.typeHits.player).map(([t, n]) => `${t} x${n}`).join(' · ') || 'no hits landed';
  text(ctx, `Rounds ${s.round} · your hits by type: ${hits}`, cx, cy - 28, 14, DIM, 'center');
  text(ctx, `Enemy adaptation at the end: ` + TYPES.map(t => `${t} ${s.adapt.enemy[t]}`).join(' · '),
    cx, cy - 4, 14, DIM, 'center');
  if (view.campaign && view.campaign.done)
    text(ctx, `Campaign complete — grade ${view.grade} · ${view.campaign.wins}/12 won`, cx, cy + 26, 17, GOLD, 'center', 900);
  button(ctx, view, 'next', cx - 250, cy + 56, 240, 48,
    view.isCampaign ? (view.campaign?.done ? 'Campaign map' : 'Relic draft →') : 'Next quick battle', { primary: true, size: 16 });
  button(ctx, view, 'campaign', cx + 10, cy + 56, 240, 48, 'Campaign map', { size: 16 });
}
function drawCampaign(ctx, view) {
  const c = view.campaign;
  text(ctx, 'SECOND LESSON — CAMPAIGN', 40, 42, 32, GOLD, 'left', 900);
  text(ctx, '12 battles. Wounds persist, the fallen fight injured, and the enemy remembers your favourite damage type.',
    42, 74, 15, DIM);
  text(ctx, `Won ${c.wins} · fallen ${c.fallenTotal} · relics ${c.relics.length}` +
    (c.done ? ` · GRADE ${view.grade}` : ` · battle ${Math.min(12, c.battle + 1)} of 12`),
    1240, 42, 16, INK, 'right', 800);
  // battle path: two snake rows of 6
  for (let i = 0; i < 12; i++) {
    const row = Math.floor(i / 6), col = row === 0 ? i : 11 - i;
    const x = 90 + col * 200, y = 150 + row * 128;
    const biome = BIOMES[i % 12], objective = ['Rout', 'Hold relay', 'Rout', 'Defeat captain'][i % 4];
    const state = i < c.battle ? 'done' : i === c.battle && !c.done ? 'current' : 'locked';
    if (i > 0) { const prow = Math.floor((i - 1) / 6), pcol = prow === 0 ? i - 1 : 11 - (i - 1);
      ctx.strokeStyle = '#45405a'; ctx.lineWidth = 4; ctx.beginPath();
      ctx.moveTo(90 + pcol * 200, 150 + prow * 128); ctx.lineTo(x, y); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(x, y, 40, 0, 7);
    ctx.fillStyle = biome.ground; ctx.fill();
    ctx.lineWidth = state === 'current' ? 5 : 2.5;
    ctx.strokeStyle = state === 'current' ? GOLD : state === 'done' ? '#7ad67a' : '#45405a'; ctx.stroke();
    text(ctx, String(i + 1), x, y - 8, 26, '#fff', 'center', 900);
    text(ctx, objective, x, y + 16, 11.5, '#fff', 'center', 800);
    text(ctx, biome.name, x, y + 56, 12, state === 'locked' ? DIM : INK, 'center', 700);
    if (state === 'done') text(ctx, 'CLEARED', x, y - 52, 11, '#7ad67a', 'center', 900);
    if (state === 'current') text(ctx, 'NEXT BATTLE', x, y - 52, 11, GOLD, 'center', 900);
  }
  // squad roster: click to field / bench (exactly 5)
  const ry = 428;
  text(ctx, `SQUAD — field 5 of 8 (click to swap) · fielded ${c.fielded.length}/5`, 42, ry, 16, INK, 'left', 900);
  const top = Object.entries(c.mostUsed).sort((a, b) => b[1] - a[1])[0];
  if (top && c.battle > 0 && !c.done)
    text(ctx, `The enemy remembers: +1 starting ${top[0]} adaptation (your most-used type)`,
      1240, ry, 14, '#ff9a9a', 'right', 800);
  CLASSES.forEach((cls, i) => {
    const x = 42 + i * 150, y = ry + 18, w = 140, h = 108;
    const fielded = c.fielded.includes(cls.id);
    const roster = c.roster.find(r => r.cls === cls.id);
    view.buttons.push({ id: 'cls:' + cls.id, x, y, w, h });
    rr(ctx, x, y, w, h, 10); ctx.fillStyle = fielded ? '#322e44' : '#211e2c'; ctx.fill();
    ctx.strokeStyle = fielded ? GOLD : '#45405a'; ctx.lineWidth = fielded ? 3 : 1.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(x + 30, y + 32, 19, 0, 7); ctx.fillStyle = cls.color; ctx.fill();
    text(ctx, cls.glyph, x + 30, y + 33, 17, '#16131e', 'center', 900);
    text(ctx, cls.name, x + 56, y + 24, 13.5, INK, 'left', 800);
    text(ctx, fielded ? 'FIELDED' : 'reserve', x + 56, y + 42, 11, fielded ? GOLD : DIM, 'left', 800);
    const hp = roster.hp ?? cls.hp;
    ctx.fillStyle = '#16131e'; ctx.fillRect(x + 12, y + 62, w - 24, 9);
    ctx.fillStyle = roster.injured ? '#ff8a8a' : '#7ad67a';
    ctx.fillRect(x + 12, y + 62, (w - 24) * Math.min(1, hp / cls.hp), 9);
    text(ctx, roster.injured ? `INJURED · HP ${hp} (-6 max)` : `HP ${hp}/${cls.hp}`,
      x + 12, y + 86, 11.5, roster.injured ? '#ff9a9a' : DIM);
  });
  // relics owned + draft / start
  const dy = 592;
  if (view.draftChoices?.length) {
    text(ctx, 'RELIC DRAFT — choose 1 of 3', 42, dy - 6, 16, GOLD, 'left', 900);
    view.draftChoices.forEach((r, i) => {
      const x = 42 + i * 300, y = dy + 8, w = 286, h = 92;
      view.buttons.push({ id: 'relic:' + i, x, y, w, h });
      rr(ctx, x, y, w, h, 12); ctx.fillStyle = '#2e2a40'; ctx.fill();
      ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(x + 34, y + 34, 20, 0, 7); ctx.fillStyle = GOLD; ctx.fill();
      text(ctx, r.glyph, x + 34, y + 35, 14, '#16131e', 'center', 900);
      text(ctx, r.name, x + 64, y + 26, 16, INK, 'left', 900);
      wrapText(ctx, r.desc, x + 64, y + 50, w - 78, 13, DIM);
    });
    button(ctx, view, 'skipDraft', 960, dy + 28, 278, 52, 'Skip draft', { size: 15 });
  } else {
    text(ctx, c.relics.length ? 'Relics: ' + view.relicNames.join(' · ') : 'No relics yet — win a battle to draft one.',
      42, dy + 16, 13.5, DIM);
    button(ctx, view, 'startBattle', 42, dy + 36, 340, 56,
      c.done ? 'New campaign' : `Start battle ${c.battle + 1}`, { primary: true, size: 18, disabled: c.fielded.length !== 5 });
    button(ctx, view, 'quick', 400, dy + 36, 240, 56, 'Quick battle', { size: 16 });
    button(ctx, view, 'help', 658, dy + 36, 180, 56, 'Help (H)', { size: 16 });
    if (c.fielded.length !== 5)
      text(ctx, 'Field exactly 5 units to start.', 880, dy + 64, 15, '#ff9a9a', 'left', 800);
  }
}
function wrapText(ctx, s, x, y, maxW, size, color) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const words = s.split(' '); let line = '', ly = y;
  for (const w of words) { if (ctx.measureText(line + w).width > maxW) {
      text(ctx, line.trim(), x, ly, size, color); line = ''; ly += size + 5; } line += w + ' '; }
  if (line.trim()) text(ctx, line.trim(), x, ly, size, color);
}
function drawHelp(ctx, view) {
  ctx.fillStyle = 'rgba(10,8,18,0.82)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 290, y = 70, w = 700, h = 580;
  rr(ctx, x, y, w, h, 16); ctx.fillStyle = '#262233'; ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, 'SECOND LESSON — how to play', x + 36, y + 42, 26, GOLD, 'left', 900);
  const lines = [
    ['THE RULE', 'Every hit teaches the target faction: +1 adaptation stack in that'],
    ['', 'damage type (max 6). Damage of that type is multiplied by'],
    ['', '(1 - 0.11 x stacks), floor x0.34. Rotate pierce, fire, frost, shock.'],
    ['TURN', 'Initiative ribbon (top) interleaves both sides by speed.'],
    ['', 'Each activation: 2 AP — move once and act once, in any order.'],
    ['MOVE', 'Click a blue tile. Forest/hill cost 2; water and ruins block;'],
    ['', 'you cannot pass through enemies. Undo move before acting.'],
    ['ATTACK', 'Keys 1-3 or click an ability, then click a target: the preview'],
    ['', 'shows hit %, damage, the adaptation multiplier, cover/elevation'],
    ['', 'modifiers and the counterattack. Click again to confirm.'],
    ['TERRAIN', 'Forest: -20 to be hit at range. Hill: +1 range, +10 hit.'],
    ['', 'Shrine heals 3 at activation start. Relay: hold it to win.'],
    ['STATUS', 'Burn ticks, chill slows, stun skips, marked takes +25%,'],
    ['', 'rooted cannot move, shield absorbs. Counters teach adaptation too.'],
    ['KEYS', 'Arrows cursor · Enter confirm · Tab inspect · Space end ·'],
    ['', 'Esc cancel · H help · M mute · C campaign · Q quick battle'],
  ];
  lines.forEach(([head, body], i) => {
    if (head) text(ctx, head, x + 36, y + 92 + i * 27, 14, GOLD, 'left', 900);
    text(ctx, body, x + 150, y + 92 + i * 27, 14.5, INK);
  });
  button(ctx, view, 'help', x + w / 2 - 110, y + h - 62, 220, 44, 'Close (H)', { primary: true, size: 16 });
}
export { TERRAIN };
