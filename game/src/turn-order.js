// turn-order.js — who acts next and who acts after that. Each round is sorted by speed, the strip
// at the top of the screen prints the current actor and the next six, and advanceTurn is the one
// place a round ends.

import { findUnitById, livingUnits } from './units.js';

/** A round's acting order: fastest first, ties broken by unit id so a seed always repeats. */
export function sortBySpeed(units) {
  return [...units].sort((left, right) => {
    if (right.speed !== left.speed) return right.speed - left.speed;
    return left.id.localeCompare(right.id);
  });
}

/** Build the order list for a fresh round from whoever is still standing. */
export function buildTurnOrder(state) {
  state.order = sortBySpeed(livingUnits(state.units)).map((unit) => unit.id);
  state.orderIndex = 0;
  return state.order;
}

/** The unit whose activation it is, or null between turns. */
export function currentActor(state) {
  const id = state.order[state.orderIndex];
  return id ? findUnitById(state.units, id) : null;
}

/**
 * Hand the activation to the next living unit. A unit that died earlier in the round is skipped;
 * when the list runs out the round counter rises and the order is rebuilt from who is left.
 */
export function advanceTurn(state) {
  for (let guard = 0; guard < 64; guard += 1) {
    state.orderIndex += 1;
    if (state.orderIndex >= state.order.length) {
      state.round += 1;
      buildTurnOrder(state);
      if (state.order.length === 0) return null;
    }
    const actor = currentActor(state);
    if (actor && actor.alive) return actor;
  }
  return null;
}

/**
 * The strip's data: the acting unit first, then the next `count` living units, wrapping into the
 * rounds after this one so the strip is always full while a fight is on.
 */
export function orderPreview(state, count = 6) {
  const living = livingUnits(state.units);
  if (living.length === 0) return [];
  const upcoming = [];
  const remaining = state.order
    .slice(state.orderIndex)
    .map((id) => findUnitById(state.units, id))
    .filter((unit) => unit && unit.alive);
  upcoming.push(...remaining);
  let extraRound = 1;
  while (upcoming.length < count + 1 && extraRound <= 3) {
    upcoming.push(...sortBySpeed(living));
    extraRound += 1;
  }
  // Each unit appears once: a second lap would read as a duplicate actor.
  const seen = new Set();
  const strip = [];
  for (const unit of upcoming) {
    if (seen.has(unit.id)) continue;
    seen.add(unit.id);
    strip.push({ unit, isCurrent: strip.length === 0, lap: 0 });
    if (strip.length >= count + 1) break;
  }
  return strip;
}

/** True when the acting unit belongs to the enemy side, so the AI takes over. */
export function isEnemyActivation(state) {
  const actor = currentActor(state);
  return Boolean(actor) && actor.team === 'enemy';
}

/** How many actors are still to act in this round, the counter the panel prints. */
export function actorsLeftThisRound(state) {
  return state.order
    .slice(state.orderIndex)
    .map((id) => findUnitById(state.units, id))
    .filter((unit) => unit && unit.alive).length;
}
