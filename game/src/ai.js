// SECOND LESSON — enemy AI. Scores every reachable tile x ready ability x
// legal target by expected damage (which already includes the adaptation
// multiplier, so foes visibly prefer damage types you have NOT adapted to),
// kill value, healing, cover/elevation, and retreat for skittish kinds.
import { moveRange, targetsFor, previewAttack, inAbilityRange, terrainAt,
  relayTile, manhattan, doMove, applyAbility, alive, unitAt, key } from './engine.js';

export function chooseAiAction(state, unit) {
  const range = moveRange(state, unit);
  const tiles = [...range.costs.keys()].map(k => { const [x, y] = k.split(',').map(Number); return { x, y }; });
  const hurt = unit.hp <= unit.maxHp * 0.3;
  const relay = relayTile(state);
  const taunter = unit.tauntedBy ? state.units.find(u => u.id === unit.tauntedBy && u.alive) : null;
  let best = null;
  const consider = (score, plan) => { if (!best || score > best.score) best = { score, ...plan }; };

  for (const tile of tiles) {
    const from = { x: unit.x, y: unit.y };
    unit.x = tile.x; unit.y = tile.y; // evaluate as if standing there
    let tileScore = 0;
    const terr = terrainAt(state, tile.x, tile.y);
    if (terr === 'F') tileScore += 2.5;            // cover
    if (terr === 'H') tileScore += 2;              // elevation
    if (terr === '+') tileScore += 2;              // shrine
    if (tile.x === relay.x && tile.y === relay.y && state.objective === 'relay') tileScore += 9;
    const foes = alive(state, unit.side === 'player' ? 'enemy' : 'player');
    const nearest = Math.min(...foes.map(f => manhattan(unit, f)), 99);
    if (hurt && unit.retreats) tileScore += nearest * 1.6;   // fall back
    else tileScore -= nearest * 0.35;                        // close in
    consider(tileScore - 4, { moveTo: tile, ability: null }); // move-only fallback
    for (const ability of unit.abilities) {
      if (unit.cooldowns[ability.id]) continue;
      const targets = ability.heal || ability.shield
        ? alive(state, unit.side).filter(u => inAbilityRange(state, unit, ability, u.x, u.y))
        : foes.filter(u => inAbilityRange(state, unit, ability, u.x, u.y));
      for (const target of targets) {
        if (taunter && !ability.heal && target !== taunter &&
            inAbilityRange(state, unit, ability, taunter.x, taunter.y)) continue;
        let score = tileScore;
        if (ability.heal) {
          const missing = target.maxHp - target.hp;
          if (missing < 3) continue;
          score += Math.min(ability.heal, missing) * 1.1;
        } else if (ability.shield) {
          if (target.shield > 4) continue;
          score += 5;
        } else {
          const affected = targetsFor(state, unit, ability, target.x, target.y);
          for (const t of affected.length ? affected : [target]) {
            const p = previewAttack(state, unit, ability, t);
            score += p.expected * 1.6;
            score += (1 - p.mult) * -6;              // avoid adapted types
            if (p.dmgMax >= t.hp) score += 14;        // finish the weak
            score += (1 - t.hp / t.maxHp) * 5;        // prefer weakest / high value
            if (ability.status && !t.status[ability.status]) score += 3;
            if (p.counter) score -= p.counter.dmg * 0.7;
          }
        }
        consider(score, { moveTo: tile, ability, target: { x: target.x, y: target.y } });
      }
    }
    unit.x = from.x; unit.y = from.y;
  }
  return best;
}
// Run one full AI activation (move + act in the better order). Returns events.
export function executeAiActivation(state, unit) {
  const events = [];
  if (!unit.alive || state.over) return events;
  const plan = chooseAiAction(state, unit);
  if (!plan) return events;
  // act first if the target is already in range and moving would break it
  const actNow = plan.ability && inAbilityRange(state, unit, plan.ability, plan.target.x, plan.target.y) &&
    (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y) &&
    (() => { const f = { x: unit.x, y: unit.y }; unit.x = plan.moveTo.x; unit.y = plan.moveTo.y;
      const ok = inAbilityRange(state, unit, plan.ability, plan.target.x, plan.target.y);
      unit.x = f.x; unit.y = f.y; return !ok; })();
  if (actNow) events.push(...applyAbility(state, unit, plan.ability, plan.target.x, plan.target.y));
  if (unit.alive && !unit.moved && (plan.moveTo.x !== unit.x || plan.moveTo.y !== unit.y)) {
    const from = { x: unit.x, y: unit.y };
    const path = doMove(state, unit, plan.moveTo.x, plan.moveTo.y);
    if (path) events.push({ kind: 'move', unitId: unit.id, path, from });
  }
  if (!actNow && plan.ability && unit.alive && !unit.acted &&
      inAbilityRange(state, unit, plan.ability, plan.target.x, plan.target.y) &&
      unitAt(state, plan.target.x, plan.target.y)) {
    events.push(...applyAbility(state, unit, plan.ability, plan.target.x, plan.target.y));
  }
  return events;
}
export { key };
