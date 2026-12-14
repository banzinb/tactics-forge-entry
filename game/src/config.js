// config.js — every constant the tactics engine reads in one place: the board dimensions,
// the tile map of the Echo Mine, the terrain table, the unit templates for both sides and the
// tuning numbers that combat, terrain and the AI share. Nothing here draws or decides anything.

export const BOARD_COLUMNS = 10;
export const BOARD_ROWS = 8;
export const TILE_SIZE = 64;
export const BOARD_ORIGIN_X = 32;
export const BOARD_ORIGIN_Y = 132;

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

// AP each activation hands out: one move and one attack, or two attacks, or a move and an ability.
export const ACTION_POINTS_PER_ACTIVATION = 2;
export const MOVE_COST = 1;
export const ATTACK_COST = 1;
export const ABILITY_COST = 1;

// Hard stop so a stalemate cannot run forever; the objective banner shows the round limit.
export const ROUND_LIMIT = 12;

// The map, one string per row, read top to bottom. Columns are characters.
//   .  floor      ^  highland (+1 range, +20% damage, +10% hit)
//   #  cover      (target behind it: -30% hit on it, -20% damage it takes)
//   X  wall       (impassable, blocks line of sight)
//   >  exit       (a unit that stands here extracts: mission won)
export const MAP_LAYOUT = [
  '..^..#..^.',
  '.#..X..#..',
  '...^..X..>',
  '..#..^.#..',
  '.X....^...',
  '..#.X...#.',
  '...^..#...',
  '.....^....',
];

// Terrain table. `attackBonus` is added to the attacker's hit chance from that tile,
// `attackDamageScale` multiplies its damage, `defenseHitPenalty` is subtracted from the hit
// chance of anyone shooting the unit standing there, `defenseDamageScale` multiplies what that
// unit takes. `rangeBonus` is added to a shooter's range from that tile.
export const TERRAIN = {
  floor: {
    id: 'floor',
    label: 'FLOOR',
    passable: true,
    blocksSight: false,
    attackBonus: 0,
    attackDamageScale: 1,
    rangeBonus: 0,
    defenseHitPenalty: 0,
    defenseDamageScale: 1,
    fill: '#233242',
    edge: '#31465b',
    glyph: '',
  },
  highland: {
    id: 'highland',
    label: 'HIGHLAND',
    passable: true,
    blocksSight: false,
    attackBonus: 10,
    attackDamageScale: 1.2,
    rangeBonus: 1,
    defenseHitPenalty: 0,
    defenseDamageScale: 1,
    fill: '#33502f',
    edge: '#4a7038',
    glyph: '^',
  },
  cover: {
    id: 'cover',
    label: 'COVER',
    passable: true,
    blocksSight: false,
    attackBonus: 0,
    attackDamageScale: 1,
    rangeBonus: 0,
    defenseHitPenalty: 30,
    defenseDamageScale: 0.8,
    fill: '#54402a',
    edge: '#6f5636',
    glyph: '#',
  },
  wall: {
    id: 'wall',
    label: 'WALL',
    passable: false,
    blocksSight: true,
    attackBonus: 0,
    attackDamageScale: 1,
    rangeBonus: 0,
    defenseHitPenalty: 0,
    defenseDamageScale: 1,
    fill: '#0f151c',
    edge: '#1b2530',
    glyph: 'X',
  },
  exit: {
    id: 'exit',
    label: 'EXIT',
    passable: true,
    blocksSight: false,
    attackBonus: 0,
    attackDamageScale: 1,
    rangeBonus: 0,
    defenseHitPenalty: 0,
    defenseDamageScale: 1,
    fill: '#123c44',
    edge: '#2f8f9c',
    glyph: '>',
  },
};

// Player roster: four classes, each with one ability the other three can build on.
export const PLAYER_TEMPLATES = {
  breaker: {
    classId: 'breaker',
    name: 'Breaker',
    role: 'Melee / shove',
    hp: 34,
    attack: 11,
    defense: 3,
    moveRange: 4,
    attackRange: 1,
    speed: 7,
    accuracy: 78,
    ability: 'shove',
    abilityName: 'SHOVE',
    abilityHint: 'Push the target 1 tile and deal 4',
    abilityShort: 'shove 1 tile',
    color: '#f0a63c',
    dark: '#7a4d11',
    shape: 'square',
  },
  echoer: {
    classId: 'echoer',
    name: 'Echoer',
    role: 'Ranged / mark',
    hp: 24,
    attack: 9,
    defense: 2,
    moveRange: 3,
    attackRange: 4,
    speed: 8,
    accuracy: 72,
    ability: 'mark',
    abilityName: 'MARK',
    abilityHint: 'Mark the target: allies gain +25% hit on it',
    abilityShort: '+25% allied hit',
    color: '#59c6e8',
    dark: '#17546b',
    shape: 'diamond',
  },
  chorister: {
    classId: 'chorister',
    name: 'Chorister',
    role: 'Support / echo',
    hp: 26,
    attack: 5,
    defense: 2,
    moveRange: 3,
    attackRange: 2,
    speed: 6,
    accuracy: 70,
    ability: 'echo',
    abilityName: 'ECHO',
    abilityHint: 'Heal an ally 10 and give it +1 AP',
    abilityShort: 'heal 10, +1 AP',
    color: '#6fdca0',
    dark: '#1a5b36',
    shape: 'cross',
  },
  bulwark: {
    classId: 'bulwark',
    name: 'Bulwark',
    role: 'Anchor / guard',
    hp: 40,
    attack: 8,
    defense: 5,
    moveRange: 2,
    attackRange: 1,
    speed: 4,
    accuracy: 76,
    ability: 'bulwark',
    abilityName: 'GUARD',
    abilityHint: 'Adjacent allies take 40% less until your next turn',
    abilityShort: 'allies -40% dmg',
    color: '#cbb489',
    dark: '#5e5033',
    shape: 'hexagon',
  },
};

// Enemy roster: four kinds, each punished by a different terrain or ability.
export const ENEMY_TEMPLATES = {
  husk: {
    classId: 'husk',
    name: 'Husk',
    role: 'Melee pack',
    hp: 20,
    attack: 8,
    defense: 1,
    moveRange: 3,
    attackRange: 1,
    speed: 6,
    accuracy: 75,
    color: '#e2604f',
    dark: '#6d1f16',
    shape: 'circle',
  },
  spitter: {
    classId: 'spitter',
    name: 'Spitter',
    role: 'Ranged acid',
    hp: 16,
    attack: 10,
    defense: 0,
    moveRange: 2,
    attackRange: 3,
    speed: 5,
    accuracy: 70,
    color: '#c05ce0',
    dark: '#4a1a5c',
    shape: 'triangle',
  },
  warden: {
    classId: 'warden',
    name: 'Warden',
    role: 'Heavy guard',
    hp: 32,
    attack: 12,
    defense: 4,
    moveRange: 2,
    attackRange: 2,
    speed: 3,
    accuracy: 74,
    color: '#a33b3b',
    dark: '#4d1414',
    shape: 'tower',
  },
  driller: {
    classId: 'driller',
    name: 'Driller',
    role: 'Fast striker',
    hp: 14,
    attack: 7,
    defense: 0,
    moveRange: 5,
    attackRange: 1,
    speed: 9,
    accuracy: 72,
    color: '#e0793c',
    dark: '#6b2f0f',
    shape: 'arrow',
  },
};

// Where each side starts. The player deploys on the mine-mouth side, the enemy holds the shaft.
export const PLAYER_DEPLOYMENT = [
  { classId: 'echoer', col: 0, row: 2 },
  { classId: 'breaker', col: 1, row: 4 },
  { classId: 'chorister', col: 0, row: 5 },
  { classId: 'bulwark', col: 1, row: 7 },
];

export const ENEMY_DEPLOYMENT = [
  { classId: 'driller', col: 5, row: 3 },
  { classId: 'husk', col: 7, row: 4 },
  { classId: 'husk', col: 6, row: 6 },
  { classId: 'spitter', col: 8, row: 1 },
  { classId: 'warden', col: 9, row: 5 },
];

export const EXIT_TILE = { col: 9, row: 2 };

// Combat tuning, all named so previewDamage can cite the term it used.
export const HIGHLAND_HIT_BONUS = 10;
export const HIGHLAND_DAMAGE_SCALE = 1.2;
export const COVER_HIT_PENALTY = 30;
export const COVER_DAMAGE_SCALE = 0.8;
export const MARK_HIT_BONUS = 25;
export const MARK_DAMAGE_SCALE = 1.25;
export const MARK_DURATION_ROUNDS = 1;
export const MOVED_HIT_PENALTY = 5;
export const GUARD_DAMAGE_SCALE = 0.6;
export const MINIMUM_HIT_CHANCE = 5;
export const MAXIMUM_HIT_CHANCE = 95;
export const MINIMUM_DAMAGE = 1;

export const PALETTE = {
  page: '#0b1016',
  pageGlow: '#101b26',
  panel: '#131c27',
  panelEdge: '#28394b',
  panelInner: '#0e1520',
  ink: '#e8eef6',
  inkDim: '#8fa3b8',
  inkFaint: '#5d7286',
  accent: '#f0a63c',
  accentCool: '#59c6e8',
  moveTint: 'rgba(64, 142, 232, 0.34)',
  moveEdge: 'rgba(130, 195, 255, 0.9)',
  attackTint: 'rgba(236, 70, 70, 0.17)',
  attackEdge: 'rgba(255, 116, 104, 0.75)',
  hostile: '#e2604f',
  friendly: '#59c6e8',
  good: '#6fdca0',
  warn: '#f0c04a',
  bad: '#f0614a',
  gridLine: 'rgba(140, 170, 200, 0.16)',
  shadow: 'rgba(0, 0, 0, 0.45)',
};

export const TEXT_FONT = "'Segoe UI', system-ui, -apple-system, sans-serif";
export const MONO_FONT = "'Consolas', ui-monospace, monospace";
