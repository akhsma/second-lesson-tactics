// SECOND LESSON — the four damage types and the eight player classes.
// Every class carries a basic attack plus two abilities: 8 x 3 = 24 abilities.
// Ability fields: type (damage type), range [min,max] in Manhattan tiles, shape
// (single | blast | line | chain | self | ally), dmg [min,max], hit (base %),
// cd (cooldown in activations), status applied on hit, and special flags
// (heal, shield, push, pierceLine...). The engine reads only this table.
export const TYPES = ['pierce', 'fire', 'frost', 'shock'];
export const TYPE_META = {
  pierce: { label: 'Pierce', color: '#e8c15a', glyph: 'P' },
  fire:   { label: 'Fire',   color: '#ff7a3c', glyph: 'F' },
  frost:  { label: 'Frost',  color: '#5ec8e8', glyph: 'C' },
  shock:  { label: 'Shock',  color: '#b78cff', glyph: 'S' },
};
export const STATUSES = {
  burn:   { label: 'Burn',   glyph: 'B', color: '#ff7a3c', desc: '2 damage at activation start' },
  chill:  { label: 'Chill',  glyph: 'C', color: '#5ec8e8', desc: '-2 move, -10 hit' },
  stun:   { label: 'Stun',   glyph: '!', color: '#ffd94d', desc: 'loses next activation' },
  marked: { label: 'Marked', glyph: 'M', color: '#ff5e7a', desc: '+25% damage taken' },
  rooted: { label: 'Rooted', glyph: 'R', color: '#7ad67a', desc: 'cannot move' },
  shield: { label: 'Shield', glyph: 'O', color: '#9fd8ff', desc: 'absorbs damage first' },
};
const A = (id, name, type, range, shape, dmg, hit, cd, extra = {}) =>
  ({ id, name, type, range, shape, dmg, hit, cd, ...extra });

export const CLASSES = [
  { id: 'lancer', name: 'Lancer', glyph: 'L', shape: 'spear', color: '#e8c15a', hp: 30, move: 5, speed: 7,
    role: 'Pierce melee. Charges in a straight line; the first lesson enemies learn.',
    abilities: [
      A('lance', 'Lance Thrust', 'pierce', [1, 1], 'single', [7, 10], 92, 0),
      A('charge', 'Lesson Charge', 'pierce', [2, 4], 'line', [6, 9], 88, 2, { status: 'marked', note: 'line of tiles, marks survivors' }),
      A('sweep', 'Sweeping Arc', 'pierce', [1, 1], 'blast', [4, 6], 90, 3, { note: 'hits every adjacent foe' }),
    ] },
  { id: 'pyrebrand', name: 'Pyrebrand', glyph: 'Y', shape: 'flame', color: '#ff7a3c', hp: 24, move: 4, speed: 5,
    role: 'Fire artillery. Blast shapes that teach whole squads at once — use sparingly.',
    abilities: [
      A('ember', 'Ember Bolt', 'fire', [2, 4], 'single', [6, 9], 85, 0, { status: 'burn' }),
      A('cinderfall', 'Cinderfall', 'fire', [2, 5], 'blast', [5, 8], 82, 3, { status: 'burn', radius: 1, note: '3x3 blast, burns' }),
      A('brand', 'Brand of Lessons', 'fire', [1, 3], 'single', [3, 5], 90, 2, { status: 'marked', note: 'marks: +25% damage taken' }),
    ] },
  { id: 'frostcaller', name: 'Frostcaller', glyph: 'F', shape: 'crystal', color: '#5ec8e8', hp: 24, move: 4, speed: 6,
    role: 'Frost control. Chills and roots so the rotation has time to work.',
    abilities: [
      A('shard', 'Ice Shard', 'frost', [2, 4], 'single', [5, 8], 88, 0, { status: 'chill' }),
      A('rimefield', 'Rimefield', 'frost', [2, 4], 'blast', [3, 5], 85, 3, { status: 'chill', radius: 1, note: '3x3 blast, chills' }),
      A('deepfreeze', 'Deep Freeze', 'frost', [1, 3], 'single', [4, 6], 80, 3, { status: 'rooted', note: 'roots the target' }),
    ] },
  { id: 'stormhand', name: 'Stormhand', glyph: 'T', shape: 'bolt', color: '#b78cff', hp: 25, move: 5, speed: 8,
    role: 'Shock skirmisher. Chain lightning leaps to neighbours; stuns open windows.',
    abilities: [
      A('arc', 'Arc Lash', 'shock', [1, 3], 'single', [5, 8], 88, 0),
      A('chain', 'Chain Lesson', 'shock', [2, 4], 'chain', [5, 7], 85, 3, { note: 'leaps to up to 2 neighbours' }),
      A('overcharge', 'Overcharge', 'shock', [1, 2], 'single', [4, 6], 78, 3, { status: 'stun', note: 'stuns: target skips activation' }),
    ] },
  { id: 'warden', name: 'Warden', glyph: 'W', shape: 'shield', color: '#7ad67a', hp: 38, move: 4, speed: 4,
    role: 'Shield wall. Taunts, shields allies, and eats the hits others cannot.',
    abilities: [
      A('mace', 'Mace of Office', 'pierce', [1, 1], 'single', [6, 8], 90, 0),
      A('aegis', 'Aegis Oath', 'shock', [0, 2], 'ally', [0, 0], 100, 2, { shield: 8, note: 'ally gains 8 shield' }),
      A('taunt', 'Second Bell', 'shock', [1, 2], 'blast', [2, 4], 88, 3, { radius: 1, taunt: true, note: 'foes nearby must target the Warden' }),
    ] },
  { id: 'medic', name: 'Field Medic', glyph: 'M', shape: 'cross', color: '#ff9fb0', hp: 25, move: 5, speed: 6,
    role: 'Healer with a shock prod. Keeps the squad — and its wounds — alive.',
    abilities: [
      A('prod', 'Shock Prod', 'shock', [1, 1], 'single', [4, 6], 90, 0, { status: 'chill' }),
      A('stitch', 'Field Stitch', 'frost', [0, 3], 'ally', [0, 0], 100, 1, { heal: 9, note: 'heal an ally for 9' }),
      A('cauterize', 'Cauterize', 'fire', [1, 3], 'single', [5, 7], 86, 2, { status: 'burn', note: 'burns; clears your chill' }),
    ] },
  { id: 'sapper', name: 'Sapper', glyph: 'S', shape: 'bomb', color: '#d8a24d', hp: 26, move: 4, speed: 5,
    role: 'Fire bombs and frost charges. Reshapes where the fight happens.',
    abilities: [
      A('bomblet', 'Bomblet', 'fire', [2, 4], 'blast', [4, 6], 84, 0, { radius: 1, note: 'small 3x3 blast' }),
      A('frostcharge', 'Frost Charge', 'frost', [2, 4], 'blast', [3, 5], 84, 2, { status: 'chill', radius: 1, note: '3x3 blast, chills' }),
      A('breach', 'Breach Spike', 'pierce', [1, 2], 'single', [7, 10], 86, 3, { note: 'heavy single spike' }),
    ] },
  { id: 'skirmisher', name: 'Skirmisher', glyph: 'K', shape: 'bow', color: '#a8e063', hp: 26, move: 6, speed: 9,
    role: 'Pierce ranged. Long reach from hills; marks targets for the rotation.',
    abilities: [
      A('shot', 'Long Shot', 'pierce', [3, 5], 'single', [6, 9], 84, 0),
      A('pinning', 'Pinning Shot', 'frost', [2, 5], 'single', [4, 6], 86, 2, { status: 'rooted', note: 'roots the target' }),
      A('volley', 'Volley', 'pierce', [2, 4], 'blast', [3, 5], 82, 3, { radius: 1, note: '3x3 volley' }),
    ] },
];
export const classById = id => CLASSES.find(c => c.id === id);
export const ALL_ABILITIES = CLASSES.flatMap(c => c.abilities.map(a => ({ ...a, cls: c.id })));
