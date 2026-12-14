// grid.js — the orthogonal board itself: reading the map, neighbours, distance, a Dijkstra
// pathTo, the tiles a unit can reach with its move, the tiles it can shoot, and line of sight.

import {
  BOARD_COLUMNS,
  BOARD_ORIGIN_X,
  BOARD_ORIGIN_Y,
  BOARD_ROWS,
  MAP_LAYOUT,
  TILE_SIZE,
} from './config.js';
import { blocksLineOfSight, highlandRangeBonus, isWalkableTile, terrainAt } from './terrain.js';

/** A stable key for a tile, used by every set and map the board keeps. */
export function keyOf(col, row) {
  return `${col},${row}`;
}

/** True when a column and row are on the board. */
export function isOnBoard(col, row) {
  return col >= 0 && col < BOARD_COLUMNS && row >= 0 && row < BOARD_ROWS;
}

/** Manhattan distance: the step count a unit walks, diagonals counting as two. */
export function distanceBetween(fromCol, fromRow, toCol, toRow) {
  return Math.abs(fromCol - toCol) + Math.abs(fromRow - toRow);
}

/** The map character under a tile, which terrainAt turns into a terrain record. */
export function readMapSymbol(col, row) {
  if (!isOnBoard(col, row)) return 'X';
  const line = MAP_LAYOUT[row] ?? '';
  return line[col] ?? 'X';
}

/** Turns the map's characters into a tile map the rest of the engine reads. */
export function buildTileMap() {
  const symbols = { '.': 'floor', '^': 'highland', '#': 'cover', 'X': 'wall', '>': 'exit' };
  const tileMap = new Map();
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    for (let col = 0; col < BOARD_COLUMNS; col += 1) {
      const symbol = readMapSymbol(col, row);
      tileMap.set(keyOf(col, row), symbols[symbol] ?? 'floor');
    }
  }
  return tileMap;
}

/** The four orthogonal neighbours of a tile that are on the board. */
export function orthogonalNeighbours(col, row) {
  const steps = [
    { col: col + 1, row },
    { col: col - 1, row },
    { col, row: row + 1 },
    { col, row: row - 1 },
  ];
  return steps.filter((tile) => isOnBoard(tile.col, tile.row));
}

/** The unit standing on a tile, or null. Only living units block a tile. */
export function unitAt(units, col, row) {
  return units.find((unit) => unit.alive && unit.col === col && unit.row === row) ?? null;
}

/** Screen pixels of a tile's top-left corner, for render and for hit testing. */
export function tileToPixel(col, row) {
  return {
    x: BOARD_ORIGIN_X + col * TILE_SIZE,
    y: BOARD_ORIGIN_Y + row * TILE_SIZE,
  };
}

/** The tile a screen point falls on, or null when the point is off the board. */
export function pixelToTile(x, y) {
  const col = Math.floor((x - BOARD_ORIGIN_X) / TILE_SIZE);
  const row = Math.floor((y - BOARD_ORIGIN_Y) / TILE_SIZE);
  return isOnBoard(col, row) ? { col, row } : null;
}

/** The centre of a tile in pixels: where a token and a shot marker are drawn. */
export function tileCentre(col, row) {
  return {
    x: BOARD_ORIGIN_X + col * TILE_SIZE + TILE_SIZE / 2,
    y: BOARD_ORIGIN_Y + row * TILE_SIZE + TILE_SIZE / 2,
  };
}

/** The range a shooter has from the tile it stands on: its own range plus highland's +1. */
export function effectiveRange(state, unit, col = unit.col, row = unit.row) {
  const terrain = terrainAt(state.tileMap, col, row);
  return unit.attackRange + highlandRangeBonus(terrain);
}

/**
 * Bresenham walk from one tile centre to another. A shot is blocked when a wall lies strictly
 * between the two tiles; the two end tiles are never counted.
 */
export function hasLineOfSight(state, fromCol, fromRow, toCol, toRow) {
  let x = fromCol;
  let y = fromRow;
  const deltaX = Math.abs(toCol - fromCol);
  const deltaY = Math.abs(toRow - fromRow);
  const stepX = fromCol < toCol ? 1 : -1;
  const stepY = fromRow < toRow ? 1 : -1;
  let error = deltaX - deltaY;
  let guard = 0;
  while (guard < 256) {
    guard += 1;
    if (x === toCol && y === toRow) return true;
    const doubled = error * 2;
    if (doubled > -deltaY) {
      error -= deltaY;
      x += stepX;
    }
    if (doubled < deltaX) {
      error += deltaX;
      y += stepY;
    }
    if (x === toCol && y === toRow) return true;
    if (blocksLineOfSight(terrainAt(state.tileMap, x, y))) return false;
  }
  return true;
}

/**
 * Dijkstra over the board for one unit: every tile it can walk to with at most `budget` move
 * points, each entry carrying the cost paid and the tile it came from, so pathTo can rebuild it.
 * Allies may be walked through, a living enemy may not, and a wall never.
 */
export function reachableTiles(state, unit, budget = unit.moveRange) {
  const start = keyOf(unit.col, unit.row);
  const cost = new Map([[start, 0]]);
  const cameFrom = new Map([[start, null]]);
  const open = [{ col: unit.col, row: unit.row, cost: 0 }];
  while (open.length > 0) {
    open.sort((left, right) => left.cost - right.cost);
    const current = open.shift();
    if (current.cost > (cost.get(keyOf(current.col, current.row)) ?? Infinity)) continue;
    for (const neighbour of orthogonalNeighbours(current.col, current.row)) {
      const terrain = terrainAt(state.tileMap, neighbour.col, neighbour.row);
      if (!isWalkableTile(terrain)) continue;
      const occupant = unitAt(state.units, neighbour.col, neighbour.row);
      if (occupant && occupant.team !== unit.team) continue;
      const stepCost = current.cost + 1;
      if (stepCost > budget) continue;
      const key = keyOf(neighbour.col, neighbour.row);
      if (stepCost < (cost.get(key) ?? Infinity)) {
        cost.set(key, stepCost);
        cameFrom.set(key, keyOf(current.col, current.row));
        open.push({ col: neighbour.col, row: neighbour.row, cost: stepCost });
      }
    }
  }
  const tiles = new Map();
  for (const [key, paid] of cost) {
    if (key === start) continue;
    const [col, row] = key.split(',').map(Number);
    const occupant = unitAt(state.units, col, row);
    if (occupant && occupant.team === unit.team) continue;
    tiles.set(key, { col, row, cost: paid, from: cameFrom.get(key) });
  }
  return tiles;
}

/** The cheapest route from a unit to a tile as a list of tiles, or an empty list when unreachable. */
export function pathTo(state, unit, targetCol, targetRow) {
  const reachable = reachableTiles(state, unit, unit.moveRange);
  const targetKey = keyOf(targetCol, targetRow);
  if (!reachable.has(targetKey)) return [];
  const route = [{ col: targetCol, row: targetRow }];
  let cursor = reachable.get(targetKey);
  while (cursor && cursor.from) {
    const [col, row] = cursor.from.split(',').map(Number);
    route.unshift({ col, row });
    cursor = reachable.get(cursor.from);
  }
  return route;
}

/**
 * Every tile a unit could shoot right now from where it stands, or from an optional tile it would
 * move to first: within effective range and with line of sight. Walls stop a shot, highland adds a
 * tile of reach.
 */
export function tilesInRange(state, unit, fromCol = unit.col, fromRow = unit.row) {
  const range = effectiveRange(state, unit, fromCol, fromRow);
  const tiles = new Set();
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    for (let col = 0; col < BOARD_COLUMNS; col += 1) {
      const distance = distanceBetween(fromCol, fromRow, col, row);
      if (distance === 0 || distance > range) continue;
      if (!hasLineOfSight(state, fromCol, fromRow, col, row)) continue;
      tiles.add(keyOf(col, row));
    }
  }
  return tiles;
}

/** Every tile a unit could shoot at if it walked anywhere it can reach: the red overlay. */
export function tilesThreatenedBy(state, unit) {
  const reachable = reachableTiles(state, unit);
  const tiles = tilesInRange(state, unit);
  for (const tile of reachable.values()) {
    for (const key of tilesInRange(state, unit, tile.col, tile.row)) tiles.add(key);
  }
  return tiles;
}

/** True when a shot from the unit's tile to a target tile is legal: range and sight both hold. */
export function canShootTile(state, unit, targetCol, targetRow) {
  const distance = distanceBetween(unit.col, unit.row, targetCol, targetRow);
  if (distance === 0) return false;
  if (distance > effectiveRange(state, unit)) return false;
  return hasLineOfSight(state, unit.col, unit.row, targetCol, targetRow);
}

/** The exit tile the map ends on, read from the map so a redrawn map keeps working. */
export function findExitTile(state) {
  for (const [key, id] of state.tileMap) {
    if (id === 'exit') {
      const [col, row] = key.split(',').map(Number);
      return { col, row };
    }
  }
  return null;
}
