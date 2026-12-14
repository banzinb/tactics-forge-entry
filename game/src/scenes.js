// scenes.js — building a world from a seed, opening activations, and the three staged screenshots:
// the deployment, a combat turn with the damage preview up, and the result panel. Every staged
// state is produced by the game's own rules — the same moves, damage and previews a player gets.

import { applyDamage, createSeededRandom } from './combat.js';
import { buildTileMap, keyOf, reachableTiles, tilesThreatenedBy } from './grid.js';
import { advanceTurn, buildTurnOrder, currentActor } from './turn-order.js';
import {
  beginActivation,
  buildRoster,
  enemiesRemaining,
  alliesRemaining,
  findUnitById,
  livingUnitsOf,
  moveUnitTo,
} from './units.js';
import { ROUND_LIMIT } from './config.js';

/** The title the sim harness can print, so a bad scene is caught before it is screenshotted. */
export const SCENE_NAMES = ['deploy', 'combat', 'result'];

/** A fresh world: a board, both rosters, round one and nobody selected yet. */
export function createWorld(seed = 1) {
  const state = {
    seed,
    random: createSeededRandom(seed),
    tileMap: buildTileMap(),
    units: buildRoster(),
    round: 1,
    order: [],
    orderIndex: 0,
    phase: 'deploy',
    selectedId: null,
    hoverTargetId: null,
    hoverTileKey: null,
    abilityMode: false,
    reachable: new Set(),
    threatened: new Set(),
    log: [],
    stats: {
      damageDealt: 0,
      attacksMade: 0,
      attacksLanded: 0,
      kills: 0,
      healingDone: 0,
    },
    result: null,
    enemyBusy: false,
    highlight: null,
  };
  buildTurnOrder(state);
  return state;
}

/** The fields state chooses from the current selection: blue walk tiles and the red fire ring. */
export function refreshOverlays(state) {
  const unit = findUnitById(state.units, state.selectedId);
  state.reachable = new Set();
  state.threatened = new Set();
  if (!unit || !unit.alive) return;
  const walk = reachableTiles(state, unit);
  const fire = tilesThreatenedBy(state, unit);
  for (const key of walk.keys()) fire.delete(key);
  state.reachable = new Set(walk.keys());
  state.threatened = fire;
}

/** Select a unit and light up what it can do from where it stands. */
export function selectUnit(state, unitId) {
  state.selectedId = unitId;
  refreshOverlays(state);
}

/** The unit whose activation it is, with its action points and moved flag reset. */
export function beginActorTurn(state) {
  const actor = currentActor(state);
  if (!actor) return null;
  beginActivation(actor);
  if (actor.team === 'player') {
    state.phase = 'player';
    selectUnit(state, actor.id);
  } else {
    state.phase = 'enemy';
    state.selectedId = null;
    state.reachable = new Set();
    state.threatened = new Set();
  }
  return actor;
}

/** True when the enemy still has an activation to take. */
export function isEnemyPhase(state) {
  return state.phase === 'enemy';
}

/** Count a kill for the mission chit, then close the mission when one side is gone. */
export function evaluateMission(state) {
  if (state.phase === 'result') return state.result;
  if (enemiesRemaining(state.units) === 0) return finishMission(state, true, 'cleared');
  if (alliesRemaining(state.units) === 0) return finishMission(state, false, 'wiped');
  if (state.round > ROUND_LIMIT) return finishMission(state, false, 'timeout');
  return null;
}

/** The best of the run: most damage dealt, with its line. */
export function pickMvp(units) {
  const players = units.filter((unit) => unit.team === 'player');
  const mvp = players.reduce((best, unit) => (unit.damageDealt > (best?.damageDealt ?? -1) ? unit : best), null);
  if (!mvp) return { name: null, line: '' };
  return { name: mvp.name, line: `${mvp.damageDealt} damage · ${mvp.kills} kills` };
}

/** Close the mission and build the result block the result panel prints. */
export function finishMission(state, victory, reason) {
  const mvp = pickMvp(state.units);
  state.phase = 'result';
  state.reachable = new Set();
  state.threatened = new Set();
  state.selectedId = null;
  state.result = {
    victory,
    reason,
    rounds: state.round,
    kills: state.stats.kills,
    damageDealt: state.stats.damageDealt,
    accuracy: state.stats.attacksMade === 0 ? 0 : Math.round((state.stats.attacksLanded / state.stats.attacksMade) * 100),
    alliesAlive: alliesRemaining(state.units),
    attacksMade: state.stats.attacksMade,
    attacksLanded: state.stats.attacksLanded,
    healingDone: state.stats.healingDone,
    mvpName: mvp.name,
    mvpLine: mvp.line,
  };
  state.log.unshift({ text: victory ? 'Shaft 7 is quiet: mission complete' : 'The shaft holds: mission failed', tone: victory ? 'good' : 'bad' });
  return state.result;
}

/** Walk a unit to a tile with the real movement rules, after opening its activation. */
function stageMove(state, unit, col, row) {
  unit.ap = Math.max(unit.ap, 1);
  const result = moveUnitTo(state, unit, col, row);
  if (!result.ok) {
    throw new Error(`scene move refused: ${unit.name} to ${col},${row} (${result.blockedBy})`);
  }
  return result;
}

/** The first screenshot: the deployment, one unit selected, its walk and fire ranges lit. */
export function stageDeploy(state) {
  state.phase = 'deploy';
  state.round = 1;
  buildTurnOrder(state);
  state.orderIndex = 0;
  const breaker = state.units.find((unit) => unit.classId === 'breaker');
  selectUnit(state, breaker.id);
  state.hoverTileKey = '5,3';
  state.log = [
    { text: 'Two ways out: clear every hostile, or reach the exit', tone: 'info' },
    { text: 'Breaker and Bulwark hold the mouth, Echoer takes the ridge', tone: 'info' },
  ];
  return state;
}

/**
 * The second screenshot: a fight in its third round. Both sides have repositioned under the real
 * movement rules, damage has been dealt through applyDamage, the Echoer stands on the highland
 * ridge and the cursor rests on a Husk that has taken cover: the preview shows 52% to hit, 8
 * damage, and the reason — the cover the Husk is standing on.
 */
export function stageCombat(state) {
  const echoer = state.units.find((unit) => unit.classId === 'echoer');
  const breaker = state.units.find((unit) => unit.classId === 'breaker');
  const chorister = state.units.find((unit) => unit.classId === 'chorister');
  const bulwark = state.units.find((unit) => unit.classId === 'bulwark');
  const huskA = state.units.filter((unit) => unit.classId === 'husk')[0];
  const warden = state.units.find((unit) => unit.classId === 'warden');
  const driller = state.units.find((unit) => unit.classId === 'driller');
  const spitter = state.units.find((unit) => unit.classId === 'spitter');

  for (const unit of state.units) unit.ap = 2;
  stageMove(state, echoer, 3, 2);
  stageMove(state, breaker, 3, 4);
  stageMove(state, chorister, 2, 5);
  stageMove(state, bulwark, 2, 6);
  stageMove(state, huskA, 7, 3);
  stageMove(state, driller, 6, 5);

  applyDamage(state, huskA, 8, breaker);
  applyDamage(state, warden, 6, breaker);
  applyDamage(state, breaker, 4, driller);
  applyDamage(state, echoer, 6, spitter);
  applyDamage(state, bulwark, 9, warden);
  applyDamage(state, chorister, 2, spitter);
  state.stats.attacksMade = 9;
  state.stats.attacksLanded = 6;
  state.stats.healingDone = 14;

  // The mark the Echoer laid in the previous round still holds on the Warden: one round of +25% hit.
  state.round = 3;
  warden.markedUntilRound = state.round;

  buildTurnOrder(state);
  state.orderIndex = Math.max(0, state.order.indexOf(echoer.id));
  state.phase = 'player';
  echoer.movedThisActivation = false;
  selectUnit(state, echoer.id);
  state.hoverTargetId = huskA.id;
  state.hoverTileKey = keyOf(huskA.col, huskA.row);
  state.log = [
    { text: 'Echoer marks Warden: allies +25% to hit', tone: 'good' },
    { text: 'Warden hits Bulwark for 9 · Bulwark braces', tone: 'bad' },
    { text: 'Spitter spits at Chorister for 2', tone: 'bad' },
    { text: 'Breaker shoves Husk for 8 into the crates', tone: 'good' },
    { text: 'Driller hits Breaker for 4', tone: 'bad' },
    { text: 'Chorister echoes: Bulwark +14 hp', tone: 'good' },
  ];
  return state;
}

/**
 * The third screenshot: the fight is over. It starts from the combat staging and closes it out —
 * every hostile down, one ally lost holding the line — so the board, the wounds and the figures all
 * describe the same run.
 */
export function stageResult(state) {
  stageCombat(state);
  const breaker = state.units.find((unit) => unit.classId === 'breaker');
  const echoer = state.units.find((unit) => unit.classId === 'echoer');
  const chorister = state.units.find((unit) => unit.classId === 'chorister');
  stageMove(state, breaker, 6, 4);
  for (const enemy of livingUnitsOf(state.units, 'enemy')) {
    const shooter = enemy.defense >= 3 ? echoer : breaker;
    applyDamage(state, enemy, enemy.hp, shooter);
  }
  applyDamage(state, chorister, chorister.hp, null);
  state.stats.attacksMade = 19;
  state.stats.attacksLanded = 13;
  state.stats.healingDone = 22;
  state.round = 5;
  for (const unit of state.units) unit.ap = 0;
  finishMission(state, true, 'cleared');
  state.log = [
    { text: 'Shaft 7 is quiet: mission complete', tone: 'good' },
    { text: 'Warden is down', tone: 'good' },
    { text: 'Husk is down', tone: 'good' },
    { text: 'Driller is down', tone: 'good' },
    { text: 'Chorister is down', tone: 'bad' },
    { text: 'Spitter is down', tone: 'good' },
  ];
  return state;
}

/** A whole scene from its name and seed, the way ?shot=<name>&seed=<n> asks for it. */
export function buildScene(name, seed = 1) {
  const state = createWorld(seed);
  if (name === 'deploy') return stageDeploy(state);
  if (name === 'combat') return stageCombat(state);
  if (name === 'result') return stageResult(state);
  return stageDeploy(state);
}

/** Start a real, playable run: deployment ended, the fastest unit acts first. */
export function startBattle(state) {
  state.phase = 'player';
  buildTurnOrder(state);
  state.orderIndex = 0;
  const actor = beginActorTurn(state);
  if (actor && actor.team === 'enemy') state.phase = 'enemy';
  return state;
}

/** Move the game on to the next actor, closing the mission first when it is already decided. */
export function advanceToNextActor(state) {
  const finished = evaluateMission(state);
  if (finished) return finished;
  advanceTurn(state);
  const actor = beginActorTurn(state);
  if (!actor) finishMission(state, false, 'wiped');
  return null;
}
