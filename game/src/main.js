// main.js — boot, input and the loop. It reads ?shot= to open one of the staged screenshots, or
// starts a normal run; a click moves, fires or selects; the enemy's activations resolve on a timer
// so a turn reads as a sequence rather than a jump.

import { CANVAS_HEIGHT, CANVAS_WIDTH } from './config.js';
import { abilityTargets, resolveAbility, resolveAttack } from './combat.js';
import { canShootTile, keyOf, pixelToTile, unitAt } from './grid.js';
import { drawScene } from './render.js';
import { drawRightPanel, hitTestButton } from './ui.js';
import { currentActor } from './turn-order.js';
import { moveUnitTo } from './units.js';
import { runEnemyActivation } from './ai.js';
import {
  advanceToNextActor,
  buildScene,
  createWorld,
  evaluateMission,
  refreshOverlays,
  selectUnit,
  startBattle,
} from './scenes.js';

const ENEMY_STEP_MILLISECONDS = 520;

/** The ?shot= and ?seed= query, so a screenshot is one URL and always the same board. */
export function readSceneRequest(search = window.location.search) {
  const params = new URLSearchParams(search);
  return {
    shot: params.get('shot'),
    seed: Number(params.get('seed') ?? 1) || 1,
  };
}

/** Start a playable run: a fresh world on the seed, the fastest unit's activation open. */
export function startPlayableRun(seed) {
  return startBattle(createWorld(seed));
}

/** The one click handler: a button first, then the tile under the pointer. */
function handleClick(state, x, y) {
  const button = hitTestButton(state, x, y);
  if (button === 'endTurn') {
    endActorTurn(state);
    return;
  }
  if (button === 'ability') {
    toggleAbilityMode(state);
    return;
  }
  if (button === 'restart') {
    window.location.reload();
    return;
  }
  const tile = pixelToTile(x, y);
  if (!tile) return;
  const occupant = unitAt(state.units, tile.col, tile.row);
  const actor = currentActor(state);
  const isActorsTurn = Boolean(actor) && actor.team === 'player' && state.phase === 'player';
  if (state.abilityMode && isActorsTurn) {
    const targets = abilityTargets(state, actor);
    if (targets.has(keyOf(tile.col, tile.row))) {
      resolveAbility(state, actor, occupant);
      state.abilityMode = false;
      refreshOverlays(state);
      settleAfterAction(state, actor);
      return;
    }
    state.abilityMode = false;
    refreshOverlays(state);
    return;
  }
  if (occupant && occupant.team === 'player') {
    selectUnit(state, occupant.id);
    return;
  }
  if (occupant && occupant.team === 'enemy') {
    state.hoverTargetId = occupant.id;
    if (isActorsTurn && actor && canShootTile(state, actor, occupant.col, occupant.row) && actor.ap >= 1) {
      resolveAttack(state, actor, occupant);
      refreshOverlays(state);
      settleAfterAction(state, actor);
    }
    return;
  }
  if (isActorsTurn && actor && state.reachable.has(keyOf(tile.col, tile.row)) && actor.ap >= 1) {
    const moved = moveUnitTo(state, actor, tile.col, tile.row);
    if (moved.ok) refreshOverlays(state);
  }
}

/** After a move, a shot or an ability: close the mission, or pass on when the AP is gone. */
function settleAfterAction(state, actor) {
  if (evaluateMission(state)) return;
  if (actor.ap <= 0) endActorTurn(state);
}

/** Pass the activation to the next actor, closing the mission when it is decided. */
export function endActorTurn(state) {
  state.abilityMode = false;
  advanceToNextActor(state);
}

/** Show what the selected unit's ability could hit, and wait for a target click. */
export function toggleAbilityMode(state) {
  const actor = currentActor(state);
  if (!actor || actor.team !== 'player' || state.phase !== 'player') return;
  state.abilityMode = !state.abilityMode;
  if (state.abilityMode) {
    state.reachable = new Set();
    state.threatened = abilityTargets(state, actor);
    if (actor.ability === 'bulwark') {
      resolveAbility(state, actor, null);
      state.abilityMode = false;
      refreshOverlays(state);
      settleAfterAction(state, actor);
    }
  } else {
    refreshOverlays(state);
  }
}

/** One enemy activation, run by the AI on the real rules. */
export function stepEnemyActivation(state) {
  const actor = currentActor(state);
  if (!actor || actor.team !== 'enemy') return;
  runEnemyActivation(state, actor);
  if (evaluateMission(state)) return;
  advanceToNextActor(state);
}

/** Draw the board and the panel for the state we are in. */
export function renderFrame(ctx, state) {
  drawScene(ctx, state);
  drawRightPanel(ctx, state);
}

/** Connect the canvas, the pointer, the keyboard and the animation loop. */
export function bootGame(canvas, search = window.location.search) {
  const ctx = canvas.getContext('2d');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const request = readSceneRequest(search);
  const staticScene = Boolean(request.shot);
  const state = staticScene ? buildScene(request.shot, request.seed) : startPlayableRun(request.seed);
  const toCanvasPoint = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CANVAS_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
    };
  };
  if (!staticScene) {
    canvas.addEventListener('click', (event) => {
      const point = toCanvasPoint(event);
      handleClick(state, point.x, point.y);
    });
    canvas.addEventListener('mousemove', (event) => {
      const point = toCanvasPoint(event);
      const tile = pixelToTile(point.x, point.y);
      state.hoverTileKey = tile ? keyOf(tile.col, tile.row) : null;
      const occupant = tile ? unitAt(state.units, tile.col, tile.row) : null;
      state.hoverTargetId = occupant && occupant.team === 'enemy' ? occupant.id : null;
    });
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Space') {
        event.preventDefault();
        endActorTurn(state);
      } else if (event.key === 'e' || event.key === 'E') {
        toggleAbilityMode(state);
      } else if (event.key === 'r' || event.key === 'R') {
        window.location.reload();
      } else if (event.key === 'Escape') {
        state.selectedId = null;
        state.abilityMode = false;
        refreshOverlays(state);
      }
    });
  }
  let enemyClock = 0;
  const loop = (now) => {
    if (!staticScene && state.phase === 'enemy') {
      if (enemyClock === 0) enemyClock = now;
      if (now - enemyClock > ENEMY_STEP_MILLISECONDS) {
        enemyClock = 0;
        stepEnemyActivation(state);
      }
    } else {
      enemyClock = 0;
    }
    renderFrame(ctx, state);
    requestAnimationFrame(loop);
  };
  renderFrame(ctx, state);
  requestAnimationFrame(loop);
  return state;
}

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('game');
  if (canvas) bootGame(canvas);
}
