// terrain.js — what a tile does to the fight. Every modifier is read from the terrain table and
// handed back with the number a preview panel can print, so a shot's "why" always matches its maths.

import {
  COVER_DAMAGE_SCALE,
  COVER_HIT_PENALTY,
  HIGHLAND_DAMAGE_SCALE,
  HIGHLAND_HIT_BONUS,
  TERRAIN,
} from './config.js';

/** The terrain record a tile holds: the floor of the board when nothing is known. */
export function terrainAt(tileMap, col, row) {
  const key = `${col},${row}`;
  const id = tileMap.get(key) ?? 'wall';
  return TERRAIN[id] ?? TERRAIN.wall;
}

/** True when a unit may stand on this tile at all. */
export function isWalkableTile(terrain) {
  return terrain.passable === true;
}

/** True when a shot cannot pass through this tile. */
export function blocksLineOfSight(terrain) {
  return terrain.blocksSight === true;
}

/** The hit chance a defender standing on `terrain` takes away from every attacker: cover, -30. */
export function coverHitPenalty(terrain) {
  return terrain.id === 'cover' ? COVER_HIT_PENALTY : 0;
}

/** The damage multiplier a defender standing on `terrain` applies to what it takes. */
export function coverDamageScale(terrain) {
  return terrain.id === 'cover' ? COVER_DAMAGE_SCALE : 1;
}

/** The hit chance an attacker standing on `terrain` adds to its own shot: highland, +10. */
export function highlandHitBonus(terrain) {
  return terrain.id === 'highland' ? HIGHLAND_HIT_BONUS : 0;
}

/** The damage multiplier an attacker standing on `terrain` applies to its own shot. */
export function highlandDamageScale(terrain) {
  return terrain.id === 'highland' ? HIGHLAND_DAMAGE_SCALE : 1;
}

/** Extra tiles of range an attacker standing on `terrain` gets. */
export function highlandRangeBonus(terrain) {
  return terrain.rangeBonus ?? 0;
}

/** The one-line effect of a terrain, for the legend and the tooltip. */
export function describeTerrain(terrain) {
  switch (terrain.id) {
    case 'highland':
      return 'highland: +1 range, +20% damage, +10 hit';
    case 'cover':
      return 'cover: -30 hit on its holder, -20% damage taken';
    case 'wall':
      return 'wall: impassable, blocks every shot';
    case 'exit':
      return 'exit: stand here to extract and win';
    default:
      return 'floor: open ground, no modifier';
  }
}

/** The short effect tag a tile prints on the board legend row. */
export function terrainTag(terrain) {
  switch (terrain.id) {
    case 'highland':
      return 'RNG +1  DMG +20%';
    case 'cover':
      return 'HIT -30%  DMG -20%';
    case 'wall':
      return 'BLOCKS SHOTS';
    case 'exit':
      return 'WIN HERE';
    default:
      return 'NO MODIFIER';
  }
}
