// minimap.js — the parchment map in the sidebar. It starts blank and
// FILLS as you walk: explored corridors are inked in, unexplored stone
// stays dark, and the player, keys you have seen, portals and the EXIT
// are marked. The explored percentage makes progress legible at a glance.

import { EAST, NORTH, SOUTH, WEST, keyOf, wallsAt } from './maze-generator.js';
import { exploredPercent, exitUnlocked } from './game-state.js';
import { PALETTE } from './renderer.js';

/** Draw the filling map inside the given box. Returns the box used. */
export function drawMinimap(ctx, state, box, now) {
  const { cols, rows } = state.maze;
  const cell = Math.min(box.w / cols, box.h / rows);
  const w = cell * cols;
  const h = cell * rows;
  const ox = box.x + (box.w - w) / 2;
  const oy = box.y + (box.h - h) / 2;

  ctx.save();
  // Unexplored stone: near-black indigo with a faint grid.
  ctx.fillStyle = '#0a0d24';
  ctx.fillRect(ox, oy, w, h);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!state.explored.has(keyOf(x, y))) continue;
      const px = ox + x * cell;
      const py = oy + y * cell;
      const visited = state.visited.has(keyOf(x, y));
      ctx.fillStyle = visited ? '#f2c879' : '#8d7a52';
      ctx.fillRect(px, py, cell, cell);
    }
  }
  // Walls of explored cells, inked dark over the parchment.
  ctx.strokeStyle = 'rgba(43,30,12,0.9)';
  ctx.lineWidth = Math.max(1.4, cell * 0.16);
  ctx.beginPath();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!state.explored.has(keyOf(x, y))) continue;
      const walls = wallsAt(state.maze, x, y);
      const px = ox + x * cell;
      const py = oy + y * cell;
      if (walls & NORTH) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls & WEST) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (walls & EAST) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (walls & SOUTH) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();

  const mark = (cellPos, draw) => draw(ox + (cellPos.x + 0.5) * cell, oy + (cellPos.y + 0.5) * cell);

  for (const portal of state.portals) {
    if (!state.explored.has(keyOf(portal.x, portal.y))) continue;
    mark(portal, (cx, cy) => {
      ctx.strokeStyle = PALETTE.violet;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.34, 0, Math.PI * 2);
      ctx.stroke();
    });
  }
  for (const key of state.keys) {
    if (key.taken || !state.explored.has(keyOf(key.x, key.y))) continue;
    mark(key, (cx, cy) => {
      ctx.fillStyle = '#ff9a1f';
      ctx.strokeStyle = '#5a3c00';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3.4, cell * 0.3), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }
  // The exit is always marked — the goal is worth finding, and the compass
  // plus this marker keep it findable even before you have seen the gate.
  mark(state.exit, (cx, cy) => {
    const pulse = 1 + Math.sin(now / 300) * 0.16;
    ctx.fillStyle = exitUnlocked(state) ? PALETTE.emerald : '#1d9e78';
    ctx.strokeStyle = '#d9fff1';
    ctx.lineWidth = 1.6;
    const r = Math.max(5, cell * 0.42) * pulse;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });
  if (state.warden && state.explored.has(keyOf(state.warden.x, state.warden.y))) {
    mark(state.warden, (cx, cy) => {
      ctx.fillStyle = PALETTE.danger;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(3.6, cell * 0.3), 0, Math.PI * 2);
      ctx.fill();
    });
  }
  // Player: bright amber dot with a white ring, impossible to lose.
  mark(state.player, (cx, cy) => {
    ctx.fillStyle = '#ffdf6b';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4.4, cell * 0.36), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  ctx.strokeStyle = 'rgba(255,201,77,0.5)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(ox, oy, w, h);
  ctx.restore();
  return { x: ox, y: oy, w, h, cell };
}

/** One-line summary printed under the map. */
export function minimapCaption(state) {
  return `MAP fills as you walk · ${exploredPercent(state)}% explored`;
}
