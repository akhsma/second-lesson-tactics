// SECOND LESSON — input, screens and turn flow. The engine (engine.js) owns
// the rules; this file owns the mouse/keyboard, animation timing, the AI
// activation loop, and campaign/quick-battle screen transitions.
import { createBattle, activeUnit, moveRange, abilityRangeTiles, targetsFor,
  previewAttack, applyAbility, doMove, startActivation, endActivation,
  unitAt, makeCampaign, battleConfig, draftRelics, applyBattleResult,
  campaignGrade, key } from './engine.js';
import { executeAiActivation } from './ai.js';
import { draw, tileAtPixel, tileCenter, VIEW_W, VIEW_H } from './render.js';
import { sfx, sfxForEvent, toggleMute, isMuted } from './audio.js';
import { TYPE_META, CLASSES } from './data-classes.js';
import { FOES } from './data-foes.js';
import { relicById } from './data-relics.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W; canvas.height = VIEW_H;

const view = { screen: 'battle', state: null, campaign: makeCampaign(seed),
  selected: null, ability: null, hover: null, cursor: { x: 5, y: 3 },
  moveTiles: [], rangeTiles: [], blastTiles: [], pathTiles: [],
  preview: null, previewTarget: null, floaters: [], buttons: [],
  animPos: new Map(), adaptPulse: null, help: false, muted: false,
  time: 0, modeLabel: '', isCampaign: true, draftChoices: null,
  relicNames: [], grade: '', canUndo: false, frozen: false, hideEnd: false };
let busy = false, undoSnap = null, resultApplied = false, quickCount = 0;
const tweens = [];

function refreshRelicNames() {
  view.relicNames = view.campaign.relics.map(id => relicById(id)?.name || id);
  view.grade = campaignGrade(view.campaign);
}
function setBattle(state, isCampaign, label) {
  view.state = state; view.isCampaign = isCampaign; view.modeLabel = label;
  view.screen = 'battle'; view.ability = null; view.preview = null;
  view.previewTarget = null; view.floaters = []; undoSnap = null;
  resultApplied = false; busy = false;
  beginActivation();
}
function startCampaignBattle() {
  if (view.campaign.done) view.campaign = makeCampaign(seed + quickCount);
  refreshRelicNames();
  setBattle(createBattle(battleConfig(view.campaign)), true,
    `Campaign battle ${view.campaign.battle + 1} of 12 — rotate your damage types.`);
}
function startQuickBattle() {
  quickCount++;
  const s = seed * 1000 + quickCount * 37;
  const objectives = ['rout', 'relay', 'captain'];
  const objective = objectives[quickCount % 3];
  const pool = FOES.filter(f => !f.captain);
  const foes = Array.from({ length: 6 }, (_, i) => pool[(s + i * 5) % pool.length].id);
  if (objective === 'captain') foes[0] = 'oathbreaker';
  setBattle(createBattle({ seed: s, biome: (quickCount * 5) % 12, layout: (quickCount * 7) % 12,
    objective, foes, captainIndex: objective === 'captain' ? 0 : -1,
    playerClasses: view.campaign.fielded.slice() }), false,
    'Quick battle — a fresh field, a squad at full strength.');
}
function showFloaters(events) {
  let delay = 0;
  for (const ev of events) {
    if (ev.x == null) continue;
    const color = ev.kind === 'adapt' ? '#ffd94d' : ev.kind === 'heal' ? '#7ad67a'
      : ev.kind === 'miss' ? '#cfc8b8' : ev.kind === 'death' ? '#ff6a6a'
      : TYPE_META[ev.type]?.color || '#ffffff';
    view.floaters.push({ x: ev.x, y: ev.y, text: ev.text, color,
      born: performance.now() + delay, big: ev.kind === 'death' || ev.kind === 'adapt' });
    if (ev.kind === 'adapt') view.adaptPulse = { side: ev.side, type: ev.type, until: performance.now() + 1400 };
    delay += 130;
  }
  events.forEach((ev, i) => setTimeout(() => sfxForEvent(ev), i * 110));
}
function animateMove(unit, path, from) {
  if (!path?.length) return;
  const points = [tileCenter(from.x, from.y), ...path.map(p => tileCenter(p.x, p.y))];
  tweens.push({ unitId: unit.id, points, born: performance.now(), dur: 90 * path.length + 120 });
}
function updateOverlays() {
  const s = view.state, active = activeUnit(s);
  view.moveTiles = []; view.rangeTiles = []; view.blastTiles = []; view.pathTiles = [];
  if (!s || s.over || busy) return;
  if (active?.side === 'player' && !active.moved && !view.ability)
    view.moveTiles = [...moveRange(s, active).costs.keys()]
      .map(k => { const [x, y] = k.split(',').map(Number); return { x, y }; })
      .filter(t => !(t.x === active.x && t.y === active.y));
  if (view.ability && active?.side === 'player')
    view.rangeTiles = abilityRangeTiles(s, active, view.ability);
  const hover = view.hover || view.cursor;
  if (view.ability?.shape === 'blast' && hover &&
      view.rangeTiles.some(t => t.x === hover.x && t.y === hover.y)) {
    const r = view.ability.radius || 1;
    for (let y = hover.y - r; y <= hover.y + r; y++)
      for (let x = hover.x - r; x <= hover.x + r; x++)
        if (x >= 0 && y >= 0 && x < 11 && y < 8) view.blastTiles.push({ x, y });
  }
  view.canUndo = !!undoSnap && active?.side === 'player' && !active.acted;
}
function updatePreview() {
  view.preview = null; view.previewTarget = null;
  const s = view.state, active = activeUnit(s), hover = view.hover || view.cursor;
  if (!s || !view.ability || !hover || active?.side !== 'player') return;
  const targets = targetsFor(s, active, view.ability, hover.x, hover.y)
    .filter(u => u.side !== active.side);
  const target = targets.find(u => u.x === hover.x && u.y === hover.y) || targets[0];
  if (target && view.rangeTiles.some(t => t.x === hover.x && t.y === hover.y)) {
    view.preview = previewAttack(s, active, view.ability, target);
    view.previewTarget = target;
  }
}
function beginActivation() {
  const s = view.state;
  if (s.over) return onBattleEnd();
  const { unit, events } = startActivation(s);
  showFloaters(events);
  if (s.over) return onBattleEnd();
  if (!unit) { endActivation(s); return beginActivation(); }
  view.selected = unit; view.ability = null; undoSnap = null;
  updateOverlays(); updatePreview();
  if (unit.side === 'enemy') {
    busy = true; updateOverlays();
    setTimeout(() => {
      const evs = executeAiActivation(s, unit);
      const mv = evs.find(e => e.kind === 'move');
      if (mv) animateMove(unit, mv.path, mv.from);
      showFloaters(evs);
      setTimeout(() => { busy = false;
        if (s.over) return onBattleEnd();
        endActivation(s); beginActivation(); }, 620);
    }, 560);
  } else if (unit.ap <= 0) { // stunned
    busy = true;
    setTimeout(() => { busy = false; endActivation(s); beginActivation(); }, 700);
  }
}
function finishPlayerActivation() {
  const s = view.state;
  view.ability = null; view.preview = null; undoSnap = null;
  if (s.over) return onBattleEnd();
  endActivation(s); beginActivation();
}
function maybeAutoEnd() {
  const active = activeUnit(view.state);
  if (view.state.over) return onBattleEnd();
  if (active?.side === 'player' && active.moved && active.acted) {
    busy = true; updateOverlays();
    setTimeout(() => { busy = false; finishPlayerActivation(); }, 650);
  } else { updateOverlays(); updatePreview(); }
}
function onBattleEnd() {
  const s = view.state;
  if (s.winner === 'player') sfx.victory(); else sfx.defeat();
  view.moveTiles = []; view.rangeTiles = [];
}
function confirmAbility(x, y) {
  const s = view.state, active = activeUnit(s);
  if (!active || active.side !== 'player' || !view.ability || busy) return;
  const targets = targetsFor(s, active, view.ability, x, y);
  const isAllyAbility = view.ability.heal || view.ability.shield;
  if (!targets.length && view.ability.shape !== 'blast') return;
  if (isAllyAbility && !targets.length) return;
  const events = applyAbility(s, active, view.ability, x, y);
  showFloaters(events);
  view.ability = null; view.preview = null; view.previewTarget = null;
  maybeAutoEnd();
}
function chooseAbility(i) {
  const active = activeUnit(view.state);
  if (!active || active.side !== 'player' || active.acted || busy) return;
  const a = active.abilities[i];
  if (!a || active.cooldowns[a.id]) return;
  view.ability = view.ability === a ? null : a;
  view.selected = active;
  sfx.select(); updateOverlays(); updatePreview();
}
function handleButton(id) {
  const c = view.campaign;
  if (id === 'help') view.help = !view.help;
  else if (id === 'mute') view.muted = toggleMute();
  else if (id === 'campaign') { view.screen = 'campaign'; refreshRelicNames(); }
  else if (id === 'quick') startQuickBattle();
  else if (id === 'end') { if (!busy) finishPlayerActivation(); }
  else if (id === 'undoMove' && undoSnap) {
    const active = activeUnit(view.state);
    Object.assign(active, undoSnap); undoSnap = null; sfx.select(); updateOverlays();
  }
  else if (id.startsWith('ability:')) chooseAbility(Number(id.slice(8)));
  else if (id.startsWith('cls:')) {
    const cls = id.slice(4);
    if (c.fielded.includes(cls)) c.fielded = c.fielded.filter(f => f !== cls);
    else if (c.fielded.length < 5) c.fielded.push(cls);
    sfx.select();
  }
  else if (id === 'startBattle') startCampaignBattle();
  else if (id.startsWith('relic:') || id === 'skipDraft') {
    if (id.startsWith('relic:')) { c.relics.push(view.draftChoices[Number(id.slice(6))].id); sfx.draft(); }
    view.draftChoices = null; refreshRelicNames();
  }
  else if (id === 'next') {
    if (!view.isCampaign) return startQuickBattle();
    if (!resultApplied) {
      resultApplied = true;
      if (view.state.winner === 'player') {
        applyBattleResult(c, view.state);
        view.draftChoices = c.done ? null : draftRelics(c);
      } else { // defeat: wounds persist, battle is retried, no draft
        for (const u of view.state.units.filter(u => u.side === 'player')) {
          const r = c.roster.find(r => r.cls === u.kind);
          if (!u.alive) { r.injured = true; r.hp = Math.ceil(u.maxHp / 2); c.fallenTotal++; }
          else { r.injured = false; r.hp = u.hp; }
        }
        view.draftChoices = null;
      }
      refreshRelicNames();
    }
    view.screen = 'campaign';
  }
}
function boardClick(tile) {
  const s = view.state, active = activeUnit(s);
  if (!s || s.over || busy || view.screen !== 'battle') return;
  view.cursor = tile;
  const clicked = unitAt(s, tile.x, tile.y);
  if (active?.side !== 'player') { if (clicked) view.selected = clicked; return; }
  if (view.ability) {
    if (view.rangeTiles.some(t => t.x === tile.x && t.y === tile.y)) return confirmAbility(tile.x, tile.y);
    view.ability = null; updateOverlays(); updatePreview(); return;
  }
  if (clicked && clicked.side === 'enemy' && !active.acted) {
    view.ability = active.abilities[0]; view.hover = tile;
    updateOverlays(); updatePreview(); sfx.select(); return;
  }
  if (clicked && clicked.side === 'player') { view.selected = clicked; sfx.select(); return; }
  if (!active.moved && view.moveTiles.some(t => t.x === tile.x && t.y === tile.y)) {
    undoSnap = { x: active.x, y: active.y, moved: false, ap: active.ap, facing: active.facing };
    const from = { x: active.x, y: active.y };
    const path = doMove(s, active, tile.x, tile.y);
    if (path) { animateMove(active, path, from); sfx.move(); }
    updateOverlays(); updatePreview();
  }
}
function toCanvas(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * VIEW_W / r.width, y: (ev.clientY - r.top) * VIEW_H / r.height };
}
canvas.addEventListener('mousemove', ev => {
  const p = toCanvas(ev), tile = tileAtPixel(p.x, p.y);
  view.hover = tile;
  if (tile) view.cursor = tile;
  updateOverlays(); updatePreview();
});
canvas.addEventListener('click', ev => {
  const p = toCanvas(ev);
  const btn = [...view.buttons].reverse()
    .find(b => !b.disabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (btn) return handleButton(btn.id);
  const tile = tileAtPixel(p.x, p.y);
  if (tile) boardClick(tile);
});
window.addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (k === 'h') { view.help = !view.help; return; }
  if (k === 'm') { view.muted = toggleMute(); return; }
  if (view.screen === 'campaign') {
    if (k === 'enter' && !view.draftChoices) startCampaignBattle();
    if (k === 'q') startQuickBattle();
    return;
  }
  const active = activeUnit(view.state);
  if (k === 'escape') { view.ability = null; updateOverlays(); updatePreview(); }
  else if (k === ' ' || k === 'spacebar') { ev.preventDefault(); if (!busy && active?.side === 'player') finishPlayerActivation(); }
  else if (k >= '1' && k <= '3') chooseAbility(Number(k) - 1);
  else if (k === 'tab') { ev.preventDefault();
    const squad = view.state.units.filter(u => u.alive && u.side === 'player');
    const i = squad.indexOf(view.selected);
    view.selected = squad[(i + 1) % squad.length]; sfx.select(); }
  else if (k.startsWith('arrow')) { ev.preventDefault();
    const d = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[k];
    view.cursor = { x: Math.max(0, Math.min(10, view.cursor.x + d[0])),
      y: Math.max(0, Math.min(7, view.cursor.y + d[1])) };
    view.hover = view.cursor; updateOverlays(); updatePreview(); }
  else if (k === 'enter') boardClick(view.cursor);
  else if (k === 'c') { view.screen = 'campaign'; refreshRelicNames(); }
  else if (k === 'q') startQuickBattle();
});
function frame(now) {
  view.time = view.frozen ? 1200 : now;
  if (!view.frozen) {
    view.floaters = view.floaters.filter(f => now - f.born < 1500)
      .map(f => ({ ...f, t: Math.max(0, (now - f.born) / 1500) }));
    view.animPos.clear();
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i], t = Math.max(0, (now - tw.born) / tw.dur);
      if (t >= 1) { tweens.splice(i, 1); continue; }
      const seg = Math.min(tw.points.length - 2, Math.floor(t * (tw.points.length - 1)));
      const local = t * (tw.points.length - 1) - seg;
      const a = tw.points[seg], b = tw.points[seg + 1] || a;
      view.animPos.set(tw.unitId, { px: a.px + (b.px - a.px) * local, py: a.py + (b.py - a.py) * local });
    }
    if (view.adaptPulse && now > view.adaptPulse.until) view.adaptPulse = null;
  }
  draw(ctx, view);
  requestAnimationFrame(frame);
}
// boot: straight into campaign battle 1 (a mid-battle board, never a menu),
// unless a deterministic screenshot scene was requested.
refreshRelicNames();
const shot = params.get('shot');
if (shot) applyShot(shot, seed, { view, setBattle, refreshRelicNames, updateOverlays, updatePreview });
else startCampaignBattle();
window.__secondLesson = { view, startCampaignBattle, startQuickBattle };
requestAnimationFrame(frame);
export { view, key, CLASSES };
