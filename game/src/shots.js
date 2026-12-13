// SECOND LESSON — deterministic screenshot scenes (?shot=cover|preview|
// campaign|battle&seed=7). Each builds a real mid-battle state through the
// engine and freezes floaters, so screenshots are honest renders of play.
import { createBattle, moveRange, abilityRangeTiles, previewAttack,
  makeCampaign, draftRelics, campaignGrade, log } from './engine.js';
import { relicById } from './data-relics.js';

function place(state, id, x, y, hp, status = {}) {
  const u = state.units.find(u => u.id === id);
  u.x = x; u.y = y; if (hp != null) u.hp = hp;
  Object.assign(u.status, status); return u;
}
function setActive(state, id) {
  const rest = state.units.filter(u => u.alive && u.id !== id)
    .sort((a, b) => b.speed - a.speed).map(u => u.id);
  state.queue = [id, ...rest]; state.qIndex = 0;
  return state.units.find(u => u.id === id);
}
const floater = (x, y, text, color, t = 0.25, big = false) => ({ x, y, text, color, t, big, born: 0 });
function midBattle(seed, biome, layout, objective = 'rout') {
  const state = createBattle({ seed, biome, layout, objective,
    playerClasses: ['lancer', 'pyrebrand', 'frostcaller', 'stormhand', 'warden'],
    foes: ['pikebone', 'emberimp', 'coilpriest', 'glacierback', 'ashhound', 'thornarcher'] });
  state.round = 3;
  return state;
}
export function applyShot(name, seed, api) {
  const { view } = api;
  view.frozen = true;
  if (name === 'campaign') {
    const c = makeCampaign(seed);
    c.battle = 4; c.wins = 4; c.fallenTotal = 1; c.roundsTotal = 31;
    c.relics = ['forgetful', 'emberheart', 'swiftboots'];
    c.mostUsed = { fire: 14, pierce: 9, frost: 6, shock: 4 };
    c.roster.find(r => r.cls === 'lancer').hp = 19;
    const medic = c.roster.find(r => r.cls === 'medic');
    medic.injured = true; medic.hp = 13;
    c.roster.find(r => r.cls === 'warden').hp = 27;
    view.campaign = c;
    view.draftChoices = draftRelics(c, () => 0.42);
    view.screen = 'campaign';
    view.grade = campaignGrade(c);
    view.relicNames = c.relics.map(id => relicById(id).name);
    return;
  }
  if (name === 'preview') {
    const state = midBattle(seed, 3, 5); // Ember Exam Hall, Ruined Cross
    place(state, 'p0', 3, 4, 24); place(state, 'p1', 4, 3, 21);
    place(state, 'p2', 2, 2, 24); place(state, 'p3', 4, 6, 18, { chill: 1 });
    place(state, 'p4', 5, 5, 33); 
    place(state, 'e0', 6, 3, 17, { marked: 1 }); place(state, 'e1', 7, 2, 12, { burn: 2 });
    place(state, 'e2', 8, 4, 20); place(state, 'e3', 7, 6, 29);
    place(state, 'e4', 6, 6, 14); place(state, 'e5', 9, 1, 18);
    state.adapt.enemy = { pierce: 2, fire: 4, frost: 1, shock: 0 };
    state.adapt.player = { pierce: 1, fire: 3, frost: 0, shock: 2 };
    const pyre = setActive(state, 'p1');
    view.state = state; view.isCampaign = true;
    view.modeLabel = 'Campaign battle 4 of 12 — fire is spent; rotate or fade.';
    view.selected = pyre;
    view.ability = pyre.abilities[0];
    view.rangeTiles = abilityRangeTiles(state, pyre, view.ability);
    const target = state.units.find(u => u.id === 'e0');
    view.hover = { x: target.x, y: target.y }; view.cursor = view.hover;
    view.preview = previewAttack(state, pyre, view.ability, target);
    view.previewTarget = target;
    view.floaters = [floater(5, 2, '+1 fire adaptation (4)', '#ffd94d', 0.3, true),
      floater(7, 1, 'burn -2', '#ff7a3c', 0.45)];
    view.adaptPulse = { side: 'enemy', type: 'fire', until: 1e15 };
    log(state, 'Pyrebrand hits Pikebone for 3 fire (x0.56 adapted).');
    log(state, 'The enemy adapts to fire: 4 stack(s), x0.56 damage.');
    return;
  }
  if (name === 'battle') {
    const state = midBattle(seed, 4, 9, 'relay'); // Stormbound Yard, High Ground
    state.relayHold = 1;
    place(state, 'p0', 3, 6, 26); place(state, 'p1', 3, 2, 20);
    place(state, 'p2', 2, 4, 22); place(state, 'p3', 4, 3, 25);
    place(state, 'p4', 5, 6, 35); state.units.find(u => u.id === 'p4').shield = 8;
    place(state, 'e0', 7, 3, 15, { burn: 2 }); place(state, 'e1', 8, 4, 11, { chill: 2 });
    place(state, 'e2', 7, 5, 18, { marked: 1 }); place(state, 'e3', 8, 2, 30);
    place(state, 'e4', 6, 6, 13); place(state, 'e5', 9, 5, 16);
    state.adapt.enemy = { pierce: 3, fire: 1, frost: 2, shock: 5 };
    state.adapt.player = { pierce: 2, fire: 1, frost: 3, shock: 1 };
    const storm = setActive(state, 'p3');
    view.state = state; view.isCampaign = false;
    view.modeLabel = 'Quick battle — hold the relay. Shock is nearly spent (x0.45).';
    view.selected = storm;
    view.ability = storm.abilities[1]; // Chain Lesson
    view.rangeTiles = abilityRangeTiles(state, storm, view.ability);
    view.hover = { x: 7, y: 3 }; view.cursor = view.hover;
    view.blastTiles = [];
    for (let y = 2; y <= 4; y++) for (let x = 6; x <= 8; x++) view.blastTiles.push({ x, y });
    const target = state.units.find(u => u.id === 'e0');
    view.preview = previewAttack(state, storm, view.ability, target);
    view.previewTarget = target;
    view.floaters = [floater(7, 3, '-4', '#b78cff', 0.3), floater(8, 4, 'CHILL', '#5ec8e8', 0.4),
      floater(5, 6, '+8 shield', '#9fd8ff', 0.35)];
    log(state, 'Warden gains 8 shield.');
    log(state, 'Relay held 1/3 rounds.');
    return;
  }
  // cover: the whole game readable — overlays, ribbon, meters, mid-battle
  const state = midBattle(seed, 1, 3); // Verdant Syllabus, Forest Maze
  place(state, 'p0', 4, 3, 27); place(state, 'p1', 3, 5, 21);
  place(state, 'p2', 2, 1, 24); place(state, 'p3', 4, 6, 19, { chill: 1 });
  place(state, 'p4', 3, 3, 34);
  place(state, 'e0', 7, 3, 16, { marked: 1 }); place(state, 'e1', 8, 2, 12, { burn: 2 });
  place(state, 'e2', 8, 5, 20); place(state, 'e3', 7, 6, 28);
  place(state, 'e4', 6, 5, 14); place(state, 'e5', 9, 1, 18);
  state.adapt.enemy = { pierce: 2, fire: 3, frost: 1, shock: 0 };
  state.adapt.player = { pierce: 1, fire: 2, frost: 0, shock: 3 };
  const lancer = setActive(state, 'p0');
  view.state = state; view.isCampaign = true;
  view.modeLabel = 'Campaign battle 2 of 12 — they have learned fire. Rotate.';
  view.selected = lancer;
  view.moveTiles = [...moveRange(state, lancer).costs.keys()]
    .map(k => { const [x, y] = k.split(',').map(Number); return { x, y }; })
    .filter(t => !(t.x === lancer.x && t.y === lancer.y));
  view.ability = lancer.abilities[1]; // Lesson Charge range overlay
  view.rangeTiles = abilityRangeTiles(state, lancer, view.ability);
  view.hover = { x: 7, y: 3 }; view.cursor = view.hover;
  view.pathTiles = [{ x: 5, y: 3 }, { x: 6, y: 3 }];
  view.floaters = [floater(8, 2, '-6', '#ff7a3c', 0.3), floater(8, 2, '+1 fire adaptation (3)', '#ffd94d', 0.15, true),
    floater(7, 3, 'MARKED', '#ff5e7a', 0.5)];
  view.adaptPulse = { side: 'enemy', type: 'fire', until: 1e15 };
  log(state, 'Pyrebrand hits Ember Imp for 6 fire (x0.67 adapted).');
  log(state, 'The enemy adapts to fire: 3 stack(s), x0.67 damage.');
  log(state, 'Lancer to move — pierce is fresher than fire now.');
}
