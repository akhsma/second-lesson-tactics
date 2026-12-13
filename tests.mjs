// SECOND LESSON — engine tests. Run: node tests.mjs
import assert from 'node:assert';
import { createBattle, moveRange, adaptMult, previewAttack, applyAbility,
  startActivation, endActivation, activeUnit, checkEnd, initiativeRibbon,
  makeCampaign, battleConfig, draftRelics, applyBattleResult, campaignGrade,
  modsFromRelics, lineOfSight, chainTargets, damageFor, hitChance } from './game/src/engine.js';
import { chooseAiAction, executeAiActivation } from './game/src/ai.js';
import { CLASSES, ALL_ABILITIES } from './game/src/data-classes.js';
import { FOES } from './game/src/data-foes.js';
import { RELICS } from './game/src/data-relics.js';
import { ALL_FIELDS, generateField, validateField } from './game/src/data-biomes.js';

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; console.log('ok', n, '-', msg); };
const eq = (a, b, msg) => { assert.equal(a, b, msg); n++; console.log('ok', n, '-', msg); };
const plain = Array.from({ length: 8 }, () => '...........');
const battle = (cfg = {}) => createBattle({ seed: 7, grid: plain.map(r => r), ...cfg });

// counts
eq(CLASSES.length, 8, '8 player classes');
eq(ALL_ABILITIES.length, 24, '24 abilities (8 x basic+2)');
eq(FOES.length, 18, '18 foe kinds');
eq(RELICS.length, 36, '36 relics');
eq(ALL_FIELDS().length, 144, '144 generated fields (12 biomes x 12 layouts)');
for (let b = 0; b < 12; b++) for (let l = 0; l < 12; l++) {
  const v = validateField(generateField(b, l, 7));
  assert.ok(v.leftToRight && v.relayReachable, `field ${b}/${l} reachable`);
}
ok(true, 'all 144 fields validated reachable (spawns + relay)');
eq(generateField(3, 5, 42).join('/'), generateField(3, 5, 42).join('/'),
  'seeded determinism: same seed, same field');
assert.notEqual(generateField(3, 5, 42).join('/'), generateField(3, 5, 43).join('/'));
ok(true, 'different seed, different field');

// adaptation math
eq(adaptMult(0), 1, 'adaptation 0 stacks = x1.00');
assert.ok(Math.abs(adaptMult(3) - 0.67) < 1e-9); ok(true, 'adaptation 3 stacks = x0.67');
eq(adaptMult(6), 0.34, 'adaptation 6 stacks = x0.34 floor');
eq(adaptMult(99), 0.34, 'adaptation capped at 6 stacks');

// BFS + terrain costs
{
  const grid = plain.slice(); grid[3] = '...FF......'; grid[4] = '...~~......'; grid[2] = '...##......';
  const s = createBattle({ seed: 1, grid });
  const lancer = s.units[0]; lancer.x = 1; lancer.y = 3;
  const range = moveRange(s, lancer);
  eq(range.costs.get('2,3'), 1, 'BFS: plain step costs 1');
  eq(range.costs.get('3,3'), 3, 'BFS: forest costs 2 to enter');
  eq(range.costs.get('4,3'), 5, 'BFS: second forest tile costs 2 more');
  ok(!range.costs.has('3,4'), 'BFS: water impassable');
  ok(!range.costs.has('3,2'), 'BFS: ruin wall impassable');
  ok(!lineOfSight(s, 1, 2, 6, 2), 'ruin wall blocks line of sight');
  ok(lineOfSight(s, 1, 3, 6, 3), 'forest does not block line of sight');
  // cannot pass through enemies
  const foe = s.units.find(u => u.side === 'enemy'); foe.x = 2; foe.y = 3;
  const r2 = moveRange(s, lancer);
  ok(!r2.costs.has('2,3'), 'BFS: cannot stop on / pass through an enemy tile cheaply');
}

// damage preview math + hit modifiers
{
  const grid = plain.slice(); grid[3] = '..H..F.....';
  const s = createBattle({ seed: 2, grid });
  const pyre = s.units.find(u => u.kind === 'pyrebrand'); pyre.x = 2; pyre.y = 3;
  const foe = s.units.find(u => u.side === 'enemy'); foe.x = 5; foe.y = 3;
  s.adapt.enemy.fire = 3;
  const p = previewAttack(s, pyre, pyre.abilities[0], foe);
  eq(p.stacks, 3, 'preview shows adaptation stacks');
  assert.ok(Math.abs(p.mult - 0.67) < 1e-9); ok(true, 'preview multiplier x0.67 at 3 stacks');
  ok(p.mods.some(m => m.includes('hill')), 'preview lists hill elevation modifier');
  ok(p.mods.some(m => m.includes('forest')), 'preview lists forest cover modifier');
  eq(p.hit, 85 + 10 - 20, 'hit chance = base + hill - forest cover');
  const fresh = damageFor(s, pyre, pyre.abilities[0], foe, 10);
  eq(fresh.dmg, 7, 'damage 10 fire vs adapted 3 rounds to 7');
  foe.x = 3; foe.y = 3; // adjacent: counterattack warning
  const p2 = previewAttack(s, pyre, pyre.abilities[0], foe);
  ok(p2.counter && p2.counter.dmg > 0, 'preview warns about counterattack + damage');
}

// applying abilities: adaptation gain, statuses, chain, heal, shield
{
  const s = battle();
  const pyre = s.units.find(u => u.kind === 'pyrebrand'); pyre.x = 4; pyre.y = 3;
  const foe = s.units.find(u => u.side === 'enemy'); foe.x = 6; foe.y = 3; foe.hp = foe.maxHp = 60;
  s.rng = () => 0.01; // always hit, min roll
  applyAbility(s, pyre, pyre.abilities[0], foe.x, foe.y);
  eq(s.adapt.enemy.fire, 1, 'a fire hit teaches +1 fire adaptation');
  ok(foe.status.burn, 'ember bolt applies burn');
  ok(pyre.acted, 'acting spends the action');
  const storm = s.units.find(u => u.kind === 'stormhand'); storm.x = 4; storm.y = 5;
  const foes = s.units.filter(u => u.side === 'enemy');
  foes[1].x = 6; foes[1].y = 5; foes[2].x = 7; foes[2].y = 5; foes[3].x = 8; foes[3].y = 5;
  const chain = chainTargets(s, storm, foes[1]);
  ok(chain.length >= 3, 'chain lightning leaps to neighbours');
  const warden = s.units.find(u => u.kind === 'warden'); warden.x = 3; warden.y = 3;
  applyAbility(s, warden, warden.abilities[1], pyre.x, pyre.y);
  eq(pyre.shield, 8, 'aegis oath grants 8 shield');
}

// initiative, activation lifecycle, shrine, stun
{
  const grid = plain.slice(); grid[1] = '.+.........';
  const s = createBattle({ seed: 3, grid });
  const ribbon = initiativeRibbon(s, 10);
  eq(ribbon.length, 10, 'initiative ribbon shows next 10 activations');
  ok(ribbon[0].speed >= ribbon[1].speed, 'ribbon ordered by speed');
  const { unit } = startActivation(s);
  ok(unit && unit.ap === 2, 'activation starts with 2 AP');
  const hurt = s.units[0]; hurt.x = 1; hurt.y = 1; hurt.hp = 10;
  s.queue = [hurt.id, ...s.queue.filter(id => id !== hurt.id)]; s.qIndex = 0;
  startActivation(s);
  eq(hurt.hp, 13, 'shrine heals 3 at activation start');
  hurt.status.stun = 1; startActivation(s);
  eq(hurt.ap, 0, 'stun loses the activation');
  endActivation(s);
  ok(!hurt.status.stun, 'status ticks down after activation');
}

// AI: legal full activation, prefers unadapted types
{
  const s = battle();
  for (const u of s.units) { if (u.side === 'enemy') { u.x = 6; } }
  const foes = s.units.filter(u => u.side === 'enemy');
  foes.forEach((f, i) => { f.x = 6; f.y = i; });
  s.units.filter(u => u.side === 'player').forEach((u, i) => { u.x = 4; u.y = i + 1; });
  const before = foes[0].x + ',' + foes[0].y;
  const events = executeAiActivation(s, foes[0]);
  ok(Array.isArray(events), 'AI completes a full enemy activation');
  ok(foes[0].x >= 0 && foes[0].x < 11 && foes[0].y >= 0 && foes[0].y < 8,
    'AI ends on a legal tile');
  const plan = chooseAiAction(s, foes[1]);
  ok(plan && plan.moveTo, 'AI always produces a plan');
  // adaptation preference: a shock foe vs heavily shock-adapted squad scores lower
  const s2 = battle(); const priest = s2.units.find(u => u.side === 'enemy');
  priest.abilities = [{ id: 'x', name: 'zap', type: 'shock', range: [1, 4], shape: 'single', dmg: [6, 6], hit: 90, cd: 0 }];
  const target = s2.units[0]; target.x = 5; target.y = 3; priest.x = 7; priest.y = 3;
  const freshScore = previewAttack(s2, priest, priest.abilities[0], target).expected;
  s2.adapt.player.shock = 6;
  const adaptedScore = previewAttack(s2, priest, priest.abilities[0], target).expected;
  ok(adaptedScore < freshScore / 2, 'adapted type is worth less than half — AI rotates away');
}

// win / lose detection
{
  const s = battle();
  s.units.filter(u => u.side === 'enemy').forEach(u => { u.alive = false; u.hp = 0; });
  eq(checkEnd(s), 'player', 'rout objective: all foes down = victory');
  const s2 = battle({ objective: 'captain', captainIndex: 0 });
  const captain = s2.units.find(u => u.isCaptain); captain.alive = false;
  eq(checkEnd(s2), 'player', 'captain objective: captain down = victory');
  const s3 = battle({ objective: 'relay' }); s3.relayHold = 3;
  eq(checkEnd(s3), 'player', 'relay objective: held 3 rounds = victory');
  const s4 = battle();
  s4.units.filter(u => u.side === 'player').forEach(u => { u.alive = false; });
  eq(checkEnd(s4), 'enemy', 'squad wiped = defeat');
}

// relics modify the engine, not just the text
{
  const mods = modsFromRelics(['emberheart', 'swiftboots', 'ironration', 'forgetful']);
  eq(mods.dmgFire, 1, 'relic mod: +1 fire damage');
  eq(mods.adaptDecay, 1, 'relic mod: adaptation decay');
  const s = createBattle({ seed: 4, grid: plain, relics: ['swiftboots', 'ironration'] });
  eq(s.units[0].move, 6, 'swift boots: lancer move 5 -> 6');
  eq(s.units[0].maxHp, 34, 'iron rations: lancer max HP 30 -> 34');
}

// campaign progression: wounds, memory, draft, grade
{
  const c = makeCampaign(7);
  eq(c.roster.length, 8, 'campaign roster has all 8 classes');
  eq(c.fielded.length, 5, 'campaign fields a squad of 5');
  const cfg = battleConfig(c);
  eq(cfg.playerClasses.length, 5, 'battle config fields 5');
  ok(cfg.foes.length >= 4, 'battle config has an enemy squad');
  const s = createBattle(cfg);
  s.winner = 'player'; s.over = true;
  s.units.filter(u => u.side === 'player')[0].hp = 9;
  s.units.filter(u => u.side === 'player')[1].alive = false;
  s.typeHits.player = { fire: 12, pierce: 3 };
  applyBattleResult(c, s);
  eq(c.battle, 1, 'campaign advances after a battle');
  eq(c.wins, 1, 'campaign counts the win');
  ok(c.roster.some(r => r.injured), 'fallen unit is injured next battle');
  ok(c.roster.some(r => r.hp === 9), 'wounds persist between battles');
  const cfg2 = battleConfig(c);
  eq(cfg2.startAdaptEnemy.fire, 1, 'enemy remembers: +1 starting adaptation in most-used type');
  const draft = draftRelics(c);
  eq(draft.length, 3, 'relic draft offers 3 choices');
  ok(draft.every(r => !c.relics.includes(r.id)), 'draft never offers an owned relic');
  c.wins = 12; c.fallenTotal = 0; c.roundsTotal = 55;
  eq(campaignGrade(c), 'S', 'flawless campaign grades S');
  const objectives = new Set();
  const c2 = makeCampaign(7);
  for (let i = 0; i < 12; i++) { c2.battle = i; objectives.add(battleConfig(c2).objective); }
  eq(objectives.size, 3, 'campaign uses rout, relay and captain objectives');
}
console.log(`\nAll ${n} assertions passed.`);
