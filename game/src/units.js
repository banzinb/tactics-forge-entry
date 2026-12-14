// units.js — building the two rosters from their templates, and the small queries the rest of
// the engine asks about a unit: is it alive, which side is it on, what is left of it.

import { ENEMY_DEPLOYMENT, ENEMY_TEMPLATES, PLAYER_DEPLOYMENT, PLAYER_TEMPLATES } from './config.js';
import { pathTo } from './grid.js';

/** One unit built from its template: the stats are copied so a fight never edits the template. */
export function createUnit(template, team, col, row, index) {
  const prefix = team === 'player' ? 'p' : 'e';
  return {
    id: `${prefix}${index}`,
    classId: template.classId,
    name: template.name,
    role: template.role,
    team,
    col,
    row,
    hp: template.hp,
    maxHp: template.hp,
    attack: template.attack,
    defense: template.defense,
    moveRange: template.moveRange,
    attackRange: template.attackRange,
    speed: template.speed,
    accuracy: template.accuracy,
    ability: template.ability ?? null,
    abilityName: template.abilityName ?? null,
    abilityHint: template.abilityHint ?? null,
    abilityShort: template.abilityShort ?? null,
    color: template.color,
    dark: template.dark,
    shape: template.shape,
    alive: true,
    ap: 0,
    movedThisActivation: false,
    markedUntilRound: 0,
    guardedUntilRound: 0,
    damageDealt: 0,
    damageTaken: 0,
    attacksMade: 0,
    attacksLanded: 0,
    kills: 0,
    killsBy: 0,
  };
}

/** The four player units, on the mine-mouth side of the board. */
export function spawnPlayerRoster() {
  return PLAYER_DEPLOYMENT.map((spot, index) =>
    createUnit(PLAYER_TEMPLATES[spot.classId], 'player', spot.col, spot.row, index + 1),
  );
}

/** The enemy force holding the shaft, one of each kind plus a second Husk. */
export function spawnEnemyRoster() {
  return ENEMY_DEPLOYMENT.map((spot, index) =>
    createUnit(ENEMY_TEMPLATES[spot.classId], 'enemy', spot.col, spot.row, index + 1),
  );
}

/** Both rosters in one list, players first: the order the turn queue sorts from. */
export function buildRoster() {
  return [...spawnPlayerRoster(), ...spawnEnemyRoster()];
}

/** Every unit still standing, either side. */
export function livingUnits(units) {
  return units.filter((unit) => unit.alive);
}

/** Every unit of one side still standing. */
export function livingUnitsOf(units, team) {
  return units.filter((unit) => unit.alive && unit.team === team);
}

/** A unit by id, or null. */
export function findUnitById(units, id) {
  return units.find((unit) => unit.id === id) ?? null;
}

/** True when the unit is on the board and has hit points left. */
export function isUnitAlive(unit) {
  return Boolean(unit) && unit.alive === true && unit.hp > 0;
}

/** True when this unit is marked, so every ally's shot at it is easier. */
export function isMarked(unit, round) {
  return Boolean(unit) && unit.markedUntilRound >= round;
}

/** True while the unit stands next to a Bulwark that spent its guard this round. */
export function isGuarded(unit, units, round) {
  if (!unit) return false;
  return units.some(
    (guard) =>
      guard.alive &&
      guard.team === unit.team &&
      guard.ability === 'bulwark' &&
      guard.guardedUntilRound >= round &&
      Math.abs(guard.col - unit.col) + Math.abs(guard.row - unit.row) === 1,
  );
}

/** The hit points left as a 0..1 share, for a bar. */
export function healthFraction(unit) {
  if (!unit || unit.maxHp <= 0) return 0;
  return Math.max(0, Math.min(1, unit.hp / unit.maxHp));
}

/** A short tag the panels print beside a unit: its class and side. */
export function unitTagline(unit) {
  return unit.team === 'player' ? `${unit.name} · ally` : `${unit.name} · hostile`;
}

/** The unit the player has selected, or null when nothing is selected. */
export function selectedUnit(state) {
  return findUnitById(state.units, state.selectedId);
}

/** The enemy under the cursor, or null. */
export function hoveredUnit(state) {
  return findUnitById(state.units, state.hoverTargetId);
}

/**
 * Walk a unit to a tile it can actually reach: costs one action point, records that it moved this
 * activation (which costs 5% hit on its next shot) and refuses a tile that is off its path.
 */
export function moveUnitTo(state, unit, col, row) {
  if (unit.ap < 1) return { ok: false, blockedBy: 'NO AP LEFT' };
  const route = pathTo(state, unit, col, row);
  if (route.length === 0) return { ok: false, blockedBy: 'UNREACHABLE' };
  unit.col = col;
  unit.row = row;
  unit.ap -= 1;
  unit.movedThisActivation = true;
  return { ok: true, route };
}

/** Open an activation: two action points, and the moved flag cleared so the shot bonus resets. */
export function beginActivation(unit) {
  unit.ap = 2;
  unit.movedThisActivation = false;
}

/** How many enemies are still alive: the objective counter. */
export function enemiesRemaining(units) {
  return livingUnitsOf(units, 'enemy').length;
}

/** How many player units are still alive. */
export function alliesRemaining(units) {
  return livingUnitsOf(units, 'player').length;
}
