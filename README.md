# second-lesson-tactics
[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/akhsma/second-lesson-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/akhsma/second-lesson-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# SECOND LESSON — every hit teaches the enemy: they armor against that damage type, so rotate pierce, fire, frost and shock or watch your best attack fade. 12-battle campaign, 144 generated fields, 8 classes, 24 abilities, 18 foe kinds, 36 relics, a squad that remembers every wound

A turn-based tactics game about a dilemma no other tactics game has: **your
best attack gets worse every time it lands.**

## How adaptation works

Four damage types: **pierce, fire, frost, shock**. Every time a faction is
hit by a type, it gains **+1 adaptation stack** in that type (max 6). Damage
of that type against it is multiplied by `(1 - 0.11 × stacks)`, floored at
**×0.34**. Spam fire and by the fourth hit it deals 56%; by the sixth, a
third. Both factions' adaptation meters are always on screen, and the damage
preview states the exact math before you commit — `Fire vs adapted 3: x0.67`,
hit %, damage range, cover/elevation modifiers, and the counterattack you are
about to eat. Counterattacks teach adaptation too. The enemy AI scores the
same multiplier, so foes visibly rotate toward the types you have *not*
adapted to — and between campaign battles the enemy remembers your most-used
type and starts with a stack in it.

## Content

- **Grid tactics**: 11×8 fields; forest cover (−20 to be hit, move cost 2),
  hills (+1 range, +10 hit), water, ruin walls that block line of sight,
  healing shrines, and a relay objective tile.
- **Turn order**: initiative ribbon across the top (next 10 activations),
  interleaved by speed. 2 AP per activation — move once and act once, in
  either order, with undo-move.
- **8 classes, 24 abilities**: Lancer, Pyrebrand, Frostcaller, Stormhand,
  Warden, Field Medic, Sapper, Skirmisher — each a basic attack plus two
  abilities (single / line / blast / chain / ally shapes; burn, chill, stun,
  marked, rooted, shield). Field 5, keep 3 in reserve.
- **18 foe kinds** with an AI that takes cover and high ground, finishes the
  weak, heals its own, retreats when hurt (some kinds), respects taunts, and
  rotates damage types against your adaptation.
- **12-battle campaign**: rout / hold-the-relay / defeat-the-captain
  objectives, a relic draft (1 of 3) after every win, wounds and injuries
  that persist, enemy memory of your favourite type, and a final grade.
  Plus a quick-battle mode.
- **144 generated fields**: 12 biomes × 12 layout templates, seeded
  (`?seed=`), every field validated so both spawns and the relay connect.
- **36 relics** with real engine effects — adaptation decay, type damage,
  cooldowns, chain leaps, a second wind, and more.
- Synthesized WebAudio SFX (each damage type sounds different), no network,
  no libraries, no external assets.

## Controls

| Input | Action |
|---|---|
| Click blue tile | Move (path + terrain costs shown) |
| `1`–`3` or click ability | Target an ability; hover shows the damage preview |
| Click target | Confirm the attack |
| Click a foe | Preview your basic attack against it |
| Arrow keys + `Enter` | Move cursor / confirm |
| `Tab` | Inspect next squad member |
| `Space` | End activation |
| `Esc` | Cancel targeting |
| `H` / `M` | Help overlay / mute |
| `C` / `Q` | Campaign map / quick battle |

## Run

```sh
node serve.ts        # then open http://localhost:8080
node tests.mjs       # 63 engine assertions: BFS, adaptation, preview math,
                     # statuses, AI legality, win/lose, counts, campaign
```

Deterministic screenshot scenes: `?shot=cover|preview|campaign|battle&seed=7`.
