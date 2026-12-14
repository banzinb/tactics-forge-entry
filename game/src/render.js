// render.js — every pixel of the board: the backdrop, the tiles and their terrain marks, the blue
// move overlay and the red fire overlay, the unit tokens and their silhouettes, the attack trace,
// the objective banner and the turn-order strip along the top.

import {
  BOARD_COLUMNS,
  BOARD_ORIGIN_X,
  BOARD_ORIGIN_Y,
  BOARD_ROWS,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  PALETTE,
  TERRAIN,
  TILE_SIZE,
  TEXT_FONT,
} from './config.js';
import { orderPreview } from './turn-order.js';
import { terrainAt } from './terrain.js';
import { enemiesRemaining, findUnitById, healthFraction, isMarked } from './units.js';
import { canShootTile, keyOf, tileCentre } from './grid.js';

/** A rounded rectangle path, used by every panel and chip. */
export function roundRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Fill a rounded panel with its border. */
export function drawPanelBox(ctx, x, y, width, height, options = {}) {
  const { fill = PALETTE.panel, edge = PALETTE.panelEdge, radius = 10, lineWidth = 1.5 } = options;
  roundRectPath(ctx, x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = edge;
  ctx.stroke();
}

/** Text with a fixed font, weight and colour, returning its measured width. */
export function drawText(ctx, text, x, y, options = {}) {
  const {
    font = `15px ${TEXT_FONT}`,
    color = PALETTE.ink,
    align = 'left',
    baseline = 'alphabetic',
    letterSpacing = 0,
  } = options;
  ctx.save();
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (letterSpacing !== 0 && 'letterSpacing' in ctx) ctx.letterSpacing = `${letterSpacing}px`;
  ctx.fillText(text, x, y);
  const width = ctx.measureText(text).width;
  ctx.restore();
  return width;
}

/** The dark shaft behind everything, with a faint vignette. */
export function drawBackdrop(ctx) {
  const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  gradient.addColorStop(0, '#0d141d');
  gradient.addColorStop(1, PALETTE.page);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const glow = ctx.createRadialGradient(660, 380, 60, 660, 380, 620);
  glow.addColorStop(0, 'rgba(58, 120, 160, 0.10)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}

/** One tile: its terrain fill, an inner bevel, its glyph and, for highland, contour ridges. */
export function drawTerrainTile(ctx, state, col, row) {
  const terrain = terrainAt(state.tileMap, col, row);
  const x = BOARD_ORIGIN_X + col * TILE_SIZE;
  const y = BOARD_ORIGIN_Y + row * TILE_SIZE;
  ctx.fillStyle = terrain.fill;
  ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
  // A faint bevel: light along the top edge, dark along the bottom, so tiles read as raised.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fillRect(x, y, TILE_SIZE, 3);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(x, y + TILE_SIZE - 4, TILE_SIZE, 4);
  if (terrain.id === 'highland') {
    ctx.strokeStyle = terrain.edge;
    ctx.lineWidth = 2;
    for (let step = 0; step < 3; step += 1) {
      ctx.beginPath();
      ctx.arc(x + TILE_SIZE / 2, y + TILE_SIZE / 2 + 6, 10 + step * 8, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
  } else if (terrain.id === 'cover') {
    ctx.strokeStyle = terrain.edge;
    ctx.lineWidth = 2;
    for (let step = 0; step < 2; step += 1) {
      const inset = 12 + step * 12;
      ctx.strokeRect(x + inset, y + inset, TILE_SIZE - inset * 2, TILE_SIZE - inset * 2);
    }
  } else if (terrain.id === 'wall') {
    ctx.strokeStyle = 'rgba(120, 150, 180, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 8);
    ctx.lineTo(x + TILE_SIZE - 8, y + TILE_SIZE - 8);
    ctx.moveTo(x + TILE_SIZE - 8, y + 8);
    ctx.lineTo(x + 8, y + TILE_SIZE - 8);
    ctx.stroke();
  } else if (terrain.id === 'exit') {
    ctx.strokeStyle = 'rgba(90, 220, 235, 0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(x + 5, y + 5, TILE_SIZE - 10, TILE_SIZE - 10);
    ctx.setLineDash([]);
  }
  if (terrain.glyph !== '' && terrain.id !== 'exit') {
    drawText(ctx, terrain.glyph, x + 8, y + 20, {
      font: `bold 14px ${TEXT_FONT}`,
      color: 'rgba(230, 240, 250, 0.35)',
    });
  }
  if (terrain.id === 'exit') {
    drawText(ctx, 'EXIT', x + TILE_SIZE / 2, y + TILE_SIZE / 2 + 6, {
      font: `bold 15px ${TEXT_FONT}`,
      color: 'rgba(150, 240, 250, 0.9)',
      align: 'center',
    });
  }
}

/** The grid lines over the whole board. */
export function drawGridLines(ctx) {
  ctx.strokeStyle = PALETTE.gridLine;
  ctx.lineWidth = 1;
  for (let col = 0; col <= BOARD_COLUMNS; col += 1) {
    const x = BOARD_ORIGIN_X + col * TILE_SIZE + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, BOARD_ORIGIN_Y);
    ctx.lineTo(x, BOARD_ORIGIN_Y + BOARD_ROWS * TILE_SIZE);
    ctx.stroke();
  }
  for (let row = 0; row <= BOARD_ROWS; row += 1) {
    const y = BOARD_ORIGIN_Y + row * TILE_SIZE + 0.5;
    ctx.beginPath();
    ctx.moveTo(BOARD_ORIGIN_X, y);
    ctx.lineTo(BOARD_ORIGIN_X + BOARD_COLUMNS * TILE_SIZE, y);
    ctx.stroke();
  }
}

/**
 * A translucent wash on every tile of a set, with a border only on the set's outer edge, so the
 * board's terrain still shows through the range overlay instead of disappearing under it.
 */
export function drawTileOverlay(ctx, tiles, fill, edge) {
  for (const key of tiles) {
    if (fill === null) break;
    const [col, row] = key.split(',').map(Number);
    const x = BOARD_ORIGIN_X + col * TILE_SIZE;
    const y = BOARD_ORIGIN_Y + row * TILE_SIZE;
    ctx.fillStyle = fill;
    ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
  }
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.6;
  const has = (col, row) => tiles.has(keyOf(col, row));
  for (const key of tiles) {
    const [col, row] = key.split(',').map(Number);
    const x = BOARD_ORIGIN_X + col * TILE_SIZE;
    const y = BOARD_ORIGIN_Y + row * TILE_SIZE;
    ctx.beginPath();
    if (!has(col, row - 1)) {
      ctx.moveTo(x + 2, y + 2.5);
      ctx.lineTo(x + TILE_SIZE - 2, y + 2.5);
    }
    if (!has(col, row + 1)) {
      ctx.moveTo(x + 2, y + TILE_SIZE - 2.5);
      ctx.lineTo(x + TILE_SIZE - 2, y + TILE_SIZE - 2.5);
    }
    if (!has(col - 1, row)) {
      ctx.moveTo(x + 2.5, y + 2);
      ctx.lineTo(x + 2.5, y + TILE_SIZE - 2);
    }
    if (!has(col + 1, row)) {
      ctx.moveTo(x + TILE_SIZE - 2.5, y + 2);
      ctx.lineTo(x + TILE_SIZE - 2.5, y + TILE_SIZE - 2);
    }
    ctx.stroke();
  }
}

/** The blue walk range of the selected unit, and the red outline of what it could fire into. */
export function drawSelectionOverlays(ctx, state) {
  const unit = findUnitById(state.units, state.selectedId);
  if (!unit || !unit.alive) return;
  drawTileOverlay(ctx, state.reachable, PALETTE.moveTint, PALETTE.moveEdge);
  drawTileOverlay(ctx, state.threatened, null, PALETTE.attackEdge);
}

/** Corner brackets on a hostile the selected unit can shoot from where it stands right now. */
export function drawHittableMarker(ctx, state) {
  const unit = findUnitById(state.units, state.selectedId);
  if (!unit) return;
  for (const target of state.units) {
    if (!target.alive || target.team === unit.team) continue;
    if (!canShootTile(state, unit, target.col, target.row)) continue;
    const x = BOARD_ORIGIN_X + target.col * TILE_SIZE;
    const y = BOARD_ORIGIN_Y + target.row * TILE_SIZE;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 106, 90, 0.95)';
    ctx.lineWidth = 2.5;
    const arm = 11;
    ctx.beginPath();
    ctx.moveTo(x + 3, y + 3 + arm);
    ctx.lineTo(x + 3, y + 3);
    ctx.lineTo(x + 3 + arm, y + 3);
    ctx.moveTo(x + TILE_SIZE - 3 - arm, y + 3);
    ctx.lineTo(x + TILE_SIZE - 3, y + 3);
    ctx.lineTo(x + TILE_SIZE - 3, y + 3 + arm);
    ctx.moveTo(x + 3, y + TILE_SIZE - 3 - arm);
    ctx.lineTo(x + 3, y + TILE_SIZE - 3);
    ctx.lineTo(x + 3 + arm, y + TILE_SIZE - 3);
    ctx.moveTo(x + TILE_SIZE - 3 - arm, y + TILE_SIZE - 3);
    ctx.lineTo(x + TILE_SIZE - 3, y + TILE_SIZE - 3);
    ctx.lineTo(x + TILE_SIZE - 3, y + TILE_SIZE - 3 - arm);
    ctx.stroke();
    ctx.restore();
  }
}

/** The hovered tile: a bright frame so the cursor always answers. */
export function drawHoverTile(ctx, state) {
  if (!state.hoverTileKey) return;
  const [col, row] = state.hoverTileKey.split(',').map(Number);
  const x = BOARD_ORIGIN_X + col * TILE_SIZE;
  const y = BOARD_ORIGIN_Y + row * TILE_SIZE;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x + 1.5, y + 1.5, TILE_SIZE - 3, TILE_SIZE - 3);
}

/** The line a shot would take, drawn from shooter to target under the tokens. */
export function drawAttackTrace(ctx, state) {
  const unit = findUnitById(state.units, state.selectedId);
  const target = findUnitById(state.units, state.hoverTargetId);
  if (!unit || !target || unit.team === target.team) return;
  const from = tileCentre(unit.col, unit.row);
  const to = tileCentre(target.col, target.row);
  const inRange = state.threatened.has(keyOf(target.col, target.row));
  ctx.save();
  ctx.strokeStyle = inRange ? 'rgba(255, 120, 110, 0.9)' : 'rgba(150, 170, 190, 0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash(inRange ? [] : [8, 7]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = inRange ? 'rgba(255, 140, 120, 0.95)' : 'rgba(160, 180, 200, 0.6)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(to.x, to.y, TILE_SIZE / 2 - 5, 0, Math.PI * 2);
  ctx.stroke();
}

/** The silhouette of a class, drawn inside its tile so the two sides read apart at a glance. */
function drawUnitSilhouette(ctx, unit, centreX, centreY, size) {
  const half = size / 2;
  ctx.beginPath();
  switch (unit.shape) {
    case 'diamond':
      ctx.moveTo(centreX, centreY - half);
      ctx.lineTo(centreX + half, centreY);
      ctx.lineTo(centreX, centreY + half);
      ctx.lineTo(centreX - half, centreY);
      break;
    case 'circle':
      ctx.arc(centreX, centreY, half, 0, Math.PI * 2);
      break;
    case 'triangle':
      ctx.moveTo(centreX, centreY - half);
      ctx.lineTo(centreX + half, centreY + half * 0.8);
      ctx.lineTo(centreX - half, centreY + half * 0.8);
      break;
    case 'hexagon': {
      for (let corner = 0; corner < 6; corner += 1) {
        const angle = (Math.PI / 3) * corner - Math.PI / 6;
        const px = centreX + Math.cos(angle) * half;
        const py = centreY + Math.sin(angle) * half;
        if (corner === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      break;
    }
    case 'tower':
      ctx.moveTo(centreX - half, centreY + half);
      ctx.lineTo(centreX - half, centreY - half * 0.35);
      ctx.lineTo(centreX - half * 0.35, centreY - half);
      ctx.lineTo(centreX + half * 0.35, centreY - half);
      ctx.lineTo(centreX + half, centreY - half * 0.35);
      ctx.lineTo(centreX + half, centreY + half);
      break;
    case 'arrow':
      ctx.moveTo(centreX, centreY - half);
      ctx.lineTo(centreX + half * 0.85, centreY + half * 0.4);
      ctx.lineTo(centreX, centreY + half * 0.1);
      ctx.lineTo(centreX - half * 0.85, centreY + half * 0.4);
      break;
    case 'cross': {
      const arm = half * 0.38;
      ctx.moveTo(centreX - arm, centreY - half);
      ctx.lineTo(centreX + arm, centreY - half);
      ctx.lineTo(centreX + arm, centreY - arm);
      ctx.lineTo(centreX + half, centreY - arm);
      ctx.lineTo(centreX + half, centreY + arm);
      ctx.lineTo(centreX + arm, centreY + arm);
      ctx.lineTo(centreX + arm, centreY + half);
      ctx.lineTo(centreX - arm, centreY + half);
      ctx.lineTo(centreX - arm, centreY + arm);
      ctx.lineTo(centreX - half, centreY + arm);
      ctx.lineTo(centreX - half, centreY - arm);
      ctx.lineTo(centreX - arm, centreY - arm);
      break;
    }
    default:
      roundRectPath(ctx, centreX - half, centreY - half, size, size, 6);
  }
  ctx.closePath();
}

/** One unit token: silhouette, side colour, hit-point bar, action pips and its state rings. */
export function drawUnitToken(ctx, state, unit) {
  const centre = tileCentre(unit.col, unit.row);
  if (!unit.alive) {
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = PALETTE.bad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(centre.x - 13, centre.y - 17);
    ctx.lineTo(centre.x + 13, centre.y + 9);
    ctx.moveTo(centre.x + 13, centre.y - 17);
    ctx.lineTo(centre.x - 13, centre.y + 9);
    ctx.stroke();
    ctx.restore();
    return;
  }
  const isSelected = unit.id === state.selectedId;
  const isCurrent = unit.id === state.order[state.orderIndex];
  const isHovered = unit.id === state.hoverTargetId;
  ctx.save();
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(centre.x, centre.y + 12, 17, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isSelected || isCurrent) {
    ctx.strokeStyle = isSelected ? '#ffd27a' : 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = isSelected ? 3 : 2;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y - 10, 21, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawUnitSilhouette(ctx, unit, centre.x, centre.y - 10, 28);
  ctx.fillStyle = unit.color;
  ctx.fill();
  ctx.strokeStyle = unit.dark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Hit points: a bar inside the tile, so a wounded line reads across the board.
  const barWidth = 42;
  const barX = centre.x - barWidth / 2;
  const barY = centre.y + 8;
  ctx.fillStyle = 'rgba(4, 8, 12, 0.9)';
  roundRectPath(ctx, barX, barY, barWidth, 6, 3);
  ctx.fill();
  const fraction = healthFraction(unit);
  ctx.fillStyle = fraction > 0.55 ? PALETTE.good : fraction > 0.28 ? PALETTE.warn : PALETTE.bad;
  roundRectPath(ctx, barX + 1, barY + 1, Math.max(2, (barWidth - 2) * fraction), 4, 2);
  ctx.fill();
  // Action points left, as two small pips under the bar.
  for (let pip = 0; pip < 2; pip += 1) {
    ctx.fillStyle = pip < unit.ap ? '#ffe08a' : 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.arc(centre.x - 5 + pip * 10, centre.y + 20, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (isMarked(unit, state.round)) {
    ctx.strokeStyle = 'rgba(120, 235, 255, 0.95)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(centre.x, centre.y - 10, 25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (isHovered) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y - 10, 25, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  drawText(ctx, unit.name, centre.x, centre.y + 31, {
    font: `bold 10px ${TEXT_FONT}`,
    color: unit.team === 'player' ? '#d8ecf8' : '#ffd9d2',
    align: 'center',
  });
}

/** A small grid of a unit's own move and range footprint, used on the roster rows. */
export function drawFootprintMini(ctx, moveRange, attackRange, x, y) {
  const cell = 7;
  const span = Math.min(6, Math.max(moveRange, attackRange) + 1);
  const originCol = Math.floor(span / 2);
  for (let row = 0; row < span; row += 1) {
    for (let col = 0; col < span; col += 1) {
      const distance = Math.abs(col - originCol) + Math.abs(row - originCol);
      let fill = 'rgba(255, 255, 255, 0.07)';
      if (distance === 0) fill = '#ffe08a';
      else if (distance <= moveRange) fill = 'rgba(90, 165, 245, 0.75)';
      else if (distance <= moveRange + attackRange) fill = 'rgba(232, 74, 74, 0.65)';
      ctx.fillStyle = fill;
      ctx.fillRect(x + col * (cell + 1), y + row * (cell + 1), cell, cell);
    }
  }
}

/** The turn-order strip: who acts now, then the next five, with their speed and hit points. */
export function drawTurnOrderStrip(ctx, state) {
  const strip = orderPreview(state, 5);
  const startX = 604;
  const chipWidth = 86;
  const chipHeight = 70;
  const gap = 8;
  drawText(ctx, 'TURN ORDER', startX, 40, {
    font: `bold 12px ${TEXT_FONT}`,
    color: PALETTE.inkFaint,
    letterSpacing: 2,
  });
  strip.forEach((entry, index) => {
    const x = startX + index * (chipWidth + gap);
    const y = 50;
    const unit = entry.unit;
    const isNow = index === 0;
    drawPanelBox(ctx, x, y, chipWidth, chipHeight, {
      fill: isNow ? '#1c2a38' : '#121a24',
      edge: isNow ? PALETTE.accent : unit.team === 'player' ? 'rgba(89, 198, 232, 0.5)' : 'rgba(226, 96, 79, 0.5)',
      radius: 8,
      lineWidth: isNow ? 2.5 : 1.5,
    });
    ctx.save();
    ctx.translate(x + 19, y + 24);
    drawUnitSilhouette(ctx, unit, 0, 0, 19);
    ctx.fillStyle = unit.color;
    ctx.fill();
    ctx.strokeStyle = unit.dark;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
    drawText(ctx, unit.name.slice(0, 8), x + 33, y + 22, {
      font: `bold 10.5px ${TEXT_FONT}`,
      color: isNow ? PALETTE.ink : PALETTE.inkDim,
    });
    drawText(ctx, `SPD ${unit.speed}`, x + 33, y + 35, {
      font: `10px ${TEXT_FONT}`,
      color: PALETTE.inkFaint,
    });
    const barWidth = chipWidth - 18;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    roundRectPath(ctx, x + 9, y + 43, barWidth, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = unit.team === 'player' ? PALETTE.friendly : PALETTE.hostile;
    roundRectPath(ctx, x + 9, y + 43, Math.max(3, barWidth * healthFraction(unit)), 5, 2.5);
    ctx.fill();
    drawText(ctx, `HP ${unit.hp}`, x + 9, y + 62, {
      font: `bold 10px ${TEXT_FONT}`,
      color: PALETTE.inkDim,
    });
    if (isNow) {
      drawText(ctx, 'NOW', x + chipWidth - 9, y + 62, {
        font: `bold 10px ${TEXT_FONT}`,
        color: PALETTE.accent,
        align: 'right',
      });
    }
  });
}

/** The title, the objective and the round counter across the top left. */
export function drawObjectiveBanner(ctx, state) {
  drawText(ctx, 'ECHO MINE', 32, 46, {
    font: `bold 32px ${TEXT_FONT}`,
    color: PALETTE.ink,
    letterSpacing: 1,
  });
  drawText(ctx, 'turn-based tactics · resonance shaft 7', 33, 66, {
    font: `13px ${TEXT_FONT}`,
    color: PALETTE.inkFaint,
    letterSpacing: 0.5,
  });
  const remaining = enemiesRemaining(state.units);
  drawText(ctx, 'OBJECTIVE', 33, 92, {
    font: `bold 11px ${TEXT_FONT}`,
    color: PALETTE.inkFaint,
    letterSpacing: 1.6,
  });
  drawText(ctx, remaining === 0 ? 'SHAFT CLEARED' : `${remaining} HOSTILES LEFT · EXIT ALSO WINS`, 33, 112, {
    font: `bold 15px ${TEXT_FONT}`,
    color: remaining === 0 ? PALETTE.good : PALETTE.ink,
  });
  // Round pill, right above the strip's own header.
  drawPanelBox(ctx, 470, 26, 118, 62, { fill: '#101a24', edge: 'rgba(240, 166, 60, 0.55)', radius: 8 });
  drawText(ctx, 'ROUND', 484, 46, { font: `bold 11px ${TEXT_FONT}`, color: PALETTE.inkFaint, letterSpacing: 1.4 });
  drawText(ctx, `${state.round}`, 484, 76, { font: `bold 30px ${TEXT_FONT}`, color: PALETTE.accent });
  drawText(ctx, `/ ${12}`, 520, 76, { font: `bold 14px ${TEXT_FONT}`, color: PALETTE.inkFaint });
}

/** The board frame and the terrain's own caption strip under it. */
export function drawBoardFrame(ctx) {
  const width = BOARD_COLUMNS * TILE_SIZE;
  const height = BOARD_ROWS * TILE_SIZE;
  ctx.save();
  ctx.strokeStyle = '#2c4157';
  ctx.lineWidth = 3;
  ctx.strokeRect(BOARD_ORIGIN_X - 3, BOARD_ORIGIN_Y - 3, width + 6, height + 6);
  ctx.restore();
}

/** The whole board: terrain, overlays, trace, tokens, frame, in that layer order. */
export function drawBoard(ctx, state) {
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    for (let col = 0; col < BOARD_COLUMNS; col += 1) {
      drawTerrainTile(ctx, state, col, row);
    }
  }
  drawSelectionOverlays(ctx, state);
  drawGridLines(ctx);
  drawHoverTile(ctx, state);
  drawAttackTrace(ctx, state);
  drawHittableMarker(ctx, state);
  const ordered = [...state.units].sort((left, right) => Number(left.alive) - Number(right.alive));
  for (const unit of ordered) drawUnitToken(ctx, state, unit);
  drawBoardFrame(ctx);
}

/** The terrain legend row under the board, so the three tile kinds are named on screen. */
export function drawTerrainLegend(ctx, x, y) {
  const entries = [
    { id: 'highland', text: 'HIGHLAND +1 RNG · +20% DMG' },
    { id: 'cover', text: 'COVER -30% HIT · -20% DMG' },
    { id: 'wall', text: 'WALL BLOCKS SHOTS' },
    { id: 'exit', text: 'EXIT WIN' },
  ];
  let cursor = x;
  for (const entry of entries) {
    const tile = TERRAIN[entry.id];
    ctx.fillStyle = tile.fill;
    roundRectPath(ctx, cursor, y - 13, 20, 20, 4);
    ctx.fill();
    ctx.strokeStyle = tile.edge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const width = drawText(ctx, entry.text, cursor + 27, y + 2, {
      font: `bold 12px ${TEXT_FONT}`,
      color: PALETTE.inkDim,
    });
    cursor += 27 + width + 26;
  }
}

/** Everything render.js draws, in order. The right panel is ui.js's job. */
export function drawScene(ctx, state) {
  drawBackdrop(ctx);
  drawObjectiveBanner(ctx, state);
  drawTurnOrderStrip(ctx, state);
  drawBoard(ctx, state);
  drawTerrainLegend(ctx, BOARD_ORIGIN_X, BOARD_ORIGIN_Y + BOARD_ROWS * TILE_SIZE + 42);
}
