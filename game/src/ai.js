// ai.js — the enemy's half of the turn. It weighs every tile it can walk to against every ally it
// could shoot from there, scores the shot with the same previewDamage the player sees, and takes
// the best one; with nothing in range it closes on the nearest ally while preferring cover.

import { previewDamage, resolveAttack } from './combat.js';
import { distanceBetween, reachableTiles, canShootTile, tileCentre } from './grid.js';
import { terrainAt } from './terrain.js';
import { livingUnitsOf, moveUnitTo } from './units.js';

/** How much a tile is worth as a place to end a turn: cover first, highland second. */
export function tileSafety(state, col, row) {
  const terrain = terrainAt(state.tileMap, col, row);
  if (terrain.id === 'cover') return 4;
  if (terrain.id === 'highland') return 2;
  return 0;
}

/** Run one function with the unit standing on a hypothetical tile, then put it back. */
function evaluateFromTile(state, unit, tile, evaluate) {
  const fromCol = unit.col;
  const fromRow = unit.row;
  unit.col = tile.col;
  unit.row = tile.row;
  try {
    return evaluate();
  } finally {
    unit.col = fromCol;
    unit.row = fromRow;
  }
}

/** Score one shot the way the enemy values it: expected damage, a kill bonus, and tile safety. */
function scoreShot(state, enemy, tile, target) {
  const preview = evaluateFromTile(state, enemy, tile, () => previewDamage(state, enemy, target));
  if (!preview.inRange) return null;
  const expected = (preview.damage * preview.hitChance) / 100;
  const killBonus = preview.lethal ? 12 : 0;
  const exposedPenalty = preview.hitChance < 40 ? 2 : 0;
  return expected + killBonus + tileSafety(state, tile.col, tile.row) - exposedPenalty;
}

/**
 * The enemy's whole decision: which tile to stand on and which ally to shoot. When no ally is in
 * range from anywhere it can walk, it advances toward the closest one instead, and it avoids
 * parking next to a Breaker that still has its shove.
 */
export function planEnemyTurn(state, enemy) {
  const reachable = reachableTiles(state, enemy);
  const tiles = [{ col: enemy.col, row: enemy.row, cost: 0 }, ...reachable.values()];
  const allies = livingUnitsOf(state.units, 'player');
  let best = { score: -Infinity, tile: { col: enemy.col, row: enemy.row }, target: null };
  for (const tile of tiles) {
    for (const ally of allies) {
      if (!ally.alive) continue;
      const score = scoreShot(state, enemy, tile, ally);
      if (score === null) continue;
      const shoveRisk = allies.some(
        (other) =>
          other.alive &&
          other.ability === 'shove' &&
          Math.abs(other.col - tile.col) + Math.abs(other.row - tile.row) === 1,
      )
        ? 2.5
        : 0;
      const total = score - shoveRisk;
      if (total > best.score) best = { score: total, tile, target: ally };
    }
  }
  if (best.target) return best;
  // Nothing to shoot: close the distance, and stand in cover when a step is free.
  let advance = { score: -Infinity, tile: { col: enemy.col, row: enemy.row }, target: null };
  for (const tile of tiles) {
    let nearest = Infinity;
    for (const ally of allies) {
      if (!ally.alive) continue;
      nearest = Math.min(nearest, distanceBetween(tile.col, tile.row, ally.col, ally.row));
    }
    const score = -nearest * 4 + tileSafety(state, tile.col, tile.row);
    if (score > advance.score) advance = { score, tile, target: null };
  }
  return advance;
}

/**
 * Take the enemy's activation: walk the planned tile, fire at the planned target, and spend a
 * second action point on a second shot when one is still legal. Returns the lines to log.
 */
export function runEnemyActivation(state, enemy) {
  const plan = planEnemyTurn(state, enemy);
  if (plan.tile.col !== enemy.col || plan.tile.row !== enemy.row) {
    const moved = moveUnitTo(state, enemy, plan.tile.col, plan.tile.row);
    if (moved.ok) {
      state.log.unshift({ text: `${enemy.name} repositions`, tone: 'info' });
    }
  }
  const shots = [];
  let guard = 0;
  while (enemy.ap >= 1 && guard < 2) {
    guard += 1;
    const target = planEnemyTurn(state, enemy).target;
    if (!target || !target.alive) break;
    if (!canShootTile(state, enemy, target.col, target.row)) break;
    shots.push(resolveAttack(state, enemy, target));
    state.highlight = { from: tileCentre(enemy.col, enemy.row), to: tileCentre(target.col, target.row), tone: 'enemy' };
  }
  return shots;
}

/** The ally an enemy would shoot first, for the threat line the panel prints on hover. */
export function scariestTarget(state, enemy) {
  let best = { score: -Infinity, target: null };
  for (const ally of livingUnitsOf(state.units, 'player')) {
    if (!canShootTile(state, enemy, ally.col, ally.row)) continue;
    const preview = previewDamage(state, enemy, ally);
    const score = (preview.damage * preview.hitChance) / 100 + (preview.lethal ? 8 : 0);
    if (score > best.score) best = { score, target: ally };
  }
  return best.target;
}
