// SECOND LESSON — 18 foe kinds. Each foe has a basic attack (its damage type)
// and one signature ability tag the AI uses. retreats: kinds that fall back
// when badly hurt. captain: kinds that can lead a "defeat the captain" battle.
const F = (id, name, glyph, shape, color, hp, move, speed, type, range, dmg, tag, extra = {}) =>
  ({ id, name, glyph, shape, color, hp, move, speed, type, range, dmg, tag, ...extra });

export const FOES = [
  F('husk', 'Lesson Husk', 'h', 'blob', '#9a8f7a', 20, 4, 5, 'pierce', [1, 1], [5, 7], 'none'),
  F('emberimp', 'Ember Imp', 'e', 'flame', '#ff8a4d', 16, 5, 8, 'fire', [1, 3], [4, 7], 'burn'),
  F('rimewisp', 'Rime Wisp', 'r', 'crystal', '#7ad0e8', 15, 5, 9, 'frost', [2, 4], [4, 6], 'chill', { retreats: true }),
  F('sparkmite', 'Spark Mite', 's', 'bolt', '#c09aff', 14, 6, 10, 'shock', [1, 2], [3, 6], 'chain'),
  F('pikebone', 'Pikebone', 'p', 'spear', '#d8d0b8', 24, 4, 5, 'pierce', [1, 2], [6, 8], 'marked'),
  F('ashhound', 'Ash Hound', 'a', 'hound', '#c96a4d', 20, 6, 9, 'fire', [1, 1], [6, 9], 'burn'),
  F('glacierback', 'Glacierback', 'g', 'shell', '#a8d8e8', 36, 3, 3, 'frost', [1, 1], [6, 8], 'rooted'),
  F('coilpriest', 'Coil Priest', 'c', 'bolt', '#a87ae0', 20, 4, 6, 'shock', [2, 4], [5, 8], 'stun'),
  F('thornarcher', 'Thorn Archer', 't', 'bow', '#8ab86a', 18, 5, 7, 'pierce', [3, 5], [5, 8], 'none', { retreats: true }),
  F('magmawarden', 'Magma Warden', 'm', 'shield', '#e06a3c', 34, 3, 4, 'fire', [1, 2], [6, 9], 'blast'),
  F('frostseer', 'Frost Seer', 'f', 'crystal', '#5eb8d8', 19, 4, 6, 'frost', [2, 5], [5, 7], 'chill', { retreats: true }),
  F('stormrider', 'Storm Rider', 'v', 'hound', '#b78cff', 22, 6, 9, 'shock', [1, 2], [5, 8], 'chain'),
  F('ironchaplain', 'Iron Chaplain', 'i', 'shield', '#b8bcc4', 30, 4, 5, 'pierce', [1, 1], [7, 9], 'heal'),
  F('cinderwitch', 'Cinder Witch', 'w', 'flame', '#ff6a5e', 18, 4, 7, 'fire', [2, 4], [6, 9], 'blast', { retreats: true }),
  F('deepcold', 'Deep Cold', 'd', 'blob', '#4d8ab8', 28, 3, 4, 'frost', [1, 3], [6, 8], 'rooted'),
  F('galvanist', 'Galvanist', 'n', 'bolt', '#d8c15a', 21, 5, 7, 'shock', [2, 4], [5, 7], 'stun'),
  F('oathbreaker', 'Oathbreaker', 'o', 'spear', '#e05e7a', 30, 5, 8, 'pierce', [1, 1], [8, 11], 'marked', { captain: true }),
  F('secondteacher', 'The Second Teacher', '2', 'crown', '#ffd94d', 44, 4, 7, 'shock', [1, 4], [7, 10], 'chain', { captain: true }),
];
export const foeById = id => FOES.find(f => f.id === id);

// A foe's two usable abilities, built from its row: basic + signature.
export function foeAbilities(foe) {
  const basic = { id: foe.id + '-basic', name: foe.name + ' strike', type: foe.type,
    range: foe.range, shape: 'single', dmg: foe.dmg, hit: 86, cd: 0 };
  const sig = { id: foe.id + '-sig', name: foe.name + ' signature', type: foe.type,
    range: foe.range, shape: foe.tag === 'blast' ? 'blast' : foe.tag === 'chain' ? 'chain' : foe.tag === 'heal' ? 'ally' : 'single',
    dmg: foe.tag === 'heal' ? [0, 0] : [Math.max(2, foe.dmg[0] - 1), foe.dmg[1]],
    hit: 82, cd: 3, radius: 1 };
  if (['burn', 'chill', 'rooted', 'marked', 'stun'].includes(foe.tag)) sig.status = foe.tag;
  if (foe.tag === 'heal') sig.heal = 8;
  return foe.tag === 'none' ? [basic] : [basic, sig];
}
