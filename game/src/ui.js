// ui.js — the right-hand panel: the damage preview that names every hit modifier, the selected
// unit's card with its action points and ability, the combat log, the deployment roster, the result
// screen, and the buttons the mouse can press.

import { PALETTE, TEXT_FONT, MONO_FONT } from './config.js';
import { previewDamage, whyMissed } from './combat.js';
import { terrainAt } from './terrain.js';
import { enemiesRemaining, healthFraction, hoveredUnit, selectedUnit } from './units.js';
import { drawPanelBox, drawText, roundRectPath } from './render.js';

export const PANEL_X = 692;
export const PANEL_WIDTH = 556;
export const PANEL_Y = 132;

// The pressable rectangles, shared by the renderer and the mouse handler.
export const UI_BUTTONS = {
  ability: { x: 708, y: 452, width: 246, height: 44 },
  endTurn: { x: 966, y: 452, width: 266, height: 44 },
  restart: { x: 530, y: 500, width: 220, height: 46 },
};

/** Which button a screen point is over, or null. */
export function hitTestButton(state, x, y) {
  const inside = (rect) => x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
  if (state.phase === 'result') return inside(UI_BUTTONS.restart) ? 'restart' : null;
  if (inside(UI_BUTTONS.endTurn)) return 'endTurn';
  if (inside(UI_BUTTONS.ability)) return 'ability';
  return null;
}

/** A small uppercase section heading with a rule under it. */
function drawSectionHeading(ctx, text, x, y, width, colour = PALETTE.inkFaint) {
  ctx.save();
  ctx.font = `bold 11px ${TEXT_FONT}`;
  ctx.fillStyle = colour;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '1.8px';
  ctx.fillText(text, x, y);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 7);
  ctx.lineTo(x + width, y + 7);
  ctx.stroke();
  ctx.restore();
}

/** A labelled big figure, the two headline numbers of the preview. */
function drawBigFigure(ctx, x, y, label, value, colour, suffix = '') {
  drawText(ctx, label, x, y, {
    font: `bold 11px ${TEXT_FONT}`,
    color: PALETTE.inkFaint,
    letterSpacing: 1.6,
  });
  drawText(ctx, value + suffix, x, y + 44, { font: `bold 44px ${TEXT_FONT}`, color: colour });
}

/** One squad row on the deployment panel: reach, hit points, speed and the ability. */
function drawSquadRow(ctx, unit, x, y, width) {
  ctx.fillStyle = unit.color;
  roundRectPath(ctx, x, y + 6, 6, 42, 3);
  ctx.fill();
  drawText(ctx, unit.name.toUpperCase(), x + 16, y + 22, { font: `bold 17px ${TEXT_FONT}`, color: PALETTE.ink });
  drawText(ctx, unit.role.toUpperCase(), x + 16, y + 40, { font: `bold 11px ${TEXT_FONT}`, color: PALETTE.inkFaint });
  drawText(ctx, `MOVE ${unit.moveRange}`, x + 196, y + 22, { font: `bold 13px ${TEXT_FONT}`, color: PALETTE.accentCool });
  drawText(ctx, `RANGE ${unit.attackRange}`, x + 196, y + 40, { font: `bold 13px ${TEXT_FONT}`, color: '#ff9a86' });
  drawText(ctx, `HP ${unit.hp}`, x + 288, y + 22, { font: `bold 13px ${TEXT_FONT}`, color: PALETTE.good });
  drawText(ctx, `SPD ${unit.speed}`, x + 288, y + 40, { font: `bold 12px ${TEXT_FONT}`, color: PALETTE.inkFaint });
  drawText(ctx, unit.abilityName ? `[E] ${unit.abilityName}` : '', x + width - 10, y + 22, {
    font: `bold 12px ${TEXT_FONT}`,
    color: PALETTE.accent,
    align: 'right',
  });
  drawText(ctx, unit.abilityShort ?? '', x + width - 10, y + 40, {
    font: `11px ${TEXT_FONT}`,
    color: PALETTE.inkFaint,
    align: 'right',
  });
}
/** The star of the panel: what the shot would do, and every reason it might not. */
export function drawDamagePreviewPanel(ctx, state) {
  const x = PANEL_X;
  const y = PANEL_Y;
  const width = PANEL_WIDTH;
  const height = 214;
  const attacker = selectedUnit(state);
  const target = hoveredUnit(state);
  const opposing = Boolean(attacker && target && attacker.team !== target.team);
  const preview = opposing ? previewDamage(state, attacker, target) : null;
  const live = Boolean(preview && preview.canAttack);
  drawPanelBox(ctx, x, y, width, height, {
    fill: '#111a24',
    edge: live ? 'rgba(232, 74, 74, 0.7)' : PALETTE.panelEdge,
    radius: 12,
    lineWidth: live ? 2 : 1.5,
  });
  drawSectionHeading(ctx, 'DAMAGE PREVIEW', x + 18, y + 26, width - 36, PALETTE.accent);
  if (!preview) {
    drawText(ctx, attacker ? 'HOVER A HOSTILE TO PREVIEW THE SHOT' : 'SELECT A UNIT, THEN HOVER A HOSTILE', x + 18, y + 76, {
      font: `bold 17px ${TEXT_FONT}`,
      color: PALETTE.inkDim,
    });
    drawText(ctx, 'Every shot is priced before it is fired: hit chance, damage, the terrain on both', x + 18, y + 108, {
      font: `14px ${TEXT_FONT}`,
      color: PALETTE.inkFaint,
    });
    drawText(ctx, 'ends, and the reason a shot can still miss. Cover cuts the hit chance, highland', x + 18, y + 130, {
      font: `14px ${TEXT_FONT}`,
      color: PALETTE.inkFaint,
    });
    drawText(ctx, 'adds range and damage, and marking a target swings the odds back.', x + 18, y + 152, {
      font: `14px ${TEXT_FONT}`,
      color: PALETTE.inkFaint,
    });
    if (attacker) {
      drawText(ctx, `${attacker.name.toUpperCase()} · RANGE ${attacker.attackRange} · ${attacker.ap} AP LEFT`, x + 18, y + 190, {
        font: `bold 13px ${TEXT_FONT}`,
        color: PALETTE.inkDim,
      });
    }
    return;
  }
  drawText(ctx, `${attacker.name.toUpperCase()} → ${target.name.toUpperCase()}`, x + 18, y + 50, {
    font: `bold 13px ${TEXT_FONT}`,
    color: PALETTE.inkDim,
  });
  drawText(ctx, `TARGET HP ${target.hp}/${target.maxHp}`, x + width - 18, y + 50, {
    font: `bold 13px ${TEXT_FONT}`,
    color: PALETTE.inkDim,
    align: 'right',
  });
  const hitColour = preview.hitChance >= 70 ? PALETTE.good : preview.hitChance >= 45 ? PALETTE.warn : PALETTE.bad;
  drawBigFigure(ctx, x + 18, y + 74, 'HIT CHANCE', `${preview.hitChance}`, live ? hitColour : PALETTE.inkFaint, '%');
  drawBigFigure(ctx, x + 200, y + 74, 'DAMAGE', `${preview.damage}`, live ? '#ff9a86' : PALETTE.inkFaint);
  if (preview.lethal && live) {
    drawPanelBox(ctx, x + 348, y + 88, 92, 34, { fill: 'rgba(226, 96, 79, 0.16)', edge: PALETTE.bad, radius: 8, lineWidth: 2 });
    drawText(ctx, 'LETHAL', x + 394, y + 111, { font: `bold 15px ${TEXT_FONT}`, color: PALETTE.bad, align: 'center' });
  }
  drawText(ctx, `HP AFTER ${preview.lethal ? 0 : preview.targetHpAfter}`, x + 348, y + 140, {
    font: `bold 12px ${TEXT_FONT}`,
    color: PALETTE.inkFaint,
  });
  const reasons = whyMissed(state, attacker, target).slice(0, 5);
  let pillX = x + 18;
  let pillY = y + 148;
  for (const reason of reasons) {
    const tone = reason.tone === 'bad' ? PALETTE.bad : reason.tone === 'good' ? PALETTE.good : PALETTE.inkDim;
    ctx.save();
    ctx.font = `bold 13px ${TEXT_FONT}`;
    const pillWidth = ctx.measureText(reason.text).width + 24;
    ctx.restore();
    if (pillX + pillWidth > x + width - 18) {
      pillX = x + 18;
      pillY += 36;
    }
    drawPanelBox(ctx, pillX, pillY, pillWidth, 28, {
      fill: reason.tone === 'bad' ? 'rgba(240, 97, 74, 0.14)' : reason.tone === 'good' ? 'rgba(111, 220, 160, 0.12)' : 'rgba(255, 255, 255, 0.05)',
      edge: tone,
      radius: 14,
      lineWidth: 1.4,
    });
    drawText(ctx, reason.text, pillX + 12, pillY + 19, { font: `bold 13px ${TEXT_FONT}`, color: tone });
    pillX += pillWidth + 8;
  }
  const targetTerrain = terrainAt(state.tileMap, target.col, target.row);
  drawText(ctx, `TARGET ON ${targetTerrain.label}`, x + width - 18, y + height - 14, {
    font: `bold 12px ${TEXT_FONT}`,
    color: PALETTE.inkFaint,
    align: 'right',
  });
  if (!preview.canAttack) {
    drawText(ctx, preview.blockers.join(' · '), x + 18, y + height - 14, {
      font: `bold 14px ${TEXT_FONT}`,
      color: PALETTE.bad,
    });
  }
}

/** The selected unit's card: hit points, action points, reach, and where its ability sits. */
export function drawSelectedUnitCard(ctx, state) {
  const x = PANEL_X;
  const y = 356;
  const width = PANEL_WIDTH;
  const height = 84;
  const unit = selectedUnit(state);
  drawPanelBox(ctx, x, y, width, height, { fill: PALETTE.panel, edge: PALETTE.panelEdge, radius: 12 });
  if (!unit) {
    drawText(ctx, 'NO UNIT SELECTED — CLICK ONE OF YOURS', x + 18, y + 48, {
      font: `bold 16px ${TEXT_FONT}`,
      color: PALETTE.inkDim,
    });
    return;
  }
  ctx.fillStyle = unit.color;
  roundRectPath(ctx, x + 14, y + 14, 8, height - 28, 4);
  ctx.fill();
  drawText(ctx, unit.name.toUpperCase(), x + 34, y + 30, { font: `bold 20px ${TEXT_FONT}`, color: PALETTE.ink });
  drawText(ctx, unit.role.toUpperCase(), x + 34, y + 48, { font: `bold 11px ${TEXT_FONT}`, color: PALETTE.inkFaint });
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  roundRectPath(ctx, x + 34, y + 58, 190, 10, 5);
  ctx.fill();
  ctx.fillStyle = PALETTE.good;
  roundRectPath(ctx, x + 34, y + 58, Math.max(3, 190 * healthFraction(unit)), 10, 5);
  ctx.fill();
  drawText(ctx, `${unit.hp}/${unit.maxHp} HP`, x + 234, y + 68, { font: `bold 12px ${TEXT_FONT}`, color: PALETTE.inkDim });
  drawText(ctx, `MOVE ${unit.moveRange}`, x + 344, y + 30, { font: `bold 13px ${TEXT_FONT}`, color: PALETTE.accentCool });
  drawText(ctx, `RANGE ${unit.attackRange}`, x + 344, y + 50, { font: `bold 13px ${TEXT_FONT}`, color: '#ff9a86' });
  drawText(ctx, `ATK ${unit.attack} · DEF ${unit.defense}`, x + 344, y + 70, {
    font: `bold 12px ${TEXT_FONT}`,
    color: PALETTE.inkDim,
  });
  for (let pip = 0; pip < 3; pip += 1) {
    ctx.fillStyle = pip < unit.ap ? PALETTE.accent : 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(x + width - 30 - pip * 18, y + 26, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  drawText(ctx, 'AP', x + width - 20, y + 52, { font: `bold 10px ${TEXT_FONT}`, color: PALETTE.inkFaint, align: 'right' });
}

/** The two action buttons: the unit's ability, and the end of the activation. */
export function drawActionButtons(ctx, state) {
  const unit = selectedUnit(state);
  const ability = UI_BUTTONS.ability;
  const endTurn = UI_BUTTONS.endTurn;
  const canAct = Boolean(unit) && unit.ap > 0 && state.phase === 'player';
  drawPanelBox(ctx, ability.x, ability.y, ability.width, ability.height, {
    fill: canAct ? '#1d3140' : '#151d27',
    edge: canAct ? 'rgba(89, 198, 232, 0.8)' : PALETTE.panelEdge,
    radius: 10,
  });
  drawPanelBox(ctx, endTurn.x, endTurn.y, endTurn.width, endTurn.height, {
    fill: canAct ? '#3a2a12' : '#151d27',
    edge: canAct ? PALETTE.accent : PALETTE.panelEdge,
    radius: 10,
  });
  drawText(ctx, unit && unit.abilityName ? `[E] ${unit.abilityName}` : '[E] ABILITY', ability.x + 14, ability.y + 21, {
    font: `bold 15px ${TEXT_FONT}`,
    color: canAct ? PALETTE.ink : PALETTE.inkFaint,
  });
  drawText(ctx, unit && unit.abilityHint ? unit.abilityHint : 'no ability on this unit', ability.x + 14, ability.y + 37, {
    font: `11px ${TEXT_FONT}`,
    color: PALETTE.inkFaint,
  });
  drawText(ctx, 'END TURN', endTurn.x + 14, endTurn.y + 21, {
    font: `bold 15px ${TEXT_FONT}`,
    color: canAct ? PALETTE.ink : PALETTE.inkFaint,
  });
  drawText(ctx, '[SPACE] pass to the next actor', endTurn.x + 14, endTurn.y + 37, {
    font: `11px ${TEXT_FONT}`,
    color: PALETTE.inkFaint,
  });
}

/** The combat log: the newest six lines, coloured by who they belong to. */
export function drawCombatLog(ctx, state) {
  const x = PANEL_X;
  const y = 508;
  const width = PANEL_WIDTH;
  const height = 136;
  drawPanelBox(ctx, x, y, width, height, { fill: PALETTE.panelInner, edge: PALETTE.panelEdge, radius: 12 });
  drawSectionHeading(ctx, 'COMBAT LOG', x + 18, y + 24, width - 36);
  const lines = state.log.slice(0, 6);
  lines.forEach((line, index) => {
    const tone =
      line.tone === 'good'
        ? PALETTE.good
        : line.tone === 'bad'
          ? PALETTE.bad
          : line.tone === 'warn'
            ? PALETTE.warn
            : PALETTE.inkDim;
    ctx.save();
    ctx.font = `13px ${TEXT_FONT}`;
    let text = line.text;
    while (ctx.measureText(text).width > width - 60 && text.length > 10) text = `${text.slice(0, -2)}…`;
    ctx.restore();
    drawText(ctx, '›', x + 18, y + 48 + index * 19, { font: `bold 14px ${TEXT_FONT}`, color: PALETTE.inkFaint });
    drawText(ctx, text, x + 32, y + 48 + index * 19, { font: `13px ${TEXT_FONT}`, color: tone });
  });
}

/** The deployment panel: the squad with each unit's reach and ability, then the hostile line-up. */
export function drawDeploymentPanel(ctx, state) {
  const x = PANEL_X;
  const width = PANEL_WIDTH;
  drawPanelBox(ctx, x, PANEL_Y, width, 372, {
    fill: PALETTE.panel,
    edge: 'rgba(240, 166, 60, 0.5)',
    radius: 12,
    lineWidth: 2,
  });
  drawSectionHeading(ctx, 'YOUR SQUAD — 4 UNITS, 2 AP EACH', x + 18, PANEL_Y + 26, width - 36, PALETTE.accent);
  const allies = state.units.filter((unit) => unit.team === 'player');
  allies.forEach((unit, index) => {
    drawSquadRow(ctx, unit, x + 18, PANEL_Y + 44 + index * 56, width - 40);
  });
  drawSectionHeading(ctx, `HOSTILES TO DESTROY — ${enemiesRemaining(state.units)} ALIVE`, x + 18, PANEL_Y + 288, width - 36, PALETTE.bad);
  const hostiles = state.units.filter((unit) => unit.team === 'enemy');
  let cursorX = x + 18;
  let cursorY = PANEL_Y + 302;
  hostiles.forEach((unit) => {
    drawPanelBox(ctx, cursorX, cursorY, 98, 46, {
      fill: '#1a1216',
      edge: 'rgba(226, 96, 79, 0.45)',
      radius: 8,
    });
    drawText(ctx, unit.name.toUpperCase(), cursorX + 9, cursorY + 19, { font: `bold 12px ${TEXT_FONT}`, color: '#ffc7bd' });
    drawText(ctx, `${unit.hp} HP · RNG ${unit.attackRange}`, cursorX + 9, cursorY + 35, {
      font: `bold 11px ${TEXT_FONT}`,
      color: PALETTE.inkDim,
    });
    cursorX += 106;
    if (cursorX > x + width - 110) {
      cursorX = x + 18;
      cursorY += 54;
    }
  });
}

/** The deployment phase's bottom box: the objective restated and the board's three rules. */
export function drawDeploymentBrief(ctx) {
  const x = PANEL_X;
  const y = 512;
  const width = PANEL_WIDTH;
  const height = 132;
  drawPanelBox(ctx, x, y, width, height, { fill: PALETTE.panelInner, edge: PALETTE.panelEdge, radius: 12 });
  drawSectionHeading(ctx, 'MISSION BRIEF', x + 18, y + 24, width - 36);
  const lines = [
    'Clear shaft 7, or walk any unit onto the EXIT tile.',
    'Highland: +1 range, +20% damage. Cover: -30% to hit its holder.',
    'Each activation: 2 AP — move and fire, fire twice, or move and use the ability.',
    'Selected unit: blue tiles it can walk to, red outline what it can shoot.',
  ];
  lines.forEach((line, index) => {
    drawText(ctx, '›', x + 18, y + 48 + index * 21, { font: `bold 14px ${TEXT_FONT}`, color: PALETTE.inkFaint });
    drawText(ctx, line, x + 32, y + 48 + index * 21, { font: `12px ${TEXT_FONT}`, color: PALETTE.inkDim });
  });
}

/** The result screen: the mission verdict and the figures that sum up the run. */
export function drawResultPanel(ctx, state) {
  const result = state.result;
  const width = 640;
  const height = 400;
  const x = (1280 - width) / 2;
  const y = 156;
  ctx.fillStyle = 'rgba(6, 10, 15, 0.76)';
  ctx.fillRect(0, 0, 1280, 720);
  drawPanelBox(ctx, x, y, width, height, {
    fill: '#121c27',
    edge: result.victory ? PALETTE.good : PALETTE.bad,
    radius: 16,
    lineWidth: 3,
  });
  drawText(ctx, result.victory ? 'MINE CLEARED' : 'RUN ENDED', 640, y + 64, {
    font: `bold 46px ${TEXT_FONT}`,
    color: result.victory ? PALETTE.good : PALETTE.bad,
    align: 'center',
  });
  drawText(ctx, result.victory ? 'every hostile in shaft 7 is down' : 'the shaft is still theirs', 640, y + 94, {
    font: `16px ${TEXT_FONT}`,
    color: PALETTE.inkDim,
    align: 'center',
  });
  const figures = [
    { label: 'ROUNDS', value: `${result.rounds}` },
    { label: 'HOSTILES DOWN', value: `${result.kills}/5` },
    { label: 'DAMAGE DEALT', value: `${result.damageDealt}` },
    { label: 'ACCURACY', value: `${result.accuracy}%` },
  ];
  figures.forEach((figure, index) => {
    const cellX = x + 42 + index * 144;
    drawText(ctx, figure.label, cellX, y + 148, {
      font: `bold 10px ${TEXT_FONT}`,
      color: PALETTE.inkFaint,
      letterSpacing: 1.4,
    });
    drawText(ctx, figure.value, cellX, y + 192, { font: `bold 36px ${TEXT_FONT}`, color: PALETTE.ink });
  });
  drawText(
    ctx,
    `SURVIVORS ${result.alliesAlive}/4 · SHOTS ${result.attacksLanded}/${result.attacksMade} LANDED · HEALED ${result.healingDone}`,
    640,
    y + 234,
    { font: `bold 13px ${TEXT_FONT}`, color: PALETTE.inkDim, align: 'center' },
  );
  if (result.mvpName) {
    drawText(ctx, `MVP  ${result.mvpName.toUpperCase()} — ${result.mvpLine}`, 640, y + 268, {
      font: `bold 15px ${TEXT_FONT}`,
      color: PALETTE.accent,
      align: 'center',
    });
  }
  const restart = UI_BUTTONS.restart;
  drawPanelBox(ctx, 530, restart.y, 220, restart.height, {
    fill: '#1d3140',
    edge: PALETTE.accentCool,
    radius: 10,
  });
  drawText(ctx, '[R] RUN IT AGAIN', 640, restart.y + 29, {
    font: `bold 15px ${TEXT_FONT}`,
    color: PALETTE.ink,
    align: 'center',
  });
}

/** The whole right column, chosen by the phase the game is in. */
export function drawRightPanel(ctx, state) {
  if (state.phase === 'result') {
    drawResultPanel(ctx, state);
    return;
  }
  if (state.phase === 'deploy') {
    drawDeploymentPanel(ctx, state);
    drawDeploymentBrief(ctx);
    return;
  }
  drawDamagePreviewPanel(ctx, state);
  drawSelectedUnitCard(ctx, state);
  drawActionButtons(ctx, state);
  drawCombatLog(ctx, state);
}
