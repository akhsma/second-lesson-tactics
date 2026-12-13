// SECOND LESSON — terrain, 12 biomes x 12 layout templates = 144 generated
// fields. Generation is seeded and every field is validated: both spawn
// zones and the relay must be mutually reachable, or a path is carved.
export const W = 11, H = 8;
export const TERRAIN = {
  '.': { name: 'Plain', cost: 1, pass: true },
  'F': { name: 'Forest', cost: 2, pass: true, cover: 20 },
  'H': { name: 'Hill', cost: 2, pass: true, elevation: true },
  '~': { name: 'Water', cost: 99, pass: false },
  '#': { name: 'Ruin wall', cost: 99, pass: false, blocksLos: true },
  '+': { name: 'Shrine', cost: 1, pass: true, heal: 3 },
  'R': { name: 'Relay', cost: 1, pass: true, relay: true },
};
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const B = (name, ground, alt, forest, hill, water, wall, accent, mix) =>
  ({ name, ground, alt, forest, hill, water, wall, accent, mix });
export const BIOMES = [
  B('Ashen Lessonfield', '#8a7a5e', '#7d6e54', '#5e6b3c', '#a8906a', '#4d7a8a', '#6b5d4f', '#ff7a3c', { F: 8, H: 5, '~': 3, '#': 5 }),
  B('Verdant Syllabus', '#5e8a4d', '#548045', '#2e5e33', '#7aa85e', '#3c7a9a', '#7a7a72', '#a8e063', { F: 14, H: 4, '~': 4, '#': 3 }),
  B('Frozen Recitation', '#b8ccd4', '#a8bcc8', '#4d7a7a', '#d4e2e8', '#5e9ab8', '#8a9aa4', '#5ec8e8', { F: 7, H: 6, '~': 6, '#': 4 }),
  B('Ember Exam Hall', '#6b4a3c', '#5e4034', '#7a5a2e', '#8a5e44', '#c95e2e', '#4d3830', '#ffb03c', { F: 5, H: 5, '~': 4, '#': 8 }),
  B('Stormbound Yard', '#5e6b7a', '#546270', '#3c5e52', '#7a8a9a', '#3c6a9a', '#4d5866', '#b78cff', { F: 8, H: 7, '~': 5, '#': 5 }),
  B('Sunken Archive', '#4d6b6b', '#446161', '#2e5240', '#6b8a7a', '#2e6a8a', '#5e6b66', '#5ee8c8', { F: 9, H: 3, '~': 10, '#': 6 }),
  B('Gilded Amphitheatre', '#a88a54', '#9a7d4a', '#6b7a3c', '#c2a468', '#4d8a9a', '#8a7648', '#ffd94d', { F: 6, H: 8, '~': 2, '#': 7 }),
  B('Thornwood Margin', '#4d6b3c', '#446133', '#274a26', '#688552', '#3c7a7a', '#5e5a48', '#ff5e7a', { F: 16, H: 4, '~': 3, '#': 3 }),
  B('Obsidian Quarry', '#4a4a52', '#42424a', '#3c5e4d', '#62626e', '#3c5e7a', '#33333c', '#ff8a4d', { F: 4, H: 9, '~': 2, '#': 10 }),
  B('Mistral Cliffs', '#7a8a7d', '#6e7d70', '#4d6b52', '#97a894', '#4d7a9a', '#6b7268', '#e8f2ff', { F: 7, H: 10, '~': 4, '#': 4 }),
  B('Cinder Marsh', '#5e5a44', '#54503c', '#3e5238', '#767052', '#4d6a5e', '#4a4638', '#ffb03c', { F: 10, H: 3, '~': 9, '#': 3 }),
  B('The Second Classroom', '#6b5e7a', '#60546e', '#445e6b', '#857796', '#4d5e9a', '#4d425e', '#ffd94d', { F: 8, H: 6, '~': 4, '#': 8 }),
];
// Layout templates: each stamps a recognisable structure, then biome mix scatters.
function scatter(g, rng, ch, n, x0 = 2, x1 = 8) {
  for (let i = 0; i < n; i++) { const x = x0 + Math.floor(rng() * (x1 - x0 + 1)), y = Math.floor(rng() * H);
    if (g[y][x] === '.') g[y][x] = ch; }
}
function cluster(g, rng, ch, n) {
  let x = 2 + Math.floor(rng() * 7), y = Math.floor(rng() * H);
  for (let i = 0; i < n; i++) { if (x >= 2 && x <= 8 && y >= 0 && y < H && g[y][x] === '.') g[y][x] = ch;
    x += Math.floor(rng() * 3) - 1; y += Math.floor(rng() * 3) - 1; }
}
const T = (name, fn) => ({ name, fn });
export const LAYOUTS = [
  T('Open Ground', (g, r, m) => { scatter(g, r, 'F', m.F); scatter(g, r, 'H', m.H); }),
  T('River Crossing', (g, r, m) => { const cx = 4 + Math.floor(r() * 3);
    for (let y = 0; y < H; y++) if (r() > 0.22) g[y][cx] = '~';
    g[Math.floor(r() * H)][cx] = '.'; scatter(g, r, 'F', m.F); scatter(g, r, 'H', m.H); }),
  T('Broken Wall', (g, r, m) => { const cx = 5; const gap = 1 + Math.floor(r() * 6);
    for (let y = 0; y < H; y++) if (Math.abs(y - gap) > 0 && r() > 0.15) g[y][cx] = '#';
    scatter(g, r, 'F', m.F); scatter(g, r, '~', m['~']); }),
  T('Forest Maze', (g, r, m) => { for (let i = 0; i < 5; i++) cluster(g, r, 'F', 5);
    scatter(g, r, 'H', m.H); scatter(g, r, '#', 3); }),
  T('Twin Hills', (g, r, m) => { cluster(g, r, 'H', 6); cluster(g, r, 'H', 6);
    scatter(g, r, 'F', m.F); scatter(g, r, '~', m['~']); }),
  T('Ruined Cross', (g, r, m) => { for (let x = 3; x <= 7; x++) if (x !== 5) g[3][x] = '#';
    for (let y = 1; y <= 6; y++) if (y !== 3 && y !== 4) g[y][5] = '#';
    scatter(g, r, 'F', m.F); scatter(g, r, 'H', m.H); }),
  T('Island Relay', (g, r, m) => { for (let y = 1; y <= 6; y++) for (let x = 3; x <= 7; x++)
      if ((x === 3 || x === 7 || y === 1 || y === 6) && r() > 0.3) g[y][x] = '~';
    scatter(g, r, 'F', m.F); scatter(g, r, 'H', m.H); }),
  T('Choke Points', (g, r, m) => { for (const cx of [3, 7]) for (let y = 0; y < H; y++)
      if (y !== 2 && y !== 5) g[y][cx] = r() > 0.4 ? '#' : 'F';
    scatter(g, r, 'H', m.H); scatter(g, r, '~', m['~']); }),
  T('Shrine Garden', (g, r, m) => { scatter(g, r, 'F', m.F + 4); scatter(g, r, '~', m['~']);
    g[1][5] = '+'; g[6][5] = '+'; }),
  T('High Ground', (g, r, m) => { for (let y = 2; y <= 5; y++) for (let x = 4; x <= 6; x++)
      if (r() > 0.25) g[y][x] = 'H'; scatter(g, r, 'F', m.F); scatter(g, r, '#', m['#']); }),
  T('Scattered Ruins', (g, r, m) => { scatter(g, r, '#', m['#'] + 4); scatter(g, r, 'F', m.F);
    scatter(g, r, 'H', m.H); scatter(g, r, '~', m['~']); }),
  T('Final Examination', (g, r, m) => { cluster(g, r, 'F', 6); cluster(g, r, 'H', 5);
    scatter(g, r, '#', m['#']); scatter(g, r, '~', m['~']); g[0][5] = '+'; g[7][5] = '+'; }),
];

export function fieldName(biomeIdx, layoutIdx) {
  return BIOMES[biomeIdx].name + ' — ' + LAYOUTS[layoutIdx].name;
}
// Generate one of the 144 fields. Deterministic in (biome, layout, seed).
export function generateField(biomeIdx, layoutIdx, seed) {
  const rng = makeRng(seed * 7919 + biomeIdx * 131 + layoutIdx * 17 + 7);
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  LAYOUTS[layoutIdx].fn(g, rng, BIOMES[biomeIdx].mix);
  // shrines: two, off-centre, unless the layout already placed some
  let shrines = g.flat().filter(c => c === '+').length;
  for (let tries = 0; shrines < 2 && tries < 40; tries++) {
    const x = 2 + Math.floor(rng() * 7), y = Math.floor(rng() * H);
    if (g[y][x] === '.') { g[y][x] = '+'; shrines++; }
  }
  g[3 + Math.floor(rng() * 2)][5] = 'R'; // the relay, always centre-field
  for (let y = 0; y < H; y++) for (const x of [0, 1, 9, 10]) // spawn zones stay clear
    if (!TERRAIN[g[y][x]].pass || g[y][x] === 'R') g[y][x] = '.';
  repairConnectivity(g, rng);
  return g.map(row => row.join(''));
}
function reachable(g, sx, sy) {
  const seen = new Set([sx + ',' + sy]), q = [[sx, sy]];
  while (q.length) { const [x, y] = q.pop();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(nx + ',' + ny)) continue;
      if (!TERRAIN[g[ny][nx]].pass) continue; seen.add(nx + ',' + ny); q.push([nx, ny]); } }
  return seen;
}
export function validateField(grid) {
  const g = grid.map(r => [...r]);
  const seen = reachable(g, 0, 3);
  let relay = null;
  g.forEach((row, y) => row.forEach((c, x) => { if (c === 'R') relay = [x, y]; }));
  return { leftToRight: seen.has('10,3') || seen.has('10,4'),
    relayReachable: !!relay && seen.has(relay[0] + ',' + relay[1]), relay };
}
function repairConnectivity(g, rng) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const v = validateField(g.map(r => r.join('')));
    if (v.leftToRight && v.relayReachable) return;
    // carve a wandering plain path from the left spawn toward the right
    let x = 0, y = 3;
    while (x < W - 1) { if (!TERRAIN[g[y][x]].pass) g[y][x] = '.';
      if (rng() > 0.55) x++; else y = Math.max(0, Math.min(H - 1, y + (rng() > 0.5 ? 1 : -1))); }
    if (v.relay) { let [rx, ry] = v.relay; // and a spur to the relay
      while (rx > 0 && !reachable(g, 0, 3).has(rx + ',' + ry)) { rx--; if (!TERRAIN[g[ry][rx]].pass) g[ry][rx] = '.'; } }
  }
}
export const ALL_FIELDS = () => { const out = [];
  for (let b = 0; b < 12; b++) for (let l = 0; l < 12; l++)
    out.push({ biome: b, layout: l, name: fieldName(b, l) });
  return out; };
