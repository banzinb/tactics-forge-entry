// combat.js — the maths behind a shot and the resolver that commits it: previewDamage is what the
// preview panel prints before you fire, whyMissed is the list of reasons a shot is not certain,
// resolveAttack rolls the one random number in the game and applies the damage.

import {
  ATTACK_COST,
  ABILITY_COST,
  GUARD_DAMAGE_SCALE,
  MARK_DAMAGE_SCALE,
  MARK_DURATION_ROUNDS,
  MAXIMUM_HIT_CHANCE,
  MINIMUM_DAMAGE,
  MINIMUM_HIT_CHANCE,
  MOVED_HIT_PENALTY,
  MARK_HIT_BONUS,
} from './config.js';
import { canShootTile, distanceBetween, effectiveRange, hasLineOfSight, keyOf } from './grid.js';
import { coverDamageScale, coverHitPenalty, highlandDamageScale, highlandHitBonus, terrainAt } from './terrain.js';
import { isGuarded, isMarked } from './units.js';

/**
 * The only randomness in the game: a seeded generator, so a screenshot scene replays the same
 * fight on the same seed, and a rerun of the same move gives the same hit or miss.
 */
export function createSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function rollOnce() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Every hit-chance term for one shot, each named so the panel can print it and add to the total. */
function hitChanceTerms(state, attacker, target) {
  const attackerTerrain = terrainAt(state.tileMap, attacker.col, attacker.row);
  const targetTerrain = terrainAt(state.tileMap, target.col, target.row);
  const terms = [{ label: 'BASE', value: attacker.accuracy, tone: 'neutral' }];
  const highland = highlandHitBonus(attackerTerrain);
  if (highland !== 0) terms.push({ label: 'HIGHLAND', value: highland, tone: 'good' });
  const cover = -coverHitPenalty(targetTerrain);
  if (cover !== 0) terms.push({ label: 'COVER', value: cover, tone: 'bad' });
  if (isMarked(target, state.round)) terms.push({ label: 'MARKED', value: MARK_HIT_BONUS, tone: 'good' });
  if (attacker.movedThisActivation) terms.push({ label: 'MOVED', value: -MOVED_HIT_PENALTY, tone: 'bad' });
  const raw = terms.reduce((sum, term) => sum + term.value, 0);
  return { terms, raw, attackerTerrain, targetTerrain };
}

/** The damage terms for one shot, before armor, each named for the preview's breakdown. */
function damageTerms(state, attacker, target) {
  const attackerTerrain = terrainAt(state.tileMap, attacker.col, attacker.row);
  const targetTerrain = terrainAt(state.tileMap, target.col, target.row);
  const terms = [{ label: 'ATK', value: attacker.attack, tone: 'neutral' }];
  const highland = highlandDamageScale(attackerTerrain);
  if (highland !== 1) terms.push({ label: 'HIGHLAND', value: highland, tone: 'good' });
  if (isMarked(target, state.round)) terms.push({ label: 'MARKED', value: MARK_DAMAGE_SCALE, tone: 'good' });
  const cover = coverDamageScale(targetTerrain);
  if (cover !== 1) terms.push({ label: 'COVER', value: cover, tone: 'bad' });
  if (isGuarded(target, state.units, state.round)) terms.push({ label: 'GUARD', value: GUARD_DAMAGE_SCALE, tone: 'bad' });
  const scale = terms.filter((term) => typeof term.value === 'number' && term.label !== 'ATK').reduce((product, term) => product * term.value, 1);
  const armor = target.defense;
  const total = Math.max(MINIMUM_DAMAGE, Math.round(attacker.attack * scale) - armor);
  return { terms, scale, armor, total };
}

/**
 * Everything a shot would do, before it is fired: whether it is legal at all, the hit chance with
 * each term that built it, the damage with each multiplier that built it, and whether it kills.
 */
export function previewDamage(state, attacker, target) {
  const distance = distanceBetween(attacker.col, attacker.row, target.col, target.row);
  const range = effectiveRange(state, attacker);
  const sight = hasLineOfSight(state, attacker.col, attacker.row, target.col, target.row);
  const inRange = canShootTile(state, attacker, target.col, target.row);
  const blockers = [];
  if (distance > range) blockers.push(`OUT OF RANGE ${distance}/${range}`);
  else if (!sight) blockers.push('NO LINE OF SIGHT');
  else if (distance === 0) blockers.push('SAME TILE');
  const hitTerms = hitChanceTerms(state, attacker, target);
  const damage = damageTerms(state, attacker, target);
  const hitChance = inRange
    ? Math.max(MINIMUM_HIT_CHANCE, Math.min(MAXIMUM_HIT_CHANCE, Math.round(hitTerms.raw)))
    : 0;
  return {
    canAttack: inRange && attacker.ap >= ATTACK_COST,
    inRange,
    inSight: sight,
    distance,
    range,
    blockers,
    hitChance,
    hitTerms: hitTerms.terms,
    hitRaw: hitTerms.raw,
    damage: damage.total,
    damageTerms: damage.terms,
    armor: damage.armor,
    attackerTerrain: hitTerms.attackerTerrain,
    targetTerrain: hitTerms.targetTerrain,
    lethal: damage.total >= target.hp,
    targetHpAfter: Math.max(0, target.hp - damage.total),
  };
}

/**
 * Why a shot is not certain, as the panel prints it: every term that took the chance down, and
 * every term that had to be there for it to be as high as it is. An illegal shot says what stopped
 * it instead.
 */
export function whyMissed(state, attacker, target) {
  const preview = previewDamage(state, attacker, target);
  if (!preview.inRange) return preview.blockers.map((text) => ({ text, tone: 'bad' }));
  const reasons = preview.hitTerms
    .filter((term) => term.label !== 'BASE' && term.value < 0)
    .map((term) => ({ text: `${term.label} ${term.value}%`, tone: 'bad' }));
  if (reasons.length === 0) {
    reasons.push({ text: 'NO PENALTY IN PLAY', tone: 'good' });
  }
  const bonus = preview.hitTerms.filter((term) => term.label !== 'BASE' && term.value > 0);
  for (const term of bonus) reasons.push({ text: `${term.label} +${term.value}%`, tone: 'good' });
  reasons.push({ text: `MISS CHANCE ${100 - preview.hitChance}%`, tone: 'neutral' });
  return reasons;
}

/** Apply damage to a unit, and end it when it runs out of hit points. */
export function applyDamage(state, target, amount, source) {
  const dealt = Math.min(target.hp, Math.max(0, amount));
  target.hp -= dealt;
  target.damageTaken += dealt;
  if (target.team === 'enemy') {
    state.stats.damageDealt += dealt;
    if (source) source.damageDealt += dealt;
  }
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    if (source) source.kills += 1;
    if (target.team === 'enemy') state.stats.kills += 1;
    state.log.unshift({ text: `${target.name} is down`, tone: target.team === 'enemy' ? 'good' : 'bad' });
  }
  return dealt;
}

/** Give hit points back, never past the unit's maximum. */
export function healUnit(state, target, amount) {
  const healed = Math.min(target.maxHp - target.hp, Math.max(0, amount));
  target.hp += healed;
  state.stats.healingDone += healed;
  return healed;
}

/**
 * Fire. Rolls the hit chance once, applies the previewed damage on a hit, and writes the line the
 * combat log shows either way.
 */
export function resolveAttack(state, attacker, target) {
  const preview = previewDamage(state, attacker, target);
  if (!preview.inRange) {
    return { ok: false, blockedBy: preview.blockers.join(', '), hit: false, damage: 0 };
  }
  if (attacker.ap < ATTACK_COST) return { ok: false, blockedBy: 'NO AP LEFT', hit: false, damage: 0 };
  attacker.ap -= ATTACK_COST;
  attacker.attacksMade += 1;
  state.stats.attacksMade += 1;
  const roll = state.random() * 100;
  const hit = roll < preview.hitChance;
  if (!hit) {
    const reasons = whyMissed(state, attacker, target)
      .filter((reason) => reason.tone === 'bad')
      .map((reason) => reason.text)
      .slice(0, 2)
      .join(', ');
    state.log.unshift({ text: `${attacker.name} misses ${target.name} (${Math.round(preview.hitChance)}%${reasons ? ` · ${reasons}` : ''})`, tone: 'warn' });
    return { ok: true, hit: false, damage: 0, preview, roll };
  }
  attacker.attacksLanded += 1;
  state.stats.attacksLanded += 1;
  const dealt = applyDamage(state, target, preview.damage, attacker);
  state.log.unshift({ text: `${attacker.name} hits ${target.name} for ${dealt}`, tone: 'good' });
  return { ok: true, hit: true, damage: dealt, preview, roll };
}

/**
 * Breaker's ability: 4 damage plus a one-tile shove away from the Breaker. A shove into a wall,
 * the board edge, or another unit slams the target instead: 4 more damage.
 */
export function resolveShove(state, attacker, target) {
  if (attacker.ap < ABILITY_COST) return { ok: false, blockedBy: 'NO AP LEFT' };
  const stepCol = Math.sign(target.col - attacker.col);
  const stepRow = Math.sign(target.row - attacker.row);
  const landCol = target.col + stepCol;
  const landRow = target.row + stepRow;
  attacker.ap -= ABILITY_COST;
  attacker.attacksMade += 1;
  state.stats.attacksMade += 1;
  const landingTerrain = terrainAt(state.tileMap, landCol, landRow);
  const occupant = state.units.find((unit) => unit.alive && unit.col === landCol && unit.row === landRow);
  let damage = 4;
  let slammed = false;
  if (!landingTerrain.passable || occupant || landCol < 0 || landCol > 9 || landRow < 0 || landRow > 7) {
    damage += 4;
    slammed = true;
  }
  attacker.attacksLanded += 1;
  state.stats.attacksLanded += 1;
  const dealt = applyDamage(state, target, damage, attacker);
  if (!slammed && target.alive) {
    target.col = landCol;
    target.row = landRow;
  }
  state.log.unshift({
    text: slammed ? `${attacker.name} slams ${target.name} for ${dealt}` : `${attacker.name} shoves ${target.name} for ${dealt}`,
    tone: 'good',
  });
  return { ok: true, damage: dealt, slammed };
}

/** Echoer's ability: mark a target so every ally's next shot at it is 25% likelier and 25% harder. */
export function resolveMark(state, attacker, target) {
  if (attacker.ap < ABILITY_COST) return { ok: false, blockedBy: 'NO AP LEFT' };
  if (!canShootTile(state, attacker, target.col, target.row)) return { ok: false, blockedBy: 'OUT OF RANGE' };
  attacker.ap -= ABILITY_COST;
  target.markedUntilRound = state.round + MARK_DURATION_ROUNDS;
  state.log.unshift({ text: `${target.name} is marked: allies +25% to hit`, tone: 'good' });
  return { ok: true };
}

/** Chorister's ability: heal an ally 10 and hand it one more action point. */
export function resolveEcho(state, caster, ally) {
  if (caster.ap < ABILITY_COST) return { ok: false, blockedBy: 'NO AP LEFT' };
  const distance = distanceBetween(caster.col, caster.row, ally.col, ally.row);
  if (distance > effectiveRange(state, caster)) return { ok: false, blockedBy: 'OUT OF RANGE' };
  caster.ap -= ABILITY_COST;
  const healed = healUnit(state, ally, 10);
  ally.ap += 1;
  state.log.unshift({ text: `${caster.name} echoes: ${ally.name} +${healed} hp, +1 AP`, tone: 'good' });
  return { ok: true, healed };
}

/** Bulwark's ability: adjacent allies take 40% less until the Bulwark's next activation. */
export function resolveGuard(state, caster) {
  if (caster.ap < ABILITY_COST) return { ok: false, blockedBy: 'NO AP LEFT' };
  caster.ap -= ABILITY_COST;
  caster.guardedUntilRound = state.round + MARK_DURATION_ROUNDS;
  state.log.unshift({ text: `${caster.name} braces: adjacent allies take 40% less`, tone: 'good' });
  return { ok: true };
}

/** One entry point for the ability button: which resolver the selected unit's ability runs. */
export function resolveAbility(state, caster, target) {
  switch (caster.ability) {
    case 'shove':
      return target ? resolveShove(state, caster, target) : { ok: false, blockedBy: 'PICK A TARGET' };
    case 'mark':
      return target ? resolveMark(state, caster, target) : { ok: false, blockedBy: 'PICK A TARGET' };
    case 'echo':
      return target ? resolveEcho(state, caster, target) : { ok: false, blockedBy: 'PICK AN ALLY' };
    case 'bulwark':
      return resolveGuard(state, caster);
    default:
      return { ok: false, blockedBy: 'NO ABILITY' };
  }
}

/** True when the ability needs a tile picked before it can run. */
export function abilityNeedsTarget(unit) {
  return unit ? unit.ability !== 'bulwark' : false;
}

/** The tiles an ability may be aimed at right now, for the ability's own overlay. */
export function abilityTargets(state, caster) {
  const targets = new Set();
  if (!caster) return targets;
  if (caster.ability === 'bulwark') {
    targets.add(keyOf(caster.col, caster.row));
    return targets;
  }
  const range = effectiveRange(state, caster);
  const wantAlly = caster.ability === 'echo';
  for (const unit of state.units) {
    if (!unit.alive) continue;
    if (wantAlly ? unit.team !== caster.team : unit.team === caster.team) continue;
    if (distanceBetween(caster.col, caster.row, unit.col, unit.row) > range) continue;
    if (!wantAlly && !hasLineOfSight(state, caster.col, caster.row, unit.col, unit.row)) continue;
    targets.add(keyOf(unit.col, unit.row));
  }
  return targets;
}
