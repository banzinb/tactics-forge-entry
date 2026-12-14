// tools/preview.mjs — run the engine with no browser: build each staged scene, print the board as
// ASCII, the damage preview numbers and every scene precondition that a screenshot depends on.

import { buildScene, createWorld, startBattle, advanceToNextActor } from '../game/src/scenes.js';
import { previewDamage, whyMissed } from '../game/src/combat.js';
import { BOARD_COLUMNS, BOARD_ROWS } from '../game/src/config.js';
import { terrainAt } from '../game/src/terrain.js';
import { unitAt, keyOf } from '../game/src/grid.js';

function asciiBoard(state) {
  const symbolFor = (unit) => {
    if (!unit) return '.';
    if (unit.team === 'player') return unit.classId[0].toUpperCase();
    return unit.classId[0].toLowerCase();
  };
  const lines = [];
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    let line = '';
    for (let col = 0; col < BOARD_COLUMNS; col += 1) {
      const unit = unitAt(state.units, col, row);
      if (unit) line += symbolFor(unit);
      else {
        const terrain = terrainAt(state.tileMap, col, row);
        line += terrain.id === 'floor' ? '.' : terrain.id === 'highland' ? '^' : terrain.id === 'cover' ? '#' : terrain.id === 'wall' ? 'X' : '>';
      }
      line += ' ';
    }
    lines.push(line);
  }
  return lines.join('\n');
}

function report(name, state) {
  console.log(`\n===== scene: ${name} =====`);
  console.log(asciiBoard(state));
  console.log(`phase=${state.phase} round=${state.round} orderIndex=${state.orderIndex} current=${state.order[state.orderIndex]}`);
  for (const unit of state.units) {
    console.log(
      `  ${unit.id.padEnd(3)} ${unit.team.padEnd(6)} ${unit.name.padEnd(9)} @${unit.col},${unit.row} hp=${unit.hp}/${unit.maxHp} ap=${unit.ap} alive=${unit.alive}`,
    );
  }
  const selected = state.units.find((unit) => unit.id === state.selectedId);
  if (selected) {
    console.log(`  selected=${selected.name} reachable=${state.reachable.size} threatened=${state.threatened.size}`);
  }
  const target = state.hoverTargetId ? state.units.find((unit) => unit.id === state.hoverTargetId) : null;
  if (selected && target) {
    const preview = previewDamage(state, selected, target);
    console.log(
      `  preview: dist=${preview.distance} range=${preview.range} hit=${preview.hitChance}% dmg=${preview.damage} lethal=${preview.lethal} canAttack=${preview.canAttack} blockers=[${preview.blockers}]`,
    );
    console.log(`  why: ${whyMissed(state, selected, target).map((reason) => reason.text).join(' | ')}`);
  }
  console.log(`  log: ${state.log.slice(0, 3).map((line) => line.text).join(' // ')}`);
}

for (const name of ['deploy', 'combat', 'result']) {
  report(name, buildScene(name, 1));
}

// A whole playable run with a dull policy, to prove the loop and the AI terminate.
const state = startBattle(createWorld(7));
let guard = 0;
while (state.phase !== 'result' && guard < 400) {
  guard += 1;
  const actor = state.order[state.orderIndex] ? state.units.find((unit) => unit.id === state.order[state.orderIndex]) : null;
  if (!actor) break;
  if (actor.team === 'enemy') {
    const { runEnemyActivation } = await import('../game/src/ai.js');
    runEnemyActivation(state, actor);
  } else {
    // walk toward the nearest living enemy, then shoot whatever is in range
    const { reachableTiles, canShootTile, distanceBetween } = await import('../game/src/grid.js');
    const { moveUnitTo, livingUnitsOf } = await import('../game/src/units.js');
    const { resolveAttack } = await import('../game/src/combat.js');
    const foes = livingUnitsOf(state.units, 'enemy');
    if (foes.length === 0) break;
    let target = null;
    for (const foe of foes) {
      if (canShootTile(state, actor, foe.col, foe.row)) {
        target = foe;
        break;
      }
    }
    if (!target) {
      const tiles = reachableTiles(state, actor);
      let best = null;
      for (const tile of tiles.values()) {
        let nearest = Infinity;
        for (const foe of foes) nearest = Math.min(nearest, distanceBetween(tile.col, tile.row, foe.col, foe.row));
        if (!best || nearest < best.nearest) best = { tile, nearest };
      }
      if (best) moveUnitTo(state, actor, best.tile.col, best.tile.row);
      for (const foe of foes) {
        if (canShootTile(state, actor, foe.col, foe.row)) {
          target = foe;
          break;
        }
      }
    }
    if (target) resolveAttack(state, actor, target);
  }
  advanceToNextActor(state);
}
console.log(`\n===== full run ===== phase=${state.phase} round=${state.round} guard=${guard}`);
console.log(JSON.stringify(state.result, null, 2));
