// renderer.js — draws the torch-lit maze view: stone walls with bevelled
// highlights, a warm lantern glow around the player, explored corridors
// kept readable, unexplored ones sunk in indigo dark, and every feature
// (ember keys, gems, spike traps, portals, the Warden, the EXIT gate)
// drawn as a distinct, labelled shape. Pure canvas, no image assets.

import { EAST, NORTH, SOUTH, WEST, keyOf, wallsAt } from './maze-generator.js';
import { exitUnlocked } from './game-state.js';
import { cellHash } from './rng.js';

export const VIEW = { x: 22, y: 74, w: 856, h: 704 };
export const SIDEBAR = { x: 892, y: 74, w: 366, h: 704 };
export const CELL = 58;
export const CAM_COLS = 15;
export const CAM_ROWS = 12;

export const PALETTE = {
  ink: '#eef1ff',
  dim: '#9aa5d6',
  gold: '#ffc94d',
  amber: '#ff9a3d',
  emerald: '#2fe6a8',
  cyan: '#4dd8ff',
  violet: '#b98cff',
  danger: '#ff5d73',
  panel: 'rgba(17, 21, 46, 0.92)',
  panelEdge: 'rgba(255, 201, 77, 0.35)',
};

/** Camera origin (in cells, fractional) centred on the player, clamped. */
export function cameraFor(state, displayX, displayY) {
  const maxX = Math.max(0, state.maze.cols - CAM_COLS);
  const maxY = Math.max(0, state.maze.rows - CAM_ROWS);
  return {
    x: Math.min(maxX, Math.max(0, displayX - CAM_COLS / 2 + 0.5)),
    y: Math.min(maxY, Math.max(0, displayY - CAM_ROWS / 2 + 0.5)),
  };
}

export function cellToScreen(cam, cx, cy) {
  return {
    x: VIEW.x + (cx - cam.x) * CELL,
    y: VIEW.y + (cy - cam.y) * CELL,
  };
}

export function screenToCell(cam, px, py) {
  return {
    x: Math.floor(cam.x + (px - VIEW.x) / CELL),
    y: Math.floor(cam.y + (py - VIEW.y) / CELL),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, fill = PALETTE.panel) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, 14);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** How lit a cell is: 1 at the lantern, fading with distance; explored
 *  cells keep a floor of visibility so the route you walked stays readable. */
function lightAt(state, x, y, flareBoost) {
  const dx = x - state.player.x;
  const dy = y - state.player.y;
  const dist = Math.hypot(dx, dy);
  const radius = 4.6 + flareBoost;
  let light = Math.max(0, 1 - dist / radius);
  light = light * light * (3 - 2 * light);
  if (state.explored.has(keyOf(x, y))) light = Math.max(light, 0.64);
  return light;
}

function drawFloor(ctx, state, cam, flareBoost) {
  const x0 = Math.max(0, Math.floor(cam.x));
  const y0 = Math.max(0, Math.floor(cam.y));
  const x1 = Math.min(state.maze.cols - 1, Math.ceil(cam.x + CAM_COLS));
  const y1 = Math.min(state.maze.rows - 1, Math.ceil(cam.y + CAM_ROWS));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = cellToScreen(cam, x, y);
      const light = lightAt(state, x, y, flareBoost);
      const checker = (x + y) % 2 === 0;
      const grain = cellHash(x, y, 7);
      const base = checker ? [38, 44, 82] : [32, 38, 74];
      const warm = light * 46;
      ctx.fillStyle = `rgb(${base[0] + warm + grain * 8},${base[1] + warm * 0.72},${base[2] + warm * 0.25})`;
      ctx.fillRect(p.x, p.y, CELL, CELL);
      // Flagstone seams and speckles.
      ctx.strokeStyle = 'rgba(10,12,30,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x + 0.5, p.y + 0.5, CELL - 1, CELL - 1);
      if (grain > 0.55) {
        ctx.fillStyle = `rgba(255,220,160,${0.05 + light * 0.1})`;
        ctx.beginPath();
        ctx.arc(p.x + 10 + grain * 38, p.y + 12 + cellHash(x, y, 9) * 34, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      if (light < 0.64) {
        ctx.fillStyle = `rgba(5,6,20,${(0.64 - light) * 1.05})`;
        ctx.fillRect(p.x, p.y, CELL, CELL);
      }
    }
  }
}

function drawWallBar(ctx, x, y, w, h, light) {
  const top = `rgb(${86 + light * 70},${96 + light * 62},${158 + light * 58})`;
  const face = `rgb(${52 + light * 44},${60 + light * 40},${112 + light * 40})`;
  ctx.fillStyle = 'rgba(4,5,16,0.55)';
  roundRect(ctx, x + 2, y + 4, w, h, 5);
  ctx.fill();
  ctx.fillStyle = face;
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = top;
  const lip = Math.min(6, h * 0.42, w * 0.42);
  roundRect(ctx, x + 1.5, y + 1.5, w - 3, Math.max(3, lip), 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,10,28,0.65)';
  ctx.lineWidth = 1;
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 5);
  ctx.stroke();
}

function drawWalls(ctx, state, cam, flareBoost) {
  const t = 13;
  const x0 = Math.max(0, Math.floor(cam.x));
  const y0 = Math.max(0, Math.floor(cam.y));
  const x1 = Math.min(state.maze.cols - 1, Math.ceil(cam.x + CAM_COLS));
  const y1 = Math.min(state.maze.rows - 1, Math.ceil(cam.y + CAM_ROWS));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = cellToScreen(cam, x, y);
      const walls = wallsAt(state.maze, x, y);
      const light = Math.max(0.18, lightAt(state, x, y, flareBoost));
      if (walls & NORTH) drawWallBar(ctx, p.x - 2, p.y - t / 2, CELL + 4, t, light);
      if (walls & WEST) drawWallBar(ctx, p.x - t / 2, p.y - 2, t, CELL + 4, light);
      if (x === x1 && (walls & EAST)) drawWallBar(ctx, p.x + CELL - t / 2, p.y - 2, t, CELL + 4, light);
      if (y === y1 && (walls & SOUTH)) drawWallBar(ctx, p.x - 2, p.y + CELL - t / 2, CELL + 4, t, light);
    }
  }
}

function glowDot(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawKeyIcon(ctx, cx, cy, scale, color = PALETTE.gold) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-6, 0, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(13, 0);
  ctx.moveTo(9, 0);
  ctx.lineTo(9, 6);
  ctx.moveTo(13, 0);
  ctx.lineTo(13, 7);
  ctx.stroke();
  ctx.restore();
}

function drawGem(ctx, cx, cy, now, seed) {
  const bob = Math.sin(now / 380 + seed) * 3;
  glowDot(ctx, cx, cy + bob, 26, 'rgba(77,216,255,0.55)', 0.8);
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(9, -3);
  ctx.lineTo(0, 14);
  ctx.lineTo(-9, -3);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -13, 0, 14);
  g.addColorStop(0, '#c9f4ff');
  g.addColorStop(0.5, PALETTE.cyan);
  g.addColorStop(1, '#1b7fd4');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,250,255,0.9)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-9, -3);
  ctx.lineTo(9, -3);
  ctx.moveTo(0, -13);
  ctx.lineTo(0, 14);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.stroke();
  ctx.restore();
}

function drawTrap(ctx, cx, cy, sprung) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = sprung ? 'rgba(90,40,50,0.85)' : 'rgba(120,34,52,0.9)';
  roundRect(ctx, -19, -15, 38, 30, 6);
  ctx.fill();
  ctx.strokeStyle = sprung ? '#7c4a55' : PALETTE.danger;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = sprung ? '#9a8b93' : '#e8ecff';
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const sx = i * 11;
      const sy = j * 9;
      ctx.beginPath();
      ctx.moveTo(sx - 4, sy + 4);
      ctx.lineTo(sx, sy - (sprung ? 3 : 8));
      ctx.lineTo(sx + 4, sy + 4);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPortal(ctx, cx, cy, now, hue) {
  const color = hue === 0 ? PALETTE.violet : '#ff8ce8';
  glowDot(ctx, cx, cy, 34, hue === 0 ? 'rgba(185,140,255,0.6)' : 'rgba(255,140,232,0.6)', 0.9);
  ctx.save();
  ctx.translate(cx, cy);
  for (let ring = 0; ring < 3; ring++) {
    ctx.beginPath();
    ctx.ellipse(0, 0, 17 - ring * 4.5, 21 - ring * 5, 0, now / 600 + ring, now / 600 + ring + Math.PI * 1.55);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.95 - ring * 0.22;
    ctx.lineWidth = 3.2 - ring * 0.6;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The EXIT gate: an emerald arch, chained while locked, blazing when open. */
export function drawExitGate(ctx, cx, cy, now, unlocked, keysHeld, keysTotal) {
  const pulse = 0.75 + Math.sin(now / 320) * 0.25;
  glowDot(ctx, cx, cy, unlocked ? 62 : 42,
    unlocked ? 'rgba(47,230,168,0.75)' : 'rgba(47,230,168,0.4)', pulse);
  ctx.save();
  ctx.translate(cx, cy);
  // Stone arch.
  ctx.fillStyle = '#2c6e5c';
  roundRect(ctx, -21, -24, 42, 48, 18);
  ctx.fill();
  ctx.fillStyle = unlocked ? '#123f31' : '#0d2a24';
  roundRect(ctx, -15, -18, 30, 42, 13);
  ctx.fill();
  // Light spilling through the doorway.
  const g = ctx.createLinearGradient(0, -18, 0, 24);
  g.addColorStop(0, unlocked ? 'rgba(190,255,230,0.98)' : 'rgba(120,220,190,0.55)');
  g.addColorStop(1, unlocked ? 'rgba(47,230,168,0.9)' : 'rgba(30,120,95,0.6)');
  ctx.fillStyle = g;
  roundRect(ctx, -11, -14, 22, 38, 10);
  ctx.fill();
  if (!unlocked) {
    // Chains and a padlock while keys are missing.
    ctx.strokeStyle = '#cfd6ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-16, -8);
    ctx.lineTo(16, 10);
    ctx.moveTo(16, -8);
    ctx.lineTo(-16, 10);
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    roundRect(ctx, -7, 2, 14, 12, 3);
    ctx.fill();
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 2, 5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#5a3c00';
    ctx.beginPath();
    ctx.arc(0, 8, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Label pill: EXIT, plus the key count while locked.
  const label = unlocked ? 'EXIT — OPEN' : `EXIT · keys ${keysHeld}/${keysTotal}`;
  ctx.save();
  ctx.font = '800 15px "Trebuchet MS", system-ui, sans-serif';
  const w = ctx.measureText(label).width + 20;
  roundRect(ctx, cx - w / 2, cy - 52, w, 24, 12);
  ctx.fillStyle = unlocked ? '#0d5c40' : 'rgba(10,40,34,0.94)';
  ctx.fill();
  ctx.strokeStyle = PALETTE.emerald;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#d9fff1';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy - 39);
  ctx.restore();
}

function drawWarden(ctx, cx, cy, now) {
  glowDot(ctx, cx, cy, 36, 'rgba(255,60,90,0.5)', 0.85);
  ctx.save();
  ctx.translate(cx, cy + Math.sin(now / 260) * 2);
  // Cloaked figure with a horned helm and two ember eyes.
  ctx.fillStyle = '#1a1030';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.quadraticCurveTo(16, -14, 15, 8);
  ctx.quadraticCurveTo(14, 20, 8, 22);
  ctx.lineTo(-8, 22);
  ctx.quadraticCurveTo(-14, 20, -15, 8);
  ctx.quadraticCurveTo(-16, -14, 0, -20);
  ctx.fill();
  ctx.strokeStyle = '#6d4bd8';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = '#cbb8ff';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-9, -16);
  ctx.quadraticCurveTo(-17, -22, -18, -29);
  ctx.moveTo(9, -16);
  ctx.quadraticCurveTo(17, -22, 18, -29);
  ctx.stroke();
  ctx.fillStyle = '#ffdf6b';
  ctx.beginPath();
  ctx.arc(-5, -8, 2.6, 0, Math.PI * 2);
  ctx.arc(5, -8, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8f6bff';
  roundRect(ctx, -8, 6, 16, 5, 2.5);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.font = '800 11px "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb3c0';
  ctx.fillText('WARDEN', cx, cy + 36);
  ctx.restore();
}

function drawPlayer(ctx, cx, cy, now, facing, moving) {
  const bob = moving ? Math.abs(Math.sin(now / 90)) * 3 : Math.sin(now / 420) * 1.6;
  glowDot(ctx, cx, cy, 74, 'rgba(255,170,60,0.62)', 0.95);
  ctx.save();
  ctx.translate(cx, cy - bob);
  // Cloak.
  ctx.fillStyle = '#b3541e';
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.quadraticCurveTo(15, -10, 13, 12);
  ctx.quadraticCurveTo(12, 21, 6, 22);
  ctx.lineTo(-6, 22);
  ctx.quadraticCurveTo(-12, 21, -13, 12);
  ctx.quadraticCurveTo(-15, -10, 0, -17);
  ctx.fill();
  ctx.strokeStyle = '#7a3510';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Hood and face.
  ctx.fillStyle = '#e07b2e';
  ctx.beginPath();
  ctx.arc(0, -10, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd9ae';
  ctx.beginPath();
  ctx.arc(0, -8, 7.4, 0, Math.PI * 2);
  ctx.fill();
  const look = { north: [0, -2], south: [0, 1.6], east: [2.2, 0], west: [-2.2, 0] }[facing] ?? [0, 0];
  ctx.fillStyle = '#33200f';
  ctx.beginPath();
  ctx.arc(-2.8 + look[0], -8 + look[1], 1.5, 0, Math.PI * 2);
  ctx.arc(2.8 + look[0], -8 + look[1], 1.5, 0, Math.PI * 2);
  ctx.fill();
  // Lantern held out front.
  const lx = facing === 'west' ? -17 : 17;
  ctx.strokeStyle = '#5a3c00';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(lx > 0 ? 9 : -9, 2);
  ctx.lineTo(lx, 0);
  ctx.stroke();
  ctx.fillStyle = '#3a2a10';
  roundRect(ctx, lx - 5, -2, 10, 13, 3);
  ctx.fill();
  ctx.fillStyle = '#ffd76b';
  roundRect(ctx, lx - 3.4, 0.5, 6.8, 8, 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draw the whole maze view. `anim` carries the display position (fractional
 * cells), clock, particles and floating score text from the shell.
 */
export function drawMazeView(ctx, state, anim) {
  const cam = cameraFor(state, anim.displayX, anim.displayY);
  const flareBoost = state.elapsed < state.flareUntil ? 2.6 : 0;
  ctx.save();
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 16);
  ctx.clip();
  ctx.fillStyle = '#141a3d';
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  if (anim.shake > 0) {
    ctx.translate((Math.random() - 0.5) * anim.shake, (Math.random() - 0.5) * anim.shake);
  }
  drawFloor(ctx, state, cam, flareBoost);
  drawWalls(ctx, state, cam, flareBoost);

  const centre = (cell) => {
    const p = cellToScreen(cam, cell.x, cell.y);
    return { x: p.x + CELL / 2, y: p.y + CELL / 2 };
  };
  const visible = (cell) => {
    const c = centre(cell);
    return c.x > VIEW.x - CELL && c.x < VIEW.x + VIEW.w + CELL
      && c.y > VIEW.y - CELL && c.y < VIEW.y + VIEW.h + CELL;
  };

  // Entrance marker.
  if (visible(state.start)) {
    const c = centre(state.start);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,201,77,0.75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(c.x, c.y, 19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '800 10px "Trebuchet MS", system-ui, sans-serif';
    ctx.fillStyle = '#ffe2a1';
    ctx.textAlign = 'center';
    ctx.fillText('START', c.x, c.y + 31);
    ctx.restore();
  }

  for (const trap of state.traps) {
    if (visible(trap) && state.explored.has(keyOf(trap.x, trap.y))) {
      const c = centre(trap);
      drawTrap(ctx, c.x, c.y, trap.sprung);
    }
  }
  for (const portal of state.portals) {
    if (visible(portal)) {
      const c = centre(portal);
      drawPortal(ctx, c.x, c.y, anim.now, portal.hue);
    }
  }
  for (const gem of state.gems) {
    if (!gem.taken && visible(gem)) {
      const c = centre(gem);
      drawGem(ctx, c.x, c.y, anim.now, gem.x * 3 + gem.y);
    }
  }
  for (const key of state.keys) {
    if (!key.taken && visible(key)) {
      const c = centre(key);
      const bob = Math.sin(anim.now / 340 + key.x) * 3.4;
      glowDot(ctx, c.x, c.y + bob, 34, 'rgba(255,180,50,0.7)', 0.95);
      drawKeyIcon(ctx, c.x, c.y + bob, 1.5);
      ctx.save();
      ctx.font = '800 11px "Trebuchet MS", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe2a1';
      ctx.fillText('EMBER KEY', c.x, c.y + 32);
      ctx.restore();
    }
  }
  if (visible(state.exit)) {
    const c = centre(state.exit);
    drawExitGate(ctx, c.x, c.y, anim.now, exitUnlocked(state), state.keysHeld, state.keys.length);
  }

  if (state.warden && visible(state.warden)) {
    const c = centre(state.warden);
    drawWarden(ctx, c.x, c.y, anim.now);
  }
  const pc = cellToScreen(cam, anim.displayX, anim.displayY);
  drawPlayer(ctx, pc.x + CELL / 2, pc.y + CELL / 2, anim.now, state.facing, anim.moving);

  // Torch vignette: darkness closes in beyond the lantern's reach.
  const vg = ctx.createRadialGradient(pc.x + CELL / 2, pc.y + CELL / 2, CELL * 2.2,
    pc.x + CELL / 2, pc.y + CELL / 2, CELL * (6.4 + flareBoost));
  vg.addColorStop(0, 'rgba(4,5,18,0)');
  vg.addColorStop(1, 'rgba(4,5,18,0.30)');
  ctx.fillStyle = vg;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);

  for (const p of anim.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.textAlign = 'center';
  for (const f of anim.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.font = '800 17px "Trebuchet MS", system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8,10,28,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
  ctx.restore();

  // View frame.
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 16);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  return cam;
}
