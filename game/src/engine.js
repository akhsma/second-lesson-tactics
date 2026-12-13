// SECOND LESSON — pure game engine. No DOM: state, movement BFS, damage and
// adaptation math, statuses, initiative, objectives and campaign progression.
// Importable by node tests exactly as the browser uses it.
//
// THE RULE THE GAME IS ABOUT: faction-wide ADAPTATION. Every time a faction
// is hit by a damage type it gains +1 adaptation stack in that type (max 6).
// Damage of that type against it is multiplied by (1 - 0.11 * stacks),
// floored at 0.34. Spam your best attack and it fades to a third; rotate
// pierce, fire, frost and shock or the enemy learns you.
import { CLASSES, classById, TYPES } from './data-classes.js';
import { FOES, foeById, foeAbilities } from './data-foes.js';
import { RELICS, relicById } from './data-relics.js';
import { W, H, TERRAIN, BIOMES, LAYOUTS, generateField, fieldName, makeRng } from './data-biomes.js';

export { W, H, TERRAIN, TYPES };
export const ADAPT_MAX = 6;
export const adaptMult = stacks => Math.max(0.34, 1 - 0.11 * Math.min(ADAPT_MAX, stacks));
export const key = (x, y) => x + ',' + y;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function modsFromRelics(ids = []) {
  const m = {};
  for (const id of ids) { const r = relicById(id); if (!r) continue;
    for (const [k, v] of Object.entries(r.mod)) m[k] = (m[k] || 0) + v; }
  return m;
}
const emptyAdapt = () => ({ pierce: 0, fire: 0, frost: 0, shock: 0 });

function makePlayerUnit(clsId, roster, mods, i) {
  const c = classById(clsId);
  const maxHp = Math.max(8, c.hp + (mods.maxHp || 0) - (roster?.injured ? 6 : 0));
  return { id: 'p' + i, side: 'player', kind: clsId, name: c.name, glyph: c.glyph,
    shape: c.shape, color: c.color, x: 0, y: 0, maxHp,
    hp: roster?.hp != null ? Math.min(maxHp, Math.max(1, roster.hp)) : maxHp,
    move: c.move + (mods.move || 0), speed: c.speed + (mods.speed || 0),
    abilities: c.abilities, status: {}, shield: 0, cooldowns: {}, ap: 2,
    moved: false, acted: false, alive: true, facing: 1, counterRound: -1, tauntedBy: null };
}
function makeFoeUnit(foeId, hpBonus, i, isCaptain) {
  const f = foeById(foeId);
  const maxHp = f.hp + hpBonus + (isCaptain ? 14 : 0);
  return { id: 'e' + i, side: 'enemy', kind: foeId, name: (isCaptain ? 'Captain ' : '') + f.name,
    glyph: f.glyph, shape: f.shape, color: f.color, x: 0, y: 0, maxHp, hp: maxHp,
    move: f.move, speed: f.speed, abilities: foeAbilities(f), status: {}, shield: 0,
    cooldowns: {}, ap: 2, moved: false, acted: false, alive: true, facing: -1,
    counterRound: -1, tauntedBy: null, retreats: !!f.retreats, isCaptain: !!isCaptain };
}

export function createBattle(cfg = {}) {
  const seed = cfg.seed ?? 1, biome = cfg.biome ?? 0, layout = cfg.layout ?? 0;
  const mods = modsFromRelics(cfg.relics || []);
  const grid = cfg.grid || generateField(biome, layout, seed);
  const state = { seed, biome, layout, fieldName: fieldName(biome, layout), grid,
    rng: makeRng(seed * 2654435761 >>> 0), round: 1, units: [], queue: [], qIndex: 0,
    adapt: { player: emptyAdapt(), enemy: emptyAdapt() },
    objective: cfg.objective || 'rout', relayHold: 0,
    relayNeed: Math.max(2, 3 + (mods.relayNeed || 0)), mods, relics: cfg.relics || [],
    log: [], over: false, winner: null, typeHits: { player: {}, enemy: {} },
    typesUsed: { player: new Set(), enemy: new Set() }, lastType: { player: null, enemy: null },
    secondWindUsed: false, started: false };
  if (cfg.startAdaptEnemy) for (const t of TYPES)
    state.adapt.enemy[t] = Math.min(ADAPT_MAX, cfg.startAdaptEnemy[t] || 0);
  if (cfg.startAdaptPlayer) for (const t of TYPES)
    state.adapt.player[t] = Math.min(ADAPT_MAX, cfg.startAdaptPlayer[t] || 0);
  const rows = [1, 3, 5, 2, 6, 0, 4, 7];
  (cfg.playerClasses || CLASSES.slice(0, 5).map(c => c.id)).forEach((clsId, i) => {
    const u = makePlayerUnit(clsId, cfg.roster?.find(r => r.cls === clsId), mods, i);
    u.x = i % 2; u.y = rows[i % rows.length]; state.units.push(u);
  });
  (cfg.foes || ['husk', 'emberimp', 'rimewisp', 'pikebone']).forEach((foeId, i) => {
    const u = makeFoeUnit(foeId, cfg.foeHpBonus || 0, i, cfg.captainIndex === i);
    u.x = 10 - (i % 2); u.y = rows[(i + 2) % rows.length]; state.units.push(u);
  });
  // de-overlap spawns deterministically
  const taken = new Set();
  for (const u of state.units) { let guard = 0;
    while (taken.has(key(u.x, u.y)) && guard++ < 40) { u.y = (u.y + 1) % H; }
    taken.add(key(u.x, u.y)); }
  state.queue = initiativeQueue(state);
  log(state, objectiveText(state));
  return state;
}
export function objectiveText(state) {
  if (state.objective === 'relay') return `Objective: hold the relay ${state.relayNeed} rounds (held ${state.relayHold}).`;
  if (state.objective === 'captain') return 'Objective: defeat the captain.';
  return 'Objective: rout every foe.';
}
export function log(state, text) { state.log.push(text); if (state.log.length > 80) state.log.shift(); }
export const alive = (state, side) => state.units.filter(u => u.alive && (!side || u.side === side));
export const unitAt = (state, x, y) => state.units.find(u => u.alive && u.x === x && u.y === y);
export const terrainAt = (state, x, y) => state.grid[y][x];
export const relayTile = state => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
  if (state.grid[y][x] === 'R') return { x, y }; return { x: 5, y: 3 }; };

export function initiativeQueue(state) {
  return alive(state).slice()
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id.localeCompare(b.id) : a.side === 'player' ? -1 : 1))
    .map(u => u.id);
}
// Ribbon: remaining activations this round, then next round's order, ~10 deep.
export function initiativeRibbon(state, n = 10) {
  const byId = id => state.units.find(u => u.id === id);
  const rest = state.queue.slice(state.qIndex).map(byId).filter(u => u && u.alive);
  const next = initiativeQueue(state).map(byId);
  return [...rest, ...next, ...next].slice(0, n);
}
export const activeUnit = state => state.units.find(u => u.id === state.queue[state.qIndex]) || null;

export function effectiveMove(state, unit) {
  if (unit.status.rooted) return 0;
  let m = unit.move - (unit.status.chill ? 2 : 0);
  if (unit.side === 'player' && state.mods.relayMove) m += 0; // relay bonus applied in BFS cost below
  return Math.max(0, m);
}
// Dijkstra over terrain costs. Cannot pass through enemies; allies may be
// passed but not stopped on. Returns { costs: Map, prev: Map }.
export function moveRange(state, unit) {
  const budget = effectiveMove(state, unit) +
    (unit.side === 'player' ? (state.mods.relayMove || 0) : 0);
  const costs = new Map([[key(unit.x, unit.y), 0]]), prev = new Map();
  const pq = [[0, unit.x, unit.y]];
  while (pq.length) { pq.sort((a, b) => a[0] - b[0]); const [c, x, y] = pq.shift();
    if (c > costs.get(key(x, y))) continue;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const t = TERRAIN[state.grid[ny][nx]]; if (!t.pass) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const nc = c + t.cost;
      if (nc <= budget && nc < (costs.get(key(nx, ny)) ?? 99)) {
        costs.set(key(nx, ny), nc); prev.set(key(nx, ny), key(x, y)); pq.push([nc, nx, ny]); } } }
  for (const [k] of [...costs]) { const [x, y] = k.split(',').map(Number);
    const occ = unitAt(state, x, y); if (occ && occ !== unit) costs.delete(k); }
  return { costs, prev };
}
export function pathTo(range, unit, x, y) {
  const path = []; let k = key(x, y);
  while (k && k !== key(unit.x, unit.y)) { const [px, py] = k.split(',').map(Number);
    path.unshift({ x: px, y: py }); k = range.prev.get(k); }
  return path;
}
export function doMove(state, unit, x, y) {
  const range = moveRange(state, unit);
  if (!range.costs.has(key(x, y)) || (x === unit.x && y === unit.y)) return null;
  const path = pathTo(range, unit, x, y);
  unit.facing = x >= unit.x ? 1 : -1; unit.x = x; unit.y = y;
  unit.moved = true; unit.ap = Math.max(0, unit.ap - 1);
  log(state, `${unit.name} moves to ${x},${y}.`);
  return path;
}
export function lineOfSight(state, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), x = x0, y = y0;
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx - dy, guard = 0;
  while ((x !== x1 || y !== y1) && guard++ < 40) {
    const e2 = 2 * err; if (e2 > -dy) { err -= dy; x += sx; } if (e2 < dx) { err += dx; y += sy; }
    if (x === x1 && y === y1) break;
    if (TERRAIN[state.grid[y][x]].blocksLos) return false;
  }
  return true;
}
export function abilityMaxRange(state, unit, ability) {
  let max = ability.range[1];
  if (max >= 2 && terrainAt(state, unit.x, unit.y) === 'H') max += 1; // elevation
  if (unit.side === 'player' && max >= 2) max += state.mods.range || 0;
  return max;
}
export function inAbilityRange(state, unit, ability, x, y) {
  const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
  if (d < ability.range[0] || d > abilityMaxRange(state, unit, ability)) return false;
  if (d > 1 && !lineOfSight(state, unit.x, unit.y, x, y)) return false;
  return true;
}
export function abilityRangeTiles(state, unit, ability) {
  const out = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    if (inAbilityRange(state, unit, ability, x, y)) out.push({ x, y });
  return out;
}
export function targetsFor(state, unit, ability, x, y) {
  if (ability.shape === 'blast') {
    const r = ability.radius || 1;
    return alive(state).filter(u => Math.abs(u.x - x) <= r && Math.abs(u.y - y) <= r &&
      (ability.taunt || ability.heal || ability.shield ? true : u.side !== unit.side));
  }
  if (ability.shape === 'line') { // tiles from attacker toward (x,y), inclusive
    const out = []; let cx = unit.x, cy = unit.y, guard = 0;
    const stepX = Math.sign(x - unit.x), stepY = Math.sign(y - unit.y);
    while ((cx !== x || cy !== y) && guard++ < 12) {
      if (Math.abs(x - cx) >= Math.abs(y - cy) && stepX) cx += stepX; else cy += stepY;
      const u = unitAt(state, cx, cy); if (u && u.side !== unit.side) out.push(u); }
    return out;
  }
  const t = unitAt(state, x, y);
  if (!t) return [];
  if (ability.shape === 'ally') return t.side === unit.side ? [t] : [];
  return t.side !== unit.side ? [t] : [];
}
export function chainTargets(state, unit, first) {
  const out = [first], seen = new Set([first.id]);
  const extra = 2 + (unit.side === 'player' ? (state.mods.chainExtra || 0) : 0);
  let frontier = [first];
  for (let leap = 0; leap < extra; leap++) {
    const next = alive(state, first.side)
      .filter(u => !seen.has(u.id) && frontier.some(f => manhattan(f, u) <= 2))
      .sort((a, b) => a.hp - b.hp)[0];
    if (!next) break; out.push(next); seen.add(next.id); frontier = [next];
  }
  return out;
}
// ---- damage preview: the exact math the resolution uses ----
export function hitChance(state, attacker, ability, target) {
  if (ability.heal || ability.shield) return 100;
  const mods = [];
  let hit = ability.hit;
  if (terrainAt(state, attacker.x, attacker.y) === 'H' && ability.range[1] >= 2) {
    const b = 10 + (attacker.side === 'player' ? (state.mods.hillHit || 0) : 0);
    hit += b; mods.push(`hill elevation +${b}`); }
  if (terrainAt(state, target.x, target.y) === 'F' && ability.range[1] >= 2) {
    const c = 20 + (target.side === 'player' ? (state.mods.cover || 0) : 0);
    hit -= c; mods.push(`forest cover -${c}`); }
  if (attacker.status.chill) { hit -= 10; mods.push('chilled -10'); }
  if (attacker.side === 'player') { hit += state.mods.hit || 0;
    if (state.mods.rotateHit && state.lastType.player && state.lastType.player !== ability.type) {
      hit += state.mods.rotateHit; mods.push(`rotated type +${state.mods.rotateHit}`); } }
  return { hit: Math.max(25, Math.min(98, hit)), mods };
}
export function damageFor(state, attacker, ability, target, roll) {
  const stacks = state.adapt[target.side][ability.type];
  const mult = adaptMult(stacks);
  let dmg = roll;
  if (attacker.side === 'player') {
    dmg += state.mods['dmg' + ability.type[0].toUpperCase() + ability.type.slice(1)] || 0;
    if (ability.shape === 'blast') dmg += state.mods.blastDmg || 0;
    if (target.isCaptain) dmg += state.mods.vsCaptain || 0;
    if (state.mods.freshType && !state.typesUsed.player.has(ability.type)) dmg += state.mods.freshType;
  }
  if (target.status.marked) dmg *= 1.25 + (attacker.side === 'player' ? (state.mods.markedBonus || 0) : 0);
  dmg *= mult;
  if (target.side === 'player') dmg -= state.mods.armor || 0;
  return { dmg: Math.max(ability.dmg[1] > 0 ? 1 : 0, Math.round(dmg)), mult, stacks };
}
export function previewAttack(state, attacker, ability, target) {
  const { hit, mods } = hitChance(state, attacker, ability, target);
  const lo = damageFor(state, attacker, ability, target, ability.dmg[0]);
  const hi = damageFor(state, attacker, ability, target, ability.dmg[1]);
  let counter = null;
  const basic = target.abilities[0];
  if (target.alive && !ability.heal && !ability.shield &&
      inAbilityRange(state, target, basic, attacker.x, attacker.y) &&
      target.counterRound !== state.round) {
    const cHit = hitChance(state, target, basic, attacker);
    const cDmg = damageFor(state, target, basic, attacker, Math.round((basic.dmg[0] + basic.dmg[1]) / 2 * 0.6));
    counter = { hit: cHit.hit, dmg: cDmg.dmg, type: basic.type };
  }
  return { hit, mods, dmgMin: lo.dmg, dmgMax: hi.dmg, mult: lo.mult, stacks: lo.stacks,
    type: ability.type, counter,
    expected: Math.round(hit / 100 * (lo.dmg + hi.dmg) / 2 * 10) / 10 };
}
function gainAdaptation(state, side, type, events, at) {
  const before = state.adapt[side][type];
  if (before >= ADAPT_MAX) return;
  state.adapt[side][type] = before + 1;
  events.push({ kind: 'adapt', side, type, stacks: before + 1, x: at?.x, y: at?.y,
    text: `+1 ${type} adaptation (${before + 1})` });
  log(state, `${side === 'player' ? 'Your squad' : 'The enemy'} adapts to ${type}: ${before + 1} stack(s), x${adaptMult(before + 1).toFixed(2)} damage.`);
}
function hurt(state, target, dmg, events, sourceName) {
  let left = dmg;
  if (target.shield > 0) { const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed; left -= absorbed;
    if (absorbed) events.push({ kind: 'shield', x: target.x, y: target.y, text: `shield -${absorbed}` }); }
  target.hp -= left;
  if (target.hp <= 0) {
    if (target.side === 'player' && state.mods.secondWind && !state.secondWindUsed) {
      state.secondWindUsed = true; target.hp = 1;
      events.push({ kind: 'info', x: target.x, y: target.y, text: 'Second Wind!' });
      log(state, `${target.name} refuses to fall (Second Wind).`); return left;
    }
    target.hp = 0; target.alive = false;
    events.push({ kind: 'death', x: target.x, y: target.y, unitId: target.id, text: 'FALLEN' });
    log(state, `${target.name} falls${sourceName ? ' to ' + sourceName : ''}.`);
  }
  return left;
}
function applyStatus(state, target, status, events) {
  if (!status || !target.alive) return;
  let turns = status === 'stun' ? 1 : 2;
  if (target.side === 'player') {
    if (status === 'chill') turns -= state.mods.chillResist || 0;
    if (status === 'rooted') turns -= state.mods.rootResist || 0;
    if (status === 'stun' && state.mods.stunResist && state.rng() < 0.5) {
      events.push({ kind: 'info', x: target.x, y: target.y, text: 'stun resisted' }); return; }
  }
  if (turns <= 0) return;
  target.status[status] = Math.max(target.status[status] || 0, turns);
  events.push({ kind: 'status', x: target.x, y: target.y, status, text: status.toUpperCase() });
}
// Resolve one ability use. Returns render/log events. Sets acted + cooldown.
export function applyAbility(state, attacker, ability, x, y) {
  const events = [];
  attacker.acted = true; attacker.ap = Math.max(0, attacker.ap - 1);
  attacker.facing = x >= attacker.x ? 1 : -1;
  const cd = Math.max(0, ability.cd + (attacker.side === 'player' ? (state.mods.cd || 0) : 0));
  if (cd) attacker.cooldowns[ability.id] = cd + 1; // decremented at activation start
  let targets = targetsFor(state, attacker, ability, x, y);
  if (ability.shape === 'chain' && targets.length) targets = chainTargets(state, attacker, targets[0]);
  if (ability.taunt) targets = targets.filter(u => u.side !== attacker.side);
  log(state, `${attacker.name} uses ${ability.name}.`);
  if (ability.id === 'cauterize' && attacker.status.chill) {
    delete attacker.status.chill;
    events.push({ kind: 'info', x: attacker.x, y: attacker.y, text: 'chill cleared' });
  }
  for (const target of targets) {
    if (!target.alive) continue;
    if (ability.heal) {
      const amount = ability.heal + (attacker.side === 'player' ? (state.mods.healBonus || 0) : 0);
      target.hp = Math.min(target.maxHp, target.hp + amount);
      events.push({ kind: 'heal', x: target.x, y: target.y, text: `+${amount}` });
      log(state, `${target.name} healed for ${amount}.`); continue;
    }
    if (ability.shield) {
      const amount = ability.shield + (attacker.side === 'player' ? (state.mods.shieldBonus || 0) : 0);
      target.shield += amount;
      events.push({ kind: 'shield', x: target.x, y: target.y, text: `+${amount} shield` });
      log(state, `${target.name} gains ${amount} shield.`); continue;
    }
    const { hit, mods } = hitChance(state, attacker, ability, target);
    if (state.rng() * 100 >= hit) {
      const reason = mods.find(m => m.includes('forest')) ? 'missed — forest cover'
        : attacker.status.chill ? 'missed — chilled aim' : 'MISS';
      events.push({ kind: 'miss', x: target.x, y: target.y, text: reason, type: ability.type });
      log(state, `${attacker.name} misses ${target.name} (${reason}).`); continue;
    }
    const roll = ability.dmg[0] + Math.floor(state.rng() * (ability.dmg[1] - ability.dmg[0] + 1));
    const { dmg, mult } = damageFor(state, attacker, ability, target, roll);
    events.push({ kind: 'hit', x: target.x, y: target.y, text: `-${dmg}`, type: ability.type,
      unitId: target.id, mult });
    log(state, `${attacker.name} hits ${target.name} for ${dmg} ${ability.type} (x${mult.toFixed(2)} adapted).`);
    hurt(state, target, dmg, events, attacker.name);
    state.typeHits[attacker.side][ability.type] = (state.typeHits[attacker.side][ability.type] || 0) + 1;
    state.typesUsed[attacker.side].add(ability.type);
    state.lastType[attacker.side] = ability.type;
    gainAdaptation(state, target.side, ability.type, events, target);
    applyStatus(state, target, ability.status, events);
    if (ability.taunt && target.alive) target.tauntedBy = attacker.id;
    // counterattack: once per round, basic attack at 60%, teaches adaptation too
    const basic = target.abilities[0];
    if (target.alive && target.counterRound !== state.round &&
        inAbilityRange(state, target, basic, attacker.x, attacker.y) && attacker.alive) {
      target.counterRound = state.round;
      const cHit = hitChance(state, target, basic, attacker).hit;
      if (state.rng() * 100 < cHit) {
        const cRoll = Math.round((basic.dmg[0] + basic.dmg[1]) / 2 * 0.6 *
          (target.side === 'player' ? 1 + (state.mods.counter || 0) : 1));
        const c = damageFor(state, target, basic, attacker, cRoll);
        events.push({ kind: 'counter', x: attacker.x, y: attacker.y, text: `counter -${c.dmg}`, type: basic.type });
        log(state, `${target.name} counters ${attacker.name} for ${c.dmg} ${basic.type}.`);
        hurt(state, attacker, c.dmg, events, target.name + ' (counter)');
        gainAdaptation(state, attacker.side, basic.type, events, attacker);
      } else {
        events.push({ kind: 'miss', x: attacker.x, y: attacker.y, text: 'counter missed', type: basic.type });
      }
    }
  }
  checkEnd(state);
  return events;
}
export function checkEnd(state) {
  if (state.over) return state.winner;
  const foes = alive(state, 'enemy'), squad = alive(state, 'player');
  let winner = null;
  if (!squad.length) winner = 'enemy';
  else if (state.objective === 'captain' && !foes.some(u => u.isCaptain)) winner = 'player';
  else if (state.objective !== 'relay' && !foes.length) winner = 'player';
  else if (state.objective === 'relay' && state.relayHold >= state.relayNeed) winner = 'player';
  else if (state.objective === 'relay' && !foes.length) winner = 'player';
  else if (state.round > 30) winner = 'enemy';
  if (winner) { state.over = true; state.winner = winner;
    log(state, winner === 'player' ? 'Victory — the lesson is learned.' : 'Defeat — the enemy learned faster.'); }
  return winner;
}
// Begin the current queue unit's activation: shrine, burn, stun, cooldowns, AP.
export function startActivation(state) {
  const events = [];
  let unit = activeUnit(state);
  while (unit && !unit.alive) { state.qIndex++; unit = activeUnit(state); }
  if (!unit) return { unit: null, events };
  for (const id of Object.keys(unit.cooldowns))
    if (--unit.cooldowns[id] <= 0) delete unit.cooldowns[id];
  unit.ap = 2 + (state.round === 1 && unit.side === 'player' ? (state.mods.firstRoundAp || 0) : 0);
  unit.moved = false; unit.acted = false;
  if (terrainAt(state, unit.x, unit.y) === '+') {
    const heal = 3 + (unit.side === 'player' ? (state.mods.shrineHeal || 0) : 0);
    unit.hp = Math.min(unit.maxHp, unit.hp + heal);
    events.push({ kind: 'heal', x: unit.x, y: unit.y, text: `shrine +${heal}` });
    log(state, `${unit.name} rests at the shrine (+${heal}).`);
  }
  if (unit.status.burn) {
    const dmg = Math.max(0, 2 - (unit.side === 'player' ? (state.mods.burnResist || 0) : 0));
    if (dmg) { events.push({ kind: 'hit', x: unit.x, y: unit.y, text: `burn -${dmg}`, type: 'fire' });
      hurt(state, unit, dmg, events, 'burn'); }
  }
  if (unit.alive && unit.status.stun) {
    events.push({ kind: 'status', x: unit.x, y: unit.y, text: 'STUNNED — activation lost' });
    log(state, `${unit.name} is stunned and loses the activation.`);
    unit.ap = 0; unit.moved = true; unit.acted = true;
  }
  checkEnd(state);
  return { unit: unit.alive ? unit : null, events };
}
export function endActivation(state) {
  const unit = activeUnit(state);
  if (unit) { // statuses tick down at the end of the owner's activation
    for (const s of Object.keys(unit.status)) if (--unit.status[s] <= 0) delete unit.status[s];
    if (unit.tauntedBy && !state.units.find(u => u.id === unit.tauntedBy)?.alive) unit.tauntedBy = null;
  }
  state.qIndex++;
  // skip the dead
  while (state.qIndex < state.queue.length &&
         !state.units.find(u => u.id === state.queue[state.qIndex])?.alive) state.qIndex++;
  if (state.qIndex >= state.queue.length) endRound(state);
  return activeUnit(state);
}
function endRound(state) {
  const relay = relayTile(state);
  const holder = unitAt(state, relay.x, relay.y);
  if (holder?.side === 'player') { state.relayHold++;
    log(state, `Relay held ${state.relayHold}/${state.relayNeed} rounds.`); }
  else if (holder?.side === 'enemy') { state.relayHold = 0; log(state, 'The enemy seizes the relay — hold reset.'); }
  if (state.mods.adaptDecay) for (const t of TYPES)
    state.adapt.enemy[t] = Math.max(0, state.adapt.enemy[t] - state.mods.adaptDecay);
  if (state.mods.selfDecay) for (const t of TYPES)
    state.adapt.player[t] = Math.max(0, state.adapt.player[t] - state.mods.selfDecay);
  state.round++;
  state.queue = initiativeQueue(state);
  state.qIndex = 0;
  log(state, `— Round ${state.round} —`);
  checkEnd(state);
}
// ---- campaign: 12 battles, persistent wounds, relic drafts, memory ----
export function makeCampaign(seed = 7) {
  return { seed, battle: 0, wins: 0, fallenTotal: 0, roundsTotal: 0, done: false,
    roster: CLASSES.map(c => ({ cls: c.id, hp: null, injured: false })),
    fielded: CLASSES.slice(0, 5).map(c => c.id), relics: [], mostUsed: {} };
}
export function battleConfig(campaign) {
  const i = campaign.battle, rng = makeRng(campaign.seed * 31 + i * 101 + 3);
  const objective = ['rout', 'relay', 'rout', 'captain'][i % 4];
  const count = Math.min(8, 4 + Math.floor(i / 2));
  const pool = FOES.filter(f => !f.captain);
  const foes = [];
  for (let n = 0; n < count; n++)
    foes.push(pool[Math.min(pool.length - 1, Math.floor(rng() * (6 + i)))].id);
  let captainIndex = -1;
  if (objective === 'captain') { foes[0] = i >= 8 ? 'secondteacher' : 'oathbreaker'; captainIndex = 0; }
  const mods = modsFromRelics(campaign.relics);
  const startAdaptEnemy = {};
  const top = Object.entries(campaign.mostUsed).sort((a, b) => b[1] - a[1])[0];
  if (top && i > 0) startAdaptEnemy[top[0]] = Math.max(0, 1 - (mods.carryBlock || 0));
  return { seed: campaign.seed * 100 + i, biome: i % 12, layout: (i * 7) % 12,
    objective, foes, captainIndex, foeHpBonus: Math.floor(i * 1.5),
    playerClasses: campaign.fielded.slice(), roster: campaign.roster,
    relics: campaign.relics.slice(), startAdaptEnemy };
}
export function draftRelics(campaign, rng = makeRng(campaign.seed + campaign.battle * 13)) {
  const pool = RELICS.filter(r => !campaign.relics.includes(r.id));
  const out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}
export function applyBattleResult(campaign, state) {
  const mods = modsFromRelics(campaign.relics);
  for (const u of state.units.filter(u => u.side === 'player')) {
    const r = campaign.roster.find(r => r.cls === u.kind); if (!r) continue;
    if (!u.alive) { r.injured = true; r.hp = Math.ceil(u.maxHp / 2); campaign.fallenTotal++; }
    else { r.injured = false; r.hp = Math.min(u.maxHp, u.hp + (mods.betweenHeal || 0)); }
  }
  for (const [t, n] of Object.entries(state.typeHits.player))
    campaign.mostUsed[t] = (campaign.mostUsed[t] || 0) + n;
  campaign.roundsTotal += state.round;
  if (state.winner === 'player') campaign.wins++;
  campaign.battle++;
  if (campaign.battle >= 12) campaign.done = true;
  return campaign;
}
export function campaignGrade(campaign) {
  const score = campaign.wins * 10 - campaign.fallenTotal * 2 - Math.max(0, campaign.roundsTotal - 60) / 10;
  return score >= 105 ? 'S' : score >= 90 ? 'A' : score >= 70 ? 'B' : score >= 45 ? 'C' : 'D';
}
export const CAMPAIGN_BATTLES = 12;
export { BIOMES, LAYOUTS, RELICS };
